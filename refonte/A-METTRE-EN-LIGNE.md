# Modifications prêtes, à mettre en ligne au « go » de Last

Rien de cette liste n'est en ligne sur knitly.fr. On la met en ligne d'un seul coup, seulement quand Last dit « go ».

| Date | Modification | Commit | Vérifié |
|---|---|---|---|
| 27/12 | Photo du jaune en 40 cm : quand on choisit Volt en 40 cm, le site montre `img/sport/volt-court-studio.webp` (elle marche devant le studio Reformer, photo du 25/12 validée par Muse). En 80 cm, la photo en bandoulière reste. | c6e5310 | Oui, clic 40 cm puis Volt sur iPhone : bonne photo, légende « Volt, 40 cm », tête entière |
| 27/12 | Photos en 40 cm de l'orange et du bleu : quand on choisit Ember ou Klein en 40 cm, le site montre `img/sport/ember-court-rue.webp` et `img/sport/klein-court-tour.webp` (envoyées par Last le 27/12). En 80 cm, leurs photos en bandoulière restent. | 39b1c53 | Oui, clic 40 cm puis Ember et Klein sur iPhone : bonnes photos, légendes « 40 cm », têtes entières |
| 28/12 | 3D plus rapide : elle démarre dès l'ouverture de la page (avant : seulement une fois toute la page chargée). Pendant son chargement, une image de la 1re étape s'affiche tout de suite (plus d'écran gris), en version 2,5 fois plus légère ; les images des étapes 2 à 4 ne se chargent que si besoin, pour laisser la connexion à la 3D. | 75896b1 | Oui, iPhone simulé en connexion lente : 1re image visible 1 s après le clic (avant : écran gris), 3D prête ~1,5 s plus tôt ; défilement des 3 étapes OK, aucune erreur |
| 28/12 | Photo du noir en 80 cm : quand on choisit Shadow en 80 cm, le site montre `img/sport/shadow-long-rue.webp` (en bandoulière, envoyée par Last le 28/12). En 40 cm, la photo à la main reste. | 384a061 | Oui, les 12 choix (6 coloris × 2 longueurs) recliqués : 11 bonnes photos, seul le marron 40 cm montre encore le 80 cm (photo à venir) ; prix et boutons OK, aucune erreur |
| 28/12 | Photo du marron en 40 cm : quand on choisit Cognac en 40 cm, le site montre `img/sport/cognac-court-cafe.webp` (à la main, envoyée par Last le 28/12). En 80 cm, la photo en bandoulière reste. | 1b3f0f1 | Oui, les 12 choix (6 coloris × 2 longueurs) recliqués : 12 sur 12 bonnes photos et légendes, prix et boutons OK, aucune erreur |

Toutes les photos de longueur sont là : chaque coloris a sa photo en 40 cm et en 80 cm.

**Mis en ligne le 28/12 à 1 h 11 (Paris), sur le go de Last** : toutes les lignes ci-dessus (photos 40/80 cm des 6 coloris + 3D plus rapide). Deploy Netlify 6b31a912faf89048833d1514, état « ready », 10 fichiers changés (index.html, les 5 nouvelles photos, les 4 images légères de la 3D), rien d'autre.

## En attente du prochain « go »

| Date | Modification | Commit | Vérifié |
|---|---|---|---|
| 30/12 | Code −5 € en duo : le panier, la page de commande et la FAQ disaient que le code restait « valable pour une prochaine commande ». Faux, il ne marche que sur une première commande. Nouveaux textes : « non appliqué, il ne se cumule pas avec l'offre duo » et « Il n'est valable que sur une première commande ». FAQ : « si votre première commande est un duo, c'est l'offre duo qui s'applique ». Règles de prix et de paiement inchangées. | e88347d | Oui : 44 vérifications des règles réussies ; iPhone simulé, duo Neon Rose + Volt avec code = 35,82 €, nouveau message visible, aucun ancien texte ; 1 pochette avec code = 19,89 € ; aucune erreur hors Stripe bloqué en local |
| 30/12 | Matière : la page d'accueil disait « 85 % polyester, 14 % nylon, 1 % polyuréthane », sans étiquette ni fiche pour le prouver. La fiche du fournisseur (1688) dit polyester, intérieur compris. Nouveaux textes : « Maille polyester. » et, dans Caractéristiques, « Polyester, à l'extérieur comme à l'intérieur ». La phrase sur le polyuréthane est retirée. | 6d13cc6 | Oui : 44 vérifications des règles réussies ; iPhone simulé, les deux textes visibles, plus aucun « nylon » ni « polyuréthane » dans la page, pas de débordement, aucune erreur JS |
| 30/12 | Coutures : le site parlait d'« une seule couture droite, sur sa partie haute ». Last a vérifié sur le produit : il y en a trois, une en haut, une en bas et une au dos. Caractéristiques : « une couture droite en haut, une en bas et une au dos ». FAQ : « Les coutures, un défaut ? Non. La bande est fermée par trois coutures droites : une en haut, une en bas et une au dos. Elles font partie de la fabrication. » La phrase sur le poids du téléphone est retirée. | a8d1f81 | Oui : 44 vérifications des règles réussies ; iPhone simulé, les deux textes visibles, pas de débordement, aucune erreur JS |


**Mis en ligne le 30/12 à 13 h 13 (Paris), sur le go de Last** : les lignes « En attente » ci-dessus (code −5 € en duo, matière polyester, trois coutures). Deploy Netlify 6b34f56cb8c34766849bef33, état « ready », 3 fichiers changés (index.html, js/panier.js, js/commande.js), fonctions de paiement inchangées.

**Prêt, en attente du « go » (30/12)** : e-mail du code de bienvenue −5 € aux couleurs du site (netlify/functions/subscribe.js). Avant : fond crème, titre à empattements, code dans un pavé rouge. Après : même allure que la newsletter (carte blanche sur fond gris clair, police Apple, encre #1d1d1f, bouton rose #c8155a « Choisir la mienne »), code sur une ligne de 320 à 430 px de large, version texte ajoutée pour les messageries qui n'affichent pas le HTML. Textes inchangés sur le fond (−5 €, une seule fois, première commande, non cumulable avec le duo). Le calcul du code et sa signature ne bougent pas. Vérifié : 44 vérifications du site, banc paiement 27/27, code généré et signature valides, captures iPhone 15 Pro, iPhone SE, Pixel 7, Galaxy S8 sans débordement.

**Mis en ligne le 30/12 à 14 h 03 (Paris), sur le go de Last** : e-mail du code de bienvenue −5 € aux couleurs du site (ligne ci-dessus). Deploy Netlify 6b3501137c15d98004045d27, état « ready ». Seule la fonction « subscribe » a été redéployée ; les fonctions de paiement, de stock et de contact sont inchangées.
