// ============================================================
//  KNITLY — Création d'une session de paiement Stripe UNIQUE
//  Netlify Function (serverless) — aucun serveur à gérer.
// ============================================================
//
//  Reçoit le panier complet → crée UNE seule page de paiement
//  Stripe avec tous les articles, les remises et la livraison.
//
//  ⚙️  CONFIGURATION (1 seule chose à faire) :
//     Dans Netlify → Site settings → Environment variables,
//     ajoute :  STRIPE_SECRET_KEY = sk_live_xxxxx
//     (ta clé secrète Stripe, dispo dans Stripe → Développeurs → Clés API)
//
//  Tout le reste (prix, remises, livraison) est calculé ICI,
//  côté serveur, pour que le client ne puisse rien trafiquer.
// ============================================================

// ----- Catalogue prix (source de vérité, en centimes) -----
const PRICES = { court: 1990, grand: 2790 };  // 19,90 € / 27,90 €
const COLOR_NAMES = {
  ember: 'Ember', klein: 'Klein', aura: 'Aura', cognac: 'Cognac',
  shadow: 'Shadow', volt: 'Volt', glacial: 'Glacial', neon_rose: 'Neon Rose',
};
const SHIPPING_FLAT = 499; // 4,99 €
const ALLOWED_COUNTRIES = ['FR', 'BE', 'CH', 'LU', 'MC'];

// Parse "ember_court" → { color:'ember', format:'court' }
function parseId(id){
  const m = String(id).match(/^([a-z_]+)_(court|grand)$/);
  if (!m) return null;
  const format = m[2];
  const color = id.slice(0, id.length - format.length - 1);
  if (!PRICES[format] || !COLOR_NAMES[color]) return null;
  return { color, format };
}

// x-www-form-urlencoded encoder for nested Stripe params
function encodeForm(obj, prefix, out){
  out = out || [];
  for (const key in obj){
    const val = obj[key];
    const k = prefix ? `${prefix}[${key}]` : key;
    if (val === null || val === undefined) continue;
    if (typeof val === 'object') encodeForm(val, k, out);
    else out.push(`${encodeURIComponent(k)}=${encodeURIComponent(val)}`);
  }
  return out;
}

async function stripeApi(path, secret, params){
  const res = await fetch('https://api.stripe.com/v1/' + path, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + secret,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: encodeForm(params).join('&'),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : 'Stripe error');
  return data;
}

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };

  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret){
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'STRIPE_SECRET_KEY manquante. Ajoute-la dans Netlify → Environment variables.' }) };
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch(_) { return { statusCode: 400, headers, body: JSON.stringify({ error: 'JSON invalide' }) }; }

  const items = Array.isArray(body.items) ? body.items : [];
  const promo = String(body.promo || '').toUpperCase();
  const duoFlag = body.duo === true;
  const email = body.email || undefined;

  // ---- Build line items + compute totals SERVER-SIDE ----
  const lineItems = [];
  let subtotal = 0, unitCount = 0, cheapestUnit = Infinity;
  const refParts = [];

  for (const it of items){
    const parsed = parseId(it.id);
    const qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
    if (!parsed) continue;
    const unit = PRICES[parsed.format];
    subtotal += unit * qty;
    unitCount += qty;
    cheapestUnit = Math.min(cheapestUnit, unit);
    refParts.push(`${it.id}x${qty}`);

    const sizeLabel = parsed.format === 'court' ? 'Court 40 cm' : 'Grand 80 cm';
    lineItems.push({
      quantity: qty,
      price_data: {
        currency: 'eur',
        unit_amount: unit,
        product_data: { name: `Knitly ${COLOR_NAMES[parsed.color]} — ${sizeLabel}` },
      },
    });
  }

  if (lineItems.length === 0){
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Panier vide ou invalide' }) };
  }

  // ---- Discount (server-side, authoritative) ----
  // Duo deal is gated by the duo flag AND a genuine 2-item order (exactly 2
  // distinct items, 2 units total). It is NOT triggerable by a typed code.
  const isDuo = duoFlag && lineItems.length === 2 && unitCount === 2;
  let discount = 0, discountLabel = '';
  if (isDuo){
    discount = Math.round(cheapestUnit * 0.20);
    discountLabel = 'Offre Duo (−20%)';
  } else if (promo === 'KNITLY5' && subtotal >= 1990){
    discount = 500;
    discountLabel = 'KNITLY5';
  }

  // ---- Shipping: free ONLY for a genuine duo order, flat otherwise ----
  const shipping = isDuo ? 0 : SHIPPING_FLAT;

  const origin = event.headers.origin || (event.headers.host ? 'https://' + event.headers.host : '');

  try {
    // Ad-hoc one-time coupon for the exact discount (no pre-config needed in Stripe)
    let discounts;
    if (discount > 0){
      const coupon = await stripeApi('coupons', secret, {
        amount_off: discount, currency: 'eur', duration: 'once',
        name: discountLabel,
      });
      discounts = [{ coupon: coupon.id }];
    }

    const params = {
      mode: 'payment',
      payment_method_types: ['card', 'revolut_pay'],
      locale: 'fr',
      submit_type: 'pay',
      billing_address_collection: 'auto',
      custom_text: {
        submit: { message: 'Paiement sécurisé. Pochettes expédiées depuis notre stock en France.' },
        shipping_address: { message: 'Livraison en France métropolitaine, Belgique, Suisse, Luxembourg et Monaco.' },
      },
      line_items: lineItems,
      shipping_address_collection: { allowed_countries: ALLOWED_COUNTRIES },
      phone_number_collection: { enabled: true },
      success_url: (origin || '') + '/account.html?paid=1&session_id={CHECKOUT_SESSION_ID}',
      cancel_url: (origin || '') + '/checkout.html',
      metadata: { ref: refParts.join('+').slice(0, 480), promo: isDuo ? 'DUO' : (promo || 'aucun') },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: shipping, currency: 'eur' },
          display_name: shipping === 0 ? 'Livraison suivie offerte (offre Duo)' : 'Livraison suivie',
          delivery_estimate: {
            minimum: { unit: 'business_day', value: 5 },
            maximum: { unit: 'business_day', value: 6 },
          },
        },
      }],
    };
    if (email) params.customer_email = email;
    if (discounts) params.discounts = discounts;

    const session = await stripeApi('checkout/sessions', secret, params);
    return { statusCode: 200, headers, body: JSON.stringify({ url: session.url, id: session.id }) };
  } catch(err){
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message || 'Erreur Stripe' }) };
  }
};
