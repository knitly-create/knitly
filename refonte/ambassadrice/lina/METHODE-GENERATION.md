# Méthode de génération des images de Lina

Ce document s'applique à **toute** nouvelle image de Lina, quel que soit l'usage : site, Instagram ou publicité.
Il complète `lina-fiche-identite.md` (qui elle est) et `lina-direction-artistique.md` (comment on la photographie).

## 1. Outil

- **Modèle** : Nano Banana Pro, via l'API Gemini (`gemini-3-pro-image`), en 2K. Le prix est le même en 1K et en 2K.
- **Clé** : la clé Google AI de la fondatrice, enregistrée comme secret réseau de l'environnement cloud. Elle n'apparaît ni dans le code ni dans le dépôt.
- **Paiement** : crédit prépayé Google AI. Quand il est épuisé, Google répond « 402 » et ne facture rien.
- **Canva** : génération bloquée par sa limite.
- **Figma** : ne peut pas joindre une photo de référence, donc ne peut pas garder le visage.
- **Spline** : plan gratuit, pas adapté.

## 2. L'outil `generer_lina.py`

Fichier : `refonte/ambassadrice/outils/generer_lina.py`.

1. Il **vérifie les empreintes** des 5 références. Si une seule a changé, il s'arrête.
2. Il joint toujours les références `01`, `02`, `03` et `05`. Avec `--profil`, il ajoute `04`. Avec `--ajout`, il joint une autre image, par exemple une photo réelle de pochette.
3. Il assemble le texte dans cet ordre : bloc d'identité (`prompts/bloc-identite-lina.txt`), puis la scène (un fichier de `scenes/`), puis le bloc de réalisme (`prompts/bloc-realisme-photo.txt`).
4. **Par défaut, c'est une simulation** : il affiche le texte et le coût estimé, sans rien envoyer. Avec `--confirmer`, il génère **une seule** image.
5. Il n'écrase jamais une image existante.
6. Il enregistre l'image, une fiche `.json` qui garde la trace complète (texte envoyé, références, jetons, coût), et une ligne dans `journal-generations.csv`.

```bash
# 1. Simulation (gratuite)
python3 refonte/ambassadrice/outils/generer_lina.py --scene refonte/ambassadrice/lina/scenes/MA-SCENE.txt --format 4:5 --sortie refonte/ambassadrice/lina/bibliotheque/MON-IMAGE.jpg
# 2. Génération réelle, une image, après accord
python3 refonte/ambassadrice/outils/generer_lina.py ... --confirmer
```

## 3. Écrire une scène

Un fichier texte en anglais (le modèle le suit mieux), dans `scenes/`. Il contient, dans l'ordre :

1. **le lieu** (précis et réel : rue du Marais, terrasse, appartement haussmannien) ;
2. **l'action et l'expression** ;
3. **la tenue**, tirée de la garde-robe de la direction artistique ;
4. **le cadrage** ;
5. **la lumière**.

Il ne contient rien sur son visage : c'est le rôle du bloc d'identité.

**Règles qui viennent des tests :**
- **Expression** : demander un sourire léger, lèvres fermées (« light, natural, closed-lip smile »). Un grand sourire en gros plan déforme le visage.
- **Lumière** : préférer une lumière du jour neutre (« soft neutral daylight, not golden »). La lumière dorée fonce son teint et rend ses yeux marron.
- **Plans larges** : le visage est petit. Il faut le contrôler en zoom.

## 4. Contrôle de chaque image (avant la suivante)

1. Zoomer sur son visage et le placer à côté de la référence `01`. Le script le fait automatiquement si OpenCV dispose du détecteur ; sinon on recadre à la main.
2. Vérifier : forme du visage, yeux vert-noisette, nez, lèvres, taches de rousseur, teint, cheveux et raie à gauche, âge, anneaux dorés.
3. Vérifier le réalisme : grain de peau visible, pas de peau cireuse, mains à 5 doigts, pas de texte ni de logo parasite.
4. **Si son visage a changé : l'image est écartée**, et notée « écartée » dans le journal avec la raison. On ne la retouche pas.
5. **Un seul nouvel essai par image.** Si le deuxième échoue aussi, on réécrit la scène au lieu de « retenter sa chance ».

## 5. Règles anti-gaspillage

- **La scène d'abord** : chaque scène est écrite et validée par la fondatrice en texte (gratuit) avant toute génération.
- **Un devis avant chaque série** : nombre d'images × environ 0,14 $. Pas de dépense au-delà sans accord.
- **Une image à la fois**, contrôlée avant la suivante.
- **Recadrer plutôt que régénérer** : une image en 4:5 donne aussi un carré 1:1. Seul le 9:16 (story, Reel) demande sa propre image.
- **Décliner par retouche** : pour changer seulement la couleur d'une pochette, on part d'une image validée (avec `--ajout`), plutôt que de refaire toute la scène.
- **Traitement par lot** : une fois une série validée, l'API Gemini « Batch » coûterait environ moitié moins cher, avec un délai pouvant aller jusqu'à 24 h. C'est à vérifier sur la facture avant de l'utiliser.
- **Tout est noté** dans `journal-generations.csv`, y compris les images écartées.

## 6. Pochettes Knitly

- Aucune image avec une pochette avant réception des **photos de référence réelles** des pochettes.
- Les photos de pochettes sont jointes avec `--ajout`.
- Chaque image est contrôlée aussi sur le produit : maille, fente, longueur, couleur, façon de la porter. Rien d'inventé.
- Le bloc de réalisme actuel interdit tout sac (« no bag »). Il sera adapté, avec l'accord de la fondatrice, quand les pochettes arriveront.

## 7. Coûts constatés

Environ 0,14 $ par image en 2K : 1 120 jetons d'image à 120 $ par million, d'après des sources tierces, à vérifier sur la facture Google. Chaque appel prend environ 16 secondes. Le détail est dans `journal-generations.csv`.

## Images avec une pochette

Ne pas utiliser ce générateur pour dessiner une pochette (échec du test 1, 15/12). Suivre `METHODE-INTEGRATION-POCHETTE.md` : on part d'une image validée, la pochette vient du modèle 3D validé, et le visage n'est jamais régénéré.
