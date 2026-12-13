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
  - `oidn_util.py` : débruitage Intel OIDN commun à tous les rendus.
- `web/` (à venir, étape 4) : modèle glTF optimisé pour Three.js, produit à partir de `render/`.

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
```
