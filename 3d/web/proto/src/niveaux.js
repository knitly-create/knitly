// Niveaux de rendu selon l'appareil. La référence (V3d, relief réel, occlusion, ombre fine) n'est pas dégradée pour tous :
// chaque appareil reçoit le niveau le plus haut qu'il tient de façon fluide, choisi au démarrage puis corrigé en mesurant.
//   ultra : ordinateur avec carte graphique dédiée ou puce Apple M ; haute densité, relief très fin, ombre 2048, occlusion fine
//   haut  : ordinateur courant, téléphones récents ; relief fin, ombre 1024, occlusion
//   moyen : téléphones de milieu de gamme ; relief de près seulement, pas d'occlusion en espace écran, densité 1,5
//   bas   : appareils modestes ou rendu logiciel ; tricot à relief par la carte de normales (comme le premier prototype)
export const NIVEAUX = {
  ultra: { ordre: 3, ratioMax: 2, relief: true, rpx: 5, rmax: 8, ombre: 2048, ombreEch: 16, ao: true, aoEch: 16, msaa: 4 },
  haut: { ordre: 2, ratioMax: 2, relief: true, rpx: 7, rmax: 6, ombre: 1024, ombreEch: 16, ao: true, aoEch: 12, msaa: 4 },
  moyen: { ordre: 1, ratioMax: 1.5, relief: true, rpx: 10, rmax: 3, ombre: 1024, ombreEch: 8, ao: false, aoEch: 0, msaa: 4 },
  bas: { ordre: 0, ratioMax: 1, relief: false, rpx: 12, rmax: 1, ombre: 512, ombreEch: 6, ao: false, aoEch: 0, msaa: 0 },
};
export const ORDRE = ['bas', 'moyen', 'haut', 'ultra'];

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
  };
}

// premier choix, avant toute mesure ; la mesure au démarrage peut ensuite descendre d'un ou deux crans
export function choisirNiveau(a) {
  const g = a.gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(g)) return { niveau: 'bas', raison: 'rendu logiciel' };
  if (a.memoire && a.memoire <= 2) return { niveau: 'bas', raison: `${a.memoire} Go de mémoire` };
  if (a.tactile) {
    // iPhone / iPad : Safari ne donne que « Apple GPU » ; les puces récentes tiennent « haut », la mesure tranche
    if (/apple/.test(g)) return { niveau: 'haut', raison: 'puce Apple (mobile)' };
    const adreno = g.match(/adreno[^0-9]*(\d{3})/);
    if (adreno) return +adreno[1] >= 640 ? { niveau: 'haut', raison: 'Adreno ' + adreno[1] } : +adreno[1] >= 610 ? { niveau: 'moyen', raison: 'Adreno ' + adreno[1] } : { niveau: 'bas', raison: 'Adreno ' + adreno[1] };
    if (/mali-g7[1-9]|mali-g7\d\d|immortalis|xclipse/.test(g)) return { niveau: 'haut', raison: 'GPU mobile récent' };
    if (/mali|powervr|adreno/.test(g)) return { niveau: 'moyen', raison: 'GPU mobile' };
    return { niveau: a.memoire && a.memoire >= 6 ? 'haut' : 'moyen', raison: 'mobile, puce inconnue' };
  }
  if (/nvidia|geforce|rtx|quadro|radeon(?! graphics)|amd radeon rx|apple m\d|apple gpu/.test(g)) return { niveau: 'ultra', raison: 'carte graphique dédiée ou puce Apple M' };
  if (/intel|uhd|iris|radeon graphics|vega/.test(g)) return { niveau: 'haut', raison: 'graphique intégré' };
  return { niveau: 'haut', raison: 'ordinateur, puce inconnue' };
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
    return { n: v.length, mediane: q(0.5), p95: q(0.95), saccades: v.filter((x) => x > 50).length };
  }
  vider() { this.iv = []; this.derniere = 0; }
}
