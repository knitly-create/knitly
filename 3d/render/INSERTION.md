# Insertion du téléphone par la fente en V (étape 1)

Script : `render/insertion.py`. Les sorties vont dans `render/output/insertion/` (non versionné : tout se régénère).

## Le geste (292 images à 24 i/s, environ 12 s)

| Images | Phase |
| --- | --- |
| 1–43 | La pochette se pose à plat (même départ que la simulation validée). |
| 44–98 | Deux doigts (non montrés) pincent les bords du V au niveau de la « bouche », vers y = −14,4 cm, et les soulèvent. |
| 40–118 | Le téléphone bleu clair arrive au-dessus, se présente devant l'ouverture, le bas en premier, puis touche l'épaisseur du dessous. |
| 118–218 | Il glisse entre les deux épaisseurs, sous les bords du V puis sous le fourreau, comme dans une chaussette. |
| 218–232 | Il se cale dans la pose finale validée : haut à −15,4 cm, appareil photo dans le V. |
| 216–250 | Les doigts relâchent, les bords reprennent leur forme de repos autour du téléphone. |
| 250–292 | Le tricot se pose. |

## Ce qui est simulé et ce qui est guidé

- **Simulé (Blender, Cloth).** Le tricot (12 832 sommets) avec les réglages de la simulation validée : tension, flexion, auto-collision, frottement sur la table. Il réagit au téléphone par contact.
  - Le téléphone a trois collisionneurs : le corps GEOM 2 avec les arrondis réels du dos et de la face, le plateau photo et les bagues.
  - Frottement tricot/téléphone : 0,4.
- **Guidé (épingles douces, comme des mains).**
  - **Les doigts.** Une zone de 2 cm du bord du V tourne autour du pli extérieur (96°). L'angle est le même partout où les doigts tiennent : aucun bord à moitié levé ne se trouve sur le passage du téléphone.
  - **Le haut de l'œil.** Il est tenu à plat pendant le geste, car le téléphone glisse au-dessus.
  - **Le chausse-pied.** Juste devant le bord d'attaque du téléphone, l'épaisseur du dessus est soulevée d'environ 1 cm, pour que le tricot passe par-dessus le bord au lieu d'être poussé en accordéon. Rien n'est tiré au-dessus du dos du téléphone.
  - **Le retour.** Au relâchement, le tricot est attiré vers la forme de la simulation validée des rendus de référence.
    - Cette forme est lue dans `output/pochette_v2.blend`, sans modifier ce fichier, puis écartée du téléphone GEOM 2 de 0,5 mm.
    - Raison : la simulation seule ne déroule pas un bord vrillé, car il lui manque la mémoire élastique de la maille.
- **Corrigé (mesuré).** Pendant le glissement (41 images), le tricot tendu sur l'arrondi des flancs entre un peu dans le téléphone.
  - Ces sommets sont reposés sur la surface : 2,8 mm au plus, 207 sommets au plus.
  - Le bilan est écrit dans `sim.json` (`brut` et `correction_contact`). Les positions avant correction sont gardées dans `positions_brutes.npy`.

## Contrôle

`insertion.py -- controle` calcule, à chaque image, la distance signée de chaque sommet au téléphone (corps arrondi, plateau, bagues) :

- après correction, aucun sommet n'est dans le téléphone ;
- l'état final s'écarte de la simulation validée de 0,4 mm en moyenne et de 3,8 mm au plus.

## Images clés (étape 1, à valider)

Vue d'ensemble `heros` (1600 × 1200) et gros plan `fente` (1200 × 900), 128 échantillons, 800 000 fibres. Une planche par phase dans `renders/` (`planches_insertion.py`) :

| | Image | Phase |
| --- | --- | --- |
| 1 | 96 | Ouverture : les bords s'écartent, le téléphone se présente |
| 2 | 122 | Entrée : le bas du téléphone passe la bouche |
| 3 | 165 | Glissement entre les deux épaisseurs |
| 4 | 228 | En place, les doigts relâchent |
| 5 | 292 | Repos : forme validée, appareil photo dans le V |

## Rendu (ajouts propres à l'insertion)

Matière V3d et couleur recalée inchangées. Trois ajouts, utiles seulement quand la fente est ouverte :

- **Envers du tricot.** La face intérieure, jamais vue pochette fermée, est visible quand les bords se relèvent. Elle est rendue avec le même fil, mate, sans diffusion sous la surface. La face vue est décidée sur la normale de la nappe avant le relief (attribut `nmacro`), pas maille par maille.
- **Relief écrasé au contact.** Le relief des mailles (3,7 mm vers l'extérieur) n'existe pas dans la simulation. Là où la face extérieure touche le téléphone, il est réduit juste assez pour ne pas traverser la coque (marge 0,2 mm), comme un tricot comprimé. Le nombre de sommets concernés est affiché au rendu (`RELIEF_CONTACT`).
- **Fond sous les mailles.** Le fond du studio est posé sous le point le plus bas des mailles. Avant, il perçait le fond de la pochette, ce qui donnait des taches claires visibles par la fente ouverte.

Les cordons de la fente (lisière roulée) suivent le bord avec des normales lissées : pas de coupure au pincement.

## Essais

| Course | Résultat |
| --- | --- |
| 1 et 2 | Bords du V soulevés sur une grande longueur : coincés sous le téléphone, bords vrillés en « cordes ». Rejetées. |
| 3 | Passage par une bouche courte. Bords à moitié levés dans le passage du téléphone, cordes à la fin, bande tirée de 2 cm. |
| 4 | Pince sans demi-angle, chausse-pied, frottement 0,4. Descente propre. Restaient des sommets du bout du V coincés dans le dos du téléphone et des bords vrillés à la fin. |
| **5 (retenue)** | Chausse-pied seulement devant le bord, retour guidé. Fin identique à la référence. |
| 6 | Contact plus épais (0,06) et plus précis (9). Pas mieux à l'état brut. Non retenue. |

## Commandes

```
/opt/bpy53/bin/python insertion.py -- sim                    # simulation + correction + contrôle (~9 min, 4 cœurs)
/opt/bpy53/bin/python insertion.py -- corrige                # refait la correction à partir de positions_brutes.npy
/opt/bpy53/bin/python insertion.py -- controle
/opt/bpy53/bin/python insertion.py -- apercu 96,122 800 32 heros           # aperçu Cycles rapide (relief en bump)
NOM=cle_heros_096 /opt/bpy53/bin/python insertion.py -- cle 96 1600 128 800000 heros   # image clé V3d complète
```

Les vues disponibles sont `heros` (les 5 images clés), `fente` (gros plan), `tq` et `cote`.
