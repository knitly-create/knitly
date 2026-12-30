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
  // Même allure que le site et la newsletter : fond gris clair, carte blanche arrondie,
  // police système Apple, encre #1d1d1f, gris #6e6e73, rose action #c8155a.
  const F = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Inter','Helvetica Neue',Arial,sans-serif";
  const logo = 'https://raw.githubusercontent.com/knitly-create/knitly/59dae7c0485b59ade188d51202cb47cde1209f18/refonte/newsletter/logo-knitly-noir-rose.png';
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Knitly</title><style>@media (max-width:340px){.code{font-size:16px!important;letter-spacing:0!important}}</style></head>
<body style="margin:0;padding:0;background:#f5f5f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden;font-family:${F};color:#1d1d1f;">
  <tr><td align="center" style="padding:28px 24px 6px;">
    <a href="${siteUrl}" style="text-decoration:none;color:#1d1d1f;font-size:22px;font-weight:700;"><img src="${logo}" width="96" height="42" alt="Knitly" style="display:block;width:96px;height:auto;border:0;"></a>
  </td></tr>
  <tr><td align="center" style="padding:26px 32px 0;">
    <p style="font-size:15px;line-height:1.4;color:#6e6e73;margin:0 0 10px;font-weight:600;">Bienvenue chez Knitly</p>
    <h1 style="font-size:32px;line-height:1.1;letter-spacing:-0.8px;margin:0 0 14px;font-weight:700;color:#1d1d1f;">Voici votre code de bienvenue.</h1>
    <p style="font-size:17px;line-height:1.5;letter-spacing:-0.2px;color:#1d1d1f;margin:0 0 26px;">Merci de nous rejoindre. Profitez de <strong>−5&nbsp;€ sur votre première commande</strong>, à saisir au moment du paiement.</p>
  </td></tr>
  <tr><td style="padding:0 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;border-radius:18px;"><tr>
      <td align="center" style="padding:22px 8px 20px;">
        <p style="font-size:13px;line-height:1.3;color:#6e6e73;margin:0 0 8px;font-weight:600;">Votre code</p>
        <p class="code" style="font-size:19px;line-height:1.25;letter-spacing:0.6px;font-weight:700;color:#1d1d1f;margin:0;word-break:break-all;-webkit-user-select:all;user-select:all;">${code}</p>
      </td></tr></table>
    <p style="font-size:13px;line-height:1.5;color:#6e6e73;margin:12px 14px 0;text-align:center;">Code personnel, valable une seule fois, sur votre première commande. Non cumulable avec l'offre duo.</p>
  </td></tr>
  <tr><td align="center" style="padding:30px 32px 38px;">
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr><td style="background:#c8155a;border-radius:999px;">
      <a href="${siteUrl}" style="display:inline-block;padding:15px 30px;color:#ffffff;text-decoration:none;font-size:17px;font-weight:600;letter-spacing:-0.2px;border-radius:999px;">Choisir la mienne</a>
    </td></tr></table>
  </td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:${F};"><tr>
  <td align="center" style="padding:20px 24px 8px;font-size:12px;line-height:1.6;color:#6e6e73;">
    Knitly · Paris · <a href="https://www.instagram.com/studio_knitly/" style="color:#6e6e73;">Instagram @studio_knitly</a><br>
    Vous recevez cet e-mail suite à votre inscription sur knitly.fr.<br>Pour ne plus recevoir nos e-mails, répondez simplement « STOP ».
  </td></tr></table>
</td></tr></table>
</body></html>`;
}
function welcomeText(siteUrl, code){
  return 'Bienvenue chez Knitly.\n\nVoici votre code de bienvenue : ' + code + '\n\n'
    + '−5 € sur votre première commande, à saisir au moment du paiement. Code personnel, valable une seule fois. Non cumulable avec l\'offre duo.\n\n'
    + siteUrl + '\n\nPour ne plus recevoir nos e-mails, répondez simplement « STOP ».';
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
        textContent: welcomeText(siteUrl, code),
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

exports._test = { makeWelcomeCode, k5Sig, welcomeHtml, welcomeText };
