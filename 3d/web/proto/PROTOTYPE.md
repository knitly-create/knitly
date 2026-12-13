# Prototype interactif Three.js : insertion du téléphone (étape 2)

Prototype privé, hors site de production (ni Netlify ni knitly.fr). Il rejoue dans le navigateur la séquence
d'insertion validée (292 images, `render/INSERTION.md`) sans la modifier : mêmes positions du tissu, même trajectoire
du téléphone, même tricot V3d recalé ed3574, même iPhone GEOM 2 bleu clair, même studio B.

## Construction

```
/opt/bpy53/bin/python web/exporter_insertion.py            # simulation validée -> web/insertion/ (lecture seule des sources)
IPHONE_GEOM=2 /opt/bpy53/bin/python render/export_gltf.py -- bleu && node web/finir_glb.mjs geom2_bleu
ALB_BRUT=1 MATIERE=knit_v3d SORTIE=tricot_v3d /opt/bpy53/bin/python web/cuire_tricot.py -- 1024
bash web/proto/construire.sh                                 # -> web/proto/dist/ (app.js + données), non versionné
```

`dist/local.html` sert aux essais locaux (`python3 -m http.server` dans `dist/`). Paramètres d'essai :
`?test&w=1600&h=1200&t=95&vue=heros` (rendu fixe, sans amorti, pour comparer aux images clés Cycles).

## Données (6,1 Mo au total)

L'hébergement privé n'accepte pas les fichiers binaires bruts : les données voyagent dans de vrais PNG
(« conteneurs KNT1 », octets dans les pixels, somme de contrôle), décodés sans canvas.

| fichier | contenu | taille |
|---|---|---|
| `anim_0..3.png` | positions des 12 832 sommets, 292 images, quantifiées à 0,02 mm, prédiction d'ordre 2 | 3,6 Mo |
| `topo.png` | triangles, coutures UV, relief, bords de la fente (cordons) | 254 Ko |
| `ecrase.png` | relief écrasé au contact du téléphone, par image | 20 Ko |
| `telephone.png` | iPhone GEOM 2 bleu (glTF meshopt, textures WebP) | 170 Ko |
| `tricot_*.webp` | normales des mailles ; albédo brut, occlusion, hauteur | 2,2 Mo |

L'animation se charge par morceaux : la première partie suffit pour commencer.

## Rendu temps réel et écarts connus avec Cycles

- Tricot : deux surfaces (endroit décalé de la hauteur moyenne des mailles, envers mat et sombre) et cordons de fente
  reconstruits à chaque image comme `insertion.cordons` (rayon épaissi du relief Cycles). Le relief n'est pas déplacé
  (normales + occlusion + cavité) : en vue très rasante, les mailles sont moins en relief que dans Cycles.
- Recalage mesuré sur l'image clé héros 96 (`RECAL` dans `src/tricot.js`) : creux des mailles, vert et bleu de
  l'albédo réduits (la diffusion rouge et l'auto-ombrage du déplacement n'existent pas en temps réel), lustre et reflet
  un peu réduits. Superposition à 50 % avec les rendus Cycles : géométrie et cadrage identiques.
- Lumière : les 4 boîtes du studio B cuites en carte d'environnement pour la pochette et le téléphone ; pour le sol,
  éclairement exact de chaque boîte selon la distance (dégradé du fond comme Cycles, sans facteur de réglage).
  Ombre douce de la boîte principale (VSM), atténuée quand le téléphone est haut (la grande boîte de Cycles la dissout).
- Téléphone : rugosités perdues à l'export glTF rétablies (verre dépoli 0,34, aluminium 0,39) ; verres plats sans
  transmission (verre additif : intérieur noir des objectifs, comme GEOM 2) ; pas de grain microbillé ni de fibres.

## Commandes

- Défilement (molette, glisser vertical au doigt) : avance ou recule l'insertion, avec amorti.
- Glisser : tourner (souris : libre ; doigt : horizontal) ; pincer ou Ctrl + molette : zoomer vers le point visé ;
  double-clic ou double tape : rapprocher ; clic droit ou Maj + glisser : déplacer.
- « Explorer librement » : la page ne défile plus, orbite complète, molette = zoom, réglette = temps.
- Vues : ensemble, mailles (gros plan sous la pointe du V), objectifs (suit le bloc photo pendant l'animation).
- « i » : images par seconde, temps de rendu, résolution. La résolution baisse d'elle-même sous 40 i/s.

## Essais faits (navigateur sans carte graphique, rendu logiciel)

- Images clés 96, 122, 165, 228, 292 en vue héros et fente, comparées aux rendus Cycles validés.
- Défilement aller (1 → 292) puis retour (292 → 1) à la molette, rotation pendant l'insertion puis reprise du
  défilement, vues prédéfinies, zoom, angles dessus / arrière / côté / rasant : aucune erreur de console.
- Smartphone émulé (iPhone 13) : glisser vertical (défile et anime), horizontal (tourne sans défiler), pincer
  (zoom sans défiler), retour en arrière, mode libre. Rotation au doigt jugée trop vive : ramenée à environ un tour
  pour 1,6 largeur d'écran, élan calculé en radians par seconde.
- Planche `comparaison_blender_navigateur.jpg` : Cycles validé et navigateur côte à côte, vues héros et fente.
- Coût de la déformation : 2,4 ms par image sur ce serveur (environ 7 à 12 ms attendues sur téléphone).
- Non mesurable ici : la fluidité réelle (le rendu logiciel tourne à 1 à 5 i/s). À vérifier sur appareils réels avec « i ».
