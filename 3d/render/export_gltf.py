"""Export glTF (GLB) de l'iPhone 18 Pro pour le web (Three.js).

Blender 5.x conseillé (exporteur glTF à jour) :
    /opt/bpy53/bin/python export_gltf.py -- bleu [SEGS]
    blender -b -P export_gltf.py -- blanc

- booléens et biseaux appliqués (maillages propres, sans modificateurs) ;
- unités converties en mètres (1 unité Blender = 1 cm ici) ;
- SEGS : nombre de segments des pièces tournées (160 en rendu photo, 96 par défaut pour le web) ;
- écrit 3d/web/iphone18pro_{coloris}.glb + un rapport JSON (triangles par pièce, matériaux).
Les rendus photo restent faits par iphone18pro.py : ce fichier ne sert qu'au modèle web.
"""
import bpy, sys, os, json
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import iphone18pro as IP

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
COL = argv[0] if argv else 'bleu'
SEGS = int(argv[1]) if len(argv) > 1 else 96
OUT = os.path.join(os.path.dirname(D), 'web'); os.makedirs(OUT, exist_ok=True)

if hasattr(bpy.ops.wm, 'read_factory_settings'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

# moins de segments sur les pièces tournées (invisible à l'écran, ~40 % de triangles en moins)
_lathe = IP.lathe
def lathe_web(*a, **k):
    k['segs'] = min(k.get('segs', 160), SEGS); return _lathe(*a, **k)
IP.lathe = lathe_web

root = IP.build_iphone(sc, coloris=COL, name='iphone18pro_' + COL)

# appliquer tous les modificateurs (booléens EXACT, biseaux) puis supprimer le découpeur
dg = bpy.context.evaluated_depsgraph_get()
cut = bpy.data.objects.get('decoupe_bloc')
rapport = {'coloris': COL, 'segments': SEGS, 'pieces': {}, 'materiaux': {}}
for ob in [o for o in sc.objects if o.type == 'MESH' and o is not cut]:
    if ob.modifiers:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)
if cut: bpy.data.objects.remove(cut)

tri_total = 0
for ob in [o for o in sc.objects if o.type == 'MESH']:
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles); tri_total += n
    rapport['pieces'][ob.name] = n
    for s in me.materials:
        if s: rapport['materiaux'][s.name] = rapport['materiaux'].get(s.name, 0) + n
rapport['triangles'] = tri_total

root.scale = (0.01, 0.01, 0.01)        # cm -> m
path = os.path.join(OUT, f'iphone18pro_{COL}.glb')
kw = dict(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
          export_cameras=False, export_lights=False, export_extras=True)
bpy.ops.export_scene.gltf(**kw)
rapport['octets'] = os.path.getsize(path)
json.dump(rapport, open(os.path.join(OUT, f'iphone18pro_{COL}.json'), 'w'), indent=1, ensure_ascii=False)
print('EXPORT', path, rapport['octets'], 'octets,', tri_total, 'triangles')
