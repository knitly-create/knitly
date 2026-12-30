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
//  sinon ADMIN_KEY), puis refus si ce code a déjà servi OU si une commande
//  confirmée existe déjà avec le même email, téléphone ou adresse de livraison
//  (netlify/lib/client.js). Le code générique « KNITLY5 » seul est refusé.
//
//  Codes partenaires (CODES_STUDIO) : un code commun à la communauté d'un
//  partenaire. Seule son empreinte SHA-256 est écrite ici (dépôt public).
//  Remise par pochette, livraison offerte, jusqu'à la date de fin, une seule
//  fois par personne (même email, téléphone ou adresse : netlify/lib/client.js).
//  Il passe avant l'offre duo (plus avantageux) et ne se cumule avec rien.
//
//  Stock : recalculé à chaque paiement depuis les paiements Stripe confirmés
//  (netlify/lib/stock.js). Si Stripe ne répond pas, le paiement est refusé
//  plutôt que de vendre une pochette peut-être épuisée.
// ============================================================

const PRICES = { court: 1990, grand: 2790 };
const COLOR_NAMES = {
  ember: 'Ember', klein: 'Klein', aura: 'Aura', cognac: 'Cognac',
  shadow: 'Shadow', volt: 'Volt', glacial: 'Glacial', neon_rose: 'Neon Rose',
};
const SHIPPING_FLAT = 499;
const crypto = require('crypto');
const { stripeApi } = require('../lib/stripe.js');
const { stockActuel } = require('../lib/stock.js');
const { empreintes, verifierBienvenue, verifierPartenaire } = require('../lib/client.js');
// sha256 : empreinte de « knitly-studio:CODE » ; remise par pochette (centimes) ; fin (UTC).
// Même liste, dans le même ordre, que pricing.js (vérifié par outils/tests-regles.cjs).
const CODES_STUDIO = [
  { sha256: '1dbc3a669c49e75767f83e5b756190a7a092f2748c1ae71ffe872ac3b8db853d', remise: 800, fin: '2027-02-15T23:00:00Z' },   // studio partenaire, jusqu'au 15/02/2027 inclus (heure de Paris)
];
function codeStudio(code){
  if (!/^[A-Z0-9]{4,20}$/.test(code)) return null;
  const h = Buffer.from(crypto.createHash('sha256').update('knitly-studio:' + code).digest('hex'));
  return CODES_STUDIO.find((c) => { const r = Buffer.from(c.sha256); return r.length === h.length && crypto.timingSafeEqual(r, h); }) || null;
}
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
  const tel     = typeof body.tel === 'string' ? body.tel.slice(0, 40) : '';
  const a       = body.adresse && typeof body.adresse === 'object' ? body.adresse : {};
  const adresse = { line1: String(a.line1 || '').slice(0, 200), postal_code: String(a.postal_code || '').slice(0, 20), country: String(a.country || '').slice(0, 2) };
  const empr    = empreintes({ email, tel, adresse });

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

  // Disponibilité : chaque article, toutes lignes confondues, dans la limite du
  // stock recalculé depuis les paiements Stripe confirmés.
  let stock;
  try { stock = (await stockActuel(secret)).stock; }
  catch(err){
    console.error('[payment-intent] stock illisible', err && err.message);
    return json(503, { error: 'Le paiement est momentanément indisponible (vérification du stock impossible). Réessayez dans un instant. Aucun débit effectué.' });
  }
  for (const [id, { parsed, qty }] of perId){
    const reste = stock[id] || 0;
    if (qty > reste){
      const nom = COLOR_NAMES[parsed.color] + (parsed.format === 'court' ? ', 40 cm' : ', 80 cm');
      return json(409, { stockRejected: true, error: (reste > 0
        ? 'Il ne reste que ' + reste + ' pochette' + (reste > 1 ? 's' : '') + ' ' + nom + '.'
        : nom + ' n’est pas disponible pour le moment.') + ' Mettez à jour votre panier pour continuer. Aucun débit effectué.' });
    }
  }

  // Code partenaire : passe avant le duo, jamais cumulé.
  const studio = codeStudio(promo);
  // Duo : exactement deux pochettes DIFFÉRENTES, une de chaque (CGV, article 4).
  const isDuo = !studio && duoFlag && perId.size === 2 && unitCount === 2;
  let discount = 0, discountLabel = '';
  if (studio){
    if (Date.now() >= Date.parse(studio.fin)){
      return json(409, { error: 'Ce code n’est plus valable : l’offre est terminée. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    if (!email){
      return json(409, { error: 'Indiquez votre adresse email pour utiliser ce code. Aucun débit effectué.', promoRejected: true });
    }
    let v;
    try { v = await verifierPartenaire(secret, promo, empr, String(body.piId || '')); }
    catch(err){
      console.error('[payment-intent] vérification du code partenaire impossible', err && err.message);
      return json(409, { error: 'Vérification du code impossible pour le moment. Réessayez ou retirez le code. Aucun débit effectué.', promoRejected: true });
    }
    if (v !== 'ok'){
      return json(409, { error: 'Vous avez déjà utilisé ce code : il est valable une seule fois par personne. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    discount = studio.remise * unitCount; discountLabel = promo;
  }
  else if (isDuo){ discount = Math.round(cheapestUnit * 0.20); discountLabel = 'Offre Duo (−20%)'; }
  else if (K5_RE.test(promo) && subtotal >= 1990){
    const promoSecret = String(process.env.PROMO_SECRET || process.env.ADMIN_KEY || '').trim();
    if (!k5Valid(promo, promoSecret)){
      return json(409, { error: 'Code de bienvenue invalide. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    if (!email){
      return json(409, { error: 'Indiquez votre adresse email pour utiliser le code de bienvenue. Aucun débit effectué.', promoRejected: true });
    }
    let v;
    try { v = await verifierBienvenue(secret, promo, empr, String(body.piId || '')); }
    catch(err){
      console.error('[payment-intent] vérification KNITLY5 impossible', err && err.message);
      return json(409, { error: 'Vérification du code impossible pour le moment. Réessayez ou retirez le code. Aucun débit effectué.', promoRejected: true });
    }
    if (v === 'code-deja-utilise'){
      return json(409, { error: 'Ce code de bienvenue a déjà été utilisé. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    if (v !== 'ok'){
      return json(409, { error: 'Le code de bienvenue est réservé à une première commande. Retirez-le pour continuer. Aucun débit effectué.', promoRejected: true });
    }
    discount = 500; discountLabel = 'KNITLY5';
  }
  const shipping = (isDuo || studio) ? 0 : SHIPPING_FLAT;
  const amount = Math.max(50, subtotal - discount + shipping);

  const fields = {
    amount,
    description: names.join(' + ').slice(0, 500),
    'metadata[ref]': refParts.join('+').slice(0, 480),
    'metadata[promo]': isDuo ? 'DUO' : (promo || 'aucun'),
    'metadata[discount]': String(discount),
    'metadata[shipping]': String(shipping),
    'metadata[source]': 'knitly-site',
    // empreintes du client (code de bienvenue réservé à la première commande)
    'metadata[client_email]': empr.email || '',
    'metadata[client_tel]': empr.tel || '',
    'metadata[client_adresse]': empr.adresse || '',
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
        // Carte, Apple Pay et Google Pay (les deux portefeuilles passent par « card »).
        payment_method_types: ['card'],
      });
    }
    return json(200, { id: pi.id, clientSecret: pi.client_secret, amount, subtotal, discount, discountLabel, shipping, isDuo });
  } catch(err){
    console.error('[payment-intent] erreur Stripe', err && err.message);
    return json(500, { error: 'Le paiement est momentanément indisponible.' });
  }
};

// Pour les tests (outils/tests-regles.cjs).
exports._test = { stock: require('../lib/stock.js'), client: require('../lib/client.js'), CODES_STUDIO };
