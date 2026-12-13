"""Cuisson de la matière tricot V2 pour le web (Three.js), à partir des cartes de la tuile V2 (render/textures).

    /opt/bpy53/bin/python cuire_tricot.py -- [largeur=2048]

Sorties (3d/web/tricot/), une tuile raccordable de 1,36 x 0,99 cm (mêmes UV que la pochette : 1 unité = 1 tuile) :
- tricot_normale.png : normales tangentes (OpenGL, +Y), linéaire
- tricot_donnees.png : R = albédo (luminance, la teinte est appliquée dans le shader : un seul jeu pour les 8 coloris),
                       G = occlusion ambiante (calculée depuis le relief), B = hauteur (parallaxe), A = masque des fils (duvet)
Puis compression GPU KTX2 (UASTC + zstd) avec toktx (KTX-Software, gratuit).
"""
import bpy, numpy as np, os, sys, json, subprocess
D = os.path.dirname(os.path.abspath(__file__)); TX = os.path.join(os.path.dirname(D), 'render', 'textures')
OUT = os.path.join(D, os.environ.get('SORTIE', 'tricot')); os.makedirs(OUT, exist_ok=True)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
LW = int(argv[0]) if argv else 2048

def charger(nom, ch=4):
    im = bpy.data.images.load(os.path.join(TX, nom)); im.colorspace_settings.name = 'Non-Color'
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)                 # (lignes du bas vers le haut, comme Blender)

def reduire(a, w2, h2):
    """réduction par moyenne de boîte (pas d'aliasing des mailles)"""
    h, w = a.shape[:2]; ys = (np.arange(h2 + 1) * h / h2).astype(int); xs = (np.arange(w2 + 1) * w / w2).astype(int)
    c = np.cumsum(np.cumsum(np.pad(a, ((1, 0), (1, 0)) + ((0, 0),) * (a.ndim - 2)), 0), 1)
    s = c[ys[1:]][:, xs[1:]] - c[ys[:-1]][:, xs[1:]] - c[ys[1:]][:, xs[:-1]] + c[ys[:-1]][:, xs[:-1]]
    n = (ys[1:] - ys[:-1])[:, None] * (xs[1:] - xs[:-1])[None, :]
    return s / (n[..., None] if a.ndim == 3 else n)

def flou(a, r):
    """flou boîte périodique (la tuile raccorde)"""
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([a.take(range(-r, 0), ax), a, a.take(range(r), ax)], ax), ax)
        n = a.shape[ax]; a = (np.take(c, range(2 * r, 2 * r + n), ax) - np.take(c, range(0, n), ax)) / (2 * r)
    return a

MAT = os.environ.get('MATIERE', 'knit_v2')     # V3d : MATIERE=knit_v3d
J = json.load(open(os.path.join(TX, MAT + '.json')))
alb = charger(MAT + '_albedo.png'); hgt = charger(MAT + '_height.exr'); nrm = charger(MAT + '_normal.png'); msk = charger(MAT + '_mask.png')
H0, W0 = alb.shape[:2]; LH = int(round(LW * H0 / W0 / 4)) * 4
alb = reduire(alb[..., 0], LW, LH) * (1.0 if os.environ.get('ALB_BRUT') else J['albedo_scale'])   # ALB_BRUT : facteur appliqué dans le shader (pas d'écrêtage)
hg = reduire(hgt[..., 0], LW, LH); hg = (hg - hg.min()) / (hg.max() - hg.min())
ms = reduire(msk[..., 0], LW, LH)
nm = reduire(nrm[..., :3] * 2 - 1, LW, LH); nm /= np.linalg.norm(nm, axis=2, keepdims=True); nm = nm * 0.5 + 0.5
# occlusion : creux par rapport au voisinage, à deux échelles (entre fils, entre côtes)
px_cm = LW / J['tile_w_cm']
ao = 1.0 - 1.6 * np.clip(flou(hg, max(2, int(0.04 * px_cm))) - hg, 0, None) - 1.2 * np.clip(flou(hg, max(4, int(0.15 * px_cm))) - hg, 0, None)
ao = np.clip(ao, 0.25, 1.0)
def png(nom, a):
    im = bpy.data.images.new(nom, LW, LH, alpha=True, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((LH, LW, 4), np.float32); rgba[..., :a.shape[2]] = np.clip(a, 0, 1)
    im.pixels.foreach_set(rgba.ravel()); im.filepath_raw = os.path.join(OUT, nom); im.file_format = 'PNG'; im.save()
    return os.path.join(OUT, nom)
p_n = png('tricot_normale.png', nm)
p_d = png('tricot_donnees.png', np.dstack([np.clip(alb, 0, 1), ao, hg, ms]))
info = dict(J, largeur=LW, hauteur=LH, albedo_brut=bool(os.environ.get('ALB_BRUT')), albedo_moyen=float(alb.mean()), ao_moyen=float(ao.mean()))
json.dump(info, open(os.path.join(OUT, 'tricot.json'), 'w'), indent=1, ensure_ascii=False)
for p in (p_n, p_d):
    k = p[:-4] + '.ktx2'
    subprocess.run(['toktx', '--t2', '--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '18', '--assign_oetf', 'linear',
                    '--genmipmap', k, p], check=True)
    print('KTX2', k, os.path.getsize(k))
print('CUIT', info)
