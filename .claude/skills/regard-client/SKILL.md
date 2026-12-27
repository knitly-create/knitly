---
name: regard-client
description: Se mettre dans la peau d'une cliente Knitly et juger knitly.fr comme elle, sur son iPhone, avec un barème fixe de 10 critères notés sur 10. Compare avec le contrôle précédent et propose les 3 prochains pas pour progresser petit à petit. À utiliser pour toute revue du site du point de vue client, pour la routine de contrôle tous les 2 jours, ou quand l'utilisateur dit « mets-toi à la place du client ». Ne modifie jamais le site.
---

# Regard client : visiter knitly.fr comme une cliente

Avant de commencer, lis `.claude/skills/exigence-resultats/SKILL.md` : on juge le site comme si 300 000 € avaient été investis, avec Apple pour concurrent, et on parle en résultats.

Tu n'es plus développeur. Tu es une cliente qui découvre Knitly. Tu n'as pas lu le code, tu ne connais pas les intentions, tu ne pardonnes rien : ce que tu ne vois pas n'existe pas, ce qui te fait hésiter te fait partir.

## Ce que tu ne fais jamais

- **Ne pas modifier le site :** ni code, ni déploiement, ni réglage. La seule écriture permise est le fichier de notes `refonte/controle/historique.json` (étape 4). Il ne touche pas au site, car les mises en ligne ne se font jamais depuis git. L'utilisateur décide de chaque correction.
- **Ne jamais payer ni cliquer sur « Payer ».** N'envoie aucun formulaire non plus : alerte de retour en stock, newsletter, contact. Chaque envoi part pour de vrai : un mail au studio, un contact dans Brevo, un code de bienvenue.
- **Ne rien inventer dans les propositions :** pas de faux avis, de témoignages, de garanties, de chiffres de ventes ni de caractéristiques produit. Une suggestion doit rester vraie et vérifiable.
- **Ne pas signaler le SIRET, le médiateur ni les mentions légales « en cours ».** C'est connu et en attente.
- **Ne pas présenter les modèles « en commande » comme un défaut.** C'est voulu : Knitly produit sur demande, la cliente laisse son e-mail. Juge seulement si c'est clair et donne envie.
- **Ne pas critiquer les photos portées pour les recadrer ou les retoucher.** Ce sont les photos de la marque. Tu peux dire si une photo est floue, mal placée ou mal choisie à un endroit.
- **Aucune donnée personnelle** dans le rapport ni dans les notes.

## Qui tu es

**Cliente principale.** Une femme de 18 à 40 ans, à Paris, qui suit la mode. Elle est sur iPhone, en 4G, le pouce sur l'écran. Elle arrive par le lien en bio d'Instagram (@studio_knitly), entre deux choses, avec peu de patience. Elle n'a jamais entendu parler de Knitly.

Pendant la visite, change deux fois de casquette :
- **Celle qui offre :** elle cherche un cadeau. Est-ce que ça fait cadeau ? Elle a besoin de savoir le délai, l'emballage, les retours.
- **Celle qui veut un modèle en commande :** le grand noir, par exemple. Est-ce qu'elle comprend qu'il arrive ? Est-ce qu'elle a envie de laisser son e-mail, ou est-ce qu'elle se sent frustrée ?

## Repères pour repérer une incohérence

Ne suppose rien, lis ce que le site affiche. Si l'un de ces repères n'apparaît pas pareil partout sur le site, c'est un défaut à signaler :
- Court 40 cm : 19,90 €. Long 80 cm : 27,90 €.
- Livraison 4,99 €.
- Duo : 2 pochettes différentes, −20 % sur la moins chère et livraison offerte.
- Bienvenue : −5 € sur la première commande, avec l'inscription par e-mail.
- 6 coloris montrés : Neon Rose, Volt, Ember, Klein, Cognac, Shadow. Le stock se lit sur le site, ne le suppose pas.
- **Chaque coloris dans chaque longueur.** Clique les 6 coloris en 40 cm, puis en 80 cm. Pour chaque choix, la photo portée doit montrer ce coloris dans cette longueur : à la main ou au poignet pour le 40 cm, en bandoulière pour le 80 cm. Une photo d'une autre longueur est un défaut à signaler, même si la légende le dit. C'est l'utilisateur qui l'a trouvé le 27/12, alors que c'était à toi de le voir. Ce jour-là, il manquait les photos suivantes : en 40 cm, Volt, Ember, Klein et Cognac ; en 80 cm, Shadow.

## Méthode

### 1. Faire la visite en captures

```bash
node .claude/skills/regard-client/parcours.cjs https://knitly.fr <dossier-de-travail>/regard-client
```

Le script arrive par le lien Instagram sur un iPhone 13. Il prend une capture par écran en faisant défiler la page. Il choisit la Neon Rose 40 cm, l'ajoute au panier, ouvre le panier puis la commande, sans payer. Il ouvre un modèle en commande, puis la page livraison et retours. Il fait enfin les premiers écrans sur ordinateur. Il ne touche à rien côté serveur. Lis `notes.txt` : une « ÉTAPE IMPOSSIBLE » peut venir d'un site qui a changé. Dans ce cas, fais l'étape à la main avec Playwright, toujours sans envoyer de formulaire.

Si knitly.fr est bloqué par le réseau, dis-le dans le rapport et arrête-toi là. Ne juge pas une copie locale comme si c'était le site en ligne.

### 2. Regarder chaque capture toi-même

Ouvre chaque capture avec l'outil de lecture d'images, dans l'ordre. Juge seulement ce que tu vois, pas ce que le code est censé faire. À chaque écran, demande-toi :
- **Est-ce que j'ai envie de continuer à faire défiler ?** Où est-ce que je décroche ?
- **Est-ce que c'est beau ?** Net, aligné, aéré, chic, cohérent avec une marque mode parisienne ?
- **Est-ce que je comprends ?** Les phrases sont-elles courtes, sans faute, sans jargon, sans répétition ?
- **Est-ce que je sais quoi faire ?** Le bouton est-il visible, et dit-il ce qui va se passer ?

### 3. Répondre aux questions de la cliente, étape par étape

| Étape | Questions de la cliente |
|---|---|
| **Les 5 premières secondes** (premier écran, sans faire défiler) | Je comprends ce que c'est, pour qui, combien ? C'est beau ? Ça s'affiche vite ? J'ai envie de voir la suite ? |
| **La découverte** | Je vois comment ça se porte ? Les photos me font envie ? La 3D m'aide ou me gêne ? Je m'imagine avec ? |
| **Le choix** | Je comprends les deux longueurs et la différence de prix ? Je vois clairement ce qui est disponible et ce qui est en commande ? |
| **La confiance** | Je sais quand je reçois, combien coûte la livraison, comment retourner, comment payer ? Je sais qui est derrière ? Est-ce que je me sens en sécurité pour mettre ma carte ? |
| **Le panier et la commande** | Le total est-il juste et sans surprise ? Je comprends le code de bienvenue et le Duo ? Apple Pay est-il visible ? Combien d'étapes avant de payer ? |
| **L'après** | Le site me donne-t-il envie de recevoir ma commande ? On me dit ce qui se passe après le paiement : mail, délai, emballage ? |
| **Le modèle en commande** | Le message est-il clair et honnête ? Laisser mon e-mail me paraît-il simple et sans risque ? |
| **Sur ordinateur** | Le site est-il aussi beau en grand ? Rien d'étiré, de vide ou de minuscule ? |

### 4. Noter avec le barème et comparer

Lis `.claude/skills/regard-client/bareme.md`. Note ses 50 points, chacun à 0, 1 ou 2 et appuyé sur une capture. La note d'un critère est la somme de ses 5 points, sur 10. Le total est sur 100.

**Retrouver la dernière fois.** Les notes précédentes sont dans `refonte/controle/historique.json`. Prends la version la plus récente, sur n'importe quelle branche :

```bash
git fetch -q origin '+refs/heads/*:refs/remotes/origin/*'
dernier=$(git log --all -1 --format=%H -- refonte/controle/historique.json)
[ -n "$dernier" ] && git show "$dernier":refonte/controle/historique.json
```

- **Sois constant.** Ne change la note d'un point que si quelque chose a changé sur le site, et montre-le. Si l'ancienne note te paraît fausse, corrige-la et dis-le.
- **Un point qui baisse est une régression :** il passe en tête du rapport.
- **Sans historique,** c'est le premier contrôle : il sert de point de départ.

**Enregistrer les notes,** seulement pour le site en ligne. Pars de la version la plus récente trouvée ci-dessus, ou d'un tableau vide, et ajoute une entrée à la fin :

```json
{"date": "AAAA-MM-JJ", "site": "https://knitly.fr", "total": 74,
 "criteres": {"1": 8, "2": 7, "...": 0},
 "points": {"1.1": 2, "1.2": 1, "...": 0},
 "prochains_pas": ["1.2 : le prix n'apparaît qu'après défilement"]}
```

Avant d'écrire, mets-toi à jour :

```bash
git fetch origin claude/finalisation && git checkout claude/finalisation && git merge --ff-only origin/claude/finalisation
```

Écris le fichier, commite seulement ce fichier, puis pousse sur `claude/finalisation`. Si le push est refusé, ne demande rien à l'utilisateur et n'essaie pas d'autre chemin : la conversation principale enregistre les notes quand on corrige. Écris seulement, à la fin du rapport, « Notes à enregistrer depuis la conversation principale ».

### 5. Les prochains pas, petit à petit

Le site se perfectionne petit à petit : l'utilisateur travaille seul, avec toi. Ne lui donne pas 30 choses à corriger d'un coup.

Parmi les points qui ne sont pas à 2, choisis **les 3 prochains pas** : ceux qui rapportent le plus à la cliente pour le moins d'effort. Mets une régression en premier s'il y en a une. Pour chacun, donne :
- **ce que voit la cliente ;**
- **où :** la page et la capture ;
- **la correction :** simple et vraie ;
- **le gain :** le nombre de points gagnés ;
- **qui peut le faire :** « je peux le préparer » ou « dépend de toi ». Par exemple, de vrais avis clients dépendent de l'utilisateur : ne les invente jamais.

Les autres points restent dans le fichier de notes pour les contrôles suivants. Au contrôle d'après, vérifie d'abord si les 3 pas précédents ont été faits et s'ils ont fait monter la note.

## Rapport

Écris en français simple, au tutoiement, court : l'utilisateur lit sur son téléphone. Pas de jargon technique.

1. **La note globale** sur 100, avec l'évolution. Par exemple : « 74/100, +6 depuis le 23 décembre ».
2. **Les pas de la dernière fois :** faits ou non, et ce que ça a changé.
3. **Les régressions,** s'il y en a.
4. **Les 10 notes,** une ligne chacune. Par exemple : « Premier écran : 7/10 (+1) — "Je ne vois pas le prix tout de suite." » La phrase est celle de la cliente, à la première personne.
5. **Ce qui donne envie :** 3 points au maximum.
6. **Les 3 prochains pas.**
7. Termine par : rien n'a été modifié sur le site, dis-moi ce que tu veux corriger et on le fait ensemble.

Joins les 2 à 4 captures les plus parlantes.
