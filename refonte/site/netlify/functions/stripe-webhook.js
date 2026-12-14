// ============================================================
//  KNITLY — Webhook Stripe : confirmation de commande
//  Netlify Function — URL : https://<ton-domaine>/.netlify/functions/stripe-webhook
// ============================================================
//  Événement écouté : payment_intent.succeeded
//  À la réception :
//    1. vérifie la SIGNATURE Stripe (STRIPE_WEBHOOK_SECRET) — sinon 400
//    2. relit le PaymentIntent depuis l'API Stripe (source de vérité serveur)
//    3. attribue un n° de commande KN-XXXXXXXX (stocké dans les métadonnées Stripe)
//    4. envoie 1 email au client (confirmation) + 1 email au studio (à expédier)
//    5. marque chaque email envoyé dans les métadonnées → un webhook rejoué
//       ne renvoie jamais deux fois le même email
//
//  Variables : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (whsec_…),
//              BREVO_API_KEY, BREVO_SENDER, BREVO_SENDER_NAME,
//              ORDER_INBOX (optionnel, défaut CONTACT_INBOX puis studio.knitly@gmail.com)
// ============================================================

const PRICES = { court: 1990, grand: 2790 };
const COLOR_NAMES = { ember:'Ember', klein:'Klein', aura:'Aura', cognac:'Cognac', shadow:'Shadow', volt:'Volt', glacial:'Glacial', neon_rose:'Neon Rose' };
const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;
const COUNTRY = { FR:'France', BE:'Belgique', CH:'Suisse', LU:'Luxembourg', MC:'Monaco' };

// ---------- utilitaires ----------
const subtle = () => (globalThis.crypto && globalThis.crypto.subtle) || require('crypto').webcrypto.subtle;
async function hmacHex(secret, msg){
  const enc = new TextEncoder();
  const key = await subtle().importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await subtle().sign('HMAC', key, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEq(a, b){
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function verifySignature(raw, header, secret, toleranceSec = 300, nowSec = Date.now() / 1000){
  if (!header || !secret) return false;
  let t = null; const v1 = [];
  for (const part of String(header).split(',')){
    const i = part.indexOf('='); if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === 't') t = v; else if (k === 'v1') v1.push(v);
  }
  if (!t || !v1.length || !/^\d+$/.test(t)) return false;
  if (Math.abs(nowSec - Number(t)) > toleranceSec) return false;
  const expected = await hmacHex(secret, t + '.' + raw);
  return v1.some(s => safeEq(s, expected));
}
function parseRef(ref){
  return String(ref || '').split('+').map(p => {
    const m = p.match(/^([a-z_]+)_(court|grand)x(\d{1,2})$/);
    if (!m || !COLOR_NAMES[m[1]]) return null;
    return { color: m[1], format: m[2], qty: parseInt(m[3], 10) };
  }).filter(Boolean);
}
const orderNumber = (piId) => 'KN-' + String(piId).slice(-8).toUpperCase();
const eur = (c) => (Number(c || 0) / 100).toFixed(2).replace('.', ',') + ' €';
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
function decodeBody(event){
  const b = event.body || '';
  if (!event.isBase64Encoded) return b;
  return typeof Buffer !== 'undefined' ? Buffer.from(b, 'base64').toString('utf8') : atob(b);
}
function encodeForm(obj){ return Object.keys(obj).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(obj[k])).join('&'); }
async function stripeApi(method, path, secret, params){
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : encodeForm(params || {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : 'Stripe error ' + res.status);
  return data;
}
function brevoCfg(){
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const sender = (process.env.BREVO_SENDER || '').trim();
  if (!apiKey || !EMAIL_RE.test(sender)) return null;
  return { apiKey, sender, senderName: (process.env.BREVO_SENDER_NAME || 'Knitly').trim() };
}
async function sendMail(cfg, { to, subject, html, replyTo }){
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': cfg.apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: { email: cfg.sender, name: cfg.senderName }, to: [{ email: to }], subject, htmlContent: html, ...(replyTo ? { replyTo: { email: replyTo } } : {}) }),
  });
  if (!res.ok){ console.error('[webhook] Brevo a refusé l\'envoi', res.status, (await res.text()).slice(0, 300)); return false; }
  return true;
}

// ---------- gabarits email ----------
function layout(eyebrow, title, inner){
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#f4f1ea;color:#16140f;border:1px solid #e7e0d6;">
    <div style="padding:28px 32px;border-bottom:1px solid #e7e0d6;"><div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;">Knit<span style="font-style:italic;color:#c2552c;">ly</span></div></div>
    <div style="padding:32px;">
      <p style="font-size:11px;letter-spacing:2.5px;color:#c2552c;text-transform:uppercase;margin:0 0 12px;">${eyebrow}</p>
      <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;margin:0 0 18px;font-weight:normal;">${title}</h1>
      ${inner}
    </div>
    <div style="padding:20px 32px;border-top:1px solid #e7e0d6;text-align:center;"><p style="font-size:11px;color:#8a8175;margin:0;line-height:1.6;">Knitly · Expédié depuis la France · Une question ? Répondez simplement à cet email.</p></div>
  </div>`;
}
function itemsTable(items, md, amount){
  const rows = items.map(it => `<tr><td style="padding:8px 0;border-bottom:1px solid #e7e0d6;">Knitly ${esc(COLOR_NAMES[it.color])} — ${it.format === 'court' ? 'Court 40 cm' : 'Grand 80 cm'}${it.qty > 1 ? ' ×' + it.qty : ''}</td><td style="padding:8px 0;border-bottom:1px solid #e7e0d6;text-align:right;">${eur(PRICES[it.format] * it.qty)}</td></tr>`).join('');
  const disc = parseInt(md.discount || '0', 10), ship = parseInt(md.shipping || '0', 10);
  return `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 18px;">${rows}
    ${disc > 0 ? `<tr><td style="padding:6px 0;color:#c2552c;">Remise ${md.promo === 'DUO' ? 'Offre Duo' : esc(md.promo)}</td><td style="padding:6px 0;text-align:right;color:#c2552c;">−${eur(disc)}</td></tr>` : ''}
    <tr><td style="padding:6px 0;color:#6a6457;">Livraison</td><td style="padding:6px 0;text-align:right;">${ship === 0 ? 'Offerte' : eur(ship)}</td></tr>
    <tr><td style="padding:10px 0;font-weight:bold;">Total payé</td><td style="padding:10px 0;text-align:right;font-weight:bold;">${eur(amount)}</td></tr></table>`;
}
function addressBlock(sh){
  if (!sh || !sh.address) return '<p style="color:#c2552c;">Adresse de livraison manquante — vérifier dans Stripe.</p>';
  const a = sh.address;
  return `<p style="font-size:14px;line-height:1.6;margin:0 0 18px;background:#fff;border:1px solid #e7e0d6;padding:14px 16px;">${esc(sh.name)}<br>${esc(a.line1)}${a.line2 ? '<br>' + esc(a.line2) : ''}<br>${esc(a.postal_code)} ${esc(a.city)}<br>${esc(COUNTRY[a.country] || a.country)}${sh.phone ? '<br>Tél. ' + esc(sh.phone) : ''}</p>`;
}
function customerHtml(order, items, pi){
  return layout('Commande ' + order, 'Merci, votre commande est confirmée.',
    `<p style="font-size:15px;line-height:1.65;color:#6a6457;margin:0 0 22px;">Nous avons bien reçu votre paiement. Votre commande est préparée et expédiée depuis notre stock en France. <strong style="color:#16140f;">Vous recevrez un second email avec votre numéro de suivi dès l'expédition.</strong></p>
     ${itemsTable(items, pi.metadata || {}, pi.amount)}
     <p style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#8a8175;margin:0 0 6px;">Livraison à</p>${addressBlock(pi.shipping)}
     <p style="font-size:13px;line-height:1.6;color:#6a6457;margin:0;">Vous disposez de 14 jours après réception pour exercer votre droit de rétractation (voir nos conditions générales de vente).</p>`);
}
function ownerHtml(order, items, pi, email, live){
  const dash = 'https://dashboard.stripe.com/' + (live ? '' : 'test/') + 'payments/' + pi.id;
  return layout('Nouvelle commande ' + order, 'À expédier.',
    `${itemsTable(items, pi.metadata || {}, pi.amount)}
     <p style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#8a8175;margin:0 0 6px;">Adresse</p>${addressBlock(pi.shipping)}
     <p style="font-size:14px;margin:0 0 18px;">Client : ${esc(email || '—')}</p>
     <p style="font-size:14px;margin:0;"><a href="${dash}" style="color:#c2552c;">Voir le paiement dans Stripe →</a></p>
     <p style="font-size:13px;color:#6a6457;margin:14px 0 0;">Une fois le colis déposé : page « expedier.html » du site → n° de commande ${order} + n° de suivi → le client reçoit son email de suivi.</p>`);
}

// ---------- handler ----------
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const sk = (process.env.STRIPE_SECRET_KEY || '').trim();
  const whsec = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!sk || !whsec){ console.error('[webhook] STRIPE_SECRET_KEY ou STRIPE_WEBHOOK_SECRET manquante'); return { statusCode: 500, body: 'not configured' }; }

  const raw = decodeBody(event);
  const sig = (event.headers || {})['stripe-signature'];
  if (!(await verifySignature(raw, sig, whsec))){ console.warn('[webhook] signature invalide — rejeté'); return { statusCode: 400, body: 'invalid signature' }; }

  let evt;
  try { evt = JSON.parse(raw); } catch(_) { return { statusCode: 400, body: 'invalid json' }; }
  if (evt.type !== 'payment_intent.succeeded') return { statusCode: 200, body: 'ignored' };

  const live = sk.startsWith('sk_live_');
  if (evt.livemode !== live){ console.warn('[webhook] événement', evt.livemode ? 'live' : 'test', 'reçu avec une clé', live ? 'live' : 'test', '— ignoré'); return { statusCode: 200, body: 'mode mismatch' }; }

  const id = evt.data && evt.data.object && evt.data.object.id;
  if (!/^pi_[A-Za-z0-9]+$/.test(String(id || ''))) return { statusCode: 400, body: 'invalid object' };

  try {
    const pi = await stripeApi('GET', 'payment_intents/' + id + '?expand[]=latest_charge', sk);
    if (pi.status !== 'succeeded') return { statusCode: 200, body: 'not succeeded' };
    const md = pi.metadata || {};
    if (!md.ref) return { statusCode: 200, body: 'not a knitly order' };

    const order = md.order_number || orderNumber(pi.id);
    if (!md.order_number) await stripeApi('POST', 'payment_intents/' + id, sk, { 'metadata[order_number]': order });

    const items = parseRef(md.ref);
    const ch = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
    const email = pi.receipt_email || (ch && ch.billing_details && ch.billing_details.email) || '';

    const cfg = brevoCfg();
    if (!cfg){ console.warn('[webhook] Brevo non configuré — emails non envoyés pour', order); return { statusCode: 200, body: 'ok (no email config)' }; }

    let failed = false;
    if (md.knitly_mail_owner !== '1'){
      const inbox = (process.env.ORDER_INBOX || process.env.CONTACT_INBOX || 'studio.knitly@gmail.com').trim();
      if (await sendMail(cfg, { to: inbox, subject: `Nouvelle commande ${order} — ${eur(pi.amount)}`, html: ownerHtml(order, items, pi, email, live), replyTo: EMAIL_RE.test(email) ? email : undefined })){
        await stripeApi('POST', 'payment_intents/' + id, sk, { 'metadata[knitly_mail_owner]': '1' });
      } else failed = true;
    }
    if (md.knitly_mail_customer !== '1'){
      if (!EMAIL_RE.test(email)) console.warn('[webhook] pas d\'email client exploitable pour', order);
      else if (await sendMail(cfg, { to: email, subject: `Commande ${order} confirmée — Knitly`, html: customerHtml(order, items, pi), replyTo: (process.env.REPLY_TO || process.env.CONTACT_INBOX || 'studio.knitly@gmail.com').trim() })){
        await stripeApi('POST', 'payment_intents/' + id, sk, { 'metadata[knitly_mail_customer]': '1' });
      } else failed = true;
    }
    console.log('[webhook] commande traitée', order, failed ? '(email en échec, Stripe va réessayer)' : '');
    return failed ? { statusCode: 500, body: 'email failed — retry' } : { statusCode: 200, body: 'ok' };
  } catch(err){
    console.error('[webhook] erreur', err && err.message);
    return { statusCode: 500, body: 'error' };
  }
};

exports._test = { verifySignature, hmacHex, parseRef, orderNumber };
