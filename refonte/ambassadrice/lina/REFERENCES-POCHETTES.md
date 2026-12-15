# Références de la pochette : inventaire du 15/12/2026

Ce fichier dit quelles images montrent le **vrai produit** et lesquelles sont à écarter. Il sert à intégrer la pochette sur Lina sans l'inventer ni l'embellir.

## 1. Le vrai produit

Ces informations viennent des vraies photos (section 2-A) et du modèle 3D calibré sur elles (`3d/render/pochette_v2.py`).

- **Construction.** Une bande tricotée en double épaisseur, posée à plat.
- **Dimensions.** Le Court mesure 8,5 cm × 40 cm. La largeur est constante et les deux bouts sont droits et finis.
- **Maille.**
  - Fines côtes dans le sens de la longueur, environ 12 sur la largeur (6 à 7 mm chacune).
  - Entre les côtes, de petites rangées de jours (minuscules trous).
  - Le fil est satiné, avec une légère brillance.
  - La bande est souple : elle se plie, se tord et tombe facilement.
- **Fente.**
  - En forme d'œil, au milieu de la largeur, de 4 à 22 cm d'un bout (environ 18 cm de long).
  - Elle traverse les deux épaisseurs et ses bords sont finis (lisière roulée d'environ 3 mm).
- **Téléphone.**
  - Il se glisse entre les deux épaisseurs. Son haut se trouve à environ 15 cm du bout.
  - L'appareil photo reste visible dans le bas de la fente.
- **Aucune étiquette ni languette** n'est visible sur les vraies photos (à confirmer, voir section 4).
- **Couleur Neon Rose.**
  - `#ed3574`, calibrée sur les vraies photos.
  - Sous la lampe chaude de ces photos, elle paraît plus framboise.
- **Long (80 cm).** Même construction, avec une fente bien plus grande. Le téléphone descend en bas de la bande. **Aucune vraie photo.**

## 2. Les sources, classées

### A. Vraies photos : la référence du produit

Ce sont 6 photos du Neon Rose 40 cm, envoyées par la fondatrice le 12/12. Elles sont dans les fichiers de la session, pas dans le dépôt.

| Photo (début du nom) | Ce qu'elle montre | Sert à |
|---|---|---|
| `a2829781` | À plat sur bois, fente ouverte, vue de dessus | Forme, proportions |
| `05cb87f0` | À plat, fente fermée | Bouts, côtes, fente au repos |
| `38d7a61e` | À plat, téléphone bleu glissé dedans | Insertion du téléphone |
| `cf34d0bb` | Tenue à la main, doigts dans la fente, téléphone dedans | Souplesse, prise en main |
| `86512d83`, `be58721e` | Gros plans du tricot | Maille |

Ces photos ont trois limites :
- elles sont prises sous une lampe chaude, sur fond bois sombre ;
- aucune ne montre la pochette **portée sur le corps** ;
- elles ne montrent aucun autre coloris et aucun 80 cm.

### B. Rendus 3D validés, dans le dépôt

Ils sont fidèles parce qu'ils ont été calibrés sur les photos A. Ils servent en complément pour la forme et la maille :
- `refonte/site/img/pochette-*` ;
- `refonte/site/img/maille-*` ;
- `refonte/site/img/profil-rose*` ;
- `3d/render/renders/pochette-v2-comparaison-photo.jpg`.

### C. À écarter : approximatifs, ne correspondent pas au produit

- **Packshots de `Knitly-references.zip`** (`1-AURA-COURT` … `8-VOLT-GRAND`) et anciens packshots du site (`assets/products/*-1.jpg`). Ils diffèrent du vrai produit sur quatre points :
  - une languette sur le côté ;
  - une bande qui s'élargit autour de la fente ;
  - des couleurs plus vives ;
  - des côtes trop parfaites.
- **Anciennes photos « portées » du site** (`portee-court.webp`, `portee-long.webp`, `*-2.webp`) et images 1 à 25 de la session. Elles sont générées par IA et leur forme est approximative. On peut s'en servir seulement pour l'idée générale de la façon de porter, jamais comme modèle du produit.
- **Vidéo du 14/12.** C'est un enregistrement d'écran du prototype 3D, pas une vraie vidéo.

## 3. Façons de porter (textes du site)

- **40 cm** : à la main, au poignet, ou accroché à un sac par sa boucle. **Pas en bandoulière.** La direction artistique interdit tout autre sac, donc Lina le porte à la main ou au poignet.
- **80 cm** : en bandoulière, en travers du corps, ou sur une épaule. Le téléphone arrive à hauteur de hanche.

## 4. Photos manquantes (demandées le 15/12)

### Pour le premier test (Neon Rose 40 cm, rue du Marais)

Prendre ces photos à la lumière du jour, près d'une fenêtre ou dehors à l'ombre, sans flash ni lampe. Le téléphone doit être dans la pochette. Le visage n'a pas besoin d'apparaître.

1. **Au poignet, de face.** Bras le long du corps, cadré de l'épaule aux genoux, devant un mur clair.
2. **Au poignet, de profil.** Même pose, vue de côté.
3. **Gros plan du poignet.** À 30-40 cm, pour voir comment la boucle tient : plis, tension, où passe la main.
4. **À plat, avec une feuille blanche A4 à côté.** Vue de dessus, pour la vraie couleur en lumière du jour.
5. **Seulement s'il y a une étiquette** : un gros plan.

### Plus tard, pas avant la validation du premier test

- 40 cm tenu à la main (pas au poignet), de face.
- 80 cm : à plat en entier, puis porté en bandoulière de face et de côté, téléphone dedans.
- Chaque autre coloris : une photo à plat en lumière du jour avec la feuille A4, en commençant par le Volt.

## 5. Règles d'intégration

- Le produit est reproduit **tel qu'il est**. On ne l'embellit pas et on ne le redessine pas. Il ne doit avoir ni languette, ni logo, ni boucle métallique.
- La taille doit être juste par rapport au corps : 8,5 cm de large, environ la largeur de quatre doigts.
- Le tricot tombe avec le poids du téléphone. Les ombres de contact doivent être cohérentes avec la lumière de la scène.
- Chaque image est contrôlée en zoom sur la pochette (forme, fente, côtes, couleur) en plus du contrôle du visage.

## 6. Références de port (ajoutées le 15/12)

La fondatrice a envoyé 8 photos d'inspiration : bandes tricotées d'autres marques, portées à l'avant-bras, à la main ou en bandoulière. Elles servent **uniquement** à montrer la façon de porter : l'avant-bras passe dans la fente et le bas de la bande pend. On n'en copie jamais le produit, la marque, les personnes ni les vêtements. Elles ne sont ni publiées ni rangées dans le dépôt. Pour le test 1, on en a utilisé deux recadrages, sans visage et avec l'étiquette de marque masquée.

## 7. Test 1 (15/12) : rejeté au contrôle

Toutes les références avaient été envoyées en une seule fois (4 de Lina, 4 de la pochette, 2 de port). Résultat :
- le visage n'était plus celui de Lina ;
- la pochette était inventée : côtes grosses comme un bonnet, rose pâle, pas de fente, une ouverture d'appareil photo comme sur une coque.

Méthode corrigée : voir `METHODE-INTEGRATION-POCHETTE.md`. L'IA ne dessine plus ni le visage ni la pochette : on part d'une image validée de Lina et on y compose le rendu du modèle 3D validé. La retouche IA en 2 étapes proposée juste après le test 1 est abandonnée.
