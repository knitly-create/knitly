# Sac d'envoi Knitly : simulation tissu (échelle x10 pour la stabilité), puis export du maillage
import bpy, bmesh, os, math, sys
from mathutils import Vector
P = dict(step=float(os.environ.get('STEP','0.04')), press=float(os.environ.get('PRESS','20')),
         mass=float(os.environ.get('MASS','0.02')), bend=float(os.environ.get('BEND','8')),
         frames=int(os.environ.get('FRAMES','80')), selfc=os.environ.get('SELFC','1')=='1',
         out=os.environ.get('OUT','/tmp/claude-0/s/063367431828/scratchpad/sac3d/sac_sim.blend'))
print(P)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
W, H = 2.5, 3.4          # 25 x 34 cm à l'échelle x10
nx, ny = round(W/P['step']), round(H/P['step'])
zb, zs, zt = 0.02, 0.03, 0.07
import random; rnd = random.Random(int(os.environ.get('SEED','3')))
bm = bmesh.new()
uvl = bm.loops.layers.uv.new('UVMap')
top, bot = {}, {}
for j in range(ny+1):
    for i in range(nx+1):
        x = -W/2 + W*i/nx; y = -H/2 + H*j/ny
        edge = i in (0, nx) or j in (0, ny)
        if edge:
            v = bm.verts.new((x, y, zs)); top[i,j] = bot[i,j] = v
        else:
            top[i,j] = bm.verts.new((x, y, zt + rnd.uniform(-1,1)*float(os.environ.get('NOISE','0.006')))); bot[i,j] = bm.verts.new((x, y, zb))
bm.verts.ensure_lookup_table()
for j in range(ny):
    for i in range(nx):
        q = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
        f = bm.faces.new([top[k] for k in q]); f.material_index = 0
        for l, k in zip(f.loops, q): l[uvl].uv = (k[0]/nx, k[1]/ny)
        f = bm.faces.new([bot[k] for k in reversed(q)]); f.material_index = 1
        for l, k in zip(f.loops, reversed(q)): l[uvl].uv = (k[0]/nx, k[1]/ny)
bm.verts.index_update()
ids = sorted({top[k].index for k in top if k[0] in (0,nx) or k[1] in (0,ny)})
me = bpy.data.meshes.new('sac'); bm.to_mesh(me); bm.free()
sac = bpy.data.objects.new('sac', me); sc.collection.objects.link(sac)
# groupe de sommets : bord (pour repérer la couture après)
vg = sac.vertex_groups.new(name='bord')
vg.add(ids, 1.0, 'REPLACE')
# sol
bpy.ops.mesh.primitive_plane_add(size=20, location=(0,0,0)); sol = bpy.context.object; sol.name='sol'
bpy.ops.object.modifier_add(type='COLLISION'); sol.collision.thickness_outer = 0.005
# le contenu : pochette pliée, bloc arrondi 17,5 x 10,5 x 2 cm, un peu sous le centre
# le contenu : pochette en maille pliée = coussin souple (bords arrondis), posé sous le centre
PW_, PH_, PZ_, R_ = float(os.environ.get('PW','1.55')), float(os.environ.get('PH','0.95')), float(os.environ.get('PZ','0.12')), float(os.environ.get('PR','0.32'))
bmc = bmesh.new(); gx, gy = 62, 38; T = {}; B = {}; Z0 = 0.03
for j in range(gy+1):
    for i in range(gx+1):
        x = -PW_/2 + PW_*i/gx; y = -PH_/2 + PH_*j/gy
        d = min(PW_/2-abs(x), PH_/2-abs(y)); f = min(1.0, max(0.0, d/R_))
        z = Z0 + (PZ_-Z0)*math.sqrt(max(0.0, 1-(1-f)**2))
        T[i,j] = bmc.verts.new((x, y, z)); B[i,j] = bmc.verts.new((x, y, 0.0))
for j in range(gy):
    for i in range(gx):
        q = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
        bmc.faces.new([T[k] for k in q]); bmc.faces.new([B[k] for k in reversed(q)])
ring = [(i,0) for i in range(gx)] + [(gx,j) for j in range(gy)] + [(i,gy) for i in range(gx,0,-1)] + [(0,j) for j in range(gy,0,-1)]
for a_, b_ in zip(ring, ring[1:]+ring[:1]):
    bmc.faces.new([B[a_], B[b_], T[b_], T[a_]])
bmesh.ops.recalc_face_normals(bmc, faces=bmc.faces)
mc = bpy.data.meshes.new('contenu'); bmc.to_mesh(mc); bmc.free()
pr = bpy.data.objects.new('contenu', mc); sc.collection.objects.link(pr)
pr.location = (0.05, float(os.environ.get('PY','-0.62')), 0.045); pr.rotation_euler = (0, 0, math.radians(float(os.environ.get('PROT','5'))))
for pp in mc.polygons: pp.use_smooth = True
bpy.context.view_layer.objects.active = pr
pr.modifiers.new('col', 'COLLISION'); pr.collision.thickness_outer = 0.01
pr.scale = (0.97, 0.97, 0.08)
pr.keyframe_insert('scale', frame=1)
pr.scale = (1, 1, 1)
pr.keyframe_insert('scale', frame=30)
# tissu = film plastique
cm = sac.modifiers.new('cloth', 'CLOTH'); s = cm.settings; c = cm.collision_settings
s.quality = 10; s.mass = P['mass']; s.air_damping = 1.5
s.tension_stiffness = float(os.environ.get('TENS','300')); s.compression_stiffness = float(os.environ.get('TENS','300')); s.shear_stiffness = float(os.environ.get('SHEAR','150')); s.bending_stiffness = P['bend']
s.tension_damping = 10; s.compression_damping = 10; s.shear_damping = 10; s.bending_damping = 1
s.use_pressure = P['press'] > 0; s.uniform_pressure_force = P['press']
c.collision_quality = 4; c.distance_min = 0.01
c.use_self_collision = P['selfc']; c.self_distance_min = float(os.environ.get('SELFD','0.006')); c.self_friction = 5
c.friction = 8
sc.frame_start = 1; sc.frame_end = P['frames']
cm.point_cache.frame_start = 1; cm.point_cache.frame_end = P['frames']
import time; t0 = time.time()
for f in range(1, P['frames']+1):
    sc.frame_set(f)
    if f % 10 == 0: print('frame', f, round(time.time()-t0,1), 's', flush=True)
dg = bpy.context.evaluated_depsgraph_get()
ev = sac.evaluated_get(dg)
nm = bpy.data.meshes.new_from_object(ev)
res = bpy.data.objects.new('sac_final', nm); sc.collection.objects.link(res)
for vgi in sac.vertex_groups: pass
res.vertex_groups.new(name='bord').add(ids, 1.0, 'REPLACE')
res['nx'] = nx; res['ny'] = ny
bpy.data.objects.remove(sac)
bpy.data.objects.remove(pr)
bpy.data.objects.remove(sol)
res.scale = (0.1, 0.1, 0.1)
bpy.ops.wm.save_as_mainfile(filepath=P['out'])
print('ok', P['out'], round(time.time()-t0,1))
