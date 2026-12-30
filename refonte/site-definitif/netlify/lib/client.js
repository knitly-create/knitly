// ============================================================
//  KNITLY — code de bienvenue : une seule fois, sur la première commande
// ------------------------------------------------------------
//  Chaque paiement du site porte trois empreintes (métadonnées Stripe) :
//    client_email   : email normalisé (minuscules, sans « +alias », sans points
//                     pour Gmail)
//    client_tel     : 9 derniers chiffres du téléphone
//    client_adresse : pays + code postal + numéro et rue normalisés
//  Une empreinte est un condensé SHA-256 : l'adresse elle-même n'est pas
//  recopiée dans les métadonnées (elle est déjà dans le paiement Stripe).
//
//  Le code KNITLY5-… est refusé si :
//    - ce code a déjà servi pour un paiement confirmé ;
//    - OU une commande confirmée existe déjà avec le même email, le même
//      téléphone ou la même adresse de livraison (remboursée ou non).
//  Les commandes passées avant l'ajout des empreintes sont comparées
//  directement (email du reçu, téléphone et adresse de livraison).
//  Les paiements des 15 dernières minutes sont lus en direct (l'index de
//  recherche Stripe a environ une minute de retard).
//
//  Code partenaire (un studio, par exemple) : le même code sert à toute sa
//  communauté, une seule fois par personne. Il est refusé si un paiement
//  confirmé porte déjà ce code avec le même email, le même téléphone ou la même
//  adresse de livraison. Il n'est pas réservé à une première commande.
// ============================================================

const crypto = require('crypto');
const { chercherPaiements, paiementsRecents, fusionner } = require('./stripe.js');

// Les paiements créés avant cette date n'ont pas d'empreintes : comparaison directe.
const EMPREINTES_DEPUIS = '2027-01-31T00:00:00Z';

const ABREV = { bd: 'boulevard', bld: 'boulevard', boul: 'boulevard', av: 'avenue', ave: 'avenue', r: 'rue', pl: 'place', ch: 'chemin', chem: 'chemin', imp: 'impasse', all: 'allee', sq: 'square', fbg: 'faubourg', rte: 'route', qu: 'quai', crs: 'cours', res: 'residence', bis: 'bis', ter: 'ter' };
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');

function normEmail(e){
  const m = String(e || '').trim().toLowerCase().match(/^([^@\s]+)@([^@\s]+\.[a-z]{2,24})$/);
  if (!m) return '';
  let [, local, dom] = m;
  local = local.split('+')[0];
  if (dom === 'googlemail.com') dom = 'gmail.com';
  if (dom === 'gmail.com') local = local.replace(/\./g, '');
  return local ? local + '@' + dom : '';
}
function normTel(t){
  const d = String(t || '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
}
function normAdresse(a){
  if (!a || typeof a !== 'object') return '';
  const cp = String(a.postal_code || '').replace(/\s/g, '').toUpperCase();
  const pays = String(a.country || '').trim().toUpperCase();
  const mots = sansAccents(a.line1).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map((w) => ABREV[w] || w);
  const ligne = mots.join('');
  return cp && ligne ? pays + '|' + cp + '|' + ligne : '';
}
const condense = (type, v) => v ? crypto.createHash('sha256').update('knitly:' + type + ':' + v).digest('hex').slice(0, 32) : '';

// { email, tel, adresse } → empreintes (chaînes vides si la donnée manque)
function empreintes({ email, tel, adresse }){
  return { email: condense('email', normEmail(email)), tel: condense('tel', normTel(tel)), adresse: condense('adresse', normAdresse(adresse)) };
}

const compte = (pi) => pi && pi.metadata && pi.metadata.source === 'knitly-site' && (pi.status === 'succeeded' || pi.status === 'processing');

function memeClient(pi, e){
  const m = pi.metadata || {};
  if (e.email && m.client_email === e.email) return true;
  if (e.tel && m.client_tel === e.tel) return true;
  if (e.adresse && m.client_adresse === e.adresse) return true;
  if (!m.client_email){   // ancien paiement, sans empreintes : comparaison directe
    const sh = pi.shipping || {};
    const anc = empreintes({ email: pi.receipt_email, tel: sh.phone, adresse: sh.address });
    if (e.email && anc.email === e.email) return true;
    if (e.tel && anc.tel === e.tel) return true;
    if (e.adresse && anc.adresse === e.adresse) return true;
  }
  return false;
}

// Décision pure (testable) sur une liste de paiements.
function verdict(paiements, code, e, sauf){
  for (const pi of paiements){
    if (!compte(pi) || pi.id === sauf) continue;
    if (code && pi.metadata.promo === code) return 'code-deja-utilise';
    if (memeClient(pi, e)) return 'deja-client';
  }
  return 'ok';
}

// Lit chez Stripe ce qu'il faut pour décider. Lève une erreur si Stripe ne répond pas.
async function verifierBienvenue(secret, code, e, sauf){
  const q = (cond) => chercherPaiements(secret, cond + " AND status:'succeeded'", { max: 100 });
  const t = Math.floor(Date.parse(EMPREINTES_DEPUIS) / 1000);
  const listes = await Promise.all([
    q(`metadata['promo']:'${code}'`),
    e.email ? q(`metadata['client_email']:'${e.email}'`) : [],
    e.tel ? q(`metadata['client_tel']:'${e.tel}'`) : [],
    e.adresse ? q(`metadata['client_adresse']:'${e.adresse}'`) : [],
    chercherPaiements(secret, `metadata['source']:'knitly-site' AND status:'succeeded' AND created<${t}`, { max: 300 }),
    paiementsRecents(secret, 900),
  ]);
  return verdict(fusionner(listes[5], ...listes.slice(0, 5)), code, e, sauf);
}

// Code partenaire : décision pure (testable).
function verdictPartenaire(paiements, code, e, sauf){
  for (const pi of paiements){
    if (!compte(pi) || pi.id === sauf) continue;
    if (pi.metadata.promo === code && memeClient(pi, e)) return 'deja-utilise';
  }
  return 'ok';
}
async function verifierPartenaire(secret, code, e, sauf){
  if (!/^[A-Z0-9]{4,20}$/.test(code)) throw new Error('code partenaire mal formé');
  const listes = await Promise.all([
    chercherPaiements(secret, `metadata['promo']:'${code}' AND status:'succeeded'`, { max: 1000 }),
    paiementsRecents(secret, 900),
  ]);
  return verdictPartenaire(fusionner(listes[1], listes[0]), code, e, sauf);
}

module.exports = { normEmail, normTel, normAdresse, empreintes, verdict, verifierBienvenue, verdictPartenaire, verifierPartenaire, EMPREINTES_DEPUIS };
