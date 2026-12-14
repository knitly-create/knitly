"""Planche de comparaison entre appareils, à partir des captures du banc d'essai (même vue fixe, même image de
l'animation, même lumière, même cadre 4:3 que les rendus Cycles ; seule la définition change d'un appareil à l'autre).

    python3 planche_appareils.py plan.json sortie.jpg

plan.json :
{
  "titre": "...",
  "colonnes": [ {"titre": "iPhone 15 Pro, avant", "sous": "bas ×1 · 520×390 px", "images": {"heros": "a.jpg", ...}}, ... ],
  "vues": ["heros", "mailles", "objectifs"],
  "zooms": {"heros": [0.30, 0.25, 0.22]}       # détail : x, y (coin haut gauche) et largeur, en fraction de l'image
}

Chaque vue occupe une ligne : les images entières à la même taille (même angle apparent), puis, si un zoom est donné,
une ligne de détail agrandi au même endroit sur chaque appareil (agrandissement doux, sans inventer de pixels).
"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

plan = json.load(open(sys.argv[1])); sortie = sys.argv[2]
L = 600                                 # largeur d'une colonne
H = L * 3 // 4
M, ENT, LEG = 24, 64, 44                # marges, en-tête de colonne, légende de ligne
NOMS = {'heros': 'Vue d’ensemble, image 228', 'mailles': 'Gros plan sur les mailles, image 292', 'objectifs': 'Gros plan sur les objectifs, image 292'}

def police(t, gras=False):
    for f in (['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'] if gras else []) + ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try: return ImageFont.truetype(f, t)
        except OSError: pass
    return ImageFont.load_default()

cols, vues, zooms = plan['colonnes'], plan['vues'], plan.get('zooms', {})
lignes = []
for v in vues:
    lignes.append((v, None))
    if v in zooms: lignes.append((v, zooms[v]))
W = M + len(cols) * (L + M)
Ht = 70 + ENT + sum(LEG + H + M for _ in lignes) + 40
img = Image.new('RGB', (W, Ht), (243, 240, 233)); d = ImageDraw.Draw(img)
d.text((M, 22), plan.get('titre', ''), fill=(22, 20, 15), font=police(26, True))
y = 70
for i, c in enumerate(cols):
    x = M + i * (L + M)
    d.text((x, y), c['titre'], fill=(22, 20, 15), font=police(20, True))
    d.text((x, y + 28), c.get('sous', ''), fill=(93, 87, 77), font=police(16))
y += ENT
for v, z in lignes:
    d.text((M, y + 10), NOMS.get(v, v) + (' · détail agrandi au même endroit' if z else ''), fill=(22, 20, 15), font=police(18, True))
    y += LEG
    for i, c in enumerate(cols):
        x = M + i * (L + M); f = c['images'].get(v)
        if not f:
            d.rectangle([x, y, x + L, y + H], fill=(225, 221, 213)); d.text((x + 16, y + H // 2), 'pas de capture', fill=(93, 87, 77), font=police(16)); continue
        im = Image.open(f).convert('RGB')
        if z:
            zx, zy, zw = z; w0, h0 = im.size; cw = zw * w0; ch = cw * 3 / 4
            im = im.crop((int(zx * w0), int(zy * h0), int(zx * w0 + cw), int(zy * h0 + ch)))
            # le détail montre les pixels calculés : agrandissement bilinéaire, comme l'écran le ferait
            img.paste(im.resize((L, H), Image.BILINEAR), (x, y))
            d.text((x + 8, y + H - 24), f'{im.size[0]}×{im.size[1]} px calculés', fill=(243, 240, 233), font=police(15))
        else:
            img.paste(im.resize((L, H), Image.LANCZOS), (x, y))
            if z is None and v in zooms:
                zx, zy, zw = zooms[v]; d.rectangle([x + zx * L, y + zy * H, x + (zx + zw) * L, y + zy * H + zw * L * 3 / 4], outline=(196, 42, 90), width=2)
    y += H + M
note = plan.get('note')
if note: d.text((M, y + 4), note, fill=(93, 87, 77), font=police(15))
img.save(sortie, quality=90)
print(sortie, img.size)
