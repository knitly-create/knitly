// ============================================================
//  DOUBLURE DE TEST — remplace https://js.stripe.com/v3/ UNIQUEMENT dans le
//  banc d'essai local (outils/demo-parcours.cjs), parce que ce poste de travail
//  ne peut pas joindre Stripe. Jamais servie par le site, jamais publiée.
//  Elle reproduit le contrat des fonctions Stripe.js utilisées par
//  js/paiement.js (elements, create, mount, on, update, submit,
//  confirmPayment, retrievePaymentIntent) et s'affiche en jaune, barrée
//  « Doublure de test », pour qu'aucune capture ne puisse passer pour Stripe.
// ============================================================
(function () {
  const reglage = () => window.__DOUBLURE || {};
  const boite = (texte) => '<div data-doublure style="border:2px dashed #b07d00;border-radius:14px;padding:14px 16px;background:#fff8e0;font:15px/1.4 \'Instrument Sans\',sans-serif;color:#3d3000">' + texte + '</div>';
  function element(type) {
    const ecoute = {};
    const api = {
      mount(h) {
        h = typeof h === 'string' ? document.querySelector(h) : h; api.hote = h;
        if (type === 'payment') {
          h.innerHTML = boite('<b>Doublure de test.</b> Ici s\'affichent les champs de Stripe : carte bancaire (numéro, date, code), et Revolut Pay si activé. Aucun vrai paiement.');
          if (reglage().erreurChargement) setTimeout(() => ecoute.loaderror && ecoute.loaderror({ error: { message: reglage().erreurChargement } }), 60);
          else setTimeout(() => ecoute.ready && ecoute.ready({}), 40);
        }
        if (type === 'expressCheckout') {
          const w = !!reglage().portefeuilles;
          if (w) h.innerHTML = boite('<b>Doublure de test.</b> Ici s\'affiche le bouton Apple Pay ou Google Pay, selon l\'appareil.');
          setTimeout(() => ecoute.ready && ecoute.ready({ availablePaymentMethods: w ? { applePay: true, googlePay: true } : {} }), 40);
        }
      },
      on(nom, f) { ecoute[nom] = f; },
      destroy() { if (api.hote) api.hote.innerHTML = ''; },
      update() {},
    };
    return api;
  }
  window.Stripe = function (pk) {
    window.__doublure = { pk, appels: [] };
    return {
      elements(opts) {
        window.__doublure.elements = JSON.parse(JSON.stringify(opts));
        return {
          create: (t) => element(t),
          update(o) { Object.assign(window.__doublure.elements, o); window.__doublure.appels.push(['update', o]); },
          submit: async () => (reglage().erreurSaisie ? { error: { message: reglage().erreurSaisie } } : {}),
        };
      },
      async confirmPayment({ clientSecret, confirmParams }) {
        window.__doublure.appels.push(['confirmPayment', confirmParams]);
        if (reglage().refus) return { error: { type: 'card_error', message: 'Votre carte a été refusée. Aucun montant n\'a été débité.' } };
        const r = await fetch('/__doublure/confirmer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientSecret, receipt_email: confirmParams.receipt_email, shipping: confirmParams.shipping }) });
        const d = await r.json();
        const u = new URL(confirmParams.return_url);
        u.searchParams.set('payment_intent', d.id);
        u.searchParams.set('payment_intent_client_secret', clientSecret);
        u.searchParams.set('redirect_status', d.status === 'succeeded' ? 'succeeded' : 'failed');
        location.href = u.toString();
        return {};
      },
      async retrievePaymentIntent(cs) {
        const r = await fetch('/__doublure/paiement?cs=' + encodeURIComponent(cs));
        return { paymentIntent: await r.json() };
      },
    };
  };
})();
