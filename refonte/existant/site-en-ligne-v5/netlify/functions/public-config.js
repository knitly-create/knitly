// ============================================================
//  KNITLY — Clé PUBLIQUE Stripe servie depuis Netlify
//  Netlify Function — GET /.netlify/functions/public-config
// ============================================================
//  Variable (optionnelle) : STRIPE_PUBLISHABLE_KEY = pk_test_… ou pk_live_…
//  Permet de passer le site en mode TEST puis en LIVE en changeant uniquement
//  les variables Netlify (avec STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET),
//  sans modifier le code. Absente → le site utilise payment-config.js.
//  Une clé publique n'est pas secrète : elle est faite pour le navigateur.
// ============================================================

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD'){
    return { statusCode: 405, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Méthode non autorisée' }) };
  }
  const pk = (process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ publishableKey: /^pk_(live|test)_[A-Za-z0-9]+$/.test(pk) ? pk : null }),
  };
};
