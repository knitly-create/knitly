"""Tricot en côtes pour la 3D du site, calqué sur les vraies pochettes (côtes verticales le long de la bande).

    python3 generer.py [dossier de sortie]

Tuile raccordable de 1,36 x 1,36 cm (mêmes UV que l'ancienne tuile V3d : 1 unité = 1 tuile), 1024 x 1024 px :
- tricot_normale.webp : normales tangentes, même convention que la tuile V3d (nx = -pente x, ny = +pente vers le bas de l'image)
- tricot_donnees.webp : R = albédo (luminance), G = occlusion ambiante, B = hauteur (moyenne calée sur la tuile V3d : 0,80)
Côtes : 4 côtes par tuile (pas de 3,4 mm, comme la pochette Neon Rose), 2 colonnes de mailles en V par côte, 12 rangs par tuile, sillon entre les côtes.
Pas de trous : le tricot réel est serré et opaque.
"""
import numpy as np, os, sys, json
from PIL import Image

N = 1024; CM = 1.36
NCOTES, NRANGS = 4, 12
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
rng = np.random.default_rng(7)
y, x = np.mgrid[0:N, 0:N].astype(np.float32) + 0.5
u = x / N * NCOTES; v = y / N * NRANGS                     # u : côtes (horizontal), v : rangs (vers le bas)

def bruit(echelle, octaves=3):
    """bruit périodique (somme d'ondes de fréquences entières : la tuile raccorde)"""
    b = np.zeros((N, N), np.float32); a = 1.0
    for o in range(octaves):
        f = echelle * 2 ** o
        for _ in range(6):
            kx, ky = rng.integers(-f, f + 1, 2); ph = rng.uniform(0, 2 * np.pi)
            b += a * np.cos(2 * np.pi * (kx * x + ky * y) / N + ph)
        a *= 0.5
    return b / np.abs(b).max()

# --- enveloppe des côtes : cordon arrondi, sillon étroit entre deux côtes
uc = u - np.floor(u)                                        # 0..1 dans la côte
PLEIN = 0.80                                                # part bombée de la côte
dc = np.abs(uc - 0.5) / (PLEIN / 2)
env = np.where(dc < 1, np.sqrt(np.clip(1 - dc ** 2.2, 0, 1)), 0.0)

# --- mailles en V : 2 colonnes par côte ; chaque maille = 2 jambes inclinées qui s'ouvrent vers le haut
W = PLEIN / 2                                               # largeur d'une colonne (en unités de côte)
jambes = np.zeros((N, N), np.float32); ply = np.zeros((N, N), np.float32)
cote = np.floor(u)
for col in (0, 1):
    xc = cote + 0.5 - PLEIN / 2 + W * (col + 0.5)          # centre de la colonne (unités de côte)
    for dr in (-1, 0, 1):
        r = np.floor(v) + dr                                # rang voisin
        for sens in (-1, 1):
            # segment de la jambe : du bas-centre de la maille vers le haut-extérieur (en mm pour garder les angles)
            mm_u = CM * 10 / NCOTES; mm_v = CM * 10 / NRANGS
            x0 = (xc + sens * W * 0.06) * mm_u; y0 = (r + 0.92) * mm_v
            x1 = (xc + sens * W * 0.40) * mm_u; y1 = (r + 0.02) * mm_v
            px = u * mm_u; py = v * mm_v
            dx, dy = x1 - x0, y1 - y0; L2 = dx * dx + dy * dy
            t = np.clip(((px - x0) * dx + (py - y0) * dy) / L2, 0, 1)
            ex = px - (x0 + t * dx); ey = py - (y0 + t * dy)
            # demi-ellipse : la jambe est plus large au milieu (boucle de fil)
            rayon = W * mm_u * 0.25 * (0.78 + 0.32 * np.sin(np.pi * t))
            d = np.sqrt(ex * ex + ey * ey) / rayon
            h = np.sqrt(np.clip(1 - d * d, 0, 1)) * (0.85 + 0.15 * np.sin(np.pi * t))
            # torsion des brins du fil : stries obliques le long de la jambe
            L = np.sqrt(L2); along = t * L; across = (ex * -dy + ey * dx) / L
            stries = 0.5 + 0.5 * np.cos(2 * np.pi * (along * 0.62 + across * 1.15 * sens) / 0.42)
            plus = h > jambes
            ply = np.where(plus, stries, ply); jambes = np.maximum(jambes, h)

# --- fond des sillons : petites boucles envers, horizontales
sillon = (0.5 + 0.5 * np.cos(2 * np.pi * v * 2)) * 0.25
duvet = bruit(48, 3)
H = 0.30 * env + 0.62 * jambes * np.clip(env * 1.3, 0, 1) + 0.08 * sillon * (1 - env) - 0.035 * ply * (jambes > 0.05) + 0.012 * duvet
H = (H - H.min()) / (H.max() - H.min())

# --- normales (même convention et même inclinaison moyenne que la tuile V3d)
gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / 2
def normales(K):
    n = np.dstack([-K * gx, K * gy, np.ones_like(H)]); return n / np.linalg.norm(n, axis=2, keepdims=True)
lo, hi = 1.0, 400.0
for _ in range(30):                     # force telle que nz moyen = 0,78, comme la tuile V3d
    K = (lo + hi) / 2; lo, hi = (K, hi) if normales(K)[..., 2].mean() > 0.78 else (lo, K)
n = normales(K)

# --- occlusion : creux par rapport au voisinage, à deux échelles (entre fils, entre côtes), comme cuire_tricot.py
def flou(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([a.take(range(-r, 0), ax), a, a.take(range(r), ax)], ax), ax)
        m = a.shape[ax]; a = (np.take(c, range(2 * r, 2 * r + m), ax) - np.take(c, range(0, m), ax)) / (2 * r)
    return a
pxcm = N / CM
ao = 1 - 1.6 * np.clip(flou(H, int(0.04 * pxcm)) - H, 0, None) - 0.8 * np.clip(flou(H, int(0.15 * pxcm)) - H, 0, None)
ao = np.clip(ao, 0.45, 1.0)               # sillons plus doux : le fil y reste rose, il n'y a pas de jour

# --- albédo : fil légèrement plus sombre entre les jambes et dans les sillons, variations de fibres
alb = 0.93 * (0.86 + 0.14 * np.clip(jambes * 1.4, 0, 1)) * (1 - 0.05 * ply * (jambes > 0.05)) * (1 + 0.025 * duvet)
alb = np.where(env < 0.05, alb * 0.95, alb)

os.makedirs(OUT, exist_ok=True)
def ecrire(nom, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, nom), quality=92, method=6)
ecrire('tricot_normale.webp', n * 0.5 + 0.5)
ecrire('tricot_donnees.webp', np.dstack([alb, ao, H]))
json.dump({'tile_w_cm': CM, 'tile_h_cm': CM, 'cotes_par_tuile': NCOTES, 'rangs_par_tuile': NRANGS, 'largeur': N, 'hauteur': N,
           'albedo_moyen': float(alb.mean()), 'ao_moyen': float(ao.mean()), 'hauteur_moyenne': float(H.mean()),
           'source': '3d/web/tricot_cotes/generer.py'}, open(os.path.join(OUT, 'tricot.json'), 'w'), indent=1, ensure_ascii=False)
print('K', round(K, 1), 'albédo', round(float(alb.mean()), 3), 'ao', round(float(ao.mean()), 3), 'hauteur', round(float(H.mean()), 3))
