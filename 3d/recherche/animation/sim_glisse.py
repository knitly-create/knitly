# test représentatif d'une insertion : le téléphone apparaît plus haut entre les deux épaisseurs puis GLISSE jusqu'à sa
# place (bosse qui se déplace dans le tricot). Copie de pochette_v2.simulate() avec un autre mouvement ; rien de validé
# n'est écrit. Enregistre les positions de chaque image.
import bpy, os, sys, time, numpy as np
S = os.environ.get('ANIM_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donnees')); os.makedirs(S + '/web', exist_ok=True)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'render')); sys.argv = ['x', '--', 'sim']
import pochette_v2 as PV, iphone18pro as IP
DY = float(os.environ.get('DY', '9.0')); F = int(os.environ.get('NF', '150'))
sc = PV.reset(); tube = PV.build_tube(sc)
col = PV.slab('collision_tel', PV.PH_W, PV.PH_H, PV.PH_R, PV.PH_T, 0.0, seg=12)
pl = IP.COLLIDE['plateau']
bump = PV.prism('collision_plateau', IP.rr_centers(pl[0], pl[1], pl[2], pl[3], pl[4], seg=8), PV.PH_T - 0.05, PV.PH_T + pl[5])
rings = []
for k, (x, y) in enumerate(IP.COLLIDE['lenses']):
    bpy.ops.mesh.primitive_cylinder_add(radius=IP.COLLIDE['ring_r'], vertices=32, depth=IP.COLLIDE['ring_h'] + 0.05,
                                        location=(x, y, PV.PH_T + pl[5] + (IP.COLLIDE['ring_h'] - 0.05) / 2))
    r = bpy.context.object; rings.append(r)
x0, y0, z0 = PV.phone_root_location()
for o in [col, bump] + rings:
    if o in rings:
        for v in o.data.vertices: v.co += o.location
        o.location = (0, 0, 0)
    o.location = (x0, y0 + DY, z0); o.keyframe_insert('location', frame=1)
    o.scale = (0.72, 0.97, 0.03); o.keyframe_insert('scale', frame=1)
    o.scale = (1, 1, 1); o.keyframe_insert('scale', frame=35)
    o.location = (x0, y0 + DY, z0); o.keyframe_insert('location', frame=45)
    o.location = (x0, y0, z0); o.keyframe_insert('location', frame=F - 25)
    o.modifiers.new('col', 'COLLISION'); o.collision.thickness_outer = 0.03; o.collision.cloth_friction = 4
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, PV.TABLE_Z)); table = bpy.context.object
table.modifiers.new('col', 'COLLISION'); table.collision.thickness_outer = 0.02; table.collision.cloth_friction = 12
cl = tube.modifiers.new('tissu', 'CLOTH'); s = cl.settings
s.quality = 12; s.mass = 0.05; s.air_damping = 1.5
s.tension_stiffness = 6; s.compression_stiffness = 4; s.shear_stiffness = 3; s.bending_stiffness = 0.09
s.tension_damping = 8; s.compression_damping = 8; s.bending_damping = 0.5
s.vertex_group_mass = 'pin_fente'; s.pin_stiffness = 0.6
s.rest_shape_key = tube.data.shape_keys.key_blocks['repos']
cc = cl.collision_settings; cc.collision_quality = 5; cc.distance_min = 0.03
cc.use_self_collision = True; cc.self_distance_min = 0.022; cc.self_friction = 8
cl.point_cache.frame_start = 1; cl.point_cache.frame_end = F; sc.frame_start, sc.frame_end = 1, F
fr = []; t0 = time.time()
for f in range(1, F + 1):
    sc.frame_set(f); dg = bpy.context.evaluated_depsgraph_get(); me = tube.evaluated_get(dg).to_mesh()
    a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); fr.append(a.reshape(-1, 3).copy())
    tube.evaluated_get(dg).to_mesh_clear()
    if f % 25 == 0: print('frame', f, round(time.time() - t0), 's', flush=True)
np.save(S + '/frames_glisse.npy', np.stack(fr)); print('FRAMES', len(fr), 'SIM_SECONDS', round(time.time() - t0, 1), flush=True)
