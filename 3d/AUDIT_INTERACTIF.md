# Audit : expérience 3D interactive (13/12/2026)

Objectif final : sur le site, le visiteur **manipule vraiment la pochette**. Il la fait tourner à 360°, zoome sur les mailles et découvre le téléphone.
Au défilement, il voit **l'insertion** : la fente en V s'écarte, le téléphone se présente, glisse entre les deux épaisseurs, le tricot se déforme puis reprend sa forme.

Cet audit sépare ce qui est **seulement testé**, ce qui **marche vraiment dans un navigateur**, ce qui **n'existe que dans Blender** et ce qui **reste à construire**.
Tous les chiffres viennent de tests réels sur cette branche.

## 1. En bref

- **L'expérience interactive finale n'existe pas encore.**
  - Le seul objet affiché avec ses matières dans un navigateur est l'ancien téléphone (GEOM 1), sous un angle fixe.
  - Il n'y a ni rotation libre, ni zoom, ni défilement.
- **La pochette n'a jamais été affichée avec son tricot dans un navigateur.**
  - Elle n'est apparue qu'aujourd'hui, en rose uni, dans un banc d'essai d'animation.
- **L'insertion par la fente en V n'est pas encore simulée.**
  - Les simulations existantes font apparaître le téléphone dans la pochette, ou le font glisser à l'intérieur.
  - Elles ont servi à comparer les technologies, pas à montrer le geste final.
- **Technologie choisie après mesure : VAT (Vertex Animation Texture)**, détail en section 3.
  - Exact au centième de millimètre et une seule passe de dessin.
  - Environ 3,4 à 4,2 Mo à charger pour 150 images.
  - La pochette reste un vrai modèle 3D : on peut la tourner et zoomer à n'importe quel instant de l'animation.

## 2. État réel

### Seulement testé (preuve de faisabilité, pas un élément du produit)

| Test | Résultat |
| --- | --- |
| Export glTF du téléphone GEOM 1 → Three.js | 327 Ko compressé, ~80 % du rendu Cycles, même studio que Blender |
| Cartes de tricot V2 cuites pour le web (KTX2 2048 px) | 2,3 + 3,1 Mo, **jamais affichées** sur la pochette |
| Banc d'animation : même déformation rejouée de 3 façons | VAT identique à la référence (écart pixel moyen 0,02/255) ; détails section 3 |
| Vitesse dans Chromium sans carte graphique | 0,1 ms par image, prêt en 1,4–1,7 s. **Non représentatif d'un téléphone réel** |

### Marche vraiment dans un navigateur

- `web/visionneuse_test.html` : téléphone GEOM 1 bleu ou blanc, studio cuit depuis Blender, **caméra fixe**.
- `recherche/animation/banc_anim.html` : pochette simulée qui se déforme dans le temps.
  - Couleur unie, sans tricot ni téléphone, caméra fixe.
- Rien d'autre.

### N'existe que dans Blender (rendus Cycles)

- Téléphone **GEOM 2** (validé comme base) : rendus de contrôle et 3/4 HD.
- Tricot **V3d + ed3574** (référence officielle) : rendus macro et produit.
- Pochette simulée autour du téléphone (`pochette_v2.py`) : vues d'ensemble, gros plans, bleu et blanc.

### Reste à construire pour l'expérience finale

1. **Simulation de l'insertion par la fente en V** (Blender).
2. Export **GEOM 2** pour le web (l'exporteur est encore réglé sur GEOM 1).
3. Cuisson des cartes de tricot **V3d** pour le web (seule la V2 est cuite).
4. **Matière tricot temps réel** : relief, duvet, reflets satinés, comparée à Cycles sous plusieurs angles.
5. **Rotation libre et zoom**, avec limites pensées pour le gros plan sur les mailles.
6. **Animation pilotée par le défilement**, réversible (on remonte, le téléphone ressort).
7. **Tests sur vrais appareils** : ordinateur et téléphones, temps de chargement, fluidité, mémoire.
8. En complément éventuel : séquences Cycles précalculées (macro), sans remplacer la manipulation libre.

## 3. Comparaison des technologies de déformation (mesurée)

Deux simulations Blender réelles de la pochette (12 832 sommets) :

- **A** : le téléphone grandit dans la pochette (90 images).
- **B** : le téléphone glisse sur 9 cm et la bosse se déplace dans le tricot (150 images).

B ressemble à la vraie insertion.

| Méthode | Fidélité (B) | Poids (B) | Verdict |
| --- | --- | --- | --- |
| **Cibles de forme**, une par image | exacte | 46 Mo bruts, 62 Mo GPU | trop lourd pour un téléphone |
| **VAT** (positions + normales dans une texture) | exacte : 0,013 mm, 0,12° | **3,4–4,2 Mo** à charger, 15 Mo GPU | **retenu** |
| **Base ACP** (formes propres combinées) | bosse déformée : 8,2 mm (K=16), 2,9 mm (K=48) | 2,5–7,4 Mo | échoue sur une déformation qui voyage |
| **Squelette** (os, skinning) | p99 6,5 mm | léger | ne sait pas étirer les bords de la fente |
| **Simulation temps réel** dans le navigateur | collisions entre les deux épaisseurs non crédibles | léger | instable sur mobile, loin de Blender |
| **Vidéo / images précalculées** | parfaite | 15–30 Mo | **caméra figée** : incompatible avec la rotation libre |

Image : `render/renders/web-banc-animation-vat-morph-acp.jpg`. Écart moyen au pixel par rapport à la référence exacte :

- VAT : 0,03 % des pixels ;
- ACP : 0,36 % des pixels, soit 10 fois plus, et l'écart grandit pendant le glissement.

**Pourquoi VAT :**

- Il rejoue la simulation Blender **telle quelle**, quel que soit le mouvement du tissu.
- C'est une vraie géométrie 3D : rotation libre, zoom et éclairage restent justes **à chaque instant** de l'insertion.
- Le défilement pilote simplement l'image de la simulation (avant et arrière, avec interpolation entre images).
- Les UV ne bougent pas : le tricot cuit suit la déformation et s'étire comme le vrai tricot.
- Le téléphone reste un objet rigide séparé (son GLB), animé par une trajectoire exportée de la même simulation.
- Une seule passe de dessin pour la pochette.

**Ce que VAT exige :**

- WebGL 2 (tous les navigateurs actuels). Sans WebGL 2 : image fixe de repli.
- Les normales sont recalculées au chargement à partir des positions : 0 octet de plus à télécharger.
- Le chargement de l'animation se fait après l'affichage du modèle au repos.

**Défaut trouvé et corrigé** pendant le test :

- Three.js passait d'office en ombrage plat (facettes) quand la géométrie n'a pas de normale propre.
- La comparaison automatique au pixel avec la référence l'a révélé.
- Le même contrôle automatique servira à chaque étape.

## 4. Rôles : Blender et Three.js, une seule source

| | Blender | Three.js |
| --- | --- | --- |
| Rôle | modélisation, matières, simulation de tissu, cuisson, rendus photo, séquences éventuelles | le produit interactif : rotation, zoom, défilement |
| Géométrie | source unique | exportée de Blender (mêmes sommets, mêmes UV) |
| Tricot | V3d procédural (référence) | cartes cuites depuis V3d |
| Couleur | ed3574 | ed3574 (même valeur linéaire) |
| Lumière | studio Blender | même studio, cuit en HDR depuis Blender |
| Tonalité | AgX | AgX |

Contrôle systématique : la même caméra est rendue dans Cycles et dans Three.js, puis comparée. C'est déjà fait pour le téléphone, à faire pour la pochette.

## 5. Plan proposé (dans l'ordre, une validation à chaque étape)

1. **Simulation de l'insertion** autour du téléphone GEOM 2. Pas de mains visibles, comme dans ta description :
   - les bords de la fente sont écartés par des « doigts invisibles » ;
   - le téléphone se présente devant l'ouverture, puis glisse entre les deux épaisseurs ;
   - le tricot reprend sa forme.

   **Validation : 5 images clés en Cycles**, pas de séquence complète avant ton accord.
2. **Exports** : animation VAT de la pochette, trajectoire du téléphone, GLB GEOM 2, cartes V3d en KTX2.
3. **Matière tricot temps réel** comparée à Cycles : vue produit, 3/4, rasante, macro.
4. **Prototype privé** : rotation, zoom, défilement, insertion. Testable sur ton téléphone par un lien privé claude.ai, sans Netlify.
5. **Mesures sur vrais appareils** et réglage des niveaux de qualité, sans dégrader le rendu de référence.

## 6. Risques identifiés

- **Le tricot en très gros plan en temps réel** est le point le plus difficile. Parades :
  - cartes 4K et détail répété ;
  - duvet en couches ;
  - zoom limité à la distance où le rendu reste juste.
- **Les deux épaisseurs qui se touchent** pendant l'insertion peuvent rendre la simulation instable : plusieurs essais sont à prévoir. Chaque essai prend 1 à 3 minutes.
- **Les performances réelles** sont inconnues tant qu'on n'a pas testé sur un vrai téléphone. Ici, le rendu se fait sans carte graphique.
