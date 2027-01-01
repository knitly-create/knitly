import bpy, os, math
from mathutils import Vector
E = os.environ.get
D = '/tmp/claude-0/s/063367431828/scratchpad/sac3d/'
bpy.ops.wm.open_mainfile(filepath=E('SRC'))
sc = bpy.context.scene
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(((x+0.055)/1.055)**2.4 if x > 0.04045 else x/12.92 for x in c) + (1,)
sac = bpy.data.objects['sac_final']
bpy.context.view_layer.objects.active = sac; sac.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
sac.rotation_euler.z = math.radians(float(E('ROT','-14')))
for p in sac.data.polygons: p.use_smooth = True
# lissage léger : enlève le grain de la simulation, garde les plis
m = sac.modifiers.new('lisse','SMOOTH'); m.factor = float(E('SMF','0.6')); m.iterations = int(E('SMI','4'))
m = sac.modifiers.new('sub','SUBSURF'); m.levels = 1; m.render_levels = 2
m = sac.modifiers.new('ep','SOLIDIFY'); m.thickness = 0.00012; m.offset = 1
# ---------- matières ----------
def nd(nt, t, loc, **kw):
    n = nt.nodes.new(t); n.location = loc
    for k, v in kw.items(): setattr(n, k, v)
    return n
def plastique(nom, encre):
    mat = bpy.data.materials.new(nom); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear(); L = nt.links
    out = nd(nt, 'ShaderNodeOutputMaterial', (900, 0))
    tc = nd(nt, 'ShaderNodeTexCoord', (-1200, 0))
    # film : noir Knitly #16140F, satiné, grain très fin
    pb = nd(nt, 'ShaderNodeBsdfPrincipled', (200, 200))
    pb.inputs['Base Color'].default_value = srgb(E('NOIR','#16140F'))
    n1 = nd(nt, 'ShaderNodeTexNoise', (-900, 300)); n1.inputs['Scale'].default_value = 1400; n1.inputs['Detail'].default_value = 4
    n2 = nd(nt, 'ShaderNodeTexNoise', (-900, 0)); n2.inputs['Scale'].default_value = 35; n2.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], n1.inputs['Vector']); L.new(tc.outputs['Object'], n2.inputs['Vector'])
    rr = nd(nt, 'ShaderNodeMapRange', (-500, 350)); rr.inputs[3].default_value = float(E('RUG','0.36'))-0.04; rr.inputs[4].default_value = float(E('RUG','0.36'))+0.05
    L.new(n2.outputs['Fac'], rr.inputs[0]); L.new(rr.outputs[0], pb.inputs['Roughness'])
    b1 = nd(nt, 'ShaderNodeBump', (-300, 0)); b1.inputs['Strength'].default_value = 0.035; b1.inputs['Distance'].default_value = 0.0002
    b2 = nd(nt, 'ShaderNodeBump', (-100, -100)); b2.inputs['Strength'].default_value = 0.08; b2.inputs['Distance'].default_value = 0.0006
    L.new(n1.outputs['Fac'], b1.inputs['Height']); L.new(n2.outputs['Fac'], b2.inputs['Height']); L.new(b1.outputs['Normal'], b2.inputs['Normal'])
    nrm = b2.outputs['Normal']
    if encre and E('BUMPTEX'):   # relief imprimé sur la face visible (rabat, étiquette)
        ib = nd(nt, 'ShaderNodeTexImage', (-500, -200)); ib.image = bpy.data.images.load(E('BUMPTEX')); ib.image.colorspace_settings.name = 'Non-Color'; ib.interpolation = 'Cubic'
        L.new(tc.outputs['UV'], ib.inputs['Vector'])
        b3 = nd(nt, 'ShaderNodeBump', (50, -200)); b3.inputs['Strength'].default_value = float(E('BUMPS','1')); b3.inputs['Distance'].default_value = float(E('BUMPD','0.0002'))
        L.new(ib.outputs['Color'], b3.inputs['Height']); L.new(b2.outputs['Normal'], b3.inputs['Normal']); nrm = b3.outputs['Normal']
    L.new(nrm, pb.inputs['Normal'])
    if not encre:
        L.new(pb.outputs[0], out.inputs[0]); return mat
    # impression : logo officiel (crème #F3F0E9, rose #ED3574), encre un peu plus mate
    im = nd(nt, 'ShaderNodeTexImage', (-500, -400)); im.image = bpy.data.images.load(E('TEX', D+'face_avant.png')); im.interpolation = 'Cubic'
    L.new(tc.outputs['UV'], im.inputs['Vector'])
    pi = nd(nt, 'ShaderNodeBsdfPrincipled', (200, -400))
    L.new(im.outputs['Color'], pi.inputs['Base Color']); pi.inputs['Roughness'].default_value = float(E('RUGE','0.5'))
    L.new(nrm, pi.inputs['Normal'])
    mx = nd(nt, 'ShaderNodeMixShader', (600, 0))
    L.new(im.outputs['Alpha'], mx.inputs[0]); L.new(pb.outputs[0], mx.inputs[1]); L.new(pi.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs[0]); return mat
_idx = [0]*len(sac.data.polygons); sac.data.polygons.foreach_get('material_index', _idx)
sac.data.materials.clear()   # remet les indices à 0 : on les restaure juste après
sac.data.materials.append(plastique('face_logo', True)); sac.data.materials.append(plastique('face_dos', False))
sac.data.polygons.foreach_set('material_index', _idx); sac.data.update()
# ---------- studio ----------
bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0)); sol = bpy.context.object
ms = bpy.data.materials.new('fond'); ms.use_nodes = True
bs = ms.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = srgb(E('FOND','#E6E2DA')); bs.inputs['Roughness'].default_value = 0.8
sol.data.materials.append(ms)
def lampe(nom, loc, taille, watts, forme='RECTANGLE', t2=None, cible=(0,0,0)):
    l = bpy.data.lights.new(nom, 'AREA'); l.shape = forme; l.size = taille; l.energy = watts
    if t2: l.size_y = t2
    o = bpy.data.objects.new(nom, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(cible) - Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
f = float
lampe('cle', (f(E('KX','0.55')), f(E('KY','0.85')), f(E('KZ','1.15'))), 1.4, f(E('KW','260')), t2=0.9)
lampe('remplissage', (-0.9, -0.7, 1.0), 1.6, f(E('FW','70')), t2=1.2)
lampe('contre', (-0.7, 0.75, 0.3), 1.6, f(E('RW','45')), t2=0.18)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.5, 0.5, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = f(E('WW','0.12'))
# ---------- appareil ----------
cam = bpy.data.cameras.new('cam'); cam.lens = f(E('LENS','85'))
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
el = math.radians(f(E('EL','48'))); az = math.radians(f(E('AZ','-10'))); d = f(E('DIST','1.2'))
tgt = Vector((0, f(E('TY','0.0')), 0.008))
co.location = tgt + Vector((d*math.cos(el)*math.sin(az), -d*math.cos(el)*math.cos(az), d*math.sin(el)))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z','Y').to_euler()
cam.dof.use_dof = True; cam.dof.focus_distance = d; cam.dof.aperture_fstop = f(E('FSTOP','9'))
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = int(E('SPP','96')); sc.cycles.use_denoising = True; sc.cycles.adaptive_threshold = 0.01
r.resolution_x, r.resolution_y = 1600, 2000; r.resolution_percentage = int(E('PCT','50'))
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = f(E('EXPO','0'))
r.image_settings.file_format = 'PNG'; r.filepath = E('OUTP')
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=E('OUTP').replace('.png','.blend'))
