// ============================================================
//  KNITLY — stock automatique
// ------------------------------------------------------------
//  Le stock n'est écrit nulle part ailleurs : il est RECALCULÉ à chaque
//  demande à partir de l'inventaire ci-dessous et des paiements Stripe.
//
//    stock = inventaire de départ + réassorts
//            − pochettes des paiements CONFIRMÉS par Stripe depuis l'inventaire
//            + pochettes des commandes remboursées en totalité (retour en stock)
//
//  - Paiement en échec, abandonné ou annulé : jamais compté (seuls les
//    PaymentIntents « succeeded », et « processing » des 15 dernières minutes,
//    réservent du stock).
//  - Remboursement total (Stripe, depuis le tableau de bord) : les pochettes
//    reviennent en stock automatiquement.
//  - Remboursement partiel : rien ne revient, sauf si la commande porte la
//    métadonnée stock_retour (tableau de bord Stripe → le paiement →
//    Métadonnées) :
//        stock_retour = oui            → toute la commande revient en stock
//        stock_retour = non            → rien ne revient (ex. colis perdu remboursé)
//        stock_retour = volt_courtx1   → seulement ces pochettes reviennent
//
//  RÉASSORT : ajouter une ligne dans « entrees » (date, article, quantité),
//  puis republier le site. Exemple :
//        { date: '2027-01-15', id: 'ember_court', qty: 10 },
//  Identifiants : <coloris>_court (40 cm) ou <coloris>_grand (80 cm).
//
//  NOUVEL INVENTAIRE COMPLET (recompte) : changer « depuis » (date et heure du
//  comptage) et « initial », vider « entrees ». Seuls les paiements postérieurs
//  à « depuis » sont alors déduits.
// ============================================================

const { chercherPaiements, paiementsRecents, fusionner } = require('./stripe.js');

const COLORIS = ['neon_rose', 'volt', 'ember', 'klein', 'aura', 'cognac', 'shadow', 'glacial'];
const ARTICLES = COLORIS.flatMap((c) => [c + '_court', c + '_grand']);

const INVENTAIRE = {
  // date et heure du comptage (UTC) : les paiements antérieurs ne sont pas déduits
  depuis: '2026-12-14T00:00:00Z',
  // pochettes en main à cette date ; tout article absent vaut 0 (« en commande »)
  initial: {
    neon_rose_court: 3,
    volt_court: 3,
  },
  // réassorts reçus après le comptage
  entrees: [
    // { date: 'AAAA-MM-JJ', id: 'ember_court', qty: 10 },
  ],
};

const REF_RE = /([a-z_]+_(?:court|grand))x(\d+)/g;
function parseRef(ref){
  const m = new Map();
  for (const [, id, q] of String(ref || '').matchAll(REF_RE)){
    if (!ARTICLES.includes(id)) continue;
    m.set(id, (m.get(id) || 0) + Math.max(0, parseInt(q, 10) || 0));
  }
  return m;
}

// Pochettes qui reviennent en stock pour ce paiement (Map id → quantité).
function retourEnStock(pi){
  const meta = (pi && pi.metadata) || {};
  const choix = String(meta.stock_retour || '').trim().toLowerCase();
  const commande = parseRef(meta.ref);
  if (choix === 'oui') return commande;
  if (choix === 'non') return new Map();
  if (/[a-z_]+_(?:court|grand)x\d+/.test(choix)) return parseRef(choix);
  const ch = pi && pi.latest_charge;
  if (ch && typeof ch === 'object' && ch.amount_refunded > 0 && ch.amount_refunded >= ch.amount) return commande;
  return new Map();
}

function depuisTs(){ return Math.floor(Date.parse(INVENTAIRE.depuis) / 1000); }

function stockDeDepart(){
  const s = {};
  for (const id of ARTICLES) s[id] = Math.max(0, parseInt(INVENTAIRE.initial[id], 10) || 0);
  for (const e of INVENTAIRE.entrees) if (e && ARTICLES.includes(e.id)) s[e.id] += Math.max(0, parseInt(e.qty, 10) || 0);
  return s;
}

// Calcule le stock à partir des paiements donnés (fonction pure, testable).
function calculer(paiements){
  const s = stockDeDepart(), t0 = depuisTs();
  let compte = 0;
  for (const pi of paiements){
    if (!pi || !pi.metadata || pi.metadata.source !== 'knitly-site') continue;
    if (!(pi.created > t0)) continue;
    if (pi.status !== 'succeeded' && pi.status !== 'processing') continue;
    compte++;
    const retour = retourEnStock(pi);
    for (const [id, q] of parseRef(pi.metadata.ref)) s[id] -= Math.max(0, q - Math.min(q, retour.get(id) || 0));
  }
  const survente = Object.keys(s).filter((id) => s[id] < 0);
  for (const id of survente) s[id] = 0;
  return { stock: s, paiements: compte, survente };
}

// Stock actuel, lu chez Stripe. Lève une erreur si Stripe ne répond pas :
// l'appelant décide (le paiement refuse, la page garde ses valeurs).
async function stockActuel(secret){
  const t0 = depuisTs();
  const [anciens, recents] = await Promise.all([
    chercherPaiements(secret, `metadata['source']:'knitly-site' AND status:'succeeded' AND created>${t0}`, { charge: true }),
    paiementsRecents(secret, 900, { charge: true }),
  ]);
  return calculer(fusionner(recents, anciens));
}

module.exports = { INVENTAIRE, ARTICLES, parseRef, retourEnStock, stockDeDepart, calculer, stockActuel };
