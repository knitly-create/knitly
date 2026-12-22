// ============================================================
//  KNITLY — Inscription newsletter + email de bienvenue (KNITLY5)
//  Netlify Function
// ============================================================
//  Variables d'environnement (Netlify) :
//    BREVO_API_KEY      clé API Brevo (xkeysib-…)
//    BREVO_SENDER       adresse expéditeur VÉRIFIÉE dans Brevo (une adresse, pas un nom)
//    BREVO_SENDER_NAME  (optionnel) nom affiché, ex. "Knitly"
//    BREVO_LIST_ID      (optionnel) n° de liste Brevo
//
//  Protections :
//    - POST uniquement, même origine que le site, corps ≤ 2 Ko
//    - champs autorisés : email, website (piège à robots), source
//    - email validé et normalisé côté serveur
//    - limite : 5 requêtes / 10 min par IP, 2 / h par email (par instance)
//    - anti-doublon : un email déjà présent dans Brevo ne reçoit pas un 2ᵉ mail
//    - aucune erreur Brevo n'est renvoyée au navigateur (journalisée côté serveur)
// ============================================================

// Code de bienvenue UNIQUE par inscrit : KNITLY5-XXXXXXYYYYYY
//   XXXXXX = tirage aléatoire, YYYYYY = signature HMAC (PROMO_SECRET, sinon ADMIN_KEY).
//   Le serveur de paiement vérifie la signature et refuse un code déjà payé.
//   ⚠️ Même algorithme que create-payment-intent.js (vérifié par les tests).
const crypto = require('crypto');
const K5_ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function k5Secret(){ return String(process.env.PROMO_SECRET || process.env.ADMIN_KEY || '').trim(); }
function k5Sig(nonce, secret){
  const h = crypto.createHmac('sha256', secret).update('knitly5:' + nonce).digest();
  let out = ''; for (let i = 0; i < 6; i++) out += K5_ALPHA[h[i] % K5_ALPHA.length];
  return out;
}
function makeWelcomeCode(secret){
  const r = crypto.randomBytes(6);
  let nonce = ''; for (let i = 0; i < 6; i++) nonce += K5_ALPHA[r[i] % K5_ALPHA.length];
  return 'KNITLY5-' + nonce + k5Sig(nonce, secret);
}
const ALLOWED_KEYS = new Set(['email', 'website', 'source']);
const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;
const HITS = new Map();

function throttled(key, max, windowMs){
  const now = Date.now();
  const arr = (HITS.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now); HITS.set(key, arr);
  if (HITS.size > 5000) HITS.clear();
  return arr.length > max;
}
function clientIp(h){ return String(h['x-nf-client-connection-ip'] || h['client-ip'] || (h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim(); }
function sameOrigin(h){
  const o = h.origin; if (!o) return false;
  try { return new URL(o).host === h.host; } catch(_) { return false; }
}
function mask(e){ const [u, d] = String(e).split('@'); return (u || '').slice(0, 2) + '***@' + (d || ''); }
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });

function welcomeHtml(siteUrl, code){
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#f4f1ea;color:#16140f;border:1px solid #e7e0d6;">
    <div style="padding:34px 36px 26px;text-align:center;border-bottom:1px solid #e7e0d6;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:30px;letter-spacing:.5px;color:#16140f;">Knit<span style="font-style:italic;color:#c2552c;">ly</span></div>
    </div>
    <div style="padding:38px 36px;">
      <p style="font-size:11px;letter-spacing:2.5px;color:#c2552c;text-transform:uppercase;margin:0 0 14px;">Bienvenue</p>
      <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.18;margin:0 0 16px;color:#16140f;font-weight:normal;">Voici votre code de bienvenue.</h1>
      <p style="font-size:15px;line-height:1.65;color:#6a6457;margin:0 0 26px;">Merci de nous rejoindre. Profitez de <strong style="color:#16140f;">−5 € sur votre première commande</strong>, à saisir au moment du paiement.</p>
      <div style="background:#c2552c;color:#f4f1ea;text-align:center;padding:20px 10px;font-size:20px;font-weight:bold;letter-spacing:2px;word-break:break-all;font-family:'Courier New',monospace;">${code}</div>
      <p style="font-size:12px;color:#8a8175;margin:14px 0 0;text-align:center;letter-spacing:1px;">Code personnel, valable une seule fois, sur votre première commande. Non cumulable avec l'offre Duo.</p>
      <div style="text-align:center;margin:34px 0 0;">
        <a href="${siteUrl}" style="display:inline-block;background:#16140f;color:#f4f1ea;text-decoration:none;padding:15px 30px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:bold;">Découvrir la collection →</a>
      </div>
    </div>
    <div style="padding:22px 36px;border-top:1px solid #e7e0d6;text-align:center;">
      <p style="font-size:11px;color:#8a8175;letter-spacing:.5px;margin:0;line-height:1.6;">Knitly · Expédié depuis la France<br>Vous recevez cet email suite à votre inscription sur notre site. Pour ne plus recevoir nos emails, répondez simplement « STOP ».</p>
    </div>
  </div>`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });
  const h = event.headers || {};
  if (!sameOrigin(h)) return json(403, { error: 'Origine refusée' });

  const raw = event.body || '';
  if (raw.length > 2048) return json(413, { error: 'Requête trop volumineuse' });
  let b;
  try { b = JSON.parse(raw); } catch(_) { return json(400, { error: 'JSON invalide' }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json(400, { error: 'Format invalide' });
  for (const k of Object.keys(b)) if (!ALLOWED_KEYS.has(k)) return json(400, { error: 'Champ non autorisé' });

  if (b.website) return json(200, { ok: true });            // piège à robots : on ne fait rien
  if (typeof b.email !== 'string') return json(400, { error: 'Email invalide' });
  const email = b.email.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) return json(400, { error: 'Email invalide' });

  if (throttled('ip:' + clientIp(h), 5, 10 * 60 * 1000) || throttled('em:' + email, 2, 60 * 60 * 1000)){
    return json(429, { error: 'Trop de tentatives, réessayez plus tard.' });
  }

  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const sender = (process.env.BREVO_SENDER || '').trim();
  const senderName = (process.env.BREVO_SENDER_NAME || 'Knitly').trim();
  const listId = (process.env.BREVO_LIST_ID || '').trim();

  if (!apiKey || !sender){
    console.warn('[subscribe] Brevo non configuré (BREVO_API_KEY / BREVO_SENDER) — aucun email envoyé');
    return json(200, { ok: true, emailSent: false, reason: 'not_configured' });
  }
  if (!EMAIL_RE.test(sender)){
    console.error('[subscribe] BREVO_SENDER doit être une ADRESSE email vérifiée dans Brevo, pas un nom');
    return json(200, { ok: true, emailSent: false, reason: 'sender_invalid' });
  }

  const promoSecret = k5Secret();
  if (promoSecret.length < 16){
    console.error('[subscribe] PROMO_SECRET (ou ADMIN_KEY) absent ou trop court : impossible de générer un code unique');
    return json(200, { ok: true, emailSent: false, reason: 'promo_not_configured' });
  }

  const bh = { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' };
  const contactUrl = 'https://api.brevo.com/v3/contacts/' + encodeURIComponent(email);
  try {
    // 1) Anti-doublon : déjà inscrit → pas de 2ᵉ email
    const g = await fetch(contactUrl, { headers: bh });
    if (g.ok){ console.log('[subscribe] déjà inscrit', mask(email)); return json(200, { ok: true, emailSent: false, already: true }); }
    if (g.status !== 404) console.error('[subscribe] Brevo GET contact', g.status);

    // 2) Création du contact
    const payload = { email, updateEnabled: false };
    if (/^\d+$/.test(listId)) payload.listIds = [parseInt(listId, 10)];
    const c = await fetch('https://api.brevo.com/v3/contacts', { method: 'POST', headers: bh, body: JSON.stringify(payload) });
    if (!c.ok){
      const t = await c.text();
      if (/duplicate/i.test(t)) return json(200, { ok: true, emailSent: false, already: true });
      console.error('[subscribe] Brevo création contact', c.status, t.slice(0, 200));
    }

    // 3) Email de bienvenue
    const siteUrl = process.env.URL || ('https://' + (h.host || ''));
    const code = makeWelcomeCode(promoSecret);
    const s = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', headers: bh,
      body: JSON.stringify({
        sender: { email: sender, name: senderName }, replyTo: { email: (process.env.REPLY_TO || process.env.CONTACT_INBOX || 'studio.knitly@gmail.com').trim() },
        to: [{ email }],
        subject: 'Votre code de bienvenue Knitly : -5 € sur votre première commande',
        htmlContent: welcomeHtml(siteUrl, code),
      }),
    });
    if (!s.ok){
      const t = await s.text();
      console.error('[subscribe] envoi refusé par Brevo', s.status, t.slice(0, 300));
      // On retire le contact pour permettre un nouvel essai une fois la config corrigée.
      await fetch(contactUrl, { method: 'DELETE', headers: bh }).catch(() => {});
      return json(200, { ok: true, emailSent: false, reason: 'send_failed' });
    }
    console.log('[subscribe] email de bienvenue envoyé', mask(email));
    return json(200, { ok: true, emailSent: true });
  } catch(err){
    console.error('[subscribe] exception', err && err.message);
    return json(200, { ok: true, emailSent: false, reason: 'exception' });
  }
};

exports._test = { makeWelcomeCode, k5Sig };
