# Nouveau site Knitly : raccordement aux intégrations existantes

Plateforme : **Netlify, inchangée**. Le dossier `refonte/site/` se publie exactement comme le site en ligne : même `netlify.toml` (publication `.`, fonctions `netlify/functions`), mêmes fonctions, mêmes variables d'environnement, même compte Stripe.

Rien n'a été déployé, et aucune configuration n'a été modifiée : ni Stripe, ni Netlify, ni Brevo.

## 1. Modules repris sans aucune modification (fichiers identiques)

| Module | Rôle |
|---|---|
| `netlify/functions/create-payment-intent.js` | Recalcule le total côté serveur et crée le paiement Stripe. Vérifie le code KNITLY5 (signature et usage unique). Refuse les clés live et test mélangées. **Finalisation :** vérifie aussi le stock, compte le Duo sur des pochettes réellement différentes, et décrit la longueur « Long 80 cm ». |
| `netlify/functions/stripe-webhook.js` | Reçoit `payment_intent.succeeded` (signé). Attribue le numéro KN-…, l'enregistre dans Stripe, puis envoie les e-mails client et boutique via Brevo. **Finalisation :** seul le libellé « Grand 80 cm » devient « Long 80 cm ». |
| `netlify/functions/subscribe.js` | Inscription Brevo et e-mail de bienvenue contenant le code personnel KNITLY5. |
| `netlify/functions/public-config.js` | Fournit la clé publique Stripe (variable Netlify). |
| `netlify/functions/ship-notify.js`, `expedier.html` | Envoi du numéro de suivi (page d'administration). **Finalisation :** libellé « Long 80 cm ». |
| `netlify/functions/diagnostic.js`, `diagnostic.html` | Diagnostic de configuration (page d'administration). |
| `netlify/functions/contact.js` | Formulaire de contact. |
| `netlify/functions/create-checkout.js` | Ancienne fonction. **Finalisation :** désactivée (répond 410, ne crée rien chez Stripe), car elle acceptait le code générique KNITLY5 et les coloris épuisés. Original : `existant/site-en-ligne-v5/`. |
| `pricing.js` | Règles de prix, partagées par le navigateur et le serveur. **Finalisation :** Duo compté sur des pochettes différentes, comme le serveur. |
| `payment-config.js` | Clé publique de secours et adresses des fonctions. **Finalisation :** anciens liens Stripe (Payment Links) retirés du fichier public. |
| `netlify.toml` | Redirections, en-têtes de sécurité, fichiers protégés. |
| Pages légales, `404.html`, `robots.txt`, `sitemap.xml` | **Finalisation :** barre, pied de page et mise en forme du nouveau site (`css/legal.css`). CGV art. 3 : « Court (40 cm) » et « Long (80 cm) », avec la façon de porter chaque longueur, comme sur la fiche produit. Confidentialité : cdnjs retiré (la 3D est hébergée sur le site). Le reste du contenu juridique est inchangé. |

## 2. Modules repris et adaptés à la nouvelle interface

| Nouveau fichier | Repris de | Adaptation |
|---|---|---|
| `js/paiement.js` | `checkout-pay.js` | 4 retouches, marquées « REFONTE » dans le fichier (`diff -u ../existant/site-en-ligne-v5/checkout-pay.js js/paiement.js`) : retour vers `confirmation.html` ; police Instrument Sans ; suppression du mode « aperçu » qui simulait une commande sans clé ; dépendances fournies par `js/commande.js`. |
| `js/commande.js` | fonctions de `checkout.html` et `site.js` | Mêmes contrôles de formulaire (code postal de 5 ou 4 chiffres selon le pays, téléphone d'au moins 8 chiffres). Même mémorisation (`knitly-customer`). Messages d'erreur sous chaque champ. Formulaire Stripe aux couleurs de la maquette. |
| `js/confirmation.js` | script de `account.html` | Même règle : « confirmé » seulement si Stripe renvoie `succeeded`, et le panier n'est vidé qu'à ce moment-là. La clé est désormais lue par `public-config`, ce qui corrige l'ancienne page en mode test. |
| `js/boutique.js` | partie panier de `site.js` | Même stockage (`knitly-cart`, `knitly-promo`, `knitly-duo`), mêmes identifiants (`<coloris>_court` / `_grand`). Une seule liste de stock pour toutes les pages. |
| `account.html`, `checkout.html` | anciennes adresses | Renvoient vers les nouvelles pages en gardant les paramètres de Stripe, utile pour un paiement commencé sur l'ancien site. |
| `index.html` | maquette validée v2 | Design inchangé. Ajouts : en-tête de document (`viewport`, icône, aperçu de partage `img/partage.jpg`, données Google), lien Panier, vrai ajout au panier, vraie inscription, vraies alertes « Me prévenir », liens légaux réels. Correction : un bloc masqué de la maquette (alerte, formulaire d'offre) restait visible ; une règle `[hidden]` le masque désormais. |

Nouvelles pages, dans la DA de la maquette : `panier.html`, `commande.html`, `confirmation.html`, `css/commun.css`, `js/panier.js`.

**Alerte de retour en stock** (« Me prévenir ») : elle passe par la fonction `contact` existante, inchangée. La demande arrive dans la boîte du studio (`CONTACT_INBOX`), objet « Alerte retour en stock : Klein, 40 cm », avec l'adresse de la personne en « répondre à ». Personne n'est inscrit à la newsletter sans l'avoir demandé. Il faut écrire soi-même aux personnes à l'arrivée du stock : la promesse affichée est « un seul e-mail, à son arrivée ».

## 2 bis. Version publiable

`node refonte/outils/publier.cjs` fabrique `refonte/publication/` à partir de `refonte/site/` : même code, sans le bandeau « Version de test », sans les notes bleues et sans la ligne « Fabrication : À compléter ». Le dossier `assets/` du site en ligne y est recopié pour que les anciens liens (images déjà partagées, icône) répondent toujours. Le script s'arrête si une mention de test reste. Ce dossier est généré : il n'est pas suivi par git.

La mise en ligne remplace le site actuel. L'ancien déploiement reste dans l'historique Netlify et se republie en un clic (Deploys, choisir l'ancien, « Publish deploy »).

**Mis en ligne le 14/12/2026 à 16 h 28 (heure de Paris), avec ton accord** : déploiement Netlify `6b200b04d95bbd1442ca0470`, en production sur `knitly.fr`. Les 8 fonctions ont exactement la même empreinte que dans le déploiement précédent : elles n'ont pas changé. Pour revenir à l'ancien site : déploiement `6b1d9c24ab32f7309048db26` (12/12/2026), « Publish deploy ».

## 3. Variables d'environnement Netlify

Elles existent déjà sur le site en ligne : il n'y a rien à créer.

| Variable | Utilisée par |
|---|---|
| `STRIPE_SECRET_KEY` | paiement, webhook, expédition, diagnostic |
| `STRIPE_PUBLISHABLE_KEY` | public-config (sinon, la clé live de `payment-config.js` est utilisée) |
| `STRIPE_WEBHOOK_SECRET` | webhook (secret propre à chaque adresse de webhook) |
| `PROMO_SECRET` (ou `ADMIN_KEY`) | signature des codes KNITLY5 |
| `ADMIN_KEY` | pages d'administration |
| `BREVO_API_KEY`, `BREVO_SENDER`, `BREVO_SENDER_NAME`, `BREVO_LIST_ID` | e-mails et newsletter |
| `CONTACT_INBOX`, `ORDER_INBOX`, `REPLY_TO` | adresses de la boutique |
| `URL` | fournie par Netlify (lien de l'e-mail de bienvenue) |

Le webhook live pointe vers `https://knitly.fr/.netlify/functions/stripe-webhook`. Le nouveau site garde ce chemin : l'adresse et son secret restent valables sans rien changer dans Stripe.

## 4. Vérifié ici, sans réseau Stripe

- `node refonte/outils/tests-regles.cjs` : **21 sur 21** (13 au départ, plus 8 sur le stock et le Duo). Les totaux du navigateur et ceux de la vraie fonction serveur concordent (une pochette, duo, duo + code, code valide, faux code, code déjà utilisé, clés mélangées, prix envoyé par le navigateur ignoré…).
- `NODE_PATH=$(npm root -g) node refonte/outils/demo-parcours.cjs <dossier>` : **71 sur 71** sur la version de test ; avec `KNITLY_SITE=publication`, **103 sur 103** sur la version publiable (finalisation : panier vide, pages d'information, ancien paiement désactivé) (contrôles en plus : aucune mention de test visible, fichiers servis). Parcours complet : produit, panier, code de bienvenue, commande, confirmation, puis webhook signé et e-mails. Également testés : offre duo, refus de carte, Stripe bloqué, panne serveur, clés mélangées, Suisse, statuts « en cours » et « non finalisé », anciennes adresses, alertes « Me prévenir » (envoi réussi et envoi impossible). Testé en largeur 360, 390, 768, 1024 et 1440 px.
  Ce qui est réel dans ce banc : les pages et les fonctions Netlify d'origine. Ce qui est imité : les réponses de Stripe et de Brevo. La doublure de Stripe.js n'existe que dans `outils/` et s'affiche en jaune sur les captures.

## 5. À vérifier avec un accès réel à Stripe (mode test)

1. L'affichage du vrai formulaire carte (Payment Element) et l'apparence du thème.
2. Un paiement avec la carte 4242 4242 4242 4242, puis le retour sur la confirmation.
3. Un paiement avec 3D Secure (carte 4000 0027 6000 3184).
4. Apple Pay (iPhone, Safari, une carte dans Cartes) et Google Pay (Android, Chrome) sur de vrais appareils, une fois le site publié sur `knitly.fr`.
5. Revolut Pay : activé ou non sur le compte. Sinon, le script repasse automatiquement en carte seule.
6. La réception du webhook signé par Stripe, et les deux e-mails Brevo réellement envoyés.
7. La recherche Stripe de l'usage unique du code KNITLY5 sur de vrais paiements.

## 6. Points relevés dans la configuration actuelle (rien n'a été modifié)

- **Apple Pay / Google Pay — corrigé le 14/12/2026, avec ton accord** : `knitly.fr` est maintenant enregistré comme domaine de paiement, en live (`pmd_1UmarZJ6kdVisBATeEwwKPyK`) et en test (`pmd_1UmaraJ6kdVisBATSRpwhiTV`). Statut « actif » pour Apple Pay et Google Pay. Apple Pay et Google Pay sont activés dans la configuration des moyens de paiement (live). `www.knitly.fr` n'est pas enregistré : Netlify renvoie `www` vers `knitly.fr` avant l'affichage de la page, les boutons s'affichent donc sur `knitly.fr`. Les boutons n'apparaissent pas sur les adresses de prévisualisation Netlify (`…--studio-knitly.netlify.app`), qui ne sont pas enregistrées.
- **Webhook de test** : il pointe vers `studio-knitly.netlify.app`, que `netlify.toml` redirige (301) vers `knitly.fr`. Stripe ne suit pas les redirections : en mode test, la confirmation par e-mail échoue probablement.
- `create-checkout.js` : **corrigé (finalisation)**, désactivé.
- Stock côté serveur : **corrigé (finalisation)**. Le stock est écrit à deux endroits : `js/boutique.js` (affichage) et `netlify/functions/create-payment-intent.js` (paiement). `tests-regles.cjs` échoue s'ils diffèrent. Il ne baisse pas tout seul après une vente : à mettre à jour à la main (les deux lignes) après chaque vente ou réassort.
- **Anciens liens de paiement Stripe** : deux liens « Knitly Court » et « Knitly Grand » (`buy.stripe.com/bJefZi…`, `buy.stripe.com/bJe14o…`) sont toujours actifs chez Stripe. Ils ne demandent ni coloris, ni adresse, ni frais de port, et acceptent jusqu'à 99 pièces. Le site ne les publie plus. Les désactiver demande ton accord (réglage Stripe).
- **Code de bienvenue** : les CGV disent « sur la première commande ». Le serveur garantit un seul usage par code, pas qu'il s'agit de la première commande de la personne.
- Les e-mails de commande et de bienvenue gardent l'ancien design (refonte prévue plus tard).
