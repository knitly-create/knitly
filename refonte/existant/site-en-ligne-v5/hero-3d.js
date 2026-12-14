// ============================================================
//  KNITLY — Hero 3D (pochette tricotée interactive, Three.js r128)
//  Reprend le système 3D validé. Couleur pilotée par le cycle
//  de coloris du site via window.KNITLY_SET_3D_COLOR(hex).
// ============================================================
(function () {
  const canvas = document.getElementById('hero3d');
  if (!canvas || typeof THREE === 'undefined') return;

  const hero = document.querySelector('.hero');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  function sizeRenderer() { renderer.setSize(hero.clientWidth, hero.clientHeight); }
  sizeRenderer();

  const scene = new THREE.Scene(); // fond transparent (alpha) → laisse voir le hero
  const camera = new THREE.PerspectiveCamera(35, hero.clientWidth / hero.clientHeight, 0.1, 100);
  camera.position.set(0, 0.4, 12);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rr(shape, x, y, w, h, r) {
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r);
    shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
  }

  const W = 2.0, H = 6.6;
  const outer = new THREE.Shape();
  rr(outer, -W / 2, -H / 2, W, H, 0.55);
  const slit = new THREE.Path();
  rr(slit, -0.30, -H / 2 + 2.5, 0.60, 3.5, 0.30);
  outer.holes.push(slit);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.34, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15,
    bevelSegments: 14, curveSegments: 64, steps: 8
  });
  geo.center();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xe8501a, roughness: 0.42, metalness: 0.0,
    clearcoat: 0.35, clearcoatRoughness: 0.45
  });

  const sleeve3D = new THREE.Group();
  const sock = new THREE.Mesh(geo, mat);
  sock.castShadow = true; sock.receiveShadow = true;
  sleeve3D.add(sock);

  // étiquette verticale KNITLY.
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 128; labelCanvas.height = 512;
  const lc = labelCanvas.getContext('2d');
  lc.fillStyle = '#f2f0ea'; lc.fillRect(0, 0, 128, 512);
  lc.save(); lc.translate(64, 256); lc.rotate(-Math.PI / 2);
  lc.fillStyle = '#111111'; lc.font = '700 62px Arial';
  lc.textAlign = 'center'; lc.textBaseline = 'middle';
  lc.fillText('KNITLY.', 0, 0); lc.restore();
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.62),
    new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(labelCanvas), roughness: 0.8, side: THREE.DoubleSide })
  );
  label.position.set(W / 2 + 0.155, -1.15, 0.04);
  label.rotation.y = Math.PI / 2; label.castShadow = true;
  sleeve3D.add(label);

  sleeve3D.rotation.set(0.04, -0.35, 0.02);
  sleeve3D.position.y = 0.55;
  scene.add(sleeve3D);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -4.4; ground.receiveShadow = true;
  scene.add(ground);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d6d2, 0.55));
  const key = new THREE.DirectionalLight(0xfff8f0, 1.2);
  key.position.set(5, 8, 7); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1; key.shadow.camera.far = 30;
  key.shadow.camera.left = -8; key.shadow.camera.right = 8;
  key.shadow.camera.top = 8; key.shadow.camera.bottom = -8;
  key.shadow.radius = 6; scene.add(key);
  const fill = new THREE.DirectionalLight(0xeef2ff, 0.4); fill.position.set(-6, 3, 5); scene.add(fill);
  const back = new THREE.DirectionalLight(0xffffff, 0.6); back.position.set(-2, 5, -7); scene.add(back);
  const sheen = new THREE.PointLight(0xffffff, 0.5, 18); sheen.position.set(3, 2, 4); scene.add(sheen);

  // ---- couleur pilotée par le cycle du site ----
  window.KNITLY_SET_3D_COLOR = function (hex) {
    if (typeof hex === 'string') hex = parseInt(hex.replace('#', ''), 16);
    if (!isNaN(hex)) mat.color.setHex(hex);
  };

  // ---- interaction curseur ----
  let targetX = 0, targetY = 0, curX = 0, curY = 0;
  function onMove(x, y) {
    targetX = (x / window.innerWidth - 0.5) * 2;
    targetY = (y / window.innerHeight - 0.5) * 2;
  }
  window.addEventListener('mousemove', e => onMove(e.clientX, e.clientY));
  window.addEventListener('touchmove', e => { if (e.touches.length) onMove(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });

  let heroVisible = true;
  new IntersectionObserver(entries => { heroVisible = entries[0].isIntersecting; }, { threshold: 0.02 }).observe(hero);

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    if (!heroVisible) return;
    const t = clock.getElapsedTime();
    curX += (targetX - curX) * 0.05;
    curY += (targetY - curY) * 0.05;
    if (!reduced) {
      sleeve3D.rotation.y = -0.35 + Math.sin(t * 0.35) * 0.4 + curX * 0.5;
      sleeve3D.rotation.x = 0.04 + Math.sin(t * 0.55) * 0.03 + curY * 0.2;
      sleeve3D.rotation.z = 0.02 + Math.sin(t * 0.45) * 0.025;
      sleeve3D.position.y = 0.55 + Math.sin(t * 0.8) * 0.18;
      sheen.position.x = Math.cos(t * 0.4) * 4;
      sheen.position.z = Math.sin(t * 0.4) * 4 + 2;
      camera.position.x += (curX * 1.0 - camera.position.x) * 0.04;
      camera.position.y += (0.4 - curY * 0.7 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.4, 0);
    } else {
      sleeve3D.rotation.y = -0.35 + curX * 0.3;
    }
    renderer.render(scene, camera);
  }
  animate();

  window.addEventListener('resize', () => {
    camera.aspect = hero.clientWidth / hero.clientHeight;
    camera.updateProjectionMatrix();
    sizeRenderer();
  });
})();
