# Knitly — tuile de tricot côte 6x1 au niveau du fil (périodique), pour Blender.
# Mesures sur la photo à plat : côte = 6,8 mm (6 colonnes endroit + 1 creux), un petit jour (trou) dans le creux
# toutes les 6 rangées (~5 mm), aligné d'une côte à l'autre.
# Entrée : rangée relaxée (rib61_course.npy, sortie de relax_rib.py). Sortie : tile.bin (tube maillé) + tile.json.
# Les irrégularités (taille des boucles, épaisseur du fil) sont périodiques sur la tuile => raccord parfait.
import numpy as np, json, os, sys
D = os.path.dirname(os.path.abspath(__file__))
X = np.load(os.path.join(D, 'rib61_course.npy'))
d, C, Px, NW = [float(v) for v in open(os.path.join(D, 'rib61_params.txt')).read().split()]
RIBS, ROWS = 2, 12
RIB_CM = 0.68                       # largeur d'une côte (photo à plat : ~12,5 côtes sur 8,5 cm)
TILE_CM = RIBS * RIB_CM
EYELET_EVERY = 6                    # un jour toutes les 6 rangées
S = TILE_CM / (RIBS * Px)           # cm par unité
Wt, Ht = RIBS * Px, ROWS * C
NA = 12                             # sommets autour du fil
XG = (NW - 2) * 1.0 + 0.8           # abscisse de la colonne envers (cf. relax_rib.py : KS=1, PG=0.8)
GROOVE = 0.40                       # creusement du sillon
EYE_PUSH, EYE_SX, EYE_SY = 0.36, 0.85, 0.7 * C   # ouverture du jour (unités de maille)
rng = np.random.default_rng(7)

def field(n_terms, fmax, amp):
    """champ lisse périodique sur la tuile (somme de sinus à fréquences entières)"""
    fx = rng.integers(-fmax, fmax + 1, n_terms); fy = rng.integers(-fmax, fmax + 1, n_terms)
    ph = rng.uniform(0, 2 * np.pi, n_terms); a = rng.normal(0, 1, n_terms) / np.maximum(1, np.hypot(fx, fy)) ** 0.5
    a *= amp / np.sqrt((a ** 2).sum() / 2)
    return lambda x, y: (a[None] * np.cos(2 * np.pi * (fx[None] * x[:, None] / Wt + fy[None] * y[:, None] / Ht) + ph[None])).sum(1)
# irrégularités : ondulation douce (grande échelle) + variation maille à maille
jx = [field(40, 4, 0.045), field(60, 12, 0.03)]
jy = [field(40, 4, 0.045), field(60, 12, 0.03)]
jz = [field(40, 4, 0.05), field(60, 12, 0.035)]

verts, faces, uvs, tone = [], [], [], []
vofs = 0
for k in range(ROWS):
    P = np.concatenate([X + np.array([r * Px, k * C, 0]) for r in range(RIBS)])
    P = np.vstack([P, P[:1] + np.array([Wt, 0, 0])])          # fermeture périodique
    x, y = P[:, 0], P[:, 1]
    # sillon : la colonne envers s'enfonce, les bords des côtes s'arrondissent vers lui
    gx = (x - XG + Px / 2) % Px - Px / 2
    P[:, 2] -= GROOVE * np.exp(-(gx / 0.9) ** 2)
    # jours : toutes les EYELET_EVERY rangées, les mailles s'écartent autour du sillon (trou discret)
    for ke in range(0, ROWS + EYELET_EVERY, EYELET_EVERY):
        for kk in (ke - ROWS, ke):
            ye = kk * C + 0.15 * C; gy = y - ye
            g = np.exp(-(gx / EYE_SX) ** 2 - (gy / EYE_SY) ** 2)
            P[:, 0] += EYE_PUSH * np.tanh(gx / 0.25) * g
            P[:, 2] -= 0.25 * g
        # légère ligne horizontale à la rangée du jour (la maille transférée tire un peu)
    if k % EYELET_EVERY == 0:
        P[:, 2] -= 0.05
    P = P + np.stack([sum(f(x, y) for f in jx), sum(f(x, y) for f in jy), sum(f(x, y) for f in jz)], 1)
    # rééchantillonnage régulier
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(seg)]); L = s[-1]
    step = d / 2 * 0.45; m = int(np.ceil(L / step)); ss = np.linspace(0, L, m + 1)
    Q = np.stack([np.interp(ss, s, P[:, i]) for i in range(3)], 1)
    # lissage léger (garde les extrémités raccord)
    for _ in range(3):
        Q[1:-1] = 0.25 * Q[:-2] + 0.5 * Q[1:-1] + 0.25 * Q[2:]
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    # repère transporté parallèlement, correction de l'angle résiduel pour raccorder
    N = np.zeros_like(Q); n0 = np.cross(T[0], [0, 0, 1.0]); n0 /= np.linalg.norm(n0); N[0] = n0
    for i in range(1, len(Q)):
        v = N[i - 1] - T[i] * np.dot(N[i - 1], T[i]); N[i] = v / np.linalg.norm(v)
    B = np.cross(T, N)
    ang_end = np.arctan2(np.dot(N[-1], np.cross(T[-1], n0)), np.dot(N[-1], n0))
    corr = -ang_end * ss / L
    # épaisseur du fil : légères irrégularités (flammes) périodiques le long de la rangée
    mm = rng.integers(3, 40, 8); ph = rng.uniform(0, 2 * np.pi, 8); am = rng.normal(0, 1, 8)
    rv = (am[None] * np.sin(2 * np.pi * mm[None] * ss[:, None] / L + ph[None])).sum(1); rv *= 0.06 / rv.std()
    r = d / 2 * (1 + rv)
    th = np.linspace(0, 2 * np.pi, NA, endpoint=False)
    a = th[None, :] + corr[:, None]
    ring = Q[:, None, :] + r[:, None, None] * (np.cos(a)[..., None] * N[:, None, :] + np.sin(a)[..., None] * B[:, None, :])
    R = len(Q)
    verts.append(ring.reshape(-1, 3) * S)
    # tonalité du fil (teinture jamais parfaitement uniforme), lisse le long du fil
    tk = (np.sin(2 * np.pi * rng.integers(2, 9) * ss / L + rng.uniform(0, 6.3)) * 0.6 + rng.normal(0, 0.4)).clip(-1, 1)
    tone.append(np.repeat(tk, NA))
    i0 = vofs + np.arange(R - 1)[:, None] * NA + np.arange(NA)[None]
    i1 = vofs + np.arange(R - 1)[:, None] * NA + (np.arange(NA)[None] + 1) % NA
    f = np.stack([i0, i1, i1 + NA, i0 + NA], -1).reshape(-1, 4)
    faces.append(f)
    u = (ss * S / 0.05)[:, None].repeat(NA, 1)                      # 1 unité UV = 0,5 mm de fil
    v = np.arange(NA)[None].repeat(R, 0) / NA
    uvs.append(np.stack([u, v], -1).reshape(-1, 2))
    vofs += R * NA
V = np.concatenate(verts).astype(np.float32); F = np.concatenate(faces).astype(np.int32)
UV = np.concatenate(uvs).astype(np.float32); TN = np.concatenate(tone).astype(np.float32)
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(D, 'tile')
with open(out + '.bin', 'wb') as fh:
    for a_ in (V, F, UV, TN): fh.write(a_.tobytes())
json.dump({'nv': len(V), 'nf': len(F), 'tile_w_cm': Wt * S, 'tile_h_cm': Ht * S, 'yarn_d_cm': d * S,
           'course_cm': C * S, 'wale_cm': Px / NW * S}, open(out + '.json', 'w'), indent=1)
print('verts', len(V), 'faces', len(F), 'tuile', round(Wt * S, 3), 'x', round(Ht * S, 3), 'cm  fil', round(d * S * 10, 2), 'mm')
