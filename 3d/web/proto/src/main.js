// Prototype privé : insertion du téléphone dans la pochette Knitly (simulation Blender validée, rejouée dans Three.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
import { telecharger, conteneur, decoderMorceau } from './donnees.js';
import { Pochette, matiereTricot, ajouterOmbreCle } from './tricot.js';
import { NIVEAUX, ORDRE, lireAppareil, choisirNiveau, Mesure } from './niveaux.js';
import { lancerBanc, rapport, texteRapport } from './banc.js';

const Q_ = new URLSearchParams(location.search);
const TEST = Q_.has('test');                      // captures automatiques : pas d'amorti, taille fixe
const RELIEF_OK = Q_.get('relief') !== '0';        // relief réel des mailles (subdivision + déplacement), si le niveau le permet
let AO_OK = Q_.get('ao') !== '0';                   // occlusion ambiante en espace écran (contacts téléphone / tricot / sol)
const $ = (s) => document.querySelector(s);
const B = (x, y, z) => new THREE.Vector3(x * 0.01, z * 0.01, -y * 0.01);   // Blender cm -> Three m
const PHASES = [
  { f: 0, nom: 'La pochette', txt: 'Le téléphone arrive au-dessus de la fente en V.' },
  { f: 44, nom: 'Ouverture', txt: 'Les bords de la fente s’écartent ; le téléphone se présente.', cle: 96 },
  { f: 110, nom: 'Entrée', txt: 'Le bas du téléphone passe la fente ; le tricot épouse ses coins.', cle: 122 },
  { f: 140, nom: 'Glissement', txt: 'Il glisse entre les deux épaisseurs de tricot.', cle: 165 },
  { f: 205, nom: 'En place', txt: 'Le téléphone est au fond ; la fente se referme sur lui.', cle: 228 },
  { f: 262, nom: 'Repos', txt: 'Le tricot reprend sa forme ; l’appareil photo reste visible dans le V.', cle: 292 },
];
const TACTILE = matchMedia('(pointer: coarse)').matches;
const AIDE = {
  defile: TACTILE ? 'Faites défiler pour glisser le téléphone · glissez sur le côté pour tourner · pincez pour zoomer.'
    : 'Molette : insertion · glisser : tourner · Ctrl + molette ou pincer : zoom · clic droit : déplacer.',
  libre: TACTILE ? 'Exploration libre : un doigt pour tourner, deux pour zoomer et déplacer. La réglette règle l’insertion.'
    : 'Exploration libre : glisser pour tourner, molette pour zoomer, clic droit pour déplacer. La réglette règle l’insertion.',
};

// ------------------------------------------------------------------ rendu
const canvas = $('#scene');
// sans WebGL (navigateur ancien, accélération graphique coupée) : un message clair plutôt qu'un chargement bloqué
let rendu = null;
try { rendu = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST }); }
catch (e) {
  $('#charge h1').textContent = 'La 3D ne peut pas démarrer ici';
  $('#charge p').textContent = 'Ce navigateur n’a pas accès à WebGL (accélération graphique désactivée ou non prise en charge). Essayez avec Safari ou Chrome à jour, ou réactivez l’accélération matérielle.';
  $('#charge .jauge').hidden = true; $('#charge-txt').hidden = true;
}
// niveau de rendu : forcé par ?niveau=, sinon choisi d'après l'appareil (captures automatiques : ultra)
let appareil = null, NIV = NIVEAUX.haut, nomNiv = 'haut', raisonNiv = '';
const NIV_FORCE = NIVEAUX[Q_.get('niveau')] ? Q_.get('niveau') : (TEST ? 'ultra' : null);
if (rendu) {
  appareil = lireAppareil(rendu.getContext());
  // ?niveau= impose un niveau (pas de descente) ; ?depart= fixe seulement le niveau de départ (essai de la descente automatique)
  const dep = NIVEAUX[Q_.get('depart')] ? Q_.get('depart') : null;
  const c = NIV_FORCE ? { niveau: NIV_FORCE, raison: 'imposé' } : dep ? { niveau: dep, raison: 'départ imposé' } : choisirNiveau(appareil);
  nomNiv = c.niveau; raisonNiv = c.raison; NIV = NIVEAUX[nomNiv];
}
// rendu en virgule flottante (ombre VSM, chaîne HDR de l'occlusion) : WebGL2 + EXT_color_buffer_half_float ou _float ;
// sans eux (rare), ombre PCF douce et rendu direct
const FLOTTANT = !!rendu && (rendu.extensions.has('EXT_color_buffer_half_float') || rendu.extensions.has('EXT_color_buffer_float'));
if (!FLOTTANT) AO_OK = false;
let RELIEF3D = RELIEF_OK && NIV.relief, AO = AO_OK && NIV.ao;
if (rendu) {
  rendu.toneMapping = THREE.AgXToneMapping; rendu.toneMappingExposure = +(Q_.get('expo') || 1.0);
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = FLOTTANT ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap; rendu.shadowMap.autoUpdate = false;
}
let ratio = Math.min(window.devicePixelRatio || 1, NIV.ratioMax);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.004, 40);

// zone libre : entre la barre du haut et la légende du bas ; le produit y est centré (décalage optique de la caméra),
// aucune commande ne le recouvre au cadrage
const zone = { haut: 0, bas: 0, h: 1 };
function mesurerZone(h) {
  const hb = document.querySelector('.haut'), lg = document.querySelector('.legende');
  zone.h = h; zone.haut = hb ? Math.max(0, hb.getBoundingClientRect().bottom) + 8 : 0;
  // la légende est fixée au bas du viewport visible ; la toile, elle, a la hauteur du grand viewport
  const vis = window.innerHeight;
  zone.bas = lg ? Math.max(0, h - lg.getBoundingClientRect().top) + 8 - Math.max(0, h - vis) : 0;
  if (TEST && !Q_.has('zone')) { zone.haut = 0; zone.bas = 0; }      // captures de comparaison avec Cycles : plein cadre
}
function decalerCadre() {
  const w = rendu.domElement.clientWidth || 1, h = rendu.domElement.clientHeight || 1;
  const c = (zone.haut - zone.bas) / 2;            // centre de la zone libre par rapport au centre de l'écran
  if (Math.abs(c) < 0.5) camera.clearViewOffset(); else camera.setViewOffset(w, h, 0, -c, w, h);
}
function taille() {
  const w = TEST ? +(Q_.get('w') || 1600) : canvas.clientWidth, h = TEST ? +(Q_.get('h') || 1200) : canvas.clientHeight;
  if (TEST) { canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
  rendu.setPixelRatio(TEST ? 1 : ratio); rendu.setSize(w, h, false);
  camera.aspect = w / h; mesurerZone(h); regleFocale(); decalerCadre(); tailleChaine(); demande();
}

// ------------------------------------------------------------------ chaîne de rendu : scène hors écran (multiéchantillonnée),
// occlusion ambiante GTAO tirée de la profondeur (aucun rendu supplémentaire de la scène), puis tons AgX et sRGB.
// Dans Cycles, chaque contact (bord du tricot sur le téléphone, pochette sur le sol, plis) s'assombrit de lui-même ;
// le temps réel n'a que l'ombre de la boîte principale et l'occlusion cuite des mailles : GTAO ajoute ces contacts.
let chaine = null;
function installerChaine() {
  const w = rendu.domElement.width, h = rendu.domElement.height;
  const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
  const rtS = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: NIV.msaa, depthTexture: dt });
  const rtA = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  const ao = new GTAOPass(scene, camera, w, h, { depthTexture: dt });
  ao.updateGtaoMaterial({ radius: +(Q_.get('aor') || 0.02), distanceExponent: 1, thickness: 1, scale: 1, samples: NIV.aoEch || 16, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  ao.blendIntensity = +(Q_.get('aoi') || 1);
  ao.setSceneClipBox(new THREE.Box3(new THREE.Vector3(-0.12, -0.02, -0.06), new THREE.Vector3(0.12, 0.08, 0.46)));
  const sortie = new OutputPass(); sortie.renderToScreen = true;
  chaine = { rtS, rtA, ao, sortie, dt };
}
function tailleChaine() {
  if (!chaine) return;
  const w = rendu.domElement.width, h = rendu.domElement.height;
  chaine.rtS.setSize(w, h); chaine.rtA.setSize(w, h); chaine.ao.setSize(w, h);
}
function dessiner() {
  if (!chaine) { rendu.setRenderTarget(null); rendu.render(scene, camera); return; }
  rendu.setRenderTarget(chaine.rtS); rendu.render(scene, camera);
  chaine.ao.render(rendu, chaine.rtA, chaine.rtS);
  chaine.sortie.render(rendu, null, chaine.rtA);
}
let focaleMm = 52;
function regleFocale() {
  // la focale Blender règle le champ horizontal d'une image 4:3 ; on garde son champ vertical : un écran plus large voit
  // plus de côtés (rien n'est coupé en haut ni en bas), un écran en portrait est recadré par la vue (recul)
  const hfov = 2 * Math.atan(18 / focaleMm), v43 = 2 * Math.atan(Math.tan(hfov / 2) / (4 / 3));
  const v = TEST && camera.aspect >= 4 / 3 ? 2 * Math.atan(Math.tan(hfov / 2) / camera.aspect) : v43;
  camera.fov = THREE.MathUtils.radToDeg(v); camera.updateProjectionMatrix();
  if (camera.view && camera.view.enabled) camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------ studio (mêmes boîtes à lumière que les rendus Cycles, cuites en carte d'environnement)
function studio(st) {
  // point de prise de la carte : au centre du plateau, à hauteur du bloc photo couché (~1 cm du sol)
  const env = new THREE.Scene(), C = B(0, -18, 1.0);
  env.background = new THREE.Color().setRGB(...st.monde, THREE.LinearSRGBColorSpace);
  for (const l of st.lumieres) {
    const [sx, sy] = l.taille, A = sx * sy, Lum = l.puissance / (Math.PI * A);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(l.couleur[0] * Lum, l.couleur[1] * Lum, l.couleur[2] * Lum, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }));
    m.scale.set(sx * 0.01, sy * 0.01, 1); m.position.copy(B(...l.pos)).sub(C); m.lookAt(B(...l.cible).sub(C)); m.userData.boite = true; env.add(m);
  }
  // sol papier éclairé par les boîtes (même calcul que la matière du sol, sans l'ombre) : les reflets des bagues polies,
  // du verre et de l'aluminium voient le sol crème clair sous eux, comme dans Cycles (sans lui, elles reflétaient le gris du fond)
  if (Q_.get('envsol') !== '0') {
    const N = 96, R_ = 4.0, g = new THREE.PlaneGeometry(2 * R_, 2 * R_, N, N); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position, col = new Float32Array(P.count * 3), alb = st.sol_couleur, yS = st.sol_z_cm * 0.01;
    const L = st.lumieres, Lp = L.map((l) => B(...l.pos)), Ln = L.map((l) => B(...l.cible).sub(B(...l.pos)).normalize());
    const Lc = L.map((l) => (l.ouverture ? Math.cos(THREE.MathUtils.degToRad(l.ouverture / 2)) : -1)), q = new THREE.Vector3(), d = new THREE.Vector3();
    const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < P.count; i++) {
      // densité plus forte près du centre (le reflet de près compte le plus)
      const x0 = P.getX(i) / R_, z0 = P.getZ(i) / R_, rr = Math.hypot(x0, z0), k = rr > 0 ? (Math.pow(rr, 2.2) * R_) / rr : 0;
      q.set(C.x + x0 * k, yS, C.z + z0 * k); P.setXYZ(i, q.x - C.x, yS - C.y, q.z - C.z);
      const E = [Math.PI * st.monde[0], Math.PI * st.monde[1], Math.PI * st.monde[2]];
      L.forEach((l, j) => {
        d.subVectors(Lp[j], q); const r2 = d.lengthSq() * 1e4; d.normalize();
        const cl = Math.max(-d.dot(Ln[j]), 0), ou = Lc[j] < -0.5 ? 1 : ss(Lc[j] - 0.15, Lc[j] + 0.1, cl), f = Math.max(d.y, 0) * cl * ou / r2 * l.puissance / Math.PI;
        for (let c = 0; c < 3; c++) E[c] += l.couleur[c] * f;
      });
      for (let c = 0; c < 3; c++) col[i * 3 + c] = alb[c] * E[c] / Math.PI;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  }
  if (FLOTTANT) { const pm = new THREE.PMREMGenerator(rendu); scene.environment = pm.fromScene(env, 0, 0.002, 20).texture; pm.dispose(); }
  else sondeRepli(env);
  // ombre de la boîte principale (lumière d'intensité nulle : elle ne sert qu'à calculer l'ombre douce)
  const k = st.lumieres[0], dl = new THREE.DirectionalLight(0xffffff, 0);
  dl.position.copy(B(...k.pos)); dl.target.position.copy(B(...k.cible)); scene.add(dl, dl.target);
  dl.castShadow = true; dl.shadow.mapSize.set(NIV.ombre, NIV.ombre); dl.shadow.radius = 10; dl.shadow.blurSamples = NIV.ombreEch; dl.shadow.bias = -0.0004;
  // l'ombre est recalculée à chaque image de l'animation : 1024 et 16 échantillons restent légers sur téléphone
  const c = dl.shadow.camera; c.left = -0.34; c.right = 0.34; c.top = 0.34; c.bottom = -0.34; c.near = 0.2; c.far = 1.6; c.updateProjectionMatrix();
  return dl;
}

// Repli des cartes graphiques sans rendu flottant (la carte d'environnement filtrée exige des cibles en demi-flottants) :
// l'éclairage diffus du studio passe par une sonde en harmoniques sphériques, lue sur deux captures 8 bits du même studio
// (les boîtes, puis le fond et le sol), chacune ramenée à sa propre plage pour garder la précision des tons sombres.
// Sans reflets filtrés, les métaux du téléphone sont rendus moins métalliques (voir le chargement du téléphone).
async function sondeRepli(env) {
  const crt = new THREE.WebGLCubeRenderTarget(32, { type: THREE.UnsignedByteType, colorSpace: THREE.LinearSRGBColorSpace });
  const cam = new THREE.CubeCamera(0.001, 50, crt), fond = env.background.clone(), sh = new THREE.SphericalHarmonics3();
  const maxi = (c) => Math.max(c.r, c.g, c.b);
  for (const boites of [true, false]) {
    let m = boites ? 0 : maxi(fond); const objets = [];
    env.traverse((o) => { if (!o.isMesh) return; o.visible = !!o.userData.boite === boites; if (!o.visible) return; objets.push(o);
      if (o.geometry.attributes.color) { const a = o.geometry.attributes.color.array; for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]); } else m = Math.max(m, maxi(o.material.color)); });
    if (!(m > 0)) continue;
    const orig = objets.map((o) => o.material.color.clone());
    for (const o of objets) o.material.color.multiplyScalar(1 / m);
    env.background = boites ? new THREE.Color(0, 0, 0) : fond.clone().multiplyScalar(1 / m);
    cam.update(rendu, env);
    const p = await LightProbeGenerator.fromCubeRenderTarget(rendu, crt);
    for (let i = 0; i < 9; i++) sh.coefficients[i].addScaledVector(p.sh.coefficients[i], m);
    objets.forEach((o, i) => o.material.color.copy(orig[i]));
  }
  env.background = fond; crt.dispose();
  scene.add(new THREE.LightProbe(sh, 1)); rendu.shadowMap.needsUpdate = true; demande();
}

// ------------------------------------------------------------------ sol : éclairement exact des boîtes à lumière
// La carte d'environnement suppose les lumières à l'infini : bien pour la pochette (40 cm au centre du studio), faux pour
// le sol qui s'étend loin ; ici chaque boîte éclaire le sol selon sa distance et son orientation (comme Cycles), d'où le
// dégradé du fond, plus clair sous le contre-jour. L'ombre douce ne s'applique qu'à la boîte principale.
function matiereSol(st) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...st.sol_couleur, THREE.LinearSRGBColorSpace), roughness: st.sol_rugosite });
  const L = st.lumieres.slice(0, 4);
  const u = {
    uLp: { value: L.map((l) => B(...l.pos)) },
    uLn: { value: L.map((l) => B(...l.cible).sub(B(...l.pos)).normalize()) },
    uLe: { value: L.map((l) => new THREE.Vector3(...l.couleur).multiplyScalar(l.puissance / Math.PI)) },
    uLc: { value: L.map((l) => (l.ouverture ? Math.cos(THREE.MathUtils.degToRad(l.ouverture / 2)) : -1)) },
    uMonde: { value: new THREE.Vector3(...st.monde) }, uSolK: { value: 1.0 }, uOmbreCle: { value: ombres.base[1] },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPm = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPm;
      uniform vec3 uLp[ ${L.length} ], uLn[ ${L.length} ], uLe[ ${L.length} ], uMonde;
      uniform float uLc[ ${L.length} ], uSolK, uOmbreCle;`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      {
        float sk = 1.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow dls = directionalLightShadows[ 0 ];
          sk = getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, 1.0, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        #endif
        vec3 E = PI * uMonde;
        #pragma unroll_loop_start
        for ( int i = 0; i < ${L.length}; i ++ ) { {
          vec3 d = uLp[ i ] - vPm; float r2 = dot( d, d ) * 1.0e4; vec3 l = normalize( d );
          float cl = max( dot( -l, uLn[ i ] ), 0.0 );
          float ou = uLc[ i ] < -0.5 ? 1.0 : smoothstep( uLc[ i ] - 0.15, uLc[ i ] + 0.1, cl );
          E += uLe[ i ] * ( max( l.y, 0.0 ) * cl * ou / r2 ) * ( UNROLLED_LOOP_INDEX == 0 ? mix( 1.0, sk, uOmbreCle ) : 1.0 );
        } }
        #pragma unroll_loop_end
        iblIrradiance = E * uSolK;   // remplace la part diffuse de la carte (passe par RE_IndirectSpecular_Physical)
      }`);
  };
  m.customProgramCacheKey = () => 'sol';
  return m;
}

// ------------------------------------------------------------------ caméra : orbite amortie, zoom vers le point visé, deux modes
const rig = { cible: new THREE.Vector3(), th: 0, ph: 1, d: 0.5 }, cur = { cible: new THREE.Vector3(), th: 0, ph: 1, d: 0.5 };
const LIM = { phMin: 0.06, phMax: 1.42, dMin: 0.055, dMax: 1.3 };
function vue(nom, sc, immediat) {
  const portrait = camera.aspect < 0.9;
  let pos, cible;
  if (nom === 'ensemble' || !sc.vues[nom]) {
    const v = sc.vues.heros; pos = B(...v.pos); cible = B(...v.cible); focaleMm = v.focale;
    if (portrait) {   // téléphone en portrait : la bande dans la hauteur de l'écran, cadrée en entier
      const off = pos.clone().sub(cible), sp = new THREE.Spherical().setFromVector3(off);
      sp.theta = THREE.MathUtils.degToRad(8); sp.radius *= 1.45; sp.phi = Math.min(sp.phi, 0.95);
      // cible vers le haut de l'écran : le téléphone, au-dessus de la fente au début, reste dans le cadre
      pos = new THREE.Vector3().setFromSpherical(sp).add(cible); cible = cible.clone().add(new THREE.Vector3(0, 0.004, 0.004));
    }
  } else { const v = sc.vues[nom]; pos = B(...v.pos); cible = B(...v.cible); focaleMm = v.focale; }
  regleFocale();
  const sp = new THREE.Spherical().setFromVector3(pos.clone().sub(cible));
  // vue d'ensemble : on recule d'autant que la zone libre est plus basse que l'écran (le cadre Blender est plein écran)
  if (nom === 'ensemble' || nom === 'heros') sp.radius *= Math.max(1, zone.h / Math.max(1, zone.h - zone.haut - zone.bas));
  if (nom === 'ensemble') ensemble.base = { sp: sp.clone(), cible: cible.clone() };
  if (nom === 'ensemble' && !TEST && telBoite) { ajusterEnsemble(sp, cible, tAnim); ensemble.t = tAnim; }
  rig.cible.copy(cible); rig.th = sp.theta; rig.ph = sp.phi; rig.d = sp.radius;
  if (nom === 'ensemble') { borner(); ensemble.copie = { th: rig.th, ph: rig.ph, d: rig.d, cible: rig.cible.clone() }; } else ensemble.copie = null;
  // tour le plus court
  while (rig.th - cur.th > Math.PI) rig.th -= 2 * Math.PI; while (cur.th - rig.th > Math.PI) rig.th += 2 * Math.PI;
  if (immediat) { cur.cible.copy(rig.cible); cur.th = rig.th; cur.ph = rig.ph; cur.d = rig.d; }
  demande();
}
// vue d'ensemble : le téléphone sur toute sa course (posé haut au début, glissé dans la fente à la fin) et la pointe du V
// tiennent dans la zone libre, entre la barre du haut et la légende, quel que soit l'écran. On garde l'angle de vue validé
// et on ne s'approche jamais plus que le cadrage Blender : on recentre et, s'il le faut, on recule.
let telBoite = null, SC = null;
const ensemble = { copie: null, base: null, t: 0 };
function pointsEnsemble(t0) {
  // le téléphone de l'image courante à la fin : au début de l'insertion il est haut et le cadre est large ; il se resserre à
  // mesure qu'il descend, jusqu'au cadrage validé (jamais plus près)
  const pts = [], c = new THREE.Vector3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), un = new THREE.Vector3(1, 1, 1);
  const i0 = THREE.MathUtils.clamp(Math.floor(t0 || 0), 0, NF - 1);
  for (const f of [0, 0.15, 0.33, 0.55, 1]) {
    const i = Math.round(i0 + (NF - 1 - i0) * f);
    const p = poses[i]; m.compose(c.set(p[0], p[1], p[2]), q.set(p[3], p[4], p[5], p[6]), un);
    for (let k = 0; k < 8; k++) pts.push(new THREE.Vector3(k & 1 ? telBoite.max.x : telBoite.min.x, k & 2 ? telBoite.max.y : telBoite.min.y, k & 4 ? telBoite.max.z : telBoite.min.z).applyMatrix4(m));
  }
  pts.push(B(2.0, -27.5, 0.4), B(-1.5, -27.5, 0.4), B(5.5, -27.5, 0.4));     // pointe du V et largeur de la bande
  return pts;
}
function ajusterEnsemble(sp, cible, t0) {
  const w = rendu.domElement.clientWidth || 1, h = rendu.domElement.clientHeight || 1, marge = Math.max(10, Math.min(w, h) * 0.04);
  const x0 = marge, x1 = w - marge, y0 = zone.haut + marge, y1 = h - zone.bas - marge;
  if (x1 - x0 < 50 || y1 - y0 < 50) return;
  const pts = pointsEnsemble(t0), d0 = sp.radius, cam = camera.clone(), v = new THREE.Vector3();
  const droite = new THREE.Vector3(), haut = new THREE.Vector3();
  for (let it = 0; it < 8; it++) {
    cam.position.setFromSpherical(sp).add(cible); cam.lookAt(cible); cam.updateMatrixWorld(true);
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const p of pts) { v.copy(p).project(cam); const X = (v.x + 1) / 2 * w, Y = (1 - v.y) / 2 * h; a = Math.min(a, X); b = Math.max(b, X); c = Math.min(c, Y); d = Math.max(d, Y); }
    const s = Math.max((b - a) / (x1 - x0), (d - c) / (y1 - y0));
    const parPx = 2 * sp.radius * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / h;     // mètres par pixel à la distance de la cible
    droite.setFromMatrixColumn(cam.matrixWorld, 0); haut.setFromMatrixColumn(cam.matrixWorld, 1);
    const dx = (a + b) / 2 - (x0 + x1) / 2, dy = (c + d) / 2 - (y0 + y1) / 2;
    cible.addScaledVector(droite, dx * parPx).addScaledVector(haut, -dy * parPx);
    sp.radius = Math.max(d0, sp.radius * Math.max(0.9, Math.min(1.25, s)));
  }
}
// tant que le visiteur n'a pas bougé la caméra, la vue d'ensemble suit l'insertion (amortie par placerCamera)
function suivreEnsemble() {
  if (TEST || !telBoite || !ensemble.base || Math.abs(tAnim - ensemble.t) < 1.5 || !aLEnsemble()) return;
  const sp = ensemble.base.sp.clone(), cible = ensemble.base.cible.clone();
  ajusterEnsemble(sp, cible, tAnim); ensemble.t = tAnim;
  rig.cible.copy(cible); rig.th = sp.theta; rig.ph = sp.phi; rig.d = sp.radius; borner();
  ensemble.copie = { th: rig.th, ph: rig.ph, d: rig.d, cible: rig.cible.clone() };
}
function aLEnsemble() {
  const e = ensemble.copie; if (!e) return false;
  return Math.abs(rig.th - e.th) < 1e-4 && Math.abs(rig.ph - e.ph) < 1e-4 && Math.abs(rig.d - e.d) < 1e-5 && rig.cible.distanceTo(e.cible) < 1e-5;
}
function borner() {
  rig.ph = THREE.MathUtils.clamp(rig.ph, LIM.phMin, LIM.phMax); rig.d = THREE.MathUtils.clamp(rig.d, LIM.dMin, LIM.dMax);
  rig.cible.x = THREE.MathUtils.clamp(rig.cible.x, -0.14, 0.14); rig.cible.y = THREE.MathUtils.clamp(rig.cible.y, -0.01, 0.12);
  rig.cible.z = THREE.MathUtils.clamp(rig.cible.z, -0.04, 0.44);
}
function placerCamera(dt) {
  const k = TEST ? 1 : 1 - Math.exp(-dt * 9);
  cur.th += (rig.th - cur.th) * k; cur.ph += (rig.ph - cur.ph) * k; cur.d *= Math.pow(rig.d / cur.d, k); cur.cible.lerp(rig.cible, k);
  camera.position.setFromSpherical(new THREE.Spherical(cur.d, cur.ph, cur.th)).add(cur.cible);
  camera.lookAt(cur.cible);
  // plan proche proportionnel à la distance : la précision de profondeur reste la même de la vue d'ensemble au gros plan
  // (sinon le logo et le verre du dos, à quelques centièmes de millimètre, se disputent les pixels de loin)
  const near = THREE.MathUtils.clamp(cur.d * 0.04, 0.002, 0.04);
  if (Math.abs(near - camera.near) > camera.near * 0.02) { camera.near = near; camera.updateProjectionMatrix(); }
  return Math.abs(rig.th - cur.th) + Math.abs(rig.ph - cur.ph) + Math.abs(Math.log(rig.d / cur.d)) + rig.cible.distanceTo(cur.cible) * 20 > 1e-4;
}

const visables = [];
const telM = {};
const ray = new THREE.Raycaster(); ray.layers.enableAll();
function viser(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  const h = ray.intersectObjects(visables, false)[0];
  return h ? h.point : null;
}
function zoomer(f, cx, cy) {
  const d0 = rig.d, d1 = THREE.MathUtils.clamp(d0 * f, LIM.dMin, LIM.dMax);
  if (cx !== undefined) { const p = viser(cx, cy); if (p) rig.cible.addScaledVector(p.clone().sub(rig.cible), 1 - d1 / d0); }
  rig.d = d1; borner(); demande();
}
function deplacer(dx, dy) {
  const h = 2 * rig.d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / canvas.clientHeight;
  const dr = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0), hu = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
  rig.cible.addScaledVector(dr, -dx * h).addScaledVector(hu, dy * h); borner(); demande();
}

let mode = 'defile';
const ptrs = new Map(); let pince = null, dernierTap = 0, vitesse = 0;
function installerControles() {
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey, t: e.pointerType });
    vitesse = 0; masquerAide();
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pince = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; }
    if (e.pointerType !== 'mouse' && ptrs.size === 1) {
      const t = performance.now();
      if (t - dernierTap < 300) zoomPoint(e.clientX, e.clientY);
      dernierTap = t;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      const pan = p.t === 'mouse' && (p.b === 2 || p.b === 1 || p.sh);
      if (pan) deplacer(dx, dy);
      else {
        // un glisser sur toute la largeur d'un téléphone fait environ 90° ; sur ordinateur 400 px font environ 70°
        const k = 2 * Math.PI / Math.max(1600, canvas.clientWidth * 1.6);
        const tm = performance.now(), dtE = Math.max(8, tm - (p.tm || tm - 16)) / 1000; p.tm = tm;
        rig.th -= dx * k; p.v = 0.5 * (p.v || 0) + 0.5 * (-dx * k / dtE);    // vitesse angulaire (rad/s) lissée
        if (p.t === 'mouse' || mode === 'libre') rig.ph -= dy * k;
        borner(); demande();
      }
    } else if (ptrs.size === 2 && pince) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (d > 0 && pince.d > 0) zoomer(pince.d / d, mx, my);
      if (mode === 'libre') deplacer(mx - pince.mx, my - pince.my);
      else { rig.ph -= (my - pince.my) * 0.006; borner(); }
      pince = { d, mx, my }; demande();
    }
  });
  const fin = (e) => {
    const p = ptrs.get(e.pointerId);
    // élan seulement si le doigt bougeait encore au lâcher, borné (un lancer rapide ajoute au plus ~70°)
    if (p && ptrs.size === 1 && p.v && performance.now() - p.tm < 80) vitesse = THREE.MathUtils.clamp(p.v, -5, 5);
    ptrs.delete(e.pointerId); if (ptrs.size < 2) pince = null;
  };
  canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin);
  canvas.addEventListener('wheel', (e) => {
    // Ctrl + molette : pincement du pavé tactile (petits pas continus) ou Ctrl + molette d'une souris (crans de 100 px) ;
    // chaque événement est borné pour que le zoom reste précis quel que soit le périphérique
    if (mode === 'libre' || e.ctrlKey) {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const z = e.ctrlKey ? THREE.MathUtils.clamp(dy * 0.01, -0.22, 0.22) : THREE.MathUtils.clamp(dy * 0.0015, -0.18, 0.18);
      zoomer(Math.exp(z), e.clientX, e.clientY); masquerAide();
    }
  }, { passive: false });
  canvas.addEventListener('dblclick', (e) => zoomPoint(e.clientX, e.clientY));
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}
function zoomPoint(cx, cy) {
  const p = viser(cx, cy); if (!p) return;
  rig.cible.copy(p); rig.d = Math.max(LIM.dMin * 1.4, Math.min(rig.d * 0.4, 0.16)); borner(); demande();
}

// ------------------------------------------------------------------ défilement et chronologie
let tCible = 0, tAnim = 0, NF = 292, dispo = 0;
function lireDefilement() {
  if (mode !== 'defile') return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const p = max > 0 ? window.scrollY / max : 0;
  tCible = THREE.MathUtils.clamp((p - 0.02) / 0.96, 0, 1) * (NF - 1); if (poche) majChrono(); demande();
}
function allerA(img) {
  if (mode === 'defile') {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: (img / (NF - 1) * 0.96 + 0.02) * max, behavior: 'smooth' });
  } else { tCible = img; demande(); }
}
let aideVue = false;
function majChrono() {
  const img = Math.round(tAnim), ph = [...PHASES].reverse().find((p) => img >= p.f) || PHASES[0];
  if (img > 2 && !aideVue) masquerAide();
  // la fin de l'animation arrive en arrière-plan : si le visiteur la devance, on le dit à la place du texte de phase
  const attend = dispo < NF && tCible > dispo - 1;
  if (majChrono.ph !== ph || majChrono.aide !== aideVue || majChrono.attend !== attend) {
    $('#phase-nom').textContent = ph.nom;
    $('#phase-txt').textContent = attend ? 'Chargement de la suite de l’animation…' : aideVue ? ph.txt : AIDE[mode];
    majChrono.ph = ph; majChrono.aide = aideVue; majChrono.attend = attend;
  }
  const v = Math.round(tAnim / (NF - 1) * 1000), ch = $('#chrono');
  ch.value = String(v); ch.style.setProperty('--p', (v / 10).toFixed(1) + '%');
  for (const b of document.querySelectorAll('[data-img]')) b.classList.toggle('passe', img + 1 >= +b.dataset.img);
  $('#img').textContent = `${img + 1} / ${NF}`;
}

function changerMode(m) {
  mode = m; document.body.dataset.mode = m;
  $('#mode').setAttribute('aria-pressed', String(m === 'libre'));
  // en exploration libre on montre une fois comment se servir des gestes
  aideVue = m !== 'libre'; majChrono.ph = null; majChrono();
  if (m === 'libre') { changerMode.y = window.scrollY; document.documentElement.classList.add('fige'); }
  else { document.documentElement.classList.remove('fige'); window.scrollTo(0, changerMode.y || 0); lireDefilement(); }
  demande();
}

// ------------------------------------------------------------------ boucle
let aRendre = true, horloge = performance.now(), dl = null, poche = null, tel = null, poses = null;
const meshes = {};
function demande() { aRendre = true; }
const stats = { n: 0, t0: performance.now(), fps: 0, ms: 0, cpu: 0 };
// ombre de la boîte principale : très douce quand le téléphone est haut (boîte de 70 x 50 cm à 80 cm : pénombre de ~12 cm
// pour 14 cm de hauteur dans Cycles) ; l'ombre VSM a un flou fixe, on l'atténue donc avec la hauteur du téléphone
const ombres = { objets: null, sol: null, base: [0.35, 0.7] };
function poseTelephone(t) {
  if (!tel) return;
  const i0 = Math.floor(t), i1 = Math.min(i0 + 1, NF - 1), a = t - i0, p0 = poses[i0], p1 = poses[i1];
  tel.position.set(p0[0] + a * (p1[0] - p0[0]), p0[1] + a * (p1[1] - p0[1]), p0[2] + a * (p1[2] - p0[2]));
  tel.quaternion.set(p0[3], p0[4], p0[5], p0[6]).slerp(new THREE.Quaternion(p1[3], p1[4], p1[5], p1[6]), a);
  if (ombres.sol) {
    const f = THREE.MathUtils.clamp(1 - (tel.position.y - 0.012) / 0.1, 0.2, 1);
    ombres.objets.value = ombres.base[0] * f; ombres.sol.value = ombres.base[1] * f;
  }
}
function boucle() {
  requestAnimationFrame(boucle);
  const now = performance.now(), dt = Math.min(0.05, (now - horloge) / 1000); horloge = now;
  if (vitesse && !ptrs.size) { rig.th += vitesse * dt; vitesse *= Math.exp(-dt * 4); if (Math.abs(vitesse) < 0.02) vitesse = 0; aRendre = true; }
  suivreEnsemble();
  let bouge = placerCamera(dt);
  const tMax = Math.max(0, dispo - 1), tc = Math.min(tCible, tMax);
  const k = TEST ? 1 : 1 - Math.exp(-dt * 7);
  const tPrec = tAnim; tAnim += (tc - tAnim) * k; if (Math.abs(tc - tAnim) < 0.002) tAnim = tc;
  if (poche && poche.evaluer(tAnim, dispo)) { poseTelephone(tAnim); rendu.shadowMap.needsUpdate = true; bouge = true; majChrono(); }
  else if (tPrec !== tAnim) majChrono();
  if (chauffe > 0) { chauffe--; aRendre = true; }
  if (banc.continu) { aRendre = true; if (banc.prec) banc.intervalles.push(now - banc.prec); banc.prec = now; } else banc.prec = 0;
  if (!(bouge || aRendre)) { stats.t0 = now; stats.n = 0; mesure.image(now, false); return; }
  mesure.image(now, true);
  aRendre = false;
  majRelief();
  const c0 = performance.now();
  dessiner();
  stats.cpu += performance.now() - c0; stats.n++;
  if (now - stats.t0 > 1000) {
    stats.fps = stats.n * 1000 / (now - stats.t0); stats.ms = stats.cpu / stats.n; stats.n = 0; stats.cpu = 0; stats.t0 = now;
    const ms_ = mesure.stats(60);
    if (!$('#panneau').hidden) $('#stats').textContent = (ms_ ? `${(1000 / ms_.mediane).toFixed(0)} images/s en mouvement` : 'au repos : l’image n’est recalculée que si elle change') + ` · ${rendu.domElement.width}×${rendu.domElement.height} px (×${rendu.getPixelRatio().toFixed(2)})`;
    surveillerNiveau(now);
  }
}

// ------------------------------------------------------------------ niveau de rendu : mesure et descente
// au démarrage on rend une quarantaine d'images identiques (invisible) pour mesurer ; ensuite la mesure continue pendant
// le défilement et la rotation. Sous ~40 images/s (médiane), on descend d'un niveau ; jamais de remontée automatique.
const mesure = new Mesure(); let chauffe = 0, attenteNiv = 0;
document.addEventListener('visibilitychange', () => mesure.vider());
const banc = { continu: false, prec: 0, intervalles: [], actif: false };
const chargement = { premiere_ms: null, complet_ms: null, octets: 0 };
function surveillerNiveau(now) {
  if (TEST || NIV_FORCE || banc.actif || now < attenteNiv) return;
  const s = mesure.stats(60); if (!s) return;
  const seuil = NIV.ordre >= 2 ? 25 : 33;
  if (s.mediane > seuil && NIV.ordre > 0) { appliquerNiveau(ORDRE[NIV.ordre - 1], `mesuré : ${(1000 / s.mediane).toFixed(0)} images/s`); attenteNiv = now + 2500; }
}
function appliquerNiveau(nom, raison) {
  nomNiv = nom; raisonNiv = raison; NIV = NIVEAUX[nom]; mesure.vider();
  ratio = Math.min(window.devicePixelRatio || 1, NIV.ratioMax);
  RELIEF3D = RELIEF_OK && NIV.relief && !!meshes.relief;
  if (meshes.relief) {
    meshes.relief.visible = RELIEF3D;
    if (RELIEF3D) meshes.endroit.layers.set(1); else meshes.endroit.layers.set(0);
  }
  if (dl && dl.shadow.mapSize.x !== NIV.ombre) { dl.shadow.mapSize.set(NIV.ombre, NIV.ombre); dl.shadow.blurSamples = NIV.ombreEch; if (dl.shadow.map) { dl.shadow.map.dispose(); dl.shadow.map = null; } }
  AO = AO_OK && NIV.ao;
  if (!AO && chaine) { chaine.rtS.dispose(); chaine.rtA.dispose(); chaine.ao.dispose(); chaine.dt.dispose(); chaine = null; }
  else if (AO && !chaine) installerChaine();
  taille(); rendu.shadowMap.needsUpdate = true; afficherNiveau(); demande();
}
function afficherNiveau() {
  const el = $('#niveau'); if (!el) return;
  el.textContent = `Niveau de rendu : ${nomNiv} (${raisonNiv})${appareil && appareil.gpu ? ' · ' + appareil.gpu : ''}`;
}

// ------------------------------------------------------------------ relief réel : niveau de détail selon la distance
// petits triangles d'environ RELIEF_PX pixels à l'écran ; seuls les triangles dans le champ sont envoyés quand le niveau monte
const NIV_CARREAU = [1, 2, 3, 4, 5, 6, 8];
const frustum = new THREE.Frustum(), mPS = new THREE.Matrix4();
const relief = { n: 0, tris: 0 };
function majRelief() {
  if (!meshes.relief) return;
  const H = rendu.domElement.height, f = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const px = 0.00244 / Math.max(0.025, cur.d * 0.7) * f;
  const rpx = +(Q_.get('rpx') || NIV.rpx), rmax = +(Q_.get('rmax') || NIV.rmax);
  if (!meshes.relief.visible) return;
  let n = NIV_CARREAU.find((k) => k >= Math.min(rmax, px / rpx)) || rmax;
  camera.updateMatrixWorld(); mPS.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(mPS);
  relief.tris = poche.majRelief(n, n >= 3 ? frustum : null); relief.n = n;
  // hauteur filtrée à la taille des petits triangles (1024 texels par tuile de 1,36 cm, arête moyenne 0,244 cm)
  meshes.relief.material.userData.u.uLod.value = Math.max(0, Math.log2(1024 * 0.244 / 1.36 / n) - 0.5);
}

// ------------------------------------------------------------------ aide
function masquerAide() { if (!aideVue) { aideVue = true; majChrono.ph = null; if (poche) majChrono(); } }

// ------------------------------------------------------------------ démarrage
async function demarrer() {
  const charge = { recu: 0, total: 0 };
  const prog = (n) => { charge.recu += n; const p = charge.total ? Math.min(99, charge.recu / charge.total * 100) : 0; $('#charge-barre').style.width = p.toFixed(1) + '%'; $('#charge-txt').textContent = `${(charge.recu / 1048576).toFixed(1)} Mo sur ${(charge.total / 1048576).toFixed(1)} Mo`; };
  const sc = await (await fetch('scene.json')).json();
  NF = sc.images; poses = sc.telephone.poses;
  charge.total = sc.morceaux.reduce((s, m) => s + m.octets, 0) + 260000 + 20000 + 175000 + 2200000;
  taille(); vue('ensemble', sc, true);
  if (AO) installerChaine();
  const dl_ = studio(sc.studio); dl = dl_;
  const uOmbre = { value: ombres.base[0] };     // tricot et téléphone : part de la boîte principale dans l'éclairage reçu (recalé sur Cycles)
  // sol papier crème
  const solM = matiereSol(sc.studio);
  ombres.objets = uOmbre; ombres.sol = solM.userData.u.uOmbreCle;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), solM); sol.rotation.x = -Math.PI / 2; sol.position.y = sc.studio.sol_z_cm * 0.01;
  sol.receiveShadow = true; scene.add(sol); visables.push(sol);
  // au loin le sol s'assombrit (lumières à distance finie) : une brume du ton du sol près du sujet efface l'horizon
  const fond = new THREE.Color(+(Q_.get('fond') || 0) || 0xb4b0aa); scene.background = fond; scene.fog = new THREE.Fog(fond, 0.7, 2.6);

  // cartes du tricot, topologie, relief écrasé, téléphone : en parallèle
  const tl = new THREE.TextureLoader();
  const tex = (u) => new Promise((ok, ko) => tl.load(u, (t) => { prog(1100000); ok(t); }, undefined, ko));
  const [tN, tD, topoB, ecrB, telB] = await Promise.all([
    tex('tricot_normale.webp'), tex('tricot_donnees.webp'),
    telecharger('topo.png', prog), telecharger('ecrase.png', prog), telecharger('telephone.png', prog)]);
  for (const t of [tN, tD]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = rendu.capabilities.getMaxAnisotropy(); }
  const topo = await conteneur(topoB), ecr = (await conteneur(ecrB)).ecrase, glb = (await conteneur(telB)).glb;
  const Q = new Uint16Array(sc.images * sc.sommets * 3);
  // premier morceau (l'animation peut commencer), les suivants en arrière-plan
  const m0 = sc.morceaux[0];
  decoderMorceau(Q, (await conteneur(await telecharger(m0.fichier, prog))).plans, m0.debut, m0.fin, sc.sommets); dispo = m0.fin;
  poche = new Pochette(sc, topo, ecr, Q);
  const T = sc.tricot, texs = { normale: tN, donnees: tD };
  const mD = matiereTricot(T, texs, { ombre: uOmbre }), mE = matiereTricot(T, texs, { envers: true, ombre: uOmbre });
  const mC = matiereTricot(T, texs, { ombre: uOmbre, relief: T.cordon.relief, cordon3d: RELIEF3D });
  let mR = null;
  const faces = () => [mD, mC, mR].filter(Boolean);           // matières de l'endroit (coque, cordons, relief réel)
  meshes.endroit = new THREE.Mesh(poche.geoEndroit, mD); meshes.envers = new THREE.Mesh(poche.geoEnvers, mE);
  meshes.cordons = poche.geoCordons.map((g) => new THREE.Mesh(g, mC));
  for (const m of [meshes.endroit, meshes.envers, ...meshes.cordons]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  meshes.envers.castShadow = false;
  visables.push(meshes.endroit, ...meshes.cordons);
  if (RELIEF3D) {
    // relief réel : la coque moyenne ne sert plus qu'à l'ombre portée (calque 1, vu par la caméra de l'ombre seulement)
    mR = matiereTricot(T, texs, { ombre: uOmbre, relief3d: { poche } });
    meshes.relief = new THREE.Mesh(poche.geoRelief(), mR);
    meshes.relief.frustumCulled = false; meshes.relief.receiveShadow = true; meshes.relief.castShadow = false; scene.add(meshes.relief);
    meshes.endroit.layers.set(1); dl.shadow.camera.layers.enable(1);
    meshes.relief.material.userData.u.uLod.value = 6;
  }
  // téléphone GEOM 2 (GLB exporté de Blender)
  const g = await new Promise((ok, ko) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(glb.buffer, '', ok, ko));
  tel = new THREE.Group(); tel.add(g.scene); scene.add(tel);
  tel.updateMatrixWorld(true); telBoite = new THREE.Box3().setFromObject(g.scene);
  const ALU = new THREE.Color().setRGB(160 / 255, 180 / 255, 208 / 255, THREE.SRGBColorSpace);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; visables.push(o);
    const m = o.material;
    telM[m.name] = m;
    if (m.name.startsWith('alu_anodise')) { m.color.copy(ALU); m.metalness = 1; m.roughness = 0.39; }
    // le grain procédural de Blender (rugosité 0,30-0,38) n'est pas exporté : glTF écrit 1,0
    if (m.name.startsWith('verre_depoli')) { m.roughness = 0.34; m.specularIntensity = 1.0; m.ior = 1.52; }
    // verres plats (saphir, lentille frontale) : traitement antireflet, on voit l'intérieur noir de l'objectif ;
    // la transmission de three.js (rendu supplémentaire de la scène, coûteux sur mobile) est remplacée par un verre additif :
    // seuls ses reflets s'ajoutent à ce qui est derrière
    if (m.name === 'saphir' || m.name === 'lentille_frontale') {
      // GEOM 2 : couche mince annulée sur ces deux verres (Thin Film Thickness = 0), mais l'export glTF garde l'irisation
      // et le Fresnel de Schlick (F90 = 1) surestime beaucoup le reflet d'un indice aussi bas : on le ramène à celui de Cycles
      m.iridescence = 0; m.transmission = 0; m.color.setRGB(0, 0, 0); m.specularIntensity *= 0.2; m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false;
      o.castShadow = false;
    }
    if (m.transmission > 0) m.transmission = 0;
    // repli sans carte d'environnement : un métal pur n'aurait aucun éclairage diffus et paraîtrait noir
    if (!FLOTTANT && m.metalness > 0.5) { m.metalness = 0.3; m.roughness = Math.max(m.roughness, 0.45); }
    // logo poli posé sur le verre dépoli : toujours devant lui
    if (m.name.startsWith('logo')) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
    // joint du verre arrière : il passe sous le bord du verre dans le même plan ; de loin les deux se disputaient les pixels
    // (marches dans le coin du dos). Le verre l'emporte, comme dans Cycles
    if (m.name === 'joint') { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 4; }
    ajouterOmbreCle(m, uOmbre);
  });
  poche.evaluer(Math.min(tCible, dispo - 1), dispo); tAnim = poche.t; poseTelephone(tAnim);
  tel.updateMatrixWorld(true);
  rendu.shadowMap.needsUpdate = true; majChrono();
  if (aLEnsemble()) vue('ensemble', sc, true);
  SC = sc;
  $('#charge').hidden = true; document.body.classList.add('pret');
  chauffe = 40; afficherNiveau(); chargement.premiere_ms = Math.round(performance.now());
  const regler = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'mult') for (const m of [...faces(), mE]) m.userData.u.uMult.value.set(...v);
      if (k === 'verre') { const m = telM.verre_depoli_bleu; Object.assign(m, v); m.needsUpdate = true; }
      if (k === 'sat') for (const m of [...faces(), mE]) m.userData.u.uSat.value = v;
      if (k === 'alb') { for (const m of faces()) m.userData.u.uAlb.value = v; mE.userData.u.uAlb.value = v * T.envers.teinte; }
      if (k === 'spec') for (const m of faces()) m.specularIntensity = v;
      if (k === 'sheen') for (const m of faces()) m.sheen = v;
      if (k === 'rough') for (const m of faces()) m.roughness = v;
      if (k === 'ombre') { ombres.base[0] = v; poseTelephone(tAnim); }
      if (k === 'solk') solM.userData.u.uSolK.value = v;
      if (k === 'ombresol') { ombres.base[1] = v; poseTelephone(tAnim); }
      if (k === 'env') scene.environmentIntensity = v;
      if (k === 'expo') rendu.toneMappingExposure = v;
      if (k === 'aopow') for (const m of [...faces(), mE]) m.userData.u.uAoPow.value = v;
      if (k === 'cav') for (const m of faces()) m.userData.u.uCav.value = v;
      if (k === 'dbgenv') { mE.color.setRGB(0, 1, 0); mE.userData.u.uMult.value.set(1, 1, 1); }
      if (k === 'tel') tel.visible = !!v;
      if (k === 'occenv') mE.userData.u.uOccEnv.value = v;
      if (k === 'aniso') { telM.bague_polie_bleu.anisotropy = v; telM.bague_polie_bleu.needsUpdate = true; telM.reflecteur_flash.anisotropy = v; }
      if (k === 'cav') for (const m of [...faces(), mE]) m.userData.u.uCav.value = v;
      if (k === 'cavbas') for (const m of [...faces(), mE]) m.userData.u.uCavBas.value = v;
      if (k === 'ao') for (const m of [...faces(), mE]) m.userData.u.uAo.value = v;
      if (k === 'nrm') for (const m of faces()) m.normalScale.set(v, v);
      if (k === 'aoi' && chaine) chaine.ao.blendIntensity = v;
      if (k === 'aor' && chaine) chaine.ao.updateGtaoMaterial({ radius: v });
      if (k === 'aosortie' && chaine) chaine.ao.output = v;
      if (k === 'fond') { scene.background.setHex(v); scene.fog.color.setHex(v); }
      if (k === 'brouillard') { scene.fog.near = v[0]; scene.fog.far = v[1]; }
    }
    rendu.shadowMap.needsUpdate = true; demande();
  };
  const orbite = (th, ph, d, immediat) => { rig.th = th; rig.ph = ph; rig.d = d; borner(); if (immediat) { cur.th = rig.th; cur.ph = rig.ph; cur.d = rig.d; cur.cible.copy(rig.cible); } demande(); };
  const cibleT = (x, y, z) => { rig.cible.set(x, y, z); cur.cible.set(x, y, z); demande(); };
  // caméra donnée en repère Blender (cm) et focale (mm) : pour se caler sur les rendus Cycles de référence
  const camB = (pos, cib, foc) => {
    focaleMm = foc; regleFocale(); const c = B(...cib), sp = new THREE.Spherical().setFromVector3(B(...pos).sub(c));
    rig.cible.copy(c); cur.cible.copy(c); rig.th = cur.th = sp.theta; rig.ph = cur.ph = sp.phi; rig.d = cur.d = sp.radius; demande();
  };
  window.__knit = { meshes, tel, pose: poseTelephone, relief, regler, orbite, camB, cible: cibleT, etat: () => ({ tAnim, tCible, dispo, mode, th: cur.th, ph: cur.ph, d: cur.d, fps: stats.fps, ms: stats.ms, ratio: rendu.getPixelRatio() }), pret: true, poche, scene, camera, rendu, vue: (n) => vue(n, sc, true), t: (x) => { tCible = x; tAnim = x; }, dispo: () => dispo, stats, niveau: () => ({ nom: nomNiv, raison: raisonNiv, appareil, mesure: mesure.stats(120) }), appliquerNiveau };
  demande();
  for (const m of sc.morceaux.slice(1)) {
    const plans = (await conteneur(await telecharger(m.fichier, prog))).plans;
    decoderMorceau(Q, plans, m.debut, m.fin, sc.sommets); dispo = m.fin; majChrono(); demande();
  }
  window.__knit.complet = true; chargement.complet_ms = Math.round(performance.now()); chargement.octets = charge.recu;
  if (TEST && Q_.has('t')) { tCible = tAnim = +Q_.get('t'); poche.t = -1; }
  if (TEST && Q_.get('vue')) vue(Q_.get('vue'), sc, true);
  window.__vue = (n) => vue(n, sc, false);
}

function allerMailles() {
  // point de la surface du tricot sous la pointe du V (rayon vertical)
  const r = new THREE.Raycaster(B(2.0, -26.5, 20), new THREE.Vector3(0, -1, 0)); r.layers.enableAll(); const h = meshes.endroit && r.intersectObject(meshes.endroit)[0];
  rig.cible.copy(h ? h.point : B(2.0, -26.5, 0.4)); rig.d = 0.085; rig.ph = 0.72; borner(); demande();
}
function allerObjectifs() {      // banc d'essai seulement : bloc photo du téléphone
  const pl = tel && tel.getObjectByName('plateau'); if (!pl) return;
  rig.cible.copy(new THREE.Box3().setFromObject(pl).getCenter(new THREE.Vector3())); rig.d = 0.075; rig.ph = 0.7; borner(); demande();
}

// ------------------------------------------------------------------ banc d'essai
function installerBanc() {
  const res = $('#banc-res'), bt = $('#banc');
  const k = {
    intervalles: banc.intervalles, nf: NF, rig, rendu, appareil, chargement,
    niveau: () => ({ nom: nomNiv, raison: raisonNiv }),
    continu: (b) => { banc.continu = b; banc.prec = 0; },
    sauver: () => ({ mode, tCible, th: rig.th, ph: rig.ph, d: rig.d, cible: rig.cible.clone(), y: window.scrollY }),
    preparer: () => { banc.actif = true; if (mode !== 'libre') changerMode('libre'); },
    restaurer: (e) => {
      banc.actif = false; rig.th = e.th; rig.ph = e.ph; rig.d = e.d; rig.cible.copy(e.cible); tCible = e.tCible;
      if (e.mode !== mode) { changerMode.y = e.y; changerMode(e.mode); } demande();
    },
    vue: (n) => window.__vue && window.__vue(n), t: (x) => { k.nf = NF; tCible = x; demande(); },
    mailles: allerMailles, objectifs: allerObjectifs,
  };
  bt.addEventListener('click', async () => {
    if (!poche || banc.actif) return;
    bt.disabled = true; res.hidden = false; res.replaceChildren();
    const ligne = (t) => { res.textContent = t; };
    const segs = await lancerBanc(k, ligne);
    // ressenti : ce que la machine ne peut pas mesurer (gestes au doigt)
    const ressenti = { rotation_sans_defilement: null, pincement_zoom: null };
    const r0 = rapport(k, segs, ressenti);
    res.replaceChildren();
    const pre = document.createElement('div'); pre.textContent = texteRapport(r0); res.append(pre);
    const question = (cle, txt) => {
      const d = document.createElement('div'); d.style.marginTop = '8px';
      const q = document.createElement('div'); q.textContent = txt; d.append(q);
      for (const [v, l] of [['ok', 'Oui'], ['probleme', 'Non']]) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = l; b.className = 'choix'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => { ressenti[cle] = v; for (const x of d.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); });
        d.append(b);
      }
      res.append(d);
    };
    if (appareil && appareil.tactile) {
      question('rotation_sans_defilement', 'En glissant sur le côté, le produit tourne sans faire défiler la page ?');
      question('pincement_zoom', 'Le pincement à deux doigts zoome correctement ?');
    }
    const act = document.createElement('div'); act.style.marginTop = '10px'; act.style.display = 'flex'; act.style.gap = '8px'; act.style.flexWrap = 'wrap';
    const etat = document.createElement('div'); etat.style.marginTop = '6px';
    const envoyer = document.createElement('button'); envoyer.type = 'button'; envoyer.className = 'action'; envoyer.textContent = 'Enregistrer le rapport';
    const copier = document.createElement('button'); copier.type = 'button'; copier.className = 'action'; copier.textContent = 'Copier le rapport';
    envoyer.addEventListener('click', async () => {
      envoyer.disabled = true; etat.textContent = 'Enregistrement…';
      try {
        const use = window.claude && typeof window.claude.use === 'function' ? window.claude.use('db') : null;
        const db = use ? await Promise.race([use, new Promise((ok) => setTimeout(() => ok(null), 10000))]) : null;
        if (!db) { etat.textContent = 'Enregistrement indisponible ici (page ouverte hors de claude.ai) : utilisez « Copier le rapport ».'; envoyer.disabled = false; return; }
        await db.collection('rapports').add(rapport(k, segs, ressenti));
        etat.textContent = 'Rapport enregistré. Merci.';
      } catch (e) { etat.textContent = 'Enregistrement refusé : ' + (e && (e.code || e.message) || 'erreur'); envoyer.disabled = false; }
    });
    copier.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(JSON.stringify(rapport(k, segs, ressenti), null, 1)); etat.textContent = 'Rapport copié.'; }
      catch (e) { etat.textContent = 'Copie impossible dans ce navigateur.'; }
    });
    act.append(envoyer, copier); res.append(act, etat);
    bt.disabled = false; bt.textContent = 'Refaire le test';
  });
}

// ------------------------------------------------------------------ interface
function installerInterface() {
  // la barre d'adresse mobile change la hauteur visible sans changer la toile (grand viewport) : on ne recadre que la zone
  window.addEventListener('resize', () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w !== taille.w || h !== taille.h) { const e = aLEnsemble(); taille.w = w; taille.h = h; taille(); if (e && SC) vue('ensemble', SC, true); } else { mesurerZone(h); decalerCadre(); demande(); }
  });
  window.addEventListener('scroll', lireDefilement, { passive: true });
  $('#mode').addEventListener('click', () => changerMode(mode === 'libre' ? 'defile' : 'libre'));
  $('#v-ensemble').addEventListener('click', () => window.__vue && window.__vue('ensemble'));
  $('#v-mailles').addEventListener('click', () => { masquerAide(); allerMailles(); });
  const zoomCentre = (f) => { const r = canvas.getBoundingClientRect(); zoomer(f, r.left + r.width / 2, r.top + zone.haut + (r.height - zone.haut - zone.bas) / 2); masquerAide(); };
  $('#z-plus').addEventListener('click', () => zoomCentre(0.8));
  $('#z-moins').addEventListener('click', () => zoomCentre(1.25));
  window.addEventListener('keydown', (e) => {
    // clavier : partout sauf dans la réglette (ses flèches font avancer l'insertion) ; Ctrl/Cmd +/- reste le zoom du navigateur
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target && e.target.tagName === 'INPUT')) return;
    const k = e.key, pas = 0.12;
    if (k === 'ArrowLeft') rig.th += pas; else if (k === 'ArrowRight') rig.th -= pas;
    else if ((k === 'ArrowUp' || k === 'ArrowDown') && mode === 'libre') rig.ph += k === 'ArrowUp' ? -pas : pas;
    else if (k === '+' || k === '=') zoomCentre(0.85); else if (k === '-' || k === '_') zoomCentre(1 / 0.85);
    else if (k === '0' && window.__vue) window.__vue('ensemble');
    else return;
    e.preventDefault(); borner(); demande(); masquerAide();
  });
  $('#chrono').addEventListener('input', (e) => { const img = +e.target.value / 1000 * (NF - 1); if (mode === 'defile') allerA(img); else { tCible = img; demande(); } });
  for (const b of document.querySelectorAll('[data-img]')) b.addEventListener('click', () => allerA(+b.dataset.img - 1));
  $('#infos').addEventListener('click', () => { const p = $('#panneau'); p.hidden = !p.hidden; $('#infos').setAttribute('aria-expanded', String(!p.hidden)); });
  installerControles(); installerBanc();
}

if (rendu) {
  installerInterface();
  requestAnimationFrame(boucle);
  demarrer().catch((e) => { console.error(e); $('#charge-txt').textContent = 'Erreur de chargement : ' + e.message; });
}
