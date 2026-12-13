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
os.environ.setdefault('IPHONE_GEOM', '1')   # modèle de la scène web validée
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

import bmesh, math
# 1) bandes d'antenne : vraie géométrie (le masque du rendu photo ne passe pas en glTF)
corps = bpy.data.objects['corps']; alu = corps.data.materials[0]
nt = alu.node_tree; nt.links.new(nt.nodes['Principled BSDF'].outputs[0], nt.nodes['Material Output'].inputs['Surface'])
ant = IP.principled('antenne_' + COL, IP.COLORIS[COL]['antenne'], 0.45, spec=0.4)
corps.data.materials.append(ant); I_ANT = len(corps.data.materials) - 1   # (le booléen a ajouté un emplacement vide)
bm = bmesh.new(); bm.from_mesh(corps.data)
BANDE = 0.045
BANDES = getattr(IP, 'BANDES', (16.0, 134.0)) if IP.GEOM >= 2 else (16.0, 134.0)
for y0 in (IP.top(BANDES[0]), IP.top(BANDES[1])):
    for yc in (y0 - BANDE, y0 + BANDE):
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, yc, 0), plane_no=(0, 1, 0))
bm.normal_update()
for f in bm.faces:
    c = f.calc_center_median()
    if abs(f.normal.z) < 0.75 and any(abs(c.y - y0) < BANDE for y0 in (IP.top(BANDES[0]), IP.top(BANDES[1]))):
        f.material_index = I_ANT
bm.to_mesh(corps.data); bm.free()
# 2) UV cylindriques sur les pièces tournées : la tangente suit le cercle -> brossage circulaire (anisotropie) exact
for ob in [o for o in sc.objects if o.type == 'MESH']:
    me = ob.data
    if me.uv_layers or ob.name.startswith(('corps', 'ecran', 'plateau', 'verre', 'joint', 'logo')): continue
    uvl = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        us = []
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            us.append((math.atan2(co.y, co.x) / (2 * math.pi)) % 1.0)
        if max(us) - min(us) > 0.5: us = [u + 1.0 if u < 0.5 else u for u in us]
        for li, u in zip(p.loop_indices, us):
            co = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = (u, math.hypot(co.x, co.y))
# 3) faces arrière masquées sur les volumes fermés (moins de calcul, pas d'artefacts)
for m in {s.material for o in sc.objects if o.type == 'MESH' and o.name.startswith(('corps', 'plateau', 'verre', 'joint', 'logo', 'ecran', 'action', 'volume', 'bouton')) for s in o.material_slots if s.material}:
    m.use_backface_culling = True

tri_total = 0
for ob in [o for o in sc.objects if o.type == 'MESH']:
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles); tri_total += n
    rapport['pieces'][ob.name] = n
    for t in me.loop_triangles:
        s = me.materials[t.material_index] if t.material_index < len(me.materials) else None
        if s: rapport['materiaux'][s.name] = rapport['materiaux'].get(s.name, 0) + 1
rapport['triangles'] = tri_total

root.scale = (0.01, 0.01, 0.01)        # cm -> m
SUF = '_geom2' if IP.GEOM >= 2 else ''              # GEOM 2 : fichiers à part, l'export GEOM 1 reste tel quel
path = os.path.join(OUT, f'iphone18pro{SUF}_{COL}.glb')
kw = dict(filepath=path, export_format='GLB', export_apply=True, export_yup=True,
          export_cameras=False, export_lights=False, export_extras=True, export_tangents=True)
bpy.ops.export_scene.gltf(**kw)
rapport['octets'] = os.path.getsize(path)
json.dump(rapport, open(os.path.join(OUT, f'iphone18pro{SUF}_{COL}.json'), 'w'), indent=1, ensure_ascii=False)
print('EXPORT', path, rapport['octets'], 'octets,', tri_total, 'triangles')
