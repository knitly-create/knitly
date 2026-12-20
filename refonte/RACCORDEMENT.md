# Nouveau site Knitly : raccordement aux intégrations existantes

Plateforme : **Netlify, inchangée**. Le dossier `refonte/site/` se publie exactement comme le site en ligne : même `netlify.toml` (publication `.`, fonctions `netlify/functions`), mêmes fonctions, mêmes variables d'environnement, même compte Stripe.

Mis en ligne sur knitly.fr le 14/12/2026 (voir § 2 septies). Aucune variable d'environnement ni réglage Brevo modifié ; côté Stripe, seuls les deux anciens liens de paiement ont été désactivés et le webhook de test redirigé.

## 1. Modules repris sans aucune modification (fichiers identiques)

| Module | Rôle |
|---|---|
| `netlify/functions/create-payment-intent.js` | Recalcule le total côté serveur et crée le paiement Stripe. Vérifie le code KNITLY5 (signature et usage unique). Refuse les clés live et test mélangées. **Finalisation :** vérifie aussi le stock, compte le Duo sur des pochettes réellement différentes, et décrit la longueur « Long 80 cm ». **Aperçu :** stock lu en direct dans Stripe (§ 2 ter) ; code de bienvenue réservé à une première commande (§ 2 quater) ; carte, Apple Pay et Google Pay seulement (Revolut Pay retiré). |
| `netlify/functions/stock.js` (nouveau) | Donne le stock en direct au navigateur (lecture seule, mis en cache 20 s par Netlify). Sans clé Stripe, il répond « indisponible » et le site garde les valeurs écrites dans `js/boutique.js`. |
| `netlify/lib/` (nouveau) | Code partagé par les fonctions : `stripe.js` (appels et recherches Stripe), `stock.js` (inventaire et calcul du stock), `client.js` (contrôle du code de bienvenue). Non publié : `/netlify/*` répond 404. |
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
| `index.html` | maquette validée v2 | Design inchangé. Ajouts : en-tête de document (`viewport`, icône, aperçu de partage, données Google), lien Panier, vrai ajout au panier, vraie inscription, vraies alertes « Me prévenir », liens légaux réels. Correction : un bloc masqué de la maquette (alerte, formulaire d'offre) restait visible ; une règle `[hidden]` le masque désormais. |

Nouvelles pages, dans la DA de la maquette : `panier.html`, `commande.html`, `confirmation.html`, `css/commun.css`, `js/panier.js`.

**Alerte de retour en stock** (« Me prévenir ») : elle passe par la fonction `contact` existante, inchangée. La demande arrive dans la boîte du studio (`CONTACT_INBOX`), objet « Alerte retour en stock : Klein, 40 cm », avec l'adresse de la personne en « répondre à ». Personne n'est inscrit à la newsletter sans l'avoir demandé. Il faut écrire soi-même aux personnes à l'arrivée du stock : la promesse affichée est « un seul e-mail, à son arrivée ».

## 2 bis. Version publiable

`node refonte/outils/publier.cjs` fabrique `refonte/publication/` à partir de `refonte/site/` : même code, sans le bandeau « Version de test », sans les notes bleues et sans la ligne « Fabrication : À compléter ». Le dossier `assets/` du site en ligne y est recopié pour que les anciens liens (images déjà partagées, icône) répondent toujours. Le script s'arrête si une mention de test reste. Ce dossier est généré : il n'est pas suivi par git.

La mise en ligne remplace le site actuel. L'ancien déploiement reste dans l'historique Netlify et se republie en un clic (Deploys, choisir l'ancien, « Publish deploy »).

**Mis en ligne le 14/12/2026 à 16 h 28 (heure de Paris), avec ton accord** : déploiement Netlify `6b200b04d95bbd1442ca0470`, en production sur `knitly.fr`. Les 8 fonctions ont exactement la même empreinte que dans le déploiement précédent : elles n'ont pas changé. Pour revenir à l'ancien site : déploiement `6b1d9c24ab32f7309048db26` (12/12/2026), « Publish deploy ».

## 2 ter. Stock automatique (aperçu)

Le stock n'est plus écrit à la main après chaque vente. Il est recalculé à chaque demande :

> stock = inventaire de départ + réassorts − pochettes des paiements **confirmés** par Stripe + pochettes des commandes **remboursées en totalité**

- Paiement refusé, abandonné ou annulé : jamais déduit. Paiement « en cours » (virement, 3D Secure lent) : réservé tant qu'il est en cours.
- Remboursement total depuis le tableau de bord Stripe : les pochettes reviennent en stock toutes seules.
- Remboursement partiel, ou colis perdu : métadonnée `stock_retour` sur le paiement (Stripe → le paiement → Métadonnées) : `oui` (tout revient), `non` (rien ne revient), `volt_courtx1` (seulement ces pochettes).
- **Réassort** : une ligne dans `entrees`, en haut de `netlify/lib/stock.js` (date, article, quantité), puis republier. **Recomptage complet** : changer `depuis` et `initial`, vider `entrees`. Le mode d'emploi est en tête du fichier.
- Inventaire de départ : Neon Rose 40 cm × 3 et Volt 40 cm × 3, au 14/12/2026. Seul paiement réussi avant cette date sur le compte : ta commande test Ember du 11/12 (remboursée), hors calcul.
- Au paiement, le serveur relit le stock dans Stripe. S'il n'y arrive pas, il refuse le paiement (« momentanément indisponible », aucun débit) plutôt que de risquer une survente.
- Dans le navigateur, le panier retire de lui-même une pochette devenue épuisée, avec un message, et la page d'accueil met à jour « Disponible en… ».
- Limite : deux clientes qui paient la dernière pièce à la même seconde peuvent toutes deux passer (Stripe n'offre pas de verrou). Le calcul signale alors une survente dans les journaux de la fonction ; il faut rembourser l'une des deux.

## 2 quater. Code de bienvenue KNITLY5 : une seule fois par cliente (aperçu)

Le code est refusé **avant le paiement** si :
1. ce code personnel a déjà servi (paiement réussi ou en cours), ou
2. une commande a déjà été payée sur knitly.fr avec **la même adresse e-mail, le même téléphone ou la même adresse de livraison**, remboursée ou non.

Les variantes courantes sont ramenées à une seule forme avant comparaison : majuscules, `+alias` et points des adresses Gmail, `+33`/`0033`/`06…`, abréviations d'adresse (`bd`, `av`, `r`…). Seules des empreintes irréversibles (condensés) de ces trois données sont enregistrées dans les métadonnées Stripe de la commande, jamais en clair (mention ajoutée à la page Confidentialité ; CGV art. 4 précisées).

Limites : quelqu'un qui change à la fois d'e-mail, de téléphone **et** d'adresse peut réutiliser un autre code. La carte bancaire n'est pas contrôlée avant paiement (il faudrait refondre l'étape de paiement, Apple Pay et Google Pay compris : écarté pour ne pas toucher au paiement qui fonctionne). Les commandes passées avant la mise en ligne n'ont pas d'empreintes : elles sont comparées directement à l'e-mail et au téléphone en clair jusqu'au 31/01/2027 (`EMPREINTES_DEPUIS` dans `netlify/lib/client.js`). **Si la mise en ligne a lieu après cette date, la repousser d'abord.**

## 2 quinquies. Logo et image de partage (aperçu)

Symbole « K·Y » : un K dont le chevron reprend le V de la maille jersey ; couché, il se lit comme un Y : la première et la dernière lettre de KNITLY dans un seul signe. Mot KNITLY en Instrument Sans (licence libre OFL), lettres vectorisées. Fichiers dans `img/logo/` : symbole, nom, logo complet, chacun en encre et en crème. Utilisé pour : `favicon.svg`, `favicon.ico` (16, 32, 48 px), `img/apple-touch-icon.png`, `img/icone-192.png`, `img/icone-512.png`, `site.webmanifest` L'image de partage (aperçu de lien WhatsApp, Instagram, etc.) est `img/partage-logo-knitly.jpg` (1200 × 630) : le nouveau logo, k noir et maille rose sur fond crème, déclarée sur toutes les pages publiques ; l'ancienne carte « K KNITLY » a été supprimée. Les anciens fichiers `img/knitly-icon.png` et `img/partage.jpg` restent en place (liens déjà partagés). L'en-tête du site garde le mot « Knitly » de la maquette validée.

**Dates des pages légales** : CGV « En vigueur au 14 décembre 2026 » et Confidentialité « Dernière mise à jour : 14 décembre 2026 » (Revolut Pay retiré, règle du code de bienvenue, empreintes). À remplacer par la date réelle de mise en ligne.

## 2 sexies. Copie d'aperçu (projet Netlify séparé)

- Projet **knitly-apercu** (`cf5953b6-6c5b-40b0-b62c-40a311cdb8dd`), adresse **https://knitly-apercu.netlify.app**. Le projet `studio-knitly` (knitly.fr) n'a pas été touché.
- Fabrication : `node refonte/outils/publier.cjs && node refonte/outils/copie-apercu.cjs` → `refonte/apercu/` (non suivi). Différences avec la version publiable : en-tête `X-Robots-Tag: noindex, nofollow`, balises de partage pointées vers l'adresse de l'aperçu.
- Aucune variable d'environnement sur ce projet : aucun paiement possible (le serveur refuse avant tout appel à Stripe), pas d'e-mails, stock en direct remplacé par les valeurs de départ. Pour y faire des paiements **de test** : sur knitly-apercu, ajouter `STRIPE_SECRET_KEY` = `sk_test_…`, `STRIPE_PUBLISHABLE_KEY` = `pk_test_…`, `STRIPE_WEBHOOK_SECRET` = secret du webhook de test (Stripe, mode test → Webhooks → révéler), `PROMO_SECRET`, et les variables Brevo si l'on veut les e-mails ; puis redéployer.
- **Webhook de test** `we_1UT8rEJ6kdVisBATyz6Ee0Mu` : adresse corrigée le 14/12/2026 vers `https://knitly-apercu.netlify.app/.netlify/functions/stripe-webhook` (son secret ne change pas). Le webhook live (`knitly.fr`) n'a pas été modifié.

## 2 septies. Mise en production du 14/12/2026 (19 h 25, heure de Paris), à ta demande

- Déploiement **`6b20349d36fe113d03b4c424`** sur `studio-knitly` → knitly.fr, fabriqué depuis `refonte/publication/` (pas depuis la copie d'aperçu). Commit `79fe6a9`.
- Comparé avant envoi avec la version qui était en ligne (`6b200ccd0dc5920f97790526`, commit `007f677`) : 34 fichiers différents (pages, panier, paiement, logo, stock) ; seules les photos `provisoire-*.webp` disparaissent (renommées `portee-*.webp`).
- Variables d'environnement de production non touchées (clés Stripe live, webhook, Brevo, ADMIN_KEY). Webhook live et domaine de paiement Apple Pay / Google Pay de knitly.fr inchangés et actifs.
- Contrôles avant envoi : 44/44 règles, 120/120 contrôles navigateur, fonctions empaquetées comme chez Netlify puis exécutées (stock, paiement, article épuisé refusé), requêtes de stock exécutées sur le compte Stripe live (aucun paiement depuis l'inventaire).
- Contrôles après envoi (journaux Netlify, visiteurs réels) : pages, icônes et 3D servies en 200 ; fonction `stock` en 200 sans erreur, lecture Stripe en direct. Seules erreurs : robots qui cherchent WordPress.
- **Retour arrière** si besoin : Netlify → studio-knitly → Deploys → `6b200ccd…` → « Publish deploy ».
- Reste à faire hors site : le logo et la couleur orange des reçus Stripe (Stripe → Paramètres → Image de marque) ; les e-mails (phase séparée).

**14/12/2026, 20 h 25 — photo de la section maille, à ta demande.** La vraie photo de l'ancien site (`existant/site-en-ligne-v5/assets/closeup-orange-detail.jpg`, pochette orange à plat avec le téléphone, section « Double couche ») remplace le rendu 3D sous « Une côte fine, en double épaisseur. » (`img/photo-maille-a-plat.webp`, 1600 px). Elle ne suit plus le coloris choisi. Texte, mise en page et autres images inchangés. Commit `a92b9f1`.
- Premier envoi `6b204184213aeb6f2ac996c3` : **erreur de ma part**, le banc d'essai avait écrit ses résultats (captures, e-mail de test fictif, `resultats.json`) dans `publication/`, partis en ligne pendant environ 5 minutes, sur des adresses reliées à aucune page. Données fictives uniquement, aucune clé.
- Corrigé : version reconstruite proprement (146 fichiers), envoi **`6b2042b3fd4c53fad96d433a`** (fonctions identiques, aucun nouveau fichier). Le banc refuse désormais d'écrire dans `site/`, `publication/` ou `apercu/` (commit `a18d2dc`).
- Retour arrière sans la photo : Deploys → `6b20349d…` → « Publish deploy ».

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

- `node refonte/outils/tests-regles.cjs` : **44 sur 44** (aperçu : stock en direct, remboursements, `stock_retour`, panne Stripe, code de bienvenue par e-mail, téléphone et adresse, carte seule). Les totaux du navigateur et ceux de la vraie fonction serveur concordent (une pochette, duo, duo + code, code valide, faux code, code déjà utilisé, clés mélangées, prix envoyé par le navigateur ignoré…).
- `NODE_PATH=$(npm root -g) node refonte/outils/demo-parcours.cjs <dossier>` : **109 sur 109** sur la version de test ; avec `KNITLY_SITE=publication`, **120 sur 120** sur la version publiable (aperçu : stock épuisé pendant une visite, remboursement, logo, lien Instagram, aucune « Photo provisoire ») (finalisation : panier vide, pages d'information, ancien paiement désactivé) (contrôles en plus : aucune mention de test visible, fichiers servis). Parcours complet : produit, panier, code de bienvenue, commande, confirmation, puis webhook signé et e-mails. Également testés : offre duo, refus de carte, Stripe bloqué, panne serveur, clés mélangées, Suisse, statuts « en cours » et « non finalisé », anciennes adresses, alertes « Me prévenir » (envoi réussi et envoi impossible). Testé en largeur 360, 390, 768, 1024 et 1440 px.
  Ce qui est réel dans ce banc : les pages et les fonctions Netlify d'origine. Ce qui est imité : les réponses de Stripe et de Brevo. La doublure de Stripe.js n'existe que dans `outils/` et s'affiche en jaune sur les captures.

## 5. À vérifier avec un accès réel à Stripe (mode test)

1. L'affichage du vrai formulaire carte (Payment Element) et l'apparence du thème.
2. Un paiement avec la carte 4242 4242 4242 4242, puis le retour sur la confirmation.
3. Un paiement avec 3D Secure (carte 4000 0027 6000 3184).
4. Apple Pay (iPhone, Safari, une carte dans Cartes) et Google Pay (Android, Chrome) sur de vrais appareils, une fois le site publié sur `knitly.fr`.
5. Revolut Pay : **retiré** du paiement et des CGV (aperçu), faute de confirmation de son fonctionnement.
6. La réception du webhook signé par Stripe, et les deux e-mails Brevo réellement envoyés.
7. La recherche Stripe de l'usage unique du code KNITLY5 sur de vrais paiements.

## 6. Points relevés dans la configuration actuelle (rien n'a été modifié)

- **Apple Pay / Google Pay — corrigé le 14/12/2026, avec ton accord** : `knitly.fr` est maintenant enregistré comme domaine de paiement, en live (`pmd_1UmarZJ6kdVisBATeEwwKPyK`) et en test (`pmd_1UmaraJ6kdVisBATSRpwhiTV`). Statut « actif » pour Apple Pay et Google Pay. Apple Pay et Google Pay sont activés dans la configuration des moyens de paiement (live). `www.knitly.fr` n'est pas enregistré : Netlify renvoie `www` vers `knitly.fr` avant l'affichage de la page, les boutons s'affichent donc sur `knitly.fr`. Les boutons n'apparaissent pas sur les adresses de prévisualisation Netlify (`…--studio-knitly.netlify.app`), qui ne sont pas enregistrées.
- **Webhook de test** : **corrigé le 14/12/2026** (il pointait vers `studio-knitly.netlify.app`, redirigé vers `knitly.fr`) : il vise maintenant la copie d'aperçu, voir § 2 sexies.
- `create-checkout.js` : **corrigé (finalisation)**, désactivé.
- Stock : **automatique (aperçu)**, voir § 2 ter. `js/boutique.js` ne garde que les valeurs de départ, affichées avant l'arrivée du stock en direct ; `tests-regles.cjs` échoue si elles diffèrent de l'inventaire.
- **Anciens liens de paiement Stripe** : **désactivés le 14/12/2026** (avec ton accord conditionnel). « Knitly Court » (`plink_1TYHZMJ6kdVisBATvmliawXX`) et « Knitly Grand » (`plink_1TYHZKJ6kdVisBAToPdq5vP9`) : 24 sessions ouvertes au total, toutes expirées sans paiement, la dernière le 14/06/2026 ; aucun fichier du site en ligne ne les utilise. Ils ne demandaient ni coloris, ni adresse, ni frais de port, et acceptaient 99 pièces. Le lien affiche maintenant « Ce lien de paiement n'est plus utilisé. Les pochettes Knitly se commandent sur knitly.fr. » Réactivable en un clic (Stripe → Liens de paiement). Les 5 autres liens du compte (autres produits) n'ont pas été touchés.
- **Code de bienvenue** : **corrigé (aperçu)**, voir § 2 quater.
- Les e-mails de commande et de bienvenue gardent l'ancien design (refonte prévue plus tard).
- **Image de marque Stripe — couleurs changées le 14/12/2026, avec ton accord** : couleur de marque `#16140f` (encre, avant `#c2552c` orange) et couleur d'accent `#f3f2ef` (crème, avant `#16140f`). Réglages Checkout, moyens de paiement, clés, webhooks : inchangés. **Logo et icône : encore les anciens.** Stripe n'accepte pas d'image par lien, seulement un fichier téléversé, ce que l'accès Stripe utilisé ici ne permet pas. À faire dans le tableau de bord : Paramètres → Image de marque → Icône et Logo → fichier `knitly-icone-stripe.png` (512 × 512, fond encre, K crème, sans transparence, tiré de `img/icone-512.png`). Stripe envoie un reçu à chaque paiement (adresse transmise par le site) : le vérifier avec « Voir le reçu » dans le tableau de bord, qui affiche toujours l'image de marque actuelle.

**20/12/2026, 01 h 18 (heure de Paris) — photos portées en ligne, à ta demande.** Déploiement **`6b271eba85afe073f492e4d1`** sur `studio-knitly` → knitly.fr, fabriqué depuis `refonte/publication/` (commit `209936a`). Seul changement depuis la mise en ligne précédente : la page d'accueil et 9 fichiers photo (`img/photo-*.webp`). Fonctions identiques (mêmes empreintes), variables de production non touchées. Aperçu identique déjà vérifié sur knitly-apercu (`6b271ce239c8a606f77d6b01`).
- Retour arrière : Netlify → studio-knitly → Deploys → `6b2042b3…` → « Publish deploy ».
