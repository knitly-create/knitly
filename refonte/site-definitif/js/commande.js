// ============================================================
//  KNITLY — page commande (coordonnées, livraison, récapitulatif)
// ------------------------------------------------------------
//  Le paiement lui-même est fait par js/paiement.js, copie du script du site
//  en ligne (checkout-pay.js). Ce fichier lui fournit les mêmes fonctions que
//  site.js et checkout.html lui fournissaient, avec les mêmes règles :
//  state, fmtEUR, isDuoOffer, captureEmail, clearPromoCheckout, validate,
//  persistInfo, loadInfo, val, countryCode, setPayLoading, v4Appearance.
//  Dépend de : pricing.js, js/boutique.js.
// ============================================================
const K = window.KNITLY;

// ---- interface attendue par paiement.js (ex site.js) -----------------------
// Le panier et le code sont lus à chaque appel dans le même stockage que le site
// en ligne (knitly-cart, knitly-promo, knitly-duo).
const state = {
  get cart() { return K.lignes(); },
  get promo() { return K.totaux().code || null; },
  set promo(v) { K.poserCode(v || ''); },
};
function fmtEUR(e) { return K.euros(Math.round(e * 100)); }
function isDuoOffer() { return K.estDuo(); }
function captureEmail(email) {   // même clé que site.js : pré-remplissage et suivi
  if (email) K.ecrire('knitly-customer-email', String(email).trim().toLowerCase());
}
// Code refusé par le serveur (faux, déjà utilisé) : retiré, nouveau total, paiement possible sans code.
function clearPromoCheckout(_afficher, texte) {
  K.poserCode('');
  rendreRecap();
  rendreCode();
  if (texte) payMsg(texte, 'info');
  initPayment();
}
window.isDuoOffer = isDuoOffer;
window.captureEmail = captureEmail;
window.clearPromoCheckout = clearPromoCheckout;

// ---- formulaire (ex checkout.html) ------------------------------------------
const INFO_KEY = 'knitly-customer';
const PAYS = ['France', 'Belgique', 'Suisse', 'Luxembourg', 'Monaco'];
function loadInfo() { try { return JSON.parse(localStorage.getItem(INFO_KEY) || '{}') || {}; } catch (_) { return {}; } }
function saveInfo(o) { try { localStorage.setItem(INFO_KEY, JSON.stringify(o)); } catch (_) {} }
function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }
function persistInfo() {
  saveInfo({
    email: val('f-email'), phone: val('f-phone'),
    firstname: val('f-firstname'), lastname: val('f-lastname'),
    addr: val('f-addr'), addr2: val('f-addr2'),
    city: val('f-city'), zip: val('f-zip'), country: val('f-country'),
  });
}
function countryCode(name) {
  return ({ France: 'FR', Belgique: 'BE', Suisse: 'CH', Luxembourg: 'LU', Monaco: 'MC' })[name] || 'FR';
}
const longueurCP = () => { const cc = countryCode(val('f-country')); return cc === 'FR' || cc === 'MC' ? 5 : 4; };

// Mêmes contrôles que checkout.html, avec un message sous chaque champ.
const CONTROLES = {
  'f-email': [(v) => /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(v), 'Indiquez une adresse e-mail valide : la confirmation et le suivi y seront envoyés.'],
  'f-phone': [(v) => v.replace(/\D/g, '').length >= 8, 'Indiquez un numéro de téléphone, utile au transporteur (8 chiffres minimum).'],
  'f-firstname': [(v) => v.length > 0, 'Indiquez votre prénom.'],
  'f-lastname': [(v) => v.length > 0, 'Indiquez votre nom.'],
  'f-addr': [(v) => v.length > 2, 'Indiquez le numéro et la rue.'],
  'f-zip': [(v) => new RegExp('^\\d{' + longueurCP() + '}$').test(v), () => 'Le code postal compte ' + longueurCP() + ' chiffres pour ce pays.'],
  'f-city': [(v) => v.length > 0, 'Indiquez la ville.'],
};
function controler(id) {
  const el = document.getElementById(id), [ok, msg] = CONTROLES[id];
  const bon = ok(el.value.trim());
  el.classList.toggle('err', !bon);            // classe lue par paiement.js pour aller au premier champ faux
  el.setAttribute('aria-invalid', String(!bon));
  const e = document.getElementById(id + '-err');
  if (e) e.textContent = bon ? '' : (typeof msg === 'function' ? msg() : msg);
  return bon;
}
function validate() {
  let ok = true;
  for (const id of Object.keys(CONTROLES)) if (!controler(id)) ok = false;
  return ok;
}

function setPayLoading(on) {
  const btn = document.getElementById('co-pay-btn');
  if (!btn) return;
  if (!on && typeof paymentMode !== 'undefined' && paymentMode === 'unavailable') return;   // reste « Paiement indisponible »
  btn.disabled = on;
  btn.setAttribute('aria-busy', String(on));
  if (on) btn.innerHTML = '<span class="tourne" aria-hidden="true"></span> Paiement en cours…';
  else btn.textContent = 'Payer ' + K.euros(K.totaux().amount);
}

// Formulaire Stripe aux couleurs du site (version claire) et à sa police.
function v4Appearance() {
  return {
    theme: 'stripe',
    variables: {
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Arial, sans-serif',
      fontSizeBase: '16px',
      colorPrimary: '#1d1d1f',
      colorBackground: '#ffffff',
      colorText: '#1d1d1f',
      colorTextSecondary: '#6e6e73',
      colorTextPlaceholder: '#86868b',
      colorDanger: '#b42318',
      borderRadius: '14px',
      spacingUnit: '4px',
      focusBoxShadow: 'none',
    },
    rules: {
      '.Input': { backgroundColor: '#ffffff', border: '2px solid #d2d2d7', boxShadow: 'none', padding: '14px 16px' },
      '.Input:focus': { border: '2px solid #1d1d1f', boxShadow: 'none' },
      '.Input--invalid': { border: '2px solid #b42318' },
      '.Label': { fontWeight: '600', fontSize: '15px', color: '#1d1d1f' },
      '.Tab': { backgroundColor: '#ffffff', border: '2px solid #d2d2d7', boxShadow: 'none' },
      '.Tab:hover': { border: '2px solid #1d1d1f' },
      '.Tab--selected': { border: '2px solid #1d1d1f', boxShadow: 'none' },
      '.Block': { backgroundColor: '#f5f5f7', border: '2px solid #d2d2d7' },
    },
  };
}

// ---- rendu --------------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const e = K.echapper;

function recapHTML(t) {
  const lignes = K.lignes().map((x) => {
    const a = K.lireArticle(x.id); if (!a) return '';
    const c = a.coloris, f = K.FORMATS[a.format];
    return `<li><img src="img/vignette-${K.fichier(c)}.webp" width="64" height="64" alt="">
      <div><b>${e(c.nom)}</b><span>${f.mot}, ${f.nom}${x.qty > 1 ? ' · ' + x.qty + ' pièces' : ''}</span></div>
      <span class="p">${K.euros(a.prix * x.qty)}</span></li>`;
  }).join('');
  const r = [
    ['Sous-total', K.euros(t.subtotal), ''],
    t.duo ? ['Offre duo, −20 % sur la moins chère', '−' + K.euros(t.discount), 'remise'] : null,
    !t.duo && t.discount ? [(t.partenaire ? 'Code ' + e(t.code) : 'Code promo') + ', vérifié au paiement', '−' + K.euros(t.discount), 'remise'] : null,
    ['Livraison suivie', t.shipping ? K.euros(t.shipping) : 'Offerte', t.shipping ? '' : 'remise'],
  ].filter(Boolean).map(([a, b, cl]) => `<dt>${a}</dt><dd class="${cl}">${b}</dd>`).join('');
  return `<div class="recap"><h2>Récapitulatif</h2><ul class="lignes">${lignes}</ul><dl>${r}</dl>
    <div class="total"><span>Total</span><b>${K.euros(t.amount)}</b></div>
    <p class="tva">TVA non applicable, article 293 B du CGI.</p>
    <a class="lien petit-lien" href="panier.html">Modifier le panier</a></div>`;
}

function rendreRecap() {
  const t = K.totaux(), nb = t.unites;
  if (!nb) { rendreVide(); return t; }
  const a = $('#aside-recap'), r = $('#repli-recap');
  if (a) a.innerHTML = recapHTML(t);
  if (r) r.innerHTML = recapHTML(t);
  const tr = $('#repli-total'); if (tr) tr.textContent = K.euros(t.amount);
  $('#resume').textContent = nb + ' pochette' + (nb > 1 ? 's' : '') + ', ' + K.euros(t.amount) + ' livraison comprise.';
  const env = $('#prix-envoi');
  if (env) { env.textContent = t.shipping ? K.euros(t.shipping) : 'Offerte'; env.classList.toggle('offerte', !t.shipping); }
  const det = $('#detail-envoi');
  if (det) det.textContent = '5 à 6 jours ouvrés, numéro de suivi par e-mail' + (t.duo ? ' · offerte avec l\'offre duo' : t.partenaire ? ' · offerte avec votre code' : '');
  if (!(typeof paying !== 'undefined' && paying)) setPayLoading(false);
  return t;
}

function rendreVide() {
  $('#resume').textContent = '';
  $('#contenu').innerHTML = `<div class="vide"><img src="img/vignette-rose.webp" width="640" height="480" alt="La pochette Knitly Neon Rose">
    <div><h2 style="font-size:clamp(30px,3vw,40px)">Votre panier est vide.</h2>
    <p>Ajoutez une pochette avant de passer commande.</p>
    <a class="bouton" href="index.html#acheter">Choisir la vôtre</a></div></div>`;
}

function champ(id, label, attrs, facultatif) {
  return `<div class="champ"><label for="${id}">${label}${facultatif ? ' <span class="facultatif">(facultatif)</span>' : ''}</label>
    <input id="${id}" ${attrs}>${facultatif ? '' : `<p class="erreur" id="${id}-err"></p>`}</div>`;
}

function rendreFormulaire(retires) {
  const i = loadInfo(), v = (k) => e(i[k] || '');
  $('#contenu').innerHTML = `
  ${retires.length ? `<p class="retires" role="status">Retiré de votre panier car il n'est plus disponible : ${e(retires.join(', '))}.</p>` : ''}
  <div class="commande-grille">
    <form id="form-commande" novalidate>
      <details class="repli"><summary><span class="ouvrir">Votre commande</span><b id="repli-total"></b></summary><div id="repli-recap"></div></details>

      <div class="code-promo" id="bloc-code"></div>

      <div class="express"><div id="express-checkout-element"></div><p class="pe-or" id="pe-or">ou remplissez vos coordonnées</p></div>

      <section class="etape" aria-labelledby="t-coord">
        <h2 id="t-coord">Coordonnées</h2>
        <p class="chapo">Pour la confirmation de commande et le suivi du colis.</p>
        <div class="duo-champs">
          ${champ('f-email', 'E-mail', `type="email" autocomplete="email" inputmode="email" value="${v('email')}" required aria-describedby="f-email-err"`)}
          ${champ('f-phone', 'Téléphone', `type="tel" autocomplete="tel" inputmode="tel" value="${v('phone')}" required aria-describedby="f-phone-err"`)}
        </div>
      </section>

      <section class="etape" aria-labelledby="t-livraison">
        <h2 id="t-livraison">Livraison</h2>
        <p class="chapo">France métropolitaine, Belgique, Suisse, Luxembourg et Monaco.</p>
        <div class="duo-champs">
          ${champ('f-firstname', 'Prénom', `type="text" autocomplete="given-name" value="${v('firstname')}" required aria-describedby="f-firstname-err"`)}
          ${champ('f-lastname', 'Nom', `type="text" autocomplete="family-name" value="${v('lastname')}" required aria-describedby="f-lastname-err"`)}
        </div>
        ${champ('f-addr', 'Adresse', `type="text" autocomplete="address-line1" placeholder="Numéro et rue" value="${v('addr')}" required aria-describedby="f-addr-err"`)}
        ${champ('f-addr2', 'Complément d\'adresse', `type="text" autocomplete="address-line2" placeholder="Appartement, étage, code" value="${v('addr2')}"`, true)}
        <div class="duo-champs">
          ${champ('f-zip', 'Code postal', `type="text" autocomplete="postal-code" inputmode="numeric" maxlength="5" value="${v('zip')}" required aria-describedby="f-zip-err"`)}
          ${champ('f-city', 'Ville', `type="text" autocomplete="address-level2" value="${v('city')}" required aria-describedby="f-city-err"`)}
        </div>
        <div class="champ"><label for="f-country">Pays</label>
          <select id="f-country" autocomplete="country-name">${PAYS.map((p) => `<option${i.country === p ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
        <p class="douane" id="douane" hidden>Pour la Suisse, des droits ou taxes d'importation peuvent être facturés au destinataire par le transporteur ou les douanes.</p>
        <div class="envoi"><b>Livraison suivie depuis la France</b><span class="prix-envoi" id="prix-envoi"></span><span id="detail-envoi"></span></div>
      </section>

      <section class="etape" aria-labelledby="t-paiement">
        <h2 id="t-paiement">Paiement</h2>
        <p class="chapo">Carte bancaire, Apple Pay ou Google Pay selon votre appareil, par Stripe.</p>
        <div id="payment-element"><div class="pe-loading">Chargement du paiement sécurisé…</div></div>
        <div class="pay-msg" id="pay-msg" role="alert"></div>
        <button class="bouton plein" id="co-pay-btn" type="submit">Payer</button>
        <p class="securise">Vos informations de carte sont chiffrées et traitées par Stripe, jamais stockées par Knitly.</p>
        <p class="legal-achat">En payant, vous acceptez nos <a href="cgv.html" target="_blank" rel="noopener">conditions générales de vente</a> et reconnaissez avoir pris connaissance du <a href="livraison-retours.html" target="_blank" rel="noopener">droit de rétractation de 14 jours</a> et de notre <a href="confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>.</p>
      </section>
    </form>
    <aside class="aside-recap" id="aside-recap" aria-label="Récapitulatif de la commande"></aside>
  </div>`;

  const form = $('#form-commande');
  form.addEventListener('submit', (ev) => { ev.preventDefault(); payNow(); });
  // code promo : boutons dans le formulaire de commande, sans le soumettre
  rendreCode();
  form.addEventListener('click', (ev) => {
    if (ev.target.closest('#appliquer-code')) appliquerCode();
    else if (ev.target.closest('#retirer-code')) retirerCode();
  });
  form.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && ev.target.id === 'champ-code') { ev.preventDefault(); appliquerCode(); }
  });
  // Correction au fil de la saisie, seulement pour un champ déjà signalé.
  form.addEventListener('input', (ev) => {
    const id = ev.target.id;
    if (id === 'f-zip') ev.target.value = ev.target.value.replace(/\D/g, '').slice(0, 5);
    if (CONTROLES[id] && ev.target.getAttribute('aria-invalid') === 'true') controler(id);
  });
  form.addEventListener('change', (ev) => {
    if (ev.target.id === 'f-country') { majPays(); if (val('f-zip')) controler('f-zip'); }
    persistInfo();
  });
  majPays();
}

// ---- code promo (le même que dans le panier, vérifié par le serveur au paiement)
function rendreCode(msg, classe) {
  const b = $('#bloc-code'); if (!b) return;
  const code = K.code(), t = K.totaux();
  const message = `<p class="message ${classe || ''}" id="msg-code" aria-live="polite">${msg ? e(msg) : ''}</p>`;
  b.innerHTML = code
    ? `<p class="code-titre">Code promo</p>
       <div class="applique"><span><strong>${e(code)}</strong> · ${K.effetCode(t)}${t.duo ? '' : ', vérifié au paiement'}</span>
       <button type="button" class="lien" id="retirer-code">Retirer</button></div>${message}`
    : `<label class="code-titre" for="champ-code">Code promo</label>
       <div class="code-ligne"><input id="champ-code" placeholder="Votre code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24" enterkeyhint="done">
       <button class="bouton" type="button" id="appliquer-code">Appliquer</button></div>${message}`;
}
function appliquerCode() {
  const champ = $('#champ-code'); if (!champ) return;
  const v = champ.value.trim().toUpperCase().replace(/\s+/g, '');
  const refus = (m) => { rendreCode(m, 'err'); const c = $('#champ-code'); if (c) { c.value = v; c.focus(); } };
  if (!v) return refus('Saisissez votre code.');
  const p = K.partenaire(v);
  if (p && p.expire) return refus('Ce code n\'est plus valable : l\'offre s\'est terminée le ' + K.finPartenaire(p) + '.');
  if (p) {
    K.poserCode(v); rendreRecap(); initPayment();
    rendreCode('Code ajouté : −' + K.montantRond(p.remise) + ' sur chaque pochette et livraison offerte, jusqu\'au ' + K.finPartenaire(p) + '. Une seule utilisation par personne, vérifiée au paiement.', 'ok');
    const r = $('#retirer-code'); if (r) r.focus({ preventScroll: true });
    return;
  }
  if (v === 'KNITLY5') return refus('Saisissez le code personnel reçu par e-mail : il commence par KNITLY5- et compte 12 caractères de plus.');
  if (!K.CODE_RE.test(v)) return refus(/^KNITLY5/.test(v) ? 'Ce code n\'a pas le bon format. Vérifiez-le dans l\'e-mail de bienvenue (KNITLY5- suivi de 12 caractères).' : 'Ce code n\'est pas reconnu. Vérifiez qu\'il est bien écrit.');
  K.poserCode(v);
  rendreRecap();
  initPayment();
  if (K.estDuo()) rendreCode('Code non appliqué : il ne se cumule pas avec l\'offre duo, déjà plus avantageuse ici. Il n\'est valable que sur une première commande.', 'info');
  else rendreCode('Code ajouté : −5 €. Il est vérifié au moment du paiement.', 'ok');
  const r = $('#retirer-code'); if (r) r.focus({ preventScroll: true });
}
function retirerCode() {
  K.poserCode('');
  rendreRecap();
  initPayment();
  rendreCode();
  const c = $('#champ-code'); if (c) c.focus();
}

function majPays() {
  $('#douane').hidden = val('f-country') !== 'Suisse';
  $('#f-zip').maxLength = longueurCP();
}

function demarrerCommande() {
  const retires = K.nettoyer();
  if (!K.lignes().length) { rendreVide(); if (retires.length) $('#contenu').insertAdjacentHTML('afterbegin', `<p class="retires" role="status">Retiré de votre panier car il n'est plus disponible : ${e(retires.join(', '))}.</p>`); return; }
  rendreFormulaire(retires);
  rendreRecap();
  initPayment();
  // Panier modifié dans un autre onglet : nouveau total, même formulaire Stripe.
  addEventListener('knitly:panier', () => { if (!K.lignes().length) { rendreVide(); return; } rendreRecap(); initPayment(); });
  // Stock en direct : un article épuisé entre-temps est retiré, et la personne le voit.
  addEventListener('knitly:stock', (ev) => {
    const r = (ev.detail && ev.detail.retires) || [];
    if (!r.length) return;
    if (!K.lignes().length) rendreVide();
    else { rendreRecap(); initPayment(); }   // total et montant du paiement recalculés
    $('#contenu').insertAdjacentHTML('afterbegin', `<p class="retires" role="status">Retiré de votre panier car il n'est plus disponible : ${e(r.join(', '))}.</p>`);
  });
  // Retour arrière depuis Stripe : bouton réactivé, montant resynchronisé (comme checkout.html).
  addEventListener('pageshow', (ev) => { if (ev.persisted) { paying = false; setPayLoading(false); rendreRecap(); initPayment(); } });
}
