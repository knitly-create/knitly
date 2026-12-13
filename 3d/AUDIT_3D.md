# Audit technique 3D (13/12/2026)

Le but : une expérience 3D interactive, où la pochette et le téléphone bougent, pivotent, s'emboîtent et se regardent de près sans perdre leur réalisme.
Cet audit s'appuie sur des tests réels (rendus Blender 4.0 et 5.3, export glTF, affichage Three.js dans Chromium), pas seulement sur de la théorie.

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
- Le dos et le bloc photo sont fidèles aux photos Apple. **Il manque la face avant** (écran, Dynamic Island), le **dessous** (USB-C, haut-parleurs) et des **boutons exacts**.
  - Ces pièces sont indispensables dès que le téléphone pivote.
  - Il me faut des photos Apple de face, des côtés et du dessous : je ne devine pas ce que les références permettent de voir.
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
2. **Téléphone** :
   - bandes d'antenne en géométrie ;
   - traitements des objectifs calibrés et plus de profondeur ;
   - vérification sous 4 angles × 3 lumières ;
   - puis la géométrie complète dès réception des références.
3. **Vraie simulation d'insertion** (précalculée), sur le geste que tu valides.
4. **Prototype web privé** (lien privé, aucun déploiement Netlify) : téléphone et pochette en temps réel avec le tricot cuit, pour juger l'écart avec Cycles sur ton téléphone.

## 6. Ce dont j'ai besoin de toi

1. **Photos Apple de l'iPhone 18 Pro** de face, des deux côtés et du dessous (comme les 4 déjà fournies).
2. **Le geste d'insertion** : le téléphone entre-t-il par la fente en V, ou par une extrémité du tube ?
3. **Le coloris du téléphone** (bleu clair ou blanc/argenté), après le comparatif.
4. **Ton accord sur l'approche hybride** (section 4).
