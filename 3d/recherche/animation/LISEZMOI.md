# Banc d'essai : animation du tricot dans le navigateur (hors site)

Ce banc sert à **comparer les façons de rejouer une simulation de tissu Blender dans Three.js**. Il ne fait pas partie du site.
Les conclusions et les chiffres sont dans `3d/AUDIT_INTERACTIF.md`.

## Chaîne

1. `sim_frames.py` : rejoue la simulation validée de `render/pochette_v2.py` (le téléphone grandit dans la pochette, 90 images).
   Il capture les positions à chaque image dans `donnees/frames.npy`. Le fichier `render/output/pochette_v2.blend` n'est pas modifié.
2. `sim_glisse.py` : variante plus dure (150 images). Le téléphone entre à 9 cm puis glisse jusqu'à sa place, et la bosse se déplace dans le tissu.
   Sortie : `donnees/frames_glisse.npy`.
3. `topo.py` : écrit les triangles et les UV de la pochette simulée (`donnees/web/tri.bin`, `uv.bin`, `topo.json`).
4. `prep.py K fichier.npy` : prépare les 3 variantes web dans `donnees/web/` :
   - VAT v2 (64 bits par sommet et par image : position 3 × 14 bits, normale octaédrique 11 + 11 bits) ;
   - cibles de forme (une par image) ;
   - base ACP (K formes).
5. `compare.py fichier.npy` : tailles et erreurs de chaque méthode (ACP, squelette, VAT).
6. `banc_anim.html?m=vat|morph|pca&f=0..1` : rejoue la même déformation dans Three.js r187 (`3d/web/node_modules`, installé par `npm install` dans `3d/web`).
   - `capture.cjs` le photographie dans Chromium sans écran.
   - Il sert le dossier `3d/` et affiche un temps de préparation.
   - Usage, depuis ce dossier : `node capture.cjs 'recherche/animation/banc_anim.html?m=vat&f=0.57' vat.png`.

## Commandes

```bash
cd 3d/recherche/animation
/opt/bpy53/bin/python sim_frames.py          # ~80 s ; écrit aussi donnees/pochette_v2.blend (topologie)
/opt/bpy53/bin/python sim_glisse.py          # ~140 s sur 4 cœurs
/opt/bpy53/bin/python topo.py
/opt/bpy53/bin/python prep.py 16 donnees/frames_glisse.npy
node capture.cjs 'recherche/animation/banc_anim.html?m=vat&f=0.57' vat.png
```

`donnees/` n'est pas versionné : environ 80 Mo, régénérables en quelques minutes.
Le dossier de travail peut être changé avec la variable `ANIM_DIR`.

## Piège trouvé

Sans attribut `normal` sur la géométrie, Three.js passe d'office en **ombrage plat**, même si le shader fournit la normale. Cela donne des facettes et un faux « grain ».
Le banc fournit donc la normale de repos, qui est remplacée dans le shader.
C'est la comparaison automatique au pixel avec la référence exacte qui l'a révélé.
