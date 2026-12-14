// ============================================================
//  KNITLY — statut du paiement au retour de Stripe
// ------------------------------------------------------------
//  Repris du script de account.html (site en ligne). Mêmes règles :
//  « confirmé » seulement si Stripe renvoie un PaymentIntent « succeeded » ;
//  numéro de commande = KN- + 8 derniers caractères du paiement (règle du
//  webhook stripe-webhook.js) ; panier vidé seulement après un paiement réussi.
//  Retouche : la clé publique est lue par resolvePublishableKey() (js/paiement.js),
//  comme sur la page de paiement, au lieu de payment-config.js seul.
// ============================================================
(function () {
  const K = window.KNITLY, boite = document.getElementById('statut');
  const p = new URLSearchParams(location.search);
  const clientSecret = p.get('payment_intent_client_secret');
  const piId = p.get('payment_intent') || '';
  const numero = /^pi_[A-Za-z0-9]+$/.test(piId) ? 'KN-' + piId.slice(-8).toUpperCase() : '';
  const esc = K.echapper;

  function afficher(genre, titre, texte, extra) {
    const signe = { ok: '✓', attente: '…', echec: '!' }[genre];
    boite.innerHTML = `<section class="statut ${genre}"><span class="marque-statut" aria-hidden="true">${signe}</span>
      <h1>${titre}</h1><p>${texte}</p>${extra || ''}</section>`;
    document.title = titre.replace(/<[^>]+>/g, '') + ' · Knitly';
  }
  const reessayer = '<div class="actions"><a class="bouton" href="commande.html">Réessayer le paiement</a><a class="bouton clair" href="panier.html">Revoir le panier</a></div>';
  const nonVerifie = () => afficher('echec', 'Paiement non vérifié.', 'Nous n\'avons pas pu vérifier votre paiement. Si vous avez été débité·e, vous recevrez un e-mail de confirmation ; sinon, vous pouvez réessayer. Aucun paiement n\'a été relancé.', reessayer);

  if (!clientSecret) {
    afficher('attente', 'Aucun paiement à afficher.', 'Cette page s\'affiche après un paiement. Votre panier est conservé.', '<div class="actions"><a class="bouton" href="panier.html">Voir le panier</a></div>');
    return;
  }

  resolvePublishableKey().then((pk) => {
    if (!pk || typeof Stripe === 'undefined') { nonVerifie(); return; }
    return Stripe(pk).retrievePaymentIntent(clientSecret).then((res) => {
      const st = res && res.paymentIntent && res.paymentIntent.status;
      if (st === 'succeeded') {
        afficher('ok', 'Merci, c\'est commandé.', 'Paiement confirmé. Un e-mail de confirmation vous est envoyé, puis votre numéro de suivi au moment de l\'expédition.',
          numero ? `<span class="numero">Commande ${esc(numero)}</span>` : '');
        try { K.vider(); sessionStorage.removeItem('knitly-pi'); } catch (_) {}
      } else if (st === 'processing') {
        afficher('attente', 'Paiement en cours.', 'Votre banque finalise la transaction. Vous recevrez un e-mail dès qu\'elle est validée : inutile de payer à nouveau.');
      } else {
        afficher('echec', 'Paiement non finalisé.', 'Votre commande n\'a pas été validée et vous n\'avez pas été débité·e. Vous pouvez réessayer ou choisir un autre moyen de paiement.', reessayer);
      }
    });
  }).catch(nonVerifie);
})();
