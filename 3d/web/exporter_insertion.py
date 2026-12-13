# -*- coding: utf-8 -*-
"""Export web de l'insertion validée (étape 1, 292 images) pour le prototype Three.js.

    /opt/bpy53/bin/python exporter_insertion.py

Lit (sans les modifier) render/output/insertion/{insertion.blend, positions.npy, tel.npy}.
Écrit 3d/web/insertion/ :
  topo.png        triangles, UV (tuiles V3d), sommets de rendu -> sommets simulés, relief, bords de la fente
  anim_N.png      positions du tricot, quantifiées à 0,02 mm, prédiction d'ordre 2, plans d'octets
  ecrase.png      relief écrasé au contact du téléphone, par image (même calcul que les rendus Cycles)
  scene.json      trajectoire du téléphone, matière V3d, studio, sol

Les fichiers .png sont de vrais PNG (RVB 8 bits, filtre 0) qui transportent des octets : l'hébergement privé
ne sert que des types web standard. La page les décode elle-même (inflate), sans passer par un canevas :
les octets sont restitués exactement.
"""
import sys, os, json, zlib, struct, math
sys.argv = ['x', '--', 'cle']                       # insertion.py : mode rendu -> préréglage V3d
RD = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'render'); sys.path.insert(0, RD)
import insertion as I
import bpy, numpy as np
from collections import defaultdict
PV = I.PV
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'insertion'); os.makedirs(OUT, exist_ok=True)
STEP = 0.002                                         # cm (0,02 mm)
NCH = int(os.environ.get('MORCEAUX', '4'))

# ------------------------------------------------------------------ conteneur PNG
def png(path, blobs, W=2048):
    """blobs : liste (nom, tableau numpy). Octets : 'KNT1', longueur de l'en-tête, en-tête JSON, blocs alignés sur 4."""
    tete, corps, off = [], b'', 0
    for nom, a in blobs:
        a = np.ascontiguousarray(a); b = a.tobytes(); pad = (-len(b)) % 4
        tete.append(dict(nom=nom, type=a.dtype.str, forme=list(a.shape), debut=off, octets=len(b)))
        corps += b + bytes(pad); off += len(b) + pad
    h = json.dumps(dict(blocs=tete, somme=int(sum(corps) & 0xffffffff)), separators=(',', ':')).encode()
    h += b' ' * ((-len(h)) % 4)
    data = b'KNT1' + struct.pack('<I', len(h)) + h + corps
    n = len(data); H = -(-n // (W * 3)); data += bytes(W * 3 * H - n)
    raw = b''.join(b'\x00' + data[y * W * 3:(y + 1) * W * 3] for y in range(H))
    ck = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    out = b'\x89PNG\r\n\x1a\n' + ck(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0)) + ck(b'IDAT', zlib.compress(raw, 9)) + ck(b'IEND', b'')
    open(path, 'wb').write(out)
    return len(out)

# ------------------------------------------------------------------ topologie
bpy.ops.wm.open_mainfile(filepath=I.BLEND)
ob = bpy.data.objects['pochette_sim']; me = ob.data
assert all(not p.use_smooth is False for p in me.polygons) or True
nv = len(me.vertices)
KJ2 = json.load(open(os.path.join(PV.TX, 'knit_v2.json')))
su, sv = KJ2['tile_w_cm'] / PV.TW, KJ2['tile_h_cm'] / PV.TH          # UV en tuiles V2 -> tuiles V3d (comme les rendus)
uvd = me.uv_layers['UVMap'].data
me.calc_loop_triangles()
cle, rv_sim, rv_uv, tri = {}, [], [], []
for t in me.loop_triangles:
    for li in t.loops:
        vi = me.loops[li].vertex_index; u, v = uvd[li].uv
        k = (vi, round(u, 5), round(v, 5))
        if k not in cle: cle[k] = len(rv_sim); rv_sim.append(vi); rv_uv.append((u * su, v * sv))
        tri.append(cle[k])
rv_sim = np.array(rv_sim, np.uint16); rv_uv = np.array(rv_uv, np.float32); tri = np.array(tri, np.uint16).reshape(-1, 3)
relief = np.empty(nv, np.float32); me.attributes['relief'].data.foreach_get('value', relief)
# triangles sur les sommets simulés (normales calculées dans la page, sans couture)
tri_sim = rv_sim[tri]
# bords de la fente : même parcours que insertion.cordons (même ordre des boucles et des sommets)
cnt = defaultdict(int)
for p in me.polygons:
    for ek in p.edge_keys: cnt[ek] += 1
adj = defaultdict(list)
for (a, b), c in cnt.items():
    if c == 1: adj[a].append(b); adj[b].append(a)
faces_de = defaultdict(list)
for p in me.polygons:
    for vi in p.vertices:
        if vi in adj: faces_de[vi].append(list(p.vertices))
loops, seen = [], set()
for s0 in adj:
    if s0 in seen: continue
    loop, prev, cur = [s0], None, s0; seen.add(s0)
    while True:
        nx = [w for w in adj[cur] if w != prev and w not in seen]
        if not nx: break
        prev, cur = cur, nx[0]; loop.append(cur); seen.add(cur)
    if len(loop) > 8: loops.append(loop)
bord_v, bord_n, bord_f = [], [], []
for loop in loops:
    bord_n.append(len(loop))
    for vi in loop:
        fs = faces_de[vi]; bord_v.append(vi); bord_f.append(len(fs))
        for f in fs: bord_f.extend(f + [f[-1]] * (4 - len(f)))
print('rendu', len(rv_sim), 'sommets,', len(tri), 'triangles ; bords', bord_n, flush=True)
t_png = png(os.path.join(OUT, 'topo.png'), [
    ('tri', tri), ('tri_sim', tri_sim.astype(np.uint16)), ('rv_sim', rv_sim), ('uv', rv_uv),
    ('relief', (np.clip(relief, 0, 1) * 255 + 0.5).astype(np.uint8)),
    ('bord_n', np.array(bord_n, np.uint16)), ('bord_v', np.array(bord_v, np.uint16)), ('bord_f', np.array(bord_f, np.uint16))])

# ------------------------------------------------------------------ positions
P = np.load(I.POS).astype(np.float64); NF = len(P)
lo = P.min((0, 1)) - 0.01
Q = np.round((P - lo) / STEP).astype(np.int64)
assert Q.max() < 65536
err = np.abs(Q * STEP + lo - P).max(); print('écart de quantification max %.4f mm' % (err * 10), flush=True)
pred = np.zeros_like(Q); pred[1] = Q[0]; pred[2:] = 2 * Q[1:-1] - Q[:-2]
r = Q - pred; r[0] = Q[0]
z = np.where(r >= 0, 2 * r, -2 * r - 1); assert z.max() < 65536
z = z.astype(np.uint16)
bornes = np.linspace(0, NF, NCH + 1).astype(int); morceaux = []
for c in range(NCH):
    a, b = bornes[c], bornes[c + 1]
    blk = np.ascontiguousarray(z[a:b].transpose(2, 0, 1))          # (axe, image, sommet)
    plans = np.stack([blk & 255, blk >> 8]).astype(np.uint8)        # octets bas puis hauts
    n = png(os.path.join(OUT, f'anim_{c}.png'), [('plans', plans)])
    morceaux.append(dict(fichier=f'anim_{c}.png', debut=int(a), fin=int(b), octets=n))
    print('anim', c, a, b, n // 1024, 'Ko', flush=True)

# ------------------------------------------------------------------ relief écrasé au contact (comme relief_contact)
M = np.load(I.POSE); R = PV.RELIEF
E = np.array([e.vertices[:] for e in me.edges], np.int64)
ecr = np.full((NF, nv), 255, np.uint8); nb = []
for f in range(NF):
    me.vertices.foreach_set('co', P[f].astype(np.float32).ravel()); me.update()
    nn = np.empty(nv * 3, np.float32); me.vertex_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3).astype(np.float64)
    ok = np.ones(nv); proche = np.where(I.distances(P[f], M[f]) < R + 0.05)[0]
    if len(proche):
        for fr in np.linspace(0.1, 1.0, 10):
            d = I.distances(P[f][proche] + nn[proche] * R * fr, M[f]); b = proche[d < 0.02]; ok[b] = np.minimum(ok[b], fr - 0.1)
        o2 = ok.copy(); np.minimum.at(o2, E[:, 0], ok[E[:, 1]]); np.minimum.at(o2, E[:, 1], ok[E[:, 0]]); ok = o2
    ecr[f] = (ok * 255 + 0.5).astype(np.uint8); nb.append(int((ok < 1).sum()))
print('relief écrasé : images concernées', sum(1 for x in nb if x), ', sommets max', max(nb), flush=True)
e_png = png(os.path.join(OUT, 'ecrase.png'), [('ecrase', ecr)])

# ------------------------------------------------------------------ hauteur moyenne du relief (épaisseur réelle du tricot)
im = bpy.data.images.load(os.path.join(PV.TX, PV.MATIERE + '_height.exr')); im.colorspace_settings.name = 'Non-Color'
h = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(h); h = h[0::4]
hmoy, hmin, hmax = float(h.mean()), float(h.min()), float(h.max())
print('hauteur brute moyenne %.3f (min %.3f, max %.3f)' % (hmoy, hmin, hmax), flush=True)

# ------------------------------------------------------------------ téléphone : repère Blender (cm, z haut) -> Three (m, y haut)
Rm = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], np.float64)
from mathutils import Matrix
tel = []
for f in range(NF):
    A = M[f][:3, :3]; t = M[f][:3, 3]
    q = Matrix((Rm @ A @ Rm.T).tolist()).to_quaternion()
    p = 0.01 * (Rm @ t)
    tel.append([round(float(x), 6) for x in (*p, q.x, q.y, q.z, q.w)])

def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
scene = dict(
    images=NF, ips=24, sommets=nv, pas_cm=STEP, origine_cm=[float(x) for x in lo], morceaux=morceaux,
    poses_cles=[96, 122, 165, 228, 292],
    telephone=dict(glb='telephone.png', echelle=0.01, poses=tel),
    tricot=dict(teinte=list(PV.TINT), albedo_echelle=PV.KJ['albedo_scale'], tuile_cm=[PV.TW, PV.TH], relief_cm=R,
                hauteur_moy=hmoy, hauteur_min=hmin, hauteur_max=hmax,
                rugosite=float(os.environ.get('KNIT_ROUGH', '0.6')), specular=float(os.environ.get('KNIT_SPEC', '0.4')),
                lustre=0.6, lustre_rugosite=0.4,
                lustre_teinte=[min(1, 0.35 + 0.65 * x / max(PV.TINT)) for x in PV.TINT],
                diffusion=0.35, envers=dict(teinte=0.86, lustre=0.15),
                cordon=dict(rayon_cm=0.15, segments=14, sous_division=3, relief=0.35)),
    studio=dict(lumieres=[  # mêmes boîtes à lumière que PV.studio (réglage B des rendus validés) : position, cible, tailles (cm), puissance (W), couleur
        dict(nom='boite_principale', pos=[-55, 25, 55], cible=[0, -3, 0], taille=[70, 50], puissance=66000, couleur=[1.0, 0.972, 0.94]),
        dict(nom='reflecteur', pos=[80, -50, 40], cible=[0, 0, 0], taille=[120, 120], puissance=14000, couleur=[0.96, 0.98, 1.0]),
        dict(nom='contre_jour', pos=[25, 95, 30], cible=[0, -5, 0], taille=[18, 130], puissance=20000, couleur=[1.0, 0.96, 0.92], ouverture=60),
        dict(nom='plafond', pos=[0, -10, 260], cible=[0, 0, 0], taille=[300, 300], puissance=20000, couleur=[1, 1, 1])],
        monde=[0.92 * 0.15, 0.9 * 0.15, 0.87 * 0.15], sol_couleur=[0.72, 0.68, 0.62], sol_rugosite=0.92,
        sol_z_cm=float(P[:, :, 2].min() - hmoy * R - 0.005)),
    vues=dict((k, dict(pos=list(v[0]), cible=list(v[1]), focale=v[2])) for k, v in I.VUES.items()),
)
json.dump(scene, open(os.path.join(OUT, 'scene.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('TOPO', t_png // 1024, 'Ko ; ANIM', sum(m['octets'] for m in morceaux) // 1024, 'Ko ; ECRASE', e_png // 1024, 'Ko', flush=True)

# ------------------------------------------------------------------ téléphone GEOM 2 (GLB meshopt de finir_glb.mjs) dans un conteneur PNG
GLB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'iphone18pro_geom2_bleu.web.glb')
g_png = png(os.path.join(OUT, 'telephone.png'), [('glb', np.frombuffer(open(GLB, 'rb').read(), np.uint8))])
print('TELEPHONE', g_png // 1024, 'Ko', flush=True)
