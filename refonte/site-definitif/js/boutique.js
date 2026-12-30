// ============================================================
//  KNITLY — catalogue, stock et panier (partagé par toutes les pages)
// ------------------------------------------------------------
//  Une seule liste pour le stock : ajouter un coloris ou une longueur, ou en
//  épuiser un, ne demande qu'une ligne. Les identifiants d'articles sont ceux
//  du serveur de paiement : <coloris>_court ou <coloris>_grand.
//  Le total est toujours calculé par pricing.js (mêmes règles que le serveur),
//  puis recalculé par le serveur au moment du paiement.
//  Dépend de : pricing.js (window.knitlyTotals).
// ============================================================
(function (g) {
  const N = { ton: 'neutre', expo: 0.78, blanc: 0.1 };
  // mult : multiplicateurs de la 3D, recalés pour le tricot en côtes (sillons plus creux) : même luminosité qu'avant
  const COLORIS = [
    { id: 'neon_rose', nom: 'Neon Rose', hex: '#ed1d75', fic: 'rose', stock: { court: 3, long: 0 }, t3d: { ...N, hex: 'ff3a9d', mult: [1.9, 1.9, 1.9] } },   // 3D : rose flashy des vraies pochettes
    { id: 'volt', nom: 'Volt', hex: '#dde600', fic: 'jaune', stock: { court: 3, long: 0 }, t3d: { ...N, hex: 'e6f000', mult: [2.48, 2.37, 0] } },
    { id: 'ember', nom: 'Ember', hex: '#e8501a', stock: { court: 0, long: 0 }, t3d: { ...N, hex: 'e8501a', mult: [2.4, 2.4, 2.4] } },
    { id: 'klein', nom: 'Klein', hex: '#1a3bff', stock: { court: 0, long: 0 }, t3d: { ...N, hex: '1a3bff', mult: [2.4, 2.4, 2.4] } },
    { id: 'aura', nom: 'Aura', hex: '#7b2abd', stock: { court: 0, long: 0 }, t3d: { ...N, hex: '7b2abd', mult: [2.4, 2.4, 2.4] } },
    { id: 'cognac', nom: 'Cognac', hex: '#7a3b28', stock: { court: 0, long: 0 }, t3d: { ...N, hex: '7a3b28', mult: [2.55, 2.55, 2.55] } },
    { id: 'shadow', nom: 'Shadow', hex: '#1a1a1a', stock: { court: 0, long: 0 }, t3d: { ...N, hex: '1a1a1a', mult: [7.3, 7.3, 7.3], blanc: 0.4 } },
    { id: 'glacial', nom: 'Glacial', hex: '#009db5', stock: { court: 0, long: 0 }, t3d: { ...N, hex: '009db5', mult: [2.4, 2.4, 2.4] } },
  ];
  // « long » dans l'interface = « grand » côté serveur de paiement (identifiants existants)
  const FORMATS = { court: { nom: '40 cm', mot: 'Court', prix: 1990, serveur: 'court' }, long: { nom: '80 cm', mot: 'Long', prix: 2790, serveur: 'grand' } };
  const CLE = { panier: 'knitly-cart', code: 'knitly-promo', duo: 'knitly-duo', inscrit: 'knitly-nl-subscribed', client: 'knitly-customer' };
  const CODE_RE = /^KNITLY5-[2-9A-HJKMNP-Z]{12}$/;
  const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,24}$/;

  const lire = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const ecrire = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} };
  const euros = (c) => (c / 100).toFixed(2).replace('.', ',') + '\u00a0€'; // espace insécable : jamais « € » seul en début de ligne
  const trouver = (id) => COLORIS.find((c) => c.id === id) || null;
  const fichier = (c) => c.fic || c.id;
  const dispo = (c, f) => !!c && c.stock[f] > 0;
  const libre = (c) => Object.keys(FORMATS).some((f) => dispo(c, f));
  const idArticle = (coloris, format) => coloris + '_' + FORMATS[format].serveur;
  function lireArticle(id) {
    const m = String(id).match(/^([a-z_]+)_(court|grand)$/);
    if (!m) return null;
    const format = m[2] === 'grand' ? 'long' : 'court', c = trouver(m[1]);
    return c ? { id, coloris: c, format, prix: FORMATS[format].prix, stock: c.stock[format] } : null;
  }

  // ---- panier : [{ id, qty }] dans localStorage (même format que le site en ligne)
  function lignes() {
    let l; try { l = JSON.parse(lire(CLE.panier, '[]')); } catch (e) { l = []; }
    return Array.isArray(l) ? l.filter((x) => x && typeof x.id === 'string').map((x) => ({ id: x.id, qty: Math.max(1, Math.min(20, parseInt(x.qty, 10) || 1)) })) : [];
  }
  function enregistrer(l) { ecrire(CLE.panier, JSON.stringify(l)); majCompteur(); g.dispatchEvent(new CustomEvent('knitly:panier')); }
  // Retire ce qui n'est plus en vente et ramène les quantités au stock. Renvoie les articles retirés.
  function nettoyer() {
    const retires = [], l = [];
    for (const x of lignes()) {
      const a = lireArticle(x.id);
      if (!a || a.stock <= 0) { retires.push(a ? a.coloris.nom + ', ' + FORMATS[a.format].nom : 'un article'); continue; }
      const deja = l.find((y) => y.id === x.id);
      if (deja) deja.qty = Math.min(a.stock, deja.qty + x.qty); else l.push({ id: x.id, qty: Math.min(a.stock, x.qty) });
    }
    if (JSON.stringify(l) !== JSON.stringify(lignes())) enregistrer(l);
    return retires;
  }
  function quantite(id) { const x = lignes().find((y) => y.id === id); return x ? x.qty : 0; }
  // Ajoute un article ; refuse au-delà du stock. Renvoie { ok, raison }.
  function ajouter(id, n = 1) {
    const a = lireArticle(id);
    if (!a || a.stock <= 0) return { ok: false, raison: 'indisponible' };
    const l = lignes(), x = l.find((y) => y.id === id), q = x ? x.qty : 0;
    if (q >= a.stock) return { ok: false, raison: 'stock', stock: a.stock };
    if (x) x.qty = Math.min(a.stock, q + n); else l.push({ id, qty: Math.min(a.stock, n) });
    enregistrer(l); return { ok: true };
  }
  function changerQuantite(id, q) {
    const a = lireArticle(id); let l = lignes();
    if (!a || q <= 0) l = l.filter((y) => y.id !== id);
    else { const x = l.find((y) => y.id === id); if (x) x.qty = Math.max(1, Math.min(a.stock, q)); }
    enregistrer(l);
  }
  function retirer(id) { enregistrer(lignes().filter((y) => y.id !== id)); }
  // Remplace un article par un autre (changement de coloris ou de longueur), en fusionnant si besoin.
  function remplacer(ancien, nouveau) {
    const a = lireArticle(nouveau); if (!a || a.stock <= 0) return false;
    const l = lignes(), i = l.findIndex((y) => y.id === ancien); if (i < 0) return false;
    const q = l[i].qty; l.splice(i, 1);
    const x = l.find((y) => y.id === nouveau);
    if (x) x.qty = Math.min(a.stock, x.qty + q); else l.splice(i, 0, { id: nouveau, qty: Math.min(a.stock, q) });
    enregistrer(l); return true;
  }
  function vider() { ecrire(CLE.panier, null); ecrire(CLE.code, null); ecrire(CLE.duo, null); majCompteur(); }

  // ---- offre duo : exactement deux pochettes différentes, une de chaque (CGV, article 4)
  const estDuo = (l = lignes()) => l.length === 2 && l.every((x) => x.qty === 1);
  // ---- code de bienvenue : personnel, reçu par e-mail ; vérifié par le serveur au paiement
  // ---- code partenaire (pricing.js) : commun à une communauté, une fois par personne, jusqu'à sa date de fin
  const partenaire = (c) => (g.knitlyCodeStudio ? g.knitlyCodeStudio(c) : null);   // { remise, fin, expire } ou null
  const codePartenaire = (c = lire(CLE.code, '')) => { const p = partenaire(c); return p && !p.expire ? p : null; };
  const code = () => { const c = lire(CLE.code, ''); return CODE_RE.test(c) || codePartenaire(c) ? c : ''; };
  const poserCode = (c) => ecrire(CLE.code, c || null);
  // « 8 € » plutôt que « 8,00 € » ; date de fin en heure de Paris (« 15 février »)
  const montantRond = (c) => (c % 100 ? euros(c) : c / 100 + '\u00a0€');
  const finPartenaire = (p) => new Date(Date.parse(p.fin) - 1).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
  // Ce que le code donne, en quelques mots (panier, commande, panneau)
  function effetCode(t) {
    const p = codePartenaire();
    if (p) return '−' + montantRond(p.remise) + ' par pochette et livraison offerte';
    if (t && t.duo) return 'non appliqué, il ne se cumule pas avec l\'offre duo';
    return '−5 €';
  }

  function totaux(l = lignes()) {
    const p = codePartenaire();
    const duo = !p && estDuo(l);   // un code partenaire passe avant le duo, plus avantageux
    ecrire(CLE.duo, duo ? '1' : null);
    const t = g.knitlyTotals(l.map((x) => ({ id: x.id, qty: x.qty })), duo ? '' : code(), duo);
    const unites = l.reduce((s, x) => s + x.qty, 0);
    return Object.assign({ unites, duo, code: duo ? '' : code(), codeEcarte: duo && !!code(), partenaire: !!p }, t);
  }

  // ---- inscription (fonction serveur existante « subscribe », inchangée)
  async function inscrire(email, piege, source) {
    email = String(email || '').trim();
    if (!EMAIL_RE.test(email)) return { ok: false, message: 'Cette adresse e-mail ne semble pas valide.' };
    let r, d = null;
    try {
      r = await fetch('/.netlify/functions/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, website: piege || '', source: source || 'achat' }) });
      d = await r.json().catch(() => null);
    } catch (e) { return { ok: false, message: 'Connexion impossible pour le moment. Réessayez dans un instant.' }; }
    if (r.status === 429) return { ok: false, message: 'Trop de tentatives. Réessayez un peu plus tard.' };
    if (!r.ok || !d || !d.ok) return { ok: false, message: (d && d.error) || 'L\'inscription n\'a pas abouti. Réessayez dans un instant.' };
    ecrire(CLE.inscrit, '1');
    if (d.emailSent) return { ok: true, message: 'C\'est fait : votre code personnel arrive par e-mail dans quelques minutes. Saisissez-le dans le panier.' };
    if (d.already) return { ok: true, message: 'Vous êtes déjà inscrit·e : votre code vous a été envoyé par e-mail lors de votre inscription.' };
    ecrire(CLE.inscrit, null);
    return { ok: false, message: 'Votre inscription est notée, mais le code n\'a pas pu être envoyé pour le moment. Réessayez plus tard ou écrivez-nous à contact@knitly.fr.' };
  }
  const inscrit = () => lire(CLE.inscrit, '') === '1';

  // ---- alerte de retour en stock : passe par la fonction « contact » existante,
  // inchangée. La demande arrive dans la boîte du studio (CONTACT_INBOX), avec
  // l'adresse de la personne en « répondre à ». Aucune inscription à la newsletter.
  async function prevenir(email, piege, colorisId, format) {
    email = String(email || '').trim();
    if (!EMAIL_RE.test(email)) return { ok: false, message: 'Cette adresse e-mail ne semble pas valide.' };
    const c = trouver(colorisId), f = FORMATS[format];
    const article = f ? c.nom + ', ' + f.nom : c.nom;   // sans longueur : le coloris, en 40 ou 80 cm
    let r, d = null;
    try {
      r = await fetch('/.netlify/functions/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email, website: piege || '',
          subject: 'Alerte retour en stock : ' + article,
          message: 'Demande envoyée depuis la page produit.\n\nArticle : ' + article + ' (' + (f ? idArticle(c.id, format) : c.id + ', 40 ou 80 cm') + ')\n'
            + 'Adresse à prévenir : ' + email + '\n\nPromesse affichée au client : un seul e-mail, à l\'arrivée de cet article. '
            + 'Répondez à ce message pour lui écrire directement.',
        }),
      });
      d = await r.json().catch(() => null);
    } catch (e) { return { ok: false, message: 'Connexion impossible pour le moment. Réessayez dans un instant.' }; }
    if (r.status === 429) return { ok: false, message: 'Trop de demandes. Réessayez un peu plus tard.' };
    if (r.ok && d && d.sent) return { ok: true, message: 'C\'est noté : nous vous écrirons à ' + email + ' dès que ' + article + ' sera disponible.' };
    if (r.status === 400 && d && /mail/i.test(d.error || '')) return { ok: false, message: 'Cette adresse e-mail ne semble pas valide.' };
    return { ok: false, message: 'La demande n\'a pas pu être envoyée. Écrivez-nous à contact@knitly.fr en précisant ' + article + ', nous vous préviendrons.' };
  }

  // ---- stock en direct : la fonction « stock » le recalcule depuis les paiements
  // Stripe confirmés. Si elle répond, ses chiffres remplacent ceux de COLORIS
  // (valeurs de secours) ; le panier est ramené au stock et les pages se
  // redessinent (événement « knitly:stock »). Sinon, rien ne change ici : le
  // serveur de paiement revérifie de toute façon le stock avant tout débit.
  let stockDirect = null;
  function chargerStock() {
    if (stockDirect || typeof fetch === 'undefined') return stockDirect;
    stockDirect = (async () => {
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const minuteur = setTimeout(() => { if (ctrl) ctrl.abort(); }, 4000);
        const r = await fetch('/.netlify/functions/stock', { signal: ctrl ? ctrl.signal : undefined });
        clearTimeout(minuteur);
        const d = r.ok ? await r.json() : null;
        if (!d || d.source !== 'stripe' || !d.stock) return false;
        let change = false;
        for (const c of COLORIS) for (const f of Object.keys(FORMATS)) {
          const n = d.stock[idArticle(c.id, f)];
          if (Number.isInteger(n) && n >= 0 && c.stock[f] !== n) { c.stock[f] = n; change = true; }
        }
        if (change) { const retires = nettoyer(); g.dispatchEvent(new CustomEvent('knitly:stock', { detail: { retires } })); }
        return true;
      } catch (e) { return false; }
    })();
    return stockDirect;
  }

  // ---- barre : lien panier avec le nombre d'articles
  function majCompteur() {
    if (typeof document === 'undefined') return;
    const n = lignes().reduce((s, x) => s + x.qty, 0);
    for (const a of document.querySelectorAll('[data-panier]')) {
      a.hidden = !n && a.dataset.panier !== 'toujours';
      const b = a.querySelector('.nb'); if (b) b.textContent = n;
      a.setAttribute('aria-label', 'Panier, ' + n + ' article' + (n > 1 ? 's' : ''));
    }
    document.documentElement.classList.toggle('a-panier', n > 0);
  }
  // ---- notes de version de test (même interrupteur que la maquette)
  function notes() {
    const nb = document.getElementById('notes'); if (!nb) return;
    const regler = (on) => { document.body.classList.toggle('sans-notes', !on); nb.textContent = on ? 'Masquer les notes' : 'Afficher les notes'; nb.setAttribute('aria-pressed', String(on)); try { localStorage.setItem('knitly-notes', on ? '1' : '0'); } catch (e) {} };
    nb.addEventListener('click', () => regler(document.body.classList.contains('sans-notes')));
    try { if (localStorage.getItem('knitly-notes') === '0') regler(false); } catch (e) {}
  }
  const echapper = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  g.KNITLY = { COLORIS, FORMATS, CLE, CODE_RE, EMAIL_RE, euros, trouver, fichier, dispo, libre, idArticle, lireArticle, lignes, nettoyer, quantite, ajouter, changerQuantite, retirer, remplacer, vider, estDuo, code, poserCode, totaux, partenaire, codePartenaire, montantRond, finPartenaire, effetCode, inscrire, inscrit, prevenir, majCompteur, echapper, lire, ecrire, chargerStock };
  if (typeof document !== 'undefined') {
    const go = () => { majCompteur(); notes(); chargerStock(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
    g.addEventListener('storage', (e) => { if (e.key === CLE.panier) { majCompteur(); g.dispatchEvent(new CustomEvent('knitly:panier')); } });
  }
})(window);
