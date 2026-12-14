// ============================================================
// KNITLY — Configuration paiement Stripe (Payment Links)
// ============================================================
//
// MODE D'EMPLOI :
//   1. Crée un compte Stripe vérifié sur https://stripe.com
//   2. Dans le dashboard Stripe → "Payment Links", crée 16 liens (un par modèle).
//      Détail complet dans STRIPE-SETUP.md.
//   3. Colle chaque URL ci-dessous à la place du "" correspondant.
//   4. (Optionnel) Crée les codes promo KNITLY5 et DUO20 dans Stripe.
//   5. Sauvegarde — c'est tout. Le site bascule automatiquement en mode "vrai paiement".
//
// TANT QUE LES LIENS NE SONT PAS REMPLIS, le site reste en mode DÉMO
// (un bandeau orange t'avertit en haut du checkout).
//
// ============================================================

window.KNITLY_PAYMENT_CONFIG = {

  // ----- 8 COLORIS × 2 FORMATS = 16 LIENS DE PAIEMENT -----
  // Chaque ligne : "id_du_produit": "https://buy.stripe.com/..."
  //
  // L'ID correspond à colorId_format (ex: ember_court, klein_grand)
  // Tu peux laisser "" pour ceux que tu ne mets pas encore en vente.

  paymentLinks: {
    // COURT — 40 cm (19,90 €) — même lien Stripe pour tous les coloris
    ember_court:     "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    klein_court:     "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    aura_court:      "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    cognac_court:    "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    shadow_court:    "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    volt_court:      "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    glacial_court:   "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",
    neon_rose_court: "https://buy.stripe.com/bJefZi4oegpD5gb8REf7i01",

    // GRAND — 80 cm (27,90 €) — même lien Stripe pour tous les coloris
    ember_grand:     "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    klein_grand:     "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    aura_grand:      "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    cognac_grand:    "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    shadow_grand:    "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    volt_grand:      "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    glacial_grand:   "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
    neon_rose_grand: "https://buy.stripe.com/bJe14oaMC6P3383gk6f7i00",
  },

  // ----- CODES PROMO STRIPE (optionnel) -----
  // Crée-les dans Stripe → "Coupons" puis utilise le CODE (pas l'ID).
  // Laisse "" si tu ne veux pas les utiliser.

  promoCodes: {
    // Code -5€ sur la première commande
    KNITLY5: "KNITLY5",
    // Code -20% sur l'offre duo (auto-appliqué quand l'utilisateur ajoute un Duo)
    DUO20:   "DUO20",
  },

  // ----- DEVISE -----
  currency: "eur",

  // ----- CHECKOUT UNIFIÉ (session Stripe unique) -----
  // Endpoint de la fonction serverless Netlify qui crée UNE seule page
  // de paiement avec tout le panier. Laisse tel quel si tu déploies sur Netlify.
  // Le site essaie d'abord ce checkout unifié ; s'il n'est pas déployé,
  // il retombe sur les Payment Links ci-dessus (1 article = 1 page).
  checkoutEndpoint: "/.netlify/functions/create-checkout",

  // ----- PAIEMENT INTÉGRÉ (Payment Element, DA 100% personnalisée) -----
  // Clé PUBLIABLE Stripe — la SEULE qu'on peut exposer côté navigateur.
  //   Stripe → Développeurs → Clés API → « Clé publiable » (pk_live_... / pk_test_...)
  // Tant qu'elle est vide, le checkout intégré reste en MODE DÉMO
  // (formulaire carte stylé V4, sans débit réel).
  publishableKey: "pk_live_51TYH9gJ6kdVisBATump9r8w3NPGJ4bOMehf7obN3A5WboD06r2axBoWMLiJuQBnCGlczzXGVRtLbG6FwjWsjP4lO00NQY6QvkR",
  paymentIntentEndpoint: "/.netlify/functions/create-payment-intent",

  // ----- URL DE RETOUR APRÈS PAIEMENT -----
  // (Optionnel — Stripe permet de configurer ça côté dashboard aussi)
  // Si tu veux que le client soit redirigé vers une page de remerciement personnalisée,
  // mets son URL ici. Sinon, Stripe affiche sa page de succès par défaut.
  successUrl: "",  // ex: "https://tonsite.com/merci"
  cancelUrl:  "",  // ex: "https://tonsite.com/checkout"

};

// ============================================================
// Helper : check if Stripe mode is active
// ============================================================
window.KNITLY_STRIPE_READY = function(){
  const cfg = window.KNITLY_PAYMENT_CONFIG;
  if (!cfg) return false;
  // Ready if a unified checkout endpoint is set, OR at least one Payment Link is filled in.
  if (cfg.checkoutEndpoint) return true;
  if (!cfg.paymentLinks) return false;
  return Object.values(cfg.paymentLinks).some(url => url && url.startsWith('https://'));
};

// ============================================================
// Helper : le paiement INTÉGRÉ (Payment Element) est-il configuré ?
// (Vrai uniquement si une clé publiable Stripe est présente.)
// ============================================================
window.KNITLY_PAYMENT_ELEMENT_READY = function(){
  const cfg = window.KNITLY_PAYMENT_CONFIG;
  return !!(cfg && typeof cfg.publishableKey === 'string'
    && /^pk_(live|test)_/.test(cfg.publishableKey.trim()));
};

// ============================================================
// Helper : build a Stripe Payment Link URL with prefill
// ============================================================
window.KNITLY_BUILD_STRIPE_URL = function(productId, opts = {}){
  const cfg = window.KNITLY_PAYMENT_CONFIG;
  const base = cfg?.paymentLinks?.[productId];
  if (!base) return null;
  const params = new URLSearchParams();
  if (opts.email) params.set('prefilled_email', opts.email);
  if (opts.promoCode){
    const realCode = cfg.promoCodes?.[opts.promoCode] || opts.promoCode;
    if (realCode) params.set('prefilled_promo_code', realCode);
  }
  if (opts.clientReferenceId) params.set('client_reference_id', opts.clientReferenceId);
  if (cfg.successUrl) params.set('success_url', cfg.successUrl);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
};
