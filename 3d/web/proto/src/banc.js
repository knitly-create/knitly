// Bancs d'essai sur l'appareil du visiteur.
// - Test rapide (~20 s) : parcours scripté au cran de rendu en cours, fluidité par séquence.
// - Banc complet (~7 min) : chaque cran de rendu (niveau + définition) est mesuré sur le même parcours, une capture est prise
//   à une vue fixe (même caméra, même image de l'animation, même lumière sur tous les appareils), le meilleur cran fluide
//   est retenu puis tenu 5 minutes d'affilée (stabilité, échauffement). Le rapport et les captures sont enregistrés dans
//   la base de l'artefact quand la page est ouverte dans claude.ai ; ailleurs le rapport se copie.
const ATTENTE = (ms) => new Promise((ok) => setTimeout(ok, ms));

// déroulé d'une séquence : le temps ne compte que pendant que la page est affichée (écran verrouillé = pause, pas de saut)
function sequence(duree, f) {
  return new Promise((ok) => {
    let ecoule = 0, prec = 0;
    const pas = (t) => {
      if (prec) ecoule += Math.min(1000, t - prec); prec = t;
      const u = Math.min(1, ecoule / duree); f(u, ecoule);
      if (u < 1) requestAnimationFrame(pas); else ok();
    };
    requestAnimationFrame(pas);
  });
}
const lisse = (u) => u * u * (3 - 2 * u);
const TOUR = Math.PI * 2;
// au-delà d'une seconde entre deux images, c'est une interruption (écran verrouillé, onglet masqué), pas une mesure
function resumer(iv) {
  const v = iv.filter((x) => x <= 1000).sort((a, b) => a - b);
  if (!v.length) return { images: 0, ips: 0, mediane_ms: null, p95_ms: null, saccades: 0, interruptions: iv.length };   // moins d'une image par seconde
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  const moy = v.reduce((s, x) => s + x, 0) / v.length;
  return { images: v.length, ips: +(1000 / moy).toFixed(1), mediane_ms: +q(0.5).toFixed(1), p95_ms: +q(0.95).toFixed(1), saccades: v.filter((x) => x > 50).length, interruptions: iv.length - v.length };
}
// fluide = 60 images/s tenues : médiane d'une image par rafraîchissement, 95 % sous 25 ms, au plus 2 à-coups
export const fluide = (s) => !!s && s.images > 0 && s.mediane_ms <= 17.6 && s.p95_ms <= 25 && s.saccades <= 2;

// k : accès au prototype (caméra, animation, mesure des images, crans de rendu, captures)
export async function lancerBanc(k, sortie) {
  const segs = [], intervalles = k.intervalles;
  const etape = async (nom, duree, f) => {
    sortie(`Test en cours : ${nom}…`);
    intervalles.length = 0; k.continu(true);
    await sequence(duree, f);
    k.continu(false); segs.push({ nom, ...resumer(intervalles) });
  };
  const etat0 = k.sauver();
  k.preparer();
  await ATTENTE(300);
  // 1. insertion complète, vue d'ensemble, caméra fixe
  k.vue('ensemble'); await ATTENTE(600);
  await etape('insertion', 6000, (u) => k.t(lisse(u) * (k.nf - 1)));
  // 2. retour de l'insertion en tournant autour du produit (rotation pendant l'insertion)
  const th0 = k.rig.th;
  await etape('rotation pendant l’insertion', 6000, (u) => { k.t((1 - lisse(u)) * (k.nf - 1)); k.rig.th = th0 + u * TOUR; });
  // 3. gros plan sur les mailles, on tourne lentement (relief au plus fin)
  k.t(k.nf - 1); k.mailles(); await ATTENTE(900);
  const th1 = k.rig.th;
  await etape('zoom mailles', 4000, (u) => { k.rig.th = th1 + Math.sin(u * TOUR) * 0.5; });
  // 4. gros plan sur le bloc photo du téléphone au repos
  k.objectifs(); await ATTENTE(900);
  const th2 = k.rig.th;
  await etape('zoom objectifs', 4000, (u) => { k.rig.th = th2 + Math.sin(u * TOUR) * 0.6; });
  k.restaurer(etat0);
  return segs;
}

// ------------------------------------------------------------------ banc complet
export async function lancerBancComplet(k, info) {
  const D = k.court ? 0.3 : 1;                             // ?banc=court : version raccourcie (essais automatiques)
  const LONG = k.court ? 24000 : 300000;
  const crans = k.balayage();
  const parCran = 19500 * D, total = crans.length * parCran + LONG + 6000;
  let fait = 0;
  const avance = (ms, texte) => { fait += ms; info(texte, Math.min(1, fait / total), Math.max(0, total - fait)); };
  const etat0 = k.sauver();
  k.preparer();
  const res = { crans: [], captures: [], choix: null, long: null };
  const mesurer = async (nom, duree, f) => {
    k.intervalles.length = 0; k.continu(true);
    await sequence(duree, f);
    k.continu(false);
    return { nom, ...resumer(k.intervalles) };
  };
  const chauffer = async (duree) => { k.continu(true); await sequence(duree, () => {}); k.continu(false); };
  const capturer = async (vue, cran) => {
    try { const c = await k.capturer(vue); res.captures.push({ vue, cran: cran.id, ...c }); }
    catch (e) { res.captures.push({ vue, cran: cran.id, erreur: String(e && e.message || e) }); }
  };

  let lourds = 0;
  for (const [i, c] of crans.entries()) {
    // deux crans de suite sous 30 images/s : les suivants, plus lourds encore, ne sont pas essayés (temps gagné)
    if (lourds >= 2) { res.crans.push({ id: c.id, niveau: c.niveau, ratio: c.ratio, non_essaye: 'trop lourd' }); avance(parCran, `Cran ${i + 1} sur ${crans.length} : ${c.id} non essayé (trop lourd)`); continue; }
    avance(0, `Cran ${i + 1} sur ${crans.length} : ${c.id}`);
    k.appliquer(c);
    k.vue('ensemble'); k.t(0, true);
    await chauffer(1500 * D + 300);                         // compilation des shaders, relief, ombre : non mesuré
    const segs = [];
    segs.push(await mesurer('insertion', 5000 * D, (u) => k.t(lisse(u) * (k.nf - 1))));
    const th0 = k.rig.th;
    segs.push(await mesurer('rotation pendant l’insertion', 4000 * D, (u) => { k.t((1 - lisse(u)) * (k.nf - 1)); k.rig.th = th0 + u * TOUR; }));
    const cout = { insertion: k.cout ? k.cout('insertion') : null };
    // insertion vue de plus près (pochette entière dans le champ, relief fin partout) : le cas le plus lourd, que le
    // test prolongé avait révélé (iPhone 15 Pro, haut ×1,5 : 60 images/s sur les séquences, 25 pendant les 5 minutes)
    const d0 = k.rig.d; k.rig.d = d0 * 0.3; k.t(0, true); await chauffer(500 * D + 200);
    segs.push(await mesurer('insertion de près', 4000 * D, (u) => { k.t(lisse(u) * (k.nf - 1)); k.rig.th = th0 + TOUR + u * TOUR * 0.5; }));
    cout.pres = k.cout ? k.cout('insertion') : null;
    k.rig.d = d0;
    k.t(k.nf - 1); k.mailles(); await chauffer(700 * D + 200);
    const th1 = k.rig.th;
    segs.push(await mesurer('zoom mailles', 3000 * D, (u) => { k.rig.th = th1 + Math.sin(u * TOUR) * 0.5; }));
    cout.mailles = k.cout ? k.cout('mailles') : null;
    const r = { id: c.id, niveau: c.niveau, ratio: c.ratio, toile: k.toile(), memoire: k.memoire(), segments: segs, cout_ms: cout, fluide: segs.every(fluide) };
    // premier cran trop lourd : ce qui pèse dans le gros plan, pour savoir quoi alléger sans perdre la définition
    if (!r.fluide && !res.decomposition && k.decomposer) res.decomposition = { cran: c.id, ...k.decomposer() };
    res.crans.push(r);
    lourds = Math.min(...segs.map((x) => x.ips || 0)) < 30 ? lourds + 1 : 0;
    await capturer('heros', c);
    if (i === 0) { await capturer('mailles', c); await capturer('objectifs', c); }
    avance(parCran, `Cran ${i + 1} sur ${crans.length} mesuré : ${c.id}`);
  }
  // cran retenu : le plus beau qui reste fluide partout ; aucun ne l'est : le plus léger. Le coût mesuré image par image
  // (cout_ms) est relevé pour le réglage définitif (marge sous 16,7 ms), pas utilisé ici : la lecture d'un pixel ajoute
  // une attente propre à chaque navigateur. Le test prolongé de 5 minutes vérifie la tenue à la chaleur.
  let ib = 0; res.crans.forEach((r, i) => { if (r.fluide) ib = i; });
  res.choix = res.crans[ib].id;
  k.appliquer(crans[ib]);
  if (ib !== 0) { await capturer('mailles', crans[ib]); await capturer('objectifs', crans[ib]); }
  avance(3000, `Cran retenu : ${res.choix}. Test prolongé de ${Math.round(LONG / 60000) || 1} min…`);

  // test prolongé au cran retenu : insertion aller-retour, rotation continue, rapprochements réguliers sur le tricot
  k.vue('ensemble'); k.t(0, true); await chauffer(800);
  const th0 = k.rig.th, d0 = k.rig.d, tranches = [], PAS = k.court ? 6000 : 15000;
  let debut = 0, dernier = 0;
  k.intervalles.length = 0; k.continu(true);
  await sequence(LONG, (u, ms) => {
    const s = ms / 1000, tri = (x) => 1 - Math.abs((x % 2) - 1);
    k.t(lisse(tri(s / 8)) * (k.nf - 1));
    k.rig.th = th0 + (s / 24) * TOUR;
    const z = Math.max(0, Math.sin((s / 20) * TOUR));
    k.rig.d = d0 * (1 - 0.6 * z * z);
    if (ms - debut >= PAS || u >= 1) {
      const r = resumer(k.intervalles.splice(0));
      tranches.push({ debut_s: Math.round(debut / 1000), ...r });
      debut = ms;
    }
    if (ms - dernier >= 1000) { avance(ms - dernier, `Test prolongé au cran ${res.choix}`); dernier = ms; }
  });
  k.continu(false);
  const moy = (l) => l.length ? +(l.reduce((a, t) => a + t.ips, 0) / l.length).toFixed(1) : null;
  const n = Math.max(1, Math.round(60000 / PAS));
  res.long = {
    cran: res.choix, duree_s: Math.round(LONG / 1000), tranches,
    ips_premiere_minute: moy(tranches.slice(0, n)), ips_derniere_minute: moy(tranches.slice(-n)),
    saccades: tranches.reduce((a, t) => a + t.saccades, 0), interruptions: tranches.reduce((a, t) => a + t.interruptions, 0),
    limite_30: tranches.some((t) => t.mediane_ms >= 30 && t.mediane_ms <= 37),
  };
  k.restaurer(etat0);
  avance(total, 'Banc terminé');
  return res;
}

export function rapport(k, segs, ressenti) {
  const a = k.appareil || {}, n = k.niveau();
  return {
    type: 'test-rapide', date: new Date().toISOString(), prototype: 'insertion-3d-v3',
    niveau: n.nom, ratio_cran: n.ratio, raison_niveau: n.raison, journal: n.journal,
    gpu: a.gpu || '', ua: a.ua || '', tactile: !!a.tactile, dpr: a.dpr || 1, ecran: a.ecran || null, cadre: !!a.cadre,
    memoire_go: a.memoire, coeurs: a.coeurs, texture_max: a.maxTex,
    toile: [k.rendu.domElement.width, k.rendu.domElement.height], ratio: +k.rendu.getPixelRatio().toFixed(2),
    css: [k.rendu.domElement.clientWidth, k.rendu.domElement.clientHeight], memoire: k.memoire(),
    chargement: k.chargement, ressources: k.ressources(), segments: segs, ressenti,
  };
}

export function rapportComplet(k, res, ressenti) {
  const a = k.appareil || {}, n = k.niveau();
  return {
    type: 'banc-complet', date: new Date().toISOString(), prototype: 'insertion-3d-v3',
    gpu: a.gpu || '', ua: a.ua || '', tactile: !!a.tactile, dpr: a.dpr || 1, ecran: a.ecran || null, cadre: !!a.cadre,
    memoire_go: a.memoire, coeurs: a.coeurs, texture_max: a.maxTex,
    css: [k.rendu.domElement.clientWidth, k.rendu.domElement.clientHeight],
    depart: n.journal && n.journal[0] ? n.journal[0].texte : null, journal: n.journal,
    crans: res.crans, choix: res.choix, long: res.long, decomposition: res.decomposition || null,
    captures: res.captures.map((c) => ({ vue: c.vue, cran: c.cran, w: c.w || null, h: c.h || null, octets: c.blob ? c.blob.size : null, erreur: c.erreur || null })),
    chargement: k.chargement, ressources: k.ressources(), ressenti,
  };
}

export function texteRapport(r) {
  const l = [`Niveau ${r.niveau} · ${r.toile[0]}×${r.toile[1]} px (×${r.ratio})`];
  for (const s of r.segments) l.push(`${s.nom} : ${s.ips} images/s (médiane ${s.mediane_ms} ms, 95 % sous ${s.p95_ms} ms, ${s.saccades} saccades)`);
  if (r.chargement && r.chargement.complet_ms) l.push(`chargement : ${(r.chargement.premiere_ms / 1000).toFixed(1)} s avant la première image, ${(r.chargement.complet_ms / 1000).toFixed(1)} s en tout`);
  return l.join('\n');
}

export function texteComplet(r) {
  const l = [`Cran retenu : ${r.choix}`];
  for (const c of r.crans) {
    if (c.non_essaye) { l.push(`${c.id} : non essayé (les deux crans précédents étaient déjà sous 30 images/s)`); continue; }
    const pire = c.segments.reduce((m, s) => (s && (!m || s.ips < m.ips) ? s : m), null);
    l.push(`${c.id} (${c.toile[0]}×${c.toile[1]} px) : ${pire && pire.ips >= 1 ? pire.ips : 'moins d’1'} images/s au plus bas${c.fluide ? ', fluide' : ', insuffisant'}${c.cout_ms && c.cout_ms.mailles != null ? ` · image calculée en ${c.cout_ms.insertion} ms (insertion), ${c.cout_ms.pres} ms (de près), ${c.cout_ms.mailles} ms (gros plan)` : ''}`);
  }
  if (r.long) {
    const L = r.long;
    l.push(`Test de ${Math.round(L.duree_s / 60) || 1} min au cran ${L.cran} : ${L.ips_premiere_minute} images/s la 1re minute, ${L.ips_derniere_minute} la dernière, ${L.saccades} saccades${L.limite_30 ? ', limite à 30 images/s apparue (chaleur ou économie d’énergie)' : ''}${L.interruptions ? `, ${L.interruptions} interruption(s)` : ''}`);
  }
  const m = r.crans.find((c) => c.id === r.choix);
  if (m && m.memoire) l.push(`Mémoire graphique estimée au cran retenu : ${m.memoire.total_mo} Mo`);
  if (r.chargement && r.chargement.complet_ms) l.push(`Chargement : ${(r.chargement.premiere_ms / 1000).toFixed(1)} s avant la première image, ${(r.chargement.complet_ms / 1000).toFixed(1)} s en tout`);
  return l.join('\n');
}
