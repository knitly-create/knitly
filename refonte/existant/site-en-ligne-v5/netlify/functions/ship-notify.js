// ============================================================
//  KNITLY — Email d'expédition avec numéro de suivi (outil propriétaire)
//  Netlify Function — utilisée par la page expedier.html
// ============================================================
//  Protégée par ADMIN_KEY (variable Netlify, 16 caractères minimum).
//  Actions :
//    lookup → affiche la commande (articles, adresse, statut)
//    send   → envoie au client l'email « commande expédiée » avec le numéro
//             de suivi SAISI par le propriétaire (jamais inventé) et le lien
//             transporteur, puis l'enregistre dans les métadonnées Stripe.
//  Un même numéro de suivi n'est jamais envoyé deux fois (sauf force:true).
//  Variables : ADMIN_KEY, STRIPE_SECRET_KEY, BREVO_API_KEY, BREVO_SENDER, BREVO_SENDER_NAME
// ============================================================

const COLOR_NAMES = { ember:'Ember', klein:'Klein', aura:'Aura', cognac:'Cognac', shadow:'Shadow', volt:'Volt', glacial:'Glacial', neon_rose:'Neon Rose' };
const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;
const CARRIERS = {
  colissimo:  { name: 'Colissimo',  url: t => 'https://www.laposte.fr/outils/suivre-vos-envois?code=' + encodeURIComponent(t) },
  chronopost: { name: 'Chronopost', url: t => 'https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT=' + encodeURIComponent(t) },
  autre:      { name: 'notre transporteur', url: () => null },
};
const ALLOWED_KEYS = new Set(['action', 'order', 'carrier', 'tracking', 'force']);
const HITS = new Map();

function throttled(key, max, windowMs){
  const now = Date.now();
  const arr = (HITS.get(key) || []).filter(t => now - t < windowMs);
  arr.push(now); HITS.set(key, arr);
  if (HITS.size > 2000) HITS.clear();
  return arr.length > max;
}
function clientIp(h){ return String(h['x-nf-client-connection-ip'] || h['client-ip'] || (h['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim(); }
function sameOrigin(h){ const o = h.origin; if (!o) return false; try { return new URL(o).host === h.host; } catch(_) { return false; } }
function safeEq(a, b){
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
async function stripeApi(method, path, secret, params){
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : Object.keys(params || {}).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k])).join('&'),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : 'Stripe error ' + res.status);
  return data;
}
function itemsLabel(ref){
  return String(ref || '').split('+').map(p => {
    const m = p.match(/^([a-z_]+)_(court|grand)x(\d{1,2})$/);
    return m ? `Knitly ${COLOR_NAMES[m[1]] || m[1]} — ${m[2] === 'court' ? 'Court 40 cm' : 'Grand 80 cm'}${m[3] !== '1' ? ' ×' + m[3] : ''}` : null;
  }).filter(Boolean);
}
async function findPi(order, sk){
  if (/^pi_[A-Za-z0-9]{8,}$/.test(order)) return stripeApi('GET', 'payment_intents/' + order + '?expand[]=latest_charge', sk);
  const q = encodeURIComponent(`metadata['order_number']:'${order}'`);
  const r = await stripeApi('GET', 'payment_intents/search?query=' + q + '&expand[]=data.latest_charge', sk);
  return (r.data && r.data[0]) || null;
}
function shippedHtml(order, items, carrier, tracking, link){
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#f4f1ea;color:#16140f;border:1px solid #e7e0d6;">
    <div style="padding:28px 32px;border-bottom:1px solid #e7e0d6;"><div style="font-family:Georgia,'Times New Roman',serif;font-size:26px;">Knit<span style="font-style:italic;color:#c2552c;">ly</span></div></div>
    <div style="padding:32px;">
      <p style="font-size:11px;letter-spacing:2.5px;color:#c2552c;text-transform:uppercase;margin:0 0 12px;">Commande ${esc(order)}</p>
      <h1 style="font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;margin:0 0 18px;font-weight:normal;">Votre commande est expédiée.</h1>
      <p style="font-size:15px;line-height:1.65;color:#6a6457;margin:0 0 20px;">Votre colis a été remis à ${esc(carrier.name)} depuis notre stock en France.</p>
      <p style="font-size:14px;margin:0 0 6px;color:#6a6457;">${items.map(esc).join('<br>')}</p>
      <div style="background:#fff;border:1px solid #e7e0d6;padding:16px 18px;margin:18px 0;">
        <p style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#8a8175;margin:0 0 6px;">Numéro de suivi</p>
        <p style="font-size:20px;font-family:'Courier New',monospace;letter-spacing:2px;margin:0;">${esc(tracking)}</p>
      </div>
      ${link ? `<div style="text-align:center;margin:24px 0 0;"><a href="${esc(link)}" style="display:inline-block;background:#16140f;color:#f4f1ea;text-decoration:none;padding:15px 30px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:bold;">Suivre mon colis →</a></div>` : ''}
    </div>
    <div style="padding:20px 32px;border-top:1px solid #e7e0d6;text-align:center;"><p style="font-size:11px;color:#8a8175;margin:0;">Knitly · Expédié depuis la France · Une question ? Répondez simplement à cet email.</p></div>
  </div>`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });
  const h = event.headers || {};
  if (!sameOrigin(h)) return json(403, { error: 'Origine refusée' });
  const ip = clientIp(h);
  if (throttled('all:' + ip, 30, 15 * 60 * 1000)) return json(429, { error: 'Trop de requêtes' });

  const adminKey = (process.env.ADMIN_KEY || '').trim();
  const sk = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (adminKey.length < 16 || !sk) return json(500, { error: 'ADMIN_KEY (16 caractères min.) ou STRIPE_SECRET_KEY absente dans Netlify.' });
  if (!safeEq(String(h['x-knitly-admin'] || ''), adminKey)){
    if (throttled('fail:' + ip, 5, 15 * 60 * 1000)) return json(429, { error: 'Trop d\'essais, réessayez dans 15 min.' });
    return json(401, { error: 'Clé administrateur incorrecte' });
  }

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch(_) { return json(400, { error: 'JSON invalide' }); }
  for (const k of Object.keys(b || {})) if (!ALLOWED_KEYS.has(k)) return json(400, { error: 'Champ non autorisé' });
  const order = String(b.order || '').trim().toUpperCase().replace(/^PI_/, 'pi_');
  if (!/^KN-[A-Z0-9]{8}$/.test(order) && !/^pi_[A-Za-z0-9]{8,}$/.test(order)) return json(400, { error: 'N° de commande invalide (format KN-XXXXXXXX)' });

  try {
    const pi = await findPi(order, sk);
    if (!pi) return json(404, { error: 'Commande introuvable (la recherche Stripe peut prendre ~1 min après le paiement).' });
    const md = pi.metadata || {};
    const ch = pi.latest_charge && typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
    const email = pi.receipt_email || (ch && ch.billing_details && ch.billing_details.email) || '';
    const sh = pi.shipping || {}; const a = sh.address || {};
    const summary = {
      order: md.order_number || order, status: pi.status, amount: pi.amount,
      items: itemsLabel(md.ref), email,
      name: sh.name || '', phone: sh.phone || '',
      address: [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join(', '),
      shipped: md.knitly_tracking ? { tracking: md.knitly_tracking, carrier: md.knitly_carrier, at: md.knitly_shipped_at } : null,
    };
    if (b.action === 'lookup') return json(200, summary);
    if (b.action !== 'send') return json(400, { error: 'Action inconnue' });

    if (pi.status !== 'succeeded') return json(409, { error: 'Paiement non confirmé — ne pas expédier.' });
    const carrier = CARRIERS[b.carrier];
    if (!carrier) return json(400, { error: 'Transporteur inconnu' });
    const tracking = String(b.tracking || '').replace(/\s+/g, '').toUpperCase();
    if (!/^[A-Z0-9]{8,30}$/.test(tracking)) return json(400, { error: 'N° de suivi invalide (8 à 30 lettres/chiffres)' });
    if (md.knitly_tracking === tracking && b.force !== true) return json(409, { error: 'Cet email de suivi a déjà été envoyé.', shipped: summary.shipped });
    if (!EMAIL_RE.test(email)) return json(422, { error: 'Pas d\'email client sur ce paiement.' });

    const apiKey = (process.env.BREVO_API_KEY || '').trim();
    const sender = (process.env.BREVO_SENDER || '').trim();
    if (!apiKey || !EMAIL_RE.test(sender)) return json(500, { error: 'Brevo non configuré (BREVO_API_KEY / BREVO_SENDER).' });

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: sender, name: (process.env.BREVO_SENDER_NAME || 'Knitly').trim() }, replyTo: { email: (process.env.REPLY_TO || process.env.CONTACT_INBOX || 'studio.knitly@gmail.com').trim() },
        to: [{ email }],
        subject: `Votre commande ${summary.order} est expédiée — Knitly`,
        htmlContent: shippedHtml(summary.order, summary.items, carrier, tracking, carrier.url(tracking)),
      }),
    });
    if (!res.ok){ console.error('[ship-notify] Brevo', res.status, (await res.text()).slice(0, 300)); return json(502, { error: 'Envoi refusé par Brevo — voir les logs Netlify.' }); }

    await stripeApi('POST', 'payment_intents/' + pi.id, sk, {
      'metadata[knitly_tracking]': tracking, 'metadata[knitly_carrier]': b.carrier,
      'metadata[knitly_shipped_at]': new Date().toISOString(),
    });
    console.log('[ship-notify] email de suivi envoyé', summary.order);
    return json(200, { ok: true, order: summary.order, tracking });
  } catch(err){
    console.error('[ship-notify] erreur', err && err.message);
    return json(500, { error: 'Erreur serveur — voir les logs Netlify.' });
  }
};
