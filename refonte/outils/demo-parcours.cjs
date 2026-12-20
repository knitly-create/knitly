// ============================================================
//  KNITLY — Démonstration du parcours d'achat sur le banc d'essai local
// ------------------------------------------------------------
//  Ce qui est RÉEL : les pages du nouveau site, js/paiement.js (copie de
//  checkout-pay.js), et les fonctions Netlify du site en ligne, non modifiées
//  (create-payment-intent, subscribe, public-config, stripe-webhook), exécutées
//  par serveur-local.cjs avec le même format d'événement que Netlify.
//  Ce qui est IMITÉ (ce poste ne peut pas joindre Stripe ni Brevo) :
//   - l'API Stripe et l'API Brevo, côté serveur : réponses en mémoire ;
//   - Stripe.js, côté navigateur : doublure-stripe-navigateur.js, affichée en
//     jaune « Doublure de test » sur les captures.
//  Aucun paiement, aucun e-mail réel. Clés factices de test uniquement.
//  Usage : NODE_PATH=$(npm root -g) node refonte/outils/demo-parcours.cjs <dossier-captures>
// ============================================================
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// KNITLY_SITE=publication pour vérifier la version publiable (sans bandeau ni notes)
const SITE = path.join(__dirname, '..', process.env.KNITLY_SITE || 'site');
const PORT = 8811, BASE = 'http://localhost:' + PORT;
const SORTIE = path.resolve(process.argv[2] || path.join(__dirname, 'demo'));
// les captures et l'e-mail de test ne doivent jamais atterrir dans un dossier publiable
for (const d of ['site', 'publication', 'apercu']) {
  const interdit = path.resolve(__dirname, '..', d);
  if (SORTIE === interdit || SORTIE.startsWith(interdit + path.sep)) {
    console.error(`Dossier de résultats refusé : ${SORTIE} (dossier publiable « ${d} »). Le site testé se choisit avec KNITLY_SITE.`);
    process.exit(2);
  }
}
fs.mkdirSync(SORTIE, { recursive: true });

// ---------- configuration de test (valeurs factices, aucune vraie clé) ----------
Object.assign(process.env, {
  STRIPE_SECRET_KEY: 'sk_test_doublure_banc_local',
  STRIPE_PUBLISHABLE_KEY: 'pk_test_DoublureBancLocal000',   // format réel exigé par public-config
  STRIPE_WEBHOOK_SECRET: 'whsec_doublure_banc_local',
  PROMO_SECRET: 'secret-de-test-uniquement-0123456789',
  BREVO_API_KEY: 'xkeysib-doublure-banc-local',
  BREVO_SENDER: 'boutique@example.com', BREVO_SENDER_NAME: 'Knitly',
  ORDER_INBOX: 'proprietaire@example.com', CONTACT_INBOX: 'contact@example.com', REPLY_TO: 'contact@example.com',
  URL: BASE,
});

// ---------- API Stripe et Brevo imitées en mémoire ----------
const PI = new Map(), MAILS = [], JOURNAL = [];
const PANNE = { stripe: false };
const rep = (status, data) => ({ ok: status < 400, status, json: async () => data, text: async () => JSON.stringify(data) });
const alea = (n) => crypto.randomBytes(n).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, n);
function formulaire(corps) {
  const o = {};
  for (const [k, v] of new URLSearchParams(corps || '')) {
    const m = k.match(/^metadata\[(.+)\]$/);
    if (m) (o.metadata = o.metadata || {})[m[1]] = v;
    else if (/^payment_method_types\[\d+\]$/.test(k)) (o.payment_method_types = o.payment_method_types || []).push(v);
    else o[k] = v;
  }
  if (o.amount) o.amount = +o.amount;
  return o;
}
global.fetch = async (url, opts = {}) => {
  const u = new URL(String(url)), m = opts.method || 'GET';
  JOURNAL.push(m + ' ' + u.host + u.pathname);
  if (u.host === 'api.stripe.com') {
    if (PANNE.stripe) return rep(500, { error: { message: 'Stripe indisponible (panne imitée)' } });
    const p = u.pathname.replace('/v1/', '');
    // recherche Stripe : mêmes clauses que celles envoyées par les fonctions (metadata, status, created)
    const avecCharge = (x) => (u.searchParams.getAll('expand[]').includes('data.latest_charge') ? { ...x, latest_charge: { amount: x.amount, amount_refunded: x.amount_refunded || 0 } } : x);
    if (p === 'payment_intents/search') {
      const q = u.searchParams.get('query') || '';
      const ok = (x) => q.split(' AND ').every((c) => {
        let k = c.match(/^metadata\['([a-z_]+)'\]:'([^']*)'$/); if (k) return (x.metadata[k[1]] || '') === k[2];
        k = c.match(/^status:'([a-z_]+)'$/); if (k) return x.status === k[1];
        k = c.match(/^created([<>])(\d+)$/); if (k) return k[1] === '>' ? x.created > +k[2] : x.created < +k[2];
        return false;
      });
      return rep(200, { data: [...PI.values()].filter(ok).map(avecCharge), has_more: false, next_page: null });
    }
    if (p === 'payment_intents' && m === 'GET') {
      const gte = +(u.searchParams.get('created[gte]') || 0);
      return rep(200, { data: [...PI.values()].filter((x) => x.created >= gte).map(avecCharge), has_more: false });
    }
    if (p === 'payment_intents' && m === 'POST') {
      const f = formulaire(opts.body), id = 'pi_3Test' + alea(18);
      const pi = { id, object: 'payment_intent', client_secret: id + '_secret_' + alea(20), currency: 'eur', status: 'requires_payment_method', livemode: false, created: Math.floor(Date.now() / 1000), metadata: {}, ...f };
      PI.set(id, pi); return rep(200, pi);
    }
    const mm = p.match(/^payment_intents\/(pi_[A-Za-z0-9]+)$/);
    if (mm && PI.has(mm[1])) {
      const pi = PI.get(mm[1]);
      if (m === 'POST') { const f = formulaire(opts.body); Object.assign(pi.metadata, f.metadata || {}); delete f.metadata; Object.assign(pi, f); }
      const copie = JSON.parse(JSON.stringify(pi));
      if (u.searchParams.get('expand[]') === 'latest_charge' && pi.status === 'succeeded') copie.latest_charge = { billing_details: { email: pi.receipt_email } };
      return rep(200, copie);
    }
    return rep(404, { error: { message: 'Inconnu : ' + p } });
  }
  if (u.host === 'api.brevo.com') {
    if (u.pathname.startsWith('/v3/contacts/') && m === 'GET') return rep(404, { code: 'document_not_found' });
    if (u.pathname === '/v3/contacts' && m === 'POST') return rep(201, { id: 1 });
    if (u.pathname === '/v3/smtp/email') { const b = JSON.parse(opts.body); MAILS.push({ a: b.to[0].email, objet: b.subject, html: b.htmlContent }); return rep(201, { messageId: 'doublure' }); }
    return rep(204, {});
  }
  return rep(404, {});
};

// ---------- serveur local (vraies fonctions) ----------
process.argv = [process.argv[0], 'serveur-local.cjs', SITE, String(PORT)];
require('./serveur-local.cjs');

// ---------- navigateur ----------
const { chromium } = require('playwright');
const DOUBLURE = fs.readFileSync(path.join(__dirname, 'doublure-stripe-navigateur.js'), 'utf8');
const resultats = [];
const verifier = (nom, cond, detail) => { resultats.push({ nom, ok: !!cond, detail: detail || '' }); console.log((cond ? '  ok    ' : '  ÉCHEC ') + nom + (detail ? ' — ' + detail : '')); };

// Le stock est maintenant calculé à partir des paiements : chaque scénario repart d'un stock plein
// (les ventes des scénarios précédents sont marquées « remises en stock »), sauf demande contraire.
function remettreEnStock() { for (const x of PI.values()) if (!x.metadata.stock_retour) x.metadata.stock_retour = 'oui'; }
async function contexte(nav, vue, reglage, options = {}) {
  if (!options.garderStock) remettreEnStock();
  const ctx = await nav.newContext({ viewport: vue, deviceScaleFactor: 2, isMobile: vue.width < 600, hasTouch: vue.width < 600, locale: 'fr-FR' });
  await ctx.addInitScript((r) => { window.__DOUBLURE = r; try { localStorage.setItem('knitly-notes', '0'); } catch (e) {} }, reglage || {});
  await ctx.route('https://js.stripe.com/v3/', (r) => (options.stripeBloque ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: DOUBLURE })));
  await ctx.route(BASE + '/__doublure/**', async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/__doublure/confirmer') {
      const d = JSON.parse(r.request().postData()), id = d.clientSecret.split('_secret_')[0], pi = PI.get(id);
      if (!pi || pi.client_secret !== d.clientSecret) return r.fulfill({ status: 404, json: { error: 'inconnu' } });
      pi.status = options.statutFinal || 'succeeded'; pi.receipt_email = d.receipt_email; pi.shipping = d.shipping;
      return r.fulfill({ json: { id: pi.id, status: pi.status } });
    }
    if (u.pathname === '/__doublure/paiement') {
      const cs = u.searchParams.get('cs'), pi = [...PI.values()].find((x) => x.client_secret === cs);
      return r.fulfill({ json: pi ? { id: pi.id, status: pi.status, amount: pi.amount } : { error: 'inconnu' } });
    }
    return r.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/3d\/|WebGL|GPU/i.test(m.text())) page.erreurs.push(m.text()); });
  return { ctx, page };
}
const debordement = (page) => page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
const capture = async (page, nom, plein = true) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(SORTIE, nom + '.png'), fullPage: plein }); };
const texte = (page, s) => page.locator(s).first().innerText().catch(() => '');

async function remplir(page, pays) {
  await page.fill('#f-email', 'client.test@example.com');
  await page.fill('#f-phone', '06 00 00 00 00');
  await page.fill('#f-firstname', 'Camille');
  await page.fill('#f-lastname', 'Essai');
  await page.fill('#f-addr', '12 rue de l\'Exemple');
  if (pays) await page.selectOption('#f-country', pays);
  await page.fill('#f-zip', pays === 'Suisse' ? '1201' : '75011');
  await page.fill('#f-city', pays === 'Suisse' ? 'Genève' : 'Paris');
}
async function attendrePaiementPret(page) {
  await page.waitForSelector('#payment-element [data-doublure], #payment-element .pe-unavail', { timeout: 15000 });
}

(async () => {
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const MOBILE = { width: 390, height: 844 }, BUREAU = { width: 1440, height: 900 };

  // ===== 1. Parcours complet sur téléphone : produit → panier → code de bienvenue → commande → confirmation → webhook
  console.log('\n1. Parcours complet, téléphone 390 px');
  {
    const { ctx, page } = await contexte(nav, MOBILE);
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#acheter').scrollIntoViewIfNeeded();
    await page.click('#ronds .rond[data-id="volt"]');
    await page.click('#ajouter');
    await page.waitForSelector('#moment:not([hidden])');
    verifier('Produit : Volt 40 cm ajouté au panier', (await page.evaluate(() => localStorage.getItem('knitly-cart'))) === '[{"id":"volt_court","qty":1}]');
    verifier('Produit : compteur « Panier 1 » dans la barre', (await texte(page, '.barre .lien-panier')).includes('1'));
    verifier('Produit : offre −5 € proposée au moment d\'acheter (pas de fenêtre à l\'arrivée)', await page.isVisible('#form-offre'));
    await page.locator('#moment').scrollIntoViewIfNeeded();
    await capture(page, '01-produit-ajoute-390', false);
    await page.fill('#email-offre', 'client.test@example.com');
    await page.click('#form-offre [type=submit]');
    await page.waitForFunction(() => document.querySelector('#offre-msg').textContent.length > 0);
    const mailBienvenue = MAILS.find((x) => /KNITLY5-/.test(x.html));
    const code = mailBienvenue && mailBienvenue.html.match(/KNITLY5-[2-9A-HJKMNP-Z]{12}/)[0];
    verifier('Inscription : fonction subscribe → e-mail de bienvenue avec un code personnel', !!code, code || 'aucun e-mail');
    verifier('Inscription : message honnête affiché', (await texte(page, '#offre-msg')).includes('arrive par e-mail'));
    verifier('Inscription : formulaire refermé, liens « Voir le panier » proposés', !(await page.isVisible('#form-offre')) && await page.isVisible('#suite-panier'));
    await capture(page, '02-produit-inscription-390', false);
    await page.click('#suite-panier .bouton');
    await page.waitForURL('**/panier.html');
    await page.waitForSelector('.article');
    await capture(page, '03-panier-390');
    verifier('Panier : champ « Code promo » visible sans rien ouvrir', await page.isVisible('#champ-code'));
    await page.fill('#form-code input:not(.piege)', code);
    await page.click('#form-code [type=submit]');
    await page.waitForTimeout(300);
    const totalPanier = await texte(page, '#total');
    verifier('Panier : code de bienvenue appliqué, total 19,89 € (19,90 − 5 + 4,99)', totalPanier.includes('19,89'), totalPanier);
    await capture(page, '04-panier-code-390');
    await page.click('#commander');
    await page.waitForURL('**/commande.html');
    await attendrePaiementPret(page);
    verifier('Commande : code du panier repris, affiché sous « Code promo »', (await texte(page, '#bloc-code .applique')).includes(code));
    verifier('Commande : clé publique lue par public-config (variable Netlify)', (await page.evaluate(() => window.__doublure && window.__doublure.pk)) === 'pk_test_DoublureBancLocal000');
    verifier('Commande : bandeau « Mode test Stripe » affiché avec une clé pk_test', await page.isVisible('#co-testmode'));
    verifier('Commande : montant transmis à Stripe Elements = 1989', (await page.evaluate(() => window.__doublure.elements.amount)) === 1989);
    verifier('Commande : moyen demandé = carte seule (Apple/Google Pay passent par la carte, Revolut Pay retiré)', JSON.stringify(await page.evaluate(() => window.__doublure.elements.paymentMethodTypes)) === '["card"]');
    verifier('Commande : bouton « Payer 19,89 € »', (await texte(page, '#co-pay-btn')).includes('19,89'));
    await capture(page, '05-commande-390');
    await page.click('#co-pay-btn');
    await page.waitForTimeout(500);
    const nbErr = await page.locator('.champ .erreur:not(:empty)').count();
    verifier('Commande : formulaire vide refusé, erreurs sous les champs', nbErr >= 6, nbErr + ' messages');
    verifier('Commande : aucun appel au serveur de paiement tant que le formulaire est faux', !JOURNAL.some((x) => x.startsWith('POST api.stripe.com/v1/payment_intents')));
    await capture(page, '06-commande-erreurs-390', false);
    await remplir(page);
    await page.click('#co-pay-btn');
    await page.waitForURL('**/confirmation.html**', { timeout: 15000 });
    await page.waitForSelector('.statut');
    const pi = [...PI.values()].pop();
    const numero = 'KN-' + pi.id.slice(-8).toUpperCase();
    verifier('Serveur : PaymentIntent créé par create-payment-intent, montant 1989', pi.amount === 1989, pi.id);
    verifier('Serveur : code inscrit dans les métadonnées (usage unique vérifiable)', pi.metadata.promo === code);
    verifier('Stripe : adresse de livraison et e-mail transmis à confirmPayment', pi.shipping && pi.shipping.address.postal_code === '75011' && pi.receipt_email === 'client.test@example.com');
    verifier('Confirmation : « Merci, c\'est commandé. » et numéro ' + numero, (await texte(page, '.statut')).includes(numero));
    verifier('Confirmation : panier vidé après paiement réussi', (await page.evaluate(() => localStorage.getItem('knitly-cart'))) === null);
    await capture(page, '07-confirmation-390');
    // webhook Stripe signé, comme Stripe l'enverrait
    const evt = JSON.stringify({ id: 'evt_test', type: 'payment_intent.succeeded', livemode: false, data: { object: { id: pi.id } } });
    const t = Math.floor(Date.now() / 1000), sig = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET).update(t + '.' + evt).digest('hex');
    const avant = MAILS.length;
    const http = require('http');
    const appelWebhook = (corps, signature) => new Promise((ok) => {
      const req = http.request(BASE + '/.netlify/functions/stripe-webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': signature } }, (r) => { let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => ok({ code: r.statusCode, corps: b })); });
      req.end(corps);
    });
    const w = await appelWebhook(evt, 't=' + t + ',v1=' + sig);
    verifier('Webhook : signature acceptée, commande traitée', w.code === 200 && w.corps === 'ok', w.code + ' ' + w.corps);
    const nouveaux = MAILS.slice(avant);
    verifier('Webhook : e-mail « Nouvelle commande » envoyé à la boutique', nouveaux.some((x) => x.a === 'proprietaire@example.com' && x.objet.includes(numero)));
    verifier('Webhook : e-mail de confirmation envoyé au client avec le même numéro', nouveaux.some((x) => x.a === 'client.test@example.com' && x.objet.includes(numero)));
    verifier('Webhook : numéro de commande enregistré dans Stripe (métadonnées)', PI.get(pi.id).metadata.order_number === numero);
    const w2 = await appelWebhook(evt, 't=' + t + ',v1=' + sig);
    verifier('Webhook : renvoi du même événement sans double e-mail', w2.code === 200 && MAILS.length === avant + 2);
    const w3 = await appelWebhook(evt, 't=' + t + ',v1=' + '0'.repeat(64));
    verifier('Webhook : fausse signature refusée', w3.code === 400);
    const client = nouveaux.find((x) => x.a === 'client.test@example.com');
    if (client) { fs.writeFileSync(path.join(SORTIE, 'email-client.html'), client.html); const pm = await ctx.newPage(); await pm.setViewportSize({ width: 600, height: 800 }); await pm.setContent(client.html); await pm.screenshot({ path: path.join(SORTIE, '08-email-client.png'), fullPage: true }); await pm.close(); }
    verifier('Aucune erreur JavaScript (téléphone)', page.erreurs.length === 0, page.erreurs.join(' | '));

    // même code une deuxième fois : refusé par le serveur, retiré, nouveau total
    await page.goto(BASE + '/panier.html');
    await page.evaluate((c) => { localStorage.setItem('knitly-cart', '[{"id":"volt_court","qty":1}]'); localStorage.setItem('knitly-promo', c); }, code);
    await page.goto(BASE + '/commande.html');
    await attendrePaiementPret(page);
    await page.click('#co-pay-btn');
    await page.waitForFunction(() => document.querySelector('#pay-msg').classList.contains('show'), null, { timeout: 10000 });
    const msg = await texte(page, '#pay-msg');
    verifier('Code déjà utilisé : refusé par le serveur, aucun débit', /déjà été utilisé|pas valable/.test(msg), msg);
    verifier('Code déjà utilisé : code retiré, total revenu à 24,89 €', (await texte(page, '#co-pay-btn')).includes('24,89') && !(await page.evaluate(() => localStorage.getItem('knitly-promo'))));
    await capture(page, '09-commande-code-deja-utilise-390', false);
    await ctx.close();
  }

  // ===== 2. Offre duo sur ordinateur, avec Apple Pay / Google Pay disponibles
  console.log('\n2. Offre duo, ordinateur 1440 px');
  {
    const { ctx, page } = await contexte(nav, BUREAU, { portefeuilles: true });
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#acheter').scrollIntoViewIfNeeded();
    await page.click('#ronds .rond[data-id="neon_rose"]'); await page.click('#ajouter');
    await page.click('#ronds .rond[data-id="volt"]'); await page.click('#ajouter');
    await page.goto(BASE + '/panier.html'); await page.waitForSelector('.article');
    verifier('Panier : offre duo appliquée, total 35,82 €', (await texte(page, '#total')).includes('35,82'));
    await capture(page, '10-panier-duo-1440');
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page);
    await page.waitForSelector('#pe-or.show');
    verifier('Commande : boutons Apple Pay / Google Pay affichés quand l\'appareil les propose', await page.isVisible('#express-checkout-element [data-doublure]'));
    verifier('Commande : livraison « Offerte » avec le duo', (await texte(page, '#prix-envoi')) === 'Offerte');
    await remplir(page);
    await capture(page, '11-commande-duo-1440');
    await page.click('#co-pay-btn');
    await page.waitForURL('**/confirmation.html**'); await page.waitForSelector('.statut');
    const pi = [...PI.values()].pop();
    verifier('Serveur : duo recalculé côté serveur, 3582, livraison 0', pi.amount === 3582 && pi.metadata.promo === 'DUO' && pi.metadata.shipping === '0');
    await capture(page, '12-confirmation-1440');
    verifier('Aucune erreur JavaScript (ordinateur)', page.erreurs.length === 0, page.erreurs.join(' | '));
    await ctx.close();
  }

  // ===== 3. États d'erreur et cas limites, téléphone
  console.log('\n3. Erreurs et cas limites, téléphone 390 px');
  const panierVolt = (page) => page.evaluate(() => localStorage.setItem('knitly-cart', '[{"id":"volt_court","qty":1}]'));
  {
    const { ctx, page } = await contexte(nav, MOBILE, { refus: true });
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page); await remplir(page);
    await page.click('#co-pay-btn');
    await page.waitForFunction(() => document.querySelector('#pay-msg').classList.contains('show'));
    verifier('Carte refusée : message clair, bouton de nouveau actif', (await texte(page, '#pay-msg')).includes('refusée') && await page.isEnabled('#co-pay-btn'));
    await page.locator('#pay-msg').scrollIntoViewIfNeeded();
    await capture(page, '13-carte-refusee-390', false);
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(nav, MOBILE, {}, { stripeBloque: true });
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page);
    verifier('Stripe bloqué (bloqueur de pub, réseau) : message, bouton « Paiement indisponible », rien de simulé', (await texte(page, '#payment-element')).includes('n’a pas pu se charger') && (await texte(page, '#co-pay-btn')) === 'Paiement indisponible' && !(await page.isEnabled('#co-pay-btn')));
    await page.locator('#t-paiement').scrollIntoViewIfNeeded();
    await capture(page, '14-stripe-bloque-390', false);
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(nav, MOBILE);
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page); await remplir(page);
    PANNE.stripe = true;
    await page.click('#co-pay-btn');
    await page.waitForFunction(() => document.querySelector('#pay-msg').classList.contains('show'));
    PANNE.stripe = false;
    verifier('Serveur Stripe en panne : « momentanément indisponible », aucun débit, bouton actif', (await texte(page, '#pay-msg')).includes('indisponible') && await page.isEnabled('#co-pay-btn'));
    await ctx.close();
  }
  {
    // variable Netlify STRIPE_PUBLISHABLE_KEY absente : la page prend la clé live de payment-config.js,
    // le serveur (clé secrète de test) refuse : protection d'origine du site en ligne
    const sauve = process.env.STRIPE_PUBLISHABLE_KEY; process.env.STRIPE_PUBLISHABLE_KEY = '';
    const { ctx, page } = await contexte(nav, MOBILE);
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page); await remplir(page);
    const n = PI.size;
    await page.click('#co-pay-btn');
    await page.waitForFunction(() => document.querySelector('#pay-msg').classList.contains('show'));
    process.env.STRIPE_PUBLISHABLE_KEY = sauve;
    verifier('Clés live/test mélangées : paiement bloqué par le serveur, aucun PaymentIntent créé', (await texte(page, '#pay-msg')).includes('incohérente') && PI.size === n);
    await page.locator('#pay-msg').scrollIntoViewIfNeeded();
    await capture(page, '14b-cles-incoherentes-390', false);
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(nav, MOBILE);
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page); await remplir(page, 'Suisse');
    verifier('Suisse : mention des droits d\'importation (texte des CGV)', await page.isVisible('#douane'));
    await page.fill('#f-zip', '75011');
    verifier('Suisse : le champ code postal se limite à 4 chiffres', (await page.inputValue('#f-zip')).length === 4);
    await page.fill('#f-zip', '120'); await page.click('#co-pay-btn');
    verifier('Suisse : code postal à 4 chiffres exigé', (await texte(page, '#f-zip-err')).includes('4 chiffres'));
    await page.locator('#douane').scrollIntoViewIfNeeded();
    await capture(page, '15-suisse-390', false);
    await ctx.close();
  }
  for (const statut of ['processing', 'requires_payment_method']) {
    const { ctx, page } = await contexte(nav, MOBILE, {}, { statutFinal: statut });
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    await page.goto(BASE + '/commande.html'); await attendrePaiementPret(page); await remplir(page);
    await page.click('#co-pay-btn');
    await page.waitForURL('**/confirmation.html**'); await page.waitForSelector('.statut');
    const t = await texte(page, '.statut h1');
    if (statut === 'processing') verifier('Confirmation « paiement en cours » : panier conservé', t.includes('en cours') && !!(await page.evaluate(() => localStorage.getItem('knitly-cart'))));
    else verifier('Confirmation « non finalisé » : pas de numéro, panier conservé, bouton Réessayer', t.includes('non finalisé') && !!(await page.evaluate(() => localStorage.getItem('knitly-cart'))) && await page.isVisible('text=Réessayer le paiement'));
    await capture(page, statut === 'processing' ? '16-confirmation-en-cours-390' : '17-confirmation-echec-390', false);
    await ctx.close();
  }
  {
    // paiement commencé sur l'ancien site : Stripe revient sur account.html, renvoyé vers confirmation.html
    const { ctx, page } = await contexte(nav, MOBILE);
    const ancien = [...PI.values()].find((x) => x.status === 'succeeded');
    await page.goto(BASE + '/account.html?paid=1&payment_intent=' + ancien.id + '&payment_intent_client_secret=' + ancien.client_secret + '&redirect_status=succeeded');
    await page.waitForSelector('.statut');
    verifier('Ancienne adresse account.html : renvoi vers la confirmation, même numéro', page.url().includes('/confirmation.html?') && (await texte(page, '.statut')).includes('KN-' + ancien.id.slice(-8).toUpperCase()));
    await page.goto(BASE + '/checkout.html');
    verifier('Ancienne adresse checkout.html : renvoi vers commande.html', page.url().endsWith('/commande.html'));
    await ctx.close();
  }
  {
    const { ctx, page } = await contexte(nav, MOBILE);
    await page.goto(BASE + '/panier.html');
    await page.evaluate(() => localStorage.setItem('knitly-cart', '[{"id":"ember_grand","qty":1}]'));
    await page.goto(BASE + '/commande.html');
    verifier('Commande avec un article plus en vente : retiré, page « panier vide », aucun paiement possible', (await texte(page, '#contenu')).includes('plus disponible') && !(await page.$('#co-pay-btn')));
    await capture(page, '18-commande-vide-390', false);
    await ctx.close();
  }

  // ===== 4. Tailles d'écran : aucun débordement, aucune erreur
  console.log('\n4. Tailles d\'écran');
  for (const vue of [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }]) {
    const { ctx, page } = await contexte(nav, vue);
    await page.goto(BASE + '/panier.html');
    await page.evaluate(() => localStorage.setItem('knitly-cart', '[{"id":"neon_rose_court","qty":2},{"id":"volt_court","qty":1}]'));
    const mesures = [];
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    const largeur = await page.evaluate(() => document.documentElement.clientWidth);
    verifier(vue.width + ' px : page produit mise en page à la largeur de l\'écran', largeur === vue.width, largeur + ' px');
    mesures.push('index.html ' + (await debordement(page)) + ' px');
    if (vue.width === 390) { await page.locator('#acheter').scrollIntoViewIfNeeded(); await capture(page, 'taille-390-produit-achat', false); }
    for (const p of ['panier.html', 'commande.html', 'confirmation.html']) {
      await page.goto(BASE + '/' + p); if (p === 'commande.html') await attendrePaiementPret(page);
      mesures.push(p + ' ' + (await debordement(page)) + ' px');
      if (vue.width === 360 || vue.width === 768) await capture(page, 'taille-' + vue.width + '-' + p.replace('.html', ''));
    }
    verifier(vue.width + ' px : aucun débordement horizontal (produit, panier, commande, confirmation)', mesures.every((x) => x.endsWith(' 0 px')), mesures.join(', '));
    verifier(vue.width + ' px : aucune erreur JavaScript', page.erreurs.length === 0, page.erreurs.join(' | '));
    await ctx.close();
  }

  // ===== 5. Alertes « me prévenir » : vraie demande envoyée au studio
  console.log('\n5. Alertes de retour en stock');
  {
    const { ctx, page } = await contexte(nav, { width: 390, height: 844 });
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    const inscriptionsAvant = JOURNAL.filter((x) => x === 'POST api.brevo.com/v3/contacts').length;
    verifier('Nuancier : aucune alerte affichée quand le coloris choisi est disponible', !(await page.isVisible('#prevenir')));
    await page.locator('#acheter').scrollIntoViewIfNeeded();
    await page.click('#ronds .rond[data-id="klein"]');
    verifier('Coloris en commande : bouton « Être prévenu·e », pas d\'ajout au panier possible', (await texte(page, '#ajouter')).includes('prévenu'));
    await page.click('#ajouter');
    verifier('Alerte : promesse honnête (un seul e-mail, aucune réduction promise)', (await texte(page, '#moment')).includes('une seule fois') && !(await texte(page, '#moment')).includes('5 €'));
    let n = MAILS.length;
    await page.fill('#email-offre', 'alerte.test@example.com');
    await page.click('#form-offre [type=submit]');
    await page.waitForFunction(() => document.querySelector('#offre-msg').textContent.length > 0, null, { timeout: 8000 });
    const m1 = MAILS.slice(n).find((x) => x.a === 'contact@example.com');
    verifier('Alerte (module d\'achat) : demande reçue par le studio, article et adresse indiqués', !!m1 && m1.objet.includes('Alerte retour en stock : Klein, 40 cm') && m1.html.includes('alerte.test@example.com'), m1 ? m1.objet : 'aucun e-mail');
    verifier('Alerte (module d\'achat) : confirmation affichée', (await texte(page, '#offre-msg')).includes('C\'est noté'), await texte(page, '#offre-msg'));
    verifier('Alerte (module d\'achat) : formulaire refermé après l\'envoi', !(await page.isVisible('#form-offre')));
    await capture(page, '19-alerte-achat-390', false);
    await page.locator('#coloris').scrollIntoViewIfNeeded();
    await page.click('#nuancier .nuance[data-id="ember"]');
    verifier('Nuancier : alerte ouverte sous un coloris en commande', await page.isVisible('#prevenir'));
    n = MAILS.length;
    await page.fill('#email-prevenir', 'nuancier.test@example.com');
    await page.click('#prevenir [type=submit]');
    await page.waitForFunction(() => document.querySelector('#prevenir-msg').textContent.length > 0, null, { timeout: 8000 });
    const m2 = MAILS.slice(n).find((x) => x.a === 'contact@example.com');
    verifier('Alerte (nuancier) : demande reçue par le studio pour Ember, toutes longueurs', !!m2 && /Alerte retour en stock : Ember$/.test(m2.objet) && m2.html.includes('40 ou 80 cm'), m2 ? m2.objet : 'aucun e-mail');
    await capture(page, '20-alerte-nuancier-390', false);
    verifier('Alertes : personne n\'est inscrit à la newsletter sans l\'avoir demandé', JOURNAL.filter((x) => x === 'POST api.brevo.com/v3/contacts').length === inscriptionsAvant);
    // envoi impossible (Brevo non configuré) : message de secours, rien n'est perdu en silence
    const cle = process.env.BREVO_API_KEY; process.env.BREVO_API_KEY = '';
    await page.click('#nuancier .nuance[data-id="aura"]');
    await page.fill('#email-prevenir', 'secours.test@example.com');
    await page.click('#prevenir [type=submit]');
    await page.waitForFunction(() => /contact@knitly/.test(document.querySelector('#prevenir-msg').textContent), null, { timeout: 8000 }).catch(() => {});
    process.env.BREVO_API_KEY = cle;
    verifier('Alerte impossible à envoyer : la personne est invitée à écrire à contact@knitly.fr', (await texte(page, '#prevenir-msg')).includes('contact@knitly.fr'), await texte(page, '#prevenir-msg'));
    verifier('Aucune erreur JavaScript (alertes)', page.erreurs.length === 0, page.erreurs.join(' | '));
    await ctx.close();
  }

  // ===== 5 bis. Code promo saisi directement sur la page Commande
  console.log('\n5 bis. Code promo sur la page Commande');
  {
    const { ctx, page } = await contexte(nav, { width: 390, height: 844 });
    await page.goto(BASE + '/panier.html');
    await page.evaluate(() => { localStorage.setItem('knitly-cart', '[{"id":"volt_court","qty":1}]'); localStorage.removeItem('knitly-promo'); });
    await page.goto(BASE + '/commande.html');
    await attendrePaiementPret(page);
    verifier('Commande : champ « Code promo » visible en haut du formulaire', await page.isVisible('#champ-code'));
    await page.fill('#champ-code', 'knitly5');
    await page.click('#appliquer-code');
    verifier('Commande : code générique refusé avec une explication', (await texte(page, '#msg-code')).includes('code personnel'));
    await page.fill('#champ-code', 'knitly5-abcdefghjkmn');
    await page.press('#champ-code', 'Enter');
    await page.waitForTimeout(300);
    verifier('Commande : la touche Entrée applique le code sans lancer le paiement', !(await page.isVisible('#champ-code')) && !(await texte(page, '#f-email-err')));
    verifier('Commande : code appliqué, bouton « Payer 19,89 € » et montant Stripe 1989', (await texte(page, '#co-pay-btn')).includes('19,89') && (await page.evaluate(() => window.__doublure.elements.amount)) === 1989);
    await capture(page, '21-commande-code-390', false);
    await page.click('#retirer-code');
    await page.waitForTimeout(300);
    verifier('Commande : code retiré, retour à 24,89 €', (await texte(page, '#co-pay-btn')).includes('24,89') && (await page.evaluate(() => window.__doublure.elements.amount)) === 2489 && await page.isVisible('#champ-code'));
    verifier('Aucune erreur JavaScript (code promo)', page.erreurs.length === 0, page.erreurs.join(' | '));
    await ctx.close();
  }

  // ===== 5 ter. Finalisation : panier vide, pages d'information, ancien paiement
  console.log('\n5 ter. Panier vide, pages d\'information, ancien paiement');
  {
    const { ctx, page } = await contexte(nav, { width: 390, height: 844 });
    await page.goto(BASE + '/panier.html');
    await page.evaluate(() => { localStorage.removeItem('knitly-cart'); localStorage.removeItem('knitly-promo'); });
    await page.reload();
    const proposes = await page.$$eval('[data-ajouter]', (b) => b.map((x) => x.dataset.ajouter));
    verifier('Panier vide : seules les pochettes en stock sont proposées (Neon Rose et Volt 40 cm)', JSON.stringify(proposes) === '["neon_rose_court","volt_court"]', JSON.stringify(proposes));
    verifier('Panier vide : offre Duo et conditions de livraison rappelées', (await texte(page, '#contenu')).includes('−20') && (await texte(page, '#contenu')).includes('4,99'));
    verifier('Panier vide : barre « Commander » masquée et hors du clavier', (await page.evaluate(() => getComputedStyle(document.querySelector('#collant')).visibility)) === 'hidden');
    await capture(page, '22-panier-vide-390', true);
    await page.click('[data-ajouter="volt_court"]');
    await page.waitForTimeout(300);
    verifier('Panier vide : « Ajouter au panier » ajoute la pochette, total 24,89 €', (await texte(page, '#total')).includes('24,89') && (await page.evaluate(() => localStorage.getItem('knitly-cart'))) === '[{"id":"volt_court","qty":1}]');
    verifier('Panier vide : le focus va sur « Passer commande » après l\'ajout', (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'commander');
    verifier('Aucune erreur JavaScript (panier vide)', page.erreurs.length === 0, page.erreurs.join(' | '));
    for (const p of ['cgv.html', 'mentions-legales.html', 'confidentialite.html', 'livraison-retours.html', 'un/lien/ancien']) {
      const r = await page.goto(BASE + '/' + (p === 'un/lien/ancien' ? '404.html' : p));
      const etat = await page.evaluate(() => ({ barre: !!document.querySelector('header.barre .marque') && getComputedStyle(document.querySelector('.barre')).position === 'sticky', ancien: !!document.querySelector('.fn-nav, .fn-footer, .eyebrow'), larg: document.documentElement.scrollWidth, nb: document.querySelector('.lien-panier .nb').textContent }));
      verifier(p + ' : DA du nouveau site, panier à jour, aucun débordement', r.status() === 200 && etat.barre && !etat.ancien && etat.larg <= 390 && etat.nb === '1', JSON.stringify(etat));
    }
    verifier('Aucune erreur JavaScript (pages d\'information)', page.erreurs.length === 0, page.erreurs.join(' | '));
    const ancien = await page.request.post(BASE + '/.netlify/functions/create-checkout', { data: { items: [{ id: 'ember_court', qty: 1 }], promo: 'KNITLY5' } });
    verifier('Ancien paiement (create-checkout) : désactivé, rien créé chez Stripe', ancien.status() === 410, String(ancien.status()));
    await ctx.close();
  }

  console.log('\n5 quater. Stock en direct, logo, partage');
  {
    const { ctx, page } = await contexte(nav, { width: 390, height: 844 });
    await page.goto(BASE + '/index.html');
    const accueil = await page.evaluate(() => ({
      provisoire: /Photo provisoire/i.test(document.body.innerText) || !!document.querySelector('.provisoire'),
      insta: [...document.querySelectorAll('footer a')].filter((a) => a.href.includes('instagram.com')).map((a) => a.textContent.trim() + ' ' + a.href),
      icone: !!document.querySelector('link[rel=icon][href="/favicon.svg"]') && !!document.querySelector('link[rel=icon][href="/favicon.ico"]') && !!document.querySelector('link[rel=apple-touch-icon]'),
      og: (document.querySelector('meta[property="og:image"]') || {}).content,
      etat40: document.querySelector('.format [data-format="court"]').closest('.format').querySelector('.etat').textContent,
    }));
    verifier('Accueil : plus aucune mention « Photo provisoire »', !accueil.provisoire);
    verifier('Pied de page : le lien affiche « Instagram » et ouvre le compte de la marque', JSON.stringify(accueil.insta) === '["Instagram https://www.instagram.com/studio_knitly/"]', JSON.stringify(accueil.insta));
    verifier('Logo : favicon SVG + ICO et icône Apple déclarés', accueil.icone);
    verifier('Image de partage : la composition au logo', accueil.og === 'https://knitly.fr/img/partage-logo-knitly.jpg', accueil.og);
    for (const f of ['/favicon.svg', '/favicon.ico', '/img/apple-touch-icon.png', '/img/partage-logo-knitly.jpg', '/site.webmanifest', '/img/logo/knitly-logo.svg']) {
      const r = await page.request.get(BASE + f);
      verifier('Fichier du logo servi : ' + f, r.status() === 200 && (await r.body()).length > 100, String(r.status()));
    }
    verifier('Stock de départ : le 40 cm annoncé « Disponible en Neon Rose et Volt »', accueil.etat40 === 'Disponible en Neon Rose et Volt', accueil.etat40);
    // une cliente a une Volt 40 cm dans son panier ; pendant ce temps, les 3 Volt sont vendues (paiements confirmés)
    await page.goto(BASE + '/panier.html'); await panierVolt(page);
    const maintenant = Math.floor(Date.now() / 1000);
    for (let i = 0; i < 3; i++) PI.set('pi_3TestVenteVolt' + i, { id: 'pi_3TestVenteVolt' + i, object: 'payment_intent', status: 'succeeded', amount: 2489, created: maintenant, metadata: { source: 'knitly-site', ref: 'volt_courtx1' } });
    const stock = await (await page.request.get(BASE + '/.netlify/functions/stock')).json();
    verifier('Fonction stock : Volt 40 cm à 0 après 3 paiements confirmés, Neon Rose toujours à 3', stock.source === 'stripe' && stock.stock.volt_court === 0 && stock.stock.neon_rose_court === 3, JSON.stringify(stock.stock || stock));
    await page.goto(BASE + '/panier.html');
    await page.waitForSelector('.retires', { timeout: 6000 }).catch(() => {});
    verifier('Panier : la Volt épuisée est retirée, avec un message clair', (await texte(page, '#contenu')).includes('Volt') && !!(await page.$('.retires')) && (await page.evaluate(() => localStorage.getItem('knitly-cart'))) === '[]', await texte(page, '.retires').catch(() => 'pas de message'));
    await page.waitForTimeout(400);
    verifier('Panier vidé par le stock : barre « Commander » masquée', (await page.evaluate(() => getComputedStyle(document.querySelector('#collant')).visibility)) === 'hidden');
    await capture(page, '23-stock-epuise-panier-390', false);
    await page.goto(BASE + '/index.html');
    await page.waitForFunction(() => !/Volt/.test(document.querySelector('.format [data-format="court"]').closest('.format').querySelector('.etat').textContent), null, { timeout: 6000 }).catch(() => {});
    const apres = await page.evaluate(() => ({ e40: document.querySelector('.format [data-format="court"]').closest('.format').querySelector('.etat').textContent, h2: document.querySelector('#t-col').textContent, volt: document.querySelector('#nuancier .nuance[data-id="volt"] .statut').textContent }));
    verifier('Accueil : Volt n\'est plus annoncée disponible (carte 40 cm, nuancier, titre)', apres.e40 === 'Disponible en Neon Rose' && apres.volt === 'En commande' && apres.h2 === 'Un coloris aujourd\'hui, sept autres bientôt.', JSON.stringify(apres));
    // remboursement total d'une vente : la pièce revient en stock
    PI.get('pi_3TestVenteVolt0').amount_refunded = 2489;
    const stock2 = await (await page.request.get(BASE + '/.netlify/functions/stock')).json();
    verifier('Remboursement total : la Volt revient en stock (1 pièce)', stock2.stock && stock2.stock.volt_court === 1, JSON.stringify(stock2.stock || stock2));
    verifier('Aucune erreur JavaScript (stock en direct)', page.erreurs.length === 0, page.erreurs.join(' | '));
    await ctx.close();
  }

  // ===== 6. Version publiée : rien de la version de test ne reste visible
  if ((process.env.KNITLY_SITE || 'site') === 'publication') {
    console.log('\n6. Version publiable');
    const { ctx, page } = await contexte(nav, { width: 390, height: 844 });
    for (const p of ['index.html', 'panier.html', 'commande.html', 'confirmation.html']) {
      await page.goto(BASE + '/' + p, { waitUntil: 'domcontentloaded' });
      const restes = await page.evaluate(() => document.querySelectorAll('.maquette, .note, #notes').length + (/version de test|à compléter/i.test(document.body.innerText) ? 100 : 0));
      verifier(p + ' : ni bandeau, ni notes, ni « à compléter »', restes === 0, String(restes));
    }
    for (const u of ['/img/knitly-icon.png', '/img/partage.jpg', '/assets/stripe/knitly-icon.png', '/cgv.html', '/livraison-retours.html', '/expedier.html']) {
      const r = await page.request.get(BASE + u);
      verifier('Fichier servi : ' + u, r.status() === 200, String(r.status()));
    }
    // photo trouvée sur internet (ancien aperçu de lien) : retirée à la demande de la marque
    for (const u of ['/assets/hero-trio.jpg', '/assets/trio.jpg', '/assets/trio-bands.jpg']) {
      const r = await page.request.get(BASE + u);
      verifier('Photo retirée : ' + u, r.status() === 404, String(r.status()));
    }
    await ctx.close();
  }

  await nav.close();
  const ko = resultats.filter((r) => !r.ok);
  fs.writeFileSync(path.join(SORTIE, 'resultats.json'), JSON.stringify(resultats, null, 1));
  console.log('\n' + (resultats.length - ko.length) + ' / ' + resultats.length + ' vérifications réussies');
  process.exit(ko.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
