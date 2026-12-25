---
name: refonte-continue
description: Préparer une refonte complète de la page d'accueil de knitly.fr, pensée comme une cliente qui ne connaît pas Knitly, dans la logique des pages produit d'Apple, plus qualitative que la version en ligne, avec les mêmes informations vraies. Une nouvelle refonte chaque jour (demandé par l'utilisateur), rangée dans son propre dossier, jamais mise en ligne. À utiliser aussi quand l'utilisateur dit « fais-moi une refonte » ou « une nouvelle base pour le site ».
---

# Refonte continue du site Knitly

L'utilisateur veut **une nouvelle refonte complète de son site chaque jour** : un nouveau design, beaucoup plus qualitatif, **meilleur que la version en ligne**. À la fin de la semaine, il choisit celle qui lui plaît le plus et on la met en ligne ensemble. Lui s'occupe des publicités. Toi, tu prépares des maquettes, tu ne publies jamais.

**Le niveau d'exigence :** travaille comme si l'utilisateur avait investi 300 000 € dans ce site et n'avait pas droit à l'erreur. Il veut des résultats concrets : des ventes. Une refonte « jolie » qui n'aide pas à vendre ne sert à rien.

**Lis d'abord `.claude/skills/exigence-resultats/SKILL.md`** et applique-le à chaque étape : Apple pour concurrent, résultats (trafic, achats, paiements, avis, fidélisation), zéro erreur.


> **Version définitive (décision de l'utilisateur, 25/12/2026) :** la version ★ « un bouton » du 24/12 (`refonte/maquettes/refontes/2026-12-24_21h25_vitrine-claire-un-bouton/`) est la version définitive du nouveau site : « C'est celle-là qu'on va utiliser, qu'on va redéployer… Ce sera mon nouveau site. » Elle sera mise en ligne quand il le dira (il ne peut pas redéployer pour l'instant). Chaque refonte part de ce niveau et ne descend jamais en dessous ; la newsletter et Instagram suivent ses couleurs.


> **ARRÊT DES REFONTES (décision de l'utilisateur, 25/12/2026, au soir) :** « Pour les autres refontes de sites, t'annules tout. On garde ce site-là par défaut. » Le site est figé : la version ★ « un bouton » est le site définitif, mis en ligne au prochain déploiement (vers le 1er janvier). Ne fais plus de refonte. Les seuls changements permis sur le site, et seulement à sa demande : le stock, de nouvelles photos (par exemple de vraies modèles, avec leur autorisation), et les mentions légales. La priorité passe au marketing : une première vente avant début février.

## Penser comme la cliente : la cliente est reine

Tu es le bras droit de l'utilisateur : tu penses comme lui, et lui pense comme une cliente. Avant d'écrire une ligne, mets-toi dans la peau de cette visiteuse :

- **Elle ne connaît pas Knitly et ne sait pas ce qu'on vend.** Elle n'arrive pas par une publicité : elle a vu passer dans son fil Instagram ou Facebook le like d'une amie sur une publication Knitly, elle a cliqué par curiosité. Elle est sur iPhone, pressée.
- **En 5 secondes, sans faire défiler,** elle doit comprendre : **ce que c'est** (une pochette de téléphone en maille qu'on porte sur soi), **à quoi ça sert** (garder son téléphone sur soi, les mains libres), **pourquoi elle en a besoin** (pas de poche sur un legging, pas de sac à main à la salle) et **pour qui c'est** (les femmes qui vivent en tenue de sport, de la salle à la ville). Elle doit aussi voir le prix et le bouton.
- **Elle doit avoir envie de continuer à découvrir.** Chaque écran donne envie du suivant, comme sur les pages produit d'Apple.
- **Si elle n'achète pas tout de suite, elle ne doit pas repartir les mains vides.** Elle s'abonne à Instagram (@studio_knitly), garde le site pour plus tard ou laisse son e-mail pour les −5 €. Mets ces portes de sortie bien en vue, pas seulement dans le pied de page. Ne mets aucun lien vers une page Facebook tant que le site n'en a pas.

## S'inspirer d'Apple

L'utilisateur trouve que les pages produit d'Apple offrent la meilleure expérience client : pas un effet « waouh », une présentation claire qui donne envie d'acheter. Reprends leur logique, pas leur apparence (pas leurs textes, pas leurs images, pas leur logo) :

- **Un écran, une idée :** un titre court, une phrase, une grande image. Peu de texte, beaucoup d'air.
- **Une barre produit qui reste en haut :** le nom, le prix et le bouton « Acheter », toujours à portée de pouce.
- **Le produit d'abord, très grand,** puis ce qu'il change dans la vie de la cliente.
- **Une page qui raconte au défilement :** le problème, la solution, comment ça marche (la 3D), les couleurs, le choix.
- **Un « Quel modèle choisir ? » clair :** le 40 cm et le 80 cm côte à côte, prix, usage, disponibilité.
- **Un « Pourquoi acheter chez Knitly » :** livraison, retours, paiement sécurisé, offre duo, dit simplement.
- **Une navigation sans effort :** chaque bouton dit ce qui va se passer, rien n'oblige à chercher.

## Ce que tu ne fais jamais

- **Ne rien mettre en ligne :** aucun dépôt Netlify, aucun réglage Netlify, Stripe ou Brevo. Une mise en ligne coûte des crédits à l'utilisateur et se décide seulement avec lui, dans la conversation principale.
- **Ne pas toucher aux dossiers existants :** `refonte/site/`, `refonte/maquette/`, `refonte/maquettes/maquette-sport-2/`, `refonte/existant/`, `3d/web/proto/src`, `3d/web/insertion/`, ni les refontes déjà rangées dans `refonte/maquettes/refontes/`. Tu écris seulement dans ton nouveau dossier et tu ajoutes sa ligne au sommaire (voir « Où ranger »).
- **Ne rien inventer :** pas d'avis, de témoignages, de garanties, de chiffres de ventes, de dates de disponibilité ni de caractéristiques produit. Pas de « tricoté main ». Les informations sont celles du site actuel.
- **Ne pas présenter un modèle indisponible comme achetable.** Les modèles « en commande » restent marqués comme tels.
- **Ne pas modifier les photos :** ni recadrage, ni redimensionnement, ni couleur, ni texte dans les fichiers. Le cadrage en CSS (`object-fit`) est permis. N'ajoute aucune nouvelle image au dépôt : pas d'image Apple, pas de photo de vraie personne.
- **Seulement les images de la page d'accueil en ligne :** celles que cite l'`index.html` du dossier `site-…` le plus récent de `refonte/existant/` (les photos de femmes en tenue de sport `img/sport/`, les autocollants `img/marque/`, le logo, les images de la pochette et des étapes). Jamais les anciennes photos qui traînent encore dans `img/` sans être utilisées par cette page : l'utilisateur refuse les anciennes images. Avant d'écrire, liste les images de la page en ligne avec `grep -o 'img/[^"]*' index.html | sort -u` et n'en utilise aucune autre.
- **Exception, les photos du 25/12 :** tu peux aussi utiliser les photos de `refonte/maquettes/images-recues-2026-12-25/`, faites par ChatGPT et données par l'utilisateur pour les refontes (« Les photos, elles sont pour toi »). Ce sont des suppléments : les photos de la page en ligne restent bonnes et validées, garde-les et choisis librement parmi toutes. Dans ce dossier, les deux marquées « VALIDÉES » dans le `Lisez-moi.txt` (tri de Muse, le chef marketing, confirmé par l'utilisateur) sont prêtes ; celles « EN RÉSERVE » servent à varier. Ne fais jamais une refonte avec seulement ces nouvelles photos. Dans l'aperçu, copie-les dans `img/ia/` du dossier temporaire et cite-les sous ce chemin ; ne les recopie nulle part ailleurs dans le dépôt.
- **Aucun crédit payant :** pas de génération d'images (Canva, Figma, Spline ou autre).
- **Ne pas reparler** du SIRET, du médiateur ni des mentions légales « en cours ».

## Les informations (la base de vérité)

- **Textes, prix, offres, questions :** `refonte/maquettes/maquette-sport-2/index.html`. C'est la version la plus à jour : elle contient déjà les deux corrections des autocollants, sans la phrase « Prix d'exemple » et sans « casier de salle ». Reprends-les.
- **Le site en ligne exact, avec toutes ses images, sa 3D et ses scripts :** `refonte/existant/site-noir-2026-12-22/`, ou le dossier `site-…` le plus récent de `refonte/existant/`.
- **Repères à respecter partout :** 40 cm à 19,90 €, 80 cm à 27,90 €. Livraison 4,99 €, en 5 à 6 jours ouvrés. Retours sous 14 jours. Duo : 2 pochettes différentes, −20 % sur la moins chère et livraison offerte, automatique. Bienvenue : −5 € sur la première commande, non cumulable avec le duo. Le stock se lit dans `js/boutique.js` : ne le suppose pas.

## Ce qui doit rester

- **La zone 3D au défilement :** les clientes l'adorent. Garde l'iframe `3d/index.html` et les messages que la page actuelle lui envoie (`postMessage` avec `knit: 1`). Recopie ce code tel quel depuis la page actuelle. Le cadre de la 3D garde `color-scheme:light` : sans ça, une bande blanche apparaît sur fond sombre.
- **Les photos portées de la page en ligne** (`img/sport/`, `img/marque/`…), les photos du 25/12 (voir l'exception plus haut) et le logo Knitly, sans aucune autre image.
- **En haut de la page,** sans défiler loin : le produit, le prix, les couleurs et le bouton d'ajout au panier.
- **Le parcours d'achat qui marche :** garde les attributs et les appels utilisés par `js/boutique.js` et `js/panier.js`, pour que la refonte puisse être mise en ligne telle quelle plus tard.
- **Le bouton d'achat (vérifié le 24/12 sur Apple, Gymshark, Lululemon, Glossier) :** un seul bouton plein, « Ajouter au panier ». Il ajoute vraiment la pochette (`K.ajouter`) et ouvre un panneau panier sans quitter la page (en bas sur téléphone, à droite sur ordinateur) : la pochette choisie, le duo proposé (« Choisir une deuxième couleur », puis « Duo appliqué »), le total exact lu avec `K.totaux()`, « Commander » vers `commande.html` (Apple Pay / Google Pay en haut, sinon coordonnées et carte), « Continuer mes achats » et l'offre −5 €. Pas de second bouton « Acheter » à côté : les grandes marques n'en ont qu'un, et un deuxième bouton fait concurrence au premier. Coloris en commande : seulement « Être prévenu·e de son arrivée ». Le paiement Stripe ne change pas. Exemple : `refonte/maquettes/refontes/2026-12-24_21h25_vitrine-claire-un-bouton/`.
- **Ce que l'utilisateur a aimé (24/12, version « Vitrine claire ») :** le fond blanc, qu'il préfère au noir du site en ligne ; on comprend dès l'arrivée que c'est une pochette ; le premier écran à la Apple (« Votre téléphone. Vos mains libres. » puis une phrase qui dit ce que c'est) ; le bouton « Acheter » toujours visible, en haut et en bas ; beaucoup à lire mais rien de trop, seulement ce qui sert avant et pendant l'achat ; les photos portées, qui font vraies ; les cartes à faire glisser avec des flèches ; le panneau panier aux couleurs du site, qu'il a noté 10/10. Garde ces acquis, change la mise en page, le rythme et la façon de montrer le produit.
- **Un site qui pourra grandir :** comme Apple, Knitly pourra ajouter d'autres catégories plus tard (les autocollants en sont la première). Prévois une structure qui les accueille sans tout refaire, sans inventer de produit qui n'existe pas.
- **Mobile d'abord :** l'utilisateur et ses clientes regardent sur iPhone. L'ordinateur doit être aussi soigné.

## Comment faire la refonte

0. **Cherche d'abord** (section « Toujours chercher » d'`exigence-resultats`) : au moins Apple et deux ou trois boutiques qui vendent très bien. Garde ce qui marche et assemble-le sur Knitly, avec les vraies informations et les vraies images.
1. **Regarde la dernière fois.** Lis `refonte/maquettes/refontes/Sommaire.txt`, puis le `Lisez-moi.txt` de chaque dossier de `refonte/maquettes/refontes/`. Chaque refonte prend **une direction nouvelle** : autre mise en page, autre rythme, autre façon de montrer le produit. Ne refais pas la même page en changeant seulement des couleurs.
2. **Choisis une direction** qui colle à la cible (accessoire de sport chic pour femmes, « gym girl », athleisure, marque premium) et qui suit la logique d'Apple décrite plus haut. Si le skill `design-taste-frontend` est disponible, utilise-le pour le choix de direction et les vérifications.
3. **Écris la page** comme si elle remplaçait `index.html` à la racine du site : mêmes chemins relatifs que la page actuelle (`img/…`, `3d/…`, `js/…`, `css/…`).
4. **Aperçu :** copie le site en ligne dans ton dossier de travail temporaire, remplace son `index.html` par ta refonte, puis sers-le (`python3 -m http.server`). Ne copie jamais les images dans le dépôt.
5. **Vérifie avec Playwright, sur iPhone 15 Pro et en 1440 × 900 :**
   - aucune erreur dans la console, sauf celles du test local : `/.netlify/functions/stock` en 404 et `js.stripe.com` bloqué ;
   - aucune image cassée, rien qui dépasse sur le côté à 390 px de large, titres sur deux lignes au plus ;
   - la 3D se charge et suit le défilement, sans bande blanche ;
   - « Ajouter au panier » sur Neon Rose 40 cm ouvre le panneau avec le bon total, 24,89 € livraison comprise ; avec une deuxième couleur, le duo s'applique ; « Commander » ouvre `commande.html` avec le même total ;
   - les prix, le stock et les offres sont exactement ceux du site.
   - **le test des 5 secondes :** regarde la capture du premier écran sur iPhone comme la cliente qui ne connaît pas Knitly. Peut-elle dire ce que c'est, à quoi ça sert, pour qui et combien, et voit-elle le bouton ? Si une réponse manque, refais le premier écran ;
   - **les portes de sortie :** le lien Instagram et l'offre de −5 € sont visibles ailleurs que dans le pied de page.
6. **N'utilise pas les 4 outils du skill `audit-complet` (Hallmark, Impeccable, Agent Browser, Claude SEO) dans les refontes**, ni pour les dessiner ni pour les vérifier. Décision de l'utilisateur le 25/12/2026, après l'essai dessiné avec eux qu'il a refusé (« ça fait catalogue, j'aime pas ») : « utilise pas les 4 plugs pour les autres refontes ». Ils servent seulement à vérifier son site. Pars de son style (la version ★ « un bouton ») ; les vérifications de l'étape 5 restent, avec Playwright.
7. **Note-la avec le barème du regard client** (`.claude/skills/regard-client/bareme.md`), sur les captures de ta refonte. N'enregistre pas cette note dans `refonte/controle/historique.json` : ce fichier sert seulement au site en ligne. Compare-la à la dernière note du site en ligne. **Tant que ta refonte ne fait pas mieux, améliore-la.** Ne présente pas une refonte moins bonne que le site en ligne.

## Où ranger

Un nouveau dossier par refonte, rangé par date et heure de Paris : `refonte/maquettes/refontes/AAAA-MM-JJ_HHhMM_nom-court/` (le début vient de `TZ=Europe/Paris date +%Y-%m-%d_%Hh%M`, le nom court est celui de la direction, en minuscules avec des tirets). Ne supprime et ne modifie jamais une refonte précédente.

Ajoute ensuite, à la fin de `refonte/maquettes/refontes/Sommaire.txt`, une ligne au même format que les autres : date et heure, nom de la direction, ce qu'elle a de nouveau en quelques mots, note sur 100, dossier. N'enlève jamais une ligne ni une étoile ★ (les étoiles marquent les versions que l'utilisateur a aimées ; tu n'en ajoutes que s'il le dit).

- `index.html` : la page ;
- `Lisez-moi.txt` : la direction en une phrase, ce qui est mieux que le site en ligne, la note sur 100 comparée à celle du site en ligne, et comment la mettre en ligne (remplacer `index.html` dans une copie du site, `node refonte/outils/publier.cjs`, `node refonte/outils/tests-regles.cjs refonte/publication`) ;
- `captures/tel.jpg` et `captures/pc.jpg` : une planche par appareil avec tous les écrans de la page, en JPEG de moins de 2 Mo chacune.

Avant d'écrire, mets-toi à jour (`git fetch origin claude/finalisation && git checkout claude/finalisation && git merge --ff-only origin/claude/finalisation`). Commite seulement ce dossier et le sommaire, et pousse sur `claude/finalisation`. Termine le message de commit par les lignes d'attribution que ta session indique. Aucun nom de modèle dans le commit. Si le push est refusé, ne cherche pas d'autre chemin : dis-le en une ligne dans le rapport.

## Ce que tu dis à l'utilisateur

En français simple, au tutoiement, court, car il lit sur son téléphone :
- le nom de la direction, en quelques mots ;
- 3 choses qui sont mieux que le site en ligne ;
- la note de la refonte, comparée à celle du site en ligne ;
- « Rien n'est en ligne. Si tu veux partir de cette base, dis-le-moi dans notre conversation principale. »

Envoie les deux planches (téléphone, puis ordinateur) avec SendUserFile, en status proactive.
