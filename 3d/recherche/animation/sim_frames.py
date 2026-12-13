# rejoue la simulation validée de pochette_v2 (téléphone qui grandit entre les épaisseurs) SANS toucher aux fichiers
# validés : sortie dans le dossier scratch ; enregistre les positions de chaque image pour comparer les méthodes web
import bpy, os, sys, time, numpy as np
S = os.environ.get('ANIM_DIR', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donnees')); os.makedirs(S + '/web', exist_ok=True)
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'render'))
sys.argv = ['x', '--', 'sim']
import pochette_v2 as PV
PV.OUT = S                                  # la .blend de fin va dans le scratch, pas dans output/
frames = {}
@bpy.app.handlers.persistent          # survit au read_factory_settings de simulate()
def capture(scene, dg=None):
    ob = scene.objects.get('pochette')
    if ob is None: return
    dg = bpy.context.evaluated_depsgraph_get(); me = ob.evaluated_get(dg).to_mesh()
    a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a)
    frames[scene.frame_current] = a.reshape(-1, 3).copy(); ob.evaluated_get(dg).to_mesh_clear()
bpy.app.handlers.frame_change_post.append(capture)
t0 = time.time(); PV.simulate(); dt = time.time() - t0
k = sorted(frames); P = np.stack([frames[f] for f in k])
np.save(os.path.join(S, 'frames.npy'), P)
print('FRAMES', P.shape, 'SIM_SECONDS', round(dt, 1), flush=True)
