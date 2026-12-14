# Nouveau site Knitly : raccordement aux intégrations existantes

Plateforme : **Netlify, inchangée**. Le dossier `refonte/site/` se publie exactement comme le site en ligne : même `netlify.toml` (publication `.`, fonctions `netlify/functions`), mêmes fonctions, mêmes variables d'environnement, même compte Stripe.

Rien n'a été déployé, et aucune configuration n'a été modifiée : ni Stripe, ni Netlify, ni Brevo.

## 1. Modules repris sans aucune modification (fichiers identiques)

| Module | Rôle |
|---|---|
| `netlify/functions/create-payment-intent.js` | Recalcule le total côté serveur et crée le paiement Stripe. Vérifie le code KNITLY5 (signature et usage unique). Refuse les clés live et test mélangées. |
| `netlify/functions/stripe-webhook.js` | Reçoit `payment_intent.succeeded` (signé). Attribue le numéro KN-…, l'enregistre dans Stripe, puis envoie les e-mails client et boutique via Brevo. |
| `netlify/functions/subscribe.js` | Inscription Brevo et e-mail de bienvenue contenant le code personnel KNITLY5. |
| `netlify/functions/public-config.js` | Fournit la clé publique Stripe (variable Netlify). |
| `netlify/functions/ship-notify.js`, `expedier.html` | Envoi du numéro de suivi (page d'administration). |
| `netlify/functions/diagnostic.js`, `diagnostic.html` | Diagnostic de configuration (page d'administration). |
| `netlify/functions/contact.js` | Formulaire de contact. |
| `netlify/functions/create-checkout.js` | Ancienne fonction, conservée. Les nouvelles pages ne l'utilisent pas. |
| `pricing.js` | Règles de prix, partagées par le navigateur et le serveur. |
| `payment-config.js` | Clé publique de secours et adresses des fonctions. |
| `netlify.toml` | Redirections, en-têtes de sécurité, fichiers protégés. |
| Pages légales, `404.html`, `robots.txt`, `sitemap.xml` et leurs feuilles de style | Contenu juridique inchangé. |

## 2. Modules repris et adaptés à la nouvelle interface

| Nouveau fichier | Repris de | Adaptation |
|---|---|---|
| `js/paiement.js` | `checkout-pay.js` | 4 retouches, marquées « REFONTE » dans le fichier (`diff -u ../existant/site-en-ligne-v5/checkout-pay.js js/paiement.js`) : retour vers `confirmation.html` ; police Instrument Sans ; suppression du mode « aperçu » qui simulait une commande sans clé ; dépendances fournies par `js/commande.js`. |
| `js/commande.js` | fonctions de `checkout.html` et `site.js` | Mêmes contrôles de formulaire (code postal de 5 ou 4 chiffres selon le pays, téléphone d'au moins 8 chiffres). Même mémorisation (`knitly-customer`). Messages d'erreur sous chaque champ. Formulaire Stripe aux couleurs de la maquette. |
| `js/confirmation.js` | script de `account.html` | Même règle : « confirmé » seulement si Stripe renvoie `succeeded`, et le panier n'est vidé qu'à ce moment-là. La clé est désormais lue par `public-config`, ce qui corrige l'ancienne page en mode test. |
| `js/boutique.js` | partie panier de `site.js` | Même stockage (`knitly-cart`, `knitly-promo`, `knitly-duo`), mêmes identifiants (`<coloris>_court` / `_grand`). Une seule liste de stock pour toutes les pages. |
| `account.html`, `checkout.html` | anciennes adresses | Renvoient vers les nouvelles pages en gardant les paramètres de Stripe, utile pour un paiement commencé sur l'ancien site. |
| `index.html` | maquette validée v2 | Design inchangé. Ajouts : en-tête de document (`viewport`, absent de la maquette), lien Panier, vrai ajout au panier, vraie inscription, liens légaux réels. |

Nouvelles pages, dans la DA de la maquette : `panier.html`, `commande.html`, `confirmation.html`, `css/commun.css`, `js/panier.js`.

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

- `node refonte/outils/tests-regles.cjs` : **13 sur 13**. Les totaux du navigateur et ceux de la vraie fonction serveur concordent (une pochette, duo, duo + code, code valide, faux code, code déjà utilisé, clés mélangées, prix envoyé par le navigateur ignoré…).
- `NODE_PATH=$(npm root -g) node refonte/outils/demo-parcours.cjs <dossier>` : **59 sur 59**. Parcours complet : produit, panier, code de bienvenue, commande, confirmation, puis webhook signé et e-mails. Également testés : offre duo, refus de carte, Stripe bloqué, panne serveur, clés mélangées, Suisse, statuts « en cours » et « non finalisé », anciennes adresses. Testé en largeur 360, 390, 768, 1024 et 1440 px.
  Ce qui est réel dans ce banc : les pages et les fonctions Netlify d'origine. Ce qui est imité : les réponses de Stripe et de Brevo. La doublure de Stripe.js n'existe que dans `outils/` et s'affiche en jaune sur les captures.

## 5. À vérifier avec un accès réel à Stripe (mode test)

1. L'affichage du vrai formulaire carte (Payment Element) et l'apparence du thème.
2. Un paiement avec la carte 4242 4242 4242 4242, puis le retour sur la confirmation.
3. Un paiement avec 3D Secure (carte 4000 0027 6000 3184).
4. Apple Pay et Google Pay sur de vrais appareils (domaine enregistré obligatoire, voir 6).
5. Revolut Pay : activé ou non sur le compte. Sinon, le script repasse automatiquement en carte seule.
6. La réception du webhook signé par Stripe, et les deux e-mails Brevo réellement envoyés.
7. La recherche Stripe de l'usage unique du code KNITLY5 sur de vrais paiements.

## 6. Points relevés dans la configuration actuelle (rien n'a été modifié)

- **Apple Pay / Google Pay** : seuls `studio-knitly.netlify.app`, `checkout.stripe.com` et `buy.stripe.com` sont enregistrés comme domaines de paiement (live et test). **`knitly.fr` n'y figure pas**, alors que le site en ligne redirige vers `knitly.fr`. Les boutons risquent donc de ne pas s'afficher sur le site actuel. Correction : Stripe, Paramètres, Domaines des moyens de paiement, ajouter `knitly.fr`. À faire avec ton accord.
- **Webhook de test** : il pointe vers `studio-knitly.netlify.app`, que `netlify.toml` redirige (301) vers `knitly.fr`. Stripe ne suit pas les redirections : en mode test, la confirmation par e-mail échoue probablement.
- `create-checkout.js` (ancienne fonction) accepte encore le code générique « KNITLY5 ». Les nouvelles pages ne l'appellent pas.
- Le stock n'est pas vérifié côté serveur. Le navigateur le limite, mais le serveur accepterait un coloris « en commande ».
- L'alerte de retour en stock (« Me prévenir ») n'existe pas sur le site en ligne. Sur la version de test, elle n'envoie rien et le dit.
