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
  le tricot en reflet, le temps réel seulement le studio).
- Bagues d'objectif : les points noirs sur leur bord (visibles à tous les niveaux) venaient de l'anisotropie exportée de
  Blender (intensité 0,01) sur des pièces sans UV ni tangentes ; three.js en tirait un repère indéfini. Elle est retirée au
  chargement sur ces pièces : bord net, aspect inchangé (rendu héros 1560×1170 avant et après).
- Lumière : les 4 boîtes du studio B et le sol éclairé cuits en carte d'environnement ; sol : éclairement exact de chaque
  boîte ; ombre douce de la boîte principale (VSM), atténuée quand le téléphone est haut.
- Téléphone : version web propre (`iphone18pro_geom2_bleu.web.glb`, positions 16 bits sur une grille commune à toutes les
  pièces, normales 12 bits) ; logo et joint du verre arrière décalés en profondeur (plus de scintillement de loin).
- Planche `comparaison_blender_navigateur_v3.jpg` : héros 228, fente 165, mailles, bloc photo, vue rasante.

## Niveaux de rendu selon l'appareil (`src/niveaux.js`)

La qualité tient en deux réglages : le **niveau** (relief, ombre, occlusion) et la **définition** (pixels calculés par
point d'écran). Un écran ×3 rendu en ×1 affiche une image étirée trois fois dans chaque sens, donc floue, quel que soit
le niveau : c'était le défaut vu sur iPhone 15 Pro (rapport du 14/12 : niveau bas, ×1, 393×739 px pour un écran de
1179×2217).

| niveau | relief réel | ombre | occlusion GTAO | anticrénelage |
|---|---|---|---|---|
| ultra | oui, carreaux fins | 2048 | 16 échantillons | MSAA 4 (cible hors écran) |
| haut | oui | 1024 | 12 échantillons | MSAA 4 |
| moyen | oui, carreaux larges | 1024 | non | MSAA 4 |
| bas | non (normales seules) | 512 | non | MSAA 4 |

Échelle des crans, du plus léger au plus beau, définition plafonnée par celle de l'écran (les crans identiques sont
fusionnés), rangés par coût mesuré sur iPhone : bas ×1, moyen ×1,5, moyen ×2, haut ×1,5, haut ×1,75, haut ×2, ultra ×2,
ultra ×2,5, ultra ×3. Sur un écran ×1 : bas, moyen, haut, ultra en ×1, puis ultra ×2 suréchantillonné. Moyen ×2, haut ×1,5 et ×1,75 ont été ajoutés
après les bancs sur iPhone 15 Pro.

Plafond de triangles du relief (`tris` : ultra 500 000, haut 200 000, moyen 160 000). À mi-distance toute la pochette
est dans le champ et le relief fin y montait à 430 000 triangles : c'est ce qui faisait tomber haut ×1,5 à 25 images/s
pendant le test prolongé sur iPhone. Au-delà du plafond, les carreaux grossissent d'un cran (la carte de normales porte
le détail à cette distance) ; en gros plan le relief reste au plus fin (haut : carreaux de 6, 118 000 triangles). Toute l'image passe par une cible hors écran multiéchantillonnée (mêmes tons et même fond à tous les niveaux) ; la
toile elle-même n'a plus d'antialiasing (sur un écran ×3, son tampon inutile coûtait environ 80 Mo).

Banc complet sur iPhone 15 Pro (app Claude, 14/12, appareil froid à la fin) :

| cran | insertion | rotation | gros plan mailles | verdict |
|---|---|---|---|---|
| bas ×1 | 60 | 60 | 60 | fluide, flou |
| moyen ×1,5 | 60 | 60 | 60 | fluide ; 5 min à 59,8-60 i/s |
| haut ×2 | 51 | 54 | 36 | trop lourd en gros plan |
| ultra ×2 | 40 | 42 | 29 | trop lourd |
| ultra ×2,5 | 17 | 12 | 10 | trop lourd |
| ultra ×3 | 11 | 10 | 9 | trop lourd |

Second banc (crans intermédiaires, coût réel d'une image attendue jusqu'au bout) : moyen ×1,5 : 8 ms ; haut ×1,5 : 14 ms
(16 en gros plan) ; haut ×1,75 : 17-20 ms ; haut ×2 : 21-24 ms. Décomposition du gros plan en haut ×1,75 : 20 ms, 7 ms
sans occlusion, 19 ms avec un relief moins fin : sur iPhone, l'occlusion (GTAO) est la dépense principale. Haut ×1,5
fluide sur les séquences mais 25 images/s pendant les 5 minutes (relief à mi-distance, corrigé par le plafond).

Troisième banc iPhone et banc PC : voir `validation/VALIDATION_3D.md` (moyen ×2 : 60 images/s sur toutes les séquences,
10-12 ms par image, 53-55 images/s pendant 5 minutes de manipulation continue, appareil froid ; PC GTX 1660 : ultra ×2
suréchantillonné à 75 images/s partout et pendant 5 minutes).

Départ (`choisirDepart`) : iPhone à écran ×3 de 393 points et plus (14 Pro et suivants) : `DEPART_IPHONE_RECENT`
= moyen ×2 ; autres iPhone : moyen ×1,5 ; iPad : moyen ×2 ; Adreno 730+ : ultra ×2 ; Adreno 640+ et Mali/Immortalis
récents : haut ×2 ; ordinateur avec carte dédiée ou puce Apple M : ultra ×2 (suréchantillonné sur un écran ×1) ;
graphique intégré : haut ; rendu logiciel ou ≤ 2 Go : bas. Descente aussi quand plus d'une image sur quatre arrive en
retard (plus de 20 ms) malgré une bonne médiane.

Descente (`Gouverneur`) : Safari limite volontairement l'animation à 30 images/s dans un cadre intégré d'une autre
origine tant qu'on ne l'a pas touché (la page dans claude.ai), en mode économie d'énergie et quand le téléphone chauffe.
C'est ce qui avait fait descendre l'iPhone de haut à bas (29 images/s mesurées au démarrage, 60 ensuite). Désormais :
avant le premier geste, on ne descend que sous 20 images/s ; après, sous 40 images/s on descend d'un cran, et si la
descente ne rend pas l'animation plus rapide **et** que les images restent calées sur 33 ms (médiane 32-35 ms, 95 %
sous 36,5 ms : la signature de la limite), on remonte et on garde la qualité. Sur iPhone, une puce trop lente donne des
écarts dispersés (ultra ×2 en gros plan : médiane 34 ms, 95 % sous 41 ms) : la première version les prenait pour la
limite et remontait à tort. Après le premier geste, 3 s sans décision (sur iPhone la limite ne se lève pas tout de
suite : 29 images/s mesurées une seconde après, d'où une descente à tort vers bas ×1 au second banc) ; et si une
descente décidée sur des images calées à 33 ms donne 60 images/s, on remonte une fois pour mesurer de nouveau. Jamais de
remontée « pour essayer ». Le journal des décisions figure dans les rapports. Reproduit et vérifié en limitant
l'animation à 30 images/s dans le navigateur de test : sans geste, le cran reste ; avec gestes, descente puis remontée.

`?niveau=bas|moyen|haut|ultra` (et `&ratio=`) impose un cran, `?depart=` fixe seulement le départ.

Mémoire graphique épuisée (contexte WebGL perdu) : message « Rechargement en qualité allégée » puis redémarrage un cran
plus bas, retenu pour l'onglet ; au cran le plus bas, message sans rechargement (pas de boucle). Vérifié en provoquant la
perte du contexte.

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

## Bancs d'essai (bouton « i »)

- **Test rapide** (environ 20 s) au cran en cours : insertion, rotation pendant l'insertion, zoom sur les mailles, zoom
  sur le bloc photo ; images/s, médiane, 95e centile, saccades, chargement. « Enregistrer le rapport » (claude.ai) ou
  « Copier le rapport ».
- **Banc complet** (environ 7 min, sans intervention) : chaque cran de l'appareil est mesuré sur le même parcours
  (insertion, rotation pendant l'insertion, insertion vue de plus près, zoom mailles) ; sur un écran ×1, ultra en ×2 (suréchantillonné) en plus ;
  sur un écran ×3, ultra ×3 avec antialiasing ×2 en plus. Une capture est prise à chaque cran à une vue fixe (caméra
  héros Blender, image 228, cadre 4:3 de 520×390 points, définition du cran), plus les gros plans mailles et
  objectifs (image 292, caméras de la planche Cycles v3) au cran le plus léger et au cran retenu. Cran retenu : le plus
  beau qui tient 60 images/s (médiane ≤ 17,6 ms, 95 % sous 25 ms, au plus 2 à-coups par séquence). Pour chaque cran, le
  coût réel d'une image est aussi relevé (images rendues à la suite, chacune attendue jusqu'au bout) : à 60 images/s
  l'écran ne dit pas la marge, ce coût la dit. Au premier cran trop lourd, le gros plan est décomposé (sans occlusion,
  relief moins fin) pour savoir quoi alléger. Après deux crans de suite sous 30 images/s, les suivants ne sont pas
  essayés. Puis 5 minutes
  d'affilée à ce cran (insertion aller-retour, rotation continue, rapprochements) par tranches de 15 s : stabilité,
  échauffement, limite à 30 images/s éventuelle. Mémoire graphique estimée, étapes et fichiers du chargement. Le
  rapport (collection `rapports`) puis les captures (stockage de fichiers de l'artefact) s'enregistrent seuls à la fin ;
  une question sur la chaleur de l'appareil complète le rapport. `?banc=court` : version raccourcie pour les essais.
- `planche_appareils.py` assemble les captures de plusieurs appareils en une planche côte à côte (vues entières à la
  même taille, détails agrandis au même endroit).

## Dépendances et hébergement indépendant

- Aucune ressource externe : Three.js 0.187, décodeur meshopt et fflate sont inclus dans `app.js` ; polices système ;
  aucune requête hors du dossier (vérifié en bloquant tout autre hôte). `window.claude` est facultatif (seul
  l'enregistrement des rapports et des captures du banc l'utilise).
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
