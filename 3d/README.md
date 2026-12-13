# Knitly 3D

Production 3D de la pochette, séparée du site (aucun fichier du site n'est utilisé ici).

- `render/` : ressources **photoréalistes** (Blender + Cycles). Jamais envoyées telles quelles au site.
  - `pochette_sim.py` : construit la pochette 40 cm, simule le tissu autour du téléphone, rend et débruite.
  - `make_knit_texture.py` : fabrique la matière à partir d'une photo macro du vrai tricot.
  - `textures/` : matière tricot (albédo + relief) tirée de la photo.
  - `output/pochette_sim.blend` : forme simulée sauvegardée ; `output/*.png` : rendus validés.
  - `yarn/` : **matière au niveau du fil** (en cours de validation). Le tricot est modélisé fil par fil,
    mesuré sur la photo à plat du produit : côte de 6,8 mm (6 colonnes endroit + 1 creux envers),
    fil de 0,33 mm, un petit jour dans le creux toutes les 6 rangées. Duvet de coton en fibres réelles.
    - `relax_rib.py` : forme d'une rangée de mailles par relaxation physique (tension du fil + contacts).
    - `gen_tile.py` : tuile raccordable 2 côtes x 12 rangées (irrégularités naturelles périodiques).
    - `yarn_swatch.py` : rendu macro de comparaison avec les photos du produit.
    - `bake_tile.py` + `fix_maps.py` : cuisson de la matière V2 (validée) en cartes raccordables 4096 px
      → `textures/knit_v2_height.exr` (relief), `knit_v2_normal.png` (normales OpenGL), `knit_v2_albedo.png`,
      `knit_v2_mask.png` (jours), `knit_v2.json` (échelle). Mêmes cartes pour Cycles et, réduites, pour Three.js.
  - `pochette_v2.py` : **pochette complète V2** — matière V2 en relief réel (déplacement adaptatif Cycles),
    UV dépliées en continu autour des bords (13 tuiles entières), iPhone 18 Pro (`iphone18pro.py`),
    simulation plus fine (35 x 181 par épaisseur), studio (fond papier, boîte à lumière, réflecteur, contre-jour).
    `output/pochette_sim.blend` (forme validée de l'étape 1) n'est pas modifié ; la V2 est dans `output/pochette_v2.blend`.
    Fente : elle traverse les deux épaisseurs **sans les relier** (comme le vrai produit : le téléphone se glisse
    entre les épaisseurs et son bloc photo reste visible dans le V, en partie sous la bande gauche). Les bords
    libres reçoivent au rendu une lisière roulée (cordon tricoté de 3 mm). Lumière `LUMIERE=B` (défaut) ou `A`.
  - `iphone18pro.py` : **iPhone 18 Pro** (coloris `bleu`, `blanc` ou `bordeaux`) reproduit d'après les photos officielles Apple fournies
    (gardées en local dans `references/`, non versionnées) et les dimensions officielles 150,0 x 71,9 x 8,75 mm :
    plateau photo pleine largeur aux coins concentriques, 3 objectifs en puits (bague à chanfrein poli diamant,
    lunette noire, saphir, lentille frontale en verre, fût noir étagé, lentilles intérieures traitées), flash
    (anneau inox bombé, réflecteur étagé brossé en cercles, lentille centrale), LiDAR, micro, verre dépoli serti,
    logo, boutons, bandes d'antenne. Dans la pochette : `IPHONE=bleu|blanc|bordeaux` (défaut `bleu`).
    Le Camera Control n'est pas modélisé en GEOM 1 (invisible sur les premières références). Utilisé par `pochette_v2.py`
    (collisionneurs : corps + plateau + bagues). Rendus de contrôle : `renders/iphone18pro-controle-*.jpg`.
    **Deux versions** (`IPHONE_GEOM`) :
    - `1` : modèle des rendus validés (pochette V2/V3d). `pochette_v2.py` et `export_gltf.py` le gardent par défaut,
      car la simulation de tissu a été calculée autour de lui. Inchangé (vérifié sommet par sommet).
    - `2` (défaut du module) : recalé sur les vues Apple détaillées (références v2, dos + profil à 4,17 px/mm) :
      plateau 2,85 mm au congé en S, bagues 2,1 mm au-dessus, Camera Control (cadre poli + cristal), dessous
      (USB-C 9,3 x 3,1 mm, vis, 2 x 5 trous), tiroir SIM, boutons 3,4 mm (jour sombre, chanfrein poli, dessus anodisé),
      dalle d'écran (bord noir 1,4 mm, Dynamic Island 15,2 x 5,5 mm ; `ECRAN=allume` affiche un fond d'écran original
      Knitly, éteint par défaut), objectifs noirs comme sur les photos (verres antireflet, sans dispersion = sans bruit
      coloré), grain microbillé de l'aluminium et du verre.
  - `iphone_vues.py` (Blender 5.3) : vues de contrôle du téléphone seul, sur le même fond que les photos Apple.
    `dos|face|droit|gauche|dessous|dessus` = orthographiques à l'échelle (8 px/mm, à superposer aux références) ;
    `tq` = vue 3/4 perspective cadrée comme la photo Apple 58, éclairage studio produit (fond clair, objectifs noirs).
  - `oidn_util.py` : débruitage Intel OIDN commun à tous les rendus.
  - **Matière V3 (candidate, à valider)** : mêmes scripts, paramètres mesurés sur les photos du produit
    (côte ~6,8 mm à 5 colonnes, maille ~1,36 x 1,36 mm, fil 0,6 mm aplati et torsadé, jour toutes les 5 rangées).
    Les valeurs par défaut des scripts restent celles de la V2 (tuile V2 régénérée identique octet par octet).
    Rendu : `MATIERE=knit_v3` (défaut `knit_v2`), `RELIEF_K` (échelle du relief), vue `macro` (échelle de la maille).
    V3 forme des « galets » (fil trop large) : écartée. **V3d** (candidate actuelle) : fil 0,54 mm rond, brins légers,
    sillon étroit (`GW`), jours plus marqués, fibres torsadées dans le relief (`STRIES`), fil satiné
    (`KNIT_ROUGH`, `KNIT_SPEC`, `FIB_ROUGH`), teinte recalée sur la photo en main (`COLORIS=ed3574`).
- `AUDIT_3D.md` : audit du pipeline (outils, constats, architecture hybride recommandée, plan).
- `web/` : modèle web (Three.js), produit à partir de `render/` — rien ici n'est sur le site.
  - `../render/export_gltf.py` (Blender 5.3) : GLB propre du téléphone (booléens/biseaux appliqués, mètres,
    bandes d'antenne en géométrie, UV cylindriques pour le brossage circulaire) + rapport triangles.
  - `finir_glb.mjs` (Node) : couches minces des objectifs (KHR_materials_iridescence), anisotropie convertie,
    compression meshopt → `iphone18pro_{bleu,blanc}.web.glb` (~330 Ko, 67 000 triangles).
  - `cuire_tricot.py` (Blender 5.3) : tuile tricot pour le web (normales + albédo/occlusion/hauteur/masque), KTX2.
  - `visionneuse_test.html` : test hors site (studio cuit depuis les lumières Blender).

## Relancer sur une nouvelle session
```
bash 3d/setup_blender.sh                        # installe Blender 4.0 + Intel Open Image Denoise
cd 3d/render
blender -b -P pochette_sim.py -- sim            # simulation (~1 min)
OIDN=oidnDenoise blender -b -P pochette_sim.py -- flat 1600 256 60000
OIDN=oidnDenoise blender -b -P pochette_sim.py -- close 1600 256 60000
# matière fil par fil
cd yarn && pip install scipy
NW=7 PX=6.6 ZP=0.9 KX=0.01 python3 relax_rib.py 0.32   # (déjà fait : rib61_course.npy)
python3 gen_tile.py
OIDN=oidnDenoise blender -b -P yarn_swatch.py -- ../output/matiere_vue_produit.png 900 96 cf2d5a 70000
blender -b -P bake_tile.py && python3 fix_maps.py      # cartes de la matière (~10 min)
cd ..
EXPO=-0.35 blender -b -P iphone18pro.py -- dos 900 128 bleu   # contrôle de l'iPhone seul (~1 min)
/opt/bpy53/bin/python iphone_vues.py -- droit 8 64 bleu       # GEOM 2 : profil à 8 px/mm (~5 s)
NOM=iphone_geom2_tq_hd /opt/bpy53/bin/python iphone_vues.py -- tq 20 1024 bleu   # GEOM 2 : 3/4 HD (~10 min)
blender -b -P iphone18pro.py -- bloc 1400 128 bleu      # gros plan du bloc photo (~1-2 min)
blender -b -P pochette_v2.py -- sim                    # simulation V2 (~5 min)
VARIANTES=1 blender -b -P pochette_v2.py -- hero 1200 160 400000     # ~15-20 min (4 cœurs)
VARIANTES=1 blender -b -P pochette_v2.py -- close 1200 160 800000    # VARIANTES : + versions +0,4 / +0,8 IL
IPHONE=blanc NOM=pochette_v2_close_blanc blender -b -P pochette_v2.py -- close 1200 160 800000   # autre coloris
# matière V3 (candidate)
cd yarn && NW=6 PX=5.0 PG=0.5 CC=1.0 ZP=0.9 KX=0.01 SORTIE=rib51_v3 python3 relax_rib.py 0.44
COURSE=rib51_v3 PG=0.5 ROWS=10 JOUR=5 JOUR_K=0.75 APLAT=1.5 BRINS=3 NA=16 GROOVE=0.5 python3 gen_tile.py tile_v3
cd .. && MATIERE=knit_v3 TUILE=tile_v3 AO=0 blender -b -P yarn/bake_tile.py && MATIERE=knit_v3 python3 yarn/fix_maps.py
MATIERE=knit_v3 /opt/bpy53/bin/python pochette_v2.py -- macro 800 96 800000
# matière V3d (candidate actuelle)
cd yarn && NW=6 PX=5.0 PG=0.5 CC=1.0 ZP=0.75 KX=0.01 SORTIE=rib51_v3b python3 relax_rib.py 0.40
COURSE=rib51_v3b PG=0.5 ROWS=10 JOUR=5 JOUR_K=1.0 APLAT=1.12 BRINS=3 AMP_BRINS=0.05 NA=16 GROOVE=0.5 GW=0.55 python3 gen_tile.py tile_v3d
cd .. && MATIERE=knit_v3d TUILE=tile_v3d AO=0 STRIES=0.005 blender -b -P yarn/bake_tile.py && MATIERE=knit_v3d python3 yarn/fix_maps.py
IPHONE=bleu MATIERE=knit_v3d COLORIS=ed3574 KNIT_ROUGH=0.6 KNIT_SPEC=0.4 FIB_ROUGH=0.35 NOM=pochette_v3d_close_bleu /opt/bpy53/bin/python pochette_v2.py -- close 1200 160 800000
# identique, en une option : la référence officielle validée (V3d + teinte recalée), niveau minimum à venir
PRESET=v3d NOM=pochette_v3d_close_bleu /opt/bpy53/bin/python pochette_v2.py -- close 1200 160 800000
# web (Blender 5.3 en module Python : pip install bpy==5.3.1 dans /opt/bpy53 ; KTX-Software pour toktx)
/opt/bpy53/bin/python export_gltf.py -- bleu && /opt/bpy53/bin/python export_gltf.py -- blanc
cd ../web && npm install && node finir_glb.mjs bleu blanc && /opt/bpy53/bin/python cuire_tricot.py -- 2048
```

## Pour l'intégration web (étape suivante, Three.js)
- **Audit de l'expérience interactive** (ce qui marche, ce qui reste à construire, technologies comparées) : `AUDIT_INTERACTIF.md`.
- **Animation de la pochette : VAT retenu** (mesuré). Banc d'essai et scripts : `recherche/animation/` (voir son `LISEZMOI.md`).
  Three.js r187 est installé localement dans `web/` (`npm install`), sans dépendre d'un CDN.
- Le tissu est une grille de quads propre (2 épaisseurs + tranches), UV continues en unités de tuile :
  exportable tel quel en glTF, animable (clés de forme / squelette) sans retopologie. Les cordons de la
  fente sont des maillages séparés (générés depuis les bords libres), à exporter avec la pochette.
- Matière web = mêmes cartes que le rendu, réduites (2048 px) : `normalMap`, `aoMap`, couleur = teinte du
  coloris x albédo, `sheen` (MeshPhysicalMaterial). Le relief réel est remplacé par les normales cuites.
