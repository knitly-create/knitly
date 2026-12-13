# Knitly — cuisson de la matière V2 (validée) en cartes raccordables, à partir de la tuile fil par fil.
#   blender -b -P bake_tile.py -- [largeur_px]
# Vue orthographique exactement sur une période de la tuile, entourée de ses copies => raccord parfait.
# Sorties (textures/knit_v2_*) :
#   height.exr  hauteur du fil (0 = fond, 1 = sommet), en cm via knit_v2.json
#   normal.png  normales tangentes (convention OpenGL, pour Three.js)
#   albedo.png  modulation de couleur du fil (gris, à multiplier par la teinte du coloris)
#   ao.png      occlusion ambiante (pour le web)
#   mask.png    couverture (0 = jour/trou entre les fils)
import bpy, os, sys, json, math
D = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(D); TX = os.path.join(R, 'textures')
sys.argv = [sys.argv[0]]                 # yarn_swatch lit ses propres arguments : valeurs par défaut
sys.path.insert(0, D); import yarn_swatch as Y
args = []
WPX = int(os.environ.get('WPX', '4096'))
MAT = os.environ.get('MATIERE', 'knit_v2')            # V3 : MATIERE=knit_v3 TUILE=tile_v3
# V3c : fibres en relief dans la hauteur (fraction du relief total ; V2 : 0)
STRIES = float(os.environ.get('STRIES', '0')); FIB_N = float(os.environ.get('FIB_N', '9')); FIB_TW = float(os.environ.get('FIB_TW', '0.6'))
os.makedirs(TX, exist_ok=True)

def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    coll = bpy.data.collections.new('tuile'); sc.collection.children.link(coll)
    me = Y.load_tile(); ob = bpy.data.objects.new('tricot', me); coll.objects.link(ob)
    sc.view_layers[0].layer_collection.children['tuile'].exclude = True
    tw, th = Y.J['tile_w_cm'], Y.J['tile_h_cm']
    for i in (-1, 0, 1):
        for k in (-1, 0, 1):
            e = bpy.data.objects.new(f't{i}{k}', None); e.instance_type = 'COLLECTION'; e.instance_collection = coll
            e.location = (i * tw, k * th, 0); sc.collection.objects.link(e)
    zs = [v.co.z for v in me.vertices]; z0, z1 = min(zs), max(zs)
    camd = bpy.data.cameras.new('cam'); camd.type = 'ORTHO'; camd.ortho_scale = tw
    cam = bpy.data.objects.new('cam', camd); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (tw / 2, th / 2, 5); cam.rotation_euler = (0, 0, 0)
    camd.clip_start = 0.01; camd.clip_end = 20
    sc.render.resolution_x = WPX; sc.render.resolution_y = round(WPX * th / tw)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False
    sc.render.film_transparent = True; sc.cycles.filter_width = 1.0
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
    return sc, me, z0, z1, tw, th

def override(sc, build):
    m = bpy.data.materials.new('cuisson'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes
    N.remove(N['Principled BSDF']); em = N.new('ShaderNodeEmission')
    nt.links.new(build(nt, N), em.inputs['Color']); nt.links.new(em.outputs[0], N['Material Output'].inputs['Surface'])
    sc.view_layers[0].material_override = m

def render(sc, path, fmt, samples, depth='16'):
    sc.cycles.samples = samples
    s = sc.render.image_settings; s.file_format = fmt; s.color_mode = 'RGBA'
    s.color_depth = '32' if fmt == 'OPEN_EXR' else depth
    if fmt == 'OPEN_EXR': s.exr_codec = 'ZIP'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True); print('ECRIT', path, flush=True)

sc, me, z0, z1, tw, th = scene()
# 1. hauteur (linéaire)
def h_(nt, N):
    g = N.new('ShaderNodeNewGeometry'); sp = N.new('ShaderNodeSeparateXYZ'); nt.links.new(g.outputs['Position'], sp.inputs[0])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = z0; mr.inputs['From Max'].default_value = z1
    nt.links.new(sp.outputs['Z'], mr.inputs['Value'])
    if STRIES <= 0: return mr.outputs['Result']
    # fibres du fil (V3c) : fines côtes hélicoïdales le long du fil (périodiques autour du fil => pas de couture),
    # modulées par un bruit allongé ; donnent les petits reflets satinés des photos
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; su = N.new('ShaderNodeSeparateXYZ'); nt.links.new(uv.outputs['UV'], su.inputs[0])
    a1 = N.new('ShaderNodeMath'); a1.operation = 'MULTIPLY'; a1.inputs[1].default_value = FIB_N; nt.links.new(su.outputs['Y'], a1.inputs[0])
    a2 = N.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; nt.links.new(su.outputs['X'], a2.inputs[0]); a2.inputs[1].default_value = -FIB_TW
    nt.links.new(a1.outputs[0], a2.inputs[2])
    a3 = N.new('ShaderNodeMath'); a3.operation = 'MULTIPLY'; a3.inputs[1].default_value = 2 * math.pi; nt.links.new(a2.outputs[0], a3.inputs[0])
    sn = N.new('ShaderNodeMath'); sn.operation = 'SINE'; nt.links.new(a3.outputs[0], sn.inputs[0])
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.5, 30, 1); nt.links.new(uv.outputs['UV'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; nz.inputs['Detail'].default_value = 4; nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    m1 = N.new('ShaderNodeMath'); m1.operation = 'MULTIPLY_ADD'; nt.links.new(nz.outputs['Fac'], m1.inputs[0]); m1.inputs[1].default_value = 1.2; m1.inputs[2].default_value = -0.1
    st = N.new('ShaderNodeMath'); st.operation = 'MULTIPLY'; nt.links.new(sn.outputs[0], st.inputs[0]); nt.links.new(m1.outputs[0], st.inputs[1])
    ad = N.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; nt.links.new(st.outputs[0], ad.inputs[0]); ad.inputs[1].default_value = STRIES
    nt.links.new(mr.outputs['Result'], ad.inputs[2]); return ad.outputs[0]
override(sc, h_); render(sc, os.path.join(TX, MAT + '_height.exr'), 'OPEN_EXR', 16)
# 2. normales (espace tangent = espace monde vu de dessus), lissées comme au rendu
def n_(nt, N):
    g = N.new('ShaderNodeNewGeometry'); v = N.new('ShaderNodeVectorMath'); v.operation = 'MULTIPLY_ADD'
    v.inputs[1].default_value = (0.5, 0.5, 0.5); v.inputs[2].default_value = (0.5, 0.5, 0.5)
    nt.links.new(g.outputs['Normal'], v.inputs[0]); return v.outputs['Vector']
override(sc, n_); render(sc, os.path.join(TX, MAT + '_normal.png'), 'PNG', 16)
# 3. modulation de couleur du fil (même réseau que yarn_swatch, teinte blanche)
def a_(nt, N):
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 14, 1); nt.links.new(uv.outputs['UV'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 6; nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = 0.6
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    ton = N.new('ShaderNodeAttribute'); ton.attribute_name = 'ton'
    f1 = N.new('ShaderNodeMath'); f1.operation = 'MULTIPLY_ADD'; nt.links.new(nz.outputs['Fac'], f1.inputs[0]); f1.inputs[1].default_value = 0.22; f1.inputs[2].default_value = 0.89
    f2 = N.new('ShaderNodeMath'); f2.operation = 'MULTIPLY_ADD'; nt.links.new(ton.outputs['Fac'], f2.inputs[0]); f2.inputs[1].default_value = 0.05; nt.links.new(f1.outputs[0], f2.inputs[2])
    k = N.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 0.8; nt.links.new(f2.outputs[0], k.inputs[0])  # 1.0 => 0.8 (marge)
    return k.outputs[0]
override(sc, a_); render(sc, os.path.join(TX, MAT + '_albedo.png'), 'PNG', 16)
# 4. occlusion ambiante
def o_(nt, N):
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = 0.06
    ao.inputs['Color'].default_value = (1, 1, 1, 1); return ao.outputs['Color']
if os.environ.get('AO', '1') == '1':     # occlusion (web) : longue à calculer, facultative
    override(sc, o_); render(sc, os.path.join(TX, MAT + '_ao.png'), 'PNG', 64)
json.dump({'tile_w_cm': tw, 'tile_h_cm': th, 'height_cm': z1 - z0, 'albedo_scale': 1 / 0.8,
           'source': 'yarn/gen_tile.py (matière V2 validée)' if MAT == 'knit_v2' else 'yarn/gen_tile.py ' + os.environ.get('TUILE', 'tile')},
          open(os.path.join(TX, MAT + '.json'), 'w'), indent=1)
print('CUISSON_OK', round(z1 - z0, 4), 'cm de relief', flush=True)
