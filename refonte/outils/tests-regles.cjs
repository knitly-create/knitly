// ============================================================
//  KNITLY — Tests des règles de prix, livraison, réductions, stock
// ------------------------------------------------------------
//  Compare, pour une série de paniers, le total calculé dans le navigateur
//  (pricing.js) et le montant que la VRAIE fonction serveur
//  (create-payment-intent.js) demanderait à Stripe ; vérifie le stock
//  automatique (paiements confirmés, échecs, remboursements) et le code de
//  bienvenue (une fois, première commande), et les codes partenaires (remise
//  par pochette, livraison offerte, date de fin, une fois par personne).
//  Aucun appel réseau : l'API Stripe est remplacée par une doublure qui
//  applique les requêtes de recherche à une liste de paiements fictifs.
//  Usage : node refonte/outils/tests-regles.cjs [dossier-du-site]
// ============================================================
const path = require('path');
const fs = require('fs');
const racine = path.resolve(process.argv[2] || path.join(__dirname, '..', 'site'));
const prix = require(path.join(racine, 'pricing.js'));
const { knitlyTotals } = prix;
const fonction = require(path.join(racine, 'netlify', 'functions', 'create-payment-intent.js'));
const fonctionStock = require(path.join(racine, 'netlify', 'functions', 'stock.js'));
const { _test: abonnement } = require(path.join(racine, 'netlify', 'functions', 'subscribe.js'));
const { stock: libStock, client: libClient, CODES_STUDIO: CODES_SERVEUR } = fonction._test;

process.env.STRIPE_SECRET_KEY = 'sk_test_banc_essai_sans_reseau';
process.env.PROMO_SECRET = 'secret-de-test-uniquement-0123456789';

// ---- doublure de l'API Stripe -------------------------------------------
const T0 = Math.floor(Date.parse(libStock.INVENTAIRE.depuis) / 1000);
const maintenant = () => Math.floor(Date.now() / 1000);
let PAIEMENTS = [];      // PaymentIntents fictifs ; nonIndexe: true = pas encore dans la recherche
let stripeEnPanne = false;
const appels = [];
let n = 0;
function paiement(o) {
  const meta = Object.assign({ source: 'knitly-site', promo: 'aucun' }, o.metadata || {});
  const pi = { id: 'pi_f' + (++n), status: 'succeeded', created: maintenant() - 3600, amount: 2489, receipt_email: null, shipping: null, metadata: meta, latest_charge: { amount: o.amount || 2489, amount_refunded: 0 } };
  for (const k of ['status', 'created', 'receipt_email', 'shipping', 'nonIndexe']) if (k in o) pi[k] = o[k];
  if (o.rembourse != null) pi.latest_charge.amount_refunded = o.rembourse;
  PAIEMENTS.push(pi); return pi;
}
function correspond(pi, requete) {
  return requete.split(' AND ').every((c) => {
    let m = c.match(/^metadata\['([a-z_]+)'\]:'([^']*)'$/); if (m) return (pi.metadata[m[1]] || '') === m[2];
    m = c.match(/^status:'([a-z_]+)'$/); if (m) return pi.status === m[1];
    m = c.match(/^created([<>])(\d+)$/); if (m) return m[1] === '>' ? pi.created > +m[2] : pi.created < +m[2];
    throw new Error('clause inconnue : ' + c);
  });
}
global.fetch = async (url, opts = {}) => {
  const u = decodeURIComponent(String(url));
  appels.push({ url: u, method: opts.method || 'GET', body: opts.body || '' });
  const rep = (data) => ({ ok: true, json: async () => data });
  if (stripeEnPanne) return { ok: false, json: async () => ({ error: { message: 'Stripe indisponible (test)' } }) };
  if (u.includes('payment_intents/search')) {
    const q = u.match(/query=(.*?)(&expand|&page|$)/)[1];
    return rep({ data: PAIEMENTS.filter((p) => !p.nonIndexe && correspond(p, q)), has_more: false, next_page: null });
  }
  if (/payment_intents\?limit=100&created\[gte\]=(\d+)/.test(u)) {
    const gte = +u.match(/created\[gte\]=(\d+)/)[1];
    return rep({ data: PAIEMENTS.filter((p) => p.created >= gte), has_more: false });
  }
  if (u.endsWith('/payment_intents') && opts.method === 'POST') {
    const p = new URLSearchParams(opts.body);
    return rep({ id: 'pi_test123', client_secret: 'pi_test123_secret_x', amount: +p.get('amount'), status: 'requires_payment_method' });
  }
  return { ok: false, json: async () => ({ error: { message: 'inattendu : ' + u } }) };
};

const appel = async (corps) => {
  const r = await fonction.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) });
  return { code: r.statusCode, data: JSON.parse(r.body) };
};
const dernierCorps = () => new URLSearchParams(appels.filter((a) => a.url.endsWith('/payment_intents') && a.method === 'POST').pop().body);
const nouveauCode = () => abonnement.makeWelcomeCode(process.env.PROMO_SECRET);
const codeValide = nouveauCode();
const codeFaux = 'KNITLY5-ABCDEFGHJKMN';
const CLIENT = { email: 'camille.durand@example.com', tel: '06 12 34 56 78', adresse: { line1: '12 rue des Lilas', postal_code: '75011', country: 'FR' } };

const CAS = [
  ['1 pochette Neon Rose 40 cm', [{ id: 'neon_rose_court', qty: 1 }], '', false, 1990 + 499],
  ['2 Neon Rose 40 cm (même pochette, pas de duo)', [{ id: 'neon_rose_court', qty: 2 }], '', true, 3980 + 499],
  ['Duo : Neon Rose + Volt 40 cm', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }], '', true, 3980 - 398],
  ['Duo + code de bienvenue (non cumulable : duo seul)', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }], 'CODE', true, 3980 - 398],
  ['3 pochettes : 2 Neon Rose + 1 Volt (pas de duo)', [{ id: 'neon_rose_court', qty: 2 }, { id: 'volt_court', qty: 1 }], '', true, 5970 + 499],
  ['Deux lignes de la même pochette avec « duo » : pas de duo', [{ id: 'volt_court', qty: 1 }, { id: 'volt_court', qty: 1 }], '', true, 3980 + 499],
  ['Code de bienvenue valide sur 1 pochette', [{ id: 'volt_court', qty: 1 }], 'CODE', false, 1990 - 500 + 499],
];

(async () => {
  let ok = 0, ko = 0;
  const verifier = (nom, cond, detail) => { if (cond) { ok++; console.log('  ok   ' + nom); } else { ko++; console.log('  ÉCHEC ' + nom + (detail ? ' — ' + detail : '')); } };

  console.log('Règles de prix : navigateur (pricing.js) = serveur (create-payment-intent.js)');
  for (const [nom, items, promo, duo, attendu] of CAS) {
    const code = promo === 'CODE' ? codeValide : promo;
    const client = knitlyTotals(items, code, duo);
    const r = await appel({ items, promo: code, duo, pkMode: 'test', ...CLIENT });
    verifier(nom + ' : ' + (attendu / 100).toFixed(2) + ' €', r.code === 200 && r.data.amount === attendu && client.amount === attendu,
      'serveur ' + r.code + ' ' + (r.data.amount ?? r.data.error) + ', navigateur ' + client.amount);
  }

  console.log('Code de bienvenue : une seule fois, sur la première commande');
  let r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: codeFaux, pkMode: 'test', ...CLIENT });
  verifier('code à la bonne forme mais faux : refusé', r.code === 409 && r.data.promoRejected === true, r.code + ' ' + r.data.error);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: 'KNITLY5', pkMode: 'test', ...CLIENT });
  verifier('code générique « KNITLY5 » : aucune réduction', r.code === 200 && r.data.discount === 0, 'remise ' + r.data.discount);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: nouveauCode(), pkMode: 'test' });
  verifier('code sans email : refusé (impossible de vérifier la première commande)', r.code === 409 && r.data.promoRejected === true, r.code + ' ' + r.data.error);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: codeValide, pkMode: 'test', ...CLIENT });
  const meta = dernierCorps();
  verifier('nouveau client : code accepté, 5 € de remise', r.code === 200 && r.data.discount === 500, r.code + ' ' + (r.data.error || r.data.discount));
  verifier('le paiement porte les empreintes email, téléphone, adresse (et pas les données en clair)',
    /^[0-9a-f]{32}$/.test(meta.get('metadata[client_email]') || '') && /^[0-9a-f]{32}$/.test(meta.get('metadata[client_tel]') || '') && /^[0-9a-f]{32}$/.test(meta.get('metadata[client_adresse]') || '')
    && ![...meta.entries()].some(([k, v]) => k.startsWith('metadata') && /camille|lilas|612345678/i.test(v)));
  // Ce premier paiement est confirmé : il devient une commande.
  const e1 = libClient.empreintes(CLIENT);
  paiement({ metadata: { promo: codeValide, ref: 'volt_courtx1', client_email: e1.email, client_tel: e1.tel, client_adresse: e1.adresse }, created: maintenant() - 30, nonIndexe: true });
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: codeValide, pkMode: 'test', email: 'autre@example.com', tel: '0700000000', adresse: { line1: '1 place X', postal_code: '69001', country: 'FR' } });
  verifier('même code réutilisé (paiement de il y a 30 s, pas encore indexé) : refusé', r.code === 409 && /déjà été utilisé/.test(r.data.error), r.code + ' ' + r.data.error);
  const essai = async (nom, coord) => {
    const x = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: nouveauCode(), pkMode: 'test', ...coord });
    verifier(nom, x.code === 409 && /première commande/.test(x.data.error), x.code + ' ' + (x.data.error || x.data.discount));
  };
  await essai('nouveau code, même email écrit autrement (majuscules, +alias) : refusé', { email: 'Camille.Durand+promo@Example.com', tel: '0711111111', adresse: { line1: '3 rue Y', postal_code: '13001', country: 'FR' } });
  await essai('nouveau code, autre email mais même téléphone (+33…) : refusé', { email: 'c.d@example.org', tel: '+33 6 12 34 56 78', adresse: { line1: '3 rue Y', postal_code: '13001', country: 'FR' } });
  await essai('nouveau code, autre email et téléphone mais même adresse (« r. des lilas ») : refusé', { email: 'x@example.org', tel: '0722222222', adresse: { line1: '12, R. des Lilas', postal_code: '75 011', country: 'FR' } });
  PAIEMENTS = [];
  paiement({ metadata: { ref: 'ember_courtx1' }, receipt_email: 'ancienne.cliente@gmail.com', shipping: { phone: '0600000001', address: { line1: '5 avenue Foch', postal_code: '75116', country: 'FR' } }, created: T0 - 86400, rembourse: 2489 });
  await essai('commande ancienne (sans empreintes, remboursée) avec le même email Gmail sans les points : refusé', { email: 'ancienneCliente@gmail.com', tel: '0733333333', adresse: { line1: '1 rue Z', postal_code: '31000', country: 'FR' } });
  paiement({ status: 'requires_payment_method', metadata: { ref: 'volt_courtx1', client_email: libClient.empreintes({ email: 'jamais.paye@example.com' }).email } });
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: nouveauCode(), pkMode: 'test', email: 'jamais.paye@example.com', tel: '0744444444', adresse: { line1: '9 rue W', postal_code: '44000', country: 'FR' } });
  verifier('paiement jamais abouti avec cet email : ce n’est pas une commande, code accepté', r.code === 200 && r.data.discount === 500, r.code + ' ' + (r.data.error || r.data.discount));
  stripeEnPanne = true;
  const avant = appels.length;
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: nouveauCode(), pkMode: 'test', ...CLIENT });
  verifier('Stripe ne répond pas : paiement refusé, aucun débit', r.code >= 400 && /Aucun débit/.test(r.data.error) && !appels.slice(avant).some((a) => a.method === 'POST'), r.code + ' ' + r.data.error);
  stripeEnPanne = false;
  PAIEMENTS = [];

  console.log('Codes partenaires : remise par pochette, livraison offerte, date de fin, une fois par personne');
  verifier('codes partenaires : même liste dans le navigateur et sur le serveur (remise, date de fin)',
    Array.isArray(prix.CODES_STUDIO) && prix.CODES_STUDIO.length === CODES_SERVEUR.length
      && prix.CODES_STUDIO.every((c, i) => c.remise === CODES_SERVEUR[i].remise && c.fin === CODES_SERVEUR[i].fin && /^[0-9a-f]{8}$/.test(c.h) && /^[0-9a-f]{64}$/.test(CODES_SERVEUR[i].sha256)),
    JSON.stringify(prix.CODES_STUDIO) + ' ↔ ' + JSON.stringify(CODES_SERVEUR));
  // codes de test ajoutés aux deux listes (le vrai code n'est jamais écrit dans le dépôt)
  const ajouterCode = (code, fin) => {
    prix.CODES_STUDIO.push({ h: prix.empreinteCode(code), remise: 800, fin });
    CODES_SERVEUR.push({ sha256: require('crypto').createHash('sha256').update('knitly-studio:' + code).digest('hex'), remise: 800, fin });
  };
  ajouterCode('TESTPARTENAIRE1', new Date(Date.now() + 864e5).toISOString());
  ajouterCode('TESTPARTENAIRE2', new Date(Date.now() - 1000).toISOString());
  const CP = 'TESTPARTENAIRE1';
  const CAS_P = [
    ['code partenaire, 1 pochette 40 cm : 11,90 € livrée', [{ id: 'neon_rose_court', qty: 1 }], false, 1990 - 800],
    ['code partenaire, 1 pochette 80 cm : 19,90 € livrée (80 cm mise en stock pour ce test seulement)', [{ id: 'klein_grand', qty: 1 }], false, 2790 - 800],
    ['code partenaire + deux pochettes différentes : le code passe avant le duo (23,80 €)', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }], true, 3980 - 1600],
    ['code partenaire, 3 pochettes : −8 € sur chacune (35,70 €)', [{ id: 'neon_rose_court', qty: 2 }, { id: 'volt_court', qty: 1 }], false, 5970 - 2400],
  ];
  libStock.INVENTAIRE.entrees.push({ date: '2026-12-14', id: 'klein_grand', qty: 1 });   // en mémoire, pour ce test seulement
  for (const [nom, items, duo, attendu] of CAS_P) {
    const c = knitlyTotals(items, CP.toLowerCase(), duo);
    const x = await appel({ items, promo: CP.toLowerCase(), duo, pkMode: 'test', ...CLIENT });
    verifier(nom, x.code === 200 && x.data.amount === attendu && x.data.shipping === 0 && x.data.isDuo === false && c.amount === attendu && c.shipping === 0 && c.studio === true,
      'serveur ' + x.code + ' ' + (x.data.amount ?? x.data.error) + ', navigateur ' + c.amount);
  }
  libStock.INVENTAIRE.entrees.pop();
  verifier('code partenaire noté sur le paiement (pour l\'usage unique et le suivi des ventes)', dernierCorps().get('metadata[promo]') === CP && dernierCorps().get('metadata[shipping]') === '0');
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: 'TESTPARTENAIRE2', pkMode: 'test', ...CLIENT });
  verifier('code partenaire après sa date de fin : refusé avant le paiement, et sans remise dans le navigateur',
    r.code === 409 && r.data.promoRejected === true && /plus valable/.test(r.data.error) && knitlyTotals([{ id: 'volt_court', qty: 1 }], 'TESTPARTENAIRE2', false).amount === 2489, r.code + ' ' + r.data.error);
  const fin = Date.parse(prix.CODES_STUDIO[prix.CODES_STUDIO.length - 2].fin);
  verifier('date de fin : valable jusqu\'à la dernière seconde, plus rien juste après (navigateur)',
    knitlyTotals([{ id: 'volt_court', qty: 1 }], CP, false, fin - 1000).amount === 1190 && knitlyTotals([{ id: 'volt_court', qty: 1 }], CP, false, fin).amount === 2489);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: 'TESTPARTENAIRE', pkMode: 'test', ...CLIENT });
  verifier('code qui ressemble mais n\'existe pas : aucune réduction', r.code === 200 && r.data.discount === 0 && r.data.amount === 2489, r.code + ' ' + r.data.amount);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: CP, pkMode: 'test' });
  verifier('code partenaire sans email : refusé (impossible de vérifier l\'usage unique)', r.code === 409 && r.data.promoRejected === true, r.code + ' ' + r.data.error);
  PAIEMENTS = [];
  paiement({ metadata: { ref: 'volt_courtx1', client_email: libClient.empreintes(CLIENT).email, client_tel: libClient.empreintes(CLIENT).tel, client_adresse: libClient.empreintes(CLIENT).adresse } });
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: CP, pkMode: 'test', ...CLIENT });
  verifier('cliente qui a déjà commandé SANS ce code : code accepté (pas réservé à une première commande)', r.code === 200 && r.data.discount === 800, r.code + ' ' + (r.data.error || r.data.discount));
  PAIEMENTS = [];
  const ep = libClient.empreintes(CLIENT);
  paiement({ metadata: { promo: CP, ref: 'volt_courtx1', client_email: ep.email, client_tel: ep.tel, client_adresse: ep.adresse } });
  const essaiP = async (nom, coord, refuse) => {
    const x = await appel({ items: [{ id: 'neon_rose_court', qty: 1 }], promo: CP, pkMode: 'test', ...coord });
    verifier(nom, refuse ? (x.code === 409 && x.data.promoRejected === true && /une seule fois/.test(x.data.error)) : (x.code === 200 && x.data.discount === 800), x.code + ' ' + (x.data.error || x.data.discount));
  };
  await essaiP('code déjà utilisé, même email : refusé', CLIENT, true);
  await essaiP('même email écrit autrement (majuscules, +alias) : refusé', { email: 'Camille.Durand+nama@Example.com', tel: '0711111111', adresse: { line1: '3 rue Y', postal_code: '13001', country: 'FR' } }, true);
  await essaiP('autre email, même téléphone : refusé', { email: 'autre1@example.com', tel: '+33 6 12 34 56 78', adresse: { line1: '4 rue Z', postal_code: '33000', country: 'FR' } }, true);
  await essaiP('autre email, même adresse écrite autrement : refusé', { email: 'autre2@example.com', tel: '0722222222', adresse: { line1: '12, Rue des lilas', postal_code: '75 011', country: 'FR' } }, true);
  await essaiP('une autre personne de la même communauté : acceptée', { email: 'lea.martin@example.com', tel: '0733333333', adresse: { line1: '8 avenue V', postal_code: '92100', country: 'FR' } }, false);
  PAIEMENTS = [];
  paiement({ metadata: { promo: CP, ref: 'volt_courtx1', client_email: ep.email }, created: maintenant() - 30, nonIndexe: true });
  await essaiP('code payé il y a 30 s (pas encore dans la recherche Stripe), même email : refusé', CLIENT, true);
  PAIEMENTS = [];
  paiement({ status: 'requires_payment_method', metadata: { promo: CP, ref: 'volt_courtx1', client_email: ep.email } });
  await essaiP('paiement jamais abouti avec ce code : ce n\'est pas un usage, code accepté', CLIENT, false);
  PAIEMENTS = [];
  stripeEnPanne = true;
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: CP, pkMode: 'test', ...CLIENT });
  verifier('Stripe ne répond pas : paiement refusé, aucun débit', r.code >= 400 && /Aucun débit/.test(r.data.error), r.code + ' ' + r.data.error);
  stripeEnPanne = false;
  prix.CODES_STUDIO.splice(-2); CODES_SERVEUR.splice(-2);

  console.log('Sécurité du paiement');
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], pkMode: 'live' });
  verifier('clé publique live + clé secrète test : refusé, aucun débit', r.code === 409, r.code + ' ' + r.data.error);
  r = await appel({ items: [{ id: 'licorne_court', qty: 1 }], pkMode: 'test' });
  verifier('article inconnu : panier refusé', r.code === 400, r.code);
  r = await appel({ items: [{ id: 'volt_court', qty: 1, prix: 1 }], pkMode: 'test' });
  verifier('prix envoyé par le navigateur ignoré (recalcul serveur)', r.code === 200 && r.data.amount === 2489, r.data.amount);
  const corps = dernierCorps();
  verifier('moyens de paiement demandés : carte seule (Apple Pay et Google Pay passent par la carte), plus de Revolut Pay',
    corps.getAll('payment_method_types[0]').join() === 'card' && !corps.has('payment_method_types[1]'), [...corps.entries()].filter(([k]) => k.startsWith('payment_method_types')).join(' '));

  console.log('Stock automatique (aucune combinaison indisponible ne peut être payée)');
  const refus = async (nom, items, motif) => {
    const x = await appel({ items, pkMode: 'test' });
    verifier(nom, x.code === 409 && x.data.stockRejected === true && motif.test(x.data.error), x.code + ' ' + (x.data.error || x.data.amount));
  };
  const accepte = async (nom, items) => {
    const x = await appel({ items, pkMode: 'test' });
    verifier(nom, x.code === 200, x.code + ' ' + (x.data.error || x.data.amount));
  };
  await refus('Ember 40 cm (en commande) : refusé', [{ id: 'ember_court', qty: 1 }], /Ember, 40 cm n’est pas disponible/);
  await refus('Neon Rose 80 cm (en commande) : refusé', [{ id: 'neon_rose_grand', qty: 1 }], /Neon Rose, 80 cm/);
  await refus('4 Neon Rose 40 cm pour 3 en stock : refusé', [{ id: 'neon_rose_court', qty: 4 }], /Il ne reste que 3 pochettes Neon Rose, 40 cm/);
  await refus('2 + 2 Volt 40 cm sur deux lignes : refusé', [{ id: 'volt_court', qty: 2 }, { id: 'volt_court', qty: 2 }], /Il ne reste que 3/);
  await refus('article en stock + article indisponible : tout le panier refusé', [{ id: 'volt_court', qty: 1 }, { id: 'klein_court', qty: 1 }], /Klein/);
  await accepte('tout le stock (3 Neon Rose + 3 Volt) : accepté', [{ id: 'neon_rose_court', qty: 3 }, { id: 'volt_court', qty: 3 }]);

  paiement({ metadata: { ref: 'neon_rose_courtx2' }, created: T0 + 60 });
  await refus('après une vente confirmée de 2 Neon Rose : 2 de plus refusées, il en reste 1', [{ id: 'neon_rose_court', qty: 2 }], /Il ne reste que 1 pochette Neon Rose, 40 cm/);
  await accepte('… et la dernière reste achetable', [{ id: 'neon_rose_court', qty: 1 }]);
  for (const st of ['requires_payment_method', 'canceled', 'requires_action']) paiement({ status: st, metadata: { ref: 'volt_courtx3' }, created: T0 + 60 });
  await accepte('paiements échoués, annulés ou non confirmés : ne retirent rien (3 Volt toujours achetables)', [{ id: 'volt_court', qty: 3 }]);
  paiement({ metadata: { ref: 'volt_courtx1' }, created: T0 - 60 });
  await accepte('vente antérieure à l’inventaire : ignorée', [{ id: 'volt_court', qty: 3 }]);
  paiement({ status: 'processing', metadata: { ref: 'volt_courtx1' }, created: maintenant() - 20, nonIndexe: true });
  await refus('paiement en cours de traitement il y a 20 s (pas encore indexé) : pochette réservée', [{ id: 'volt_court', qty: 3 }], /Il ne reste que 2/);
  PAIEMENTS = [];
  paiement({ metadata: { ref: 'volt_courtx2' }, created: T0 + 60, rembourse: 4479, amount: 4479 });
  await accepte('commande de 2 Volt remboursée en totalité : les 2 reviennent en stock', [{ id: 'volt_court', qty: 3 }]);
  PAIEMENTS = [];
  paiement({ metadata: { ref: 'volt_courtx2' }, created: T0 + 60, rembourse: 499, amount: 4479 });
  await refus('remboursement partiel (frais de port) : rien ne revient', [{ id: 'volt_court', qty: 2 }], /Il ne reste que 1/);
  PAIEMENTS[0].metadata.stock_retour = 'volt_courtx1';
  await accepte('… sauf avec stock_retour = volt_courtx1 : une revient', [{ id: 'volt_court', qty: 2 }]);
  PAIEMENTS[0].metadata.stock_retour = 'oui';
  await accepte('… ou stock_retour = oui : toute la commande revient', [{ id: 'volt_court', qty: 3 }]);
  PAIEMENTS = [];
  paiement({ metadata: { ref: 'volt_courtx1', stock_retour: 'non' }, created: T0 + 60, rembourse: 2489 });
  await refus('remboursé mais stock_retour = non (colis perdu) : ne revient pas', [{ id: 'volt_court', qty: 3 }], /Il ne reste que 2/);
  PAIEMENTS = [];
  stripeEnPanne = true;
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], pkMode: 'test' });
  verifier('Stripe ne répond pas : paiement refusé plutôt que vendre une pochette peut-être épuisée', r.code === 503 && /Aucun débit/.test(r.data.error), r.code + ' ' + r.data.error);
  let s = await fonctionStock.handler({ httpMethod: 'GET' });
  verifier('page : fonction « stock » sans Stripe → « indisponible » (la page garde ses valeurs)', JSON.parse(s.body).source === 'indisponible');
  stripeEnPanne = false;
  paiement({ metadata: { ref: 'neon_rose_courtx1+volt_courtx3' }, created: T0 + 60 });
  s = JSON.parse((await fonctionStock.handler({ httpMethod: 'GET' })).body);
  verifier('page : fonction « stock » = Neon Rose 2, Volt 0 (épuisé), Ember 0, sans donnée client',
    s.source === 'stripe' && s.stock.neon_rose_court === 2 && s.stock.volt_court === 0 && s.stock.ember_court === 0 && !/client|email|@/.test(JSON.stringify(s)), JSON.stringify(s));
  await refus('Volt épuisé par les ventes : refusé au paiement', [{ id: 'volt_court', qty: 1 }], /Volt, 40 cm n’est pas disponible/);
  PAIEMENTS = [];

  const src = fs.readFileSync(path.join(racine, 'js', 'boutique.js'), 'utf8');
  const depart = libStock.stockDeDepart();
  const lus = [...src.matchAll(/id: '([a-z_]+)', nom: '[^']+'[^\n]*?stock: \{ court: (\d+), long: (\d+) \}/g)];
  verifier('valeurs de secours de la boutique (js/boutique.js) = inventaire du serveur (8 coloris)',
    lus.length === 8 && lus.every(([, id, c, l]) => depart[id + '_court'] === +c && depart[id + '_grand'] === +l),
    lus.map(([, id, c, l]) => id + ' ' + c + '/' + l + ' ↔ ' + depart[id + '_court'] + '/' + depart[id + '_grand']).join(', '));
  console.log((ko ? 'ÉCHECS : ' + ko : 'Tout est bon') + ' (' + ok + ' vérifications réussies)');
  process.exit(ko ? 1 : 0);
})();
