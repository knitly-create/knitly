# -*- coding: utf-8 -*-
"""Insertion du téléphone (GEOM 2, bleu clair) dans la pochette par la fente en V : simulation de tissu Blender
et rendus des images clés. Les fichiers validés (pochette_v2.py, pochette_sim.py, output/pochette_v2.blend) ne sont
pas modifiés : ce script les importe et écrit tout dans output/insertion/.

Le geste (repère de la pochette : x en travers, y le long de la bande, 0 en haut, z vers le haut) :
  1. la pochette repose à plat ; deux « doigts invisibles » pincent les bords de la fente (épaisseur du dessus)
     et les écartent en les soulevant : le V s'ouvre ;
  2. le téléphone arrive au-dessus, incliné, et se présente devant l'ouverture, le bas en premier ;
  3. il plonge dans l'ouverture et glisse entre les deux épaisseurs vers le fond, comme dans une chaussette ;
     il se met à plat en glissant ; le tricot se tend et se déforme à son passage ;
  4. les doigts relâchent : les bords retombent sur le dos du téléphone, le tricot reprend sa forme,
     l'appareil photo reste visible dans le V (pose finale = celle des rendus validés).

Usage (Blender 5.3 en module Python, 4 cœurs) :
  /opt/bpy53/bin/python insertion.py -- sim                      # simulation complète (~5 min)
  /opt/bpy53/bin/python insertion.py -- controle                 # pénétrations tissu / téléphone, image par image
  /opt/bpy53/bin/python insertion.py -- apercu 60,90,120 640 16  # aperçus rapides (relief en bosselage, sans duvet)
  /opt/bpy53/bin/python insertion.py -- cle 120 1200 160 800000  # image clé, rendu complet V3d (comme les rendus validés)
"""
import os, sys, math, time, json
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = ARGS[0] if ARGS else 'sim'
# la simulation se construit comme la simulation validée (UV en tuiles V2) ; le rendu applique la référence V3d + ed3574
if MODE == 'sim': os.environ.setdefault('MATIERE', 'knit_v2')
else: os.environ.setdefault('PRESET', 'v3d')
os.environ.setdefault('IPHONE_GEOM', '2')              # téléphone validé (GEOM 2)
sys.argv = ['insertion', '--', 'sim']                  # pochette_v2 lit ses propres arguments à l'import
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import bpy, bmesh, numpy as np
from mathutils import Vector, Matrix, Euler
import pochette_v2 as PV, iphone18pro as IP

OUTI = os.path.join(PV.OUT, 'insertion'); os.makedirs(OUTI, exist_ok=True)
BLEND = os.path.join(OUTI, 'insertion.blend'); POS = os.path.join(OUTI, 'positions.npy'); POS_BRUT = os.path.join(OUTI, 'positions_brutes.npy'); POSE = os.path.join(OUTI, 'tel.npy')

# ---------------------------------------------------------------- calendrier (images, 24 i/s)
F = 292
T_DOIGTS = (44, 98)        # les doigts écartent les bords du bas du V
T_LACHE = (216, 262)       # les doigts reposent les bords sur le dos du téléphone et relâchent
ZP = PV.PHONE_Z
Y_BOUCHE = -14.4           # « bouche » : seule section par laquelle passe tout le téléphone (au-dessus de sa pose finale)
XB = PV.bow(Y_BOUCHE)      # axe de la bande à la bouche (la bande est légèrement courbe)
XF = PV.PHONE_X + PV.bow(PV.PT - PV.PH_H / 2)   # centre du téléphone dans la pose finale validée
# poses clés : (image, x du centre, point bas de l'écran (y, z), inclinaison, lacet, roulis) ; inclinaison > 0 : le bas plus bas
# Tout le téléphone passe par la bouche, puis glisse SOUS les bords du V et sous le fourreau : aucune partie du tricot ne se
# retrouve sous lui (le tissu reste toujours du bon côté).
POSES = [
    (40,  XB + 0.8, (-7.0, 10.5), 30.0, 6.0, -4.0),     # hors champ, au-dessus
    (86,  XB + 0.05, (-12.9, 2.3), 14.0, 1.5, -1.0),    # se présente devant l'ouverture, le bas en premier
    (106, XB, (-13.9, 0.45), 12.5, 0.5, -0.2),          # le bas descend dans la bouche
    (118, XB, (-14.6, ZP + 0.03), 11.5, 0.2, 0.0),      # contact avec l'épaisseur du dessous : début du glissement
    (150, XB, (-19.9, ZP + 0.02), 7.5, 0.0, 0.0),       # glisse sous les bords du V (comme dans une chaussette)
    (180, XB, (-25.0, ZP + 0.01), 3.5, 0.0, 0.0),
    (205, XB + 0.05, (-29.4, ZP), 0.6, 0.0, 0.0),       # le haut du téléphone passe la bouche
    (218, XF - 0.15, (PV.PT - PV.PH_H, ZP), 0.0, 0.0, 0.0),
    (232, XF, (PV.PT - PV.PH_H, ZP), 0.0, 0.0, 0.0),    # pose finale validée (rendus de référence)
]
# doigts : ils pincent les deux bords de la fente (épaisseur du dessus) au niveau de la bouche et les écartent en les
# soulevant (rotation de chaque moitié autour de son pli extérieur). Le pincement est court (le bout de deux doigts) et
# l'angle est le même partout où les doigts tiennent : aucun sommet tenu n'est à moitié levé dans le passage du téléphone,
# le tissu voisin suit librement (sans épingle) et se plie de lui-même.
A_BOUCHE = float(os.environ.get('A_BOUCHE', '96'))
LARGEUR_PINCE = 0.62
PINCE_Y = (-15.6, -15.2, -13.6, -13.1)       # fenêtre du pincement le long de la fente (montée, plein, plein, descente)
def fenetre_pince(y):
    return PV.smooth(PINCE_Y[0], PINCE_Y[1], y) * (1 - PV.smooth(PINCE_Y[2], PINCE_Y[3], y))
# chausse-pied : juste devant le bord d'attaque du téléphone, l'épaisseur du dessus est doucement soulevée pour que le
# tricot passe par-dessus le bord (comme une chaussette sur les orteils) au lieu d'être poussé en accordéon devant lui
LEVE = float(os.environ.get('LEVE', '1.05'))
T_LEVE = (108, 118, 214, 232)                # entrée en action / pleine / début du retrait / retrait complet
# moitiés du haut de l'œil (au-dessus de la bouche) : tenues à plat pendant le geste (le téléphone glisse au-dessus)
HAUT_Y = (-12.6, -11.2)
# retour : quand les doigts relâchent, le tricot reprend sa forme de repos autour du téléphone (élasticité de la maille,
# que la simulation seule rend mal : sans raideur de flexion suffisante, un bord vrillé ne se déroule pas). La forme visée
# est la simulation validée des rendus de référence (output/pochette_v2.blend, lue sans être modifiée), repoussée hors du
# téléphone GEOM 2. Le guidage s'installe pendant le relâchement puis s'allège à la fin.
REF_BLEND = os.path.join(PV.OUT, 'pochette_v2.blend')
T_RETOUR = (216, 250, 270, 290)              # montée / plein / début de l'allègement / fin

def pchip(t, xs, ys):
    """interpolation cubique monotone (Fritsch-Carlson) : mouvement continu, sans dépassement ni arrêt mécanique"""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float); h = np.diff(xs); dl = np.diff(ys) / h
    m = np.zeros_like(ys)
    for k in range(1, len(xs) - 1):
        if dl[k - 1] * dl[k] > 0:
            w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]
            m[k] = (w1 + w2) / (w1 / dl[k - 1] + w2 / dl[k])
    t = np.clip(t, xs[0], xs[-1]); k = np.clip(np.searchsorted(xs, t) - 1, 0, len(xs) - 2)
    s = (t - xs[k]) / h[k]; h00, h10, h01, h11 = 2*s**3 - 3*s**2 + 1, s**3 - 2*s**2 + s, -2*s**3 + 3*s**2, s**3 - s**2
    return h00 * ys[k] + h10 * h[k] * m[k] + h01 * ys[k + 1] + h11 * h[k] * m[k + 1]

def smoother(e0, e1, v):
    t = min(1.0, max(0.0, (v - e0) / (e1 - e0))); return t * t * t * (t * (6 * t - 15) + 10)

def phone_matrix(f):
    """matrice monde du téléphone (origine = centre de l'écran, dos vers +z) à l'image f (réelle)"""
    ts = [p[0] for p in POSES]
    cx = pchip(f, ts, [p[1] for p in POSES]); by = pchip(f, ts, [p[2][0] for p in POSES]); bz = pchip(f, ts, [p[2][1] for p in POSES])
    th, yw, rl = (math.radians(pchip(f, ts, [p[i] for p in POSES])) for i in (3, 4, 5))
    R = (Euler((0, 0, yw)).to_matrix() @ Euler((th, rl, 0), 'XYZ').to_matrix()).to_4x4()
    off = R.to_3x3() @ Vector((0, -PV.PH_H / 2, 0))        # point bas de l'écran en repère téléphone : (0, -H/2, 0)
    c = Vector((cx, by - off.y, bz - off.z))
    return Matrix.Translation(c) @ R

# ---------------------------------------------------------------- simulation
def grip_patches(tube):
    """bord libre de l'épaisseur du dessus tenu par les doigts : {indice: (poids, côté, angle en degrés)}"""
    me = tube.data; kb = me.shape_keys.key_blocks; rp = kb['repos'].data; bs = kb['Basis'].data
    out = {}
    for v in me.vertices:
        if bs[v.index].co.z <= 0: continue                     # épaisseur du dessus seulement
        x, y = rp[v.index].co.x, rp[v.index].co.y
        h = PV.slit_open(y); fy = fenetre_pince(y)
        if h <= 0 or fy < 0.01: continue
        dx = x - PV.bow(y); d_edge = abs(abs(dx) - h)
        w = (1 - PV.smooth(LARGEUR_PINCE * 0.5, LARGEUR_PINCE, d_edge)) * fy
        if w > 0.01: out[v.index] = (w, math.copysign(1, dx), A_BOUCHE)
    return out

RB_PLATEAU, RB_BAGUE = 0.15, 0.08
def build_colliders(sc):
    """collisionneurs du téléphone GEOM 2 en repère téléphone, enfants d'un vide animé"""
    root = bpy.data.objects.new('tel_collision', None); sc.collection.objects.link(root)
    # corps avec les arrondis réels du profil (dos 2,4 mm, face 0,7 mm) : le bord d'attaque glisse sous le tricot
    col = IP.prism('collision_tel', IP.rr(PV.PH_W, PV.PH_H, PV.PH_R, seg=12), 0.0, PV.PH_T, None, [], bev_top=IP.BACK_EDGE, bev_bot=IP.FRONT_EDGE, segs=4)
    pl = IP.COLLIDE['plateau']
    # plateau photo et bagues : arêtes du haut arrondies (le tricot monte dessus au lieu de buter)
    bump = IP.prism('collision_plateau', IP.rr_centers(pl[0], pl[1], pl[2], pl[3], pl[4], seg=8), PV.PH_T - 0.05, PV.PH_T + pl[5], None, [], bev_top=RB_PLATEAU, segs=3)
    obs = [col, bump]
    for k, (x, y) in enumerate(IP.COLLIDE['lenses']):
        bpy.ops.mesh.primitive_cylinder_add(radius=IP.COLLIDE['ring_r'], vertices=32, depth=IP.COLLIDE['ring_h'] + 0.05,
                                            location=(x, y, PV.PH_T + pl[5] + (IP.COLLIDE['ring_h'] - 0.05) / 2))
        r = bpy.context.object; r.name = f'collision_bague{k}'
        for v in r.data.vertices: v.co += r.location
        r.location = (0, 0, 0); obs.append(r)
        bv = r.modifiers.new('arrondi', 'BEVEL'); bv.width = RB_BAGUE; bv.segments = 3; bv.limit_method = 'ANGLE'
    for o in obs:
        o.parent = root; o.hide_render = True
        o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = float(os.environ.get('EPAIS', '0.04'))
        o.collision.cloth_friction = float(os.environ.get('FROTTEMENT', '0.4'))   # tricot sur verre / aluminium : glisse
    for f in range(1, F + 1):
        root.matrix_world = phone_matrix(f); root.keyframe_insert('location', frame=f); root.keyframe_insert('rotation_euler', frame=f)
    for fc in root.animation_data.action.fcurves if hasattr(root.animation_data.action, 'fcurves') else []:
        for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
    return root

def gradient(P, Mf, h=0.01):
    g = np.zeros_like(P)
    for k in range(3):
        e = np.zeros(3); e[k] = h
        g[:, k] = (distances(P + e, Mf) - distances(P - e, Mf)) / (2 * h)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

def repousse(P, Mf, marge, tours=6):
    """pousse hors du téléphone (le long de la normale du champ de distance) les sommets à moins de « marge »"""
    P = P.astype(np.float64).copy()
    for _ in range(tours):
        d = distances(P, Mf); b = d < marge
        if not b.any(): break
        P[b] += gradient(P[b], Mf) * (marge - d[b])[:, None]
    return P

def reference_finale():
    with bpy.data.libraries.load(REF_BLEND) as (src, dst):
        dst.objects = ['pochette_sim']
    o = dst.objects[0]; n = len(o.data.vertices); co = np.zeros(n * 3); o.data.vertices.foreach_get('co', co)
    me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return repousse(co.reshape(-1, 3), np.array(phone_matrix(F)), float(os.environ.get('EPAIS', '0.04')) + 0.01)

def corriger(P, M):
    """contrôle brut puis correction de contact : un sommet du tricot ne peut pas être dans le téléphone. La simulation en
    laisse quelques-uns à fleur de l'arrondi des flancs (tricot tendu sur l'arête) ; ils sont reposés sur la surface
    (marge 0,2 mm). Le bilan (nombre de sommets, déplacement maximal) est écrit dans sim.json."""
    P = np.array(P, np.float32); brut = []; corr = dict(images=0, sommets_max=0, deplacement_max_cm=0.0)
    for f in range(len(P)):
        d = distances(P[f], M[f]); brut.append((f + 1, float(d.min()), int((d < 0).sum())))
        if d.min() < 0.02:
            Q = repousse(P[f], M[f], 0.02); mv = np.linalg.norm(Q - P[f], axis=1)
            corr['images'] += 1; corr['sommets_max'] = max(corr['sommets_max'], int((mv > 1e-5).sum()))
            corr['deplacement_max_cm'] = max(corr['deplacement_max_cm'], round(float(mv.max()), 3))
            P[f] = Q.astype(np.float32)
    return P, brut, corr

def simulate():
    sc = PV.reset()
    tube = PV.build_tube(sc)
    me = tube.data; kb = me.shape_keys.key_blocks
    # doigts : cibles sur l'arc de rotation autour du pli (4 clés successives : le bord suit l'arc, pas la corde)
    grip = grip_patches(tube)
    g = tube.vertex_groups.new(name='doigts')
    zf = PV.REST_Z + PV.GAP_REST * 0.5
    NK = 4; keys = []
    for k in range(1, NK + 1):
        dk = tube.shape_key_add(name=f'doigts{k}', from_mix=False); keys.append(dk)
        for i, (w, sd, ang) in grip.items():
            p = kb['repos'].data[i].co
            xf = PV.bow(p.y) + sd * (PV.W_SIM / 2 + 0.1 * PV.slit_open(p.y))   # pli extérieur de cette moitié
            r = abs(xf - p.x); dzr = p.z - zf; a = math.radians(ang) * k / NK
            nx = xf - sd * (r * math.cos(a) - dzr * math.sin(a)); nz = zf + r * math.sin(a) + dzr * math.cos(a)
            b = kb['Basis'].data[i].co
            dk.data[i].co = (b.x + (nx - p.x), b.y, b.z + (nz - p.z))       # clé relative : basis + écart voulu
            if k == 1: g.add([i], w, 'REPLACE')
    def prog(f):        # avancement du geste des doigts (1 = ouverture complète)
        if f <= T_DOIGTS[1]: return smoother(*T_DOIGTS, f)
        return 1.0 - smoother(T_RETOUR[0], T_RETOUR[1], f)       # les bords quittent les doigts pour leur forme de repos
    for f in range(T_DOIGTS[0] - 1, T_LACHE[1] + 2):
        sv = prog(f) * NK; i0 = int(min(NK - 1, math.floor(sv))); t = sv - i0
        for k, dk in enumerate(keys, 1):
            dk.value = (1 - t) if k == i0 else (t if k == i0 + 1 else 0.0)
            dk.keyframe_insert('value', frame=f)
    # poids d'épinglage = max(fente épinglée validée, doigts x influence animée)
    mx = tube.modifiers.new('pince', 'VERTEX_WEIGHT_MIX')
    mx.vertex_group_a = 'pin_fente'; mx.vertex_group_b = 'doigts'; mx.mix_mode = 'MAX'; mx.mix_set = 'OR'
    for f in range(T_DOIGTS[0] - 8, T_LACHE[1] + 2):
        mx.mask_constant = smoother(T_DOIGTS[0] - 8, T_DOIGTS[0] + 4, f) * (1 - smoother(T_RETOUR[0] + 20, T_RETOUR[1] + 6, f))
        mx.keyframe_insert('mask_constant', frame=f)
    tel = build_colliders(sc)
    # haut de l'œil tenu à plat pendant le geste
    gh = tube.vertex_groups.new(name='haut')
    for v in me.vertices:
        if kb['Basis'].data[v.index].co.z <= 0: continue
        w = 0.8 * PV.smooth(HAUT_Y[0], HAUT_Y[1], kb['repos'].data[v.index].co.y)
        if w > 0.01: gh.add([v.index], w, 'REPLACE')
    mh = tube.modifiers.new('haut', 'VERTEX_WEIGHT_MIX')
    mh.vertex_group_a = 'pin_fente'; mh.vertex_group_b = 'haut'; mh.mix_mode = 'MAX'; mh.mix_set = 'OR'
    for f in range(T_DOIGTS[0] - 8, T_LACHE[1] + 2):
        mh.mask_constant = smoother(T_DOIGTS[0] - 8, T_DOIGTS[0], f) * (1 - smoother(T_LACHE[0] + 10, T_LACHE[1], f))
        mh.keyframe_insert('mask_constant', frame=f)
    # chausse-pied (voir T_LEVE) : poids selon la distance (au repos) à une bande collée devant le bord d'attaque
    gl = tube.vertex_groups.new(name='leve'); gm = tube.vertex_groups.new(name='leve_masque')
    for v in me.vertices:
        if kb['Basis'].data[v.index].co.z <= 0: continue
        p = kb['repos'].data[v.index].co
        gl.add([v.index], 0.0, 'REPLACE')
        gm.add([v.index], 1 - PV.smooth(3.2, 4.0, abs(p.x - PV.bow(p.y))), 'REPLACE')
    y0 = -PV.PH_H / 2
    hm = bpy.data.meshes.new('chausse_pied')
    hm.from_pydata([(-3.3, y0 - 0.7, 0.25), (3.3, y0 - 0.7, 0.25), (3.3, y0 - 0.1, 0.25), (-3.3, y0 - 0.1, 0.25)], [], [(0, 1, 2, 3)])
    cp = bpy.data.objects.new('chausse_pied', hm); sc.collection.objects.link(cp); cp.parent = tel; cp.hide_render = True
    px = tube.modifiers.new('proche', 'VERTEX_WEIGHT_PROXIMITY')
    px.vertex_group = 'leve'; px.target = cp; px.proximity_mode = 'GEOMETRY'; px.proximity_geometry = {'FACE'}
    px.min_dist = 1.5; px.max_dist = 0.35; px.falloff_type = 'SMOOTH'; px.mask_vertex_group = 'leve_masque'
    # au-dessus du dos (à partir de 5 mm derrière le bord) : aucun soulèvement, seul le contact tient le tricot
    gc = tube.vertex_groups.new(name='corps')
    for i in range(len(me.vertices)):
        if kb['Basis'].data[i].co.z > 0: gc.add([i], 0.0, 'REPLACE')
    cm = bpy.data.meshes.new('corps_tel')
    cm.from_pydata([(-3.5, y0 + 0.5, 0.25), (3.5, y0 + 0.5, 0.25), (3.5, -y0 - 0.3, 0.25), (-3.5, -y0 - 0.3, 0.25)], [], [(0, 1, 2, 3)])
    co_ = bpy.data.objects.new('corps_tel', cm); sc.collection.objects.link(co_); co_.parent = tel; co_.hide_render = True
    pc = tube.modifiers.new('proche_corps', 'VERTEX_WEIGHT_PROXIMITY')
    pc.vertex_group = 'corps'; pc.target = co_; pc.proximity_mode = 'GEOMETRY'; pc.proximity_geometry = {'FACE'}
    pc.min_dist = 0.6; pc.max_dist = 0.3; pc.falloff_type = 'SMOOTH'
    sb = tube.modifiers.new('moins_corps', 'VERTEX_WEIGHT_MIX')
    sb.vertex_group_a = 'leve'; sb.vertex_group_b = 'corps'; sb.mix_mode = 'SUB'; sb.mix_set = 'A'
    dp = tube.modifiers.new('souleve', 'DISPLACE'); dp.vertex_group = 'leve'; dp.direction = 'Z'; dp.mid_level = 0.0
    ml = tube.modifiers.new('pince_leve', 'VERTEX_WEIGHT_MIX')
    ml.vertex_group_a = 'pin_fente'; ml.vertex_group_b = 'leve'; ml.mix_mode = 'MAX'; ml.mix_set = 'OR'
    for f in range(T_LEVE[0] - 1, T_LEVE[3] + 2):
        k = smoother(T_LEVE[0], T_LEVE[1], f) * (1 - smoother(T_LEVE[2], T_LEVE[3], f))
        dp.strength = LEVE * k; dp.keyframe_insert('strength', frame=f)
        ml.mask_constant = 0.9 * k; ml.keyframe_insert('mask_constant', frame=f)
    fin = reference_finale()
    rt = tube.shape_key_add(name='retour', from_mix=False); gr = tube.vertex_groups.new(name='retour')
    for i in range(len(me.vertices)):
        b = kb['Basis'].data[i].co; p = kb['repos'].data[i].co
        rt.data[i].co = (b.x + fin[i, 0] - p.x, b.y + fin[i, 1] - p.y, b.z + fin[i, 2] - p.z)
    gr.add(list(range(len(me.vertices))), 0.85, 'REPLACE')
    mr = tube.modifiers.new('retour', 'VERTEX_WEIGHT_MIX')
    mr.vertex_group_a = 'pin_fente'; mr.vertex_group_b = 'retour'; mr.mix_mode = 'MAX'; mr.mix_set = 'OR'
    for f in range(T_RETOUR[0] - 1, F + 1):
        rt.value = smoother(T_RETOUR[0], T_RETOUR[1], f); rt.keyframe_insert('value', frame=f)
        mr.mask_constant = smoother(T_RETOUR[0], T_RETOUR[1], f) * (1 - 0.3 * smoother(T_RETOUR[2], T_RETOUR[3], f))
        mr.keyframe_insert('mask_constant', frame=f)
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, PV.TABLE_Z)); table = bpy.context.object; table.name = 'table_col'
    table.modifiers.new('col', 'COLLISION'); table.collision.thickness_outer = 0.02; table.collision.cloth_friction = 12
    cl = tube.modifiers.new('tissu', 'CLOTH'); s = cl.settings          # mêmes réglages que la simulation validée
    s.quality = int(os.environ.get('QUALITE', '16')); s.mass = 0.05; s.air_damping = 1.5
    s.tension_stiffness = 6; s.compression_stiffness = 4; s.shear_stiffness = 3; s.bending_stiffness = 0.09
    s.tension_damping = 8; s.compression_damping = 8; s.bending_damping = 0.5
    s.vertex_group_mass = 'pin_fente'; s.pin_stiffness = 0.6
    s.rest_shape_key = kb['repos']
    cc = cl.collision_settings; cc.collision_quality = int(os.environ.get('QCOL', '7')); cc.distance_min = 0.035
    cc.use_self_collision = True; cc.self_distance_min = 0.022; cc.self_friction = 8
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = F
    sc.frame_start, sc.frame_end = 1, F
    N = len(me.vertices); P = np.zeros((F, N, 3), np.float32); M = np.zeros((F, 4, 4), np.float32)
    co = np.zeros(N * 3, np.float32); t0 = time.time()
    for f in range(1, F + 1):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get(); ev = tube.evaluated_get(dg)
        ev.data.vertices.foreach_get('co', co); P[f - 1] = co.reshape(-1, 3)
        M[f - 1] = np.array(tel.matrix_world)
        if f % 10 == 0: print('sim image', f, round(time.time() - t0), 's', flush=True)
    np.save(POS_BRUT, P); np.save(POSE, M)
    P, brut, corr = corriger(P, M); np.save(POS, P)
    dg = bpy.context.evaluated_depsgraph_get()
    sim = bpy.data.objects.new('pochette_sim', bpy.data.meshes.new_from_object(tube.evaluated_get(dg))); sc.collection.objects.link(sim)
    for p in sim.data.polygons: p.use_smooth = True
    for o in list(sc.objects):
        if o.name != 'pochette_sim': bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    ecrire_bilan(brut, corr, dict(secondes=round(time.time() - t0, 1), doigts=len(grip)))
    print('SIM_OK', F, 'images', round(time.time() - t0, 1), 's', flush=True)

def ecrire_bilan(brut, corr, extra):
    pire = min(brut, key=lambda r: r[1])
    json.dump(dict(images=F, sommets=int(np.load(POS, mmap_mode='r').shape[1]), **extra,
                   reglages=dict(epaisseur=float(os.environ.get('EPAIS', '0.04')), qualite_collision=int(os.environ.get('QCOL', '7')),
                                 frottement=float(os.environ.get('FROTTEMENT', '0.4')), leve=LEVE, angle_doigts=A_BOUCHE),
                   brut=dict(pire_image=pire[0], distance_min_cm=pire[1], images_en_defaut=sum(1 for r in brut if r[2] > 0)),
                   correction_contact=corr), open(os.path.join(OUTI, 'sim.json'), 'w'), indent=1)

# ---------------------------------------------------------------- contrôle : le tissu ne traverse pas le téléphone
def sd_rrect(px, py, hx, hy, r):
    qx, qy = np.abs(px) - (hx - r), np.abs(py) - (hy - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

def sd_prism(dxy, z, z0, z1):
    dz = np.maximum(z0 - z, z - z1)
    return np.hypot(np.maximum(dxy, 0), np.maximum(dz, 0)) + np.minimum(np.maximum(dxy, dz), 0)

def distances(Pf, Mf):
    """distance signée (cm) de chaque sommet du tissu au téléphone (corps + plateau + bagues) ; < 0 = dedans"""
    Mi = np.linalg.inv(Mf.astype(np.float64)); q = Pf.astype(np.float64) @ Mi[:3, :3].T + Mi[:3, 3]
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    rb = np.where(z > PV.PH_T / 2, IP.BACK_EDGE, IP.FRONT_EDGE)          # arrondis du profil
    d = sd_prism(sd_rrect(x, y, PV.PH_W / 2, PV.PH_H / 2, PV.PH_R) + rb, z, rb, PV.PH_T - rb) - rb
    xl, xr, yb, yt, r, h = IP.COLLIDE['plateau']
    q = RB_PLATEAU; d = np.minimum(d, sd_prism(sd_rrect(x - (xl + xr) / 2, y - (yb + yt) / 2, (xr - xl) / 2 + r, (yt - yb) / 2 + r, r) + q, z, PV.PH_T - 0.05, PV.PH_T + h - q) - q)
    q = RB_BAGUE
    for (lx, ly) in IP.COLLIDE['lenses']:
        d = np.minimum(d, sd_prism(np.hypot(x - lx, y - ly) - IP.COLLIDE['ring_r'] + q, z, PV.PH_T + h - 0.05, PV.PH_T + h + IP.COLLIDE['ring_h'] - q) - q)
    return d

def controle():
    P = np.load(POS); M = np.load(POSE); rows = []
    for f in range(len(P)):
        d = distances(P[f], M[f]); rows.append((f + 1, float(d.min()), int((d < 0).sum()), int((d < 0.02).sum())))
    worst = min(rows, key=lambda r: r[1])
    bad = [r for r in rows if r[2] > 0]
    print('pire image', worst[0], 'distance min %.3f cm' % worst[1], '; images avec sommets dans le téléphone :', len(bad))
    for r in bad[:40]: print('  image %d : min %.3f cm, %d sommets dedans' % r[:3])
    json.dump(dict(pire=worst, images_en_defaut=len(bad), detail=rows), open(os.path.join(OUTI, 'controle.json'), 'w'))

# ---------------------------------------------------------------- rendus
def load_frame(f):
    """ouvre la topologie et pose le tissu de l'image f (1..F) ; renvoie (pochette, matrice téléphone)"""
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    P = np.load(POS, mmap_mode='r'); M = np.load(POSE)
    pouch = bpy.data.objects['pochette_sim']; pouch.data.vertices.foreach_set('co', np.ascontiguousarray(P[f - 1]).ravel())
    pouch.data.update()
    return pouch, Matrix(M[f - 1].tolist())

VUES = {   # caméra (position, cible) en repère pochette ; objectif ; f/
    'tq':    ((15.5, -44.0, 25.0), (-0.4, -19.5, 1.0), 70, 8.0),     # 3/4 depuis le bas de la bande : on voit le geste en entier
    'cote':  ((-24.0, -12.0, 14.0), (-0.2, -19.0, 0.8), 70, 8.0),    # côté gauche, rasant : épaisseurs, tension, contact
    'fente': ((7.0, -31.0, 14.5), (-0.4, -17.0, 0.9), 85, 6.3),      # gros plan sur l'ouverture
    'heros': ((21.0, -45.0, 32.0), (0.3, -15.8, 1.8), 52, 11.0),    # 3/4 haut : tout le geste, même cadre pour les 5 images clés
}

def envers(m):
    """face intérieure du tricot (jamais vue au repos, visible quand les doigts relèvent les bords) : même fil, ombré comme un
    tricot vu de l'envers, sans la diffusion sous la surface qui, sur une nappe à une seule face, donne des taches claires"""
    nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    b = next(n for n in N if n.bl_idname == 'ShaderNodeBsdfPrincipled'); out = next(n for n in N if n.bl_idname == 'ShaderNodeOutputMaterial')
    b2 = N.new('ShaderNodeBsdfPrincipled')
    for k in ('Roughness', 'Sheen Weight', 'Sheen Roughness', 'Sheen Tint', 'Specular IOR Level'):
        b2.inputs[k].default_value = b.inputs[k].default_value
    b2.inputs['Subsurface Weight'].default_value = 0.0
    dk = N.new('ShaderNodeMix'); dk.data_type = 'RGBA'; dk.blend_type = 'MULTIPLY'; dk.inputs['Factor'].default_value = 1
    dk.inputs['B'].default_value = tuple(float(x) for x in os.environ.get('ENVERS_RGB', '0.86,0.86,0.86').split(',')) + (1,)
    src = b.inputs['Base Color'].links[0].from_socket; Lk(src, dk.inputs['A']); Lk(dk.outputs['Result'], b2.inputs['Base Color'])
    geo = N.new('ShaderNodeNewGeometry'); mx = N.new('ShaderNodeMixShader')
    # quelle face voit-on ? on le décide sur la normale de la nappe AVANT le relief (attribut 'nmacro'), pas micro-facette par
    # micro-facette : vus de dos, les flancs des côtes déplacées se présentent de face et donnaient des taches roses et claires
    na = N.new('ShaderNodeAttribute'); na.attribute_name = 'nmacro'
    dot = N.new('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    Lk(na.outputs['Vector'], dot.inputs[0]); Lk(geo.outputs['Incoming'], dot.inputs[1])
    lt = N.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = 0.0; Lk(dot.outputs['Value'], lt.inputs[0])
    mode = os.environ.get('ENVERS_MODE', 'mat')
    if mode == 'fil':                                             # même fil, mêmes reflets et lustre que l'endroit ; sans diffusion
        pass
    elif mode == 'mat':                                             # envers mat : ni reflet ni lustre (le lustre faisait des taches)
        b2.inputs['Roughness'].default_value = 1.0; b2.inputs['Specular IOR Level'].default_value = 0.0
        b2.inputs['Sheen Weight'].default_value = float(os.environ.get('ENVERS_SHEEN', '0.15'))
    else:
        Lk(geo.outputs['True Normal'], b2.inputs['Normal'])
        b2.inputs['Specular IOR Level'].default_value = 0.12
    Lk(lt.outputs['Value'], mx.inputs['Fac']); Lk(b.outputs['BSDF'], mx.inputs[1]); Lk(b2.outputs['BSDF'], mx.inputs[2])
    Lk(mx.outputs['Shader'], out.inputs['Surface'])
    if mode == 'debug':                                           # diagnostic : envers = émission verte pure, endroit = rouge pur
        e1 = N.new('ShaderNodeEmission'); e1.inputs['Color'].default_value = (1, 0, 0, 1)
        e2 = N.new('ShaderNodeEmission'); e2.inputs['Color'].default_value = (0, 1, 0, 1)
        Lk(e1.outputs[0], mx.inputs[1]); Lk(e2.outputs[0], mx.inputs[2])

def cordons(sc, pouch, mat, r=0.15, na=14, sub=3):
    """lisière roulée de la fente : même construction que PV.slit_cords (rendus de référence), avec deux ajustements pour un
    bord en mouvement : normales lissées et orientées de façon continue le long du bord (pas de saut au pincement), et cordon
    recentré sur le bord quand celui-ci se relève (il reste visible des deux côtés, comme un vrai bord roulé)."""
    from collections import defaultdict
    me = pouch.data; me.update()
    cnt = defaultdict(int)
    for p in me.polygons:
        for ek in p.edge_keys: cnt[ek] += 1
    adj = defaultdict(list)
    for (a, b), c in cnt.items():
        if c == 1: adj[a].append(b); adj[b].append(a)
    fc = defaultdict(lambda: Vector())
    for p in me.polygons:
        for vi in p.vertices:
            if vi in adj: fc[vi] += p.center
    loops, seen = [], set()
    for s0 in adj:
        if s0 in seen: continue
        loop, prev, cur = [s0], None, s0; seen.add(s0)
        while True:
            nx = [w for w in adj[cur] if w != prev and w not in seen]
            if not nx: break
            prev, cur = cur, nx[0]; loop.append(cur); seen.add(cur)
        if len(loop) > 8: loops.append(loop)
    obs = []
    for li, loop in enumerate(loops):
        P = [me.vertices[i].co.copy() for i in loop]; Nn = [me.vertices[i].normal.copy() for i in loop]
        In = [(fc[i] - me.vertices[i].co) for i in loop]
        n = len(P)
        for _ in range(6):     # plus lissé que la référence : un pli serré du bord (au pincement) n'est pas suivi par le cordon
            P = [P[k] * 0.5 + (P[k - 1] + P[(k + 1) % n]) * 0.25 for k in range(n)]
        for k in range(1, n):
            if Nn[k].dot(Nn[k - 1]) < 0: Nn[k] = -Nn[k]
        for _ in range(4):
            Nn = [(Nn[k] * 0.5 + (Nn[k - 1] + Nn[(k + 1) % n]) * 0.25).normalized() for k in range(n)]
            In = [In[k] * 0.5 + (In[k - 1] + In[(k + 1) % n]) * 0.25 for k in range(n)]
        Q, NQ, IQ = [], [], []
        for k in range(n):
            p0, p1, p2, p3 = P[k - 1], P[k], P[(k + 1) % n], P[(k + 2) % n]
            for t in [m_ / sub for m_ in range(sub)]:
                t2, t3 = t * t, t * t * t
                Q.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
                NQ.append((Nn[k] * (1 - t) + Nn[(k + 1) % n] * t).normalized())
                IQ.append(In[k] * (1 - t) + In[(k + 1) % n] * t)
        m_ = len(Q)
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); rl = bm.verts.layers.float.new('relief')
        rings, vacc, acc = [], [], 0.0
        for k in range(m_):
            tg = (Q[(k + 1) % m_] - Q[k - 1]).normalized()
            nn = (NQ[k] - NQ[k].dot(tg) * tg).normalized()
            bb = tg.cross(nn).normalized()
            if bb.dot(IQ[k]) < 0: bb = -bb
            up = min(1.0, max(0.0, abs(nn.z) * 1.6 - 0.3))      # 1 : bord à plat (comme au repos) ; 0 : bord dressé
            rk = r * (1.0 + 0.15 * (1 - up))
            c = Q[k] + nn * (r * 0.8 * up) + bb * (r * 0.3)
            ring = []
            for a in range(na):
                th = 2 * math.pi * a / na
                v = bm.verts.new(c + rk * (math.cos(th) * bb + math.sin(th) * nn)); v[rl] = 0.35; ring.append(v)
            rings.append(ring)
            if k: acc += (Q[k] - Q[k - 1]).length
            vacc.append(acc)
        total = acc + (Q[0] - Q[-1]).length
        circ = 2 * math.pi * r / PV.TW
        for k in range(m_):
            k2 = (k + 1) % m_; v0, v1 = vacc[k] / PV.TH, (vacc[k2] if k2 else total) / PV.TH
            for a in range(na):
                a2 = (a + 1) % na
                f = bm.faces.new((rings[k][a], rings[k2][a], rings[k2][a2], rings[k][a2]))
                for lp, uv in zip(f.loops, ((a / na * circ, v0), (a / na * circ, v1), ((a + 1) / na * circ, v1), ((a + 1) / na * circ, v0))):
                    lp[uvl].uv = uv
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        cm = bpy.data.meshes.new(f'cordon{li}'); bm.to_mesh(cm); bm.free()
        for p in cm.polygons: p.use_smooth = True
        ob = bpy.data.objects.new(f'cordon_fente{li}', cm); sc.collection.objects.link(ob)
        ob.matrix_world = pouch.matrix_world.copy(); cm.materials.append(mat)
        sub_ = ob.modifiers.new('sub', 'SUBSURF'); sub_.levels = 1; PV.adaptive(ob, sub_)
        obs.append(ob)
    print('cordons', len(obs), [len(l) for l in loops], flush=True)
    return obs

def relief_contact(pouch, nv, f, Mt):
    """le relief des mailles (déplacement vers l'extérieur, jusqu'à PV.RELIEF) n'existe pas dans la simulation : là où la face
    extérieure du tricot est plaquée contre le téléphone (bords de la fente qui passent sous l'arrière du téléphone, par ex.),
    les mailles s'écrasent au lieu de traverser la coque. On réduit l'attribut 'relief' juste ce qu'il faut (marge 0,02 cm),
    sur le sommet et ses voisins (l'attribut est interpolé dans les faces)."""
    me = pouch.data; nvx = len(me.vertices)
    P = np.empty(nvx * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3) @ np.array(pouch.matrix_world.to_3x3()).T + np.array(pouch.matrix_world.translation)
    Mf = np.array(Mt); R = PV.RELIEF; ok = np.ones(nvx)
    proche = np.where(distances(P, Mf) < R + 0.05)[0]
    if len(proche):
        for fr in np.linspace(0.1, 1.0, 10):
            d = distances(P[proche] + nv[proche] * R * fr, Mf)
            b = proche[d < 0.02]; ok[b] = np.minimum(ok[b], fr - 0.1)
    if (ok < 1).any():
        E = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2)
        o2 = ok.copy(); np.minimum.at(o2, E[:, 0], ok[E[:, 1]]); np.minimum.at(o2, E[:, 1], ok[E[:, 0]]); ok = o2
        at = me.attributes['relief']; r = np.empty(nvx, np.float32); at.data.foreach_get('value', r)
        at.data.foreach_set('value', (r * ok).astype(np.float32))
    print('RELIEF_CONTACT image %d : %d sommets écrasés (dont %d à plat)' % (f, int((ok < 1).sum()), int((ok <= 0.05).sum())), flush=True)

def sol_sous_mailles(sc):
    """fond du studio : PV le pose à 0,85 x RELIEF sous la face intérieure du dessous (les sommets des mailles s'y enfoncent un
    peu, invisible pochette fermée). Fente ouverte, on voit l'intérieur du fond de la pochette : le sol perçait entre les
    mailles. On le pose sous le point le plus bas atteint par les mailles (toutes images), qui reposent alors dessus."""
    P = np.load(POS, mmap_mode='r'); zmin = float(P[:, :, 2].min())
    fond = bpy.data.objects.get('fond')
    if fond: fond.location.z = min(fond.location.z, zmin - PV.RELIEF - 0.005)
    return zmin

def scene_rendu(f, vue, res, spp, fib, apercu):
    pouch, Mt = load_frame(f); sc = bpy.context.scene
    if PV.MATIERE != 'knit_v2':      # UV en tuiles V2 -> tuiles de la matière de référence (comme render_scene)
        for uvl in pouch.data.uv_layers:
            for l in uvl.data: l.uv = (l.uv[0] * PV.KJ2['tile_w_cm'] / PV.TW, l.uv[1] * PV.KJ2['tile_h_cm'] / PV.TH)
    me = pouch.data; nv = np.empty(len(me.vertices) * 3, np.float32); me.vertex_normals.foreach_get('vector', nv)
    nv = nv.reshape(-1, 3) @ np.array(pouch.matrix_world.to_3x3().inverted().transposed()).T
    nv /= np.linalg.norm(nv, axis=1, keepdims=True) + 1e-9
    at = me.attributes.new('nmacro', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', nv.astype(np.float32).ravel())
    relief_contact(pouch, nv, f, Mt)
    m = PV.knit_material(); envers(m); pouch.data.materials.clear(); pouch.data.materials.append(m)
    if apercu:
        if hasattr(m, 'displacement_method'): m.displacement_method = 'BUMP'
        else: m.cycles.displacement_method = 'BUMP'
    else:
        sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; PV.adaptive(pouch, sub)
    phone = IP.build_iphone(sc, coloris=os.environ.get('IPHONE', 'bleu')); phone.matrix_world = Mt
    cords = cordons(sc, pouch, m)
    if apercu:
        for c in cords:
            for md in list(c.modifiers): c.modifiers.remove(md)
    PV.studio(sc); sol_sous_mailles(sc)
    if fib:
        PV.add_fuzz(sc, pouch, fib); a0 = sum(p.area for p in pouch.data.polygons)
        for c in cords: PV.add_fuzz(sc, c, int(fib * sum(p.area for p in c.data.polygons) / a0))
    loc, tgt, lens, fst = VUES[vue]
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = loc; cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    camd.lens = lens; camd.sensor_width = 36; camd.dof.use_dof = not apercu
    camd.dof.focus_distance = (Vector(tgt) - Vector(loc)).length; camd.dof.aperture_fstop = fst
    sc.render.resolution_x = res; sc.render.resolution_y = int(res * 0.75)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = spp
    if 'feature_set' in sc.cycles.bl_rna.properties: sc.cycles.feature_set = 'EXPERIMENTAL'
    sc.cycles.dicing_rate = 1.0; sc.cycles.max_subdivisions = 12; sc.cycles.offscreen_dicing_scale = 8
    sc.cycles.use_denoising = False; sc.cycles.max_bounces = 10; sc.cycles.sample_clamp_indirect = 6
    sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 6; sc.render.hair_type = 'STRIP'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.0'))
    if os.environ.get('ENVERS_MODE') == 'debug':      # diagnostic : seuls tissu + cordons, fond bleu pur (les trous apparaissent en bleu)
        tel = set([phone] + list(phone.children_recursive)); qui = os.environ.get('DBG_CACHE', 'tout')
        for o in sc.objects:
            if o.type in ('MESH', 'CURVE') and o != pouch and o not in cords:
                if qui == 'tout' or (qui == 'tel') == (o in tel): o.hide_render = True
        w = sc.world; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.bl_idname == 'ShaderNodeBackground')
        for l in list(bg.inputs['Color'].links): w.node_tree.links.remove(l)
        bg.inputs['Color'].default_value = (0, 0, 1, 1); bg.inputs['Strength'].default_value = 1
    return sc

def rendre(f, vue, res, spp, fib, apercu, nom):
    sc = scene_rendu(f, vue, res, spp, fib, apercu)
    import oidn_util as O
    tag = 'ins_' + nom; paths = O.setup_passes(sc, OUTI, tag)
    sc.render.filepath = os.path.join(OUTI, f'_{tag}_brut.png'); t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', nom, round(time.time() - t0, 1), flush=True)
    O.denoise(sc, paths, os.path.join(OUTI, nom + '.png'), tag)

if __name__ == '__main__':
    if MODE == 'sim': simulate(); controle()
    elif MODE == 'controle': controle()
    elif MODE == 'corrige':          # reprend positions_brutes.npy (simulation déjà faite) et refait la correction de contact
        P, brut, corr = corriger(np.load(POS_BRUT), np.load(POSE)); np.save(POS, P)
        ecrire_bilan(brut, corr, dict(note=os.environ.get('NOTE', ''))); controle()
    elif MODE == 'apercu':
        fs = [int(x) for x in ARGS[1].split(',')]; res = int(ARGS[2]) if len(ARGS) > 2 else 640
        spp = int(ARGS[3]) if len(ARGS) > 3 else 16; vue = ARGS[4] if len(ARGS) > 4 else 'tq'
        for f in fs: rendre(f, vue, res, spp, 0, True, f'apercu_{vue}_{f:03d}')
    elif MODE == 'cle':
        f = int(ARGS[1]); res = int(ARGS[2]); spp = int(ARGS[3]); fib = int(ARGS[4]); vue = ARGS[5] if len(ARGS) > 5 else 'tq'
        rendre(f, vue, res, spp, fib, False, os.environ.get('NOM', f'cle_{vue}_{f:03d}'))
