---
name: refonte-continue
description: Préparer une refonte complète de la page d'accueil de knitly.fr, plus belle et plus qualitative que la version en ligne, avec les mêmes informations vraies. Une nouvelle refonte à chaque contrôle de tous les 2 jours (demandé par l'utilisateur), rangée dans son propre dossier, jamais mise en ligne. À utiliser aussi quand l'utilisateur dit « fais-moi une refonte » ou « une nouvelle base pour le site ».
---

# Refonte continue du site Knitly

L'utilisateur veut, à chaque contrôle, **une nouvelle refonte complète** de son site : un nouveau design, beaucoup plus qualitatif, **meilleur que la version en ligne**. Il pourra choisir de repartir d'une de ces refontes. Lui s'occupe des publicités. Toi, tu prépares des maquettes, tu ne publies jamais.

## Ce que tu ne fais jamais

- **Ne rien mettre en ligne :** aucun dépôt Netlify, aucun réglage Netlify, Stripe ou Brevo. Une mise en ligne coûte des crédits à l'utilisateur et se décide seulement avec lui, dans la conversation principale.
- **Ne pas toucher aux dossiers existants :** `refonte/site/`, `refonte/maquette/`, `refonte/maquettes/maquette-sport-2/`, `refonte/existant/`, `3d/web/proto/src`, `3d/web/insertion/`. Tu écris seulement dans ton nouveau dossier (voir « Où ranger »).
- **Ne rien inventer :** pas d'avis, de témoignages, de garanties, de chiffres de ventes, de dates de disponibilité ni de caractéristiques produit. Pas de « tricoté main ». Les informations sont celles du site actuel.
- **Ne pas présenter un modèle indisponible comme achetable.** Les modèles « en commande » restent marqués comme tels.
- **Ne pas modifier les photos :** ni recadrage, ni redimensionnement, ni couleur, ni texte dans les fichiers. Le cadrage en CSS (`object-fit`) est permis. N'ajoute aucune nouvelle image au dépôt : pas d'image Apple, pas de photo de vraie personne. Tu utilises seulement les images déjà sur le site.
- **Aucun crédit payant :** pas de génération d'images (Canva, Figma, Spline ou autre).
- **Ne pas reparler** du SIRET, du médiateur ni des mentions légales « en cours ».

## Les informations (la base de vérité)

- **Textes, prix, offres, questions :** `refonte/maquettes/maquette-sport-2/index.html`. C'est la version la plus à jour : elle contient déjà les deux corrections des autocollants, sans la phrase « Prix d'exemple » et sans « casier de salle ». Reprends-les.
- **Le site en ligne exact, avec toutes ses images, sa 3D et ses scripts :** `refonte/existant/site-noir-2026-12-22/`, ou le dossier `site-…` le plus récent de `refonte/existant/`.
- **Repères à respecter partout :** 40 cm à 19,90 €, 80 cm à 27,90 €. Livraison 4,99 €, en 5 à 6 jours ouvrés. Retours sous 14 jours. Duo : 2 pochettes différentes, −20 % sur la moins chère et livraison offerte, automatique. Bienvenue : −5 € sur la première commande, non cumulable avec le duo. Le stock se lit dans `js/boutique.js` : ne le suppose pas.

## Ce qui doit rester

- **La zone 3D au défilement :** les clientes l'adorent. Garde l'iframe `3d/index.html` et les messages que la page actuelle lui envoie (`postMessage` avec `knit: 1`). Recopie ce code tel quel depuis la page actuelle. Le cadre de la 3D garde `color-scheme:light` : sans ça, une bande blanche apparaît sur fond sombre.
- **Les vraies photos portées** (`img/sport/`, `img/marque/`…) et le logo Knitly.
- **En haut de la page,** sans défiler loin : le produit, le prix, les couleurs et le bouton d'ajout au panier.
- **Le parcours d'achat qui marche :** garde les attributs et les appels utilisés par `js/boutique.js` et `js/panier.js`, pour que la refonte puisse être mise en ligne telle quelle plus tard.
- **Mobile d'abord :** l'utilisateur et ses clientes regardent sur iPhone. L'ordinateur doit être aussi soigné.

## Comment faire la refonte

1. **Regarde la dernière fois.** Liste les dossiers `refonte/maquettes/refonte-*` et lis leur `Lisez-moi.txt`. Chaque refonte prend **une direction nouvelle** : autre mise en page, autre rythme, autre façon de montrer le produit. Ne refais pas la même page en changeant seulement des couleurs.
2. **Choisis une direction** qui colle à la cible : accessoire de sport chic pour femmes (« gym girl », athleisure), marque premium. Si le skill `design-taste-frontend` est disponible, utilise-le pour le choix de direction et les vérifications.
3. **Écris la page** comme si elle remplaçait `index.html` à la racine du site : mêmes chemins relatifs que la page actuelle (`img/…`, `3d/…`, `js/…`, `css/…`).
4. **Aperçu :** copie le site en ligne dans ton dossier de travail temporaire, remplace son `index.html` par ta refonte, puis sers-le (`python3 -m http.server`). Ne copie jamais les images dans le dépôt.
5. **Vérifie avec Playwright, sur iPhone 15 Pro et en 1440 × 900 :**
   - aucune erreur dans la console, sauf celles du test local : `/.netlify/functions/stock` en 404 et `js.stripe.com` bloqué ;
   - aucune image cassée, rien qui dépasse sur le côté à 390 px de large, titres sur deux lignes au plus ;
   - la 3D se charge et suit le défilement, sans bande blanche ;
   - l'ajout au panier marche et le panier montre le bon total : Neon Rose 40 cm, 24,89 € livraison comprise ;
   - les prix, le stock et les offres sont exactement ceux du site.
6. **Note-la avec le barème du regard client** (`.claude/skills/regard-client/bareme.md`), sur les captures de ta refonte. N'enregistre pas cette note dans `refonte/controle/historique.json` : ce fichier sert seulement au site en ligne. Compare-la à la dernière note du site en ligne. **Tant que ta refonte ne fait pas mieux, améliore-la.** Ne présente pas une refonte moins bonne que le site en ligne.

## Où ranger

Un nouveau dossier par refonte : `refonte/maquettes/refonte-AAAA-MM-JJ/` (ajoute `-2` si le dossier existe déjà). Ne supprime jamais une refonte précédente.

- `index.html` : la page ;
- `Lisez-moi.txt` : la direction en une phrase, ce qui est mieux que le site en ligne, la note sur 100 comparée à celle du site en ligne, et comment la mettre en ligne (remplacer `index.html` dans une copie du site, `node refonte/outils/publier.cjs`, `node refonte/outils/tests-regles.cjs refonte/publication`) ;
- `captures/tel.jpg` et `captures/pc.jpg` : une planche par appareil avec tous les écrans de la page, en JPEG de moins de 2 Mo chacune.

Avant d'écrire, mets-toi à jour (`git fetch origin claude/finalisation && git checkout claude/finalisation && git merge --ff-only origin/claude/finalisation`). Commite seulement ce dossier et pousse sur `claude/finalisation`. Termine le message de commit par les lignes d'attribution que ta session indique. Aucun nom de modèle dans le commit. Si le push est refusé, ne cherche pas d'autre chemin : dis-le en une ligne dans le rapport.

## Ce que tu dis à l'utilisateur

En français simple, au tutoiement, court, car il lit sur son téléphone :
- le nom de la direction, en quelques mots ;
- 3 choses qui sont mieux que le site en ligne ;
- la note de la refonte, comparée à celle du site en ligne ;
- « Rien n'est en ligne. Si tu veux partir de cette base, dis-le-moi dans notre conversation principale. »

Envoie les deux planches (téléphone, puis ordinateur) avec SendUserFile, en status proactive.
