#!/bin/bash
# Module 3D du site : copie pilotable de la version validée (web/proto), assemblée dans le dossier de la maquette.
# Usage : bash construire.sh [dossier de sortie]   (par défaut : refonte/maquette/3d)
set -e
cd "$(dirname "$0")"
D=${1:-../../../refonte/maquette/3d}; mkdir -p "$D"
../node_modules/.bin/esbuild src/main.js --bundle --minify --format=iife --target=es2020 --outfile="$D/app.js" --log-level=warning
cp ../insertion/{topo,ecrase,telephone,anim_0,anim_1,anim_2,anim_3}.png ../insertion/scene.json "$D/"
cp ../tricot_v3d/tricot_normale.webp "$D/tricot_normale.webp"
cp ../tricot_v3d/tricot_donnees_rgb.webp "$D/tricot_donnees.webp"
# vraie page (elle est chargée dans un cadre par la page du site)
{ echo '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex">'
  grep -e '^<title>' index.html; echo '</head><body>'
  grep -v -e '^<title>' -e '^<meta name="claude:' index.html; echo '</body></html>'; } > "$D/index.html"
ls -la "$D" | awk '{print $5, $9}'
