#!/usr/bin/env node
// ============================================================
//  Regard client : la visite d'une cliente, en captures d'écran
//  Usage : node .claude/skills/regard-client/parcours.cjs [URL] [dossier]
//  Lecture seule : aucun formulaire envoyé, aucun paiement, rien modifié.
//  Le panier de test n'existe que dans ce navigateur.
// ============================================================
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const BASE = (process.argv[2] || 'https://knitly.fr').replace(/\/+$/, '');
const OUT = path.resolve(process.argv[3] || 'regard-client');
fs.mkdirSync(OUT, { recursive: true });
const ARRIVEE = BASE + '/?utm_source=ig&utm_medium=social&utm_content=link_in_bio';
const notes = [];
const shot = async (page, nom) => { const f = path.join(OUT, nom + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 80 }); notes.push('capture ' + nom); };
const essai = async (nom, fn) => { try { await fn(); } catch (e) { notes.push('ÉTAPE IMPOSSIBLE — ' + nom + ' : ' + String(e.message).split('\n')[0].slice(0, 140)); } };

async function defilerEnCaptures(page, prefixe, max) {
  const h = await page.evaluate(() => innerHeight);
  const total = await page.evaluate(() => document.body.scrollHeight);
  let i = 1;
  for (let y = 0; y < total && i <= max; y += Math.round(h * 0.9), i++) {
    await page.evaluate((yy) => scrollTo(0, yy), y);
    await page.waitForTimeout(700);
    await shot(page, prefixe + '-' + String(i).padStart(2, '0'));
  }
  await page.evaluate(() => scrollTo(0, 0));
}

(async () => {
  const nav = await chromium.launch();
  // 1. iPhone, arrivée depuis le lien en bio Instagram
  const iphone = await nav.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const page = await iphone.newPage();
  const t0 = Date.now();
  await page.goto(ARRIVEE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);
  await shot(page, 'iphone-00-premier-ecran-1s5');
  await page.waitForLoadState('networkidle', { timeout: 45000 }).catch(() => {});
  const mesures = await page.evaluate(() => {
    const fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime;
    return { premierAffichageMs: fcp ? Math.round(fcp) : null };
  });
  notes.push('premier affichage : ' + (mesures.premierAffichageMs ?? '?') + ' ms ; page complète : ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s (réseau du contrôle, indicatif)');
  await page.waitForSelector('.vue3d.prete', { timeout: 15000 }).then(() => notes.push('3D prête')).catch(() => notes.push('3D pas prête en 15 s (peut venir du navigateur de contrôle sans carte graphique)'));
  await defilerEnCaptures(page, 'iphone-accueil', 40);

  // 2. choisir et ajouter au panier
  await essai('choisir Neon Rose 40 cm', async () => {
    await page.click('.segment[data-f="court"]', { timeout: 8000 });
    await page.click('.rond[data-id="neon_rose"]', { timeout: 8000 });
    await page.locator('#ajouter').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await shot(page, 'iphone-choix-neon-rose-40');
  });
  await essai('ajouter au panier', async () => {
    await page.click('#ajouter', { timeout: 8000 });
    await page.waitForTimeout(1500);
    await shot(page, 'iphone-apres-ajout');
  });
  await essai('panier', async () => {
    await page.goto(BASE + '/panier.html', { waitUntil: 'networkidle', timeout: 45000 });
    await defilerEnCaptures(page, 'iphone-panier', 6);
  });
  await essai('commande (sans payer)', async () => {
    await page.goto(BASE + '/commande.html', { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForSelector('iframe[src*="js.stripe.com"]', { timeout: 20000 }).catch(() => notes.push('formulaire Stripe non affiché en 20 s'));
    await page.waitForTimeout(1500);
    await defilerEnCaptures(page, 'iphone-commande', 8);
  });
  await page.evaluate(() => localStorage.clear()).catch(() => {});

  // 3. un modèle en commande (rien n'est envoyé)
  await essai('modèle en commande', async () => {
    await page.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 45000 });
    await page.click('.segment[data-f="long"]', { timeout: 8000 });
    await page.click('.rond[data-id="shadow"]', { timeout: 8000 });
    await page.locator('#ajouter').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    await shot(page, 'iphone-modele-en-commande');
  });
  for (const p of ['livraison-retours']) await essai(p, async () => {
    await page.goto(BASE + '/' + p + '.html', { waitUntil: 'networkidle', timeout: 45000 });
    await defilerEnCaptures(page, 'iphone-' + p, 6);
  });
  await iphone.close();

  // 4. ordinateur : les premiers écrans
  const pc = await nav.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p2 = await pc.newPage();
  await p2.goto(BASE + '/', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await defilerEnCaptures(p2, 'ordinateur-accueil', 12);
  await pc.close();
  await nav.close();
  fs.writeFileSync(path.join(OUT, 'notes.txt'), notes.join('\n'));
  console.log(notes.join('\n') + '\n\nCaptures dans : ' + OUT);
})().catch((e) => { console.error('Visite interrompue :', e); process.exit(2); });
