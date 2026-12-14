// Niveaux de rendu selon l'appareil. La référence (V3d, relief réel, occlusion, ombre fine) n'est pas dégradée pour tous :
// chaque appareil reçoit le cran le plus haut qu'il tient de façon fluide, choisi au démarrage puis corrigé en mesurant.
//   ultra : relief très fin, ombre 2048, occlusion fine
//   haut  : relief fin, ombre 1024, occlusion
//   moyen : relief de près seulement, pas d'occlusion en espace écran
//   bas   : tricot à relief par la carte de normales (comme le premier prototype)
// La définition (pixels calculés par pixel d'écran) est l'autre moitié de la qualité : un téléphone à écran ×3 rendu
// à ×1 montre une image étirée trois fois dans chaque sens, donc floue, quel que soit le niveau.
export const NIVEAUX = {
// tris : plafond de triangles du relief. À mi-distance toute la pochette est dans le champ et le relief fin y montait à
// 430 000 triangles (iPhone 15 Pro, haut ×1,5 : 25 images/s pendant le test prolongé) ; au-delà du plafond on garde des
// carreaux un peu plus grands, la carte de normales porte le détail des mailles à cette distance.
  ultra: { ordre: 3, relief: true, rpx: 5, rmax: 8, tris: 500000, ombre: 2048, ombreEch: 16, ao: true, aoEch: 16, msaa: 4 },
  haut: { ordre: 2, relief: true, rpx: 7, rmax: 6, tris: 200000, ombre: 1024, ombreEch: 16, ao: true, aoEch: 12, msaa: 4 },
  moyen: { ordre: 1, relief: true, rpx: 10, rmax: 3, tris: 160000, ombre: 1024, ombreEch: 8, ao: false, aoEch: 0, msaa: 4 },
  bas: { ordre: 0, relief: false, rpx: 12, rmax: 1, tris: 0, ombre: 512, ombreEch: 6, ao: false, aoEch: 0, msaa: 4 },
};
export const ORDRE = ['bas', 'moyen', 'haut', 'ultra'];

// échelle des crans, du plus léger au plus beau : niveau + définition. La définition est plafonnée par la densité de
// l'écran (inutile de calculer plus de pixels qu'il n'en affiche) ; les crans devenus identiques sont fusionnés.
// rangés par coût mesuré sur iPhone 15 Pro. moyen ×2, haut ×1,5 et ×1,75 : crans intermédiaires ajoutés après les bancs
// (l'occlusion coûte 13 ms sur 20 en gros plan en haut ×1,75 : moyen ×2 donne la netteté sans elle)
const ECHELLE = [
  { niveau: 'bas', ratio: 1 }, { niveau: 'moyen', ratio: 1.5 }, { niveau: 'moyen', ratio: 2 }, { niveau: 'haut', ratio: 1.5 },
  { niveau: 'haut', ratio: 1.75 }, { niveau: 'haut', ratio: 2 }, { niveau: 'ultra', ratio: 2 }, { niveau: 'ultra', ratio: 2.5 },
  { niveau: 'ultra', ratio: 3 },
];
export function echelle(dpr) {
  const d = Math.max(1, dpr || 1), out = [];
  for (const c of ECHELLE) {
    const r = Math.min(c.ratio, d), id = `${c.niveau} ×${+r.toFixed(2)}`;
    if (out.some((x) => x.id === id)) continue;
    out.push({ niveau: c.niveau, ratio: r, id });
  }
  // écran ×1 (ordinateur) : cran du dessus calculé en ×2 puis réduit (suréchantillonnage). Banc sur GTX 1660 : 75 images/s
  // partout et 5 minutes sans faiblir ; mailles et bords des objectifs nettement moins crénelés qu'en ×1
  if (d < 2) out.push({ niveau: 'ultra', ratio: 2, id: 'ultra ×2 (suréchantillonné)' });
  return out;
}
// cran le plus haut qui ne dépasse ni le niveau ni la définition demandés
export function indiceCran(ech, niveau, ratio) {
  let k = 0;
  ech.forEach((c, i) => { if (NIVEAUX[c.niveau].ordre <= NIVEAUX[niveau].ordre && c.ratio <= ratio + 1e-6) k = i; });
  return k;
}

// lecture de l'appareil : puce graphique (quand le navigateur la donne), mémoire, cœurs, écran tactile
export function lireAppareil(gl) {
  let gpu = '';
  try { const x = gl.getExtension('WEBGL_debug_renderer_info'); gpu = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { gpu = ''; }
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  return {
    gpu: String(gpu || ''), memoire: nav.deviceMemory || null, coeurs: nav.hardwareConcurrency || null,
    tactile: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
    dpr: typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1,
    ecran: typeof screen !== 'undefined' ? [screen.width, screen.height] : null,
    maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), ua: nav.userAgent || '',
    cadre: (() => { try { return window.top !== window; } catch (e) { return true; } })(),
  };
}

// départ des iPhone récents, réglé d'après trois bancs sur iPhone 15 Pro (14 décembre 2026) : ultra ×3 à 10 images/s ;
// l'occlusion (niveaux haut et ultra) coûte jusqu'aux trois quarts de l'image et varie d'un banc à l'autre ; moyen ×2 :
// 60 images/s sur toutes les séquences (image calculée en 10-12 ms), 53-55 en moyenne pendant 5 minutes de manipulation
// sans arrêt, aucun à-coup, appareil froid ; captures presque identiques à l'ordinateur en ultra ×2
export const DEPART_IPHONE_RECENT = { niveau: 'moyen', ratio: 2 };

// premier choix, avant toute mesure : { niveau, ratio, raison } ; la mesure peut ensuite descendre d'un cran
export function choisirDepart(a) {
  const g = a.gpu.toLowerCase(), d = Math.max(1, a.dpr || 1);
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(g)) return { niveau: 'bas', ratio: 1, raison: 'rendu logiciel' };
  if (a.memoire && a.memoire <= 2) return { niveau: 'bas', ratio: 1, raison: `${a.memoire} Go de mémoire` };
  if (a.tactile) {
    // iPhone / iPad : Safari ne donne que « Apple GPU », sans le modèle. L'écran départage : 393 points de large et plus
    // en ×3 = iPhone 14 Pro et suivants (puces A16 et plus récentes)
    if (/apple/.test(g)) {
      const cote = a.ecran ? Math.min(a.ecran[0], a.ecran[1]) : 0;
      if (d >= 3 && cote >= 393) return { ...DEPART_IPHONE_RECENT, raison: 'iPhone récent (écran ×3, 393 points et plus)' };
      // sans mesure sur ces appareils : prudence tirée de l'iPhone 15 Pro (haut ×2 déjà trop lourd en gros plan)
      if (cote >= 744) return { niveau: 'moyen', ratio: 2, raison: 'iPad' };
      return { niveau: 'moyen', ratio: 1.5, raison: 'iPhone' };
    }
    const adreno = g.match(/adreno[^0-9]*(\d{3})/);
    if (adreno) {
      const n = +adreno[1];
      if (n >= 730) return { niveau: 'ultra', ratio: 2, raison: 'Adreno ' + n };
      if (n >= 640) return { niveau: 'haut', ratio: 2, raison: 'Adreno ' + n };
      if (n >= 610) return { niveau: 'moyen', ratio: 1.5, raison: 'Adreno ' + n };
      return { niveau: 'bas', ratio: 1, raison: 'Adreno ' + n };
    }
    if (/immortalis|xclipse|mali-g7[1-9]/.test(g)) return { niveau: 'haut', ratio: 2, raison: 'GPU mobile récent' };
    if (/mali|powervr|adreno/.test(g)) return { niveau: 'moyen', ratio: 1.5, raison: 'GPU mobile' };
    return a.memoire && a.memoire >= 6 ? { niveau: 'haut', ratio: 2, raison: 'mobile, puce inconnue' } : { niveau: 'moyen', ratio: 1.5, raison: 'mobile, puce inconnue' };
  }
  if (/nvidia|geforce|rtx|quadro|radeon(?! graphics)|amd radeon rx|apple m\d|apple gpu/.test(g)) return { niveau: 'ultra', ratio: 2, raison: 'carte graphique dédiée ou puce Apple M' };
  if (/intel|uhd|iris|radeon graphics|vega/.test(g)) return { niveau: 'haut', ratio: 2, raison: 'graphique intégré' };
  return { niveau: 'haut', ratio: 2, raison: 'ordinateur, puce inconnue' };
}

// mesure continue : médiane des intervalles entre images réellement rendues à la suite (pas les pauses quand rien ne bouge)
export class Mesure {
  constructor() { this.iv = []; this.derniere = 0; }
  image(t, rendue) {
    // deux images rendues à la suite : l'écart est le vrai coût d'une image, même très lent (un appareil à 3 images/s doit
    // pouvoir descendre de niveau) ; la mesure est vidée quand l'onglet est masqué ; au-delà de 5 s c'est une pause, pas une mesure
    if (rendue && this.derniere && t - this.derniere < 5000) { this.iv.push(t - this.derniere); if (this.iv.length > 240) this.iv.shift(); }
    this.derniere = rendue ? t : 0;
  }
  stats(n = 90) {
    const v = this.iv.slice(-n).sort((a, b) => a - b), duree = v.reduce((s, x) => s + x, 0);
    if (v.length < 20 && !(v.length >= 6 && duree > 2500)) return null;     // 20 images, ou 6 images lentes sur 2,5 s
    const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
    return { n: v.length, mediane: q(0.5), p95: q(0.95), saccades: v.filter((x) => x > 50).length, lentes: v.filter((x) => x > 20).length / v.length };
  }
  // images calées sur la limite de 30 images/s du navigateur : 33 ms presque toujours. Une puce simplement trop lente
  // à ce cran donne des écarts plus dispersés (iPhone 15 Pro en ultra ×2, gros plan : médiane 34 ms, 95 % sous 41 ms)
  static cale30(s) {
    return !!s && s.mediane >= 32 && s.mediane <= 35 && s.p95 <= 36.5;
  }
  vider() { this.iv = []; this.derniere = 0; }
}

// Décision de descente. Safari (WebKit) limite volontairement l'animation à 30 images/s dans trois cas : cadre intégré
// d'une autre origine que l'on n'a pas encore touché (le prototype dans claude.ai), mode économie d'énergie, téléphone
// chaud. Une image toutes les 33 ms n'y dit rien de la puce : avant le premier geste, on ne descend que sous 20 images/s ;
// après, si une descente ne rend pas l'animation plus rapide, c'était cette limite : on remonte et on garde la qualité.
export class Gouverneur {
  constructor() { this.interagi = false; this.essai = null; this.plafond = false; this.reverifie = false; this.journal = []; }
  noter(t, texte) { this.journal.push({ t: Math.round(t), texte }); if (this.journal.length > 40) this.journal.shift(); }
  // s : mesure au cran actuel ; renvoie 'descendre', 'remonter' (la descente n'a rien gagné) ou null
  decider(s, indice) {
    if (!s) return null;
    if (this.essai) {
      if (s.n < 20) return null;
      const e = this.essai; this.essai = null;
      if (Mesure.cale30(e) && Mesure.cale30(s)) { this.plafond = true; return 'remonter'; }
      // calé sur 33 ms au cran du dessus, 60 images/s ici : la limite du navigateur a pu se lever entre-temps (iPhone,
      // juste après le premier geste). Une seule fois, on remonte pour reprendre la mesure au cran du dessus.
      if (Mesure.cale30(e) && s.mediane <= 17.6 && !this.reverifie) { this.reverifie = true; return 'remonter'; }
      return null;
    }
    const limite = this.plafond || !this.interagi ? 50 : 25;      // ms : < 20 images/s avant le geste ou sous la limite, < 40 après
    if (s.mediane > limite && indice > 0) { this.essai = { mediane: s.mediane, p95: s.p95 }; return 'descendre'; }
    // médiane bonne mais une image sur quatre en retard (moins de 48 images/s tenues) : à-coups visibles, un cran plus bas
    if (this.interagi && !this.plafond && s.lentes > 0.25 && indice > 0) { this.essai = null; return 'descendre'; }
    return null;
  }
}
