// ============================================================
//  KNITLY — Serveur local de développement (jamais publié)
// ------------------------------------------------------------
//  Sert le dossier du site et exécute les VRAIES fonctions Netlify
//  (netlify/functions/*.js) sans les modifier, avec le même format
//  d'événement que Netlify (en-têtes en minuscules, corps brut).
//
//  Usage : node refonte/outils/serveur-local.cjs [dossier] [port]
//  Variables : celles des fonctions (STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY,
//  PROMO_SECRET, BREVO_API_KEY…). Absentes : les fonctions répondent comme en
//  ligne quand elles ne sont pas configurées (aucun paiement, aucun e-mail).
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');

const racine = path.resolve(process.argv[2] || path.join(__dirname, '..', 'site'));
const port = +(process.argv[3] || 8800);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const INTERDITS = [/^\/netlify\//, /^\/netlify\.toml$/];

async function fonction(nom, req, corps, res) {
  const fichier = path.join(racine, 'netlify', 'functions', nom + '.js');
  if (!/^[a-z-]+$/.test(nom) || !fs.existsSync(fichier)) { res.writeHead(404); return res.end('Fonction inconnue'); }
  const h = {}; for (const [k, v] of Object.entries(req.headers)) h[k.toLowerCase()] = v;
  const url = new URL(req.url, 'http://x');
  const event = { httpMethod: req.method, headers: h, body: corps, path: url.pathname, queryStringParameters: Object.fromEntries(url.searchParams), isBase64Encoded: false };
  try {
    const r = await require(fichier).handler(event, {});
    res.writeHead(r.statusCode || 200, r.headers || {});
    res.end(r.body || '');
  } catch (e) {
    console.error('[fonction]', nom, e && e.message);
    res.writeHead(500, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Erreur interne' }));
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const m = url.pathname.match(/^\/\.netlify\/functions\/([^/]+)$/);
  if (m) {
    let corps = ''; req.on('data', (c) => { corps += c; if (corps.length > 64 * 1024) req.destroy(); });
    req.on('end', () => fonction(m[1], req, corps, res));
    return;
  }
  let p = decodeURIComponent(url.pathname);
  if (INTERDITS.some((r) => r.test(p))) { res.writeHead(404); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(racine, path.normalize(p));
  if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    const nf = path.join(racine, '404.html');
    return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'Introuvable');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('Knitly local : http://localhost:' + port + '  (' + racine + ')'));
