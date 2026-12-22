#!/usr/bin/env node
// ============================================================
//  KNITLY — contrôle du site EN LIGNE, en lecture seule
// ------------------------------------------------------------
//  Usage : node refonte/outils/controle-site.cjs [URL] [dossier-sortie]
//          URL par défaut : https://knitly.fr
//
//  Ce que fait le script, et rien d'autre :
//    1. ouvre chaque page publique sur iPhone 13 et sur ordinateur (1440 px) :
//       code HTTP, erreurs JavaScript, fichiers qui ne se chargent pas,
//       images cassées, page plus large que l'écran, titre, description,
//       image de partage ; une capture de chaque page ;
//    2. vérifie tous les liens internes ;
//    3. interroge les fonctions Netlify SANS rien leur envoyer
//       (GET seulement : une fonction de formulaire doit répondre 405) ;
//    4. vérifie les pages qui doivent rester cachées (404) ;
//    5. parcours d'achat sur iPhone : Neon Rose 40 cm au panier, panier,
//       page de commande jusqu'à l'affichage du paiement Stripe ;
//       puis un coloris en commande : le bouton d'alerte doit apparaître.
//
//  Ne fait JAMAIS : envoyer un formulaire, cliquer sur « Payer », créer un
//  paiement, modifier le site, Netlify, Stripe ou Brevo.
//  Le panier de test n'existe que dans le navigateur du script.
// ============================================================
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const BASE = (process.argv[2] || 'https://knitly.fr').replace(/\/+$/, '');
const SORTIE = path.resolve(process.argv[3] || path.join(process.cwd(), 'controle-site'));
fs.mkdirSync(SORTIE, { recursive: true });

const PAGES = ['/', '/panier.html', '/commande.html', '/livraison-retours.html', '/cgv.html', '/mentions-legales.html', '/confidentialite.html'];
const ECRANS = {
  iphone: { ...devices['iPhone 13'] },
  ordinateur: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const FONCTIONS_LECTURE = ['public-config', 'stock'];
const FONCTIONS_FORMULAIRE = ['contact', 'subscribe', 'create-payment-intent', 'create-checkout', 'stripe-webhook', 'ship-notify'];
const CACHES = ['/netlify.toml', '/netlify/functions/contact.js', '/tests/', '/page-qui-nexiste-pas-knitly'];
const SECRETS = /sk_live_|sk_test_|rk_live_|whsec_|xkeysib-/;
// bruits connus, sans effet pour la cliente
const BRUITS = [/favicon/i, /google-analytics|googletagmanager/i, /m\.stripe\.(com|network)/i, /r\.stripe\.com/i];

const r = { base: BASE, date: new Date().toISOString(), problemes: [], surveiller: [], ok: [], captures: [], stock: null, poids: null };
const probleme = (ou, quoi) => r.problemes.push({ ou, quoi });
const surveiller = (ou, quoi) => r.surveiller.push({ ou, quoi });
const ok = (quoi) => r.ok.push(quoi);
const bruit = (t) => BRUITS.some((re) => re.test(t));
const court = (u) => String(u).replace(BASE, '') || '/';

async function defiler(page) {
  await page.evaluate(async () => {
    const pas = Math.max(300, innerHeight * 0.8);
    for (let y = 0; y < document.body.scrollHeight; y += pas) { scrollTo(0, y); await new Promise((f) => setTimeout(f, 150)); }
    scrollTo(0, 0);
  });
  await page.waitForTimeout(800);
}

async function controlerPage(ctx, chemin, ecran, liens) {
  const page = await ctx.newPage();
  const erreurs = [], echecs = [];
  // « Failed to load resource » est déjà relevé fichier par fichier ci-dessous
  page.on('console', (m) => { if (m.type() === 'error' && !bruit(m.text()) && !/^Failed to load resource/.test(m.text())) erreurs.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => erreurs.push('JS : ' + String(e.message || e).slice(0, 200)));
  page.on('requestfailed', (q) => { const u = q.url(); if (!bruit(u) && !/^data:|^blob:/.test(u)) echecs.push(court(u) + ' (' + (q.failure() || {}).errorText + ')'); });
  page.on('response', (s) => { const u = s.url(); if (s.status() >= 400 && !bruit(u)) echecs.push(court(u) + ' → ' + s.status()); });
  let rep;
  try {
    rep = await page.goto(BASE + chemin, { waitUntil: 'networkidle', timeout: 45000 });
  } catch (e) {
    try { rep = await page.goto(BASE + chemin, { waitUntil: 'load', timeout: 45000 }); }
    catch (e2) { probleme(chemin + ' (' + ecran + ')', 'la page ne s\'ouvre pas : ' + String(e2.message).split('\n')[0]); await page.close(); return; }
  }
  const code = rep ? rep.status() : 0;
  if (code !== 200) probleme(chemin + ' (' + ecran + ')', 'code HTTP ' + code);
  await defiler(page);
  const info = await page.evaluate(() => ({
    titre: document.title,
    description: (document.querySelector('meta[name="description"]') || {}).content || '',
    ogImage: (document.querySelector('meta[property="og:image"]') || {}).content || '',
    largeur: document.documentElement.scrollWidth, ecran: innerWidth,
    cassees: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).map((i) => i.currentSrc || i.src),
    liens: [...document.querySelectorAll('a[href]')].map((a) => a.href),
  }));
  if (!info.titre) probleme(chemin, 'pas de titre de page');
  if (chemin === '/' && !info.description) surveiller(chemin, 'pas de description pour Google');
  if (chemin === '/' && !info.ogImage) probleme(chemin, 'pas d\'image de partage (og:image)');
  if (chemin === '/' && info.ogImage) r.ogImage = info.ogImage;
  if (info.largeur > info.ecran + 1) probleme(chemin + ' (' + ecran + ')', 'la page dépasse la largeur de l\'écran (' + info.largeur + ' px pour ' + info.ecran + ' px) : on peut la faire glisser de côté');
  for (const i of info.cassees) probleme(chemin + ' (' + ecran + ')', 'image cassée : ' + court(i));
  for (const e of [...new Set(erreurs)]) probleme(chemin + ' (' + ecran + ')', 'erreur dans la console : ' + e);
  for (const e of [...new Set(echecs)]) probleme(chemin + ' (' + ecran + ')', 'fichier non chargé : ' + e);
  for (const l of info.liens) liens.add(l);
  if (chemin === '/' && ecran === 'iphone') {
    const pret = await page.waitForSelector('.vue3d.prete', { timeout: 20000 }).then(() => true).catch(() => false);
    if (pret) ok('la pochette 3D se charge sur iPhone');
    else surveiller('/ (iphone)', 'la 3D n\'a pas signalé qu\'elle était prête en 20 s (le navigateur du contrôle n\'a peut-être pas de carte graphique : à vérifier sur un vrai téléphone)');
  }
  const nom = (chemin === '/' ? 'accueil' : chemin.replace(/^\/|\.html$/g, '')) + '-' + ecran + '.jpg';
  try { await page.screenshot({ path: path.join(SORTIE, nom), fullPage: true, type: 'jpeg', quality: 70 }); r.captures.push(nom); } catch (_) {}
  await page.close();
}

async function parcoursAchat(nav) {
  const ctx = await nav.newContext({ ...ECRANS.iphone });
  const page = await ctx.newPage();
  const etape = async (nom, fn) => { try { await fn(); return true; } catch (e) { surveiller('parcours d\'achat', nom + ' : non vérifiable automatiquement (' + String(e.message).split('\n')[0].slice(0, 120) + ')'); return false; } };
  await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  const choisi = await etape('choisir Neon Rose 40 cm', async () => {
    await page.click('.segment[data-f="court"]', { timeout: 8000 });
    await page.click('.rond[data-id="neon_rose"]', { timeout: 8000 });
    const mode = await page.getAttribute('#ajouter', 'data-mode');
    if (mode !== 'panier') throw new Error('le bouton n\'est pas « Ajouter au panier » (Neon Rose 40 cm n\'est plus en stock ?)');
  });
  if (choisi && await etape('ajouter au panier', async () => {
    await page.click('#ajouter', { timeout: 8000 });
    await page.waitForTimeout(1200);
    const panier = await page.evaluate(() => localStorage.getItem('knitly-cart'));
    if (!panier || panier === '[]' || panier === 'null') throw new Error('le panier est resté vide');
  })) ok('ajout au panier (Neon Rose 40 cm)');
  await etape('page panier', async () => {
    await page.goto(BASE + '/panier.html', { waitUntil: 'networkidle', timeout: 45000 });
    const texte = await page.evaluate(() => document.body.innerText);
    if (!/19,90/.test(texte)) throw new Error('le prix 19,90 € n\'apparaît pas dans le panier');
    await page.screenshot({ path: path.join(SORTIE, 'parcours-panier-iphone.jpg'), type: 'jpeg', quality: 75 }); r.captures.push('parcours-panier-iphone.jpg');
  }) && ok('panier : la pochette et 19,90 € s\'affichent');
  await etape('page commande (paiement Stripe affiché, sans payer)', async () => {
    await page.goto(BASE + '/commande.html', { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForSelector('iframe[src*="js.stripe.com"]', { timeout: 25000 });
    await page.screenshot({ path: path.join(SORTIE, 'parcours-commande-iphone.jpg'), type: 'jpeg', quality: 75 }); r.captures.push('parcours-commande-iphone.jpg');
  }) && ok('page de commande : le formulaire de paiement Stripe s\'affiche (aucun paiement tenté)');
  await page.evaluate(() => localStorage.clear()).catch(() => {});
  await etape('coloris en commande (Shadow 80 cm)', async () => {
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
    await page.click('.segment[data-f="long"]', { timeout: 8000 });
    await page.click('.rond[data-id="shadow"]', { timeout: 8000 });
    const mode = await page.getAttribute('#ajouter', 'data-mode');
    const texte = (await page.textContent('#ajouter')) || '';
    if (mode !== 'prevenir') throw new Error('le bouton n\'est pas l\'alerte « Être prévenu·e » (Shadow 80 cm est peut-être arrivé en stock)');
    ok('modèle en commande : le bouton « ' + texte.trim() + ' » s\'affiche (formulaire non envoyé)');
  });
  await ctx.close();
}

async function verifierLiens(req, liens) {
  const internes = [...liens].filter((l) => l.startsWith(BASE)).map((l) => l.split('#')[0]).filter((l, i, a) => l && a.indexOf(l) === i);
  let nb = 0;
  for (const l of internes) {
    if (/\/\.netlify\/functions\//.test(l)) continue;
    const s = await req.get(l, { maxRedirects: 5, timeout: 30000 }).then((x) => x.status()).catch(() => 0);
    if (s >= 400 || s === 0) probleme('lien', court(l) + ' → ' + (s || 'injoignable')); else nb++;
  }
  ok(nb + ' liens internes répondent');
  const externes = [...liens].filter((l) => !l.startsWith(BASE) && /^https?:/.test(l));
  r.liensExternes = [...new Set(externes)];
}

async function verifierFonctions(req) {
  for (const f of FONCTIONS_LECTURE) {
    const x = await req.get(BASE + '/.netlify/functions/' + f, { timeout: 30000 }).catch(() => null);
    const s = x ? x.status() : 0;
    const corps = x ? await x.text().catch(() => '') : '';
    if (s !== 200) { probleme('fonction ' + f, 'répond ' + (s || 'rien')); continue; }
    if (SECRETS.test(corps)) probleme('fonction ' + f, 'GRAVE : la réponse contient ce qui ressemble à une clé secrète');
    if (f === 'stock') { try { r.stock = JSON.parse(corps); } catch (_) { surveiller('fonction stock', 'réponse illisible'); } }
    ok('fonction ' + f + ' répond');
  }
  for (const f of FONCTIONS_FORMULAIRE) {
    const s = await req.get(BASE + '/.netlify/functions/' + f, { timeout: 30000 }).then((x) => x.status()).catch(() => 0);
    if (s === 404) probleme('fonction ' + f, 'introuvable (404) : elle n\'est plus déployée');
    else if (s >= 500 || s === 0) probleme('fonction ' + f, 'en erreur (' + (s || 'injoignable') + ')');
    else ok('fonction ' + f + ' en ligne (' + s + ', rien envoyé)');
  }
  let caches = true;
  for (const c of CACHES) {
    const s = await req.get(BASE + c, { maxRedirects: 0, timeout: 30000 }).then((x) => x.status()).catch(() => 0);
    if (s === 200) { caches = false; probleme(c, 'devrait être caché mais s\'affiche (200)'); }
    else if (s !== 404) { caches = false; surveiller(c, 'répond ' + (s || 'rien') + ' au lieu de 404'); }
  }
  if (caches) ok('fichiers internes cachés (404)');
  if (r.ogImage) {
    const s = await req.get(r.ogImage, { timeout: 30000 }).then((x) => x.status()).catch(() => 0);
    if (s !== 200) probleme('image de partage', court(r.ogImage) + ' → ' + (s || 'injoignable') + ' : l\'aperçu du lien sur WhatsApp sera vide');
    else ok('image de partage en ligne (' + court(r.ogImage) + ')');
  }
}

async function poidsAccueil(nav) {
  const ctx = await nav.newContext({ ...ECRANS.iphone });
  const page = await ctx.newPage();
  let octets = 0;
  page.on('response', async (s) => { try { const b = await s.body(); octets += b.length; } catch (_) {} });
  const t0 = Date.now();
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }).catch(() => {});
  const charge = Date.now() - t0;
  await page.waitForTimeout(3000);
  r.poids = { premierChargementMo: +(octets / 1048576).toFixed(1), chargementSecondes: +(charge / 1000).toFixed(1) };
  await ctx.close();
}

(async () => {
  const nav = await chromium.launch();
  const req = (await nav.newContext()).request;
  const premier = await req.get(BASE + '/', { timeout: 30000 }).then((x) => x.status()).catch((e) => 'injoignable : ' + String(e.message).split('\n')[0]);
  if (premier !== 200) {
    probleme('/', 'le site ne répond pas (' + premier + '). Si le message parle de proxy ou d\'hôte non autorisé, c\'est le réseau du contrôle, pas le site.');
  } else {
    const liens = new Set();
    for (const [ecran, reglage] of Object.entries(ECRANS)) {
      const ctx = await nav.newContext({ ...reglage });
      for (const p of PAGES) await controlerPage(ctx, p, ecran, liens);
      await ctx.close();
    }
    await verifierLiens(req, liens);
    await verifierFonctions(req);
    await parcoursAchat(nav);
    await poidsAccueil(nav);
  }
  await nav.close();
  fs.writeFileSync(path.join(SORTIE, 'rapport.json'), JSON.stringify(r, null, 1));
  const L = [];
  L.push('Contrôle de ' + BASE + ' — ' + r.date);
  L.push('\nPROBLÈMES (' + r.problemes.length + ')');
  for (const p of r.problemes) L.push('  ✗ ' + p.ou + ' : ' + p.quoi);
  L.push('\nÀ SURVEILLER (' + r.surveiller.length + ')');
  for (const p of r.surveiller) L.push('  ! ' + p.ou + ' : ' + p.quoi);
  L.push('\nOK (' + r.ok.length + ')');
  for (const p of r.ok) L.push('  ✓ ' + p);
  if (r.stock) L.push('\nStock en ligne : ' + JSON.stringify(r.stock).slice(0, 400));
  if (r.poids) L.push('Accueil sur iPhone : ' + r.poids.premierChargementMo + ' Mo, chargé en ' + r.poids.chargementSecondes + ' s (indicatif, réseau du contrôle)');
  L.push('\nCaptures : ' + SORTIE);
  const texte = L.join('\n');
  fs.writeFileSync(path.join(SORTIE, 'rapport.txt'), texte);
  console.log(texte);
})().catch((e) => { console.error('Le contrôle s\'est arrêté :', e); process.exit(2); });
