# Knitly — rendu macro du tricot au niveau du fil (comparaison avec la vraie photo).
#   blender -b -P yarn_swatch.py -- <sortie.png> <res> <samples> [hex] [fibres_par_tuile]
import bpy, os, sys, json, array, math
from mathutils import Vector
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D)
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUTP = argv[0] if argv else os.path.join(R, 'output', 'yarn_swatch.png')
RES = int(argv[1]) if len(argv) > 1 else 600
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
HEX = argv[3] if len(argv) > 3 else 'cf2d5a'
FIB = int(argv[4]) if len(argv) > 4 else 60000
TUILE = os.environ.get('TUILE', 'tile')               # V2 : tile ; V3 : tile_v3
J = json.load(open(os.path.join(D, TUILE + '.json')))

def srgb_to_lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
TINT = tuple(srgb_to_lin(int(HEX[i:i + 2], 16) / 255) for i in (0, 2, 4))

def load_tile():
    b = open(os.path.join(D, TUILE + '.bin'), 'rb').read(); nv, nf = J['nv'], J['nf']; o = 0
    def take(code, count):
        nonlocal o; a = array.array(code); sz = a.itemsize * count; a.frombytes(b[o:o + sz]); o += sz; return a
    V = take('f', nv * 3); F = take('i', nf * 4); UV = take('f', nv * 2); TN = take('f', nv)
    me = bpy.data.meshes.new('tricot')
    me.vertices.add(nv); me.vertices.foreach_set('co', V)
    me.loops.add(nf * 4); me.loops.foreach_set('vertex_index', F)
    me.polygons.add(nf); me.polygons.foreach_set('loop_start', array.array('i', range(0, nf * 4, 4)))
    me.polygons.foreach_set('loop_total', array.array('i', [4]) * nf)
    me.update(); me.validate()
    uvl = me.uv_layers.new(name='UVMap'); luv = array.array('f', [0.0]) * (nf * 8)
    for li in range(nf * 4):
        vi = F[li]; luv[2 * li] = UV[2 * vi]; luv[2 * li + 1] = UV[2 * vi + 1]
    uvl.data.foreach_set('uv', luv)
    at = me.attributes.new('ton', 'FLOAT', 'POINT'); at.data.foreach_set('value', TN)
    me.polygons.foreach_set('use_smooth', array.array('b', [1]) * nf)
    return me

def yarn_material():
    m = bpy.data.materials.new('coton_fil'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; Lk = nt.links.new
    b = N['Principled BSDF']
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    # fibres le long du fil : bruit très étiré dans la direction du fil (u)
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 14, 1); Lk(uv.outputs['UV'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 6; nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = 0.6
    Lk(mp.outputs['Vector'], nz.inputs['Vector'])
    ton = N.new('ShaderNodeAttribute'); ton.attribute_name = 'ton'
    # couleur = teinte * (1 + 0.10*fibres + 0.05*ton)
    f1 = N.new('ShaderNodeMath'); f1.operation = 'MULTIPLY_ADD'; Lk(nz.outputs['Fac'], f1.inputs[0]); f1.inputs[1].default_value = 0.22; f1.inputs[2].default_value = 0.89
    f2 = N.new('ShaderNodeMath'); f2.operation = 'MULTIPLY_ADD'; Lk(ton.outputs['Fac'], f2.inputs[0]); f2.inputs[1].default_value = 0.05; Lk(f1.outputs[0], f2.inputs[2])
    col = N.new('ShaderNodeMix'); col.data_type = 'RGBA'; col.blend_type = 'MULTIPLY'; col.inputs['Factor'].default_value = 1
    col.inputs['A'].default_value = TINT + (1,)
    cv = N.new('ShaderNodeCombineColor'); [Lk(f2.outputs[0], cv.inputs[i]) for i in range(3)]
    Lk(cv.outputs[0], col.inputs['B'])
    Lk(col.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    b.inputs['Sheen Weight'].default_value = 0.6; b.inputs['Sheen Roughness'].default_value = 0.4
    b.inputs['Sheen Tint'].default_value = tuple(min(1, 0.35 + 0.65 * x / max(TINT)) for x in TINT) + (1,)
    b.inputs['Subsurface Weight'].default_value = 0.35
    b.inputs['Subsurface Radius'].default_value = (1.0, 0.3, 0.4); b.inputs['Subsurface Scale'].default_value = 0.012
    b.inputs['Specular IOR Level'].default_value = 0.25
    # micro-relief des fibres (bump)
    bm = N.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.35; bm.inputs['Distance'].default_value = 0.002
    Lk(nz.outputs['Fac'], bm.inputs['Height']); Lk(bm.outputs['Normal'], b.inputs['Normal'])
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

def add_fibres(ob, count):
    """duvet court et dense (fibres de coton qui dépassent du fil) + quelques fibres folles plus longues"""
    def system(name, n, length, rnd, kids, seed):
        ob.modifiers.new(name, 'PARTICLE_SYSTEM'); ps = ob.particle_systems[-1]; ps.seed = seed; p = ps.settings; p.name = name
        p.type = 'HAIR'; p.count = n; p.use_advanced_hair = True; p.emit_from = 'FACE'; p.distribution = 'RAND'
        p.hair_length = 1.0; p.normal_factor = length; p.factor_random = rnd; p.tangent_factor = length * 0.5; p.tangent_phase = 0.25
        if kids:
            p.child_type = 'INTERPOLATED'; p.child_percent = kids; p.rendered_child_count = kids; p.child_length = 0.75; p.child_length_threshold = 0.5
            p.child_radius = 0.03
        p.roughness_1 = length * 0.4; p.roughness_1_size = 0.2; p.roughness_endpoint = length * 0.6; p.roughness_end_shape = 0.6
        p.kink = 'CURL'; p.kink_amplitude = length * 0.12; p.kink_frequency = 2.0
        p.root_radius = 1.0; p.tip_radius = 0.25; p.radius_scale = 0.0007; p.use_close_tip = True
        p.material = 2; p.render_step = 4; p.display_step = 2
    system('duvet', count, 0.008, 0.013, 3, 3)
    system('fibres_folles', max(1, count // 45), 0.014, 0.025, 0, 11)

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    coll = bpy.data.collections.new('tuile'); sc.collection.children.link(coll)
    me = load_tile(); ob = bpy.data.objects.new('tricot', me); coll.objects.link(ob)
    me.materials.append(yarn_material()); me.materials.append(fibre_material())
    if FIB: add_fibres(ob, FIB)
    sc.view_layers[0].layer_collection.children['tuile'].exclude = True
    tw, th = J['tile_w_cm'], J['tile_h_cm']
    for i in range(-2, 3):
        for k in range(-4, 4):
            e = bpy.data.objects.new(f'tuile_{i}_{k}', None); e.instance_type = 'COLLECTION'; e.instance_collection = coll
            e.location = (i * tw - tw / 2, k * th - th / 2, 0); sc.collection.objects.link(e)
    # doublure derrière (2e couche de la pochette, à l'ombre)
    bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, -0.30)); pl = bpy.context.object
    pm = bpy.data.materials.new('doublure'); pm.use_nodes = True
    pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = tuple(x * 0.6 for x in TINT) + (1,)
    pm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1
    pl.data.materials.append(pm)
    # lumière douce : grande fenêtre en haut à gauche + débouchage
    def area(name, loc, size, energy, col=(1, 0.97, 0.94)):
        ld = bpy.data.lights.new(name, 'AREA'); ld.size = size; ld.energy = energy; ld.color = col
        o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    area('fenetre', (-11, 6, 6), 8, 1900)
    area('debouchage', (9, -6, 8), 14, 280, (0.96, 0.97, 1))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.9, 0.9, 0.92, 1); bg.inputs['Strength'].default_value = 0.6
    camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    camd.lens = 100; camd.sensor_width = 36
    tgt = Vector((0, 0, 0)); k_ = float(os.environ.get('CAMDIST', '1.0')); cam.location = Vector((0.0, -3.4 * k_, 9.6 * k_))
    from mathutils import Matrix
    fwd = (tgt - cam.location).normalized(); up = Vector((math.sin(math.radians(-3)), math.cos(math.radians(-3)), 0))
    right = fwd.cross(up).normalized(); up = right.cross(fwd)
    cam.rotation_euler = Matrix((right, up, -fwd)).transposed().to_euler()
    camd.dof.use_dof = True; camd.dof.focus_distance = (tgt - cam.location).length; camd.dof.aperture_fstop = float(os.environ.get('FSTOP', '4'))
    sc.render.resolution_x = RES; sc.render.resolution_y = int(RES * 4 / 3)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False; sc.render.hair_type = 'STRIP'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
    sc.view_settings.exposure = float(os.environ.get('EXPO', '0.45'))
    sys.path.insert(0, R); import oidn_util as O
    paths = O.setup_passes(sc, os.path.join(R, 'output'), 'ys')
    sc.render.filepath = os.path.join(R, 'output', '_ys_brut.png')
    bpy.ops.render.render(write_still=True)
    O.denoise(sc, paths, OUTP, 'ys', looks=[('_punchy', 'AgX', 'AgX - Punchy'), ('_std', 'Standard', 'None')])

if __name__ == '__main__':
    main()
