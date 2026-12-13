# topologie de la pochette simulée (même ordre de sommets que frames.npy) : triangles + UV -> fichiers binaires
import bpy, numpy as np, json, os
S = os.environ.get('ANIM_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donnees')); os.makedirs(S + '/web', exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=S + '/pochette_v2.blend')
ob = bpy.data.objects['pochette_sim']; me = ob.data; me.calc_loop_triangles()
tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tri)
# UV par sommet (la pochette a des coutures UV : on duplique les sommets de couture côté web plus tard ; ici UV du premier coin)
uv = np.zeros((len(me.vertices), 2), np.float32); lu = me.uv_layers.active.data
lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
luv = np.empty(len(me.loops) * 2, np.float32); lu.foreach_get('uv', luv); uv[lv] = luv.reshape(-1, 2)
tri.astype(np.uint32).tofile(S + '/web/tri.bin'); uv.tofile(S + '/web/uv.bin')
json.dump({'verts': len(me.vertices), 'tris': len(tri) // 3}, open(S + '/web/topo.json', 'w')); print('TOPO', len(me.vertices), len(tri) // 3)
