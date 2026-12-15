# Lina — ambassadrice virtuelle officielle de Knitly

**Statut : validée et verrouillée le 14/12/2026 par la fondatrice.**
Son apparence ne change pas sans l'autorisation écrite de la fondatrice : visage, cheveux, couleur, coupe, maquillage plus marqué, lunettes, silhouette, âge.

Ce qui a été choisi chez elle : son **naturel**. Elle ressemble à une vraie personne. On ne l'embellit pas et on ne retouche pas ses traits.

## 1. Références définitives

Dossier `references/`. Ces fichiers ne sont jamais modifiés, recadrés ni remplacés. Les empreintes sont dans `references/SHA256SUMS` (vérification : `sha256sum -c SHA256SUMS`).

| Fichier | Rôle |
|---|---|
| `01-lina-reference-visage.jpg` | **Référence maîtresse** : portrait en rue, trench beige |
| `02-lina-face.jpg` | Vue de face, studio |
| `03-lina-trois-quarts.jpg` | Vue de trois-quarts, studio |
| `04-lina-profil.jpg` | Profil, studio |
| `05-lina-en-pied.jpg` | Silhouette en pied, studio |
| `00-lina-planche.jpg` | Planche récapitulative des 5 images |

Toutes ont été générées avec Nano Banana Pro (Gemini, modèle `gemini-3-pro-image`), en 2K.

## 2. Visage

| Trait | Description fixe |
|---|---|
| Âge apparent | 29 ans |
| Origine | Métisse |
| Forme | Ovale, pommettes hautes, mâchoire nette, menton fin, asymétrie naturelle |
| Yeux | En amande, **vert-noisette clair**, regard calme, paupière légèrement couvrante |
| Sourcils | Naturels, brun foncé, moyennement épais, légèrement arqués |
| Nez | Droit et fin, pointe légèrement arrondie |
| Lèvres | Pleines, arc de Cupidon bien dessiné, lèvre inférieure un peu plus pleine, teinte nude rosé |
| Peau | Olive doré clair, rougeur rosée sur les pommettes, **légères taches de rousseur** sur le nez et les joues, grain de peau visible, pas de grain de beauté marqué |

## 3. Cheveux

Carré long lisse qui tombe aux clavicules. Brun chocolat avec de discrets reflets chauds. **Raie sur le côté gauche** (sa gauche). Les pointes ont un léger mouvement, avec quelques mèches folles naturelles.

## 4. Morphologie

Environ 1,70 m. Silhouette fine et naturelle, épaules droites. Posture droite et détendue. Mains fines, ongles courts nude.

## 5. Signes constants

- Anneaux dorés moyens : c'est son bijou signature.
- Pas de lunettes.
- Pas de tatouage visible, pas d'autre piercing que les oreilles.

## 6. Maquillage

Légèrement travaillé mais naturel : un peu de mascara, sourcils brossés, lèvres nude rosé avec un léger brillant, peau lumineuse mais réelle. Jamais d'effet « peau lissée » ni de faux cils marqués.

## 7. Style

Chic parisien naturel et moderne : trench beige, maille fine noire, chemise blanche, pull torsadé crème, pantalon large encre, jean droit, mocassins et ballerines noirs. Le détail est dans `lina-direction-artistique.md`.

## 8. Protocole de génération (obligatoire)

Le détail (outil, contrôle, anti-gaspillage) est dans `METHODE-GENERATION.md`. En résumé :


1. **Outil** : Nano Banana Pro via l'API Gemini, en 2K, avec le script `../outils/generer_lina.py`.
2. **Références jointes à chaque image**, dans cet ordre : `01` (maîtresse), `02` (face), `03` (trois-quarts), `05` (en pied). Ajouter `04` (profil) pour un plan de profil.
3. **Texte** : le bloc d'identité `prompts/bloc-identite-lina.txt`, puis la scène, puis le bloc de réalisme `prompts/bloc-realisme-photo.txt`.
4. **Contrôle de chaque image**, visage zoomé à côté de la référence : forme du visage, couleur des yeux, nez, lèvres, taches de rousseur, teint, cheveux et raie, âge. **Toute image où elle a changé est écartée**, sans la retoucher.
5. **Points de vigilance** observés lors des tests du 14/12 :
   - une lumière chaude fonce son teint et rend ses yeux plus noisette que verts ;
   - un grand sourire en gros plan transforme le plus son visage : préférer les sourires légers ou les rires vus de plus loin ;
   - sur les plans larges, le visage est petit : toujours le vérifier en zoom.
6. **Pochettes** : aucune image avec une pochette Knitly avant réception des photos de référence des vraies pochettes. Rien d'inventé sur le produit.
7. **Transparence** : elle est présentée comme ambassadrice virtuelle.

## 9. Historique

- 14/12/2026 : visage choisi parmi 3 directions (n° 2). Fiche personnage générée ; la vue en pied a été refaite une fois.
- 14/12/2026 : références validées et verrouillées. 3 tests de cohérence générés (`tests-coherence/`).
- 15/12/2026 : Lina confirmée ambassadrice officielle. Tests rue et intérieur validés ; terrasse refaite avec un sourire léger (`lina-test-2-terrasse-v2.jpg`), validée le 15/12. Direction artistique et documentation validées.
