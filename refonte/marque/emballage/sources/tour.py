# Sac d'envoi debout, vu tout autour (face, profil, dos) : images fixes ou tour complet animé.
import bpy, os, math
from mathutils import Vector
E = os.environ.get; f = float
bpy.ops.wm.open_mainfile(filepath=E('SRC'))
sc = bpy.context.scene
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x+0.055)/1.055)**2.4 if x > 0.04045 else x/12.92 for x in c) + (1,)
sac = bpy.data.objects['sac_final']
bpy.context.view_layer.objects.active = sac; sac.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
for p in sac.data.polygons: p.use_smooth = True
m = sac.modifiers.new('lisse','SMOOTH'); m.factor = 0.6; m.iterations = 4
m = sac.modifiers.new('sub','SUBSURF'); m.levels = 1; m.render_levels = 2
m = sac.modifiers.new('ep','SOLIDIFY'); m.thickness = 0.00012; m.offset = 1
def nd(nt, t, loc, **kw):
    n = nt.nodes.new(t); n.location = loc
    for k, v in kw.items(): setattr(n, k, v)
    return n
def plastique(nom, tex, relief):
    mat = bpy.data.materials.new(nom); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear(); L = nt.links
    out = nd(nt, 'ShaderNodeOutputMaterial', (900, 0)); tc = nd(nt, 'ShaderNodeTexCoord', (-1200, 0))
    pb = nd(nt, 'ShaderNodeBsdfPrincipled', (200, 200)); pb.inputs['Base Color'].default_value = srgb(E('DOSCOL','#641A2E') if nom == 'face_dos' else E('NOIR','#641A2E'))
    n1 = nd(nt, 'ShaderNodeTexNoise', (-900, 300)); n1.inputs['Scale'].default_value = 1400; n1.inputs['Detail'].default_value = 4
    n2 = nd(nt, 'ShaderNodeTexNoise', (-900, 0)); n2.inputs['Scale'].default_value = 35; n2.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], n1.inputs['Vector']); L.new(tc.outputs['Object'], n2.inputs['Vector'])
    R = f(E('RUG','0.32')); rr = nd(nt, 'ShaderNodeMapRange', (-500, 350)); rr.inputs[3].default_value = R-0.04; rr.inputs[4].default_value = R+0.05
    L.new(n2.outputs['Fac'], rr.inputs[0]); L.new(rr.outputs[0], pb.inputs['Roughness'])
    b1 = nd(nt, 'ShaderNodeBump', (-300, 0)); b1.inputs['Strength'].default_value = 0.035; b1.inputs['Distance'].default_value = 0.0002
    b2 = nd(nt, 'ShaderNodeBump', (-100, -100)); b2.inputs['Strength'].default_value = 0.08; b2.inputs['Distance'].default_value = 0.0006
    L.new(n1.outputs['Fac'], b1.inputs['Height']); L.new(n2.outputs['Fac'], b2.inputs['Height']); L.new(b1.outputs['Normal'], b2.inputs['Normal'])
    nrm = b2.outputs['Normal']
    if relief:
        ib = nd(nt, 'ShaderNodeTexImage', (-500, -200)); ib.image = bpy.data.images.load(relief); ib.image.colorspace_settings.name = 'Non-Color'
        L.new(tc.outputs['UV'], ib.inputs['Vector'])
        b3 = nd(nt, 'ShaderNodeBump', (50, -200)); b3.inputs['Distance'].default_value = 0.0005
        L.new(ib.outputs['Color'], b3.inputs['Height']); L.new(nrm, b3.inputs['Normal']); nrm = b3.outputs['Normal']
    L.new(nrm, pb.inputs['Normal'])
    if not tex:
        L.new(pb.outputs[0], out.inputs[0]); return mat
    im = nd(nt, 'ShaderNodeTexImage', (-500, -400)); im.image = bpy.data.images.load(tex); im.interpolation = 'Cubic'
    L.new(tc.outputs['UV'], im.inputs['Vector'])
    pi = nd(nt, 'ShaderNodeBsdfPrincipled', (200, -400)); L.new(im.outputs['Color'], pi.inputs['Base Color']); pi.inputs['Roughness'].default_value = 0.5
    L.new(nrm, pi.inputs['Normal'])
    mx = nd(nt, 'ShaderNodeMixShader', (600, 0)); L.new(im.outputs['Alpha'], mx.inputs[0]); L.new(pb.outputs[0], mx.inputs[1]); L.new(pi.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs[0]); return mat
_idx = [0]*len(sac.data.polygons); sac.data.polygons.foreach_get('material_index', _idx)
sac.data.materials.clear()   # remet les indices à 0 : on les restaure juste après
sac.data.materials.append(plastique('face_avant', E('TEX'), None))
sac.data.materials.append(plastique('face_dos', E('DOSTEX'), E('DOSBUMP')))
sac.data.polygons.foreach_set('material_index', _idx); sac.data.update()
# debout : la face avant regarde -Y (l'appareil), l'ouverture en haut
sac.rotation_euler = (math.radians(90), 0, 0)
bpy.context.view_layer.update()
pts = [sac.matrix_world @ Vector(c) for c in sac.bound_box]
cx = sum(p.x for p in pts)/8; cy = sum(p.y for p in pts)/8; zmin = min(p.z for p in pts); zmax = min(max(p.z for p in pts), 9)
piv = bpy.data.objects.new('pivot', None); sc.collection.objects.link(piv)
H0 = f(E('LEVE','0.012'))
sac.location = (-cx, -cy, H0 - zmin); sac.parent = piv
hc = H0 + (zmax - zmin)/2                      # hauteur du centre du sac
N = int(E('FRAMES','96')); sc.frame_start, sc.frame_end = 1, N
if E('ANIM'):
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
    piv.rotation_euler.z = 0; piv.keyframe_insert('rotation_euler', index=2, frame=1)
    piv.rotation_euler.z = math.radians(360*N/(N)); piv.keyframe_insert('rotation_euler', index=2, frame=N+1)
    for fc in piv.animation_data.action.fcurves if hasattr(piv.animation_data.action,'fcurves') else []:
        for k in fc.keyframe_points: k.interpolation = 'LINEAR'
    try:
        for k in piv.animation_data.action.layers[0].strips[0].channelbags[0].fcurves[0].keyframe_points: k.interpolation = 'LINEAR'
    except Exception: pass
else:
    piv.rotation_euler.z = math.radians(f(E('ANGLE','0')))
# sol qui ne garde que l'ombre (fond crème ajouté ensuite)
bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0)); sol = bpy.context.object; sol.is_shadow_catcher = True
def lampe(nom, loc, taille, watts, t2=None, cible=(0,0,0.2)):
    l = bpy.data.lights.new(nom, 'AREA'); l.shape = 'RECTANGLE'; l.size = taille; l.energy = watts
    if t2: l.size_y = t2
    o = bpy.data.objects.new(nom, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(cible) - Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
lampe('cle', (0.8, -1.3, 1.3), 2.0, f(E('KW','80')), 1.3, (0, 0, hc))
lampe('remplissage', (-1.2, -1.0, 0.8), 1.8, f(E('FW','16')), 1.4, (0, 0, hc))
lampe('contre', (0.2, 1.3, 1.1), 1.6, f(E('RW','30')), 0.3, (0, 0, hc))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.5, 0.5, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = f(E('WW','0.08'))
cam = bpy.data.cameras.new('cam'); cam.lens = 85
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
el = math.radians(f(E('EL','8'))); d = f(E('DIST','1.25'))
tgt = Vector((0, 0, hc - 0.02)); co.location = tgt + Vector((0, -d*math.cos(el), d*math.sin(el)))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z','Y').to_euler()
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; r.film_transparent = True
sc.cycles.samples = int(E('SPP','64')); sc.cycles.use_denoising = True; sc.cycles.adaptive_threshold = 0.01
r.resolution_x, r.resolution_y = int(E('RX','1200')), int(E('RY','1500')); r.resolution_percentage = 100
sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = f(E('EXPO','-0.5'))
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = E('OUTP')
print('centre', hc, 'hauteur', zmax - zmin)
bpy.ops.render.render(write_still=not E('ANIM'), animation=bool(E('ANIM')))
