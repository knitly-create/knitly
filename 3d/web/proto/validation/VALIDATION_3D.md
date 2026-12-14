# Knitly 3D · dossier de validation finale (14 décembre 2026)

Prototype interactif : insertion du téléphone dans la pochette par la fente en V, tricot V3d recalibré, iPhone bleu.
Page privée : https://claude.ai/artifact/RFv7jWFBE6eUpXQmceGpwU · paquet autonome : `3d/web/proto/paquet/`.
Rien n'est déployé ; le site de production n'est pas touché.

## 1. Réglage final par appareil

| appareil | cran de départ | pourquoi |
|---|---|---|
| iPhone 14 Pro et suivants (écran ×3, 393 points et plus) | moyen ×2 (786×1478 px calculés) | mesuré sur iPhone 15 Pro : le plus net qui reste fluide |
| autres iPhone | moyen ×1,5 | non mesurés : prudence tirée de l'iPhone 15 Pro |
| iPad | moyen ×2 | non mesurés : même prudence |
| ordinateur avec carte graphique dédiée ou puce Apple M | ultra ×2 (suréchantillonné sur un écran ×1) | mesuré sur GTX 1660 : 75 images/s partout |
| ordinateur à graphique intégré | haut ×1 | non mesuré |
| Android récent (Adreno 730+, etc.) | selon la puce (voir `PROTOTYPE.md`) | non mesuré |

Ensuite, adaptation automatique seulement si elle est nécessaire : un cran plus bas si l'animation tombe sous 40 images/s
après le premier geste, ou si plus d'une image sur quatre arrive en retard. Jamais de remontée « pour essayer ». La
limite à 30 images/s que Safari impose parfois (page intégrée pas encore touchée, économie d'énergie) est reconnue et ne
fait plus baisser la qualité. Si la mémoire graphique est épuisée, la 3D redémarre un cran plus bas au lieu d'une page vide.

## 2. Performances mesurées sur les vrais appareils

Bancs complets lancés depuis la page (bouton « i »), rapports enregistrés automatiquement.

**iPhone 15 Pro** (app Claude, écran 393×852 points ×3, Apple GPU), trois bancs :

| cran | insertion | rotation | insertion de près | gros plan | image calculée en |
|---|---|---|---|---|---|
| bas ×1 | 60 | 60 | 60 | 60 | 4-8 ms |
| moyen ×1,5 | 60 | 60 | 60 | 60 | 7-10 ms |
| **moyen ×2** | **60** | **60** | **60** | **60** | **10-12 ms** |
| haut ×1,5 | 26-60 | 27-60 | 22 | 22-59 | 14-48 ms (variable d'un banc à l'autre) |
| haut ×1,75 | 60 | 60 | 47 | 44-45 | 17-23 ms |
| haut ×2 | 29-52 | 19-54 | 13 | 14-36 | 21-75 ms |
| ultra ×2 | 14-40 | 15-42 | 10 | 12-29 | 26-100 ms |
| ultra ×2,5 / ×3 | 10-17 | 10-12 | — | 9-10 | 67-81 ms (×2,5) |

- Test prolongé de 5 minutes sans arrêt (insertion aller-retour, rotation continue, rapprochements) en moyen ×2 :
  53 images/s en moyenne la première minute, 55 la dernière ; aucun à-coup de plus de 50 ms ; aucune
  interruption ; appareil **froid** à la fin. En moyen ×1,5 (premier banc) : 60 images/s pendant les 5 minutes.
- L'occlusion ambiante (ombres de contact fines, niveaux haut et ultra) coûte sur iPhone jusqu'aux trois quarts de
  l'image (gros plan haut ×1,5 : 41 ms, 10 ms sans elle) et son coût varie d'un banc à l'autre : elle n'est pas
  retenue sur iPhone.
- Mémoire graphique estimée en moyen ×2 : 102 Mo.

**PC** (Windows, GeForce GTX 1660, Chrome, écran 1920×1080 ×1) :

| cran | toutes les séquences | image calculée en |
|---|---|---|
| bas, moyen, haut, ultra ×1 | 75 images/s (fréquence de l'écran) | 4-11 ms |
| **ultra ×2 suréchantillonné** | **75 images/s** | **14-15 ms** |

- Test prolongé de 5 minutes en ultra ×2 : 75 images/s du début à la fin, aucun à-coup, appareil froid.
- Mémoire graphique estimée : 196 Mo.

**Chargement** (6,35 Mo transférés en tout) : sur iPhone, 2,2 s avant la première image et 3,5 s pour l'animation
complète (troisième banc) ; sur PC, 1,6 s et 2,1 s. Lors de la toute première visite sur iPhone (sans cache, avant
l'optimisation de l'ordre de chargement), c'était 7,1 s et 21,1 s. Ces temps dépendent du réseau et du cache.

## 3. Comparaison PC / iPhone

`planche_pc_iphone.jpg` : captures réelles prises par les deux appareils, même caméra, même image de l'animation, même
lumière, même cadre. Trois colonnes : iPhone avant (bas ×1, le rendu flou signalé), iPhone final, PC final.

- **Définition** : iPhone final et PC final calculent tous deux le double de pixels de leur cadre (1040×780 pour la
  capture) ; l'iPhone d'avant en calculait quatre fois moins (520×390), d'où le flou.
- **Mailles** : même relief réel des mailles, mêmes cartes de tricot (1024 × 1024 par carreau de 1,36 cm, déjà au
  niveau du pixel en gros plan sur l'iPhone). Le PC ajoute l'occlusion ambiante : les creux entre les mailles et
  les trous de la côte sont un peu plus sombres et plus profonds en gros plan. C'est la seule différence visible.
- **Couleur et lumière** : identiques (même éclairage de studio cuit, mêmes tons AgX, même teinte V3d recalibrée).
- **Téléphone et objectifs** : identiques (reflets, bagues, verres) ; ombre de contact un peu plus marquée sur PC.
- **Crénelage** : le PC en ×1 était visiblement crénelé ; le suréchantillonnage ×2 le supprime.

## 4. Fichiers et textures

| fichier | taille | contenu |
|---|---|---|
| `app.js` | 763 Ko | programme, Three.js 0.187, décodeurs (tout inclus, aucun CDN) |
| `anim_0.png` à `anim_3.png` | 0,61 / 0,91 / 0,96 / 1,23 Mo | animation de l'insertion (292 images, positions 2048 × 915 par morceau) |
| `tricot_normale.webp` | 1,14 Mo | relief des mailles, 1024 × 1024 |
| `tricot_donnees.webp` | 1,03 Mo | hauteur, cavités, fibres, 1024 × 1024 |
| `telephone.png` | 168 Ko | téléphone (géométrie compressée) |
| `topo.png`, `ecrase.png` | 254 Ko, 20 Ko | maillage de la pochette, écrasement |
| `scene.json`, `index.html` | 18 Ko, 11 Ko | scène, page |
| **total** | **7,1 Mo sur disque, 6,35 Mo transférés** | |

Les rendus photoréalistes Cycles et les fichiers Blender restent séparés du modèle web (non modifiés).

## 5. Défauts restants

1. **iPhone, gros plan** : sans occlusion ambiante, les creux des mailles sont un peu moins profonds que sur PC.
   Le niveau haut (avec occlusion) n'est pas fluide de façon fiable sur iPhone 15 Pro.
2. **iPhone, manipulation continue de 5 minutes** : 53 à 55 images/s en moyenne, pas exactement 60 (les séquences
   séparées tiennent 60). Sans à-coup visible mesuré ; si plus d'une image sur quatre arrivait en retard, la page
   passerait d'elle-même en moyen ×1,5, qui tient 60 images/s pendant 5 minutes.
3. **Écarts avec Cycles** déjà connus : pas de duvet (800 000 fibres dans Cycles), dos du téléphone un peu sombre,
   bague des objectifs un peu moins brillante.
4. **PC ultra** : un pixel sombre isolé, rare, à la pointe du V sur la capture héros (invisible à taille réelle).
5. **Appareils non mesurés** : Android, iPhone plus anciens, iPad, ordinateurs à graphique intégré. Leur cran de
   départ est prudent et l'adaptation automatique corrige si besoin ; un banc complet sur chacun suffit pour l'affiner.
6. **Hors de claude.ai**, l'enregistrement des rapports et des captures du banc n'existe pas (bouton « Copier le
   rapport » à la place) ; la 3D elle-même fonctionne partout.

Corrigés pendant cette phase : iPhone classé à tort en qualité basse (limite à 30 images/s de Safari prise pour de la
lenteur), image calculée en ×1 puis étirée ×3 (flou), points noirs sur les bagues d'objectif, relief à 430 000
triangles à mi-distance, page blanche possible si la mémoire graphique est épuisée.

## 6. Hébergement indépendant de Claude

- `paquet/` (régénéré par `bash 3d/web/proto/construire.sh`) : une page `index.html` et ses 11 fichiers, à copier tel
  quel sur n'importe quel hébergement statique. Aucun serveur applicatif, aucune base, aucun réglage particulier.
- Vérifié le 14/12 : servi seul, toute requête vers un autre hôte bloquée, `window.claude` absent : chargement complet
  en 3,6 s (rendu logiciel), aucune requête extérieure, aucune erreur.
- Exigence navigateur : WebGL 2 (Safari 15+, Chrome, Firefox, Edge récents).
- Recommandé à l'hébergement : compression gzip ou brotli d'`app.js` et de `scene.json`.

## 7. Reproduire

- Reconstruire : `cd 3d/web && npm ci && bash proto/construire.sh`.
- Banc complet : page → « i » → « Banc complet » (environ 7 minutes, sans toucher l'écran).
- Planche : `cd 3d/web/proto/validation && python3 ../planche_appareils.py plan.json planche_pc_iphone.jpg`.
- Détail technique : `3d/web/proto/PROTOTYPE.md`.
