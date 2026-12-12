# Knitly 3D

Production 3D de la pochette, séparée du site (aucun fichier du site n'est utilisé ici).

- `render/` : ressources **photoréalistes** (Blender + Cycles). Jamais envoyées telles quelles au site.
  - `pochette_sim.py` : construit la pochette 40 cm, simule le tissu autour du téléphone, rend et débruite.
  - `make_knit_texture.py` : fabrique la matière à partir d'une photo macro du vrai tricot.
  - `textures/` : matière tricot (albédo + relief) tirée de la photo.
  - `output/pochette_sim.blend` : forme simulée sauvegardée ; `output/*.png` : rendus validés.
- `web/` (à venir, étape 4) : modèle glTF optimisé pour Three.js, produit à partir de `render/`.

## Relancer sur une nouvelle session
```
bash 3d/setup_blender.sh                        # installe Blender 4.0 + Intel Open Image Denoise
cd 3d/render
blender -b -P pochette_sim.py -- sim            # simulation (~1 min)
OIDN=oidnDenoise blender -b -P pochette_sim.py -- flat 1600 256 60000
OIDN=oidnDenoise blender -b -P pochette_sim.py -- close 1600 256 60000
```
