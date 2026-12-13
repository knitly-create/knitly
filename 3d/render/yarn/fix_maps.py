# Knitly — corrige l'encodage des cartes cuites : Blender a écrit les PNG avec la courbe sRGB (vue "Standard").
# Normales et AO sont des données : on les ramène en linéaire (16 bits). Le masque de couverture vient de l'alpha.
import cv2, numpy as np, os, sys, json
TX = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'textures')
MAT = os.environ.get('MATIERE', 'knit_v2')
def srgb_dec(x): return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)
def fix(name, keep_alpha_as_mask=False):
    p = os.path.join(TX, name); im = cv2.imread(p, cv2.IMREAD_UNCHANGED)
    if im is None: print('absent', name); return
    st = os.path.join(TX, '.' + name + '.lineaire')
    if os.path.exists(st): print('déjà corrigé', name); return
    a = im.astype(np.float64) / 65535.0
    rgb = srgb_dec(a[..., :3]); alpha = a[..., 3] if a.shape[2] == 4 else None
    if keep_alpha_as_mask and alpha is not None:
        cv2.imwrite(os.path.join(TX, MAT + '_mask.png'), (alpha * 65535).round().astype(np.uint16))
    if name == MAT + '_normal.png' and alpha is not None:
        rgb[alpha <= 1e-4] = (1.0, 0.5, 0.5)   # BGR (cv2) : (x,y,z)=(0,0,1) dans les trous
        v = rgb[..., ::-1] * 2 - 1; v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6)
        rgb = (v[..., ::-1] + 1) / 2
    cv2.imwrite(p, (np.clip(rgb, 0, 1) * 65535).round().astype(np.uint16)); open(st, 'w').write('ok')
    print('corrigé', name, rgb.shape)
fix(MAT + '_normal.png', keep_alpha_as_mask=True)
if len(sys.argv) > 1 and sys.argv[1] == 'ao': fix(MAT + '_ao.png')
