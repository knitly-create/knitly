// ============================================================
//  KNITLY — Formulaire de contact → email dans la boîte du studio
//  Netlify Function
// ============================================================
//  Variables : BREVO_API_KEY, BREVO_SENDER (adresse vérifiée), BREVO_SENDER_NAME,
//              CONTACT_INBOX (optionnel, défaut studio.knitly@gmail.com)
//  Protections : même origine, corps ≤ 12 Ko, champs autorisés, longueurs max,
//  piège à robots, 5 messages / 10 min par IP. Si Brevo n'est pas configuré,
//  renvoie { sent:false } et le site bascule sur le mailto de secours.
// ============================================================

const DEFAULT_INBOX = 'studio.knitly@gmail.com';
const ALLOWED_KEYS = new Set(['email', 'subject', 'message', 'website']);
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
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
function esc(s){ return String(s || '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])); }

function messageHtml({ email, subject, message }){
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#faf7f2;color:#1c1814;border:1px solid #e7e0d6;">
    <div style="padding:26px 30px;border-bottom:1px solid #e7e0d6;">
      <div style="font-family:Georgia,serif;font-size:24px;letter-spacing:.5px;">Knitly</div>
      <p style="font-size:11px;letter-spacing:2px;color:#c2552c;text-transform:uppercase;margin:6px 0 0;">Nouveau message — formulaire contact</p>
    </div>
    <div style="padding:28px 30px;">
      <table style="width:100%;border-collapse:collapse;font-size:15px;">
        <tr><td style="padding:6px 0;color:#8a8175;width:90px;">De</td><td style="padding:6px 0;"><strong>${esc(email)}</strong></td></tr>
        <tr><td style="padding:6px 0;color:#8a8175;">Objet</td><td style="padding:6px 0;">${esc(subject) || '<em>(sans objet)</em>'}</td></tr>
      </table>
      <div style="margin:20px 0 0;padding:18px 20px;background:#fff;border:1px solid #e7e0d6;font-size:15px;line-height:1.6;white-space:pre-wrap;">${esc(message)}</div>
    </div>
    <div style="padding:18px 30px;border-top:1px solid #e7e0d6;text-align:center;">
      <p style="font-size:11px;color:#8a8175;letter-spacing:1px;margin:0;">Répondez à cet email pour répondre directement au client.</p>
    </div>
  </div>`;
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });
  const h = event.headers || {};
  if (!sameOrigin(h)) return json(403, { error: 'Origine refusée' });

  const raw = event.body || '';
  if (raw.length > 12 * 1024) return json(413, { error: 'Message trop long' });
  let b;
  try { b = JSON.parse(raw); } catch(_) { return json(400, { error: 'JSON invalide' }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json(400, { error: 'Format invalide' });
  for (const k of Object.keys(b)) if (!ALLOWED_KEYS.has(k)) return json(400, { error: 'Champ non autorisé' });
  if (b.website) return json(200, { sent: true });            // piège à robots

  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const subject = (typeof b.subject === 'string' ? b.subject : '').replace(/[\r\n]+/g, ' ').trim().slice(0, 150);
  const message = (typeof b.message === 'string' ? b.message : '').trim();
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json(400, { error: 'Email invalide' });
  if (!message) return json(400, { error: 'Message vide' });
  if (message.length > 5000) return json(400, { error: 'Message trop long (5000 caractères max)' });

  if (throttled('ip:' + clientIp(h), 5, 10 * 60 * 1000)) return json(429, { error: 'Trop de messages, réessayez plus tard.' });

  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  const sender = (process.env.BREVO_SENDER || '').trim();
  const senderName = (process.env.BREVO_SENDER_NAME || 'Knitly').trim();
  const inbox = (process.env.CONTACT_INBOX || DEFAULT_INBOX).trim();

  if (!apiKey || !sender || !EMAIL_RE.test(sender)){
    console.warn('[contact] Brevo non configuré ou BREVO_SENDER invalide — secours mailto côté site');
    return json(200, { sent: false });
  }

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { email: sender, name: senderName },
        to: [{ email: inbox }],
        replyTo: { email },
        subject: `Contact Knitly — ${subject || 'Nouveau message'}`,
        htmlContent: messageHtml({ email, subject, message }),
      }),
    });
    if (!res.ok){
      console.error('[contact] envoi refusé par Brevo', res.status, (await res.text()).slice(0, 300));
      return json(200, { sent: false });
    }
    return json(200, { sent: true });
  } catch(err){
    console.error('[contact] exception', err && err.message);
    return json(200, { sent: false });
  }
};
