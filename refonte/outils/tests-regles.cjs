// ============================================================
//  KNITLY — Tests des règles de prix, livraison et réductions
// ------------------------------------------------------------
//  Compare, pour une série de paniers, le total calculé dans le navigateur
//  (pricing.js) et le montant que la VRAIE fonction serveur
//  (create-payment-intent.js, non modifiée) demanderait à Stripe.
//  Aucun appel réseau : l'appel à l'API Stripe est intercepté et enregistré.
//  Usage : node refonte/outils/tests-regles.cjs [dossier-du-site]
// ============================================================
const path = require('path');
const crypto = require('crypto');
const racine = path.resolve(process.argv[2] || path.join(__dirname, '..', 'site'));
const { knitlyTotals } = require(path.join(racine, 'pricing.js'));
const fonction = require(path.join(racine, 'netlify', 'functions', 'create-payment-intent.js'));
const { _test: abonnement } = require(path.join(racine, 'netlify', 'functions', 'subscribe.js'));

process.env.STRIPE_SECRET_KEY = 'sk_test_banc_essai_sans_reseau';
process.env.PROMO_SECRET = 'secret-de-test-uniquement-0123456789';

let dejaPaye = new Set();
const appels = [];
global.fetch = async (url, opts = {}) => {
  const u = String(url);
  appels.push({ url: u, method: opts.method || 'GET', body: opts.body || '' });
  if (u.includes('payment_intents/search')) {
    const code = decodeURIComponent(u).match(/metadata\['promo'\]:'([^']+)'/);
    return { ok: true, json: async () => ({ data: code && dejaPaye.has(code[1]) ? [{ id: 'pi_x' }] : [] }) };
  }
  if (u.endsWith('/payment_intents') && opts.method === 'POST') {
    const p = new URLSearchParams(opts.body);
    return { ok: true, json: async () => ({ id: 'pi_test123', client_secret: 'pi_test123_secret_x', amount: +p.get('amount'), status: 'requires_payment_method' }) };
  }
  return { ok: false, json: async () => ({ error: { message: 'inattendu' } }) };
};

const appel = async (corps) => {
  const r = await fonction.handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(corps) });
  return { code: r.statusCode, data: JSON.parse(r.body) };
};
const codeValide = abonnement.makeWelcomeCode(process.env.PROMO_SECRET);
const codeFaux = 'KNITLY5-ABCDEFGHJKMN';

const CAS = [
  ['1 pochette Neon Rose 40 cm', [{ id: 'neon_rose_court', qty: 1 }], '', false, 1990 + 499],
  ['2 Neon Rose 40 cm (même pochette, pas de duo)', [{ id: 'neon_rose_court', qty: 2 }], '', true, 3980 + 499],
  ['Duo : Neon Rose + Volt 40 cm', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }], '', true, 3980 - 398],
  ['Duo + code de bienvenue (non cumulable : duo seul)', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }], 'CODE', true, 3980 - 398],
  ['3 pochettes différentes (pas de duo)', [{ id: 'neon_rose_court', qty: 1 }, { id: 'volt_court', qty: 1 }, { id: 'ember_court', qty: 1 }], '', true, 5970 + 499],
  ['Code de bienvenue valide sur 1 pochette', [{ id: 'volt_court', qty: 1 }], 'CODE', false, 1990 - 500 + 499],
];

(async () => {
  let ok = 0, ko = 0;
  const verifier = (nom, cond, detail) => { if (cond) { ok++; console.log('  ok   ' + nom); } else { ko++; console.log('  ÉCHEC ' + nom + (detail ? ' — ' + detail : '')); } };
  console.log('Règles de prix : navigateur (pricing.js) = serveur (create-payment-intent.js)');
  for (const [nom, items, promo, duo, attendu] of CAS) {
    const code = promo === 'CODE' ? codeValide : promo;
    const client = knitlyTotals(items, code, duo);
    const r = await appel({ items, promo: code, duo, pkMode: 'test' });
    verifier(nom + ' : ' + (attendu / 100).toFixed(2) + ' €', r.code === 200 && r.data.amount === attendu && client.amount === attendu,
      'serveur ' + r.code + ' ' + (r.data.amount ?? r.data.error) + ', navigateur ' + client.amount);
  }
  console.log('Code de bienvenue');
  let r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: codeFaux, pkMode: 'test' });
  verifier('code à la bonne forme mais faux : refusé', r.code === 409 && r.data.promoRejected === true, r.code + ' ' + r.data.error);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: 'KNITLY5', pkMode: 'test' });
  verifier('code générique « KNITLY5 » : aucune réduction', r.code === 200 && r.data.discount === 0, 'remise ' + r.data.discount);
  dejaPaye.add(codeValide);
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], promo: codeValide, pkMode: 'test' });
  verifier('code déjà utilisé pour un paiement réussi : refusé', r.code === 409 && r.data.promoRejected === true, r.code + ' ' + r.data.error);
  dejaPaye = new Set();
  console.log('Sécurité du paiement');
  r = await appel({ items: [{ id: 'volt_court', qty: 1 }], pkMode: 'live' });
  verifier('clé publique live + clé secrète test : refusé, aucun débit', r.code === 409, r.code + ' ' + r.data.error);
  r = await appel({ items: [{ id: 'licorne_court', qty: 1 }], pkMode: 'test' });
  verifier('article inconnu : panier refusé', r.code === 400, r.code);
  r = await appel({ items: [{ id: 'volt_court', qty: 1, prix: 1 }], pkMode: 'test' });
  verifier('prix envoyé par le navigateur ignoré (recalcul serveur)', r.code === 200 && r.data.amount === 2489, r.data.amount);
  const dernier = appels.filter((a) => a.url.endsWith('/payment_intents')).pop();
  const corps = new URLSearchParams(dernier.body);
  verifier('moyens de paiement demandés : carte (Apple Pay, Google Pay) et Revolut Pay', corps.getAll('payment_method_types[0]').includes('card') && corps.getAll('payment_method_types[1]').includes('revolut_pay'));
  console.log((ko ? 'ÉCHECS : ' + ko : 'Tout est bon') + ' (' + ok + ' vérifications réussies)');
  process.exit(ko ? 1 : 0);
})();
