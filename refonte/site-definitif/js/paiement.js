// ============================================================
//  KNITLY — Paiement : Stripe Payment Element + Apple Pay / Google Pay
// ============================================================
//  Mode « intention différée » : les champs Stripe s'affichent dès que la clé
//  publique est connue, sans attendre le serveur. Le PaymentIntent n'est créé
//  (montant recalculé côté serveur) qu'au clic sur « Payer » ou à la validation
//  Apple Pay / Google Pay. Aucun faux formulaire : si Stripe ne peut pas se
//  charger, un message clair s'affiche et aucun paiement n'est simulé.
//  Dépend de : site.js (state, fmtEUR, isDuoOffer, captureEmail), pricing.js,
//  et des fonctions de checkout.html (validate, persistInfo, loadInfo, val,
//  countryCode, setPayLoading, v4Appearance).
// ------------------------------------------------------------
//  REFONTE : copie du fichier checkout-pay.js du site en ligne. Seules
//  retouches (marquées « REFONTE ») :
//   1. retour Stripe vers confirmation.html au lieu de account.html ;
//   2. police Instrument Sans (celle du nouveau site) dans le formulaire Stripe ;
//   3. plus de mode « aperçu » qui simulait une commande sans clé Stripe :
//      sans clé, le paiement est simplement indiqué comme indisponible ;
//   4. les globales ci-dessus sont fournies par js/commande.js.
//  Mêmes fonctions serveur, mêmes règles, même compte Stripe.
// ============================================================

let stripe = null, elements = null, paymentEl = null, expressEl = null;
let stripePk = '', paymentMode = 'loading', paying = false, pkPromise = null, initToken = 0, pmTypes = ['card'];   // carte, Apple Pay, Google Pay
let paymentReady = false, demoMode = false;   // compatibilité avec checkout.html
const SHIP_COUNTRIES = ['FR', 'BE', 'CH', 'LU', 'MC'];
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;
const MSG_SERVER = 'Le serveur de paiement ne répond pas. Aucun débit n’a été effectué — réessayez dans un instant.';

function expectedTotals(){
  const items = (state.cart || []).map(i => ({ id: i.id, qty: i.qty }));
  return window.knitlyTotals(items, state.promo, !!(window.isDuoOffer && window.isDuoOffer()));
}

function payMsg(text, kind){
  const m = document.getElementById('pay-msg');
  if (!m) return;
  if (!text){ m.className = 'pay-msg'; m.textContent = ''; return; }
  m.className = 'pay-msg ' + (kind || 'err') + ' show';
  m.textContent = text;
}

function returnUrl(){
  // REFONTE : nouvelle page de confirmation (même vérification que account.html)
  return location.origin + location.pathname.replace(/[^\/]*$/, '') + 'confirmation.html';
}

// Clé publique : d'abord STRIPE_PUBLISHABLE_KEY (Netlify) pour passer test ↔ live
// sans toucher au code, sinon celle de payment-config.js.
function resolvePublishableKey(){
  if (pkPromise) return pkPromise;
  pkPromise = (async () => {
    const fallback = ((window.KNITLY_PAYMENT_CONFIG || {}).publishableKey || '').trim();
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 2500);
      const r = await fetch('/.netlify/functions/public-config', { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      clearTimeout(timer);
      if (r.ok){
        const d = await r.json();
        if (d && /^pk_(live|test)_/.test(d.publishableKey || '')) return d.publishableKey;
      }
    } catch(_){}
    return /^pk_(live|test)_/.test(fallback) ? fallback : '';
  })();
  return pkPromise;
}

function destroyElements(){
  try { if (paymentEl) paymentEl.destroy(); } catch(_){}
  try { if (expressEl) expressEl.destroy(); } catch(_){}
  paymentEl = null; expressEl = null; elements = null;
}

function setWalletDivider(on){
  const or = document.getElementById('pe-or');
  if (or) or.classList.toggle('show', !!on);
}

function showTestBanner(){
  if (document.getElementById('co-testmode')) return;
  const b = document.createElement('div');
  b.id = 'co-testmode'; b.className = 'co-testmode';
  b.textContent = 'Mode test Stripe — aucun débit réel. Carte de test : 4242 4242 4242 4242, date future, CVC au choix.';
  document.body.insertBefore(b, document.body.firstChild);
}

function showUnavailable(host, text){
  paymentMode = 'unavailable';
  destroyElements();
  if (host){
    host.innerHTML = ''; delete host.dataset.mounted;
    const d = document.createElement('div'); d.className = 'pe-unavail'; d.textContent = text; host.appendChild(d);
  }
  const w = document.getElementById('express-checkout-element'); if (w) w.innerHTML = '';
  setWalletDivider(false);
  const btn = document.getElementById('co-pay-btn');
  if (btn){ btn.disabled = true; btn.textContent = 'Paiement indisponible'; }
}

// REFONTE : l'ancien mode « aperçu » simulait une commande quand aucune clé
// Stripe n'était configurée. Supprimé : sans clé, le paiement est indisponible.
function mountDemo(host){
  showUnavailable(host, 'Paiement indisponible : la clé publique Stripe n’est pas configurée sur ce serveur. Aucun débit n’est possible.');
}

async function initPayment(){
  const host = document.getElementById('payment-element');
  if (!host) return;
  const t = expectedTotals();
  if (t.amount <= 0) return;
  // Déjà monté dans ce formulaire : on met seulement le montant à jour.
  if (elements && paymentEl && host.dataset.mounted === '1'){
    try { elements.update({ amount: t.amount }); } catch(err){ console.error('[paiement] mise à jour du montant', err); }
    return;
  }
  const token = ++initToken;
  destroyElements();
  paymentMode = 'loading'; paymentReady = false;
  host.innerHTML = '<div class="pe-loading">Chargement du paiement sécurisé…</div>';
  const pk = await resolvePublishableKey();
  if (token !== initToken || !document.body.contains(host)) return;
  if (!pk) return mountDemo(host);
  if (typeof Stripe === 'undefined'){
    return showUnavailable(host, 'Le module de paiement sécurisé (Stripe) n’a pas pu se charger. Désactivez votre bloqueur de publicités ou vérifiez votre connexion, puis rechargez la page.');
  }
  try {
    if (!stripe || stripePk !== pk){ stripe = Stripe(pk); stripePk = pk; }
    elements = stripe.elements({
      mode: 'payment',
      amount: expectedTotals().amount,
      currency: 'eur',
      paymentMethodTypes: pmTypes,
      locale: 'fr',
      appearance: v4Appearance(),
      fonts: [{ cssSrc: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&display=swap' }],   // REFONTE
    });
    host.innerHTML = '';
    paymentEl = elements.create('payment', { layout: 'tabs' });
    paymentEl.on('loaderror', (e) => {
      console.error('[paiement] Payment Element', e && e.error);
      const m = (e && e.error && e.error.message) || '';
      showUnavailable(host, 'Le formulaire de paiement n’a pas pu se charger' + (e && e.error && e.error.message ? ' : ' + e.error.message : '.'));
    });
    paymentEl.mount(host);
    host.dataset.mounted = '1';
    paymentMode = 'ready'; paymentReady = true; demoMode = false;
    setPayLoading(false);
    if (pk.indexOf('pk_test_') === 0) showTestBanner();
    mountExpressCheckout();
  } catch(err){
    console.error('[paiement] initialisation Stripe', err);
    showUnavailable(host, 'Le paiement sécurisé n’a pas pu s’initialiser. Rechargez la page.');
  }
}

// Crée (ou réutilise) le PaymentIntent côté serveur, au moment du paiement.
// tel et adresse servent seulement à réserver le code de bienvenue à la première commande.
async function createIntent(email, tel, adresse){
  const cfg = window.KNITLY_PAYMENT_CONFIG || {};
  const t = expectedTotals();
  let prev = null;
  try { prev = JSON.parse(sessionStorage.getItem('knitly-pi') || 'null'); } catch(_){}
  let res, data = null;
  try {
    res = await fetch(cfg.paymentIntentEndpoint || '/.netlify/functions/create-payment-intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: state.cart.map(i => ({ id: i.id, qty: i.qty })),
        promo: (state.promo || '').toUpperCase(),
        duo: !!(window.isDuoOffer && window.isDuoOffer()),
        email: EMAIL_OK.test(email || '') ? email : undefined,
        tel: tel || undefined,
        adresse: adresse || undefined,
        piId: prev && prev.id, clientSecret: prev && prev.secret,
        pkMode: stripePk.indexOf('pk_live_') === 0 ? 'live' : 'test',
        cardOnly: pmTypes.length === 1,
      }),
    });
    data = await res.json().catch(() => null);
  } catch(_){ throw new Error(MSG_SERVER); }
  if (res.status === 404) throw new Error('Paiement indisponible : le serveur de paiement n’est pas déployé à cette adresse. Aucun débit n’a été effectué.');
  if (data && data.promoRejected){
    try { sessionStorage.removeItem('knitly-pi'); } catch(_){}
    const raison = (data.error || 'Ce code n’est pas valable.').replace(/\s*Retirez-le pour continuer\.?/, '').replace(/\s*Aucun débit effectué\.?/, '').trim();
    if (window.clearPromoCheckout) window.clearPromoCheckout(true, 'Code retiré. ' + raison + ' Vous pouvez payer sans code.');
    throw new Error(raison + ' Le code a été retiré : vérifiez le nouveau total, puis relancez le paiement. Aucun débit effectué.');
  }
  if (!res.ok || !data || !data.clientSecret) throw new Error((data && data.error) || MSG_SERVER);
  try { sessionStorage.setItem('knitly-pi', JSON.stringify({ id: data.id, secret: data.clientSecret })); } catch(_){}
  if (data.amount !== t.amount){
    try { elements.update({ amount: data.amount }); } catch(_){}
    throw new Error('Le total a été recalculé (' + fmtEUR(data.amount / 100) + '). Vérifiez le récapitulatif, puis relancez le paiement.');
  }
  return data;
}

// Apple Pay / Google Pay : adresse, téléphone et email demandés DANS la fenêtre
// du wallet, puis transmis à Stripe (PaymentIntent.shipping + receipt_email).
function mountExpressCheckout(){
  const host = document.getElementById('express-checkout-element');
  if (!host || !elements) return;
  host.innerHTML = '';
  setWalletDivider(false);
  try {
    expressEl = elements.create('expressCheckout', {
      buttonHeight: 48,
      buttonTheme: { applePay: 'black', googlePay: 'black' },   // fond clair du site : boutons noirs
      paymentMethods: { applePay: 'auto', googlePay: 'auto', link: 'never' },
    });
  } catch(err){ console.error('[paiement] Express Checkout', err); expressEl = null; return; }

  expressEl.on('ready', (e) => {
    const has = !!(e && e.availablePaymentMethods && Object.values(e.availablePaymentMethods).some(Boolean));
    setWalletDivider(has);
  });
  try { expressEl.on('loaderror', (e) => { console.error('[paiement] wallets', e && e.error); setWalletDivider(false); }); } catch(_){}

  expressEl.on('click', (e) => {
    const t = expectedTotals();
    e.resolve({
      emailRequired: true,
      phoneNumberRequired: true,
      shippingAddressRequired: true,
      allowedShippingCountries: SHIP_COUNTRIES,
      shippingRates: [{
        id: t.shipping === 0 ? 'offerte' : 'suivie',
        // REFONTE : avec un code partenaire, la livraison est offerte sans offre duo
        displayName: t.shipping === 0 ? (t.isDuo ? 'Livraison suivie offerte (offre Duo)' : 'Livraison suivie offerte') : 'Livraison suivie depuis la France',
        amount: t.shipping,
      }],
    });
  });
  expressEl.on('shippingaddresschange', (e) => {
    const c = e.address && e.address.country;
    if (c && SHIP_COUNTRIES.indexOf(c) === -1) e.reject(); else e.resolve();
  });
  expressEl.on('shippingratechange', (e) => e.resolve());

  expressEl.on('confirm', async (ev) => {
    if (paying) return;
    const s = ev.shippingAddress || {}, a = s.address || {}, bd = ev.billingDetails || {};
    const email = (bd.email || '').trim();
    const phone = (bd.phone || '').trim();
    if (!a.line1 || !a.city || !a.postal_code || SHIP_COUNTRIES.indexOf(a.country) === -1){
      ev.paymentFailed({ reason: 'invalid_shipping_address' });
      return;
    }
    if (!EMAIL_OK.test(email)){
      ev.paymentFailed({ reason: 'fail' });
      payMsg('Adresse email manquante dans votre portefeuille : payez par carte ou réessayez.');
      return;
    }
    paying = true; payMsg('');
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) throw new Error(submitError.message || 'Paiement refusé.');
      window.captureEmail(email);
      const intent = await createIntent(email, phone, { line1: a.line1, postal_code: a.postal_code, country: a.country });
      const { error } = await stripe.confirmPayment({
        elements,
        clientSecret: intent.clientSecret,
        confirmParams: {
          return_url: returnUrl(),
          receipt_email: email,
          shipping: {
            name: (s.name || bd.name || '').trim(),
            phone: phone,
            address: { line1: a.line1, line2: a.line2 || '', city: a.city, postal_code: a.postal_code, state: a.state || '', country: a.country },
          },
        },
      });
      if (error) payMsg(error.message || 'Le paiement n’a pas pu aboutir.');
    } catch(err){
      try { ev.paymentFailed({ reason: 'fail' }); } catch(_){}
      payMsg(err && err.message ? err.message : MSG_SERVER);
    } finally { paying = false; }
  });

  expressEl.mount(host);
}

async function payNow(){
  if (paying) return;
  if (!validate()){
    const first = document.querySelector('input.err, select.err');
    if (first){
      window.scrollTo({ top: Math.max(0, first.getBoundingClientRect().top + window.scrollY - 140), behavior: 'smooth' });
      try { first.focus({ preventScroll: true }); } catch(_){}
    }
    return;
  }
  persistInfo();
  const info = loadInfo();
  window.captureEmail(info.email);
  payMsg('');

  if (paymentMode !== 'ready' || !elements || !stripe){
    payMsg('Le paiement sécurisé n’est pas encore prêt. Patientez quelques secondes ou rechargez la page.');
    return;
  }

  paying = true; setPayLoading(true);
  try {
    const { error: submitError } = await elements.submit();
    if (submitError) throw new Error(submitError.message || 'Vérifiez vos informations de paiement.');
    const intent = await createIntent(info.email, info.phone, { line1: info.addr, postal_code: info.zip, country: countryCode(info.country) });
    const { error } = await stripe.confirmPayment({
      elements,
      clientSecret: intent.clientSecret,
      confirmParams: {
        return_url: returnUrl(),
        receipt_email: info.email,
        shipping: {
          name: (info.firstname + ' ' + info.lastname).trim(),
          phone: info.phone,
          address: {
            line1: info.addr, line2: info.addr2 || '',
            city: info.city, postal_code: info.zip,
            country: countryCode(info.country),
          },
        },
      },
    });
    // On n'arrive ici qu'en cas d'erreur (sinon Stripe redirige vers la confirmation).
    if (error) throw new Error(error.message || 'Le paiement n’a pas pu aboutir. Vérifiez vos informations de carte.');
  } catch(err){
    setPayLoading(false);
    payMsg(err && err.message ? err.message : MSG_SERVER);
  } finally { paying = false; }
}

window.payNow = payNow;
window.initPayment = initPayment;
