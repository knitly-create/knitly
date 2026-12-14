#!/usr/bin/env node
// Fabrique la copie d'aperçu (projet Netlify « knitly-apercu ») à partir de publication/ :
//  - en-tête X-Robots-Tag « noindex, nofollow » sur tout le site (jamais indexé) ;
//  - balises de partage (og:*, twitter:*) pointées vers l'adresse de l'aperçu, pour
//    pouvoir tester l'aperçu des liens partagés. Rien d'autre ne change.
// Usage : node refonte/outils/publier.cjs && node refonte/outils/copie-apercu.cjs
// Résultat : refonte/apercu/ (non suivi par git). Ne JAMAIS l'envoyer sur studio-knitly.
const fs = require('fs'), path = require('path');
const ADRESSE = 'https://knitly-apercu.netlify.app';
const SRC = path.join(__dirname, '..', 'publication'), DST = path.join(__dirname, '..', 'apercu');
if (!fs.existsSync(SRC)) { console.error('publication/ absent : lancer d\'abord publier.cjs'); process.exit(1); }
fs.rmSync(DST, { recursive: true, force: true });
fs.cpSync(SRC, DST, { recursive: true });
const toml = path.join(DST, 'netlify.toml');
let t = fs.readFileSync(toml, 'utf8');
const hsts = '    Strict-Transport-Security = "max-age=31536000"\n';
if (t.split(hsts).length !== 2) { console.error('netlify.toml : bloc d\'en-têtes inattendu'); process.exit(1); }
t = t.replace(hsts, hsts + '    # copie d\'aperçu : jamais indexée par les moteurs de recherche\n    X-Robots-Tag = "noindex, nofollow"\n');
fs.writeFileSync(toml, t);
let n = 0;
for (const f of fs.readdirSync(DST).filter((x) => x.endsWith('.html'))) {
  const p = path.join(DST, f), h = fs.readFileSync(p, 'utf8');
  const h2 = h.replace(/<meta (?:property="og:[a-z:]+"|name="twitter:[a-z]+")[^>]*>/g, (m) => m.split('https://knitly.fr').join(ADRESSE));
  if (h2 !== h) { fs.writeFileSync(p, h2); n++; }
}
console.log('Copie d\'aperçu prête : ' + path.relative(process.cwd(), DST) + ' (' + n + ' pages avec aperçu de partage, ' + ADRESSE + ')');
