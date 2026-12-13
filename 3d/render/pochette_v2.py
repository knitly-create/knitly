# Knitly — pochette V2 : matière tricot V2 (validée) sur la pochette complète, téléphone photoréaliste,
# lumière de studio, plis plus fins. Fichier séparé : pochette_sim.py et output/pochette_sim.blend (forme
# validée de l'étape 1) restent intacts.
#   blender -b -P pochette_v2.py -- sim                                  -> output/pochette_v2.blend
#   blender -b -P pochette_v2.py -- <hero|close> <res> <samples> [fibres] [v1]
#       v1 : rend sur la forme validée de l'étape 1 (test de matière avant la nouvelle simulation)
# Unités : 1 = 1 cm. Matière : textures/knit_v2_* (cuites par yarn/bake_tile.py depuis le tricot fil par fil).
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix, noise

D = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(D, 'output'); TX = os.path.join(D, 'textures')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHOT = argv[0] if argv else 'hero'
RES = int(argv[1]) if len(argv) > 1 else 600
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
FIB = int(argv[3]) if len(argv) > 3 else 0
USE_V1 = len(argv) > 4 and argv[4] == 'v1'
HEX = os.environ.get('COLORIS', 'cf2d5a')            # teinte du vrai produit (photo)
os.makedirs(OUT, exist_ok=True)
KJ = json.load(open(os.path.join(TX, 'knit_v2.json')))
TW, TH, RELIEF = KJ['tile_w_cm'], KJ['tile_h_cm'], KJ['height_cm']

# ---------------------------------------------------------------- dimensions (proportions du vrai produit)
W, L = 8.5, 40.0            # bande à plat
ST, SB = -4.0, -22.0        # fente : de 4 à 22 cm du haut
PH_W, PH_H, PH_T, PH_R = 7.15, 14.67, 0.78, 0.98    # téléphone nu (format 6,1")
PHONE_X = 0.35              # bloc photo au bord gauche du V, en partie sous la bande (photos du produit)
PT = -15.4                  # haut du téléphone (mesuré sur la photo à plat : ~15 cm sous le bord, appareil photo dans le V)
GAP = 0.25                  # demi-écart INITIAL entre les deux épaisseurs (place pour glisser le téléphone)
TABLE_Z = -GAP - 0.07
REST_Z = TABLE_Z + 0.05     # face intérieure de l'épaisseur du dessous, posée sur la table
GAP_REST = 0.05             # au repos les deux épaisseurs se touchent (face intérieure contre face intérieure)
PHONE_Z = REST_Z + 0.06     # le téléphone repose sur l'épaisseur du dessous
# sol visuel : sous le relief du tricot du dessous (sinon la bande s'enfonce de 2 mm dans le sol)
FLOOR_Z = TABLE_Z - 0.02 if USE_V1 else REST_Z - 0.85 * RELIEF
NX, NY = 35, 181            # grille de simulation (0,25 x 0,22 cm) : plis plus fins
C = NX // 2
FRAMES = 90
CAM_CX, CAM_CY = -PH_W / 2 + 0.42 + 1.62, PH_H / 2 - 0.42 - 1.62   # centre du bloc photo (repère téléphone)

def srgb_to_lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
TINT = tuple(srgb_to_lin(int(HEX[i:i + 2], 16) / 255) for i in (0, 2, 4))

def smooth(e0, e1, v):
    t = min(1.0, max(0.0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t)

def slit_open(y):           # demi-ouverture de la fente (forme en œil) — celle de l'étape 1 + débord du tricot
    if y >= ST or y <= SB: return 0.0
    t = (ST - y) / (ST - SB)
    return 1.6 * math.sin(math.pi * t ** 1.9) ** 0.8 + SPILL * math.sin(math.pi * t) ** 0.5

BOW = 0.7                   # la bande posée à plat n'est pas une règle : légère courbe (photo à plat)
def bow(y):
    t = -y / L
    return -BOW * math.sin(math.pi * t) + 0.25 * BOW * math.sin(2 * math.pi * t)

def slit_dist(x, y):        # distance (au repos) au bord de la fente
    if y > ST: return math.hypot(x, y - ST)
    if y < SB: return math.hypot(x, y - SB)
    return abs(x)

# le tricot a une épaisseur réelle (relief 2,8 mm, déplacé vers l'extérieur) : la surface simulée est la face
# intérieure, plus petite d'un débord SPILL pour que la bande mesure bien 8,5 x 40 cm à l'extérieur
SPILL = RELIEF * 0.85
W_SIM, L_SIM = W - 2 * SPILL, L - 2 * SPILL
xs = [-W_SIM / 2 + W_SIM * i / (NX - 1) for i in range(NX)]
ys = [-SPILL - L_SIM * j / (NY - 1) for j in range(NY)]
jt = min(range(NY), key=lambda j: abs(ys[j] - ST))
jb = min(range(NY), key=lambda j: abs(ys[j] - SB))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene

# ---------------------------------------------------------------- tissu (même topologie qu'à l'étape 1, plus fine)
# largeur de la tranche (pli du bord) en unités de tuile, choisie pour que le tour complet soit un nombre entier
# de tuiles : le relief fait le tour du pli sans couture
S_STRIP = (round(2 * W_SIM / TW + 1.0) - 2 * W_SIM / TW) / 2
def u_front(x): return x / TW
def u_back(x): return (W_SIM / 2) / TW + S_STRIP + (W_SIM / 2 - x) / TW
PERIM = round(2 * W / TW + 2 * S_STRIP)

def build_tube(sc):
    """tube aplati (2 épaisseurs + tranches), UV dépliées en continu autour des bords longs : le relief du
    tricot fait le tour du pli sans couture. Couture restante (cachée) : dos aux extrémités, où l'attribut 'relief'
    tombe à 0. La fente traverse les deux épaisseurs SANS les relier (comme le vrai produit : le téléphone se glisse
    entre les épaisseurs et son haut reste visible dans le V) ; ses bords libres reçoivent un cordon au rendu."""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    rl = bm.verts.layers.float.new('relief')
    V = {}
    def vid(i, j, side, layer):
        if i != C or not (jt < j < jb): side = 'S'
        k = (i, j, side, layer)
        if k not in V:
            x, y = xs[i], ys[j]
            z = GAP * layer + 0.012 * noise.noise(Vector((x * 0.5, y * 0.3, layer * 4.0)))
            uv = (u_front(x) if layer > 0 else u_back(x), y / TH)
            v = bm.verts.new((x, y, z)); V[k] = (v, uv)
            seam = layer < 0 and j in (0, NY - 1)
            v[rl] = 0.0 if seam else smooth(0.0, 0.3, slit_dist(x, y))   # bord libre de la fente : relief -> 0 sous le cordon
        return V[k]
    for layer in (1, -1):
        for i in range(NX - 1):
            side = 'L' if i < C else 'R'
            for j in range(NY - 1):
                q = [(i, j, side, layer), (i + 1, j, side, layer), (i + 1, j + 1, side, layer), (i, j + 1, side, layer)]
                if layer < 0: q = q[::-1]
                vs = [vid(*k) for k in q]
                f = bm.faces.new([v for v, _ in vs])
                for lp, (_, uv) in zip(f.loops, vs): lp[uvl].uv = uv
    outer = [(i, 0, 'L' if i <= C else 'R') for i in range(NX)] + [(NX - 1, j, 'R') for j in range(1, NY)] + \
            [(i, NY - 1, 'L' if i <= C else 'R') for i in range(NX - 2, -1, -1)] + [(0, j, 'L') for j in range(NY - 2, 0, -1)]
    slit = [(C, j, 'L') for j in range(jt, jb + 1)] + [(C, j, 'R') for j in range(jb - 1, jt, -1)]
    def strip_uv(a, ua, ub, slit_side):
        """UV des deux bords d'une tranche : côté face = UV de la face ; côté dos = continuité si possible"""
        i, j = a[0], a[1]
        if slit_side:                                   # tranche de la fente (intérieur, couture côté dos)
            return ua, (ua[0] + (S_STRIP if a[2] == 'R' else -S_STRIP), ua[1])
        if i == NX - 1 and 0 < j < NY - 1: return ua, ub                     # bord long droit : continu
        if i == 0 and 0 < j < NY - 1: return ua, (ub[0] - PERIM, ub[1])      # bord long gauche : continu (période)
        return ua, (ua[0], ua[1] + (S_STRIP if j == 0 else -S_STRIP))        # extrémités : couture côté dos
    for loop, outward in ((outer, True),):   # fente : bords libres (on glisse le téléphone entre les 2 épaisseurs)
        n = len(loop)
        for k in range(n):
            a, b = loop[k], loop[(k + 1) % n]
            va, ua = vid(a[0], a[1], a[2], 1); vb, ub_ = vid(b[0], b[1], b[2], 1)
            wa, uaw = vid(a[0], a[1], a[2], -1); wb, ubw = vid(b[0], b[1], b[2], -1)
            fa, ba = strip_uv(a, ua, uaw, not outward); fb, bb = strip_uv(b, ub_, ubw, not outward)
            if not outward and abs(ba[0] - bb[0]) > 1: bb = (ba[0], bb[1])
            if outward and abs(ba[0] - bb[0]) > 1:       # coin : rester du même côté de la période
                bb = (bb[0] + round(ba[0] - bb[0]), bb[1])
            vs = [vb, va, wa, wb] if outward else [va, vb, wb, wa]
            uvs = [fb, fa, ba, bb] if outward else [fa, fb, bb, ba]
            f = bm.faces.new(vs)
            for lp, uv in zip(f.loops, uvs): lp[uvl].uv = uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('pochette'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('pochette', me); sc.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    ob.shape_key_add(name='Basis')
    sk = ob.shape_key_add(name='ouverture')
    pin = ob.vertex_groups.new(name='pin_fente')
    for v in me.vertices:
        x, y = v.co.x, v.co.y
        h = slit_open(y)
        if h == 0 or abs(x) < 1e-4: continue
        f = max(0.0, 1 - abs(x) / (W / 2)) ** 0.8
        sk.data[v.index].co.x = x + math.copysign(h * f, x)
    side_of = {}
    for e in me.edges:
        a, b = me.vertices[e.vertices[0]], me.vertices[e.vertices[1]]
        for p_, q_ in ((a, b), (b, a)):
            if abs(p_.co.x) < 1e-4 and abs(q_.co.x) > 1e-4 and abs(p_.co.y - q_.co.y) < 1e-4:
                side_of[p_.index] = math.copysign(1, q_.co.x)
    for idx, sgn in side_of.items():
        v = me.vertices[idx]; sk.data[idx].co.x = sgn * slit_open(v.co.y)
    for v in me.vertices:
        h = slit_open(v.co.y)
        if h == 0 or v.co.y < PT + 0.8: continue
        d = abs(abs(sk.data[v.index].co.x) - h)
        w = max(0.0, 1 - d / 1.2) * smooth(PT + 0.8, PT + 3.5, v.co.y)
        if w > 0.02: pin.add([v.index], w, 'REPLACE')
    basis = me.shape_keys.key_blocks['Basis']
    for v in me.vertices:
        d = bow(v.co.y); v.co.x += d; basis.data[v.index].co.x += d; sk.data[v.index].co.x += d
    # forme de repos : fente ouverte + les deux épaisseurs à plat l'une sur l'autre (bande de ~6 mm au total,
    # comme le vrai produit). Départ : écart GAP pour glisser le téléphone, puis on rejoint la forme de repos.
    rp = ob.shape_key_add(name='repos', from_mix=False)
    for v in me.vertices:
        c = sk.data[v.index].co; z0 = basis.data[v.index].co.z
        rp.data[v.index].co = (c.x, c.y, REST_Z + (GAP_REST if z0 > 0 else 0.0) + 0.3 * (z0 - math.copysign(GAP, z0)))
    sk.value = 1.0; sk.keyframe_insert('value', frame=1); sk.value = 0.0; sk.keyframe_insert('value', frame=30)
    rp.value = 0.0; rp.keyframe_insert('value', frame=1); rp.value = 1.0; rp.keyframe_insert('value', frame=30)
    return ob

# ---------------------------------------------------------------- géométrie utilitaire
def rounded_rect(w, h, r, seg=16):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def slab(name, w, h, r, t, bevel, z0=0.0, seg=16, bevel_seg=6, coll=None):
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z0)) for x, y in rounded_rect(w, h, r, seg)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += t
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); (coll or bpy.context.scene.collection).objects.link(ob)
    if bevel:
        b = ob.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = bevel_seg; b.limit_method = 'ANGLE'
        b.angle_limit = math.radians(50); b.profile = 0.6
    for p in me.polygons: p.use_smooth = True
    return ob

def disc(name, r, t, z0, x, y, seg=128, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=t, vertices=seg, location=(x, y, z0 + t / 2))
    o = bpy.context.object; o.name = name
    if bevel:
        b = o.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = 5; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    return o

# ---------------------------------------------------------------- matériaux du téléphone (finitions réelles)
def principled(name, base, rough, metal=0.0, ior=1.5, coat=0.0, coat_rough=0.03, aniso=0.0, trans=0.0, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = tuple(base) + (1,); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['IOR'].default_value = ior
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Anisotropic'].default_value = aniso; b.inputs['Transmission Weight'].default_value = trans
    b.inputs['Specular IOR Level'].default_value = spec
    return m

def phone_materials():
    M = {}
    # cadre : titane graphite brossé (anisotrope, microrayures)
    m = principled('titane', (0.20, 0.20, 0.21), 0.24, metal=1.0, aniso=0.6); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 900; nz.inputs['Detail'].default_value = 2
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 40)
    tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.2; mr.inputs['To Max'].default_value = 0.3
    nt.links.new(nz.outputs['Fac'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    M['titane'] = m
    # dos : verre dépoli teinté graphite (mat soyeux) ; plateau photo : verre poli
    M['dos'] = principled('verre_depoli', (0.028, 0.028, 0.031), 0.42, ior=1.52, coat=0.0, spec=0.6)
    M['plateau'] = principled('verre_poli', (0.022, 0.022, 0.025), 0.06, ior=1.52, coat=1.0, coat_rough=0.02, spec=0.6)
    # bague d'objectif : métal poli ; fût intérieur noir mat ; lentille avec traitement antireflet (reflet vert/violet)
    M['bague'] = principled('bague', (0.55, 0.55, 0.57), 0.12, metal=1.0)
    M['fut'] = principled('fut', (0.008, 0.008, 0.009), 0.35, spec=0.3)
    M['saphir'] = principled('saphir', (1, 1, 1), 0.0, ior=1.77, trans=1.0)
    lm = principled('lentille', (0.01, 0.012, 0.012), 0.02, ior=1.6, coat=1.0, coat_rough=0.0)
    lm.node_tree.nodes['Principled BSDF'].inputs['Coat Tint'].default_value = (0.55, 0.85, 0.75, 1)
    M['lentille'] = lm
    M['flash'] = principled('flash', (0.92, 0.88, 0.74), 0.35, trans=0.3, spec=0.4)
    M['micro'] = principled('micro', (0.003, 0.003, 0.003), 0.8)
    M['ecran'] = principled('ecran', (0.004, 0.004, 0.005), 0.02, ior=1.52, coat=1.0)
    return M

def build_phone(sc):
    """téléphone générique sans marque, dos vers le haut (bloc photo en haut à gauche)"""
    M = phone_materials(); parts = []
    frame = slab('cadre', PH_W, PH_H, PH_R, PH_T, 0.055, seg=24, bevel_seg=8); frame.data.materials.append(M['titane']); parts.append(frame)
    back = slab('dos', PH_W - 0.09, PH_H - 0.09, PH_R - 0.045, 0.012, 0.004, z0=PH_T - 0.004, seg=24); back.data.materials.append(M['dos']); parts.append(back)
    front = slab('ecran', PH_W - 0.09, PH_H - 0.09, PH_R - 0.045, 0.012, 0.004, z0=-0.008, seg=24); front.data.materials.append(M['ecran']); parts.append(front)
    zt = PH_T + 0.008
    plate = slab('plateau', 3.24, 3.24, 0.78, 0.11, 0.035, z0=zt - 0.01, seg=20); plate.location = (CAM_CX, CAM_CY, 0)
    plate.data.materials.append(M['plateau']); parts.append(plate)
    zp = zt + 0.10
    for k, (lx, ly) in enumerate(((CAM_CX - 0.74, CAM_CY + 0.74), (CAM_CX + 0.74, CAM_CY - 0.74))):
        ring = disc(f'bague{k}', 0.60, 0.16, zp, lx, ly, bevel=0.03); ring.data.materials.append(M['bague']); parts.append(ring)
        barrel = disc(f'fut{k}', 0.53, 0.165, zp + 0.005, lx, ly); barrel.data.materials.append(M['fut']); parts.append(barrel)
        glass = disc(f'saphir{k}', 0.53, 0.02, zp + 0.15, lx, ly, bevel=0.006); glass.data.materials.append(M['saphir']); parts.append(glass)
        for j, (rr, dz) in enumerate(((0.36, 0.11), (0.24, 0.07))):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=rr, segments=96, ring_count=48, location=(lx, ly, zp + dz))
            e = bpy.context.object; e.name = f'lentille{k}{j}'; e.scale.z = 0.28; e.data.materials.append(M['lentille'])
            for p in e.data.polygons: p.use_smooth = True
            parts.append(e)
    fl = disc('flash', 0.19, 0.03, zp - 0.005, CAM_CX + 0.78, CAM_CY + 0.78, bevel=0.01); fl.data.materials.append(M['flash']); parts.append(fl)
    mic = disc('micro', 0.045, 0.01, zp - 0.008, CAM_CX + 0.05, CAM_CY + 0.05); mic.data.materials.append(M['micro']); parts.append(mic)
    # boutons latéraux (volume à gauche, marche/arrêt à droite)
    for nm, x, y, h in (('volume_haut', -PH_W / 2 - 0.03, 3.4, 1.05), ('volume_bas', -PH_W / 2 - 0.03, 2.0, 1.05),
                        ('action', -PH_W / 2 - 0.03, 4.9, 0.55), ('marche', PH_W / 2 + 0.03, 3.0, 1.6)):
        bt = slab(nm, 0.09, h, 0.04, 0.32, 0.02, z0=PH_T / 2 - 0.16, seg=6); bt.location = (x, y, 0)
        bt.data.materials.append(M['titane']); parts.append(bt)
    root = bpy.data.objects.new('telephone', None); sc.collection.objects.link(root)
    for o in parts: o.parent = root
    root.location = (PHONE_X + bow(PT - PH_H / 2), PT - PH_H / 2, PHONE_Z)
    return root

# ---------------------------------------------------------------- matière tricot V2
def img_node(nt, name, colorspace):
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(TX, name), check_existing=True)
    t.image.colorspace_settings.name = colorspace; t.interpolation = 'Cubic'; t.extension = 'REPEAT'
    return t

def knit_material():
    m = bpy.data.materials.new('tricot_v2'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    b = N['Principled BSDF']; out = N['Material Output']
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    hgt = img_node(nt, 'knit_v2_height.exr', 'Non-Color'); alb = img_node(nt, 'knit_v2_albedo.png', 'sRGB')
    for t in (hgt, alb): Lk(uv.outputs['UV'], t.inputs['Vector'])
    # couleur = teinte du coloris x modulation du fil (cuite) x très légère variation de teinture à grande échelle
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 0.08; big.inputs['Detail'].default_value = 2
    tc = N.new('ShaderNodeTexCoord'); Lk(tc.outputs['Object'], big.inputs['Vector'])
    bv = N.new('ShaderNodeMapRange'); bv.inputs['To Min'].default_value = 0.965; bv.inputs['To Max'].default_value = 1.035; Lk(big.outputs['Fac'], bv.inputs['Value'])
    k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = KJ['albedo_scale']
    sep = N.new('ShaderNodeSeparateColor'); Lk(alb.outputs['Color'], sep.inputs['Color']); Lk(sep.outputs['Red'], k.inputs[0])
    k2 = N.new('ShaderNodeMath'); k2.operation = 'MULTIPLY'; Lk(k.outputs[0], k2.inputs[0]); Lk(bv.outputs['Result'], k2.inputs[1])
    col = N.new('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1
    col.inputs['A'].default_value = TINT + (1,)
    cv = N.new('ShaderNodeCombineColor'); [Lk(k2.outputs[0], cv.inputs[i]) for i in range(3)]
    Lk(cv.outputs[0], col.inputs['B']); Lk(col.outputs['Result'], b.inputs['Base Color'])
    # mêmes réglages optiques que la matière V2 validée
    b.inputs['Roughness'].default_value = 0.85
    b.inputs['Sheen Weight'].default_value = 0.6; b.inputs['Sheen Roughness'].default_value = 0.4
    b.inputs['Sheen Tint'].default_value = tuple(min(1, 0.35 + 0.65 * x / max(TINT)) for x in TINT) + (1,)
    b.inputs['Subsurface Weight'].default_value = 0.35
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.3, 0.4); b.inputs['Subsurface Scale'].default_value = 0.012
    b.inputs['Specular IOR Level'].default_value = 0.25
    # relief réel des fils : déplacement vers l'extérieur (la surface simulée = face intérieure du tricot)
    sh = N.new('ShaderNodeSeparateColor'); Lk(hgt.outputs['Color'], sh.inputs['Color'])
    ra = N.new('ShaderNodeAttribute'); ra.attribute_name = 'relief'
    hm = N.new('ShaderNodeMath'); hm.operation = 'MULTIPLY'; Lk(sh.outputs['Red'], hm.inputs[0])
    if USE_V1: hm.inputs[1].default_value = 1.0
    else: Lk(ra.outputs['Fac'], hm.inputs[1])
    dsp = N.new('ShaderNodeDisplacement'); dsp.inputs['Midlevel'].default_value = 0.0; dsp.inputs['Scale'].default_value = RELIEF
    Lk(hm.outputs[0], dsp.inputs['Height']); Lk(dsp.outputs['Displacement'], out.inputs['Displacement'])
    m.cycles.displacement_method = 'BOTH'
    return m

def fibre_material():
    hm = bpy.data.materials.new('fibres'); hm.use_nodes = True; N = hm.node_tree.nodes; Lk = hm.node_tree.links.new
    N.remove(N['Principled BSDF'])
    hb = N.new('ShaderNodeBsdfHairPrincipled'); hb.parametrization = 'COLOR'
    info = N.new('ShaderNodeHairInfo')
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = TINT + (1,)
    mix.inputs['B'].default_value = tuple(min(1, x * 1.15) for x in TINT) + (1,)
    Lk(info.outputs['Random'], mix.inputs['Factor']); Lk(mix.outputs['Result'], hb.inputs['Color'])
    hb.inputs['Roughness'].default_value = 0.5; hb.inputs['Radial Roughness'].default_value = 0.9; hb.inputs['Coat'].default_value = 0.0
    Lk(hb.outputs[0], N['Material Output'].inputs['Surface'])
    return hm

FIB_MAT = []
def add_fuzz(sc, pouch, count):
    """duvet de coton : émis depuis une coque posée sur le sommet des fils, seulement là où il y a du fil"""
    me = pouch.data.copy(); em = bpy.data.objects.new('duvet_' + pouch.name, me); sc.collection.objects.link(em)
    em.parent = pouch                       # même repère que la pochette
    if not FIB_MAT: FIB_MAT.append(fibre_material())     # un seul matériau de fibres pour tous les émetteurs
    me.materials.clear(); me.materials.append(FIB_MAT[0])
    # la coque suit le relief réel (attribut 'relief') : pas de fibres qui flottent au-dessus des bords de la fente
    rel = [d.value for d in me.attributes['relief'].data]
    g_d = em.vertex_groups.new(name='coque'); g_n = em.vertex_groups.new(name='densite')
    for i, r in enumerate(rel):
        g_d.add([i], r, 'REPLACE'); g_n.add([i], min(1.0, r * 2.5), 'REPLACE')
    dp = em.modifiers.new('sommet_fils', 'DISPLACE'); dp.strength = RELIEF * 0.72; dp.mid_level = 0.0
    dp.vertex_group = 'coque'
    tex = bpy.data.textures.new('densite', 'IMAGE'); tex.image = bpy.data.images.load(os.path.join(TX, 'knit_v2_height.exr'), check_existing=True)
    tex.use_color_ramp = True; cr = tex.color_ramp; cr.elements[0].position = 0.55; cr.elements[1].position = 0.8
    em.modifiers.new('fibres', 'PARTICLE_SYSTEM'); ps = em.particle_systems[-1]; ps.seed = 5; p = ps.settings
    p.type = 'HAIR'; p.count = count; p.use_advanced_hair = True; p.emit_from = 'FACE'; p.distribution = 'RAND'
    p.use_modifier_stack = True; p.hair_length = 1.0
    p.normal_factor = 0.009; p.factor_random = 0.014; p.tangent_factor = 0.004; p.tangent_phase = 0.25
    p.child_type = 'INTERPOLATED'; p.child_percent = 3; p.rendered_child_count = 3; p.child_length = 0.75; p.child_length_threshold = 0.5
    p.child_radius = 0.03
    p.roughness_1 = 0.004; p.roughness_1_size = 0.2; p.roughness_endpoint = 0.005; p.roughness_end_shape = 0.6
    p.kink = 'CURL'; p.kink_amplitude = 0.0012; p.kink_frequency = 2.0
    p.root_radius = 1.0; p.tip_radius = 0.25; p.radius_scale = 0.0007; p.use_close_tip = True
    p.material = 1; p.render_step = 3; p.display_step = 2
    ps.vertex_group_density = 'densite'
    em.show_instancer_for_render = False      # la coque émettrice ne se rend pas, seulement les fibres
    sl = p.texture_slots.add(); sl.texture = tex; sl.texture_coords = 'UV'; sl.uv_layer = 'UVMap'
    sl.use_map_time = False; sl.use_map_density = True; sl.density_factor = 1.0
    return em

def slit_cords(sc, pouch, mat, r=0.15, na=14, sub=3):
    """bord fini de la fente (lisière roulée, ~3 mm) : un cordon tricoté suit chaque bord libre simulé (avant et dos).
    Sa colonne de mailles court le long du bord, comme sur le vrai produit."""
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
        for _ in range(2):   # lissage léger du bruit de simulation
            P = [P[k] * 0.5 + (P[k - 1] + P[(k + 1) % n]) * 0.25 for k in range(n)]
        # Catmull-Rom fermé
        Q, NQ, IQ = [], [], []
        for k in range(n):
            p0, p1, p2, p3 = P[k - 1], P[k], P[(k + 1) % n], P[(k + 2) % n]
            for t in [m / sub for m in range(sub)]:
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
            if bb.dot(IQ[k]) < 0: bb = -bb                     # bb pointe vers le tissu
            c = Q[k] + nn * (r * 0.8) + bb * (r * 0.3)
            ring = []
            for a in range(na):
                th = 2 * math.pi * a / na
                v = bm.verts.new(c + r * (math.cos(th) * bb + math.sin(th) * nn)); v[rl] = 0.35; ring.append(v)
            rings.append(ring)
            if k: acc += (Q[k] - Q[k - 1]).length
            vacc.append(acc)
        total = acc + (Q[0] - Q[-1]).length
        circ = 2 * math.pi * r / TW
        for k in range(m_):
            k2 = (k + 1) % m_; v0, v1 = vacc[k] / TH, (vacc[k2] if k2 else total) / TH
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
        sub_ = ob.modifiers.new('sub', 'SUBSURF'); sub_.levels = 1
        ob.cycles.use_adaptive_subdivision = True; ob.cycles.dicing_rate = 1.0
        obs.append(ob)
    print('cordons', len(obs), [len(l) for l in loops], flush=True)
    return obs

# ---------------------------------------------------------------- simulation
def simulate():
    sc = reset()
    tube = build_tube(sc)
    # collisionneur : le téléphone nu + bloc photo, qui grandissent entre les deux épaisseurs (on glisse le téléphone)
    col = slab('collision_tel', PH_W, PH_H, PH_R, PH_T, 0.0, seg=8)
    bump = slab('collision_photo', 3.24, 3.24, 0.78, 0.42, 0.0, z0=PH_T - 0.05, seg=8)
    for v in bump.data.vertices: v.co.x += CAM_CX; v.co.y += CAM_CY
    for o in (col, bump):
        o.hide_render = True
        o.location = (PHONE_X + bow(PT - PH_H / 2), PT - PH_H / 2, PHONE_Z)
        o.scale = (0.72, 0.97, 0.03); o.keyframe_insert('scale', frame=1)
        o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=40)
        o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = 0.03; o.collision.cloth_friction = 4
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, TABLE_Z)); table = bpy.context.object; table.name = 'table_col'
    table.modifiers.new('col', 'COLLISION'); table.collision.thickness_outer = 0.02; table.collision.cloth_friction = 12
    cl = tube.modifiers.new('tissu', 'CLOTH'); s = cl.settings
    s.quality = 12; s.mass = 0.05; s.air_damping = 1.5
    s.tension_stiffness = 6; s.compression_stiffness = 4; s.shear_stiffness = 3; s.bending_stiffness = 0.09
    s.tension_damping = 8; s.compression_damping = 8; s.bending_damping = 0.5
    s.vertex_group_mass = 'pin_fente'; s.pin_stiffness = 0.6
    s.rest_shape_key = tube.data.shape_keys.key_blocks['repos']
    cc = cl.collision_settings; cc.collision_quality = 5; cc.distance_min = 0.03
    cc.use_self_collision = True; cc.self_distance_min = 0.022; cc.self_friction = 8
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = FRAMES
    sc.frame_start, sc.frame_end = 1, FRAMES
    for f in range(1, FRAMES + 1):
        sc.frame_set(f)
        if f % 10 == 0: print('sim frame', f, flush=True)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tube.evaluated_get(dg))
    sim = bpy.data.objects.new('pochette_sim', me); sc.collection.objects.link(sim)
    for p in me.polygons: p.use_smooth = True
    for o in list(sc.objects):
        if o.name != 'pochette_sim': bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'pochette_v2.blend'))
    print('SIM_SAVED', flush=True)

# ---------------------------------------------------------------- studio
def area(sc, name, loc, size, energy, color=(1, 1, 1), target=(0, 0, 0), sy=None, spread=180):
    ld = bpy.data.lights.new(name, 'AREA'); ld.size = size; ld.energy = energy; ld.color = color
    ld.spread = math.radians(spread)
    if sy: ld.shape = 'RECTANGLE'; ld.size_y = sy
    lo = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo); lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo

def studio(sc):
    # fond papier crème (comme la charte Knitly), grain de papier très fin
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, FLOOR_Z)); fl = bpy.context.object; fl.name = 'fond'
    m = bpy.data.materials.new('papier'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.72, 0.68, 0.62, 1); b.inputs['Roughness'].default_value = 0.92
    b.inputs['Specular IOR Level'].default_value = 0.3
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 6
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.025; bp.inputs['Distance'].default_value = 0.01
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    fl.data.materials.append(m)
    # boîte à lumière principale (haut gauche), grand réflecteur (droite), bande de contre-jour (arrière), plafond diffus
    if os.environ.get('LUMIERE', 'B') == 'A':      # très diffus (premiers essais)
        area(sc, 'boite_principale', (-70, 35, 95), 110, 160000, (1.0, 0.975, 0.95), sy=80, target=(0, -2, 0))
        area(sc, 'reflecteur', (85, -55, 45), 140, 20000, (0.97, 0.98, 1.0), target=(0, 0, 0))
        area(sc, 'contre_jour', (25, 95, 30), 18, 22000, (1.0, 0.96, 0.92), sy=130, target=(0, -5, 0), spread=60)
        area(sc, 'plafond', (0, -10, 260), 300, 30000, (1, 1, 1))
    else:   # B : boîte à lumière plus proche et plus rasante (modelé des côtes, ombre douce mais lisible)
        area(sc, 'boite_principale', (-55, 25, 55), 70, 66000, (1.0, 0.972, 0.94), sy=50, target=(0, -3, 0))
        area(sc, 'reflecteur', (80, -50, 40), 120, 14000, (0.96, 0.98, 1.0), target=(0, 0, 0))
        area(sc, 'contre_jour', (25, 95, 30), 18, 20000, (1.0, 0.96, 0.92), sy=130, target=(0, -5, 0), spread=60)
        area(sc, 'plafond', (0, -10, 260), 300, 20000, (1, 1, 1))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.92, 0.9, 0.87, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.15

def render_scene():
    blend = os.path.join(OUT, 'pochette_sim.blend' if USE_V1 else 'pochette_v2.blend')
    bpy.ops.wm.open_mainfile(filepath=blend)
    sc = bpy.context.scene
    pouch = bpy.data.objects['pochette_sim']
    if USE_V1:   # UV de l'étape 1 (1 unité = 1,45 cm) -> unités de tuile V2
        for l in pouch.data.uv_layers[0].data: l.uv = (l.uv[0] * 1.45 / TW, l.uv[1] * 1.45 / TH)
    pouch.data.materials.clear(); pouch.data.materials.append(knit_material())
    sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.subdivision_type = 'CATMULL_CLARK'; sub.levels = 1
    pouch.cycles.use_adaptive_subdivision = True; pouch.cycles.dicing_rate = 1.0
    phone = build_phone(sc)
    if USE_V1: phone.location.z = -GAP + 0.08 + (1.0 - PH_T) * 0.5
    cords = [] if USE_V1 else slit_cords(sc, pouch, pouch.data.materials[0])
    studio(sc)
    root = bpy.data.objects.new('groupe', None); sc.collection.objects.link(root)
    for o in [pouch, phone] + cords: o.parent = root
    if FIB:
        add_fuzz(sc, pouch, FIB)
        a0 = sum(p.area for p in pouch.data.polygons)
        for c in cords:                     # le cordon de lisière a le même duvet que le reste du tricot
            add_fuzz(sc, c, int(FIB * sum(p.area for p in c.data.polygons) / a0))
    root.rotation_euler = (0, 0, math.radians(-36 if SHOT == 'hero' else -56))
    cxy = Vector((0, -L / 2, 0)); cxy.rotate(root.rotation_euler); root.location = -cxy
    bpy.context.view_layer.update()
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    camd.dof.use_dof = True; camd.sensor_width = 36
    def look(loc, tgt):
        cam.location = loc; cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        camd.dof.focus_distance = (Vector(tgt) - Vector(loc)).length
    if SHOT == 'hero':
        camd.lens = 85; look(Vector((8, -70, 76)), Vector((0, 0.5, 0))); camd.dof.aperture_fstop = 11
    else:
        yc = PT - PH_H / 2 + CAM_CY
        tgt = root.matrix_world @ Vector((bow(yc) - 0.3, yc + 0.3, 0.8))   # bloc photo dans le V
        camd.lens = 100; look(tgt + Vector((8, -20, 22)), tgt); camd.dof.aperture_fstop = 5.6
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 1.25)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
    sc.cycles.feature_set = 'EXPERIMENTAL'; sc.cycles.dicing_rate = 1.0; sc.cycles.max_subdivisions = 12
    sc.cycles.offscreen_dicing_scale = 8
    sc.cycles.use_denoising = False; sc.cycles.max_bounces = 10; sc.cycles.sample_clamp_indirect = 6
    sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 6
    sc.render.hair_type = 'STRIP'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.0'))
    sys.path.insert(0, D); import oidn_util as O
    tag = 'v2_' + SHOT
    paths = O.setup_passes(sc, OUT, tag)
    sc.render.filepath = os.path.join(OUT, f'_{tag}_brut.png')
    import time; t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
    e = sc.view_settings.exposure
    looks = [(f'_ev{d:+.1f}', 'AgX', 'AgX - Base Contrast', e + d) for d in (0.4, 0.8)] if os.environ.get('VARIANTES') else None
    O.denoise(sc, paths, os.path.join(OUT, os.environ.get('NOM', f'pochette_v2_{SHOT}') + '.png'), tag, looks=looks)

def phone_scene():
    """contrôle du téléphone seul (bloc photo en gros plan), même studio"""
    sc = reset(); phone = build_phone(sc); phone.location = (0, 0, FLOOR_Z + 0.008); studio(sc)
    phone.rotation_euler = (0, 0, math.radians(-30)); bpy.context.view_layer.update()
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    tgt = phone.matrix_world @ Vector((CAM_CX, CAM_CY - 1.0, 0.9))
    cam.location = tgt + Vector((6, -16, 11)); cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    camd.lens = 100; camd.sensor_width = 36; camd.dof.use_dof = True; camd.dof.focus_distance = (tgt - cam.location).length
    camd.dof.aperture_fstop = 8
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 1.25)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12; sc.cycles.sample_clamp_indirect = 6
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.0'))
    sys.path.insert(0, D); import oidn_util as O
    paths = O.setup_passes(sc, OUT, 'v2_phone'); sc.render.filepath = os.path.join(OUT, '_v2_phone_brut.png')
    bpy.ops.render.render(write_still=True)
    O.denoise(sc, paths, os.path.join(OUT, os.environ.get('NOM', 'pochette_v2_phone') + '.png'), 'v2_phone')

if __name__ == '__main__':
    if SHOT == 'sim':
        simulate()
    elif SHOT == 'phone':
        phone_scene()
    else:
        render_scene()
