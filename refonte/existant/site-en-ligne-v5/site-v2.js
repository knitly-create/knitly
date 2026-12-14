// ============================================================
// KNITLY V2 — animations & interactions
// Relies on site.js for cart / products / colors / formats
// ============================================================

(function(){
  const $ = (s, p = document) => p.querySelector(s);
  const $$ = (s, p = document) => [...p.querySelectorAll(s)];

  // ============ COLOR CYCLE (hero) ============
  // Order matters: starts strong with mannequin shots, alternates with flat shots
  const HERO_SEQ = [
    { id:'ember',    name:'Ember',     hex:'#e8501a', photo:'ember-grand-2.webp',     flat:false },
    { id:'klein',    name:'Klein',     hex:'#1a3bff', photo:'klein-grand-2.webp',     flat:false },
    { id:'aura',     name:'Aura',      hex:'#7b2abd', photo:'aura-grand-2.webp',      flat:false },
    { id:'cognac',   name:'Cognac',    hex:'#7a3b28', photo:'cognac-grand-2.webp',    flat:false },
    { id:'shadow',   name:'Shadow',    hex:'#1a1a1a', photo:'shadow-grand-2.webp',    flat:false },
    { id:'volt',     name:'Volt',      hex:'#c8d400', photo:'volt-grand-2.webp',       flat:false },
    { id:'glacial',  name:'Glacial',   hex:'#009db5', photo:'glacial-grand-2.webp',    flat:false },
    { id:'neon_rose',name:'Neon Rose', hex:'#e01070', photo:'neon_rose-grand-2.webp',  flat:false },
  ];

  let heroIdx = 0;
  let heroTimer = null;
  const HERO_INTERVAL = 5000;

  function preloadHero(){
    HERO_SEQ.forEach(c => { const i = new Image(); i.src = `assets/products/${c.photo}`; });
  }

  function buildHeroPhotos(){
    const stage = $('#hero-stage');
    if (!stage) return;
    stage.innerHTML = HERO_SEQ.map((c,i) =>
      `<img class="hero-photo${c.flat?' flat':''}${i===0?' on':''}" data-i="${i}" src="assets/products/${c.photo}" alt="Knitly ${c.name}" loading="${i===0?'eager':'lazy'}">`
    ).join('');
  }

  function buildHeroRail(){
    const rail = $('#hero-rail');
    if (!rail) return;
    rail.innerHTML = HERO_SEQ.map((c,i) => `
      <div class="hero-rail-item${i===0?' active':''}" data-i="${i}">
        <span class="num">0${i+1}</span>
        <span class="swatch" style="background:${c.hex};"></span>
        <span class="name">${c.name.toUpperCase()}</span>
        <span class="bar"></span>
      </div>
    `).join('');
    rail.addEventListener('click', e => {
      const item = e.target.closest('.hero-rail-item');
      if (!item) return;
      const i = +item.dataset.i;
      setHero(i, true);
    });
  }

  function setHero(i, userTriggered){
    heroIdx = (i + HERO_SEQ.length) % HERO_SEQ.length;
    const c = HERO_SEQ[heroIdx];

    // CSS var → cascades to logo, button, knit, accents
    document.documentElement.style.setProperty('--live', c.hex);

    // 3D sleeve color (if hero-3d loaded)
    if (typeof window.KNITLY_SET_3D_COLOR === 'function') window.KNITLY_SET_3D_COLOR(c.hex);

    // photos
    $$('#hero-stage .hero-photo').forEach((el,j) => el.classList.toggle('on', j===heroIdx));

    // labels
    const nameEl = $('#hero-color-name');
    const chipEl = $('#hero-chip');
    const lyEl = $('#hero-ly');
    if (nameEl) nameEl.textContent = c.name;
    if (chipEl) chipEl.style.background = c.hex;
    if (lyEl) lyEl.textContent = c.name.toLowerCase().replace(/\s+/g,'');
    const cwEl = $('#hero-colorword');
    if (cwEl) cwEl.textContent = c.name.toLowerCase().replace(/\s+/g,'');

    // rail active + restart fill animation
    $$('#hero-rail .hero-rail-item').forEach((el,j) => el.classList.toggle('active', j===heroIdx));
    const activeBar = $('#hero-rail .hero-rail-item.active .bar');
    if (activeBar){
      activeBar.style.animation = 'none';
      void activeBar.offsetWidth;
      activeBar.style.animation = '';
    }

    // sticky cta
    const stickyName = $('#sk-name');
    const stickyChip = $('#sk-chip');
    const stickyPrice = $('#sk-price');
    if (stickyName) stickyName.textContent = `KNITLY · ${c.name.toUpperCase()}`;
    if (stickyChip) stickyChip.style.background = c.hex;
    if (stickyPrice) stickyPrice.textContent = '19,90 €';
    window.STICKY_COLOR = c.id;

    if (userTriggered) restartHeroTimer();
  }

  function tick(){ setHero(heroIdx + 1, false); }
  function startHeroTimer(){ clearInterval(heroTimer); heroTimer = setInterval(tick, HERO_INTERVAL); }
  function restartHeroTimer(){ startHeroTimer(); }

  // Pause when tab not visible
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInterval(heroTimer);
    else startHeroTimer();
  });

  // ============ CONFIGURATOR ============
  const CFG_COLORS = [
    { id:'ember', name:'Ember', hex:'#e8501a' },
    { id:'klein', name:'Klein', hex:'#1a3bff' },
    { id:'aura', name:'Aura', hex:'#7b2abd' },
    { id:'cognac', name:'Cognac', hex:'#7a3b28' },
    { id:'shadow', name:'Shadow', hex:'#1a1a1a' },
    { id:'volt', name:'Volt', hex:'#c8d400' },
    { id:'glacial', name:'Glacial', hex:'#009db5' },
    { id:'neon_rose', name:'Neon Rose', hex:'#e01070' },
  ];
  const CFG_SIZES = [
    { id:'court', name:'Court · 40 cm', sz:'40', price:19.90 },
    { id:'grand', name:'Grand · 80 cm', sz:'80', price:27.90 },
  ];
  const cfg = { color:'ember', size:'court' };

  function cfgPreviewPath(){
    const c = cfg.color;
    const f = cfg.size;
    // Use grand-2 (mannequin/flat) for grand, court-2 for court
    if (f === 'grand') {
      const map = { ember:'ember-grand-2.webp', klein:'klein-grand-2.webp', aura:'aura-grand-2.webp', cognac:'cognac-grand-2.webp', shadow:'shadow-grand-2.webp', volt:'volt-grand-2.webp', glacial:'glacial-grand-2.webp', neon_rose:'neon_rose-grand-2.webp' };
      return `assets/products/${map[c]}`;
    }
    const courtMap = { ember:'ember-court-2.webp', klein:'klein-court-2.webp', aura:'aura-court-2.webp', cognac:'cognac-court-2.webp', shadow:'shadow-court-2.webp', volt:'volt-court-2.webp', glacial:'glacial-court-2.webp', neon_rose:'neon_rose-court-2.webp' };
    return `assets/products/${courtMap[c]}`;
  }

  function renderCfg(){
    const cw = $('#cfg-colors');
    if (!cw) return;
    cw.innerHTML = CFG_COLORS.map(c => `
      <button class="cfg-color${c.id===cfg.color?' on':''}" data-id="${c.id}" style="--c:${c.hex};background:${c.hex};" aria-label="${c.name}"></button>
    `).join('');
    cw.onclick = e => {
      const b = e.target.closest('.cfg-color');
      if (!b) return;
      cfg.color = b.dataset.id;
      // Also sync the live accent
      const found = CFG_COLORS.find(c => c.id === cfg.color);
      if (found) document.documentElement.style.setProperty('--live', found.hex);
      updateCfg();
    };

    const sw = $('#cfg-sizes');
    sw.innerHTML = CFG_SIZES.map(s => `
      <button class="cfg-size${s.id===cfg.size?' on':''}" data-id="${s.id}">
        <span class="sz">${s.sz}<small style="font-size:.4em;letter-spacing:.05em;margin-left:6px;">cm</small></span>
        <span class="nm">${s.name.split('·')[0].trim()}</span>
        <span class="pr">${s.price.toFixed(2).replace('.',',')} €</span>
      </button>
    `).join('');
    sw.onclick = e => {
      const b = e.target.closest('.cfg-size');
      if (!b) return;
      cfg.size = b.dataset.id;
      updateCfg();
    };

    updateCfg();

    $('#cfg-add').onclick = () => {
      if (typeof window.addToCart === 'function') {
        window.addToCart(`${cfg.color}_${cfg.size}`);
      }
    };
  }

  function updateCfg(){
    $$('#cfg-colors .cfg-color').forEach(b => b.classList.toggle('on', b.dataset.id===cfg.color));
    $$('#cfg-sizes .cfg-size').forEach(b => b.classList.toggle('on', b.dataset.id===cfg.size));
    const c = CFG_COLORS.find(x => x.id===cfg.color);
    const s = CFG_SIZES.find(x => x.id===cfg.size);
    $('#cfg-pick-color') && ($('#cfg-pick-color').textContent = c.name);
    $('#cfg-pick-size') && ($('#cfg-pick-size').textContent = s.name);
    $('#cfg-total').textContent = s.price.toFixed(2).replace('.',',') + ' €';

    // Preview image swap
    const prev = $('#cfg-preview-img');
    const newSrc = cfgPreviewPath();
    if (prev.dataset.src !== newSrc) {
      prev.classList.remove('on');
      const tmp = new Image();
      tmp.onload = () => {
        prev.src = newSrc;
        prev.dataset.src = newSrc;
        requestAnimationFrame(() => prev.classList.add('on'));
      };
      tmp.src = newSrc;
    }
  }

  // ============ COLOR SPEC SCROLLER ============
  let SPEC_DATA = [];
  function buildSpec(){
    const root = $('#spec-scroller');
    if (!root) return;
    SPEC_DATA = [
      { id:'ember', name:'EMBER', hex:'#e8501a', sub:'Solar / Brut', photo:'ember-grand-2.webp' },
      { id:'klein', name:'KLEIN', hex:'#1a3bff', sub:'Électrique / Net', photo:'klein-grand-2.webp' },
      { id:'aura',  name:'AURA',  hex:'#7b2abd', sub:'Profond / Mystique', photo:'aura-grand-2.webp' },
      { id:'cognac',name:'COGNAC',hex:'#7a3b28', sub:'Chaud / Noble', photo:'cognac-grand-2.webp' },
      { id:'shadow',name:'SHADOW',hex:'#1a1a1a', sub:'Total / Neutre', photo:'shadow-grand-2.webp' },
      { id:'volt',  name:'VOLT',  hex:'#c8d400', sub:'Acide / Vif', photo:'volt-grand-2.webp' },
      { id:'glacial',name:'GLACIAL',hex:'#009db5', sub:'Frais / Marine', photo:'glacial-grand-2.webp' },
      { id:'neon_rose',name:'NEON ROSE',hex:'#e01070', sub:'Pop / Pulse', photo:'neon_rose-grand-2.webp' },
    ];
    root.innerHTML = SPEC_DATA.map((c,i) => `
      <article class="spec-card" data-id="${c.id}" style="--bg:${c.hex}22;" onclick="window.scrollToCfgWithColor && window.scrollToCfgWithColor('${c.id}')">
        <div class="img"><img src="assets/products/${c.photo}" alt="Knitly ${c.name}" loading="lazy" draggable="false"></div>
        <div class="top">
          <span class="idx">0${i+1} / 08</span>
          <span class="swatch" style="background:${c.hex};"></span>
        </div>
        <div class="info">
          <div>
            <div class="nm">${c.name}</div>
            <div style="font-family:var(--f-mono);font-size:10px;letter-spacing:.24em;margin-top:6px;opacity:.85;">${c.sub.toUpperCase()}</div>
          </div>
          <div class="px"><span class="e">19,90 €</span><span>→ 27,90 €</span></div>
        </div>
      </article>
    `).join('');
    bindSpecNav(root);
  }

  function bindSpecNav(root){
    const prev = $('#spec-prev'), next = $('#spec-next'), bar = $('#spec-bar');
    const wrap = root.parentElement; // .spec-wrap
    let position = 0;        // pixels translated (always >= 0)
    let dragOffset = 0;      // additional offset during drag

    const step = () => {
      const c = root.querySelector('.spec-card');
      if (!c) return 460 + 18;
      return c.getBoundingClientRect().width + 18;
    };
    const maxPos = () => Math.max(0, root.scrollWidth - wrap.clientWidth);

    const apply = (animate = true) => {
      root.style.transition = animate ? '' : 'none';
      root.style.transform = `translateX(${-position}px)`;
      // progress bar
      const mp = maxPos();
      const pct = mp > 0 ? Math.min(100, Math.max(0, (position / mp) * 100)) : 100;
      if (bar) bar.style.width = pct + '%';
      // disabled states
      if (prev) prev.disabled = position <= 2;
      if (next) next.disabled = position >= mp - 2;
    };

    const goTo = (p, animate = true) => {
      position = Math.min(maxPos(), Math.max(0, p));
      apply(animate);
    };

    if (prev) prev.onclick = () => goTo(position - step(), true);
    if (next) next.onclick = () => goTo(position + step(), true);

    // Drag-to-scroll (mouse + touch)
    let dragging = false, startX = 0, startPos = 0;
    const onDown = (e) => {
      if (e.target.closest('button,a')) return;
      dragging = true;
      startX = (e.touches?.[0]?.pageX) ?? e.pageX;
      startPos = position;
      root.classList.add('dragging');
      if (e.cancelable) e.preventDefault();
    };
    const onMove = (e) => {
      if (!dragging) return;
      const x = (e.touches?.[0]?.pageX) ?? e.pageX;
      position = Math.min(maxPos() + 60, Math.max(-60, startPos - (x - startX)));
      apply(false);
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove('dragging');
      goTo(position, true); // clamp + animate
    };

    root.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    root.addEventListener('touchstart', onDown, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('touchend', onUp);

    // Wheel: vertical wheel scrolls horizontally when over the scroller
    wrap.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        position = position + e.deltaY;
        position = Math.min(maxPos(), Math.max(0, position));
        apply(false);
        e.preventDefault();
      }
    }, { passive: false });

    // Recompute on resize
    window.addEventListener('resize', () => goTo(position, false));

    // Prevent native image drag
    root.addEventListener('dragstart', e => e.preventDefault());

    apply(false);
  }

  window.scrollToCfgWithColor = function(id){
    cfg.color = id;
    const found = CFG_COLORS.find(c => c.id === id);
    if (found) document.documentElement.style.setProperty('--live', found.hex);
    updateCfg();
    const el = document.getElementById('cfg');
    if (el) window.scrollTo({ top: el.offsetTop - 60, behavior:'smooth' });
  };

  // ============ FAQ ACCORDION ============
  function bindFaq(){
    $$('.faq-item').forEach(item => {
      const q = $('.faq-q', item);
      q.onclick = () => {
        const open = item.classList.contains('open');
        $$('.faq-item').forEach(x => x.classList.remove('open'));
        if (!open) item.classList.add('open');
      };
    });
  }

  // ============ SCROLL REVEALS ============
  function bindReveals(){
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting){
          e.target.classList.add('on');
          obs.unobserve(e.target);
        }
      });
    }, { threshold:0.12, rootMargin:'0px 0px -8% 0px' });
    $$('[data-rv]').forEach(el => obs.observe(el));
  }

  // ============ STICKY CTA — conditional visibility ============
  function bindStickyCta(){
    const cta = $('#sticky-cta');
    if (!cta) return;

    // Stop zones: when the top of any of these enters the upper half of the viewport, hide CTA.
    const stopSelectors = ['#bundle', '#faq', '.footer-cta', 'footer.footer'];

    const onScroll = () => {
      const heroH = ($('.hero')?.offsetHeight || 800) - 80;
      const pastHero = window.scrollY > heroH;
      if (!pastHero) { cta.classList.remove('show'); return; }

      // Hide when any stop section's top is within the upper 75% of the viewport
      const vh = window.innerHeight;
      let inStopZone = false;
      for (const sel of stopSelectors){
        const el = document.querySelector(sel);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        // Section is "in zone" once its top reaches 75% down the viewport AND not yet scrolled past
        if (r.top < vh * 0.75 && r.bottom > 0) { inStopZone = true; break; }
      }
      cta.classList.toggle('show', !inStopZone);
    };

    window.addEventListener('scroll', onScroll, { passive:true });
    window.addEventListener('resize', onScroll);
    onScroll();

    $('#sticky-cta-btn').onclick = () => {
      const id = (window.STICKY_COLOR || 'ember') + '_court';
      if (typeof window.addToCart === 'function') window.addToCart(id);
    };
  }

  // ============ BUNDLE DUO COMPOSER ============
  const DUO_COLORS = [
    { id:'ember', name:'Ember', hex:'#e8501a' },
    { id:'klein', name:'Klein', hex:'#1a3bff' },
    { id:'aura', name:'Aura', hex:'#7b2abd' },
    { id:'cognac', name:'Cognac', hex:'#7a3b28' },
    { id:'shadow', name:'Shadow', hex:'#1a1a1a' },
    { id:'volt', name:'Volt', hex:'#c8d400' },
    { id:'glacial', name:'Glacial', hex:'#009db5' },
    { id:'neon_rose', name:'Neon Rose', hex:'#e01070' },
  ];
  const DUO_SIZES = [
    { id:'court', label:'Court', sz:'40 cm', price:19.90 },
    { id:'grand', label:'Grand', sz:'80 cm', price:27.90 },
  ];
  const duoState = { a:null, b:null }; // each: {color, size}

  function duoPhotoPath(color, size){
    const map = {
      grand:{ ember:'ember-grand-2.webp', klein:'klein-grand-2.webp', aura:'aura-grand-2.webp', cognac:'cognac-grand-2.webp', shadow:'shadow-grand-2.webp', volt:'volt-grand-2.webp', glacial:'glacial-grand-2.webp', neon_rose:'neon_rose-grand-2.webp' },
      court:{ ember:'ember-court-2.webp', klein:'klein-court-2.webp', aura:'aura-court-2.webp', cognac:'cognac-court-2.webp', shadow:'shadow-court-2.webp', volt:'volt-court-2.webp', glacial:'glacial-court-2.webp', neon_rose:'neon_rose-court-2.webp' },
    };
    return `assets/products/${map[size][color]}`;
  }

  function buildDuo(){
    if (!$('#duo')) return;
    ['a','b'].forEach(slot => {
      // colors
      const colWrap = $(`[data-slot-colors="${slot}"]`);
      colWrap.innerHTML = DUO_COLORS.map(c => `
        <button class="duo-color" data-c="${c.id}" style="--c:${c.hex};background:${c.hex};" aria-label="${c.name}"></button>
      `).join('');
      colWrap.onclick = e => {
        const b = e.target.closest('.duo-color');
        if (!b) return;
        duoState[slot] = duoState[slot] || { color:null, size:'court' };
        duoState[slot].color = b.dataset.c;
        renderDuo();
      };
      // sizes
      const szWrap = $(`[data-slot-sizes="${slot}"]`);
      szWrap.innerHTML = DUO_SIZES.map(s => `
        <button class="duo-size" data-s="${s.id}">
          <span>${s.label} · ${s.sz}</span>
          <span>${s.price.toFixed(2).replace('.',',')} €</span>
        </button>
      `).join('');
      szWrap.onclick = e => {
        const b = e.target.closest('.duo-size');
        if (!b) return;
        duoState[slot] = duoState[slot] || { color:null, size:'court' };
        duoState[slot].size = b.dataset.s;
        renderDuo();
      };
    });

    // Presets
    $$('.duo-preset').forEach(b => {
      b.onclick = () => {
        const items = JSON.parse(b.dataset.preset);
        duoState.a = { color: items[0].c, size: items[0].s };
        duoState.b = { color: items[1].c, size: items[1].s };
        renderDuo();
      };
    });

    // Add CTA
    $('#duo-cta').onclick = () => {
      if (!duoState.a || !duoState.b || !duoState.a.color || !duoState.b.color) return;
      const aId = `${duoState.a.color}_${duoState.a.size}`;
      const bId = `${duoState.b.color}_${duoState.b.size}`;
      // Dedicated duo path → sets the internal duo flag (−20% + free shipping).
      // This is the ONLY way to unlock the duo deal (anti-cheat).
      if (typeof window.addDuo === 'function') {
        window.addDuo(aId, bId);
      }
    };

    renderDuo();
  }

  function renderDuo(){
    ['a','b'].forEach(slot => {
      const st = duoState[slot];
      const slotEl = document.querySelector(`.duo-slot[data-slot="${slot}"]`);
      const filled = !!(st && st.color);
      slotEl.classList.toggle('filled', filled);
      $(`#duo-${slot}-status`).textContent = filled ? '✓ PRÊT' : 'À CHOISIR';

      if (filled){
        const c = DUO_COLORS.find(x => x.id === st.color);
        const sz = DUO_SIZES.find(x => x.id === (st.size||'court'));
        const img = $(`#duo-${slot}-img`);
        const newSrc = duoPhotoPath(st.color, st.size||'court');
        if (img.src.indexOf(newSrc.split('/').pop()) < 0){
          img.classList.remove('on');
          img.onload = () => requestAnimationFrame(() => img.classList.add('on'));
          img.src = newSrc;
        } else {
          img.classList.add('on');
        }
        $(`#duo-${slot}-empty`).style.display = 'none';
        $(`#duo-${slot}-nm`).textContent = c.name;
        $(`#duo-${slot}-nm`).classList.remove('empty');
        $(`#duo-${slot}-sz`).textContent = `${sz.label} · ${sz.sz}`;
        $(`#duo-${slot}-px`).textContent = sz.price.toFixed(2).replace('.',',') + ' €';
      } else {
        $(`#duo-${slot}-img`).classList.remove('on');
        $(`#duo-${slot}-empty`).style.display = '';
        $(`#duo-${slot}-nm`).textContent = '—';
        $(`#duo-${slot}-nm`).classList.add('empty');
        $(`#duo-${slot}-sz`).textContent = 'Aucune sélection';
        $(`#duo-${slot}-px`).textContent = '—';
      }

      // color/size button states
      $$(`[data-slot-colors="${slot}"] .duo-color`).forEach(b => b.classList.toggle('on', b.dataset.c === (st?.color)));
      $$(`[data-slot-sizes="${slot}"] .duo-size`).forEach(b => b.classList.toggle('on', b.dataset.s === (st?.size || 'court')));
    });

    // Totals
    const both = duoState.a?.color && duoState.b?.color;
    const cta = $('#duo-cta');
    cta.disabled = !both;
    if (!both){
      $('#duo-strike').textContent = '— €';
      $('#duo-now').textContent = '— €';
      $('#duo-saving').textContent = 'Sélectionne deux Knitly pour activer la remise −20%';
      return;
    }
    const pA = DUO_SIZES.find(x => x.id === duoState.a.size).price;
    const pB = DUO_SIZES.find(x => x.id === duoState.b.size).price;
    const sum = pA + pB;
    const cheaper = Math.min(pA, pB);
    const discount = cheaper * 0.20;
    const total = sum - discount;
    $('#duo-strike').textContent = sum.toFixed(2).replace('.',',') + ' €';
    $('#duo-now').textContent = total.toFixed(2).replace('.',',') + ' €';
    $('#duo-saving').textContent = `Tu économises ${discount.toFixed(2).replace('.',',')} € · −20% appliqué sur le moins cher`;
  }

  // ============ CHECKOUT OVERRIDE — navigate to v3 (paiement intégré) ============
  // The base site.js redirects to 'checkout.html'. Override to use the v3 page
  // (Stripe Payment Element, DA V4). v2 (redirection hébergée) reste en archive.
  function overrideCheckout(){
    const btn = $('#btn-checkout');
    if (!btn) return;
    btn.onclick = function(){
      if (!window.state || window.state.cart?.length === 0) {
        // state is closure-private in site.js — fallback: just navigate if cart count > 0
      }
      btn.disabled = true;
      btn.classList.add('loading');
      btn.innerHTML = 'REDIRECTION…';
      setTimeout(() => { window.location.href = 'checkout.html'; }, 500);
    };
  }

  // ============ MOBILE NAV ============
  function bindMobileNav(){
    const links = document.querySelector('#nav-links');
    if (!links) return;
    links.addEventListener('click', e => {
      if (e.target.closest('a')) document.body.classList.remove('nav-open');
    });
    // Close on outside tap when open
    document.addEventListener('click', e => {
      if (!document.body.classList.contains('nav-open')) return;
      if (e.target.closest('#nav-links') || e.target.closest('#nav-burger')) return;
      document.body.classList.remove('nav-open');
    });
  }

  // ============ INIT ============
  function init(){
    preloadHero();
    buildHeroPhotos();
    buildHeroRail();
    buildSpec();
    renderCfg();
    buildDuo();
    bindFaq();
    bindReveals();
    bindStickyCta();
    bindMobileNav();
    overrideCheckout();
    setHero(0, false);
    startHeroTimer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
