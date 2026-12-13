# Knitly — vues orthographiques de contrôle de l'iPhone (fond gris clair, comme les photos produit Apple),
# à l'échelle exacte des références (px/mm) pour les superposer : dos, côté droit, dessous, dessus, face.
#   /opt/bpy53/bin/python iphone_vues.py -- <vue> [px_par_mm] [samples] [coloris]
# Sortie : output/vue_<vue>_<coloris>.png (débruitée). Repère du modèle : voir iphone18pro.py.
import bpy, math, os, sys
from mathutils import Vector, Matrix
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import iphone18pro as IP, oidn_util as O

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
VUE = argv[0] if argv else 'dos'
PXMM = float(argv[1]) if len(argv) > 1 else 8.0
SPP = int(argv[2]) if len(argv) > 2 else 64
COL = argv[3] if len(argv) > 3 else 'bleu'
W, H, T = IP.W, IP.H, IP.T

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
root = IP.build_iphone(sc, coloris=COL)
w = bpy.data.worlds.new('studio'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = IP.srgb((246, 245, 250)) + (1,)
bg.inputs['Strength'].default_value = float(os.environ.get('FOND', '0.9'))
# fond vu directement par la caméra : même gris clair que les photos Apple (246,245,250) APRÈS AgX
# (AgX assombrit : il faut ~8,5 en linéaire pour afficher 246). Les reflets gardent l'éclairage ci-dessus.
nt = w.node_tree; lp = nt.nodes.new('ShaderNodeLightPath'); bc = nt.nodes.new('ShaderNodeBackground')
bc.inputs['Color'].default_value = IP.srgb((246, 245, 250)) + (1,); bc.inputs['Strength'].default_value = float(os.environ.get('FOND_CAM', '9.3'))
mx = nt.nodes.new('ShaderNodeMixShader'); wo = nt.nodes['World Output']
nt.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); nt.links.new(bg.outputs[0], mx.inputs[1])
nt.links.new(bc.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], wo.inputs['Surface'])

# (direction de visée, haut de l'image, champ en cm (largeur, hauteur), centre)
VUES = {
    'dos':     (Vector((0, 0, -1)), Vector((0, 1, 0)), (W + 0.8, H + 0.8), Vector((0, 0, T))),
    'face':    (Vector((0, 0, 1)), Vector((0, 1, 0)), (W + 0.8, H + 0.8), Vector((0, 0, 0))),
    'droit':   (Vector((1, 0, 0)), Vector((0, 1, 0)), (2.4, H + 0.8), Vector((0, 0, T / 2 + 0.3))),   # côté droit vu de face (x < 0)
    'gauche':  (Vector((-1, 0, 0)), Vector((0, 1, 0)), (2.4, H + 0.8), Vector((0, 0, T / 2 + 0.3))),
    'dessous': (Vector((0, 1, 0)), Vector((0, 0, 1)), (W + 0.8, 2.4), Vector((0, 0, T / 2 + 0.3))),
    'dessus':  (Vector((0, -1, 0)), Vector((0, 0, -1)), (W + 0.8, 2.4), Vector((0, 0, T / 2 + 0.3))),
}
# vue 3/4 perspective du bloc photo, cadrée comme la photo Apple 58 : dos tourné de ~38°, côté droit du téléphone
# visible à gauche, appareil photo DE NIVEAU (verticales droites) placé plus bas que le bloc, cadrage par décentrement
# (d'où le bord supérieur qui fuit vers le bas à droite, comme sur la photo). PXMM = largeur de l'image / 100.
YAW = math.radians(float(os.environ.get('YAW', '44')))
TQ_DIR = Vector((-math.sin(YAW), 0, math.cos(YAW)))
VUES['tq'] = (-TQ_DIR, Vector((0, 1, 0)), (float(os.environ.get('CHAMP', '14')), 0), Vector((-0.2, IP.top(float(os.environ.get('YCAM', '75'))), T / 2)))
fwd, up, (fw, fh), c = VUES[VUE]
PERSP = VUE == 'tq'
camd = bpy.data.cameras.new('cam'); camd.type = 'PERSP' if PERSP else 'ORTHO'; cam = bpy.data.objects.new('cam', camd)
sc.collection.objects.link(cam); sc.camera = cam
DIST = float(os.environ.get('DIST', '22')) if PERSP else 60
cam.location = c - fwd * DIST; camd.clip_start = 1; camd.clip_end = 200
vz = -fwd; vy = (up - up.dot(vz) * vz).normalized(); vx = vy.cross(vz)
cam.rotation_euler = Matrix((vx, vy, vz)).transposed().to_euler()
rx, ry = (round(PXMM * 100), round(PXMM * 100 * 9 / 16)) if PERSP else (round(fw * 10 * PXMM), round(fh * 10 * PXMM))
sc.render.resolution_x, sc.render.resolution_y = rx, ry
camd.sensor_fit = 'HORIZONTAL' if rx >= ry else 'VERTICAL'; camd.ortho_scale = max(fw, fh)
if PERSP:
    camd.sensor_width = 36; camd.lens = 36 * DIST / fw
    camd.shift_y = (IP.top(float(os.environ.get('CIBLE', '30'))) - c.y) / fw

def area(nm, loc, size, energy, tgt, sy=None):
    ld = bpy.data.lights.new(nm, 'AREA'); ld.size = size; ld.energy = energy
    if sy: ld.shape = 'RECTANGLE'; ld.size_y = sy
    lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lo.location = loc
    lo.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
ECL = os.environ.get('ECLAIRAGE', 'apple' if PERSP else 'controle')
if ECL == 'controle':
    # boîte à lumière au-dessus de l'appareil photo (côté haut du téléphone) + grande face douce côté caméra
    area('haut', c + up * 30 - fwd * 25, 40, float(os.environ.get('E_HAUT', '6000')), c, sy=20)
    area('face', c - fwd * 40, 30, float(os.environ.get('E_FACE', '2500')), c, sy=30)
else:
    # studio « produit » (lu sur les reflets de la photo 58) : fond clair, grande source à gauche ET en arrière du
    # téléphone (c'est elle que reflète le flanc satiné tourné vers l'objectif), grande source douce à droite côté
    # objectif (reflétée par le dos), boîte à lumière au-dessus (liseré du bord supérieur)
    # environnement : clair au-dessus, sombre à hauteur de l'objectif (les verres noirs ne reflètent pas de blanc)
    tc = nt.nodes.new('ShaderNodeTexCoord'); sxyz = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Generated'], sxyz.inputs[0])
    mr = nt.nodes.new('ShaderNodeMapRange'); mr.interpolation_type = 'SMOOTHSTEP'
    mr.inputs['From Min'].default_value = 0.05; mr.inputs['From Max'].default_value = 0.6
    mr.inputs['To Min'].default_value = float(os.environ.get('FOND_BAS', '0.06')); mr.inputs['To Max'].default_value = float(os.environ.get('FOND', '1.8'))
    # +y = haut du téléphone = « au-dessus » dans cette scène
    nt.links.new(sxyz.outputs['Y'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], bg.inputs['Strength'])
    P = Vector((0, IP.top(40.0), T))
    area('dessus', P + Vector((-8, 45, 10)), 50, float(os.environ.get('E_HAUT', '12000')), P, sy=30)
    area('flanc', P + Vector((-40, 8, -22)), 40, float(os.environ.get('E_FLANC', '30000')), P, sy=60)
    area('dos', P + Vector((26, 40, 26)), 45, float(os.environ.get('E_DOS', '40000')), P, sy=45)

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.use_denoising = False
sc.cycles.max_bounces = 12; sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 8; sc.cycles.sample_clamp_indirect = 8
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Base Contrast'
sc.view_settings.exposure = float(os.environ.get('EXPO', '0.0'))
OUT = os.path.join(D, 'output'); tag = 'vue_' + VUE
paths = O.setup_passes(sc, OUT, tag); sc.render.filepath = os.path.join(OUT, f'_{tag}_brut.png')
import time; t0 = time.time(); bpy.ops.render.render(write_still=True); print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
O.denoise(sc, paths, os.path.join(OUT, os.environ.get('NOM', f'vue_{VUE}_{COL}') + '.png'), tag)
