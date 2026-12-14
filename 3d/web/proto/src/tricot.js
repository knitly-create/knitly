// Pochette animée : positions de la simulation validée (interpolées entre images), normales, épaisseur réelle du tricot,
// lisière roulée de la fente (même construction que les rendus Cycles), matière V3d.
import * as THREE from 'three';

// repère Blender (cm, z vers le haut) -> Three (m, y vers le haut) : (x, y, z) -> (x, z, -y) / 100
export class Pochette {
  constructor(sc, topo, ecrase, Q) {
    this.sc = sc; this.Q = Q; this.NV = sc.sommets; this.NF = sc.images;
    this.tri = topo.tri; this.triSim = topo.tri_sim; this.rvSim = topo.rv_sim; this.relief = topo.relief;
    this.ecrase = ecrase; this.nr = this.rvSim.length; this.uvR = topo.uv;
    this.sim = new Float32Array(this.NV * 3); this.nSim = new Float32Array(this.NV * 3);
    this.dec = new Float32Array(this.NV);          // épaisseur (m) appliquée le long de la normale
    this.rel = new Float32Array(this.NV);          // relief local (0..1) : intensité de la carte de normales
    const T = sc.tricot;
    this.epaisseur = T.hauteur_moy * T.relief_cm * 0.01;
    // deux surfaces : l'endroit (déplacé de la hauteur moyenne des mailles, comme le relief Cycles) et l'envers (surface simulée)
    const g = (decal) => {
      const geo = new THREE.BufferGeometry();
      geo.setIndex(new THREE.BufferAttribute(this.tri, 1));
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.nr * 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nr * 3), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv', new THREE.BufferAttribute(topo.uv, 2));
      geo.setAttribute('aRelief', new THREE.BufferAttribute(new Float32Array(this.nr), 1).setUsage(THREE.DynamicDrawUsage));
      geo.userData.decal = decal;
      return geo;
    };
    this.geoEndroit = g(true); this.geoEnvers = g(false);
    // lisière : boucles de bord (ordre de insertion.cordons) et faces voisines de chaque sommet
    this.boucles = []; let o = 0, of = 0;
    for (const n of topo.bord_n) {
      const v = [], fa = [];
      for (let k = 0; k < n; k++) {
        v.push(topo.bord_v[o + k]); const c = topo.bord_f[of]; of++;
        const fs = []; for (let j = 0; j < c; j++) { fs.push(Array.from(topo.bord_f.subarray(of, of + 4))); of += 4; }
        fa.push(fs);
      }
      o += n; this.boucles.push({ v, fa });
    }
    const C = T.cordon;
    // rd : le relief Cycles (déplacement de 0,35 x la hauteur des mailles) épaissit le cordon roulé ; ici le relief n'est qu'en normales
    this.cord = { r: C.rayon_cm * 0.01, rd: T.hauteur_moy * T.relief_cm * C.relief * 0.01, na: C.segments, sub: C.sous_division, tw: T.tuile_cm[0], th: T.tuile_cm[1] };
    this.geoCordons = this.boucles.map(b => this._geoCordon(b.v.length * this.cord.sub));
    // relief réel des mailles (comme le déplacement Cycles) : positions, normales et relief de la simulation dans deux
    // textures relues par le processeur graphique, qui subdivise chaque triangle et le déplace selon la hauteur des fils
    this.texW = 128; const th = Math.ceil(this.NV / this.texW);
    const tx = () => { const t = new THREE.DataTexture(new Float32Array(this.texW * th * 4), this.texW, th, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; };
    this.tPos = tx(); this.tNrm = tx();
    this.t = -1;
  }

  // Maillage subdivisé du relief : un « carreau » de n x n petits triangles par triangle de la simulation, dessiné en
  // instances (un niveau de détail par distance de la caméra ; seuls les triangles dans le champ sont envoyés).
  geoRelief() {
    const nt = this.tri.length / 3, I = new Float32Array(nt * 3), U = new Float32Array(nt * 6);
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
      const r = this.tri[t * 3 + k]; I[t * 3 + k] = this.rvSim[r];
      U[t * 6 + k * 2] = this.uvR[r * 2]; U[t * 6 + k * 2 + 1] = this.uvR[r * 2 + 1];
    }
    this.rel3d = { nt, I, U, cI: new Float32Array(I.length), carreaux: {}, n: 0, vis: nt };
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('aI', new THREE.InstancedBufferAttribute(this.rel3d.cI, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aU01', new THREE.InstancedBufferAttribute(new Float32Array(nt * 4), 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aU2', new THREE.InstancedBufferAttribute(new Float32Array(nt * 2), 2).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    this.geoRel = geo;
    return geo;
  }

  _carreau(n) {
    if (this.rel3d.carreaux[n]) return this.rel3d.carreaux[n];
    const bary = [], idx = [], id = (i, j) => { let o = 0; for (let a = 0; a < i; a++) o += n + 1 - a; return o + j; };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) bary.push(i / n, j / n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      idx.push(id(i, j), id(i + 1, j), id(i, j + 1));
      if (j < n - i - 1) idx.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
    }
    const nv = bary.length / 2;
    return (this.rel3d.carreaux[n] = { bary: new Float32Array(bary), idx: nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), nv });
  }

  // n : subdivisions par arête ; frustum : THREE.Frustum de la caméra (null = tout). Renvoie le nombre de triangles dessinés.
  // nombre de grands triangles du relief dans le champ (même test que majRelief), sans rien écrire
  visiblesRelief(frustum) {
    const R = this.rel3d, P = this.sim, I = R.I, pl = frustum.planes, rad = 0.012;
    let k = 0;
    for (let t = 0; t < R.nt; t++) {
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
      let dedans = true;
      for (let q = 0; q < 6; q++) { const p = pl[q]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -rad) { dedans = false; break; } }
      if (dedans) k++;
    }
    return k;
  }
  get nbRelief() { return this.rel3d.nt; }
  majRelief(n, frustum) {
    const R = this.rel3d, geo = this.geoRel;
    if (n !== R.n) {
      const c = this._carreau(n);
      geo.setAttribute('aBary', new THREE.BufferAttribute(c.bary, 2));
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.nv * 3), 3));   // pour three.js ; la position vient des textures
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(c.nv * 3), 3));
      geo.setAttribute('tangent', new THREE.BufferAttribute(new Float32Array(c.nv * 4), 4));    // active le repère tangent calculé
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.nv * 2), 2));
      geo.setIndex(new THREE.BufferAttribute(c.idx, 1));
      R.n = n;
    }
    const P = this.sim, I = R.I, U = R.U, aI = geo.attributes.aI.array, a01 = geo.attributes.aU01.array, a2 = geo.attributes.aU2.array;
    const pl = frustum ? frustum.planes : null, rad = 0.012;
    let k = 0;
    for (let t = 0; t < R.nt; t++) {
      if (pl) {
        const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
        const x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
        let dedans = true;
        for (let q = 0; q < 6; q++) { const p = pl[q]; if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -rad) { dedans = false; break; } }
        if (!dedans) continue;
      }
      aI[k * 3] = I[t * 3]; aI[k * 3 + 1] = I[t * 3 + 1]; aI[k * 3 + 2] = I[t * 3 + 2];
      a01[k * 4] = U[t * 6]; a01[k * 4 + 1] = U[t * 6 + 1]; a01[k * 4 + 2] = U[t * 6 + 2]; a01[k * 4 + 3] = U[t * 6 + 3];
      a2[k * 2] = U[t * 6 + 4]; a2[k * 2 + 1] = U[t * 6 + 5];
      k++;
    }
    for (const nom of ['aI', 'aU01', 'aU2']) {
      const at = geo.attributes[nom]; at.clearUpdateRanges(); at.addUpdateRange(0, k * at.itemSize); at.needsUpdate = true;
    }
    geo.instanceCount = k; R.vis = k;
    return k * n * n;
  }

  _geoCordon(m) {
    const na = this.cord.na, nv = (m + 1) * (na + 1), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nv * 2), 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let k = 0; k < m; k++) for (let a = 0; a < na; a++) {
      const i0 = k * (na + 1) + a, i1 = (k + 1) * (na + 1) + a;
      idx.push(i0, i1, i1 + 1, i0, i1 + 1, i0 + 1);
    }
    geo.setIndex(idx); geo.userData.m = m; geo.userData.sens = 0;
    return geo;
  }

  // t : image (0 .. NF-1, réel). Renvoie vrai si la géométrie a changé.
  evaluer(t, dispo) {
    t = Math.max(0, Math.min(Math.min(this.NF, dispo) - 1, t));
    if (Math.abs(t - this.t) < 1e-4) return false;
    this.t = t;
    const NV = this.NV, Q = this.Q, sc = this.sc, S = sc.pas_cm, L = sc.origine_cm;
    const i0 = Math.floor(t), i1 = Math.min(i0 + 1, this.NF - 1), a = t - i0, b0 = i0 * NV * 3, b1 = i1 * NV * 3;
    const P = this.sim, N = this.nSim, E = this.ecrase, e0 = i0 * NV, e1 = i1 * NV;
    for (let v = 0; v < NV; v++) {
      const j = v * 3;
      const x = L[0] + S * (Q[b0 + j] + a * (Q[b1 + j] - Q[b0 + j]));
      const y = L[1] + S * (Q[b0 + j + 1] + a * (Q[b1 + j + 1] - Q[b0 + j + 1]));
      const z = L[2] + S * (Q[b0 + j + 2] + a * (Q[b1 + j + 2] - Q[b0 + j + 2]));
      P[j] = x * 0.01; P[j + 1] = z * 0.01; P[j + 2] = -y * 0.01;
      const ec = (E[e0 + v] + a * (E[e1 + v] - E[e0 + v])) / 255;
      const r = this.relief[v] / 255 * ec;
      this.rel[v] = r; this.dec[v] = this.epaisseur * r;
    }
    // normales lisses (somme des normales de faces pondérées par l'aire)
    N.fill(0); const T = this.triSim;
    for (let i = 0; i < T.length; i += 3) {
      const A = T[i] * 3, B = T[i + 1] * 3, C = T[i + 2] * 3;
      const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2];
      const vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      N[A] += nx; N[A + 1] += ny; N[A + 2] += nz; N[B] += nx; N[B + 1] += ny; N[B + 2] += nz; N[C] += nx; N[C + 1] += ny; N[C + 2] += nz;
    }
    for (let j = 0; j < NV * 3; j += 3) {
      const l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; N[j] /= l; N[j + 1] /= l; N[j + 2] /= l;
    }
    { // textures du relief réel : position + relief, normale
      const tp = this.tPos.image.data, tn = this.tNrm.image.data;
      for (let v = 0; v < NV; v++) {
        tp[v * 4] = P[v * 3]; tp[v * 4 + 1] = P[v * 3 + 1]; tp[v * 4 + 2] = P[v * 3 + 2]; tp[v * 4 + 3] = this.rel[v];
        tn[v * 4] = N[v * 3]; tn[v * 4 + 1] = N[v * 3 + 1]; tn[v * 4 + 2] = N[v * 3 + 2];
      }
      this.tPos.needsUpdate = true; this.tNrm.needsUpdate = true;
    }
    for (const geo of [this.geoEndroit, this.geoEnvers]) {
      const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, rl = geo.attributes.aRelief.array, decal = geo.userData.decal;
      for (let i = 0; i < this.nr; i++) {
        const s = this.rvSim[i], j = s * 3, k = i * 3, d = decal ? this.dec[s] : 0;
        pos[k] = P[j] + N[j] * d; pos[k + 1] = P[j + 1] + N[j + 1] * d; pos[k + 2] = P[j + 2] + N[j + 2] * d;
        nor[k] = N[j]; nor[k + 1] = N[j + 1]; nor[k + 2] = N[j + 2]; rl[i] = this.rel[s];
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.attributes.aRelief.needsUpdate = true;
    }
    this.boucles.forEach((b, i) => this._cordon(b, this.geoCordons[i]));
    return true;
  }

  // lisière roulée (port de insertion.cordons) : bord lissé, normales orientées de façon continue, cordon recentré quand le bord se relève
  _cordon(boucle, geo) {
    const P = this.sim, N = this.nSim, n = boucle.v.length, { r, rd, na, sub, tw, th } = this.cord;
    let p = [], nn = [], inn = [];
    for (let k = 0; k < n; k++) {
      const s = boucle.v[k] * 3, c = new THREE.Vector3();
      for (const f of boucle.fa[k]) { for (const q of f) c.add(new THREE.Vector3(P[q * 3], P[q * 3 + 1], P[q * 3 + 2])); }
      c.multiplyScalar(1 / (4 * boucle.fa[k].length));
      const pk = new THREE.Vector3(P[s], P[s + 1], P[s + 2]);
      p.push(pk); nn.push(new THREE.Vector3(N[s], N[s + 1], N[s + 2])); inn.push(c.sub(pk));
    }
    const lisse = (a, w) => a.map((x, k) => x.clone().multiplyScalar(0.5).addScaledVector(a[(k - 1 + n) % n], 0.25).addScaledVector(a[(k + 1) % n], 0.25));
    for (let i = 0; i < 6; i++) p = lisse(p);
    for (let k = 1; k < n; k++) if (nn[k].dot(nn[k - 1]) < 0) nn[k].negate();
    for (let i = 0; i < 4; i++) { nn = lisse(nn).map(x => x.normalize()); inn = lisse(inn); }
    const Qp = [], NQ = [], IQ = [];
    for (let k = 0; k < n; k++) {
      const p0 = p[(k - 1 + n) % n], p1 = p[k], p2 = p[(k + 1) % n], p3 = p[(k + 2) % n];
      for (let m = 0; m < sub; m++) {
        const t = m / sub, t2 = t * t, t3 = t2 * t;
        Qp.push(new THREE.Vector3(
          0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
          0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3)));
        NQ.push(nn[k].clone().multiplyScalar(1 - t).addScaledVector(nn[(k + 1) % n], t).normalize());
        IQ.push(inn[k].clone().multiplyScalar(1 - t).addScaledVector(inn[(k + 1) % n], t));
      }
    }
    const m = Qp.length, pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array;
    const tg = new THREE.Vector3(), a1 = new THREE.Vector3(), bb = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
    // Repère de chaque anneau : normale du tissu projetée (a1) et binormale bb = tg x a1, toujours direct. Là où la normale
    // devient presque parallèle au bord (pli serré au pincement), a1 est repris de l'anneau précédent ; on garde a1 continu
    // en tournant le repère d'un demi-tour (jamais en retournant bb seul : un repère miroir raccorde les anneaux à l'envers
    // et le tube se vrille en ruban plat).
    const reperes = []; let vote = 0, prevA = null;
    for (let k = 0; k < m; k++) {
      tg.subVectors(Qp[(k + 1) % m], Qp[(k - 1 + m) % m]).normalize();
      a1.copy(NQ[k]).addScaledVector(tg, -NQ[k].dot(tg));
      if (prevA && a1.lengthSq() < 0.09) a1.copy(prevA).addScaledVector(tg, -prevA.dot(tg));
      a1.normalize();
      if (prevA && a1.dot(prevA) < 0) a1.negate();
      bb.crossVectors(tg, a1).normalize();
      prevA = a1.clone(); vote += bb.dot(IQ[k]) >= 0 ? 1 : -1;
      reperes.push([prevA, bb.clone()]);
    }
    const sg = vote >= 0 ? 1 : -1;                          // côté intérieur du tissu, décidé sur toute la boucle
    let acc = 0; const circ = 2 * Math.PI * (r * 100) / tw;
    for (let k = 0; k <= m; k++) {
      const kk = k % m, [a2, b2] = reperes[kk];
      if (k) acc += Qp[kk].distanceTo(Qp[k - 1]);
      const up = Math.min(1, Math.max(0, Math.abs(a2.y) * 1.6 - 0.3)), rk = r * (1 + 0.15 * (1 - up)) + rd;
      c.copy(Qp[kk]).addScaledVector(a2, r * 0.8 * up).addScaledVector(b2, sg * r * 0.3);
      for (let a = 0; a <= na; a++) {
        const th_ = 2 * Math.PI * a / na, i = k * (na + 1) + a;
        // sens de rotation fixe autour du bord (b2 = tg x a2) : les faces restent tournées vers l'extérieur quel que soit le côté
        // intérieur sg, qui peut changer d'une image à l'autre (sinon on voit la paroi du fond du tube, qui passe sous le téléphone)
        d.copy(b2).multiplyScalar(Math.cos(th_)).addScaledVector(a2, Math.sin(th_));
        pos[i * 3] = c.x + rk * d.x; pos[i * 3 + 1] = c.y + rk * d.y; pos[i * 3 + 2] = c.z + rk * d.z;
        nor[i * 3] = d.x; nor[i * 3 + 1] = d.y; nor[i * 3 + 2] = d.z;
        uv[i * 2] = a / na * circ; uv[i * 2 + 1] = acc * 100 / th;
      }
    }
    // sens des faces : avec d = b2 cos + a2 sin et b2 = tg x a2, le triangle (k,a) (k+1,a) (k+1,a+1) a pour normale tg x d' = d,
    // toujours vers l'extérieur : aucun retournement d'indices (un test sur un seul triangle se trompait sur la boucle arrière)
    geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
    geo.computeBoundingSphere();
  }
}

// ------------------------------------------------------------------ matière tricot V3d (cartes cuites depuis Blender)
// Recalage sur l'image clé Cycles (vue héros, image 96, mesures par zones) : sans le déplacement réel ni la diffusion
// rouge sous la surface, le tricot temps réel sortait plus clair et moins saturé (vert/bleu trop hauts). On creuse les
// mailles (occlusion cuite accentuée + cavité tirée du relief), on retire du vert et du bleu à l'albédo, et le reflet
// satiné / le lustre sont un peu réduits (le Fresnel de Schlick et le lustre « Charlie » de three.js sont plus forts).
// L'envers (intérieur du tube) ne voit presque que l'autre couche : dans Cycles il reste sombre ; occEnvers l'assombrit d'autant.
// recalage 2 (relief réel + occlusion GTAO + sol dans la carte d'environnement) : creux cuits réduits de moitié (le relief
// et la GTAO assombrissent déjà les trous : en gros plan sous la pointe du V, 5e centile de luminance 58 contre 60 dans
// Cycles, au lieu de 47) ; albédo -4 %, vert et bleu réduits (vue héros 96 : écart 42 au lieu de 46 sur les trois zones)
export const RECAL = { mult: [1.0, 0.3, 0.55], alb: 0.96, aoPow: 2.0, cav: 0.3, cavBas: 0.5, spec: 0.5, lustre: 0.3, occEnvers: 0.2 };
// Principled Cycles -> MeshPhysicalMaterial : albédo cuit x teinte ed3574, normales des mailles, occlusion des creux,
// lustre (sheen) du fil, reflet satiné ; l'envers est mat et un peu plus sombre (comme le rendu Cycles).
export function matiereTricot(T, tex, opts) {
  const tl = new THREE.Color().setRGB(T.teinte[0], T.teinte[1], T.teinte[2], THREE.LinearSRGBColorSpace);
  const st = new THREE.Color().setRGB(T.lustre_teinte[0], T.lustre_teinte[1], T.lustre_teinte[2], THREE.LinearSRGBColorSpace);
  const envers = !!opts.envers;
  const m = new THREE.MeshPhysicalMaterial({
    color: tl, roughness: envers ? 1.0 : T.rugosite, metalness: 0,
    normalMap: tex.normale, normalScale: new THREE.Vector2(1, 1),
    sheen: envers ? T.envers.lustre : RECAL.lustre, sheenColor: st, sheenRoughness: T.lustre_rugosite,
    specularIntensity: envers ? 0 : RECAL.spec, ior: 1.5,
    side: envers ? THREE.BackSide : THREE.FrontSide,
  });
  const u = {
    tDonnees: { value: tex.donnees }, uAlb: { value: T.albedo_echelle * RECAL.alb * (envers ? T.envers.teinte : 1) },
    uAo: { value: 1.0 }, uReliefFixe: { value: opts.relief ?? -1 }, uOmbreCle: opts.ombre, uDiffusion: { value: T.diffusion }, uSat: { value: 1.0 }, uMult: { value: new THREE.Vector3(...RECAL.mult) }, uAoPow: { value: RECAL.aoPow }, uCav: { value: RECAL.cav }, uCavBas: { value: RECAL.cavBas }, uOccEnv: { value: envers ? RECAL.occEnvers : 1.0 },
  };
  const R3 = opts.relief3d;     // surface de l'endroit réellement déplacée (maillage subdivisé, voir Pochette.geoRelief)
  const C3 = opts.cordon3d;     // cordon de lisière : déplacé autour du relief moyen déjà compté dans son rayon
  if (R3) Object.assign(u, { tPos: { value: R3.poche.tPos }, tNrm: { value: R3.poche.tNrm }, uReliefM: { value: T.relief_cm * 0.01 }, uLod: { value: 6.0 }, uPhong: { value: 0.75 } });
  if (C3) Object.assign(u, { uReliefM: { value: T.relief_cm * 0.01 * T.cordon.relief }, uHMoy: { value: T.hauteur_moy }, uLod: { value: 5.0 }, uDepl: { value: 1.0 } });
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRelief;\nvarying float vRel;\nuniform float uReliefFixe;' + (R3 ? VS_RELIEF(R3.poche.texW) : '') + (C3 ? VS_CORDON : ''));
    if (R3) sh.vertexShader = sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'kCalc();\nvec3 objectNormal = kN;\n#ifdef USE_TANGENT\nvec3 objectTangent = kT;\n#endif\n#ifdef USE_NORMALMAP\nvNormalMapUv = kUV;\n#endif')
      .replace('#include <normal_vertex>', 'vNormal = normalize( transformedNormal );\n#ifdef USE_TANGENT\nvTangent = normalize( transformedTangent );\nvBitangent = normalize( cross( vNormal, vTangent ) * kTw );\n#endif')
      .replace('#include <begin_vertex>', 'vec3 transformed = kP;\nvRel = kR;');
    else sh.vertexShader = sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRel = uReliefFixe >= 0.0 ? uReliefFixe : aRelief;' + (C3 ? '\ntransformed += normal * ( ( textureLod( tDonnees, uv, uLod ).b - uHMoy ) * uReliefM * uDepl );' : ''));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRel;\nuniform sampler2D tDonnees;\nuniform float uAlb, uAo, uDiffusion, uSat;\nuniform vec3 uMult;\nuniform float uAoPow, uCav, uCavBas, uOccEnv;\nuniform float uOmbreCle;\nvec3 kDon;')
      .replace('#include <map_fragment>', `kDon = texture2D( tDonnees, vNormalMapUv ).rgb;
        diffuseColor.rgb *= kDon.r * uAlb;
        // diffusion sous la surface (Cycles 0,35, rayon rouge) : le fil rose s'éclaire dans les creux plutôt que de s'y éteindre
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.06, 0.98, 1.0 ), uDiffusion );
        { float l = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); diffuseColor.rgb = max( vec3( 0.0 ), l + ( diffuseColor.rgb - l ) * uSat ) * uMult; }`)
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * max( vRel, 0.0 );')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        // creux des mailles : occlusion cuite (accentuée) et cavité tirée du relief (le déplacement réel de Cycles s'y ombre lui-même)
        float kCav = mix( 1.0, smoothstep( uCavBas, 0.92, kDon.b ), uCav * max( vRel, 0.0 ) );
        float kAo = mix( 1.0, mix( 1.0, pow( kDon.g, uAoPow ), max( vRel, 0.0 ) ), uAo ) * kCav * uOccEnv;
        reflectedLight.indirectDiffuse *= kAo; reflectedLight.indirectSpecular *= kAo;` + OMBRE_CLE);
  };
  m.customProgramCacheKey = () => 'tricot' + (envers ? 'E' : 'D') + (R3 ? 'R' : '') + (C3 ? 'C' : '');
  return m;
}

// relief réel : chaque sommet du carreau (coordonnées barycentriques aBary) est placé dans le triangle de la simulation
// (indices aI, positions et normales lues dans tPos/tNrm), arrondi (tessellation de Phong, proche de la subdivision lisse
// de Cycles), puis poussé le long de la normale de hauteur(uv) x relief (même déplacement que le nœud Displacement Cycles,
// hauteur filtrée à l'échelle des petits triangles). Le repère tangent vient des UV du triangle (carte de normales).
const VS_RELIEF = (W) => `
attribute vec2 aBary; attribute vec3 aI; attribute vec4 aU01; attribute vec2 aU2;
uniform highp sampler2D tPos; uniform highp sampler2D tNrm; uniform sampler2D tDonnees;
uniform float uReliefM, uLod, uPhong;
vec3 kP, kN, kT; float kTw, kR; vec2 kUV;
ivec2 kPx( float i ) { int k = int( i + 0.5 ); return ivec2( k % ${W}, k / ${W} ); }
void kCalc() {
  vec4 p0 = texelFetch( tPos, kPx( aI.x ), 0 ), p1 = texelFetch( tPos, kPx( aI.y ), 0 ), p2 = texelFetch( tPos, kPx( aI.z ), 0 );
  vec3 n0 = texelFetch( tNrm, kPx( aI.x ), 0 ).xyz, n1 = texelFetch( tNrm, kPx( aI.y ), 0 ).xyz, n2 = texelFetch( tNrm, kPx( aI.z ), 0 ).xyz;
  float b1 = aBary.x, b2 = aBary.y, b0 = 1.0 - b1 - b2;
  vec3 p = b0 * p0.xyz + b1 * p1.xyz + b2 * p2.xyz;
  vec3 q = b0 * ( p - dot( p - p0.xyz, n0 ) * n0 ) + b1 * ( p - dot( p - p1.xyz, n1 ) * n1 ) + b2 * ( p - dot( p - p2.xyz, n2 ) * n2 );
  p = mix( p, q, uPhong );
  vec3 n = normalize( b0 * n0 + b1 * n1 + b2 * n2 );
  vec2 u0 = aU01.xy, u1 = aU01.zw, u2 = aU2;
  kUV = b0 * u0 + b1 * u1 + b2 * u2;
  kR = b0 * p0.w + b1 * p1.w + b2 * p2.w;
  kP = p + n * ( textureLod( tDonnees, kUV, uLod ).b * uReliefM * kR );
  kN = n;
  vec3 e1 = p1.xyz - p0.xyz, e2 = p2.xyz - p0.xyz; vec2 d1 = u1 - u0, d2 = u2 - u0;
  float det = d1.x * d2.y - d2.x * d1.y, s = abs( det ) < 1e-12 ? 1.0 : 1.0 / det;
  vec3 Tg = ( e1 * d2.y - e2 * d1.y ) * s, Bg = ( e2 * d1.x - e1 * d2.x ) * s;
  Tg = Tg - n * dot( n, Tg ); kT = dot( Tg, Tg ) > 1e-20 ? normalize( Tg ) : normalize( cross( n, vec3( 0.0, 0.0, 1.0 ) ) );
  kTw = dot( cross( n, kT ), Bg ) < 0.0 ? - 1.0 : 1.0;
}
`;
const VS_CORDON = `
uniform sampler2D tDonnees; uniform float uReliefM, uHMoy, uLod, uDepl;
`;

// ombre de la boîte à lumière principale : la lumière directionnelle d'intensité nulle ne sert qu'à calculer l'ombre ;
// on atténue la part de l'éclairage du studio qui vient de cette boîte (uOmbreCle)
export const OMBRE_CLE = `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  {
    DirectionalLightShadow dls = directionalLightShadows[ 0 ];
    float sk = getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, 1.0, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] );
    reflectedLight.indirectDiffuse *= mix( 1.0, sk, uOmbreCle );
    reflectedLight.indirectSpecular *= mix( 1.0, sk, uOmbreCle * 0.6 );
  }
  #endif`;

export function ajouterOmbreCle(m, uOmbre) {
  if (m.userData.ombreCle) return;   // matière partagée entre plusieurs maillages : une seule injection
  m.userData.ombreCle = true;
  const avant = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (avant) avant(sh, r);
    sh.uniforms.uOmbreCle = uOmbre;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uOmbreCle;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + OMBRE_CLE);
  };
  const k = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => k() + 'ombre';
  m.needsUpdate = true;
}
