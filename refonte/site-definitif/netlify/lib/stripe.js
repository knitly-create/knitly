// ============================================================
//  KNITLY — accès à l'API Stripe, partagé par les fonctions Netlify
// ------------------------------------------------------------
//  Pas de dépendance : fetch natif de Node. Ce dossier (netlify/lib) n'est pas
//  une fonction : il est inclus par les fonctions qui le requièrent, et la règle
//  « /netlify/* → 404 » de netlify.toml l'empêche d'être servi publiquement.
// ============================================================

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

// Recherche de PaymentIntents (index Stripe : ~1 min de retard), toutes pages
// jusqu'à `max` résultats. `charge` : joint le dernier paiement (remboursements).
async function chercherPaiements(secret, query, { max = 1000, charge = false } = {}){
  const tous = [];
  let page = null;
  while (tous.length < max){
    let url = 'payment_intents/search?limit=100&query=' + encodeURIComponent(query);
    if (charge) url += '&' + encodeURIComponent('expand[]') + '=' + encodeURIComponent('data.latest_charge');
    if (page) url += '&page=' + encodeURIComponent(page);
    const r = await stripeApi('GET', url, secret);
    for (const pi of (r && r.data) || []) tous.push(pi);
    if (!r || !r.has_more || !r.next_page) break;
    page = r.next_page;
  }
  return tous;
}

// PaymentIntents des dernières minutes, lus par la liste (temps réel, sans le
// retard de l'index de recherche).
async function paiementsRecents(secret, secondes = 900, { charge = false } = {}){
  const depuis = Math.floor(Date.now() / 1000) - secondes;
  let url = 'payment_intents?limit=100&' + encodeURIComponent('created[gte]') + '=' + depuis;
  if (charge) url += '&' + encodeURIComponent('expand[]') + '=' + encodeURIComponent('data.latest_charge');
  const r = await stripeApi('GET', url, secret);
  return (r && r.data) || [];
}

// Fusionne plusieurs listes de PaymentIntents sans doublon.
function fusionner(...listes){
  const vus = new Map();
  for (const l of listes) for (const pi of l || []) if (pi && pi.id && !vus.has(pi.id)) vus.set(pi.id, pi);
  return [...vus.values()];
}

module.exports = { encodeForm, stripeApi, chercherPaiements, paiementsRecents, fusionner };
