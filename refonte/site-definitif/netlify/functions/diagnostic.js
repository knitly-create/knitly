// ============================================================
//  KNITLY — Diagnostic de configuration (outil propriétaire)
//  Netlify Function — utilisée par diagnostic.html, protégée par ADMIN_KEY
// ============================================================
//  action "check" (lecture seule) :
//    - variables Netlify présentes / format / mode test-live (jamais les valeurs secrètes)
//    - Stripe : la clé secrète fonctionne, compte activé, webhook de CE site
//      (URL + événement payment_intent.succeeded), domaine enregistré pour
//      Apple Pay / Google Pay, dernières commandes et emails envoyés
//    - Brevo : la clé fonctionne, l'expéditeur BREVO_SENDER est validé
//  actions déclenchées par le propriétaire (non destructives) :
//    "test-email"      → email de test vers la boîte du studio uniquement
//    "register-domain" → enregistre CE domaine chez Stripe (Apple Pay / Google Pay)
//    "create-webhook"  → crée le webhook Stripe de CE site s'il n'existe pas
// ============================================================

const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;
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
const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });
function modeOf(key, kind){
  if (!key) return 'missing';
  if (new RegExp('^(' + kind + '|rk)_live_').test(key)) return 'live';
  if (new RegExp('^(' + kind + '|rk)_test_').test(key)) return 'test';
  return 'invalid';
}
function enc(obj){
  const out = [];
  for (const k in obj){
    const v = obj[k];
    if (Array.isArray(v)) v.forEach((x, i) => out.push(encodeURIComponent(k + '[' + i + ']') + '=' + encodeURIComponent(x)));
    else if (v !== undefined && v !== null) out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
  }
  return out.join('&');
}
async function stripeApi(method, path, sk, params){
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + sk, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : enc(params || {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || ('Stripe ' + res.status));
  return data;
}
async function brevoApi(path, key, opts){
  const res = await fetch('https://api.brevo.com/v3/' + path, {
    method: (opts && opts.method) || 'GET',
    headers: { 'api-key': key, accept: 'application/json', 'Content-Type': 'application/json' },
    body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const txt = await res.text(); let data = null;
  try { data = JSON.parse(txt); } catch(_){}
  if (!res.ok) throw new Error((data && data.message) || ('Brevo ' + res.status));
  return data || {};
}
async function attempt(fn){ try { return await fn(); } catch(e){ return { ok: false, error: String((e && e.message) || e).slice(0, 300) }; } }
const pmdState = d => ({ enabled: !!d.enabled, apple_pay: d.apple_pay && d.apple_pay.status, google_pay: d.google_pay && d.google_pay.status });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });
  const h = event.headers || {};
  if (!sameOrigin(h)) return json(403, { error: 'Origine refusée' });
  const ip = clientIp(h);
  if (throttled('all:' + ip, 30, 15 * 60 * 1000)) return json(429, { error: 'Trop de requêtes' });

  const adminKey = (process.env.ADMIN_KEY || '').trim();
  if (adminKey.length < 16) return json(500, { error: 'ADMIN_KEY absente ou trop courte (16 caractères minimum) dans Netlify.' });
  if (!safeEq(String(h['x-knitly-admin'] || ''), adminKey)){
    if (throttled('fail:' + ip, 5, 15 * 60 * 1000)) return json(429, { error: 'Trop d\'essais, réessayez dans 15 min.' });
    return json(401, { error: 'Clé administrateur incorrecte' });
  }

  let b;
  try { b = JSON.parse(event.body || '{}'); } catch(_) { return json(400, { error: 'JSON invalide' }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json(400, { error: 'Format invalide' });

  const host = String(h.host || '').toLowerCase();
  const hookUrl = 'https://' + host + '/.netlify/functions/stripe-webhook';
  const sk = (process.env.STRIPE_SECRET_KEY || '').trim();
  const whsec = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const pkEnv = (process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
  const bk = (process.env.BREVO_API_KEY || '').trim();
  const sender = (process.env.BREVO_SENDER || '').trim();
  const inbox = (process.env.ORDER_INBOX || process.env.CONTACT_INBOX || 'studio.knitly@gmail.com').trim();
  const skMode = modeOf(sk, 'sk');
  const skOk = skMode === 'live' || skMode === 'test';
  const action = b.action || 'check';

  if (action === 'check'){
    const out = {
      host, hookUrl,
      env: {
        stripeSecret: skMode,
        stripePublishableEnv: pkEnv ? modeOf(pkEnv, 'pk') : 'absent',
        webhookSecret: whsec ? (/^whsec_/.test(whsec) ? 'ok' : 'invalid') : 'missing',
        brevoKey: bk ? 'ok' : 'missing',
        brevoSender: sender ? (EMAIL_RE.test(sender) ? 'ok' : 'invalid') : 'missing',
        brevoSenderValue: sender,
        inbox,
      },
    };
    if (skOk){
      out.stripeAccount = await attempt(async () => {
        const a = await stripeApi('GET', 'account', sk);
        return { ok: true, id: a.id, country: a.country, name: (a.business_profile && a.business_profile.name) || (a.settings && a.settings.dashboard && a.settings.dashboard.display_name) || '', charges_enabled: !!a.charges_enabled, payouts_enabled: !!a.payouts_enabled, details_submitted: !!a.details_submitted };
      });
      out.webhook = await attempt(async () => {
        const r = await stripeApi('GET', 'webhook_endpoints?limit=100', sk);
        const e = (r.data || []).find(x => x.url === hookUrl);
        if (!e) return { ok: false, found: false, others: (r.data || []).map(x => x.url).slice(0, 5) };
        const evOk = (e.enabled_events || []).some(v => v === 'payment_intent.succeeded' || v === '*');
        return { ok: e.status === 'enabled' && evOk, found: true, id: e.id, status: e.status, events: e.enabled_events };
      });
      out.domain = await attempt(async () => {
        const r = await stripeApi('GET', 'payment_method_domains?domain_name=' + encodeURIComponent(host), sk);
        const d = (r.data || [])[0];
        if (!d) return { ok: false, found: false };
        const s = pmdState(d);
        return { ok: s.enabled && s.apple_pay === 'active' && s.google_pay === 'active', found: true, id: d.id, ...s };
      });
      out.orders = await attempt(async () => {
        const r = await stripeApi('GET', 'payment_intents?limit=20', sk);
        return { ok: true, list: (r.data || []).filter(p => p.metadata && p.metadata.ref).slice(0, 10).map(p => ({
          order: p.metadata.order_number || null, amount: p.amount, status: p.status, created: p.created,
          shipping: !!(p.shipping && p.shipping.address && p.shipping.address.line1),
          mailCustomer: p.metadata.knitly_mail_customer === '1', mailOwner: p.metadata.knitly_mail_owner === '1',
          tracking: !!p.metadata.knitly_tracking,
        })) };
      });
    }
    if (bk){
      out.brevoAccount = await attempt(async () => {
        const a = await brevoApi('account', bk);
        return { ok: true, email: a.email || '', plans: (a.plan || []).map(p => (p.type || '') + (p.credits != null ? ' · ' + p.credits + ' crédits' : '')) };
      });
      out.brevoSenderCheck = await attempt(async () => {
        const r = await brevoApi('senders', bk);
        const s = (r.senders || []).find(x => String(x.email || '').toLowerCase() === sender.toLowerCase());
        return s ? { ok: s.active === true, found: true, active: s.active === true, name: s.name || '' } : { ok: false, found: false, known: (r.senders || []).map(x => x.email).slice(0, 5) };
      });
    }
    return json(200, out);
  }

  if (action === 'test-email'){
    if (!bk || !EMAIL_RE.test(sender)) return json(400, { error: 'BREVO_API_KEY ou BREVO_SENDER manquant ou invalide.' });
    const r = await attempt(async () => {
      const d = await brevoApi('smtp/email', bk, { method: 'POST', body: {
        sender: { email: sender, name: (process.env.BREVO_SENDER_NAME || 'Knitly').trim() },
        to: [{ email: inbox }],
        subject: 'Test Knitly — configuration des emails',
        htmlContent: '<p>Email de test envoyé depuis la page diagnostic de Knitly (' + new Date().toISOString() + ').</p><p>Si vous lisez ce message, l’envoi par Brevo fonctionne.</p>',
      } });
      return { ok: true, messageId: d.messageId || null, to: inbox };
    });
    return json(r.ok ? 200 : 502, r);
  }

  if (action === 'register-domain'){
    if (!skOk) return json(400, { error: 'STRIPE_SECRET_KEY absente ou invalide.' });
    if (!host.includes('.') || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) || host.includes(':')) return json(400, { error: 'Domaine non éligible : ' + host });
    const r = await attempt(async () => {
      const list = await stripeApi('GET', 'payment_method_domains?domain_name=' + encodeURIComponent(host), sk);
      let d = (list.data || [])[0], created = false, revalidated = false;
      if (!d){ d = await stripeApi('POST', 'payment_method_domains', sk, { domain_name: host }); created = true; }
      else if (!(d.apple_pay && d.apple_pay.status === 'active')){ d = await stripeApi('POST', 'payment_method_domains/' + d.id + '/validate', sk, {}); revalidated = true; }
      return { ok: true, created, revalidated, mode: skMode, domain: host, ...pmdState(d) };
    });
    return json(r.ok ? 200 : 502, r);
  }

  if (action === 'create-webhook'){
    if (!skOk) return json(400, { error: 'STRIPE_SECRET_KEY absente ou invalide.' });
    const r = await attempt(async () => {
      const list = await stripeApi('GET', 'webhook_endpoints?limit=100', sk);
      const e = (list.data || []).find(x => x.url === hookUrl);
      if (e) return { ok: true, exists: true, id: e.id, status: e.status, mode: skMode };
      const c = await stripeApi('POST', 'webhook_endpoints', sk, { url: hookUrl, enabled_events: ['payment_intent.succeeded'], description: 'Knitly — confirmation de commande' });
      return { ok: true, created: true, id: c.id, mode: skMode, secret: c.secret };
    });
    return json(r.ok ? 200 : 502, r);
  }

  return json(400, { error: 'Action inconnue' });
};
