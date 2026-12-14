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

## Données (6,8 Mo avec le programme)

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

- Tricot : relief réel des mailles (déplacement calculé sur la carte graphique, par carreaux, plus fin de près), cordons
  de fente reconstruits à chaque image comme `insertion.cordons`, envers mat et sombre. Occlusion ambiante GTAO tirée de
  la profondeur, rendu en virgule flottante, tons AgX.
- Recalage 2 (`RECAL` dans `src/tricot.js`) : creux cuits réduits de moitié car le relief et la GTAO assombrissent déjà
  les trous (gros plan sous la pointe du V : 5e centile de luminance 58, Cycles 60) ; vue héros 96 : écart de couleur 42
  sur les trois zones de tricot (46 avant). Restent : vert un peu fort au milieu de la pochette, dos du téléphone un peu
  sombre (152 contre 167), pas de duvet (800 000 fibres dans Cycles), bague des objectifs moins brillante (Cycles y voit
  le tricot en reflet, le temps réel seulement le studio), un très fin jour noir au bas d'une bague en gros plan extrême.
- Lumière : les 4 boîtes du studio B et le sol éclairé cuits en carte d'environnement ; sol : éclairement exact de chaque
  boîte ; ombre douce de la boîte principale (VSM), atténuée quand le téléphone est haut.
- Téléphone : version web propre (`iphone18pro_geom2_bleu.web.glb`, positions 16 bits sur une grille commune à toutes les
  pièces, normales 12 bits) ; logo et joint du verre arrière décalés en profondeur (plus de scintillement de loin).
- Planche `comparaison_blender_navigateur_v3.jpg` : héros 228, fente 165, mailles, bloc photo, vue rasante.

## Niveaux de rendu selon l'appareil (`src/niveaux.js`)

| niveau | résolution max | relief réel | ombre | occlusion GTAO | anticrénelage |
|---|---|---|---|---|---|
| ultra | ×2 | oui, carreaux fins | 2048 | 16 échantillons | MSAA 4 |
| haut | ×2 | oui | 1024 | 12 échantillons | MSAA 4 |
| moyen | ×1,5 | oui, carreaux larges | 1024 | non | MSAA 4 |
| bas | ×1 | non (normales seules) | 512 | non | non |

Choix au démarrage d'après la carte graphique (Apple mobile : haut ; Adreno 640+ : haut ; Mali/Immortalis récents :
haut ; ordinateur avec carte dédiée ou Apple M : ultra ; rendu logiciel ou ≤ 2 Go : bas). Ensuite la fluidité est
mesurée en mouvement ; sous ~40 i/s (haut, ultra) ou ~30 i/s, on descend d'un niveau, jamais de remontée automatique.
La qualité de référence n'est pas réduite pour les appareils capables. `?niveau=bas|moyen|haut|ultra` impose un niveau,
`?depart=ultra` fixe seulement le départ (essai de la descente).

Replis : sans `DecompressionStream` (Safari < 16.4) décompression par fflate ; sans rendu flottant (rare), éclairage du
studio par sonde en harmoniques sphériques lue sur deux captures 8 bits, ombres PCF, pas de GTAO.

## Commandes

- Défilement (molette, glisser vertical au doigt) : avance ou recule l'insertion, avec amorti. Tant que la caméra n'a pas
  été touchée, le cadrage suit l'insertion (large au début, resserré quand le téléphone entre dans la fente).
- Glisser : tourner (souris : libre ; doigt : horizontal, la page ne défile pas) ; pincer ou Ctrl + molette : zoom
  précis vers le point visé (pas bornés) ; double-clic ou double tape : rapprocher ; clic droit ou Maj + glisser : déplacer.
- Boutons « − » et « + » (ordinateur), clavier : ← → tourner, ↑ ↓ incliner (mode libre), + − zoom, 0 vue d'ensemble.
- « Explorer librement » : la page ne défile plus, orbite complète, molette = zoom, réglette = temps.
- Vues : ensemble, mailles (gros plan sous la pointe du V). Pas de vue « objectifs » : le visiteur zoome où il veut.
- « i » : fluidité mesurée en mouvement, niveau de rendu et carte graphique, bouton « Tester cet appareil ».
- Interface : barre du haut, légende et réglette du bas ; le produit est cadré entre les deux sur tout écran.

## Banc d'essai (« Tester cet appareil »)

Environ 20 s : insertion, rotation pendant l'insertion, zoom sur les mailles, zoom sur le bloc photo ; images/s,
médiane, 95e centile, saccades, temps de chargement. Deux questions au doigt (rotation sans défilement, pincement).
« Enregistrer le rapport » l'ajoute à la base privée de la page (collection `rapports`, seulement sur claude.ai) ;
« Copier le rapport » le met dans le presse-papiers (partout).

## Dépendances et hébergement indépendant

- Aucune ressource externe : Three.js 0.187, décodeur meshopt et fflate sont inclus dans `app.js` ; polices système ;
  aucune requête hors du dossier (vérifié en bloquant tout autre hôte). `window.claude` est facultatif (seul
  l'enregistrement des rapports l'utilise).
- Exigences navigateur : WebGL 2. Le reste a un repli (voir plus haut).
- `construire.sh` produit aussi `paquet/` (6,8 Mo, non versionné, régénéré par le script) : une vraie page `index.html`
  (non indexée) et ses 11 fichiers, à copier tel quel sur n'importe quel hébergement statique (aucun serveur
  applicatif, aucun réglage particulier ; la compression gzip ou brotli d'`app.js` est un plus).
- Reconstruire : `cd web && npm ci && bash proto/construire.sh`. Téléphone web seul :
  `WEB_SEUL=1 node web/finir_glb.mjs geom2_bleu && python3 web/telephone_png.py`.

## Essais faits (navigateur sans carte graphique, rendu logiciel)

- Écrans : ordinateur 1440×900 et 1280×720, iPad Mini, iPhone 13, iPhone SE, Pixel 7 : aucune erreur, produit jamais
  sous une commande (début, milieu, fin de l'insertion).
- Gestes (événements tactiles réels via le protocole du navigateur, souris, molette, clavier) : 10 essais sur 10 —
  glisser horizontal = rotation sans défilement ; vertical = défilement de l'insertion sans rotation ; pincer = zoom sans
  défilement ; mode libre : vertical = inclinaison ; souris : rotation, molette = insertion, Ctrl + molette = zoom,
  clic droit = déplacement ; clavier.
- Niveaux : les quatre se chargent sans erreur ; descente automatique vérifiée (ultra → haut → moyen → bas sur rendu
  logiciel). Replis sans `DecompressionStream` et sans rendu flottant : sans erreur, produit éclairé.
- Banc d'essai complet sur iPhone émulé (rapport, questions, copie ; enregistrement indisponible hors claude.ai, message clair).
- Non mesurable ici : la fluidité réelle (le rendu logiciel tourne à 1 à 5 i/s). À mesurer sur vrais appareils avec
  « Tester cet appareil ».
