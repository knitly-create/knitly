# Knitly — iPhone 18 Pro (dos) reproduit d'après les photos officielles Apple fournies (references/iphone/, non
# versionnées) et les dimensions officielles : 150,0 x 71,9 x 8,75 mm.
# Mesures relevées sur les photos (vue de dos de face + vue de face sur fond noir + vue rapprochée) :
#   - plateau photo pleine largeur, surélevé, coins concentriques aux 4 éléments d'angle (rayon ~9,8 mm)
#   - 3 objectifs : colonne gauche (x = -21,3 mm) en haut (13,6 mm du haut) et en bas (33,2 mm), le 3e au milieu
#     (x = -3,2 mm, 23,4 mm) ; bagues extérieures Ø 16,2 mm
#   - flash (Ø 6,4 mm), micro, LiDAR (Ø 6,8 mm) : colonne droite x = +22,5 mm, mêmes rangées
#   - verre dépoli de 47,5 à 146,9 mm du haut, logo centré à 91,6 mm du haut, 20,2 mm de haut
#   - boutons : Action 30,8-37,4 mm, volume 42,8-52,0 et 56,9-66,7 mm (côté gauche vu de face),
#     bouton latéral 46,6-62,6 mm (côté droit) ; bandes d'antenne à 16 et 134 mm du haut
# Repère : x à droite (vu de dos), y vers le haut du téléphone, z = 0 face écran, z = T face arrière. 1 = 1 cm.
#   blender -b -P iphone18pro.py -- dos <res> <samples>      rendu de contrôle de face (comparaison Apple)
#   blender -b -P iphone18pro.py -- bloc <res> <samples>     rendu de contrôle rapproché du bloc photo
import bpy, bmesh, math, os, sys, re
from mathutils import Vector

W, H, T = 7.19, 15.00, 0.875
R_CORNER = 1.38                       # rayon du coin (silhouette mesurée)
BACK_EDGE, FRONT_EDGE = 0.24, 0.07    # arrondis du profil unibody (dos / face écran)
PLAT_H = 0.15                         # hauteur du plateau au-dessus du dos
RING_H = 0.172                        # saillie des bagues au-dessus du plateau
def top(mm): return H / 2 - mm / 10   # distance depuis le haut (mm) -> y
LX, RX, MX = -2.13, 2.25, -0.32       # colonnes : objectifs gauche, flash/LiDAR, objectif du milieu
ROW1, ROW2, ROW3 = top(13.55), top(23.4), top(33.2)
PLAT_R = 0.98
LENSES = ((LX, ROW1, 0.43), (LX, ROW3, 0.40), (MX, ROW2, 0.34))   # (x, y, rayon de la lentille frontale)
FLASH, MIC, LIDAR = (RX, ROW1), (RX, ROW2), (RX, ROW3)

def srgb(c): return tuple((v / 255 / 12.92) if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in c)
COLORIS = {   # teinte de l'aluminium anodisé (photos Apple), du verre dépoli et du logo poli
    'bordeaux': dict(alu=srgb((118, 66, 76)), verre=srgb((84, 26, 38)), logo=srgb((132, 88, 97))),
}

# ---------------------------------------------------------------- géométrie
def rr_centers(xl, xr, yb, yt, r, seg=24):
    """contour arrondi défini par les centres de ses 4 coins (sens trigo)"""
    pts = []
    for cx, cy, a0 in ((xr, yt, 0), (xl, yt, 90), (xl, yb, 180), (xr, yb, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def rr(w, h, r, cx=0.0, cy=0.0, seg=24):
    return rr_centers(cx - w / 2 + r, cx + w / 2 - r, cy - h / 2 + r, cy + h / 2 - r, r, seg)

def link(ob, parts):
    bpy.context.scene.collection.objects.link(ob); parts.append(ob); return ob

def prism(name, outline, z0, z1, mat, parts, bev_top=0.0, bev_bot=0.0, segs=8, smooth_angle=35):
    bm = bmesh.new()
    bw = bm.edges.layers.float.get('bevel_weight_edge') or bm.edges.layers.float.new('bevel_weight_edge')
    vs = [bm.verts.new((x, y, z0)) for x, y in outline]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    top_v = {v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)}
    for v in top_v: v.co.z = z1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    wmax = max(bev_top, bev_bot, 1e-6)
    for e in bm.edges:
        a, b = e.verts
        if a in top_v and b in top_v: e[bw] = bev_top / wmax
        elif a not in top_v and b not in top_v: e[bw] = bev_bot / wmax
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me), parts)
    if bev_top or bev_bot:
        b = ob.modifiers.new('arrondi', 'BEVEL'); b.limit_method = 'WEIGHT'; b.width = wmax; b.segments = segs
        b.profile = 0.5; b.harden_normals = True; b.miter_outer = 'MITER_ARC'
    me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(smooth_angle)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    return ob

def lathe(name, prof, cx, cy, z0, mat, parts, segs=160, smooth_angle=40):
    """surface de révolution : prof = [(r, z), ...] (z relatif à z0) ; r = 0 -> pôle"""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        if r < 1e-6: rings.append([bm.verts.new((0, 0, z0 + z))])
        else: rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / segs), r * math.sin(2 * math.pi * k / segs), z0 + z)) for k in range(segs)])
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            k2 = (k + 1) % segs
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[k], b[k2]))
            elif len(b) == 1: bm.faces.new((a[k], b[0], a[k2]))
            else: bm.faces.new((a[k], b[k], b[k2], a[k2]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(smooth_angle)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat)
    ob = link(bpy.data.objects.new(name, me), parts); ob.location = (cx, cy, 0); return ob

LOGO_PATH = ("M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 "
             "1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 "
             "3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559"
             "-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052"
             "-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701")

def logo_contours(n=16):
    toks = re.findall(r'[MmCcZz]|[-+]?(?:\d+\.\d*|\.\d+|\d+)', LOGO_PATH)
    polys, cur, pos, start, cmd, i = [], [], Vector((0, 0)), Vector((0, 0)), None, 0
    while i < len(toks):
        if toks[i].isalpha(): cmd = toks[i]; i += 1
        if cmd in 'Zz':
            polys.append(cur); cur = []; pos = start.copy(); continue
        vals = [float(t) for t in toks[i:i + (2 if cmd in 'Mm' else 6)]]; i += len(vals)
        if cmd in 'Mm':
            pos = Vector(vals) if cmd == 'M' else pos + Vector(vals); start = pos.copy()
            if cur: polys.append(cur)
            cur = [pos.copy()]
        else:
            a, b, e = Vector(vals[0:2]), Vector(vals[2:4]), Vector(vals[4:6])
            if cmd == 'c': a, b, e = pos + a, pos + b, pos + e
            for k in range(1, n + 1):
                s = k / n; cur.append((1 - s) ** 3 * pos + 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s * s * b + s ** 3 * e)
            pos = e
    if cur: polys.append(cur)
    return polys

def build_logo(mat, parts, height=2.02, cy=top(91.6), z=None):
    polys = logo_contours()
    xs = [p.x for c in polys for p in c]; ys = [p.y for c in polys for p in c]
    s = height / (max(ys) - min(ys)); mx = (max(xs) + min(xs)) / 2; my = (max(ys) + min(ys)) / 2
    bm = bmesh.new()
    for c in polys:
        pts = [((p.x - mx) * s, -(p.y - my) * s + cy) for p in c]
        if (pts[0][0] - pts[-1][0]) ** 2 + (pts[0][1] - pts[-1][1]) ** 2 < 1e-10: pts = pts[:-1]
        vs = [bm.verts.new((x, y, z)) for x, y in pts]
        f = bm.faces.new(vs)
        if f.normal.z < 0: f.normal_flip()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    ext = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    for v in [g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)]: v.co.z += 0.0012
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('logo'); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    return link(bpy.data.objects.new('logo', me), parts)

# ---------------------------------------------------------------- matériaux
def _nodes(m):
    return m.node_tree, m.node_tree.nodes, m.node_tree.links.new

def principled(name, base, rough, metal=0.0, ior=1.5, coat=0.0, coat_rough=0.03, trans=0.0, spec=0.5, spec_tint=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = tuple(base) + (1,); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['IOR'].default_value = ior
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Transmission Weight'].default_value = trans; b.inputs['Specular IOR Level'].default_value = spec
    if spec_tint: b.inputs['Specular Tint'].default_value = tuple(spec_tint) + (1,)
    return m

def grain(m, scale, strength, dist=0.0006, rough_lo=None, rough_hi=None):
    """grain de microbillage / dépoli : petites alvéoles (normales) + légère variation de rugosité"""
    nt, N, Lk = _nodes(m); b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    vo = N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = scale; Lk(tc.outputs['Object'], vo.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist
    Lk(vo.outputs['Distance'], bp.inputs['Height']); Lk(bp.outputs['Normal'], b.inputs['Normal'])
    if rough_lo is not None:
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; Lk(tc.outputs['Object'], nz.inputs['Vector'])
        mr = N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = rough_lo; mr.inputs['To Max'].default_value = rough_hi
        Lk(nz.outputs['Fac'], mr.inputs['Value']); Lk(mr.outputs['Result'], b.inputs['Roughness'])
    return m

def materials(coloris='bordeaux'):
    C = COLORIS[coloris]; M = {}
    # aluminium anodisé microbillé (corps unibody, plateau, boutons) + bandes d'antenne sur les flancs
    alu = principled('alu_anodise', C['alu'], 0.34, metal=1.0)
    nt, N, Lk = _nodes(alu); b = N['Principled BSDF']; out = N['Material Output']
    ant = N.new('ShaderNodeBsdfPrincipled'); ant.inputs['Base Color'].default_value = tuple(v * 0.8 for v in C['alu']) + (1,)
    ant.inputs['Roughness'].default_value = 0.5; ant.inputs['Specular IOR Level'].default_value = 0.4
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); Lk(tc.outputs['Object'], sep.inputs['Vector'])
    geo = N.new('ShaderNodeNewGeometry'); sn = N.new('ShaderNodeSeparateXYZ'); Lk(geo.outputs['Normal'], sn.inputs['Vector'])
    def band(y0):
        d = N.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; d.inputs[1].default_value = y0; Lk(sep.outputs['Y'], d.inputs[0])
        a = N.new('ShaderNodeMath'); a.operation = 'ABSOLUTE'; Lk(d.outputs[0], a.inputs[0])
        lt = N.new('ShaderNodeMath'); lt.operation = 'LESS_THAN'; lt.inputs[1].default_value = 0.045; Lk(a.outputs[0], lt.inputs[0])
        return lt
    b1, b2 = band(top(16.0)), band(top(134.0))
    mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'; Lk(b1.outputs[0], mx.inputs[0]); Lk(b2.outputs[0], mx.inputs[1])
    an = N.new('ShaderNodeMath'); an.operation = 'ABSOLUTE'; Lk(sn.outputs['Z'], an.inputs[0])
    side = N.new('ShaderNodeMath'); side.operation = 'LESS_THAN'; side.inputs[1].default_value = 0.75; Lk(an.outputs[0], side.inputs[0])
    msk = N.new('ShaderNodeMath'); msk.operation = 'MULTIPLY'; Lk(mx.outputs[0], msk.inputs[0]); Lk(side.outputs[0], msk.inputs[1])
    mix = N.new('ShaderNodeMixShader'); Lk(msk.outputs[0], mix.inputs['Fac']); Lk(b.outputs[0], mix.inputs[1]); Lk(ant.outputs[0], mix.inputs[2])
    Lk(mix.outputs[0], out.inputs['Surface'])
    M['alu'] = alu
    # bagues d'objectif : même aluminium, poli diamant (arêtes brillantes)
    M['bague'] = principled('alu_poli', C['alu'], 0.22, metal=1.0)
    # verre dépoli (Ceramic Shield mat) teinté dans la masse + logo poli
    M['verre'] = principled('verre_depoli', C['verre'], 0.5, ior=1.52, spec=0.25)
    M['logo'] = principled('logo_poli', C['logo'], 0.3, metal=0.65, ior=1.52, spec=0.7)
    # optique : lunette noire, verre saphir traité antireflet, lentille frontale (reflets violets/verts), fût rainuré
    M['lunette'] = principled('lunette_noire', (0.006, 0.006, 0.007), 0.32, spec=0.4)
    M['saphir'] = principled('saphir', (1, 1, 1), 0.0, ior=1.77, trans=1.0, spec=0.35, spec_tint=(0.75, 0.7, 1.0))
    M['lentille'] = principled('lentille', (0.002, 0.002, 0.003), 0.03, ior=1.8, spec=0.35, spec_tint=(0.45, 0.42, 1.0))
    M['retenue'] = principled('bague_retenue', (0.07, 0.07, 0.075), 0.28, metal=0.8)
    fut = principled('fut_rainure', (0.004, 0.004, 0.005), 0.4, spec=0.3); nt, N, Lk = _nodes(fut)
    tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 60
    Lk(tc.outputs['Object'], wv.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.12; Lk(wv.outputs['Fac'], bp.inputs['Height'])
    Lk(bp.outputs['Normal'], N['Principled BSDF'].inputs['Normal']); M['fut'] = fut
    # flash : anneau inox poli + diffuseur à lentille de Fresnel (anneaux concentriques)
    M['inox'] = principled('inox_poli', (0.86, 0.86, 0.88), 0.16, metal=1.0)
    fl = principled('diffuseur', (0.95, 0.91, 0.78), 0.18, trans=0.35, spec=0.5); nt, N, Lk = _nodes(fl)
    tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 3.2
    Lk(tc.outputs['Object'], wv.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; Lk(wv.outputs['Fac'], bp.inputs['Height'])
    Lk(bp.outputs['Normal'], N['Principled BSDF'].inputs['Normal']); M['diffuseur'] = fl
    M['lidar'] = principled('lidar', (0.002, 0.002, 0.003), 0.03, ior=1.6, coat=1.0, spec=0.5, spec_tint=(0.7, 0.55, 1.0))
    M['trou'] = principled('trou', (0.0, 0.0, 0.0), 0.9, spec=0.0)
    M['ecran'] = principled('ecran', (0.003, 0.003, 0.004), 0.02, ior=1.52, coat=1.0)
    return M

# ---------------------------------------------------------------- assemblage
def build_iphone(sc=None, coloris='bordeaux', name='iphone18pro'):
    M = materials(coloris); parts = []
    zb = T                                  # face arrière
    corps = prism('corps', rr(W, H, R_CORNER, seg=40), 0.0, T, M['alu'], parts, bev_top=BACK_EDGE, bev_bot=FRONT_EDGE, segs=12)
    prism('ecran', rr(W - 0.10, H - 0.10, R_CORNER - 0.05, seg=40), -0.012, 0.004, M['ecran'], parts, bev_bot=0.02, segs=4)
    # plateau photo : coins concentriques aux objectifs / flash / LiDAR
    plateau = prism('plateau', rr_centers(LX, RX, ROW3, ROW1, PLAT_R, seg=32), zb - 0.03, zb + PLAT_H, M['alu'], parts, bev_top=0.055, segs=10)
    zp = zb + PLAT_H
    # verre dépoli + logo poli
    prism('verre', rr(6.38, 9.83, 0.55, cx=0.03, cy=(top(47.5) + top(146.9)) / 2, seg=20), zb - 0.01, zb + 0.0015, M['verre'], parts, bev_top=0.006, segs=3)
    build_logo(M['logo'], parts, z=zb + 0.0016)
    # objectifs : puits percé dans le plateau (et le corps), bague anodisée, verre saphir, fût étagé, lentille frontale
    bm = bmesh.new()
    for x, y, _ in LENSES:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=160, radius1=0.70, radius2=0.70, depth=0.46,
                              matrix=__import__('mathutils').Matrix.Translation((x, y, zp - 0.17)))
    me = bpy.data.meshes.new('decoupe_objectifs'); bm.to_mesh(me); bm.free()
    cut = link(bpy.data.objects.new('decoupe_objectifs', me), parts); cut.hide_render = True; cut.display_type = 'WIRE'
    for ob in (corps, plateau):
        bo = ob.modifiers.new('puits', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = cut
    for k, (x, y, re_) in enumerate(LENSES):
        lathe(f'bague{k}', [(0.700, 0.10), (0.700, 0.150), (0.712, 0.166), (0.728, RING_H), (0.782, RING_H), (0.800, 0.164),
                             (0.810, 0.148), (0.810, -0.02)], x, y, zp, M['bague'], parts)
        lathe(f'puits{k}', [(0.698, 0.10), (0.698, -0.39), (0.0, -0.39)], x, y, zp, M['lunette'], parts)
        lathe(f'saphir{k}', [(0.0, 0.135), (0.692, 0.135), (0.698, 0.129), (0.698, 0.119), (0.0, 0.119)], x, y, zp, M['saphir'], parts)
        lathe(f'fut{k}', [(0.697, 0.112), (0.600, 0.112), (0.600, 0.070), (0.560, 0.060), (0.560, 0.000)], x, y, zp, M['fut'], parts)
        lathe(f'retenue{k}', [(0.560, 0.000), (0.535, -0.004), (0.500, -0.012)], x, y, zp, M['retenue'], parts)
        lathe(f'fut_bas{k}', [(0.500, -0.012), (0.500, -0.110), (re_ + 0.03, -0.118), (re_ + 0.002, -0.120)], x, y, zp, M['fut'], parts)
        rc = 0.8; h = rc - math.sqrt(rc * rc - re_ * re_)
        dome = [(re_ * (1 - i / 16), -0.120 + (math.sqrt(rc * rc - (re_ * (1 - i / 16)) ** 2) - (rc - h))) for i in range(17)]
        lathe(f'lentille{k}', dome, x, y, zp, M['lentille'], parts)
    # flash, micro, LiDAR
    x, y = FLASH
    lathe('flash_anneau', [(0.212, 0.004), (0.215, 0.018), (0.232, 0.029), (0.296, 0.031), (0.320, 0.021), (0.332, -0.01)], x, y, zp, M['inox'], parts)
    lathe('flash_diffuseur', [(0.0, 0.012), (0.213, 0.009), (0.213, -0.005), (0.0, -0.005)], x, y, zp, M['diffuseur'], parts)
    x, y = MIC
    lathe('micro', [(0.0, 0.0006), (0.034, 0.0006), (0.036, -0.01)], x, y, zp, M['trou'], parts, segs=32)
    x, y = LIDAR
    lathe('lidar', [(0.0, 0.004), (0.330, 0.004), (0.343, 0.0), (0.345, -0.01)], x, y, zp, M['lidar'], parts)
    # boutons (vue de dos : côté x > 0 = côté gauche de l'iPhone vu de face)
    for nm, sgn, a, b in (('action', 1, 30.8, 37.4), ('volume_haut', 1, 42.8, 52.0), ('volume_bas', 1, 56.9, 66.7),
                          ('bouton_lateral', -1, 46.6, 62.6)):
        ln, hz = (b - a) / 10, 0.21
        ob = prism(nm, rr(ln, hz, hz / 2 - 0.001, seg=12), 0.0, 0.05, M['alu'], parts, bev_top=0.02, segs=4)
        from mathutils import Matrix
        ob.rotation_euler = Matrix(((0, 0, sgn), (1, 0, 0), (0, sgn, 0))).to_euler()   # x -> y, y -> ±z, z -> ±x
        ob.location = (sgn * (W / 2 - 0.022), (top(a) + top(b)) / 2, T * 0.46)
    root = bpy.data.objects.new(name, None); (sc or bpy.context.scene).collection.objects.link(root)
    for o in parts: o.parent = root
    return root

# collisionneurs simplifiés pour la simulation du tissu (même repère)
COLLIDE = dict(plateau=(LX, RX, ROW3, ROW1, PLAT_R, PLAT_H), lenses=[(x, y) for x, y, _ in LENSES], ring_r=0.81, ring_h=RING_H)

# ---------------------------------------------------------------- rendus de contrôle (fond noir, comme les photos Apple)
if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    VUE = argv[0] if argv else 'dos'; RES = int(argv[1]) if len(argv) > 1 else 600; SPP = int(argv[2]) if len(argv) > 2 else 64
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    root = build_iphone(sc)
    w = bpy.data.worlds.new('noir'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    def area(nm, loc, size, energy, tgt=(0, 0, 0), sy=None, col=(1, 1, 1), forme='RECTANGLE'):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.size = size; ld.energy = energy; ld.color = col
        if sy: ld.shape = forme; ld.size_y = sy
        lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lo.location = loc
        lo.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if VUE == 'dos':   # boîte à lumière haute (dégradé du haut vers le bas comme sur les photos Apple), bandes latérales
        area('haut', (0, 22, 30), 26, 9000, tgt=(0, 2, 0), sy=10)
        area('bande_g', (-25, 6, 8), 4, 1600, tgt=(0, 3, 0.5), sy=30)
        area('bande_d', (25, 6, 8), 4, 1200, tgt=(0, 3, 0.5), sy=30)
        area('bas', (0, -30, 10), 20, 500, tgt=(0, -2, 0))
    else:              # vue rapprochée (photo Apple prise depuis le haut du téléphone, tête vers le haut de l'image)
        c = Vector((0.06, top(23.4), T + PLAT_H))
        area('zenith', c + Vector((0, -7, 26)), 16, 4500, tgt=c, sy=10, forme='ELLIPSE')
        area('ligne_haute', c + Vector((0, 6, 30)), 30, 1800, tgt=c, sy=2.0)
        area('flanc_g', c + Vector((-24, 2, 8)), 3, 900, tgt=c, sy=20)
        area('flanc_d', c + Vector((24, 2, 8)), 3, 700, tgt=c, sy=20)
        area('arriere', c + Vector((0, 22, -14)), 30, 1500, tgt=c + Vector((0, 6, 0)), sy=4)
        pd = bpy.data.lights.new('point', 'POINT'); pd.shadow_soft_size = 0.25; pd.energy = 30
        po = bpy.data.objects.new('point', pd); sc.collection.objects.link(po); po.location = c + Vector((-1.0, 10, 15))
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    camd.sensor_width = 36
    if VUE == 'dos':        # comme la photo Apple de face (302 x 539)
        camd.lens = 200; cam.location = (0, 0, 120); tgt = Vector((0, 0, 0))
        sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 539 / 302)
        camd.sensor_fit = 'VERTICAL'; camd.sensor_height = 36 * 1.0
        camd.lens = 120 * 36 / (H * 1.13)
    else:                   # comme la photo Apple rapprochée du bloc photo (748 x 494)
        tgt = Vector((0.06, top(21.5), T + PLAT_H)); e = math.radians(46); d = 17.0
        cam.location = tgt + Vector((0.0, d * math.cos(e), d * math.sin(e))); camd.lens = 80
        sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 494 / 748)
        camd.dof.use_dof = True; camd.dof.focus_distance = d; camd.dof.aperture_fstop = 11
    from mathutils import Matrix
    vz = (cam.location - tgt).normalized(); up = Vector((0, 1, 0)) if VUE == 'bloc' else Vector((0, 0, 1))
    if VUE == 'dos': up = Vector((0, 1, 0))
    vy = (up - up.dot(vz) * vz).normalized(); vx = vy.cross(vz)
    cam.rotation_euler = Matrix((vx, vy, vz)).transposed().to_euler()
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 8; sc.cycles.sample_clamp_indirect = 8
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.0'))
    D = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(D, 'output'); sys.path.insert(0, D); import oidn_util as O
    tag = 'iphone_' + VUE; paths = O.setup_passes(sc, OUT, tag); sc.render.filepath = os.path.join(OUT, f'_{tag}_brut.png')
    import time; t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
    O.denoise(sc, paths, os.path.join(OUT, os.environ.get('NOM', f'iphone18pro_{VUE}') + '.png'), tag)
