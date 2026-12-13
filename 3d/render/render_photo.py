# Knitly — rendu « photographie de studio » de la pochette simulée (étape 1, approche photo).
# Réutilise la forme validée (output/pochette_sim.blend) et la géométrie de pochette_sim.py,
# sans les modifier.
#   blender -b -P render_photo.py -- <photo_flat|photo_close> <res> <samples> [fibres]
import bpy, math, os, sys, random
from mathutils import Vector
D = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, D)
import pochette_sim as P

SHOT, RES, SAMPLES, FUZZ = P.SHOT, P.RES, P.SAMPLES, P.FUZZ
L, PT = P.L, P.PT

# ---------------------------------------------------------------- matière tricot sans répétition
def knit_material_photo():
    m = bpy.data.materials.new('maille_photo'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    bsdf = N['Principled BSDF']
    uv = N.new('ShaderNodeTexCoord').outputs['UV']
    def img(path, noncolor):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.get(path) or bpy.data.images.load(os.path.join(D, 'textures', path))
        if noncolor: t.image.colorspace_settings.name = 'Non-Color'
        t.interpolation = 'Cubic'; return t
    def offset(dx, dy):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (dx, dy, 0); Lk(uv, mp.inputs['Vector']); return mp.outputs['Vector']
    def mask(scale, seed):
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 3
        n.noise_dimensions = '4D'; n.inputs['W'].default_value = seed; Lk(uv, n.inputs['Vector'])
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.42; r.color_ramp.elements[1].position = 0.58
        Lk(n.outputs['Fac'], r.inputs['Fac']); return r.outputs['Color']
    # trois échantillons de la photo, décalés d'un nombre entier de côtes (x par quarts) pour garder l'alignement
    offs = [(0.0, 0.0), (0.25, 0.37), (0.5, 0.71)]
    alb, hei = [], []
    for dx, dy in offs:
        v = offset(dx, dy)
        a = img('knit_photo_albedo.png', False); h = img('knit_photo_height.png', True)
        Lk(v, a.inputs['Vector']); Lk(v, h.inputs['Vector']); alb.append(a.outputs['Color']); hei.append(h.outputs['Color'])
    def mix(a, b, fac):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; Lk(fac, x.inputs['Factor']); Lk(a, x.inputs['A']); Lk(b, x.inputs['B']); return x.outputs['Result']
    m1, m2 = mask(0.55, 1.3), mask(0.8, 7.9)
    A = mix(mix(alb[0], alb[1], m1), alb[2], m2)
    H = mix(mix(hei[0], hei[1], m1), hei[2], m2)
    # variation naturelle du fil : bandes lentes le long de la bande + chiné fin
    vn = N.new('ShaderNodeTexNoise'); vn.inputs['Scale'].default_value = 0.35; vn.inputs['Detail'].default_value = 2; Lk(uv, vn.inputs['Vector'])
    vr = N.new('ShaderNodeMapRange'); vr.inputs['To Min'].default_value = 0.9; vr.inputs['To Max'].default_value = 1.08; Lk(vn.outputs['Fac'], vr.inputs['Value'])
    hue = N.new('ShaderNodeHueSaturation'); hue.inputs['Saturation'].default_value = 1.08; hue.inputs['Hue'].default_value = 0.478
    Lk(A, hue.inputs['Color']); Lk(vr.outputs['Result'], hue.inputs['Value'])
    # adoucir les trous trop noirs (la photo d'origine est sous-exposée dans les creux)
    cur = N.new('ShaderNodeRGBCurve'); c = cur.mapping.curves[3]; c.points[0].location = (0.0, 0.025); cur.mapping.update()
    Lk(hue.outputs['Color'], cur.inputs['Color'])
    Lk(cur.outputs['Color'], bsdf.inputs['Base Color'])
    rough = N.new('ShaderNodeMapRange'); rough.inputs['To Min'].default_value = 0.82; rough.inputs['To Max'].default_value = 0.96
    hs = N.new('ShaderNodeSeparateColor'); Lk(H, hs.inputs['Color']); Lk(hs.outputs['Red'], rough.inputs['Value'])
    Lk(rough.outputs['Result'], bsdf.inputs['Roughness'])
    bsdf.inputs['Sheen Weight'].default_value = 0.22; bsdf.inputs['Sheen Roughness'].default_value = 0.5
    bsdf.inputs['Sheen Tint'].default_value = (1, 0.82, 0.88, 1)
    bsdf.inputs['Subsurface Weight'].default_value = 0.18
    bsdf.inputs['Subsurface Radius'].default_value = (0.35, 0.06, 0.1); bsdf.inputs['Subsurface Scale'].default_value = 0.06
    # relief : côtes + mailles de la photo
    sep = N.new('ShaderNodeSeparateXYZ'); Lk(uv, sep.inputs['Vector'])
    def op(o, a, b=None, c=None):
        n = N.new('ShaderNodeMath'); n.operation = o
        for k, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[k].default_value = v
            else: Lk(v, n.inputs[k])
        return n.outputs['Value']
    rib = op('MULTIPLY_ADD', op('COSINE', op('MULTIPLY', sep.outputs['X'], 8 * math.pi)), 0.5, 0.5)
    height = op('MULTIPLY_ADD', hs.outputs['Red'], 0.7, op('MULTIPLY', rib, 0.35))
    bump = N.new('ShaderNodeBump'); bump.inputs['Distance'].default_value = 0.045; bump.inputs['Strength'].default_value = 0.85
    Lk(height, bump.inputs['Height']); Lk(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m

def add_fibres(ob, count):
    hm = bpy.data.materials.new('fibre'); hm.use_nodes = True; N = hm.node_tree.nodes
    hb = N['Principled BSDF']
    rnd = N.new('ShaderNodeHairInfo'); ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.62, 0.07, 0.2, 1); ramp.color_ramp.elements[1].color = (0.92, 0.3, 0.45, 1)
    hm.node_tree.links.new(rnd.outputs['Random'], ramp.inputs['Fac']); hm.node_tree.links.new(ramp.outputs['Color'], hb.inputs['Base Color'])
    hb.inputs['Roughness'].default_value = 0.5; hb.inputs['Transmission Weight'].default_value = 0.35
    ob.data.materials.append(hm)
    ob.modifiers.new('fibres', 'PARTICLE_SYSTEM'); p = ob.particle_systems[-1].settings
    p.type = 'HAIR'; p.count = count; p.hair_length = 0.02; p.use_advanced_hair = True
    p.normal_factor = 0.016; p.factor_random = 0.014; p.tangent_factor = 0.004; p.use_modifier_stack = True
    p.child_type = 'INTERPOLATED'; p.rendered_child_count = 4; p.child_length = 0.75; p.child_length_threshold = 0.4; p.child_percent = 4
    p.roughness_1 = 0.03; p.roughness_1_size = 0.2; p.roughness_endpoint = 0.05; p.roughness_end_shape = 0.8
    p.root_radius = 1.0; p.tip_radius = 0.1; p.radius_scale = 0.0018; p.material = len(ob.data.materials); p.render_step = 3

# ---------------------------------------------------------------- téléphone : matières photographiques
def phone_materials():
    def bsdf(name): return bpy.data.materials[name].node_tree.nodes['Principled BSDF'], bpy.data.materials[name].node_tree
    # silicone : mat, micro-grain, rugosité irrégulière (traces de doigts discrètes)
    b, nt = bsdf('silicone_bleu')
    b.inputs['Base Color'].default_value = (0.02, 0.07, 0.6, 1); b.inputs['Sheen Weight'].default_value = 0.2
    n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.2; n.inputs['Detail'].default_value = 6
    r = nt.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = 0.42; r.inputs['To Max'].default_value = 0.62
    nt.links.new(n.outputs['Fac'], r.inputs['Value']); nt.links.new(r.outputs['Result'], b.inputs['Roughness'])
    g = nt.nodes.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value = 300; g.inputs['Detail'].default_value = 2
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.05; bp.inputs['Distance'].default_value = 0.002
    nt.links.new(g.outputs['Fac'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    # bague d'objectif : aluminium brossé circulaire
    b, nt = bsdf('alu')
    b.inputs['Roughness'].default_value = 0.22; b.inputs['Anisotropic'].default_value = 0.7
    tg = nt.nodes.new('ShaderNodeTangent'); tg.direction_type = 'RADIAL'; tg.axis = 'Z'
    nt.links.new(tg.outputs['Tangent'], b.inputs['Tangent'])
    # verre saphir avec traitement antireflet teinté
    b, nt = bsdf('verre')
    b.inputs['Base Color'].default_value = (0.002, 0.002, 0.004, 1); b.inputs['Roughness'].default_value = 0.02
    b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.01; b.inputs['Coat Tint'].default_value = (0.75, 0.6, 1.0, 1)
    b.inputs['Specular IOR Level'].default_value = 0.35
    b, nt = bsdf('optique')
    b.inputs['Base Color'].default_value = (0.03, 0.05, 0.12, 1); b.inputs['Roughness'].default_value = 0.08; b.inputs['Metallic'].default_value = 0.8
    b, nt = bsdf('verre_dos')
    b.inputs['Base Color'].default_value = (0.03, 0.09, 0.62, 1); b.inputs['Roughness'].default_value = 0.12; b.inputs['Coat Weight'].default_value = 1.0

# ---------------------------------------------------------------- studio : soleil de fenêtre + surface minérale
def studio(sc):
    # surface : enduit / travertin clair
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, P.TABLE_Z - 0.02)); tb = bpy.context.object
    m = bpy.data.materials.new('pierre'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; b = N['Principled BSDF']
    co = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.03; n1.inputs['Detail'].default_value = 8; n1.inputs['Roughness'].default_value = 0.65
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1.6; n2.inputs['Detail'].default_value = 14; n2.inputs['Roughness'].default_value = 0.7
    pores = N.new('ShaderNodeTexVoronoi'); pores.inputs['Scale'].default_value = 2.5; pores.feature = 'SMOOTH_F1'
    for x in (n1, n2, pores): nt.links.new(co.outputs['Object'], x.inputs['Vector'])
    cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (0.70, 0.66, 0.6, 1); cr.color_ramp.elements[1].color = (0.80, 0.76, 0.7, 1)
    nt.links.new(n1.outputs['Fac'], cr.inputs['Fac']); nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.82
    pr = N.new('ShaderNodeMath'); pr.operation = 'GREATER_THAN'; pr.inputs[1].default_value = 0.06
    nt.links.new(pores.outputs['Distance'], pr.inputs[0])
    hh = N.new('ShaderNodeMath'); hh.operation = 'MULTIPLY_ADD'; hh.inputs[1].default_value = 0.3
    nt.links.new(n2.outputs['Fac'], hh.inputs[0]); nt.links.new(pr.outputs['Value'], hh.inputs[2])
    bw = N.new('ShaderNodeBump'); bw.inputs['Distance'].default_value = 0.02; bw.inputs['Strength'].default_value = 0.35
    nt.links.new(hh.outputs['Value'], bw.inputs['Height']); nt.links.new(bw.outputs['Normal'], b.inputs['Normal'])
    tb.data.materials.append(m)
    # soleil bas, chaud, légèrement diffus
    sd = bpy.data.lights.new('soleil', 'SUN'); sd.energy = 3.2; sd.angle = math.radians(2.5); sd.color = (1.0, 0.9, 0.78)
    so = bpy.data.objects.new('soleil', sd); sc.collection.objects.link(so)
    sun_dir = Vector((-0.62, 0.48, -0.62)).normalized()
    so.rotation_euler = sun_dir.to_track_quat('-Z', 'Y').to_euler()
    # croisée de fenêtre hors champ : ombres portées douces sur la scène
    frame = bpy.data.materials.new('croisee'); frame.use_nodes = True
    fb = frame.node_tree.nodes['Principled BSDF']; fb.inputs['Base Color'].default_value = (0.1, 0.1, 0.1, 1)
    origin = Vector((0, -10, 0)) - sun_dir * 70
    right = sun_dir.cross(Vector((0, 0, 1))).normalized(); up = right.cross(sun_dir).normalized()
    def bar(c, w, h):
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object
        o.scale = (w, h, 1.0); o.location = origin + right * c[0] + up * c[1]
        o.rotation_euler = sun_dir.to_track_quat('-Z', 'Y').to_euler()
        o.visible_camera = False; o.visible_glossy = False; o.data.materials.append(frame)
    for x in (-34, 2, 38): bar((x, 0), 2.2, 160)        # montants
    for y in (-30, 26): bar((0, y), 160, 2.2)           # traverses
    bar((-75, 0), 70, 160); bar((79, 0), 70, 160)       # murs autour de la fenêtre
    bar((0, 72), 160, 30)
    # ciel : lumière de remplissage froide et douce
    w = bpy.data.worlds.new('ciel'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.62, 0.7, 0.86, 1); bg.inputs['Strength'].default_value = 0.4
    # grand réflecteur blanc côté ombre (réflexions crédibles sur la coque et le verre)
    ld = bpy.data.lights.new('reflecteur', 'AREA'); ld.shape = 'RECTANGLE'; ld.size = 60; ld.size_y = 30; ld.energy = 9000; ld.color = (1, 0.98, 0.96)
    lo = bpy.data.objects.new('reflecteur', ld); sc.collection.objects.link(lo); lo.location = (55, -45, 40)
    lo.rotation_euler = (Vector((0, -12, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler()

def main():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(P.OUT, 'pochette_sim.blend'))
    sc = bpy.context.scene
    pouch = bpy.data.objects['pochette_sim']
    pouch.data.materials.clear(); pouch.data.materials.append(knit_material_photo())
    sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 2
    if FUZZ: add_fibres(pouch, FUZZ)
    phone, _ = P.build_phone(sc); phone.location.z = -P.GAP + 0.08; phone.location.x = P.PHONE_X
    phone_materials()
    studio(sc)
    root = bpy.data.objects.new('groupe', None); sc.collection.objects.link(root)
    for o in (pouch, phone): o.parent = root
    ang = -38 if SHOT == 'photo_flat' else -58
    root.rotation_euler = (0, 0, math.radians(ang))
    cxy = Vector((0, -L / 2, 0)); cxy.rotate(root.rotation_euler); root.location = -cxy
    bpy.context.view_layer.update()
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    camd.dof.use_dof = True; camd.sensor_width = 36
    def look(loc, tgt):
        cam.location = loc; cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if SHOT == 'photo_flat':
        tgt = Vector((-1.5, -2.5, 0)); camd.lens = 80
        look(tgt + Vector((8, -40, 86)), tgt)
        camd.dof.focus_object = None; camd.dof.focus_distance = (Vector((8, -40, 86))).length; camd.dof.aperture_fstop = 11
    else:
        tgt = root.matrix_world @ Vector((P.PHONE_X - 0.6, PT - 2.0, 1.0)); camd.lens = 100
        off = Vector((7, -22, 16)); look(tgt + off, tgt)
        camd.dof.focus_distance = off.length; camd.dof.aperture_fstop = 2.8
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 1.25)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False; sc.cycles.max_bounces = 10; sc.cycles.sample_clamp_indirect = 6
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'; sc.view_settings.exposure = 0.0
    vl = sc.view_layers[0]; vl.cycles.denoising_store_passes = True
    sc.use_nodes = True; nt = sc.node_tree; nt.nodes.clear()
    rl = nt.nodes.new('CompositorNodeRLayers'); comp = nt.nodes.new('CompositorNodeComposite'); nt.links.new(rl.outputs['Image'], comp.inputs['Image'])
    paths = {}
    for sock, key in (('Image', 'col'), ('Denoising Albedo', 'alb'), ('Denoising Normal', 'nrm')):
        fo = nt.nodes.new('CompositorNodeOutputFile'); fo.base_path = P.OUT
        fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.format.exr_codec = 'ZIP'
        fo.file_slots[0].path = f'_{SHOT}_{key}_'; nt.links.new(rl.outputs[sock], fo.inputs[0])
        paths[key] = os.path.join(P.OUT, f'_{SHOT}_{key}_{sc.frame_current:04d}.exr')
    sc.render.filepath = os.path.join(P.OUT, f'{SHOT}_brut.png')
    import time; t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
    P.denoise_and_save(sc, paths, os.path.join(P.OUT, f'{SHOT}.png'))

main()
