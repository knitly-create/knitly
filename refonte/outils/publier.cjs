#!/usr/bin/env node
// ============================================================
//  KNITLY — fabrique la version publiable du nouveau site
// ------------------------------------------------------------
//  Source : refonte/site (version de test, avec bandeau et notes bleues)
//  Sortie : refonte/publication (ce qui partirait sur Netlify)
//
//  Ce que fait le script, et rien d'autre :
//    1. copie refonte/site tel quel (pages, fonctions Netlify, netlify.toml) ;
//    2. retire des pages le bandeau « Version de test », les notes bleues
//       et la ligne « Fabrication : À compléter » (rien n'est inventé à la place) ;
//    3. reprend le dossier assets/ du site en ligne, pour que les anciens liens
//       (images déjà partagées, icône) continuent de répondre ;
//    4. vérifie qu'aucune mention de test ne reste, et s'arrête sinon.
//
//  Usage : node refonte/outils/publier.cjs
//  Ne publie rien : la mise en ligne reste une décision à part.
// ============================================================
const fs = require('fs');
const path = require('path');

const racine = path.resolve(__dirname, '..');
const source = path.join(racine, 'site');
const sortie = path.join(racine, 'publication');
const anciensFichiers = path.join(racine, 'existant', 'site-en-ligne-v5', 'assets');

function copier(de, vers) {
  const st = fs.statSync(de);
  if (st.isDirectory()) {
    fs.mkdirSync(vers, { recursive: true });
    for (const n of fs.readdirSync(de)) {
      if (n === '.DS_Store') continue;
      copier(path.join(de, n), path.join(vers, n));
    }
  } else fs.copyFileSync(de, vers);
}

fs.rmSync(sortie, { recursive: true, force: true });
copier(source, sortie);
copier(anciensFichiers, path.join(sortie, 'assets'));

const RETRAITS = [
  // bandeau de la version de test (une ligne)
  [/^[ \t]*<div class="maquette g">[\s\S]*?<\/div>[ \t]*\r?\n/m, 'bandeau'],
  // notes bleues (paragraphes entiers)
  [/^[ \t]*<p class="note">[\s\S]*?<\/p>[ \t]*\r?\n/m, 'note'],
  // caractéristique non renseignée : la ligne disparaît plutôt que d'afficher « À compléter »
  [/^[ \t]*<tr><th scope="row">Fabrication<\/th><td><span class="slot-texte">À compléter<\/span><\/td><\/tr>[ \t]*\r?\n/m, 'fabrication'],
];
const INTERDITS = [/Photo provisoire/i, /class="provisoire"/, /@studio_knitly</i, /Version de test/i, /Note de (maquette|version)/i, /notes bleues/i, /À compléter/i, /class="maquette/, /class="note"/, /id="notes"/];

const bilan = [];
for (const n of fs.readdirSync(sortie).filter((f) => f.endsWith('.html'))) {
  const f = path.join(sortie, n);
  let s = fs.readFileSync(f, 'utf8');
  const compte = {};
  for (const [re, nom] of RETRAITS) {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    s = s.replace(g, () => { compte[nom] = (compte[nom] || 0) + 1; return ''; });
  }
  fs.writeFileSync(f, s);
  const restes = INTERDITS.filter((re) => re.test(s)).map(String);
  if (restes.length) { console.error('ÉCHEC ' + n + ' contient encore : ' + restes.join(', ')); process.exitCode = 1; }
  if (Object.keys(compte).length) bilan.push(n + ' : ' + Object.entries(compte).map(([k, v]) => v + ' ' + k).join(', '));
}

// les scripts ne doivent plus parler de version de test non plus
for (const d of ['js']) {
  for (const n of fs.readdirSync(path.join(sortie, d))) {
    const s = fs.readFileSync(path.join(sortie, d, n), 'utf8');
    if (/Version de test\s*:/.test(s)) { console.error('ÉCHEC ' + d + '/' + n + ' affiche encore un message de version de test'); process.exitCode = 1; }
  }
}

let taille = 0, nb = 0;
(function mesurer(d) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n), st = fs.statSync(p); if (st.isDirectory()) mesurer(p); else { taille += st.size; nb++; } } })(sortie);
console.log(bilan.join('\n'));
console.log('Version publiable prête : ' + path.relative(process.cwd(), sortie) + ' (' + nb + ' fichiers, ' + (taille / 1048576).toFixed(1) + ' Mo)');
if (process.exitCode) console.error('Des mentions de test restent : à corriger avant toute publication.');
