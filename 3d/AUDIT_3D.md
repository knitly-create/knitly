# Audit technique 3D (13/12/2026)

Le but : une expérience 3D interactive, où la pochette et le téléphone bougent, pivotent, s'emboîtent et se regardent de près sans perdre leur réalisme.
Cet audit s'appuie sur des tests réels (rendus Blender 4.0 et 5.3, export glTF, affichage Three.js dans Chromium), pas seulement sur de la théorie.

> Suite : **`AUDIT_INTERACTIF.md`** (13/12/2026) fait le point précis sur l'expérience interactive finale (rotation, zoom, insertion au défilement) et compare les technologies d'animation, chiffres à l'appui.

## 1. En bref

- **Aucun skill ni connecteur payant n'apporte de vrai gain.** Les gains viennent d'outils libres et gratuits, déjà installés et testés : Blender 5.3, l'exporteur glTF, gltfpack et meshoptimizer, Three.js r187 et Playwright.
- **Blender 5.3.1 est installé à côté de 4.0.2** (dans `/opt/bpy53`). Les scripts marchent dans les deux versions.
  - La V2 ne rend pas à l'identique sous 5.3 : le relief est plus bosselé, le duvet moins visible et la lisière moins nette.
  - Je la recalibre sous 5.3 en la comparant aux **vraies photos du produit**, et je garde la version la plus fidèle.
- **La chaîne Blender → site 3D fonctionne.** L'iPhone s'exporte proprement : 66 950 triangles, 1,4 Mo brut, puis 560 Ko compressé (et 173 Ko en quantifié).
  - Dans le navigateur, avec un studio identique au rendu photo, il tient environ 80 % du rendu Cycles.
  - Les écarts sont identifiés (section 3).
- **Recommandation : une expérience hybride** (section 4).

## 2. Outils : état et utilité

| Outil | État | Rôle |
| --- | --- | --- |
| Blender 4.0.2 + Cycles (processeur) | en place | rendus photo actuels (V2 validée) |
| Blender 5.3.1 (module Python) | installé, testé | couche mince (traitements antireflet), dispersion, path guiding, *Diffuse Roughness*, tonalité *Khronos PBR Neutral* (identique à Three.js), exporteur glTF récent |
| OIDN (débruitage) | en place, externe | 5.3 n'embarque pas OIDN dans cette version : on garde le débruitage externe |
| Three.js r187 | testé | verre par transmission, couche mince (iridescence), vernis, anisotropie, tonalités AgX et Neutral |
| gltfpack 1.3 / meshoptimizer / gltf-transform 4.5 | installés | compression des modèles (÷ 2,5 sans perte visible, ÷ 8 en quantifié) |
| KTX2 / Basis (textures GPU) | à installer (gratuit) | textures tricot 4K compressées pour le GPU, indispensables sur mobile |
| Playwright + Chromium | en place | captures automatiques des tests web (la vitesse mesurée ici n'est pas celle d'un vrai téléphone) |
| Connecteurs Spline, Canva | non retenus | la génération 3D par IA est payante et moins précise que le modèle mesuré |
| « Blender MCP » (communautaire) | non retenu | il pilote un Blender avec interface ; ici je pilote déjà Blender directement par scripts |

## 3. Constats

### Téléphone
- **Mise à jour (références Apple v2 reçues) : version GEOM 2.** Mesuré sur la vue de dos + profil (4,17 px/mm) :
  épaisseur 8,88 mm, bloc photo 5,1 mm au total (plateau 2,85 mm au congé en S, bagues 2,1 mm au-dessus),
  bandes d'antenne à 16,1 et 132,5 mm du haut. Ajoutés : Camera Control, dessous (USB-C, vis, 2 x 5 trous),
  tiroir SIM, boutons recalés et élargis à 3,4 mm, écran (bord noir, Dynamic Island).
  - Superposition des contours rendu / photo Apple : profil et dos alignés à moins de 0,5 mm.
  - Objectifs : l'intérieur était gris et bruité (dispersion + verres trop réfléchissants). Avec des verres
    antireflet, la vue 3/4 mesure 33-36 contre 38-42 sur la photo Apple (intérieur noir, petits reflets).
  - GEOM 1 reste intact pour les rendus validés de la pochette.
- Avant cette mise à jour : le dos et le bloc photo étaient fidèles, mais il manquait la face avant, le dessous et des boutons exacts.
- Les **bandes d'antenne** ne sont qu'un effet de matière. Elles ne passent pas dans l'export web et manquent de relief en gros plan : elles doivent devenir de la vraie géométrie.
- **Profondeur des objectifs** : correcte mais encore modeste.
  - Sous 5.3, les reflets de traitement tirent sur l'orange, alors qu'Apple montre du violet et du bleu.
  - Il faut recalibrer l'épaisseur des couches minces.
- **Export web**, trois éléments ne passent pas :
  - l'alu, à cause du mélange avec les bandes d'antenne ;
  - les couches minces des lentilles ;
  - le brossage circulaire des bagues.

  Un « manifeste matériaux » côté Three.js les rétablit (testé). Restent à faire : le liseré brillant des bagues (tangentes radiales) et le reflet violet des lentilles.

### Pochette
- **La matière V2** (relief réel déplacé, duvet en fibres) est notre référence. Elle n'est pas transférable telle quelle au web : des millions de micro-polygones et 800 000 fibres.
  - Pour le web, il faut la **cuire** en cartes : relief, normales, occlusion et masque de fils. Le duvet se fait en coques (*shell fur*).
- **La simulation** fait grandir le téléphone sur place entre les deux épaisseurs. C'est parfait pour une image fixe, mais **ce n'est pas une vraie insertion**.
  - Pour l'animation, il faut simuler un vrai glissement du téléphone dans la pochette, précalculé dans Blender.
  - Le site rejouera ensuite cette déformation (cibles de forme ou texture d'animation), synchronisée au défilement.
  - Une simulation de tissu en temps réel dans le navigateur serait instable et trop lourde sur mobile.

### Tricot comparé à tes photos (mesures)
Mesuré sur tes photos (analyse de fréquences des côtes et des mailles) :

| | Photos réelles | V2 | V3d (proposée) |
| --- | --- | --- | --- |
| Largeur d'une côte | 6,3–7,3 mm | 6,8 mm | 6,8 mm |
| Mailles par côte | ~5 | 6 | 5 |
| Taille d'une maille | ~1,36 mm | 0,97 × 0,82 mm | 1,36 × 1,36 mm |
| Sillon entre côtes | ligne fine et sombre | vallée large et profonde | ligne fine |
| Petits trous dans le sillon | toutes les ~5 rangées | toutes les 6 | toutes les 5 |
| Fil | satiné, fibreux, reflets fins | lisse (« cordon ») | fibres torsadées, satiné |
| Couleur (teinte / saturation / clarté) | 347° / 0,55 / 0,47 | 351° / 0,65 / 0,37 | recalée (voir ci-dessous) |

- Blender 5.3 seul ne change presque rien au tricot. Les écarts venaient de la **géométrie du fil** et de la **couleur**.
- Un premier essai V3 (fil épais et aplati) formait des « galets » : il est écarté.
- La V3d garde ce qui marchait dans la V2 (fil maille par maille, relief réel, duvet). Elle corrige l'échelle, le sillon, le fil et la couleur.

## 4. Architecture recommandée : hybride

| | Tout temps réel (Three.js) | Séquence précalculée (Cycles) | **Hybride (recommandé)** |
| --- | --- | --- | --- |
| Réalisme du tricot en gros plan | moyen (cartes de relief) | maximal | maximal là où on s'approche |
| Rotation libre | oui | non | oui |
| Insertion avec tissu qui épouse | rejouée (précalculée) | parfaite | parfaite |
| Poids | ~3–6 Mo | 15–30 Mo (images) | ~8–15 Mo, chargés progressivement |
| Téléphones modestes | à surveiller | bon | bon (niveaux de qualité) |

- **Scènes scénarisées en images Cycles**, pilotées par le défilement : apparition, insertion, gros plans sur les mailles et le duvet. Le réalisme y est maximal.
- **Inspection libre en Three.js** : même studio (éclairage cuit depuis Blender), même cadrage au point de raccord, et un fondu invisible entre les deux.
- **Niveaux de qualité selon l'appareil** : textures 4K ou 2K, duvet plus ou moins dense.

## 5. Plan (dans l'ordre)

1. **Tricot sous 5.3 calibré sur les vraies photos** : macro et gros plan, comparés en 4.0, en 5.3 et sur les photos réelles. → V3d proposée (section 3), à valider.
2. **Téléphone** : géométrie complète GEOM 2 faite (références v2), objectifs noirs comme sur les photos Apple.
   Restent : bandes d'antenne en géométrie (export web), reflets violets des lentilles à recalibrer,
   et la nouvelle simulation de tissu autour de GEOM 2 (le bloc photo est plus haut de 1,3 mm).
3. **Vraie simulation d'insertion** (précalculée), sur le geste que tu valides.
4. **Prototype web privé** (lien privé, aucun déploiement Netlify) : téléphone et pochette en temps réel avec le tricot cuit, pour juger l'écart avec Cycles sur ton téléphone.

## 6. Tes réponses (reçues)

1. Photos Apple de face, des côtés, du dessus et du dessous : reçues (références v2, non versionnées).
2. Geste : le téléphone entre **par la grande fente en V** (on écarte les bords, on glisse comme dans une chaussette,
   le tricot se déforme puis reprend sa forme).
3. Coloris : **bleu clair**.
4. Approche hybride : **validée** (Blender pour les séquences au scroll, Three.js pour la manipulation libre).
5. Référence matière : **V3d avec la couleur recalée (ed3574)** = niveau minimum ; ne pas revenir à la couleur V2.
