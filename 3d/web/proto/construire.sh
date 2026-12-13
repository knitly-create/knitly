#!/bin/bash
# Assemble le prototype dans proto/dist/ : app.js (Three.js + code, un seul fichier), page, données de l'insertion, cartes du tricot.
set -e
cd "$(dirname "$0")"
D=dist; mkdir -p $D
../node_modules/.bin/esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile=$D/app.js --log-level=warning
cp index.html $D/index.html
cp ../insertion/{topo,ecrase,telephone,anim_0,anim_1,anim_2,anim_3}.png ../insertion/scene.json $D/
cp ../tricot_v3d/tricot_normale.webp $D/tricot_normale.webp
cp ../tricot_v3d/tricot_donnees_rgb.webp $D/tricot_donnees.webp
# page autonome pour les essais locaux (l'hébergement ajoute lui-même le squelette HTML)
{ echo '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>'; cat index.html; echo '</body></html>'; } > $D/local.html
ls -la $D | awk '{print $5, $9}'
