# Knitly — pochette tricot 40 cm, étape 1 (forme) — rendu photoréaliste.
# Blender 4.x, headless :  blender -b -P pochette_sim.py -- <shot> <res> <samples> [fuzz]
#   shot : flat (vue 3/4 à plat) | close (gros plan fente + téléphone) | sim (simulation seule)
# Unités : 1 = 1 cm. La simulation de tissu est enregistrée dans output/pochette_sim.blend.
import bpy, bmesh, math, os, sys, struct, subprocess, array
from mathutils import Vector, noise

D = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(D, 'output')
OIDN = os.environ.get('OIDN', '')
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SHOT = argv[0] if argv else 'flat'
RES = int(argv[1]) if len(argv) > 1 else 600
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
FUZZ = int(argv[3]) if len(argv) > 3 else 0
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- dimensions
W, L = 8.5, 40.0            # bande à plat
ST, SB = -4.0, -22.0        # fente : de 4 à 22 cm du haut
CASE_W, CASE_H, CASE_T = 7.45, 14.95, 1.0
PHONE_X = 0.35   # téléphone dans sa coque
PT = -17.6                  # haut du téléphone
PB = PT - CASE_H
GAP = 0.25                  # demi-écart initial entre les deux épaisseurs
TABLE_Z = -GAP - 0.07
NX, NY = 27, 141            # grille de simulation (0,33 x 0,29 cm)
C = NX // 2
FRAMES = 80

def smooth(e0, e1, v):
    t = min(1.0, max(0.0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t)

def slit_open(y):           # demi-ouverture de la fente (forme en œil)
    if y >= ST or y <= SB: return 0.0
    t = (ST - y) / (ST - SB)
    return 1.6 * math.sin(math.pi * t ** 1.9) ** 0.8

xs = [-W / 2 + W * i / (NX - 1) for i in range(NX)]
ys = [-L * j / (NY - 1) for j in range(NY)]
jt = min(range(NY), key=lambda j: abs(ys[j] - ST))
jb = min(range(NY), key=lambda j: abs(ys[j] - SB))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene

# ---------------------------------------------------------------- tissu
def build_tube(sc):
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    V = {}
    def vid(i, j, side, layer):
        if i != C or not (jt < j < jb): side = 'S'
        k = (i, j, side, layer)
        if k not in V:
            x, y = xs[i], ys[j]
            z = GAP * layer + 0.015 * noise.noise(Vector((x * 0.5, y * 0.3, layer * 4.0)))
            v = bm.verts.new((x, y, z)); V[k] = (v, (x / 1.45 + (0.31 if layer < 0 else 0), y / 1.45))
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
    for loop, outward in ((outer, True), (slit, False)):
        n = len(loop)
        for k in range(n):
            a, b = loop[k], loop[(k + 1) % n]
            va, ua = vid(a[0], a[1], a[2], 1); vb, ub = vid(b[0], b[1], b[2], 1)
            wa, _ = vid(a[0], a[1], a[2], -1); wb, _ = vid(b[0], b[1], b[2], -1)
            vs = [vb, va, wa, wb] if outward else [va, vb, wb, wa]
            uvs = [ub, ua, ua, ub] if outward else [ua, ub, ub, ua]
            f = bm.faces.new(vs)
            for lp, uv, s in zip(f.loops, uvs, (0, 0, 1, 1)): lp[uvl].uv = (uv[0] + 0.12 * s, uv[1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('pochette'); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new('pochette', me); sc.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True

    # clé de forme : la fente s'ouvre (les deux épaisseurs)
    ob.shape_key_add(name='Basis')
    sk = ob.shape_key_add(name='ouverture')
    pin = ob.vertex_groups.new(name='pin_fente')
    for v in me.vertices:
        x, y = v.co.x, v.co.y
        h = slit_open(y)
        if h == 0: continue
        f = max(0.0, 1 - abs(x) / (W / 2)) ** 0.8
        if abs(x) < 1e-4:   # bord de fente : côté selon la topologie
            continue
        sk.data[v.index].co.x = x + math.copysign(h * f, x)
    # sommets du bord de fente (x == 0) : gauche/droite d'après leurs voisins
    side_of = {}
    for e in me.edges:
        a, b = me.vertices[e.vertices[0]], me.vertices[e.vertices[1]]
        for p_, q_ in ((a, b), (b, a)):
            if abs(p_.co.x) < 1e-4 and abs(q_.co.x) > 1e-4 and abs(p_.co.y - q_.co.y) < 1e-4:
                side_of[p_.index] = math.copysign(1, q_.co.x)
    for idx, sgn in side_of.items():
        v = me.vertices[idx]; h = slit_open(v.co.y)
        sk.data[idx].co.x = sgn * h
    # épinglage doux du bord de fente, seulement au-dessus du téléphone
    for v in me.vertices:
        h = slit_open(v.co.y)
        if h == 0 or v.co.y < PT + 0.8: continue
        d = abs(abs(sk.data[v.index].co.x) - h)
        w = max(0.0, 1 - d / 1.2) * smooth(PT + 0.8, PT + 3.5, v.co.y)
        if w > 0.02: pin.add([v.index], w, 'REPLACE')
    sk.value = 0.0; sk.keyframe_insert('value', frame=1)
    sk.value = 1.0; sk.keyframe_insert('value', frame=22)
    return ob

# ---------------------------------------------------------------- téléphone (coque bleue, sans marque)
def rounded_rect(w, h, r, seg=12):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(seg + 1):
            a = math.radians(a0 + 90 * k / seg); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def slab(name, w, h, r, t, bevel, z0=0.0, seg=12):
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z0)) for x, y in rounded_rect(w, h, r, seg)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += t
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    if bevel:
        b = ob.modifiers.new('bv', 'BEVEL'); b.width = bevel; b.segments = 6; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50)
        b.harden_normals = False
    for p in me.polygons: p.use_smooth = True
    ob.data.use_auto_smooth = True if hasattr(ob.data, 'use_auto_smooth') else None
    return ob

def material(name, rgb, rough, metal=0.0, coat=0.0, ior=1.45, trans=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = tuple(rgb) + (1,); b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['IOR'].default_value = ior
    b.inputs['Transmission Weight'].default_value = trans
    return m

def build_phone(sc):
    silicone = material('silicone_bleu', (0.018, 0.06, 0.62), 0.62)
    b = silicone.node_tree.nodes['Principled BSDF']; b.inputs['Sheen Weight'].default_value = 0.25
    alu = material('alu', (0.62, 0.63, 0.66), 0.28, 1.0)
    glass = material('verre', (0.004, 0.004, 0.008), 0.03, coat=1.0)
    inner = material('optique', (0.02, 0.03, 0.06), 0.15, 0.6)
    parts = []
    body = slab('coque', CASE_W, CASE_H, 1.05, CASE_T, 0.34); body.data.materials.append(silicone); parts.append(body)
    # bloc photo : plateau arrondi (dos du téléphone vers le haut)
    cx, cy = -CASE_W / 2 + 0.55 + 1.75, CASE_H / 2 - 0.55 - 1.75
    plate = slab('bloc_photo', 3.5, 3.5, 0.85, 0.12, 0.05, z0=CASE_T - 0.02); plate.location = (cx, cy, 0)
    plate.data.materials.append(material('verre_dos', (0.03, 0.08, 0.55), 0.22, coat=0.6)); parts.append(plate)
    for (lx, ly) in ((cx - 0.78, cy + 0.78), (cx + 0.78, cy - 0.78)):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.66, depth=0.2, vertices=96, location=(lx, ly, CASE_T + 0.18))
        ring = bpy.context.object; ring.data.materials.append(alu); parts.append(ring)
        bv = ring.modifiers.new('bv', 'BEVEL'); bv.width = 0.05; bv.segments = 4
        bpy.ops.mesh.primitive_cylinder_add(radius=0.54, depth=0.02, vertices=96, location=(lx, ly, CASE_T + 0.285))
        g = bpy.context.object; g.data.materials.append(glass); parts.append(g)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.3, segments=48, ring_count=24, location=(lx, ly, CASE_T + 0.16))
        e = bpy.context.object; e.scale.z = 0.35; e.data.materials.append(inner); parts.append(e)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.04, vertices=48, location=(cx + 0.8, cy + 0.8, CASE_T + 0.12))
    fl = bpy.context.object; fl.data.materials.append(material('flash', (0.9, 0.85, 0.7), 0.2, trans=0.4)); parts.append(fl)
    for o in parts: bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        if o.type == 'MESH':
            for p in o.data.polygons: p.use_smooth = True
    root = bpy.data.objects.new('telephone', None); sc.collection.objects.link(root)
    for o in parts: o.parent = root
    root.location = (0, PT - CASE_H / 2, 0)
    return root, body

# ---------------------------------------------------------------- matière tricot (photo réelle)
def knit_material():
    m = bpy.data.materials.new('maille'); m.use_nodes = True; nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    def tex(path, noncolor):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(D, 'textures', path))
        if noncolor: t.image.colorspace_settings.name = 'Non-Color'
        t.interpolation = 'Cubic'; return t
    al = tex('knit_photo_albedo.png', False); ha = tex('knit_photo_height.png', True)
    hue = nt.nodes.new('ShaderNodeHueSaturation')
    hue.inputs['Saturation'].default_value = 1.15; hue.inputs['Value'].default_value = 1.0; hue.inputs['Hue'].default_value = 0.475
    nt.links.new(al.outputs['Color'], hue.inputs['Color']); nt.links.new(hue.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9
    bsdf.inputs['Sheen Weight'].default_value = 0.35; bsdf.inputs['Sheen Roughness'].default_value = 0.5
    bsdf.inputs['Sheen Tint'].default_value = (1, 0.8, 0.85, 1)
    bsdf.inputs['Subsurface Weight'].default_value = 0.12
    bsdf.inputs['Subsurface Radius'].default_value = (0.3, 0.05, 0.08); bsdf.inputs['Subsurface Scale'].default_value = 0.08
    uvn = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(uvn.outputs['UV'], sep.inputs['Vector'])
    def math_(op, a=None, b=None, c=None):
        n = nt.nodes.new('ShaderNodeMath'); n.operation = op
        for k, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[k].default_value = v
            else: nt.links.new(v, n.inputs[k])
        return n.outputs['Value']
    rib = math_('POWER', math_('MULTIPLY_ADD', math_('COSINE', math_('MULTIPLY', sep.outputs['X'], 4 * 2 * math.pi)), 0.5, 0.5), 0.45)
    hs = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(ha.outputs['Color'], hs.inputs['Color'])
    height = math_('MULTIPLY_ADD', hs.outputs['Red'], 0.45, rib)
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Distance'].default_value = 0.07
    nt.links.new(height, bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m

def add_fuzz(ob, count):
    hm = bpy.data.materials.new('fibre'); hm.use_nodes = True; hb = hm.node_tree.nodes['Principled BSDF']
    hb.inputs['Base Color'].default_value = (0.8, 0.12, 0.25, 1); hb.inputs['Roughness'].default_value = 0.55
    ob.data.materials.append(hm)
    ob.modifiers.new('fibres', 'PARTICLE_SYSTEM'); p = ob.particle_systems[-1].settings
    p.type = 'HAIR'; p.count = count; p.hair_length = 0.018; p.use_advanced_hair = True
    p.normal_factor = 0.02; p.factor_random = 0.01
    p.child_type = 'INTERPOLATED'; p.rendered_child_count = 3; p.child_length = 0.9; p.child_length_threshold = 0.6; p.child_percent = 4
    p.roughness_1 = 0.04; p.roughness_1_size = 0.3; p.roughness_endpoint = 0.04; p.roughness_end_shape = 1.0
    p.root_radius = 1.0; p.tip_radius = 0.2; p.radius_scale = 0.0025; p.material = len(ob.data.materials); p.render_step = 3

# ---------------------------------------------------------------- simulation
def simulate():
    sc = reset()
    tube = build_tube(sc)
    phone, body = build_phone(sc)
    # collisionneur : la coque, qui grandit entre les deux épaisseurs (on glisse le téléphone)
    col = slab('collision_tel', CASE_W, CASE_H, 1.05, CASE_T, 0.0, seg=6)
    col.hide_render = True
    cx, cy = -CASE_W / 2 + 0.55 + 1.75, CASE_H / 2 - 0.55 - 1.75
    bump = slab('collision_photo', 3.5, 3.5, 0.85, 0.42, 0.0, z0=CASE_T - 0.05, seg=6)
    for v in bump.data.vertices: v.co.x += cx; v.co.y += cy
    bump.hide_render = True
    for o in (col, bump):
        o.location = (PHONE_X, PT - CASE_H / 2, -GAP + 0.08)
        o.scale = (0.72, 0.97, 0.03); o.keyframe_insert('scale', frame=1)
        o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=40)
        o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = 0.03; o.collision.cloth_friction = 6
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, TABLE_Z)); table = bpy.context.object; table.name = 'table_col'
    table.modifiers.new('col', 'COLLISION'); table.collision.thickness_outer = 0.02; table.collision.cloth_friction = 12
    cl = tube.modifiers.new('tissu', 'CLOTH'); s = cl.settings
    s.quality = 10; s.mass = 0.06; s.air_damping = 1.5
    s.tension_stiffness = 5; s.compression_stiffness = 3; s.shear_stiffness = 2; s.bending_stiffness = 0.06
    s.tension_damping = 8; s.compression_damping = 8; s.bending_damping = 0.4
    s.vertex_group_mass = 'pin_fente'; s.pin_stiffness = 0.6
    s.rest_shape_key = tube.data.shape_keys.key_blocks['ouverture']
    cc = cl.collision_settings; cc.collision_quality = 4; cc.distance_min = 0.03
    cc.use_self_collision = True; cc.self_distance_min = 0.025; cc.self_friction = 8
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = FRAMES
    sc.frame_start, sc.frame_end = 1, FRAMES
    for f in range(1, FRAMES + 1):
        sc.frame_set(f)
        if f % 10 == 0: print('sim frame', f, flush=True)
    # figer la forme simulée
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tube.evaluated_get(dg))
    sim = bpy.data.objects.new('pochette_sim', me); sc.collection.objects.link(sim)
    for p in me.polygons: p.use_smooth = True
    for o in (tube, col, bump, table): bpy.data.objects.remove(o, do_unlink=True)
    for o in list(sc.objects):
        if o.name not in ('pochette_sim',): bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'pochette_sim.blend'))
    print('SIM_SAVED')

# ---------------------------------------------------------------- scène de rendu
def area(sc, name, loc, size, energy, color, target=(0, 0, 0), shape='RECTANGLE', sy=None):
    ld = bpy.data.lights.new(name, 'AREA'); ld.size = size; ld.energy = energy; ld.color = color
    if sy: ld.shape = shape; ld.size_y = sy
    lo = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo); lo.location = loc
    lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return lo

def render_scene():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'pochette_sim.blend'))
    sc = bpy.context.scene
    pouch = bpy.data.objects['pochette_sim']
    pouch.data.materials.clear(); pouch.data.materials.append(knit_material())
    sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
    if FUZZ: add_fuzz(pouch, FUZZ)
    phone, _ = build_phone(sc)
    phone.location.z = -GAP + 0.08; phone.location.x = PHONE_X
    # table : enduit mat chaud
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, TABLE_Z - 0.02)); tb = bpy.context.object
    wm = bpy.data.materials.new('enduit'); wm.use_nodes = True; wn = wm.node_tree; wb = wn.nodes['Principled BSDF']
    n1 = wn.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.06; n1.inputs['Detail'].default_value = 6
    n2 = wn.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 2.5; n2.inputs['Detail'].default_value = 12
    cr = wn.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (0.66, 0.61, 0.55, 1); cr.color_ramp.elements[1].color = (0.76, 0.71, 0.65, 1)
    wn.links.new(n1.outputs['Fac'], cr.inputs['Fac']); wn.links.new(cr.outputs['Color'], wb.inputs['Base Color'])
    wb.inputs['Roughness'].default_value = 0.88
    bw = wn.nodes.new('ShaderNodeBump'); bw.inputs['Distance'].default_value = 0.01; bw.inputs['Strength'].default_value = 0.2
    wn.links.new(n2.outputs['Fac'], bw.inputs['Height']); wn.links.new(bw.outputs['Normal'], wb.inputs['Normal'])
    tb.data.materials.append(wm)
    # lumière de fenêtre large + rebond + petit contre-jour pour les fibres
    area(sc, 'fenetre', (-95, 45, 60), 70, 240000, (1.0, 0.97, 0.94), shape='RECTANGLE', sy=110)
    area(sc, 'rebond', (80, -50, 45), 90, 22000, (0.95, 0.97, 1.0))
    area(sc, 'contre', (25, 70, 18), 20, 30000, (1.0, 0.95, 0.92), target=(0, -20, 0))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.78, 0.8, 0.86, 1)
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.22
    # cadrage : la pochette en diagonale
    root = bpy.data.objects.new('groupe', None); sc.collection.objects.link(root)
    for o in (pouch, phone): o.parent = root
    root.rotation_euler = (0, 0, math.radians(-36 if SHOT == 'flat' else -56))
    a = math.radians(-56); cxy = Vector((0, -L / 2, 0)); cxy.rotate(root.rotation_euler)
    root.location = -cxy
    bpy.context.view_layer.update()
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    camd.dof.use_dof = True; camd.sensor_width = 36
    def look(loc, tgt):
        cam.location = loc; cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        camd.dof.focus_distance = (Vector(tgt) - Vector(loc)).length
    if SHOT == 'flat':
        camd.lens = 60; look(Vector((6, -50, 54)), Vector((0, 1, 0))); camd.dof.aperture_fstop = 8
    else:
        tgt = root.matrix_world @ Vector((0.0, PT - 1.2, 0.8))
        camd.lens = 105; look(tgt + Vector((9, -26, 15)), tgt); camd.dof.aperture_fstop = 3.2
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 1.25)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False; sc.cycles.max_bounces = 8; sc.cycles.sample_clamp_indirect = 8
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    vl = sc.view_layers[0]; vl.cycles.denoising_store_passes = True
    # compositing : sortie EXR linéaire de l'image + albédo + normales pour le débruiteur
    sc.use_nodes = True; nt = sc.node_tree; nt.nodes.clear()
    rl = nt.nodes.new('CompositorNodeRLayers'); comp = nt.nodes.new('CompositorNodeComposite')
    nt.links.new(rl.outputs['Image'], comp.inputs['Image'])
    paths = {}
    for sock, key in (('Image', 'col'), ('Denoising Albedo', 'alb'), ('Denoising Normal', 'nrm')):
        fo = nt.nodes.new('CompositorNodeOutputFile'); fo.base_path = OUT
        fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.format.exr_codec = 'ZIP'
        fo.file_slots[0].path = f'_{SHOT}_{key}_'
        nt.links.new(rl.outputs[sock], fo.inputs[0])
        paths[key] = os.path.join(OUT, f'_{SHOT}_{key}_{sc.frame_current:04d}.exr')
    sc.render.filepath = os.path.join(OUT, f'{SHOT}_brut.png')
    import time; t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
    denoise_and_save(sc, paths, os.path.join(OUT, f'{SHOT}.png'))

# ---------------------------------------------------------------- débruitage Intel OIDN (binaire officiel)
def exr_to_pfm(src, dst):
    im = bpy.data.images.load(src, check_existing=False); w, h = im.size
    px = array.array('f', [0.0]) * (w * h * 4); im.pixels.foreach_get(px)
    rgb = array.array('f', [0.0]) * (w * h * 3)
    rgb[0::3] = px[0::4]; rgb[1::3] = px[1::4]; rgb[2::3] = px[2::4]
    with open(dst, 'wb') as f:
        f.write(f'PF\n{w} {h}\n-1.0\n'.encode()); f.write(rgb.tobytes())
    return w, h

def denoise_and_save(sc, paths, png):
    pf = {k: paths[k][:-4] + '.pfm' for k in paths}
    for k in paths: w, h = exr_to_pfm(paths[k], pf[k])
    out = os.path.join(OUT, f'_{SHOT}_dn.pfm')
    oidn = OIDN or 'oidnDenoise'
    subprocess.run([oidn, '--hdr', pf['col'], '--alb', pf['alb'], '--nrm', pf['nrm'], '-q', 'high', '-o', out], check=True)
    with open(out, 'rb') as f:
        f.readline(); f.readline(); f.readline(); rgb = array.array('f'); rgb.frombytes(f.read())
    px = array.array('f', [1.0]) * (w * h * 4)
    px[0::4] = rgb[0::3]; px[1::4] = rgb[1::3]; px[2::4] = rgb[2::3]
    im = bpy.data.images.new('debruite', w, h, float_buffer=True); im.pixels.foreach_set(px)
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '16'
    im.save_render(png, scene=sc)
    for k in list(paths.values()) + list(pf.values()) + [out]:
        try: os.remove(k)
        except OSError: pass
    print('SAVED', png, flush=True)

if __name__ == '__main__':
    if SHOT == 'sim':
        simulate()
    else:
        render_scene()
