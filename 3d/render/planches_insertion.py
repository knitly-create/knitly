# -*- coding: utf-8 -*-
# planches chronologiques de l'insertion : vue d'ensemble (heros) + gros plan (fente) par phase
import sys, os
from PIL import Image, ImageDraw, ImageFont
S = '/home/user/knitly/3d/render/output/insertion'; O = '/home/user/knitly/3d/render/renders'
PH = [(96, 'Ouverture', 'Les bords de la fente s’écartent et se soulèvent ; le téléphone se présente, le bas en premier.'),
      (122, 'Entrée', 'Le bas du téléphone passe la bouche ; le tricot s’ouvre et épouse ses coins.'),
      (165, 'Glissement', 'Il glisse entre les deux épaisseurs, comme dans une chaussette ; les bords se tendent sur son dos.'),
      (228, 'En place', 'Le téléphone est au fond ; les doigts relâchent, la fente se referme sur lui.'),
      (292, 'Repos', 'Le tricot a repris sa forme ; l’appareil photo reste visible dans le V.')]
fb = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 46)
fr = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 32)
W = 1600; H0 = 170; bg = (243, 240, 233); ink = (22, 20, 15)
for i, (f, t, d) in enumerate(PH, 1):
    a = Image.open(f'{S}/cle_heros_{f:03d}.png').convert('RGB')
    b = Image.open(f'{S}/cle_fente_{f:03d}.png').convert('RGB').resize((W, 1200), Image.LANCZOS)
    im = Image.new('RGB', (W, H0 + 1200 + 16 + 1200), bg); dr = ImageDraw.Draw(im)
    dr.text((48, 30), f'{i}/5 · {t}  —  image {f} sur 292', font=fb, fill=ink)
    dr.text((48, 100), d, font=fr, fill=ink)
    im.paste(a, (0, H0)); im.paste(b, (0, H0 + 1216))
    p = f'{O}/insertion-etape1-{i}-{t.lower().replace(" ", "-").replace("é", "e")}.jpg'; im.save(p, quality=90); print(p, os.path.getsize(p) // 1024, 'Ko')
