// ============ DATA ============
const COLORS = [
  { id: 'volt',     name: 'Volt',      hex: '#c8d400' },
  { id: 'ember',    name: 'Ember',     hex: '#e8501a' },
  { id: 'neon_rose',name: 'Neon Rose', hex: '#e01070' },
  { id: 'klein',    name: 'Klein',     hex: '#1a3bff' },
  { id: 'glacial',  name: 'Glacial',   hex: '#009db5' },
  { id: 'shadow',   name: 'Shadow',    hex: '#1a1a1a' },
  { id: 'cognac',   name: 'Cognac',    hex: '#7a3b28' },
  { id: 'aura',     name: 'Aura',      hex: '#7b2abd' },
];
const FORMATS = [
  { id: 'court', label: 'COURT — 40 CM', size: '40 cm', price: 19.90 },
  { id: 'grand', label: 'GRAND — 80 CM', size: '80 cm', price: 27.90 },
];

// Real product photos, 2+ per (color × format).
const PHOTOS = {
  // 40 cm (court) → image 1 = produit seul, petite bande, bonne couleur ;
  //                 image 2 (hover) = mannequin portant le même modèle, même couleur.
  //                 (Aura : pas de visuel mannequin disponible — fallback sur la bande pliée violette.)
  // 80 cm (grand) → image 1 = produit seul avec la grande bande (suspendu, phone à l'intérieur) ;
  //                 image 2 (hover) = mannequin portant en bandoulière.
  //                 (Neon Rose / Glacial / Volt : pas de visuel mannequin grand — fallback sur la bande pliée
  //                  de la bonne couleur pour rester cohérent.)
  volt:      { court: ['volt-court-1.jpg','volt-court-2.webp'],          grand: ['volt-grand-1.jpeg','volt-grand-2.webp'] },
  ember:     { court: ['ember-court-1.jpg','ember-court-2.webp'],        grand: ['ember-grand-1b.webp','ember-grand-2.webp'] },
  neon_rose: { court: ['neon_rose-court-1.jpg','neon_rose-court-2.webp'],grand: ['neon_rose-grand-1.png','neon_rose-grand-2.webp'] },
  klein:     { court: ['klein-court-1.jpg','klein-court-2.webp'],        grand: ['klein-grand-1.webp','klein-grand-2.webp'] },
  glacial:   { court: ['glacial-court-1.jpg','glacial-court-2.webp'],    grand: ['glacial-grand-1.jpeg','glacial-grand-2.webp'] },
  shadow:    { court: ['shadow-court-1.jpg','shadow-court-2.webp'],      grand: ['shadow-grand-1.png','shadow-grand-2.webp'] },
  cognac:    { court: ['cognac-court-1.jpg','cognac-court-2.webp'],      grand: ['cognac-grand-1.jpg','cognac-grand-2.webp'] },
  aura:      { court: ['aura-court-1.jpg','aura-court-2.webp'],          grand: ['aura-grand-1.png','aura-grand-2.webp'] },
};
const photoUrl = f => `assets/products/${f}`;

const PRODUCTS = [];
COLORS.forEach(c => FORMATS.forEach(f => PRODUCTS.push({
  id: `${c.id}_${f.id}`,
  color: c.id, colorName: c.name, hex: c.hex,
  format: f.id, formatLabel: f.label, size: f.size,
  price: f.price,
  label: `${c.name} — ${f.id === 'court' ? 'Court' : 'Grand'}`,
  photos: PHOTOS[c.id][f.id],
})));

// ============ STATE ============
// KNITLY5 : codes personnels uniques (KNITLY5-XXXXXXXXXXXX) reçus par email de
// bienvenue. Le navigateur vérifie seulement le format ; le serveur vérifie la
// signature et refuse un code déjà utilisé (create-payment-intent.js).
const K5_FORMAT = /^KNITLY5-[2-9A-HJKMNP-Z]{12}$/;
const K5_AMOUNT = 5;
const state = {
  cart: JSON.parse(localStorage.getItem('knitly-cart') || '[]'),
  promo: (function(){ var c = localStorage.getItem('knitly-promo') || ''; if (c && !/^KNITLY5-[2-9A-HJKMNP-Z]{12}$/.test(c)) { try{ localStorage.removeItem('knitly-promo'); }catch(_){} return null; } return c || null; })(),
  duo: localStorage.getItem('knitly-duo') === '1',
  filter: 'all',
};

// ============ HELPERS ============
const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => [...p.querySelectorAll(s)];
const fmtEUR = n => n.toFixed(2).replace('.', ',') + ' €';
const saveCart = () => localStorage.setItem('knitly-cart', JSON.stringify(state.cart));
const scrollTo2 = id => { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.offsetTop - 60, behavior: 'smooth' }); };
window.scrollTo2 = scrollTo2;

// ============ PROMO + SHIPPING ENGINE (shared by cart drawer + checkout) ============
const SHIPPING_FLAT = 4.99;
const K5_USED_KEY = 'knitly-k5-used';     // emails who already used KNITLY5
const EMAILS_KEY  = 'knitly-emails';      // captured newsletter emails

function cartUnitCount(){ return state.cart.reduce((s, i) => s + i.qty, 0); }
function cartUnitPrices(){
  const arr = [];
  state.cart.forEach(i => {
    const p = PRODUCTS.find(x => x.id === i.id);
    if (p) for (let k = 0; k < i.qty; k++) arr.push(p.price);
  });
  return arr;
}
// The "duo offer" is ONLY active when the order was composed through the Duo
// composer (sets state.duo). It cannot be triggered by typing a code — this is
// the anti-cheat: free shipping + −20% are reserved to genuine duo orders.
function isDuoOffer(){ return state.duo === true && state.cart.length === 2 && cartUnitCount() === 2; }

// Mark / clear the duo flag (persisted).
function setDuo(on){
  state.duo = !!on;
  if (on) localStorage.setItem('knitly-duo', '1');
  else localStorage.removeItem('knitly-duo');
}
window.setDuo = setDuo;

// Returns { amount, label, duo } — the real money discount.
function computePromo(){
  // Duo deal takes precedence and is gated by the internal flag.
  if (isDuoOffer()){
    const prices = cartUnitPrices().sort((a, b) => a - b);
    return { amount: +(prices[0] * 0.20).toFixed(2), label: 'OFFRE DUO −20%', duo: true };
  }
  // Typed code (KNITLY5 only — DUO20 is NOT typeable anymore).
  if (state.promo && K5_FORMAT.test(state.promo)){
    return { amount: K5_AMOUNT, label: 'KNITLY5', duo: false };
  }
  return { amount: 0, label: '', duo: false };
}
// Shipping: free ONLY for a genuine duo order, flat otherwise.
function computeShipping(subtotal){
  if (subtotal <= 0) return 0;
  return isDuoOffer() ? 0 : SHIPPING_FLAT;
}
// Is a typed code valid right now? (DUO20 removed — duo is flow-only.)
function isPromoCodeValid(code){
  if (!code) return false;
  return K5_FORMAT.test(code);
}

// KNITLY5 single-use per email (soft client-side guard — real guard = Stripe coupon settings)
function k5UsedList(){ try { return JSON.parse(localStorage.getItem(K5_USED_KEY) || '[]'); } catch(_){ return []; } }
function isK5Used(email){ return !!email && k5UsedList().includes(email.trim().toLowerCase()); }
function markK5Used(email){
  if (!email) return;
  const e = email.trim().toLowerCase();
  const l = k5UsedList();
  if (!l.includes(e)){ l.push(e); localStorage.setItem(K5_USED_KEY, JSON.stringify(l)); }
}
// Capture an email (newsletter / checkout). Local-only without a backend.
function captureEmail(email){
  if (!email) return;
  const e = email.trim().toLowerCase();
  localStorage.setItem('knitly-customer-email', e);
  try {
    const l = JSON.parse(localStorage.getItem(EMAILS_KEY) || '[]');
    if (!l.includes(e)){ l.push(e); localStorage.setItem(EMAILS_KEY, JSON.stringify(l)); }
  } catch(_){}
}
Object.assign(window, { computePromo, computeShipping, isDuoOffer, isPromoCodeValid, isK5Used, markK5Used, captureEmail, cartUnitCount });

// ============ PRODUCT GRID ============
function renderProducts(){
  const pg = $('#pg');
  if (!pg) return;
  pg.innerHTML = PRODUCTS
    .filter(p => state.filter === 'all' || p.format === state.filter)
    .map(p => {
      const [img1, img2] = p.photos;
      return `
      <article class="pc" data-format="${p.format}" data-id="${p.id}" onclick="openProduct('${p.id}')">
        <div class="pc-img">
          <img class="pc-photo pc-photo-1" src="${photoUrl(img1)}" alt="${p.label}" loading="lazy">
          <img class="pc-photo pc-photo-2" src="${photoUrl(img2)}" alt="${p.label} — autre angle" loading="lazy">
          <div class="pc-tag">${p.size}</div>
          <div class="pc-swatch" style="background:${p.hex};"></div>
        </div>
        <div class="pc-info">
          <div class="pc-name">${p.colorName.toUpperCase()}</div>
          <div class="pc-meta">${p.format === 'court' ? 'COURT · 40 CM' : 'GRAND · 80 CM'} · MAILLE 3D</div>
          <div class="pc-foot">
            <span class="pc-price">${fmtEUR(p.price)}</span>
            <button class="pc-add" data-add="${p.id}" onclick="event.stopPropagation();addToCart('${p.id}')">+ AJOUTER</button>
          </div>
        </div>
      </article>
    `;
    }).join('');
}
function filterP(f){
  state.filter = f;
  $$('.fb').forEach(b => b.classList.toggle('on', b.dataset.f === f));
  renderProducts();
}
window.filterP = filterP;

// ============ SWATCHES ============
function renderSwatches(){
  const root = $('#swatches');
  if (!root) return;
  root.innerHTML = COLORS.map(c => `
    <div class="sw" onclick="goToColor('${c.id}')">
      <div class="sw-strap" style="background:${c.hex};"></div>
      <div class="sw-label">${c.name}</div>
    </div>
  `).join('');
}

// Click a swatch → reset filter, scroll to that color's card in the grid, flash it.
function goToColor(colorId){
  if (state.filter !== 'all') {
    state.filter = 'all';
    $$('.fb').forEach(b => b.classList.toggle('on', b.dataset.f === 'all'));
    renderProducts();
  }
  // Wait a frame for the DOM to settle if we just re-rendered.
  requestAnimationFrame(() => {
    const card = document.querySelector(`.pc[data-id="${colorId}_court"]`)
              || document.querySelector(`.pc[data-id="${colorId}_grand"]`);
    if (!card) return;
    const top = card.getBoundingClientRect().top + window.scrollY - 90;
    window.scrollTo({ top, behavior: 'smooth' });
    card.classList.remove('pulse');
    void card.offsetWidth;
    card.classList.add('pulse');
    setTimeout(() => card.classList.remove('pulse'), 1800);
  });
}
window.goToColor = goToColor;

// ============ PRODUCT MODAL ============
function openProduct(id){
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  $('#pm-name').textContent = p.colorName;
  $('#pm-format').textContent = p.format === 'court' ? 'COURT · 40 CM' : 'GRAND · 80 CM';
  $('#pm-price').textContent = fmtEUR(p.price);
  $('#pm-swatch').style.background = p.hex;
  $('#pm-add').onclick = () => { addToCart(id); closeProduct(); };
  const gallery = $('#pm-gallery');
  gallery.innerHTML = p.photos.map((f, i) => `
    <img class="pm-photo ${i===0?'on':''}" src="${photoUrl(f)}" data-i="${i}" alt="${p.label} ${i+1}">
  `).join('');
  const thumbs = $('#pm-thumbs');
  thumbs.innerHTML = p.photos.map((f, i) => `
    <button class="pm-thumb ${i===0?'on':''}" data-i="${i}" onclick="pmGo(${i})">
      <img src="${photoUrl(f)}" alt="thumb ${i+1}">
    </button>
  `).join('');
  $('#pm-ov').hidden = false;
  document.body.style.overflow = 'hidden';
}
function pmGo(i){
  $$('.pm-photo').forEach((el, j) => el.classList.toggle('on', j === i));
  $$('.pm-thumb').forEach((el, j) => el.classList.toggle('on', j === i));
}
function closeProduct(){
  $('#pm-ov').hidden = true;
  document.body.style.overflow = '';
}
window.openProduct = openProduct;
window.pmGo = pmGo;
window.closeProduct = closeProduct;

// ============ CART ============
function openCart(){
  renderCart();
  $('#cart-drawer').classList.add('open');
  $('#cart-ov').classList.add('show');
  $('#cart-drawer').setAttribute('aria-hidden','false');
}
function closeCart(){
  $('#cart-drawer').classList.remove('open');
  $('#cart-ov').classList.remove('show');
  $('#cart-drawer').setAttribute('aria-hidden','true');
}
window.openCart = openCart;
window.closeCart = closeCart;

function addToCart(id){
  const product = PRODUCTS.find(p => p.id === id);
  if (!product) return;
  setDuo(false);                       // any manual add breaks a duo order
  const existing = state.cart.find(i => i.id === id);
  if (existing) existing.qty += 1;
  else state.cart.push({ id, qty: 1 });
  saveCart();
  renderCart();
  showToast(`✓ ${product.label.toUpperCase()} AJOUTÉ`);
  if (!$('#cart-drawer').classList.contains('open')) {
    openCart();
  }
}
// Add exactly the two duo items atomically and flag the cart as a DUO order.
// This is the ONLY path that grants the duo deal (−20% + free shipping).
function addDuo(aId, bId){
  const a = PRODUCTS.find(p => p.id === aId);
  const b = PRODUCTS.find(p => p.id === bId);
  if (!a || !b) return;
  state.cart = [{ id: aId, qty: 1 }, { id: bId, qty: 1 }];
  state.promo = null;                  // duo deal is not a typed code
  localStorage.removeItem('knitly-promo');
  setDuo(true);
  saveCart();
  renderCart();
  showToast('✓ DUO AJOUTÉ · LIVRAISON OFFERTE');
  openCart();
}
window.addDuo = addDuo;
function changeQty(id, delta){
  const item = state.cart.find(i => i.id === id);
  if (!item) return;
  setDuo(false);                       // editing quantities breaks the duo
  item.qty += delta;
  if (item.qty <= 0) state.cart = state.cart.filter(i => i.id !== id);
  saveCart();
  renderCart();
}
function removeItem(id){
  setDuo(false);                       // removing an item breaks the duo
  state.cart = state.cart.filter(i => i.id !== id);
  saveCart();
  renderCart();
}
window.changeQty = changeQty;
window.removeItem = removeItem;

function renderCart(){
  if (!$('#cart-count')) return;
  const count = state.cart.reduce((s, i) => s + i.qty, 0);
  $('#cart-count').textContent = count;
  $('#cart-count').style.display = count ? 'inline-block' : 'none';
  $('#cart-title-count').textContent = `(${count} ARTICLE${count > 1 ? 'S' : ''})`;

  const items = state.cart.map(item => {
    const p = PRODUCTS.find(x => x.id === item.id);
    if (!p) return '';
    return `
      <div class="cart-item">
        <div class="img"><img src="${photoUrl(p.photos[0])}" alt="${p.label}"></div>
        <div>
          <div class="name">${p.colorName.toUpperCase()}</div>
          <div class="meta">${p.size} · ${p.format === 'court' ? 'COURT' : 'GRAND'}</div>
          <div class="qty">
            <button onclick="changeQty('${p.id}',-1)" aria-label="moins">−</button>
            <span>${item.qty}</span>
            <button onclick="changeQty('${p.id}',1)" aria-label="plus">+</button>
          </div>
          <button class="rm" onclick="removeItem('${p.id}')">SUPPRIMER</button>
        </div>
        <div class="price">${fmtEUR(p.price * item.qty)}</div>
      </div>
    `;
  }).join('');
  $('#cart-items').innerHTML = items;
  $('#cart-empty').hidden = state.cart.length > 0;
  $('#cart-footer').hidden = state.cart.length === 0;

  // DUO banner inside the cart — shown only for genuine duo orders.
  const duoActive = isDuoOffer();
  let duoTag = $('#cart-duo-tag');
  if (duoActive){
    if (!duoTag){
      duoTag = document.createElement('div');
      duoTag.id = 'cart-duo-tag';
      duoTag.className = 'cart-duo-tag';
      const itemsEl = $('#cart-items');
      itemsEl.parentNode.insertBefore(duoTag, itemsEl);
    }
    duoTag.innerHTML = `<span class="duo-badge">OFFRE DUO</span><span class="duo-txt">−20% appliqué · <strong>Livraison gratuite</strong></span>`;
    duoTag.hidden = false;
  } else if (duoTag){
    duoTag.hidden = true;
  }

  // Totals
  const subtotal = state.cart.reduce((s, i) => {
    const p = PRODUCTS.find(x => x.id === i.id);
    return s + (p ? p.price * i.qty : 0);
  }, 0);
  const promo = computePromo();
  const discount = promo.amount;
  const shipping = computeShipping(subtotal);
  const total = Math.max(0, subtotal - discount + shipping);
  $('#cart-subtotal').textContent = fmtEUR(subtotal);
  $('#cart-disc').textContent = '−' + fmtEUR(discount);
  $('#cart-disc-row').hidden = !discount;
  const discLabelEl = $('#cart-disc-row .mono');
  if (discLabelEl) discLabelEl.textContent = promo.duo ? 'OFFRE DUO −20%' : 'REMISE';
  const shipEl = $('#cart-shipping');
  if (shipEl){
    if (shipping === 0 && subtotal > 0){
      shipEl.textContent = promo.duo ? 'GRATUITE' : 'OFFERTE';
      shipEl.classList.toggle('free', true);
    } else {
      shipEl.textContent = fmtEUR(shipping);
      shipEl.classList.toggle('free', false);
    }
  }
  $('#cart-total').textContent = fmtEUR(total);
  // Only show the "code applied" row for typed codes, not the duo deal.
  $('#promo-applied').hidden = !(discount && !promo.duo);
  if (discount && !promo.duo) {
    $('#promo-applied').innerHTML =
      `<span>✓ CODE ${promo.label} APPLIQUÉ — −${fmtEUR(discount)}</span>` +
      `<button class="promo-remove" onclick="removePromo()" aria-label="Retirer le code">RETIRER ✕</button>`;
  }

  // Hide the newsletter offer banner once the user has subscribed,
  // dismissed the popup, or explicitly interacted with the offer.
  const banner = document.querySelector('.promo-banner');
  const offerDone = localStorage.getItem('knitly-nl-subscribed')
                 || localStorage.getItem('knitly-offer-dismissed')
                 || localStorage.getItem('knitly-nl-dismissed');
  if (banner) banner.hidden = !!offerDone;
}

function removePromo(){
  state.promo = null;
  localStorage.removeItem('knitly-promo');
  renderCart();
  showToast('✓ CODE PROMO RETIRÉ');
}
window.removePromo = removePromo;

// ============ PROMO ============
function applyPromo(){
  const input = $('#cart-promo-input');
  const code = input.value.trim().toUpperCase();
  const err = $('#promo-error');
  err.hidden = true;
  err.textContent = '';
  if (!code) {
    err.textContent = 'Veuillez saisir un code';
    err.hidden = false;
    return;
  }
  // KNITLY5 (and any code) cannot be combined with the automatic Duo offer.
  if (isDuoOffer()) {
    err.textContent = "Code non cumulable avec l'offre Duo";
    err.hidden = false;
    input.classList.add('shake');
    setTimeout(() => input.classList.remove('shake'), 400);
    return;
  }
  if (isPromoCodeValid(code)) {
    state.promo = code;
    localStorage.setItem('knitly-promo', code);
    input.value = '';
    renderCart();
    showToast(`✓ CODE ${code} APPLIQUÉ`);
  } else {
    err.textContent = code === 'DUO20' ? 'Ajoutez 2 articles pour le duo'
      : (code === 'KNITLY5' ? 'Saisissez le code personnel reçu par email (KNITLY5-…)' : 'Code invalide');
    err.hidden = false;
    // shake input briefly
    input.classList.add('shake');
    setTimeout(() => input.classList.remove('shake'), 400);
  }
}
window.applyPromo = applyPromo;

// ============ CHECKOUT ============
function checkout(){
  if (state.cart.length === 0) return;
  const btn = $('#btn-checkout');
  btn.disabled = true;
  btn.classList.add('loading');
  const original = btn.innerHTML;
  btn.innerHTML = '<span class="spinner"></span> REDIRECTION…';
  setTimeout(() => {
    window.location.href = 'checkout.html';
  }, 900);
}
window.checkout = checkout;

// ============ TOAST ============
let toastT;
function showToast(msg){
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

// ============ NEWSLETTER ============
function openNL(){ $('#nl-ov').hidden = false; }
function closeNL(){
  $('#nl-ov').hidden = true;
  localStorage.setItem('knitly-nl-dismissed', '1');
}
// Triggered from the cart offer banner — dismiss the banner permanently
// regardless of whether the user actually submits the newsletter form.
function dismissOffer(){
  localStorage.setItem('knitly-offer-dismissed', '1');
  closeCart();
  openNL();
}
window.dismissOffer = dismissOffer;
function revealPromo(){
  const e = $('#nl-email').value;
  if (!e || !/\S+@\S+\.\S+/.test(e)) return;
  captureEmail(e);                       // store for newsletter + checkout prefill
  $('#nl-promo').hidden = false;         // reveal the KNITLY5 code
  localStorage.setItem('knitly-nl-dismissed', '1');
  localStorage.setItem('knitly-nl-subscribed', '1');
  // Fire-and-forget: send the welcome email via the Netlify function.
  // No-op (silently) if the email backend isn't configured yet.
  try {
    fetch('/.netlify/functions/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: e.trim(), website: ($('#nl-hp') && $('#nl-hp').value) || '', source: 'popup' }),
    }).catch(() => {});
  } catch(_){}
  // Cart may already be in the DOM — refresh so the offer banner disappears.
  renderCart();
}
// Footer newsletter : inscription réelle (même endpoint que le pop-up).
function footerSubscribe(form){
  const input = form.querySelector('input[name="email"]');
  const hp = form.querySelector('input[name="website"]');
  const btn = form.querySelector('button');
  const email = (input.value || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)){ input.focus(); return; }
  btn.disabled = true; btn.textContent = 'Envoi…';
  fetch('/.netlify/functions/subscribe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, website: hp ? hp.value : '', source: 'footer' }),
  }).then(r => {
    btn.disabled = false;
    if (r.ok){ captureEmail(email); localStorage.setItem('knitly-nl-subscribed', '1'); btn.textContent = 'Merci ✓'; input.value = ''; }
    else btn.textContent = r.status === 429 ? 'Réessayez plus tard' : 'Email invalide';
  }).catch(() => { btn.disabled = false; btn.textContent = 'Réessayer'; });
}
window.footerSubscribe = footerSubscribe;
window.openNL = openNL;
window.closeNL = closeNL;
window.revealPromo = revealPromo;

// ============ INIT ============
function init(){
  renderProducts();
  renderSwatches();
  renderCart();
  // Auto-show newsletter after 3.5s on first visit
  if (!localStorage.getItem('knitly-nl-dismissed')) {
    setTimeout(openNL, 3500);
  }
  // Close cart / modal / NL on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeCart(); closeNL(); closeProduct(); }
  });
  // Click outside product modal to close
  $('#pm-ov')?.addEventListener('click', e => {
    if (e.target.id === 'pm-ov') closeProduct();
  });
}
init();
