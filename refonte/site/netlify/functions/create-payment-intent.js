// ============================================================
//  KNITLY — PaymentIntent pour le paiement intégré (Payment Element + wallets)
//  Netlify Function
// ============================================================
//  Reçoit le panier → calcule le montant CÔTÉ SERVEUR → crée (ou réutilise)
//  un PaymentIntent → renvoie le client_secret.
//
//  Variable : STRIPE_SECRET_KEY = sk_live_… (ou sk_test_… pour tester)
//
//  Réutilisation : si le navigateur renvoie {piId, clientSecret} d'un paiement
//  encore ouvert (requires_payment_method) ET que le secret correspond, on met
//  à jour ce PaymentIntent au lieu d'en créer un nouveau (évite les dizaines
//  de paiements « incomplets » dans le tableau de bord Stripe).
//
//  KNITLY5 : codes UNIQUES à usage unique (KNITLY5-XXXXXXYYYYYY), envoyés par
//  l'email de bienvenue (subscribe.js). Ici : signature vérifiée (PROMO_SECRET,
//  sinon ADMIN_KEY) puis refus si un paiement RÉUSSI porte déjà ce code
//  (recherche Stripe). Le code générique « KNITLY5 » seul est refusé.
//  Limite connue : l'index de recherche Stripe a ~1 min de retard ; deux paiements
//  quasi simultanés avec le même code pourraient tous deux passer.
// ============================================================

const PRICES = { court: 1990, grand: 2790 };
const COLOR_NAMES = {
  ember: 'Ember', klein: 'Klein', aura: 'Aura', cognac: 'Cognac',
  shadow: 'Shadow', volt: 'Volt', glacial: 'Glacial', neon_rose: 'Neon Rose',
};
const SHIPPING_FLAT = 499;
// Stock vendable : MÊMES valeurs que js/boutique.js (outils/tests-regles.cjs
// vérifie qu'elles concordent). Un article à 0, ou une quantité au-delà du
// stock, est refusé ici même si le navigateur l'envoie (panier ancien ou modifié).
const STOCK = {
  neon_rose: { court: 3, grand: 0 }, volt: { court: 3, grand: 0 },
  ember: { court: 0, grand: 0 }, klein: { court: 0, grand: 0 }, aura: { court: 0, grand: 0 },
  cognac: { court: 0, grand: 0 }, shadow: { court: 0, grand: 0 }, glacial: { court: 0, grand: 0 },
};
const crypto = require('crypto');
const K5_ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const K5_RE = /^KNITLY5-([2-9A-HJKMNP-Z]{6})([2-9A-HJKMNP-Z]{6})$/;
function k5Sig(nonce, secret){
  const h = crypto.createHmac('sha256', secret).update('knitly5:' + nonce).digest();
  let out = ''; for (let i = 0; i < 6; i++) out += K5_ALPHA[h[i] % K5_ALPHA.length];
  return out;
}
function k5Valid(code, secret){
  const m = K5_RE.exec(code);
  if (!m || !secret || secret.length < 16) return false;
  const a = Buffer.from(m[2]), b = Buffer.from(k5Sig(m[1], secret));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;

function parseId(id){
  const m = String(id).match(/^([a-z_]+)_(court|grand)$/);
  if (!m) return null;
  const format = m[2];
  const color = String(id).slice(0, String(id).length - format.length - 1);
  if (!PRICES[format] || !COLOR_NAMES[color]) return null;
  return { color, format };
}

function encodeForm(obj, prefix, out){
  out = out || [];
  for (const key in obj){
    const val = obj[key];
    const k = prefix ? `${prefix}[${key}]` : key;
    if (val === null || val === undefined) continue;
    if (Array.isArray(val)) val.forEach((v, i) => out.push(`${encodeURIComponent(k + '[' + i + ']')}=${encodeURIComponent(v)}`));
    else if (typeof val === 'object') encodeForm(val, k, out);
    else out.push(`${encodeURIComponent(k)}=${encodeURIComponent(val)}`);
  }
  return out;
}

async function stripeApi(method, path, secret, params){
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : encodeForm(params || {}).join('&'),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : 'Stripe error');
  return data;
}

const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Méthode non autorisée' });

  const secret = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret){
    console.error('[payment-intent] STRIPE_SECRET_KEY manquante');
    return json(500, { error: 'Paiement indisponible (configuration serveur).' });
  }

  const raw = event.body || '';
  if (raw.length > 8 * 1024) return json(413, { error: 'Requête trop volumineuse' });
  let body;
  try { body = JSON.parse(raw); } catch(_) { return json(400, { error: 'JSON invalide' }); }

  if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'Format invalide' });

  // Clé publique (navigateur) et clé secrète (serveur) doivent être du même mode.
  const skMode = /^(sk|rk)_live_/.test(secret) ? 'live' : (/^(sk|rk)_test_/.test(secret) ? 'test' : 'unknown');
  if ((body.pkMode === 'live' || body.pkMode === 'test') && skMode !== 'unknown' && body.pkMode !== skMode){
    console.error('[payment-intent] clés incohérentes : publique', body.pkMode, '/ secrète', skMode);
    return json(409, { error: 'Paiement indisponible : configuration Stripe incohérente (clé publique ' + body.pkMode + ', clé secrète ' + skMode + '). Aucun débit effectué.' });
  }

  const items   = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  const promo   = String(body.promo || '').toUpperCase().slice(0, 20);
  const duoFlag = body.duo === true;
  const email   = typeof body.email === 'string' && EMAIL_RE.test(body.email.trim()) ? body.email.trim() : undefined;

  let subtotal = 0, unitCount = 0, cheapestUnit = Infinity;
  const refParts = [], names = [], perId = new Map();
  for (const it of items){
    const parsed = parseId(it && it.id);
    const qty = Math.max(1, Math.min(20, parseInt(it && it.qty, 10) || 1));
    if (!parsed) continue;
    const unit = PRICES[parsed.format];
    subtotal += unit * qty; unitCount += qty;
    perId.set(it.id, { parsed, qty: (perId.has(it.id) ? perId.get(it.id).qty : 0) + qty });
    cheapestUnit = Math.min(cheapestUnit, unit);
    refParts.push(`${it.id}x${qty}`);
    const sizeLabel = parsed.format === 'court' ? 'Court 40 cm' : 'Long 80 cm';
    names.push(`Knitly ${COLOR_NAMES[parsed.color]} — ${sizeLabel}${qty > 1 ? ` ×${qty}` : ''}`);
  }
  if (subtotal <= 0) return json(400, { error: 'Panier vide ou invalide' });

  // Disponibilité : chaque article, toutes lignes confondues, dans la limite du stock.
  for (const [, { parsed, qty }] of perId){
    const reste = (STOCK[parsed.color] && STOCK[parsed.color][parsed.format]) || 0;
    if (qty > reste){
      const nom = COLOR_NAMES[parsed.color] + (parsed.format === 'court' ? ', 40 cm' : ', 80 cm');
      return json(409, { stockRejected: true, error: (reste > 0
        ? 'Il ne reste que ' + reste + ' pochette' + (reste > 1 ? 's' : '') + ' ' + nom + '.'
        : nom + ' n’est pas disponible pour le moment.') + ' Mettez à jour votre panier pour continuer. Aucun débit effectué.' });
    }
  }

  // Duo : exactement deux pochettes DIFFÉRENTES, une de chaque (CGV, article 4).
  const isDuo = duoFlag && perId.size === 2 && unitCount === 2;
  let discount = 0, discountLabel = '';
  if (isDuo){ discount = Math.round(cheapestUnit * 0.20); discountLabel = 'Offre Duo (−20%)'; }
  else if (K5_RE.test(promo) && subtotal >= 1990){
    const promoSecret = String(process.env.PROMO_SECRET || process.env.ADMIN_KEY || '').trim();
    if (!k5Valid(promo, promoSecret)){
      return json(409, { error: 'Code de bienvenue invalide. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    try {
      const q = encodeURIComponent(`metadata['promo']:'${promo}' AND status:'succeeded'`);
      const found = await stripeApi('GET', 'payment_intents/search?limit=1&query=' + q, secret);
      if (found && Array.isArray(found.data) && found.data.length){
        return json(409, { error: 'Ce code de bienvenue a déjà été utilisé. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
      }
    } catch(err){
      console.error('[payment-intent] vérification KNITLY5 impossible', err && err.message);
      return json(409, { error: 'Vérification du code impossible pour le moment. Réessayez ou retirez le code. Aucun débit effectué.', promoRejected: true });
    }
    discount = 500; discountLabel = 'KNITLY5';
  }
  const shipping = isDuo ? 0 : SHIPPING_FLAT;
  const amount = Math.max(50, subtotal - discount + shipping);

  const fields = {
    amount,
    description: names.join(' + ').slice(0, 500),
    'metadata[ref]': refParts.join('+').slice(0, 480),
    'metadata[promo]': isDuo ? 'DUO' : (promo || 'aucun'),
    'metadata[discount]': String(discount),
    'metadata[shipping]': String(shipping),
    'metadata[source]': 'knitly-site',
  };
  if (email) fields.receipt_email = email;

  try {
    let pi = null;
    // Réutilisation d'un PaymentIntent ouvert appartenant à ce navigateur
    if (/^pi_[A-Za-z0-9]+$/.test(String(body.piId || '')) && typeof body.clientSecret === 'string'){
      try {
        const existing = await stripeApi('GET', 'payment_intents/' + body.piId, secret);
        if (existing.client_secret === body.clientSecret && existing.status === 'requires_payment_method'){
          pi = await stripeApi('POST', 'payment_intents/' + existing.id, secret, fields);
        }
      } catch(_) { pi = null; }
    }
    if (!pi){
      pi = await stripeApi('POST', 'payment_intents', secret, {
        ...fields,
        currency: 'eur',
        // Carte (+ Apple Pay & Google Pay, qui passent par « card ») et Revolut Pay.
        payment_method_types: body.cardOnly === true ? ['card'] : ['card', 'revolut_pay'],
      });
    }
    return json(200, { id: pi.id, clientSecret: pi.client_secret, amount, subtotal, discount, discountLabel, shipping, isDuo });
  } catch(err){
    console.error('[payment-intent] erreur Stripe', err && err.message);
    return json(500, { error: 'Le paiement est momentanément indisponible.' });
  }
};

// Pour les tests (outils/tests-regles.cjs) : stock lu par le serveur.
exports._test = { STOCK };
