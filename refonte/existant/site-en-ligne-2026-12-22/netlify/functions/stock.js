// ============================================================
//  KNITLY — stock en direct pour les pages du site (GET, public)
// ------------------------------------------------------------
//  Renvoie le nombre de pochettes vendables par article, recalculé depuis les
//  paiements Stripe confirmés (netlify/lib/stock.js). Aucune donnée client.
//  Si Stripe ne répond pas, la réponse le dit (source: "indisponible") et les
//  pages gardent leurs valeurs ; le paiement, lui, revérifie toujours le stock.
// ============================================================
const { stockActuel } = require('../lib/stock.js');

const reponse = (statusCode, obj, cache) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': cache ? 'public, max-age=0, must-revalidate' : 'no-store',
    ...(cache ? { 'Netlify-CDN-Cache-Control': 'public, s-maxage=20, stale-while-revalidate=40' } : {}),
  },
  body: JSON.stringify(obj),
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return reponse(405, { error: 'Méthode non autorisée' });
  const secret = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!secret) return reponse(200, { source: 'indisponible' });
  try {
    const { stock } = await stockActuel(secret);
    return reponse(200, { source: 'stripe', stock, maj: new Date().toISOString() }, true);
  } catch (err) {
    console.error('[stock] lecture impossible', err && err.message);
    return reponse(200, { source: 'indisponible' });
  }
};
