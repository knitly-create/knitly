// Prototype privé : insertion du téléphone dans la pochette Knitly (simulation Blender validée, rejouée dans Three.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { telecharger, conteneur, decoderMorceau } from './donnees.js';
import { Pochette, matiereTricot, ajouterOmbreCle } from './tricot.js';

const Q_ = new URLSearchParams(location.search);
const TEST = Q_.has('test');                      // captures automatiques : pas d'amorti, taille fixe
const RELIEF3D = Q_.get('relief') !== '0';         // relief réel des mailles (subdivision + déplacement)
const AO = Q_.get('ao') !== '0';                    // occlusion ambiante en espace écran (contacts téléphone / tricot / sol)
const $ = (s) => document.querySelector(s);
const B = (x, y, z) => new THREE.Vector3(x * 0.01, z * 0.01, -y * 0.01);   // Blender cm -> Three m
const PHASES = [
  { f: 0, nom: 'La pochette', txt: 'Le téléphone arrive au-dessus de la pochette.' },
  { f: 44, nom: 'Ouverture', txt: 'Les bords de la fente s’écartent et se soulèvent ; le téléphone se présente, le bas en premier.', cle: 96 },
  { f: 110, nom: 'Entrée', txt: 'Le bas du téléphone passe la bouche ; le tricot s’ouvre et épouse ses coins.', cle: 122 },
  { f: 140, nom: 'Glissement', txt: 'Il glisse entre les deux épaisseurs, comme dans une chaussette.', cle: 165 },
  { f: 205, nom: 'En place', txt: 'Le téléphone est au fond ; la fente se referme sur lui.', cle: 228 },
  { f: 262, nom: 'Repos', txt: 'Le tricot a repris sa forme ; l’appareil photo reste visible dans le V.', cle: 292 },
];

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
if (rendu) {
  rendu.toneMapping = THREE.AgXToneMapping; rendu.toneMappingExposure = +(Q_.get('expo') || 1.0);
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.VSMShadowMap; rendu.shadowMap.autoUpdate = false;
}
let ratio = Math.min(window.devicePixelRatio || 1, 2);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.004, 40);

function taille() {
  const w = TEST ? +(Q_.get('w') || 1600) : window.innerWidth, h = TEST ? +(Q_.get('h') || 1200) : window.innerHeight;
  rendu.setPixelRatio(TEST ? 1 : ratio); rendu.setSize(w, h, !TEST);
  camera.aspect = w / h; regleFocale(); tailleChaine(); demande();
}

// ------------------------------------------------------------------ chaîne de rendu : scène hors écran (multiéchantillonnée),
// occlusion ambiante GTAO tirée de la profondeur (aucun rendu supplémentaire de la scène), puis tons AgX et sRGB.
// Dans Cycles, chaque contact (bord du tricot sur le téléphone, pochette sur le sol, plis) s'assombrit de lui-même ;
// le temps réel n'a que l'ombre de la boîte principale et l'occlusion cuite des mailles : GTAO ajoute ces contacts.
let chaine = null;
function installerChaine() {
  const w = rendu.domElement.width, h = rendu.domElement.height;
  const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
  const rtS = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: dt });
  const rtA = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
  const ao = new GTAOPass(scene, camera, w, h, { depthTexture: dt });
  ao.updateGtaoMaterial({ radius: +(Q_.get('aor') || 0.02), distanceExponent: 1, thickness: 1, scale: 1, samples: 16, screenSpaceRadius: false });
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
  // la focale Blender règle le champ horizontal en 4:3 ; en portrait on garde le champ vertical du 4:3 (pas de déformation)
  const hfov = 2 * Math.atan(18 / focaleMm), v43 = 2 * Math.atan(Math.tan(hfov / 2) / (4 / 3));
  const v = camera.aspect >= 4 / 3 ? 2 * Math.atan(Math.tan(hfov / 2) / camera.aspect) : v43;
  camera.fov = THREE.MathUtils.radToDeg(v); camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------ studio (mêmes boîtes à lumière que les rendus Cycles, cuites en carte d'environnement)
function studio(st) {
  const env = new THREE.Scene(), C = B(0, -18, 0);
  env.background = new THREE.Color().setRGB(...st.monde, THREE.LinearSRGBColorSpace);
  for (const l of st.lumieres) {
    const [sx, sy] = l.taille, A = sx * sy, Lum = l.puissance / (Math.PI * A);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(l.couleur[0] * Lum, l.couleur[1] * Lum, l.couleur[2] * Lum, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide }));
    m.scale.set(sx * 0.01, sy * 0.01, 1); m.position.copy(B(...l.pos)).sub(C); m.lookAt(B(...l.cible).sub(C)); env.add(m);
  }
  const pm = new THREE.PMREMGenerator(rendu);
  scene.environment = pm.fromScene(env, 0, 0.05, 20).texture; pm.dispose();
  // ombre de la boîte principale (lumière d'intensité nulle : elle ne sert qu'à calculer l'ombre douce)
  const k = st.lumieres[0], dl = new THREE.DirectionalLight(0xffffff, 0);
  dl.position.copy(B(...k.pos)); dl.target.position.copy(B(...k.cible)); scene.add(dl, dl.target);
  dl.castShadow = true; dl.shadow.mapSize.set(1024, 1024); dl.shadow.radius = 10; dl.shadow.blurSamples = 16; dl.shadow.bias = -0.0004;
  // l'ombre est recalculée à chaque image de l'animation : 1024 et 16 échantillons restent légers sur téléphone
  const c = dl.shadow.camera; c.left = -0.34; c.right = 0.34; c.top = 0.34; c.bottom = -0.34; c.near = 0.2; c.far = 1.6; c.updateProjectionMatrix();
  return dl;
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
  suivi = false;
  const portrait = camera.aspect < 0.9;
  let pos, cible;
  if (nom === 'ensemble' || !sc.vues[nom]) {
    const v = sc.vues.heros; pos = B(...v.pos); cible = B(...v.cible); focaleMm = v.focale;
    if (portrait) {   // téléphone en portrait : la bande dans la hauteur de l'écran, cadrée en entier
      const off = pos.clone().sub(cible), sp = new THREE.Spherical().setFromVector3(off);
      sp.theta = THREE.MathUtils.degToRad(8); sp.radius *= 1.55; sp.phi = Math.min(sp.phi, 0.95);
      pos = new THREE.Vector3().setFromSpherical(sp).add(cible); cible = cible.clone().add(new THREE.Vector3(0, 0, 0.02));
    }
  } else { const v = sc.vues[nom]; pos = B(...v.pos); cible = B(...v.cible); focaleMm = v.focale; }
  regleFocale();
  const sp = new THREE.Spherical().setFromVector3(pos.clone().sub(cible));
  rig.cible.copy(cible); rig.th = sp.theta; rig.ph = sp.phi; rig.d = sp.radius;
  // tour le plus court
  while (rig.th - cur.th > Math.PI) rig.th -= 2 * Math.PI; while (cur.th - rig.th > Math.PI) rig.th += 2 * Math.PI;
  if (immediat) { cur.cible.copy(rig.cible); cur.th = rig.th; cur.ph = rig.ph; cur.d = rig.d; }
  demande();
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
  suivi = false;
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
    vitesse = 0; suivi = false; masquerAide();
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
    if (mode === 'libre' || e.ctrlKey) { e.preventDefault(); zoomer(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), e.clientX, e.clientY); masquerAide(); }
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
  tCible = THREE.MathUtils.clamp((p - 0.02) / 0.96, 0, 1) * (NF - 1); demande();
}
function allerA(img) {
  if (mode === 'defile') {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: (img / (NF - 1) * 0.96 + 0.02) * max, behavior: 'smooth' });
  } else { tCible = img; demande(); }
}
function majChrono() {
  const img = Math.round(tAnim), ph = [...PHASES].reverse().find((p) => img >= p.f) || PHASES[0];
  if (majChrono.ph !== ph) { $('#phase-nom').textContent = ph.nom; $('#phase-txt').textContent = ph.txt; majChrono.ph = ph; }
  $('#chrono').value = String(Math.round(tAnim / (NF - 1) * 1000));
  $('#img').textContent = `image ${img + 1} / ${NF}`;
}

function changerMode(m) {
  mode = m; document.body.dataset.mode = m;
  $('#mode .l').textContent = m === 'libre' ? 'Revenir au défilement' : 'Explorer librement';
  $('#mode .c').textContent = m === 'libre' ? 'Défilement' : 'Explorer';
  $('#mode').setAttribute('aria-pressed', String(m === 'libre'));
  if (m === 'libre') { changerMode.y = window.scrollY; document.documentElement.classList.add('fige'); }
  else { document.documentElement.classList.remove('fige'); window.scrollTo(0, changerMode.y || 0); lireDefilement(); }
  demande();
}

// ------------------------------------------------------------------ boucle
let aRendre = true, horloge = performance.now(), dl = null, poche = null, tel = null, poses = null;
const meshes = {}; const objectifLocal = new THREE.Vector3(-0.016, 0.009, -0.054);
function demande() { aRendre = true; }
const stats = { n: 0, t0: performance.now(), fps: 0, ms: 0, cpu: 0 };
// vue « Objectifs » : la caméra suit le bloc photo tant que le visiteur ne reprend pas la main (le téléphone bouge pendant l'insertion)
let suivi = false;
function suivreObjectif() { rig.cible.copy(objectifLocal).applyQuaternion(tel.quaternion).add(tel.position); borner(); }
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
  if (suivi) suivreObjectif();
}
function boucle() {
  requestAnimationFrame(boucle);
  const now = performance.now(), dt = Math.min(0.05, (now - horloge) / 1000); horloge = now;
  if (vitesse && !ptrs.size) { rig.th += vitesse * dt; vitesse *= Math.exp(-dt * 4); if (Math.abs(vitesse) < 0.02) vitesse = 0; aRendre = true; }
  let bouge = placerCamera(dt);
  const tMax = Math.max(0, dispo - 1), tc = Math.min(tCible, tMax);
  const k = TEST ? 1 : 1 - Math.exp(-dt * 7);
  const tPrec = tAnim; tAnim += (tc - tAnim) * k; if (Math.abs(tc - tAnim) < 0.002) tAnim = tc;
  if (poche && poche.evaluer(tAnim, dispo)) { poseTelephone(tAnim); rendu.shadowMap.needsUpdate = true; bouge = true; majChrono(); }
  else if (tPrec !== tAnim) majChrono();
  if (!(bouge || aRendre)) { stats.t0 = now; stats.n = 0; return; }
  aRendre = false;
  majRelief();
  const c0 = performance.now();
  dessiner();
  stats.cpu += performance.now() - c0; stats.n++;
  if (now - stats.t0 > 1000) {
    stats.fps = stats.n * 1000 / (now - stats.t0); stats.ms = stats.cpu / stats.n; stats.n = 0; stats.cpu = 0; stats.t0 = now;
    $('#stats').textContent = `${stats.fps.toFixed(0)} i/s · ${stats.ms.toFixed(1)} ms · ${rendu.domElement.width}×${rendu.domElement.height} · ×${rendu.getPixelRatio().toFixed(2)}`;
    // résolution adaptative : on garde la fluidité sur les téléphones modestes
    if (!TEST && stats.fps < 40 && ratio > 1.25) { ratio = Math.max(1.25, ratio - 0.25); taille(); }
  }
}

// ------------------------------------------------------------------ relief réel : niveau de détail selon la distance
// petits triangles d'environ RELIEF_PX pixels à l'écran ; seuls les triangles dans le champ sont envoyés quand le niveau monte
const RELIEF_PX = +(Q_.get('rpx') || 7), RELIEF_NMAX = +(Q_.get('rmax') || 8), NIVEAUX = [1, 2, 3, 4, 5, 6, 8];
const frustum = new THREE.Frustum(), mPS = new THREE.Matrix4();
const relief = { n: 0, tris: 0 };
function majRelief() {
  if (!meshes.relief) return;
  const H = rendu.domElement.height, f = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  const px = 0.00244 / Math.max(0.025, cur.d * 0.7) * f;
  let n = NIVEAUX.find((k) => k >= Math.min(RELIEF_NMAX, px / RELIEF_PX)) || RELIEF_NMAX;
  camera.updateMatrixWorld(); mPS.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(mPS);
  relief.tris = poche.majRelief(n, n >= 3 ? frustum : null); relief.n = n;
  // hauteur filtrée à la taille des petits triangles (1024 texels par tuile de 1,36 cm, arête moyenne 0,244 cm)
  meshes.relief.material.userData.u.uLod.value = Math.max(0, Math.log2(1024 * 0.244 / 1.36 / n) - 0.5);
}

// ------------------------------------------------------------------ aide
function masquerAide() { const a = $('#aide'); if (a && !a.hidden) a.hidden = true; }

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
  meshes.endroit = new THREE.Mesh(poche.geoEndroit, mD); meshes.envers = new THREE.Mesh(poche.geoEnvers, mE);
  meshes.cordons = poche.geoCordons.map((g) => new THREE.Mesh(g, mC));
  for (const m of [meshes.endroit, meshes.envers, ...meshes.cordons]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  meshes.envers.castShadow = false;
  visables.push(meshes.endroit, ...meshes.cordons);
  if (RELIEF3D) {
    // relief réel : la coque moyenne ne sert plus qu'à l'ombre portée (calque 1, vu par la caméra de l'ombre seulement)
    meshes.relief = new THREE.Mesh(poche.geoRelief(), matiereTricot(T, texs, { ombre: uOmbre, relief3d: { poche } }));
    meshes.relief.frustumCulled = false; meshes.relief.receiveShadow = true; meshes.relief.castShadow = false; scene.add(meshes.relief);
    meshes.endroit.layers.set(1); dl.shadow.camera.layers.enable(1);
    meshes.relief.material.userData.u.uLod.value = 6;
  }
  // téléphone GEOM 2 (GLB exporté de Blender)
  const g = await new Promise((ok, ko) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(glb.buffer, '', ok, ko));
  tel = new THREE.Group(); tel.add(g.scene); scene.add(tel);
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
    ajouterOmbreCle(m, uOmbre);
  });
  poche.evaluer(Math.min(tCible, dispo - 1), dispo); tAnim = poche.t; poseTelephone(tAnim);
  tel.updateMatrixWorld(true);
  const pl = g.scene.getObjectByName('plateau');
  if (pl) objectifLocal.copy(tel.worldToLocal(new THREE.Box3().setFromObject(pl).getCenter(new THREE.Vector3())));
  rendu.shadowMap.needsUpdate = true; majChrono();
  $('#charge').hidden = true; document.body.classList.add('pret');
  const regler = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'mult') for (const m of [mD, mE, mC]) m.userData.u.uMult.value.set(...v);
      if (k === 'verre') { const m = telM.verre_depoli_bleu; Object.assign(m, v); m.needsUpdate = true; }
      if (k === 'sat') for (const m of [mD, mE, mC]) m.userData.u.uSat.value = v;
      if (k === 'alb') { mD.userData.u.uAlb.value = mC.userData.u.uAlb.value = v; mE.userData.u.uAlb.value = v * T.envers.teinte; }
      if (k === 'spec') mD.specularIntensity = mC.specularIntensity = v;
      if (k === 'sheen') mD.sheen = mC.sheen = v;
      if (k === 'rough') mD.roughness = mC.roughness = v;
      if (k === 'ombre') { ombres.base[0] = v; poseTelephone(tAnim); }
      if (k === 'solk') solM.userData.u.uSolK.value = v;
      if (k === 'ombresol') { ombres.base[1] = v; poseTelephone(tAnim); }
      if (k === 'env') scene.environmentIntensity = v;
      if (k === 'expo') rendu.toneMappingExposure = v;
      if (k === 'aopow') for (const m of [mD, mE, mC]) m.userData.u.uAoPow.value = v;
      if (k === 'dbgenv') { mE.color.setRGB(0, 1, 0); mE.userData.u.uMult.value.set(1, 1, 1); }
      if (k === 'tel') tel.visible = !!v;
      if (k === 'occenv') mE.userData.u.uOccEnv.value = v;
      if (k === 'aniso') { telM.bague_polie_bleu.anisotropy = v; telM.bague_polie_bleu.needsUpdate = true; telM.reflecteur_flash.anisotropy = v; }
      if (k === 'cav') for (const m of [mD, mE, mC]) m.userData.u.uCav.value = v;
      if (k === 'cavbas') for (const m of [mD, mE, mC]) m.userData.u.uCavBas.value = v;
      if (k === 'ao') for (const m of [mD, mE, mC]) m.userData.u.uAo.value = v;
      if (k === 'nrm') mD.normalScale.set(v, v);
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
  window.__knit = { meshes, tel, pose: poseTelephone, relief, regler, orbite, camB, cible: cibleT, etat: () => ({ tAnim, tCible, dispo, mode, th: cur.th, ph: cur.ph, d: cur.d, fps: stats.fps, ms: stats.ms, ratio: rendu.getPixelRatio() }), pret: true, poche, scene, camera, rendu, vue: (n) => vue(n, sc, true), t: (x) => { tCible = x; tAnim = x; }, dispo: () => dispo, stats };
  demande();
  for (const m of sc.morceaux.slice(1)) {
    const plans = (await conteneur(await telecharger(m.fichier, prog))).plans;
    decoderMorceau(Q, plans, m.debut, m.fin, sc.sommets); dispo = m.fin; demande();
  }
  $('#charge-fin').hidden = true;
  window.__knit.complet = true;
  if (TEST && Q_.has('t')) { tCible = tAnim = +Q_.get('t'); poche.t = -1; }
  if (TEST && Q_.get('vue')) vue(Q_.get('vue'), sc, true);
  window.__vue = (n) => vue(n, sc, false);
}

// ------------------------------------------------------------------ interface
function installerInterface() {
  window.addEventListener('resize', taille);
  window.addEventListener('scroll', lireDefilement, { passive: true });
  $('#mode').addEventListener('click', () => changerMode(mode === 'libre' ? 'defile' : 'libre'));
  $('#v-ensemble').addEventListener('click', () => window.__vue && window.__vue('ensemble'));
  $('#v-mailles').addEventListener('click', () => {
    suivi = false;
    // point de la surface du tricot sous la pointe du V (rayon vertical)
    const r = new THREE.Raycaster(B(2.0, -26.5, 20), new THREE.Vector3(0, -1, 0)), h = meshes.endroit && r.intersectObject(meshes.endroit)[0];
    rig.cible.copy(h ? h.point : B(2.0, -26.5, 0.4)); rig.d = 0.085; rig.ph = 0.72; borner(); demande();
  });
  $('#v-objectifs').addEventListener('click', () => {
    if (!tel) return;
    suivi = true; rig.d = 0.075; rig.ph = Math.min(rig.ph, 0.7); suivreObjectif(); demande();
  });
  $('#chrono').addEventListener('input', (e) => { const img = +e.target.value / 1000 * (NF - 1); if (mode === 'defile') allerA(img); else { tCible = img; demande(); } });
  for (const b of document.querySelectorAll('[data-img]')) b.addEventListener('click', () => allerA(+b.dataset.img - 1));
  $('#infos').addEventListener('click', () => { const s = $('#stats'); s.hidden = !s.hidden; });
  installerControles();
}

if (rendu) {
  installerInterface();
  requestAnimationFrame(boucle);
  demarrer().catch((e) => { console.error(e); $('#charge-txt').textContent = 'Erreur de chargement : ' + e.message; });
}
