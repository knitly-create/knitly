# Méthode d'intégration de la pochette sur Lina (corrigée le 15/12/2026)

**Statut : proposée, à valider par la fondatrice. Rien n'est lancé.**

Cette méthode remplace, pour toute image où Lina porte une pochette, la génération « tout en une fois » du test 1 et la « retouche IA » proposée ensuite.

## 1. Pourquoi le test 1 a échoué

| Problème | Cause exacte |
|---|---|
| Ce n'était plus le visage de Lina | Toute l'image était **redessinée**, visage compris. Les 4 références de Lina étaient noyées parmi 10 images, dont 2 montraient d'autres personnes. Une génération ne garantit jamais un visage : elle le redessine à chaque fois. |
| La pochette était inventée | L'IA a dessiné un **« étui tricoté pour téléphone » tiré de ce qu'elle connaît**, pas notre produit : côtes de bonnet, rose pâle (#d47e9e mesuré, au lieu de #ed3574), pas de fente, découpe de caméra. Elle ne sait pas reproduire une géométrie exacte, et nos vraies photos sont prises sous une lampe chaude. |
| Pas de garde-fou | Tout se faisait en une étape, sans contrôle intermédiaire ni garantie mesurable. |

La conclusion est double :
- **l'IA ne doit plus dessiner ni le visage, ni la pochette** ;
- le visage vient d'une image déjà validée, et la pochette vient du **modèle 3D validé**, notre source de vérité selon `3d/CAHIER_AMBASSADRICE_COMMUNICATION.md` §4.

## 2. Le produit analysé

Sources : `3d/render/pochette_v2.py`, `3d/render/textures/knit_v3d.json`, `3d/AUDIT_3D.md` §3, les 6 vraies photos du Neon Rose 40 cm et les rendus 3D de `3d/render/renders/`.

- **Forme.**
  - Une bande plate de 8,5 × 40 cm. La largeur est constante.
  - Les deux bouts sont droits et finis.
  - Pas de languette, pas d'étiquette, pas de métal.
- **Maille.**
  - Côtes dans le sens de la longueur, de 6,8 mm chacune, soit environ 12 sur la largeur. Chaque côte compte 5 mailles d'environ 1,36 mm.
  - Entre les côtes, un sillon fin et sombre et de petites rangées de jours.
  - Le fil est satiné, avec un léger duvet.
  - Le tricot est **fin et plat**. Ce n'est pas une grosse côte de bonnet.
- **Épaisseur et proportions.**
  - À plat, les deux épaisseurs mesurent environ 6 mm au total.
  - Le téléphone (150 × 71,9 × 8,75 mm) remplit presque toute la largeur du tube : la partie qui le contient est tendue, plate et rectangulaire.
- **Fente.**
  - En forme d'œil, de 4 à 22 cm d'un bout (18 cm).
  - Elle traverse les deux épaisseurs sans les relier, avec des bords finis en lisière roulée d'environ 3 mm.
  - Le téléphone se glisse entre les deux épaisseurs. Son haut est à environ 15 cm du bout, et l'appareil photo apparaît au bas de la fente, comme sur la vraie photo `38d7a61e`.
- **Coloris Neon Rose.**
  - `#ed3574` : teinte 347°, saturation 0,55, clarté 0,47, mesurées sur les vraies photos.
  - C'est un framboise vif, ni rose bonbon ni fuchsia froid.
- **Port du 40 cm.**
  - L'avant-bras ou le poignet passe dans la fente : le bout court se pose sur le dessus, les deux côtés de la fente entourent le bras, et le reste pend avec le téléphone.
  - On peut aussi le tenir à la main. Jamais en bandoulière.
- **Limite connue du modèle 3D.** En très gros plan, son relief est un peu plus marqué que le vrai tricot (`3d/render/renders/pochette-v2-comparaison-photo.jpg`). Le réglage `RELIEF_K` sera ajusté puis comparé aux vraies photos à la même échelle.

## 3. Le principe

**On ne redessine rien de ce qui est validé.**

- **Le visage, la scène et la lumière** viennent d'une image de Lina déjà validée. Ses pixels ne sont jamais régénérés.
- **La pochette** est un rendu du modèle 3D validé (préréglage `v3d` : tricot V3d, teinte `ed3574`, fil satiné, téléphone GEOM 2 dedans). Sa forme est simulée physiquement autour de l'avant-bras de Lina.
- **L'image finale** est une composition : l'image validée, plus la pochette rendue, plus ses ombres. Tout ce qui est hors de la zone de la pochette reste **identique au pixel près**, ce qui se vérifie par le calcul.

## 4. Les fichiers exacts

| Rôle | Fichier |
|---|---|
| Image de base (recommandée) | `refonte/ambassadrice/lina/tests-coherence/lina-test-2-terrasse-v2.jpg` (sha256 `9a27fde9c836bc4d…`) |
| Géométrie de la pochette, fente, lisières | `3d/render/pochette_v2.py` (préréglage `v3d`) |
| Maille | `3d/render/textures/knit_v3d_albedo.png`, `knit_v3d_normal.png`, `knit_v3d_height.exr`, `knit_v3d_mask.png`, `knit_v3d.json` |
| Téléphone | `3d/render/iphone18pro.py` (GEOM 2) |
| Éclairage et finition photo | `3d/render/render_photo.py`, `3d/render/photo_post.py`, `3d/render/oidn_util.py` |
| Contrôle du produit | Les 6 vraies photos (`a2829781`, `05cb87f0`, `38d7a61e`, `cf34d0bb`, `86512d83`, `be58721e`) : elles servent **uniquement de comparaison**, aucune IA ne les reçoit |
| Façon de porter | Tes photos d'inspiration 67 et 70 : elles servent **uniquement à régler la pose**, aucune IA ne les reçoit |
| Outils | Blender (Cycles + débruitage OIDN), Python (PIL, numpy, OpenCV) |

## 5. Les étapes

1. **Choisir l'image de base** (avec ton accord).
   - Aucune image validée ne montre Lina qui marche avec l'avant-bras plié.
   - La terrasse v2 est la meilleure base : rue de Paris, visage validé, avant-bras gauche posé sur la table, poignet et main libres. C'est exactement la position pour porter le 40 cm à l'avant-bras.
2. **Reconstituer la scène** (gratuit).
   - La perspective de la caméra se calcule à partir de l'ellipse de la table ronde et de la soucoupe.
   - L'échelle vient d'objets de taille connue : tasse d'expresso, soucoupe, largeur de l'avant-bras.
   - La direction et la douceur de la lumière se lisent sur les ombres de la tasse et du verre, et la balance des blancs sur le marbre et le pull crème.
3. **Simuler la pochette portée** (gratuit).
   - Un avant-bras, la table et la cuisse servent d'obstacles. L'avant-bras « grandit » à travers la fente : c'est la technique déjà validée pour l'insertion du téléphone.
   - La gravité fait pendre la bande, avec le téléphone dedans.
   - **Contrôle intermédiaire montré à la fondatrice : le rendu 3D seul, porté sur l'avant-bras, pour valider la façon de porter.**
4. **Rendre la pochette dans la caméra de la photo** (gratuit).
   - Cycles, avec le même angle et la même lumière.
   - Trois passes séparées : la pochette, ses ombres sur la manche, la table et le jean, et l'occlusion de contact.
5. **Composer** (gratuit).
   - Le bras passe devant la moitié arrière de la boucle.
   - On ajoute les ombres de contact et on reproduit exactement le grain film et le léger flou de la photo, mesurés sur l'image.
   - La couleur de la pochette est **ajustée à la lumière de la scène, jamais « embellie »**.
6. **Contrôler** (section 6), puis présenter une seule image.
7. **Seulement si les contacts manquent de naturel, et avec ton accord** (environ 0,14 $) : une retouche IA strictement limitée à une fine bordure autour de la pochette (les plis de la manche à l'endroit où la boucle appuie).
   - L'image retouchée est ensuite recalée sur l'originale.
   - Tout le reste est remis à l'identique au pixel près : le visage, la scène et la pochette 3D elle-même.

## 6. Contrôles avant de présenter

- **Visage et scène.** L'écart en pixels doit être de 0 partout hors de la zone de la pochette. C'est vérifié par le calcul, pas à l'œil.
- **Proportions.** La largeur de la pochette doit valoir environ 1,3 fois le diamètre de la tasse (8,5 cm pour environ 6,5 cm), à 5 % près, et être cohérente avec l'avant-bras.
- **Maille.** Environ 12 côtes fines sur la largeur, aucune grosse côte.
- **Produit.** La fente est présente et le téléphone est dedans. Il n'y a ni découpe de caméra, ni languette, ni étiquette.
- **Couleur.** L'écart de couleur mesuré est de 5 au plus (ΔE) par rapport à `#ed3574` éclairé par la lumière de la scène.
- **Lumière.** Les ombres vont dans la même direction que celles de la tasse et du verre. Une ombre de contact apparaît sous la boucle et là où la pochette touche le jean.
- **Rendu photo.** Le grain et la netteté sont identiques au reste de l'image (bruit mesuré).
- **Comparaison.** La pochette est comparée en zoom avec la vraie photo, côte à côte, à la même échelle, puis l'image est regardée en grand et à taille de téléphone.
- **Si un seul contrôle échoue**, l'image n'est pas montrée : on corrige la 3D ou la composition, sans dépenser de crédit.

## 7. Coût et délai

- **0 crédit** pour les étapes 1 à 6. C'est du travail 3D et de composition de ma part, qui prendra plusieurs heures.
- **Image de Lina en marche** dans la rue, avant-bras plié : il faut d'abord une nouvelle image de base. Elle serait générée **avec ses seules références**, la méthode des 3 tests validés, puis validée par toi comme « Lina » avant toute pochette. Coût : environ 0,14 $, uniquement avec ton accord. Ensuite, on applique la même méthode.

## 8. Ce qui est désormais interdit

- Générer une image où l'IA dessine la pochette.
- Régénérer le visage d'une image validée.
- Envoyer à une IA des photos d'autres personnes ou d'autres marques.
- Montrer une image qui n'a pas passé tous les contrôles.
