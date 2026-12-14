// ============================================================
//  KNITLY — Ancienne page de paiement Stripe Checkout : DÉSACTIVÉE
// ------------------------------------------------------------
//  Le site n'appelle plus cette fonction depuis la refonte : le paiement passe
//  par commande.html et create-payment-intent.js (Payment Element, Apple Pay,
//  Google Pay), qui vérifie le stock et les codes de bienvenue personnels.
//
//  Restée en ligne, l'ancienne version acceptait le code générique « KNITLY5 »
//  (−5 € sans limite) et des coloris épuisés : n'importe qui pouvait l'appeler
//  directement. Elle répond donc désormais sans rien créer chez Stripe.
//  Aucun appel n'a été relevé dans les journaux Netlify avant la désactivation.
//
//  Version d'origine conservée : refonte/existant/site-en-ligne-v5/netlify/
//  functions/create-checkout.js (et branche claude/sauvegarde-production-2026-12-14).
// ============================================================
exports.handler = async () => ({
  statusCode: 410,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify({ error: 'Cette page de paiement a été remplacée. Passez commande sur https://knitly.fr/commande.html. Aucun débit effectué.' }),
});
