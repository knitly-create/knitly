// Banc d'essai « Tester cet appareil » : parcours scripté (~25 s) sur le niveau de rendu en cours, mesures de fluidité par
// séquence, puis rapport. Dans la visionneuse claude.ai le rapport peut être enregistré (base de l'artefact, collection
// « rapports ») ; ailleurs il se copie. Rien n'est envoyé sans un clic du visiteur.
const ATTENTE = (ms) => new Promise((ok) => setTimeout(ok, ms));

function sequence(duree, f) {
  return new Promise((ok) => {
    const t0 = performance.now();
    const pas = () => { const u = Math.min(1, (performance.now() - t0) / duree); f(u); if (u < 1) requestAnimationFrame(pas); else ok(); };
    requestAnimationFrame(pas);
  });
}
const lisse = (u) => u * u * (3 - 2 * u);
function resumer(iv) {
  const v = iv.slice().sort((a, b) => a - b); if (!v.length) return null;
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  const moy = v.reduce((s, x) => s + x, 0) / v.length;
  return { images: v.length, ips: +(1000 / moy).toFixed(1), mediane_ms: +q(0.5).toFixed(1), p95_ms: +q(0.95).toFixed(1), saccades: v.filter((x) => x > 50).length };
}

// k : accès au prototype (caméra, animation, mesure des images)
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
  await etape('rotation pendant l’insertion', 6000, (u) => { k.t((1 - lisse(u)) * (k.nf - 1)); k.rig.th = th0 + u * Math.PI * 2; });
  // 3. gros plan sur les mailles, on tourne lentement (relief au plus fin)
  k.t(k.nf - 1); k.mailles(); await ATTENTE(900);
  const th1 = k.rig.th;
  await etape('zoom mailles', 4000, (u) => { k.rig.th = th1 + Math.sin(u * Math.PI * 2) * 0.5; });
  // 4. gros plan sur le bloc photo du téléphone au repos
  k.objectifs(); await ATTENTE(900);
  const th2 = k.rig.th;
  await etape('zoom objectifs', 4000, (u) => { k.rig.th = th2 + Math.sin(u * Math.PI * 2) * 0.6; });
  k.restaurer(etat0);
  return segs;
}

export function rapport(k, segs, ressenti) {
  const a = k.appareil || {};
  return {
    date: new Date().toISOString(), prototype: 'insertion-3d-v2',
    niveau: k.niveau().nom, raison_niveau: k.niveau().raison,
    gpu: a.gpu || '', ua: a.ua || '', tactile: !!a.tactile, dpr: a.dpr || 1, ecran: a.ecran || null,
    memoire_go: a.memoire, coeurs: a.coeurs, texture_max: a.maxTex,
    toile: [k.rendu.domElement.width, k.rendu.domElement.height], ratio: +k.rendu.getPixelRatio().toFixed(2),
    chargement: k.chargement, segments: segs, ressenti,
  };
}

export function texteRapport(r) {
  const l = [`Niveau ${r.niveau} · ${r.toile[0]}×${r.toile[1]} px`];
  for (const s of r.segments) l.push(`${s.nom} : ${s.ips} images/s (médiane ${s.mediane_ms} ms, 95 % sous ${s.p95_ms} ms, ${s.saccades} saccades)`);
  if (r.chargement && r.chargement.complet_ms) l.push(`chargement : ${(r.chargement.premiere_ms / 1000).toFixed(1)} s avant la première image, ${(r.chargement.complet_ms / 1000).toFixed(1)} s en tout`);
  return l.join('\n');
}
