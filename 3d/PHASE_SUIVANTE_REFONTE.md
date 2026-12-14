# Phase suivante : refonte complète de l'expérience e-commerce Knitly (cahier des charges)

Reçu le 13/12/2026. **À ne pas commencer** avant que le prototype 3D soit terminé, testé et validé par la fondatrice
ou le fondateur. Jusque-là, ce document sert uniquement de cahier des charges. Rien n'est modifié sur le site de
production, rien n'est supprimé, rien n'est déployé sans autorisation explicite.

Complément reçu le 14/12/2026 : identité visuelle, ambassadrice virtuelle et communication, dans
`CAHIER_AMBASSADRICE_COMMUNICATION.md` (à faire après la 3D, la maquette du site et la validation de la direction artistique).

## Objectif commercial

Transformer la curiosité en intérêt réel, puis en intention d'achat. Le visiteur doit vite comprendre :

- ce qu'est le produit ;
- à quel besoin il répond ;
- comment il s'utilise ;
- ce qui le rend différent ;
- pourquoi il pourrait lui être utile ;
- pourquoi choisir Knitly plutôt qu'une alternative.

On ne suppose pas qu'il connaît le produit : il le découvre progressivement, sans être noyé sous les explications.

## Périmètre de la maquette (avant de toucher au site existant)

- Page d'accueil.
- Présentation du produit.
- Découverte des couleurs.
- Fonctionnement.
- Matériaux et fabrication.
- Photographies lifestyle.
- Informations pratiques.
- Parcours d'achat et paiement.
- Pages de confiance.

Chaque section doit avoir une raison d'exister : faire comprendre le produit ou faire avancer vers l'achat.
Aucune section décorative.

## La 3D comme avantage commercial (élément central)

- Découverte immersive de la pochette.
- Insertion du téléphone au défilement.
- Manipulation libre.
- Vues rapprochées du tricot.
- Découverte des finitions.
- Couleurs présentées de façon interactive.

La 3D doit aider à comprendre, pas seulement impressionner. Elle s'intègre au parcours sans ralentir la navigation
ni gêner l'achat (chargement différé, niveaux de rendu selon l'appareil).

## Direction artistique

- Premium, contemporaine et cohérente, avec une vraie personnalité.
- Typographie maîtrisée et mise en page élégante.
- Espaces et compositions travaillés, hiérarchie claire.
- Photographies réalistes et animations subtiles.
- Cohérence entre ordinateur et smartphone.
- Pas de design générique, d'aspect de template ni d'effet gratuit.
- Identité discrète : le produit et l'univers Knitly au centre, pas le fondateur.

## Conversion

- Proposition de valeur immédiate et avantages concrets.
- Hiérarchie de l'information et réponses aux objections.
- Confiance dans la marque.
- Prix et livraison clairs.
- Boutons d'achat visibles et étapes réduites au strict nécessaire.
- Expérience mobile soignée.

Toutes les affirmations doivent être exactes et vérifiables : pas de témoignage, de garantie ou de caractéristique inventés.

## Audit à faire au démarrage de la phase

- Connecteurs, skills et outils de développement disponibles.
- Structure du site actuel, backend et infrastructure.
- Stripe et moyens de paiement.
- Netlify.
- Performances, référencement, compatibilité mobile.

N'installer un outil supplémentaire qu'après avoir vérifié qu'il améliore réellement le résultat.

## Méthode obligatoire

- **A.** Audit du site actuel : ce qui fonctionne, ce qui doit être amélioré, ce qui doit être repensé.
- **B.** Stratégie et architecture : parcours client, messages, sections, structure globale.
- **C.** Maquette complète desktop et mobile, avec une vraie direction artistique, à valider avant toute intégration.
- **D.** Validation page par page, section par section.
- **E.** Développement et intégration : interface, prototype 3D, animations, contenus, fonctions commerciales.
- **F.** Optimisation et tests : performances, responsive, parcours, panier, Stripe, paiements.
- **G.** Mise en production, uniquement après validation explicite.

## Ce que le prototype 3D actuel doit déjà préparer (sans commencer la refonte)

- Moteur réutilisable hors de la page de test : aucune dépendance à l'environnement Claude, fichiers statiques.
- Niveaux de rendu selon l'appareil, chargement progressif : la 3D ne doit pas ralentir la navigation.
- Teinte du tricot pilotée par un paramètre, pour présenter plus tard les couleurs de façon interactive.
  Les couleurs autres que la référence validée ed3574 restent à calibrer, comme l'a été ed3574.
- Vues rapprochées (mailles, finitions de la fente) réutilisables comme étapes du parcours.
