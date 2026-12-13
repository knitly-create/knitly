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
LENSES = ((LX, ROW1, 0.26), (LX, ROW3, 0.22), (MX, ROW2, 0.30))   # (x, y, rayon de la lentille intérieure traitée)
FLASH, MIC, LIDAR = (RX, ROW1), (RX, ROW2), (RX, ROW3)

def srgb(c): return tuple((v / 255 / 12.92) if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in c)
COLORIS = {   # teintes relevées sur les photos Apple : aluminium anodisé, chanfrein poli des bagues, verre dépoli, logo,
              # bandes d'antenne
    'bordeaux': dict(alu=srgb((118, 66, 76)), bague=srgb((150, 92, 102)), verre=srgb((84, 26, 38)), logo=srgb((132, 88, 97)),
                     antenne=srgb((96, 54, 62))),
    'bleu': dict(alu=srgb((160, 180, 208)), bague=srgb((196, 210, 230)), verre=srgb((150, 167, 194)), logo=srgb((196, 207, 224)),
                 antenne=srgb((185, 198, 216))),
    'blanc': dict(alu=srgb((222, 222, 220)), bague=srgb((232, 232, 234)), verre=srgb((228, 228, 225)), logo=srgb((206, 206, 210)),
                  antenne=srgb((228, 228, 226))),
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

def smooth_by_angle(me, angle_deg):
    """ombrage lisse avec arêtes vives au-delà de l'angle (Blender 4.0 : auto smooth ; 4.1+ : arêtes vives)"""
    for p in me.polygons: p.use_smooth = True
    if hasattr(me, 'use_auto_smooth'): me.use_auto_smooth = True; me.auto_smooth_angle = math.radians(angle_deg)
    else: me.set_sharp_from_angle(angle=math.radians(angle_deg))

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
    smooth_by_angle(me, smooth_angle)
    me.materials.append(mat)
    return ob

def lathe(name, prof, cx, cy, z0, mat, parts, segs=160, smooth_angle=40, seg_mat=None):
    """surface de révolution : prof = [(r, z), ...] (z relatif à z0) ; r = 0 -> pôle.
    mat : un matériau ou une liste ; seg_mat : indice de matériau de chaque segment du profil"""
    bm = bmesh.new(); rings = []
    for r, z in prof:
        if r < 1e-6: rings.append([bm.verts.new((0, 0, z0 + z))])
        else: rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / segs), r * math.sin(2 * math.pi * k / segs), z0 + z)) for k in range(segs)])
    for j, (a, b) in enumerate(zip(rings, rings[1:])):
        for k in range(segs):
            k2 = (k + 1) % segs
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: f = bm.faces.new((a[0], b[k], b[k2]))
            elif len(b) == 1: f = bm.faces.new((a[k], b[0], a[k2]))
            else: f = bm.faces.new((a[k], b[k], b[k2], a[k2]))
            f.material_index = seg_mat[j] if seg_mat else 0
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-7)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    smooth_by_angle(me, smooth_angle)
    for m in (mat if isinstance(mat, (list, tuple)) else [mat]): me.materials.append(m)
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

def principled(name, base, rough, metal=0.0, ior=1.5, coat=0.0, coat_rough=0.03, trans=0.0, spec=0.5, spec_tint=None, film=None):
    """film = (épaisseur nm, IOR) : couche mince interférentielle (traitement antireflet MgF2...), Blender 4.2+"""
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    if film and 'Thin Film Thickness' in b.inputs:
        b.inputs['Thin Film Thickness'].default_value = film[0]; b.inputs['Thin Film IOR'].default_value = film[1]
        spec_tint = None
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

def circular_brush(m, aniso=0.8):
    """brossage circulaire (tangentes autour de l'axe Z de l'objet, centré sur la pièce)"""
    nt, N, Lk = _nodes(m); b = N['Principled BSDF']
    tg = N.new('ShaderNodeTangent'); tg.direction_type = 'RADIAL'; tg.axis = 'Z'
    b.inputs['Anisotropic'].default_value = aniso; Lk(tg.outputs['Tangent'], b.inputs['Tangent'])
    return m

def materials(coloris='bordeaux'):
    C = COLORIS[coloris]; M = {}
    # aluminium anodisé microbillé (corps unibody, plateau, boutons) : satiné, sans brillance excessive
    alu = principled('alu_anodise_' + coloris, C['alu'], 0.40, metal=1.0)
    nt, N, Lk = _nodes(alu); b = N['Principled BSDF']; out = N['Material Output']
    # bandes d'antenne : matériau composite (non métallique) sur les flancs
    ant = N.new('ShaderNodeBsdfPrincipled'); ant.inputs['Base Color'].default_value = tuple(C['antenne']) + (1,)
    ant.inputs['Roughness'].default_value = 0.45; ant.inputs['Specular IOR Level'].default_value = 0.4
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
    # bagues d'objectif : flanc anodisé satiné + chanfrein poli diamant (le liseré brillant des photos Apple)
    M['bague_satin'] = principled('bague_satin_' + coloris, C['alu'], 0.32, metal=1.0)
    M['bague_polie'] = circular_brush(principled('bague_polie_' + coloris, C['bague'], 0.07, metal=1.0), 0.5)
    # verre dépoli teinté dans la masse : diffusion colorée sous un reflet de verre doux
    M['verre'] = principled('verre_depoli_' + coloris, C['verre'], 0.30, ior=1.52, spec=0.5)
    M['joint'] = principled('joint', tuple(v * 0.35 for v in C['alu']), 0.5)
    M['logo'] = principled('logo_poli_' + coloris, C['logo'], 0.16, metal=0.8, ior=1.52, spec=0.7)
    # épaisseurs de couche mince calculées (MgF2 n=1,38, incidence normale) : 100 nm sur saphir = reflet violet très faible,
    # 120 nm = bleu, 300 nm sur verre n=1,9 = violet pourpre, 375 nm = vert (comme les reflets des photos Apple)
    # optique (plusieurs couches de verre) : lunette noire, saphir traité antireflet, lentille frontale claire,
    # fût noir mat, lentilles intérieures à traitements colorés (violet / vert ambré), diaphragme
    M['lunette'] = principled('lunette_noire', (0.008, 0.008, 0.009), 0.42, spec=0.35)
    M['puits'] = principled('puits_noir', (0.002, 0.002, 0.002), 0.8, spec=0.2)
    M['saphir'] = principled('saphir', (1, 1, 1), 0.0, ior=1.77, trans=1.0, spec=0.18, spec_tint=(0.85, 0.8, 1.0), film=(100, 1.38))
    M['frontale'] = principled('lentille_frontale', (1, 1, 1), 0.0, ior=1.7, trans=1.0, spec=0.3, spec_tint=(0.8, 1.0, 0.85), film=(120, 1.38))
    M['traitee'] = principled('lentille_traitee', (0.003, 0.003, 0.006), 0.02, ior=1.9, spec=0.75, spec_tint=(0.42, 0.38, 1.0), film=(300, 1.38))
    M['traitee2'] = principled('lentille_traitee2', (0.003, 0.004, 0.003), 0.02, ior=1.8, spec=0.9, spec_tint=(0.55, 1.0, 0.55), film=(375, 1.38))
    for k in ('frontale', 'saphir'):     # dispersion du verre (Blender 4.2+) : liserés colorés sur les arêtes
        b = M[k].node_tree.nodes['Principled BSDF']
        if 'Transmission Dispersion Scale' in b.inputs: b.inputs['Transmission Dispersion Scale'].default_value = 1.0
    M['retenue'] = principled('bague_retenue', (0.035, 0.035, 0.038), 0.35, metal=0.9)
    fut = principled('fut', (0.004, 0.004, 0.005), 0.55, spec=0.25); nt, N, Lk = _nodes(fut)
    tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = 45
    Lk(tc.outputs['Object'], wv.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.08; Lk(wv.outputs['Fac'], bp.inputs['Height'])
    Lk(bp.outputs['Normal'], N['Principled BSDF'].inputs['Normal']); M['fut'] = fut
    # flash : anneau inox poli bombé, réflecteur étagé brossé en cercles, lentille centrale laiteuse
    M['inox'] = principled('inox_poli', (0.88, 0.88, 0.90), 0.06, metal=1.0)
    M['reflecteur'] = circular_brush(principled('reflecteur_flash', (0.86, 0.86, 0.87), 0.14, metal=1.0), 0.85)
    M['diffuseur'] = principled('diffuseur', (0.62, 0.58, 0.50), 0.25, trans=0.2, coat=1.0, coat_rough=0.05, spec=0.5)
    M['joint_flash'] = principled('joint_flash', (0.05, 0.05, 0.055), 0.45, metal=0.3)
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
    plateau = prism('plateau', rr_centers(LX, RX, ROW3, ROW1, PLAT_R, seg=32), zb - 0.03, zb + PLAT_H, M['alu'], parts, bev_top=0.07, segs=10)
    zp = zb + PLAT_H
    # verre dépoli + logo poli
    gy = (top(47.5) + top(146.9)) / 2
    prism('joint_verre', rr(6.40, 9.85, 0.56, cx=0.03, cy=gy, seg=20), zb - 0.012, zb + 0.0008, M['joint'], parts)
    prism('verre', rr(6.38, 9.83, 0.55, cx=0.03, cy=gy, seg=20), zb - 0.01, zb + 0.0015, M['verre'], parts, bev_top=0.006, segs=3)
    build_logo(M['logo'], parts, z=zb + 0.0016)
    # objectifs et flash : puits percés dans le plateau (et le corps)
    from mathutils import Matrix
    bm = bmesh.new()
    for x, y, _ in LENSES:
        bmesh.ops.create_cone(bm, cap_ends=True, segments=160, radius1=0.715, radius2=0.715, depth=0.46,
                              matrix=Matrix.Translation((x, y, zp - 0.17)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=128, radius1=0.336, radius2=0.336, depth=0.2,
                          matrix=Matrix.Translation((FLASH[0], FLASH[1], zp - 0.05)))
    me = bpy.data.meshes.new('decoupe_bloc'); bm.to_mesh(me); bm.free()
    cut = link(bpy.data.objects.new('decoupe_bloc', me), parts); cut.hide_render = True; cut.display_type = 'WIRE'
    for ob in (corps, plateau):
        bo = ob.modifiers.new('puits', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.solver = 'EXACT'; bo.object = cut
    SAT, POL = 0, 1
    for k, (x, y, ri) in enumerate(LENSES):
        # bague : flanc satiné, chanfrein extérieur poli bombé, méplat satiné, petit chanfrein intérieur poli
        lathe(f'bague{k}', [(0.715, 0.090), (0.715, 0.152), (0.722, 0.164), (0.738, RING_H), (0.758, RING_H), (0.776, 0.168),
                            (0.792, 0.160), (0.803, 0.148), (0.809, 0.134), (0.811, 0.120), (0.811, -0.02)],
              x, y, zp, [M['bague_satin'], M['bague_polie']], parts, seg_mat=[SAT, POL, POL, SAT, POL, POL, POL, POL, POL, SAT])
        lathe(f'puits{k}', [(0.713, 0.09), (0.713, -0.39), (0.0, -0.39)], x, y, zp, M['puits'], parts)
        # lunette noire sous le saphir (large anneau noir des photos) puis verre saphir affleurant
        lathe(f'lunette{k}', [(0.713, 0.128), (0.640, 0.128), (0.612, 0.122), (0.600, 0.110)], x, y, zp, M['lunette'], parts)
        lathe(f'saphir{k}', [(0.0, 0.146), (0.706, 0.146), (0.713, 0.140), (0.713, 0.131), (0.0, 0.131)], x, y, zp, M['saphir'], parts)
        # bague de retenue grise, lentille frontale claire (épaisse, bombée), fût noir étagé
        lathe(f'retenue{k}', [(0.600, 0.110), (0.585, 0.104), (0.565, 0.100)], x, y, zp, M['retenue'], parts)
        ra = 0.565; sag = 0.022
        front = [(ra * (1 - i / 14), 0.098 + sag * (1 - (1 - i / 14) ** 2)) for i in range(15)]
        lathe(f'frontale{k}', [(0.0, 0.040), (ra, 0.040)] + front, x, y, zp, M['frontale'], parts)
        lathe(f'fut{k}', [(0.600, 0.100), (0.600, 0.030), (0.520, 0.020), (0.500, -0.030), (ri + 0.12, -0.045), (ri + 0.10, -0.080),
                          (ri + 0.03, -0.088), (ri + 0.01, -0.090)], x, y, zp, M['fut'], parts)
        # lentille intérieure traitée (reflet bleu-violet), anneau gris, lentille profonde (reflet vert ambré), diaphragme
        rc = ri * 2.2; h = rc - math.sqrt(rc * rc - ri * ri)
        dome = [(ri * (1 - i / 16), -0.090 + (math.sqrt(rc * rc - (ri * (1 - i / 16)) ** 2) - (rc - h))) for i in range(17)]
        lathe(f'lentille{k}', dome, x, y, zp, M['traitee'], parts)
        lathe(f'anneau_gris{k}', [(ri + 0.10, -0.045), (ri + 0.085, -0.050), (ri + 0.06, -0.052)], x, y, zp, M['retenue'], parts)
        r2 = ri * 0.55
        dome2 = [(r2 * (1 - i / 10), -0.200 + 0.03 * (1 - (1 - i / 10) ** 2)) for i in range(11)]
        lathe(f'lentille_profonde{k}', dome2, x, y, zp, M['traitee2'], parts)
    # flash (photo Apple rapprochée) : joint sombre, anneau inox bombé, réflecteur étagé, lentille centrale
    x, y = FLASH
    lathe('flash_joint', [(0.336, 0.0), (0.336, -0.06), (0.0, -0.06)], x, y, zp, M['joint_flash'], parts)
    lathe('flash_anneau', [(0.329, -0.05), (0.329, -0.004), (0.326, 0.004), (0.318, 0.010), (0.305, 0.013), (0.292, 0.013),
                           (0.282, 0.010), (0.276, 0.004)], x, y, zp, M['inox'], parts)
    lathe('flash_reflecteur', [(0.276, 0.004), (0.262, -0.004), (0.240, -0.006), (0.226, -0.013), (0.200, -0.015), (0.186, -0.022),
                               (0.160, -0.024), (0.146, -0.030), (0.122, -0.032)], x, y, zp, M['reflecteur'], parts)
    lathe('flash_lentille', [(0.0, -0.012), (0.06, -0.014), (0.10, -0.020), (0.122, -0.030), (0.122, -0.034), (0.0, -0.034)],
          x, y, zp, M['diffuseur'], parts)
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
    COL = argv[3] if len(argv) > 3 else 'bordeaux'
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    root = build_iphone(sc, coloris=COL)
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
    O.denoise(sc, paths, os.path.join(OUT, os.environ.get('NOM', f'iphone18pro_{VUE}_{COL}') + '.png'), tag)
