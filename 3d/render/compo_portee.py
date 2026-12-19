# composition : rendu 3D de la pochette sur la photo validée ; la photo reste identique hors de la pochette
import os, sys, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
photo_p, tag, out_p = sys.argv[1], sys.argv[2], sys.argv[3]
X0, Y0, X1, Y1 = json.loads(sys.argv[4]) if len(sys.argv) > 4 else (960, 1360, 1360, 1800)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'output') + os.sep
ph8 = np.asarray(Image.open(photo_p).convert('RGB'))
def to_lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def to_srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
reg = to_lin(ph8[Y0:Y1, X0:X1].astype(np.float64) / 255)
rgba = np.load(OUT + tag + '_rgba.npy').astype(np.float64); omb = np.load(OUT + tag + '_ombre.npy').astype(np.float64)
Y1, X1 = Y0 + rgba.shape[0], X0 + rgba.shape[1]; reg = to_lin(ph8[Y0:Y1, X0:X1].astype(np.float64) / 255)
a = np.clip(rgba[..., 3:4], 0, 1); rgb = np.clip(rgba[..., :3], 0, None)
sh = np.clip(omb[..., :3], 0, 1)
# l'ombre portée ne s'applique qu'au voisinage de la pochette (évite les bords des doublures invisibles)
near = Image.fromarray((a[..., 0] > 0.02).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(41)).filter(ImageFilter.GaussianBlur(10))
near = (np.asarray(near) / 255.0)[..., None]
sh = 1 - (1 - sh) * near
# masques de premier plan (pixels de la photo qui passent devant la pochette)
H, W = reg.shape[:2]
fg = Image.new('L', (W, H), 0); d = ImageDraw.Draw(fg)
main = [(1032, 1452), (1058, 1462), (1077, 1490), (1088, 1515), (1091, 1540), (1087, 1556), (1075, 1567), (1060, 1578),
        (1045, 1592), (1030, 1605), (1015, 1620), (1000, 1636), (960, 1660), (960, 1440), (1000, 1440)]
d.polygon([(x - X0, y - Y0) for x, y in main], fill=255)
c = reg ** (1 / 2.2)
jean = (c[..., 2] > c[..., 0] + 0.06) & (c[..., 2] > c[..., 1] - 0.02)
jm = np.array(fg) / 255.0
jm = np.maximum(jm, jean.astype(float))
fgm = np.asarray(Image.fromarray((jm * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))) / 255.0
fgm = fgm[..., None]
comp = reg * (1 - (1 - sh) * (1 - fgm)) if False else reg * (sh * (1 - fgm) + fgm)
comp = comp * (1 - a * (1 - fgm)) + rgb * (1 - fgm)
outr = (to_srgb(comp) * 255 + 0.5).astype(np.uint8)
full = ph8.copy(); full[Y0:Y1, X0:X1] = outr
Image.fromarray(full).save(out_p, quality=95)
Image.fromarray(full[Y0 - 80:Y1 + 40, X0 - 120:X1 + 120]).resize(((X1 - X0 + 240) * 2, (Y1 - Y0 + 120) * 2), Image.LANCZOS).save(out_p.replace('.jpg', '_zoom.jpg'), quality=92)
print('alpha max', a.max(), 'ombre min', sh.min(), 'rgb max', rgb.max())
