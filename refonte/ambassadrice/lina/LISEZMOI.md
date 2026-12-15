# Lina — dossier de l'ambassadrice virtuelle de Knitly

Lina est l'ambassadrice virtuelle officielle de Knitly. Elle a été validée par la fondatrice le 14/12/2026 et son identité est **verrouillée** : son apparence ne change pas sans accord écrit de la fondatrice.

## Ce qu'il faut lire

| Document | Contenu |
|---|---|
| `lina-fiche-identite.md` | **Qui elle est** : visage, yeux, peau, cheveux, silhouette, signes constants |
| `lina-direction-artistique.md` | **Comment on la photographie** : « la Parisienne naturelle », tenues, coiffure, maquillage, attitudes, poses, lieux, lumière, formats |
| `METHODE-GENERATION.md` | **Comment on crée une image** : outil, contrôle de cohérence, règles anti-gaspillage, pochettes |

## Contenu du dossier

| Dossier ou fichier | Rôle |
|---|---|
| `references/` | Les 5 images de référence verrouillées, la planche et leurs empreintes (`SHA256SUMS`). **Ne jamais modifier.** |
| `prompts/` | Bloc d'identité, bloc de réalisme, et les textes qui ont servi aux références |
| `scenes/` | Une scène par fichier : lieu, action, tenue, cadrage, lumière |
| `tests-coherence/` | Les tests de cohérence, avec leurs contrôles du visage |
| `journal-generations.csv` | Toutes les générations : date, fichier, coût estimé, statut |
| `PLAN-BIBLIOTHEQUE.md` | Plan proposé pour la bibliothèque photos (non validé) |
| `METHODE-INTEGRATION-POCHETTE.md` | Méthode corrigée pour porter la pochette : image validée + rendu 3D du vrai produit, contrôles (proposée, non validée) |
| `REFERENCES-POCHETTES.md` | Inventaire des références de la pochette : vraies photos, rendus 3D, images à écarter, photos manquantes |
| `../outils/generer_lina.py` | L'outil de génération (simulation par défaut) |
| `../archives/` | Ancienne piste « Inès », abandonnée |

## État au 15/12/2026

- Identité, références et direction artistique : **validées**.
- Tests de cohérence : rue, intérieur et terrasse v2 (sourire léger) **validés**. Documentation complète **validée** le 15/12.
- Références de la pochette inventoriées (`REFERENCES-POCHETTES.md`) : 6 vraies photos du Neon Rose 40 cm retrouvées. En attente : 4 photos de la pochette portée au poignet et à plat en lumière du jour. Aucune image avec une pochette avant leur réception.
- Le site n'est pas modifié.
