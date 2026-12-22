// ============================================================
//  KNITLY — Images produit tirées de la 3D du site (jamais publié)
// ------------------------------------------------------------
//  Refait, depuis la 3D de refonte/site/3d (même tricot, mêmes teintes que
//  la page), les images fixes du site :
//    img/vignette-<fichier>.webp  640×480   choix de la couleur, panier
//    img/pochette-<fichier>.webp  1080×1350 grande image d'achat
//    img/etape-1..4.webp          1000×1100 étapes de la fente (Neon Rose)
//  Les teintes viennent de js/boutique.js (t3d de chaque coloris).
//
//  Usage : node refonte/outils/images-produit.cjs [dossier de sortie]
//  (par défaut refonte/site/img ; demande Playwright et Chromium)
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');

const site = path.resolve(__dirname, '..', 'site');
const sortie = path.resolve(process.argv[2] || path.join(site, 'img'));
const QUALITE = 0.82;     // même poids que les anciennes images

// coloris et teintes de la boutique
const bac = { window: {} }; bac.globalThis = bac.window;
vm.runInNewContext(fs.readFileSync(path.join(site, 'js', 'boutique.js'), 'utf8'), bac);
const K = bac.window.KNITLY;
if (!K || !K.COLORIS) throw new Error('boutique.js : KNITLY.COLORIS introuvable');

// caméras du repère Blender (scene.json), rapprochées ou reculées le long de l'axe de visée
const VUES = {
  tq: { pos: [15.5, -44.0, 25.0], cible: [-0.4, -19.5, 1.0], focale: 70 },
  heros: { pos: [21.0, -45.0, 32.0], cible: [0.3, -15.8, 1.8], focale: 52 },
};
const cam = (v, f) => { const { pos, cible, focale } = VUES[v]; return [pos.map((p, i) => cible[i] + (p - cible[i]) * f), cible, focale]; };

const liste = [];
for (const c of K.COLORIS) {
  const f = K.fichier(c);
  liste.push({ nom: `vignette-${f}`, w: 640, h: 480, cam: cam('tq', 0.8), t: 291, teinte: c.t3d });
  liste.push({ nom: `pochette-${f}`, w: 1080, h: 1350, cam: cam('heros', 1.0), t: 291, teinte: c.t3d });
}
const rose = K.COLORIS.find((c) => c.id === 'neon_rose').t3d;
[0, 115, 230, 291].forEach((t, i) => liste.push({ nom: `etape-${i + 1}`, w: 1000, h: 1100, cam: cam('tq', 0.78), t, teinte: rose }));

// petit serveur du dossier du site
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };
const serveur = http.createServer((req, res) => {
  const p = path.join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(site) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

const images = (p, n) => p.evaluate((n) => new Promise((ok) => { let i = 0; const f = () => (++i >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

(async () => {
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const port = serveur.address().port;
  fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 240, height: 180 }, deviceScaleFactor: 2 });
  // seule la toile 3D reste visible (pas de jauge, pas de boutons)
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'body>*:not(canvas){display:none!important}'; document.head.appendChild(s); }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.error('erreur de la page :', e.message));
  await p.goto(`http://127.0.0.1:${port}/3d/index.html?niveau=ultra`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__knit && window.__knit.complet, null, { timeout: 900000 });
  for (const it of liste) {
    await p.setViewportSize({ width: it.w / 2, height: it.h / 2 });
    await images(p, 3);
    await p.evaluate((it) => { window.__knit.regler({ teinte: it.teinte }); window.__knit.t(it.t); window.__knit.camB(...it.cam); }, it);
    await images(p, 8);
    const png = await p.screenshot({ type: 'png' });
    // encodage WebP par le navigateur (pas de dépendance)
    const webp = await p.evaluate(async ([b64, w, h, q]) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
      return c.toDataURL('image/webp', q).split(',')[1];
    }, [png.toString('base64'), it.w, it.h, QUALITE]);
    const fichier = path.join(sortie, it.nom + '.webp');
    fs.writeFileSync(fichier, Buffer.from(webp, 'base64'));
    console.log(it.nom + '.webp', it.w + '×' + it.h, Math.round(fs.statSync(fichier).size / 1024) + ' Ko');
  }
  await b.close();
  serveur.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
