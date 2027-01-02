# Maquette 3D du sac à main Knitly (sac boutique en papier, cordons, logo imprimé).
# Lancer : /opt/bpy53/bin/python sac_main.py   (réglages par variables d'environnement)
import bpy, bmesh, math, os, random
from mathutils import Vector, noise
E = os.environ.get; f = float
D = os.path.dirname(os.path.abspath(__file__)) + '/'
W, P, H = 0.20, 0.09, 0.25          # largeur, soufflet, hauteur (m)
COUL = E('COUL', 'noir')
TEINTES = {  # papier, cordon, encre (dans la texture)
    'noir':  ('#16140F', '#ED3574', 0.74),
    'rose':  ('#ED3574', '#16140F', 0.62),
    'blanc': ('#F3F0E9', '#ED3574', 0.70),
}
PAPIER, CORDON, RUGP = TEINTES[COUL]
def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(((x+0.055)/1.055)**2.4 if x > 0.04045 else x/12.92 for x in c) + (1,)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
random.seed(3)

# ---------------- corps du sac ----------------
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1.0)
for v in bm.verts:
    v.co.x *= W; v.co.y *= P; v.co.z = (v.co.z + 0.5) * H
top = [fa for fa in bm.faces if fa.normal.z > 0.9]
bmesh.ops.delete(bm, geom=top, context='FACES')
bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=40, use_grid_fill=True)
for v in bm.verts:
    x, y, z = v.co
    # soufflets : pli vers l'intérieur au milieu des côtés
    if abs(abs(x) - W/2) < 1e-5 and z > 1e-4:
        t = 1 - abs(y)/(P/2)
        v.co.x -= math.copysign(f(E('PLI','0.012')) * t * min(1, z/0.02), x)
    # faces avant/arrière : léger bombé du papier
    if abs(abs(y) - P/2) < 1e-5:
        u = (x + W/2)/W; w = z/H
        v.co.y += math.copysign(0.0016 * math.sin(math.pi*u) * math.sin(math.pi*min(1, w*1.05)), y)
    # papier jamais parfaitement plan
    n = noise.noise(Vector((x*9, y*9, z*9)))
    if abs(abs(y) - P/2) < 1e-5:
        v.co.y += 0.00035 * n
    elif abs(abs(x) - W/2) < 0.02:
        v.co.x += 0.00035 * n
me = bpy.data.meshes.new('sac'); bm.to_mesh(me); bm.free()
sac = bpy.data.objects.new('sac', me); sc.collection.objects.link(sac)
# matières : 0 face imprimée, 1 papier, 2-3 intérieur
uv = me.uv_layers.new(name='UVMap')
for poly in me.polygons:
    c = poly.center; nrm = poly.normal
    poly.material_index = 0 if (c.y < -P/2 + 0.004 and nrm.y < -0.5) else 1
    for li in poly.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        uv.data[li].uv = ((co.x + W/2)/W, co.z/H)
for poly in me.polygons: poly.use_smooth = True
m = sac.modifiers.new('ep', 'SOLIDIFY'); m.thickness = 0.0006; m.offset = -1; m.material_offset = 2; m.use_even_offset = True
m = sac.modifiers.new('bev', 'BEVEL'); m.width = 0.0012; m.segments = 3; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(35)

# ---------------- cordons (3 brins torsadés) ----------------
def catmull(pts, n=24):
    out = []
    P2 = [pts[0]] + pts + [pts[-1]]
    for i in range(1, len(P2)-2):
        p0, p1, p2, p3 = P2[i-1], P2[i], P2[i+1], P2[i+2]
        for k in range(n):
            t = k/n; t2 = t*t; t3 = t2*t
            out.append(0.5*((2*p1) + (-p0+p2)*t + (2*p0-5*p1+4*p2-p3)*t2 + (-p0+3*p1-3*p2+p3)*t3))
    out.append(pts[-1]); return out
def reechantillonne(pts, pas):
    L = [0.0]
    for i in range(1, len(pts)): L.append(L[-1] + (pts[i]-pts[i-1]).length)
    tot = L[-1]; n = max(2, int(tot/pas)); res = []; j = 0
    for k in range(n+1):
        s = tot*k/n
        while j < len(L)-2 and L[j+1] < s: j += 1
        a = (s-L[j])/max(1e-9, L[j+1]-L[j]); res.append(pts[j].lerp(pts[j+1], a))
    return res, tot
def corde(nom, pts, mat):
    c, tot = reechantillonne(catmull(pts), 0.0005)
    T = [(c[min(i+1, len(c)-1)] - c[max(i-1, 0)]).normalized() for i in range(len(c))]
    N = [T[0].orthogonal().normalized()]
    for i in range(1, len(c)):  # transport parallèle
        b = T[i-1].cross(T[i])
        n = N[-1]
        if b.length > 1e-8:
            ang = math.acos(max(-1, min(1, T[i-1].dot(T[i])))); n = n.copy(); n.rotate(__import__('mathutils').Quaternion(b.normalized(), ang))
        N.append((n - T[i]*n.dot(T[i])).normalized())
    B = [T[i].cross(N[i]) for i in range(len(c))]
    bm = bmesh.new(); a, rs, pas, seg = 0.0011, 0.00135, 0.0095, 10
    for k in range(3):
        rings = []
        for i in range(len(c)):
            s = tot*i/(len(c)-1); th = 2*math.pi*s/pas + 2*math.pi*k/3
            ctr = c[i] + a*(math.cos(th)*N[i] + math.sin(th)*B[i])
            rn = (math.cos(th)*N[i] + math.sin(th)*B[i]); rb = T[i].cross(rn)
            rings.append([bm.verts.new(ctr + rs*(math.cos(2*math.pi*j/seg)*rn + math.sin(2*math.pi*j/seg)*rb)) for j in range(seg)])
        for i in range(len(rings)-1):
            for j in range(seg):
                bm.faces.new((rings[i][j], rings[i][(j+1) % seg], rings[i+1][(j+1) % seg], rings[i+1][j]))
    me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(nom, me); sc.collection.objects.link(o); o.data.materials.append(mat); return o

hx, z0 = 0.046, H - 0.03
def poignee(cote, lean):
    yp = cote*(P/2)
    def pt(x, z, dy): return Vector((x, yp + cote*dy, z))
    lz = lambda z: lean*max(0, z - z0)/0.12
    pts = [pt(-hx, z0, -0.012), pt(-hx, z0, 0.0024), pt(-hx-0.004, H+0.025, 0.0030+lz(H+0.025)),
           pt(-0.032, H+0.078, 0.004+lz(H+0.078)), pt(0, H+0.092, 0.004+lz(H+0.092)), pt(0.032, H+0.078, 0.004+lz(H+0.078)),
           pt(hx+0.004, H+0.025, 0.0030+lz(H+0.025)), pt(hx, z0, 0.0024), pt(hx, z0, -0.012)]
    return pts

def mat_cordon():
    mat = bpy.data.materials.new('cordon'); mat.use_nodes = True; nt = mat.node_tree
    pb = nt.nodes['Principled BSDF']; pb.inputs['Base Color'].default_value = srgb(CORDON)
    pb.inputs['Roughness'].default_value = 0.85
    pb.inputs['Sheen Weight'].default_value = 0.2; pb.inputs['Sheen Roughness'].default_value = 0.5
    tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3000; nz.inputs['Detail'].default_value = 6
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.35; bu.inputs['Distance'].default_value = 0.0002
    nt.links.new(nz.outputs['Fac'], bu.inputs['Height']); nt.links.new(bu.outputs['Normal'], pb.inputs['Normal'])
    return mat
mc = mat_cordon()
corde('anse_avant', poignee(-1, f(E('LEAN', '0.018'))), mc)
corde('anse_arriere', poignee(1, f(E('LEAN', '0.018'))), mc)
# trous (œillets discrets, même teinte que le papier, plus sombre au centre)
mt = bpy.data.materials.new('trou'); mt.use_nodes = True
mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.01, 0.01, 0.01, 1)
mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
for cote in (-1, 1):
    for x in (-hx, hx):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0036, depth=0.0004, vertices=32,
                                            location=(x, cote*(P/2 + 0.0009), z0), rotation=(math.pi/2, 0, 0))
        o = bpy.context.object; o.data.materials.append(mt)

# ---------------- matières du papier ----------------
def nd(nt, t, loc=(0, 0), **kw):
    n = nt.nodes.new(t); n.location = loc
    for k, v in kw.items(): setattr(n, k, v)
    return n
def papier(nom, imprime, interieur=False):
    mat = bpy.data.materials.new(nom); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); L = nt.links
    out = nd(nt, 'ShaderNodeOutputMaterial', (900, 0)); tc = nd(nt, 'ShaderNodeTexCoord', (-1200, 0))
    pb = nd(nt, 'ShaderNodeBsdfPrincipled', (200, 200))
    base = srgb(PAPIER)
    if interieur: base = tuple(x*0.8 for x in base[:3]) + (1,)
    pb.inputs['Base Color'].default_value = base
    pb.inputs['Roughness'].default_value = RUGP + (0.1 if interieur else 0)
    pb.inputs['Sheen Weight'].default_value = f(E('SHEEN','0.0'))
    # fibres du papier
    n1 = nd(nt, 'ShaderNodeTexNoise', (-900, 300)); n1.inputs['Scale'].default_value = 900; n1.inputs['Detail'].default_value = 8
    n2 = nd(nt, 'ShaderNodeTexNoise', (-900, 0)); n2.inputs['Scale'].default_value = 60; n2.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], n1.inputs['Vector']); L.new(tc.outputs['Object'], n2.inputs['Vector'])
    b1 = nd(nt, 'ShaderNodeBump', (-300, 0)); b1.inputs['Strength'].default_value = 0.06; b1.inputs['Distance'].default_value = 0.0001
    b2 = nd(nt, 'ShaderNodeBump', (-100, -100)); b2.inputs['Strength'].default_value = 0.05; b2.inputs['Distance'].default_value = 0.0004
    L.new(n1.outputs['Fac'], b1.inputs['Height']); L.new(n2.outputs['Fac'], b2.inputs['Height']); L.new(b1.outputs['Normal'], b2.inputs['Normal'])
    L.new(b2.outputs['Normal'], pb.inputs['Normal'])
    if not imprime:
        L.new(pb.outputs[0], out.inputs[0]); return mat
    im = nd(nt, 'ShaderNodeTexImage', (-500, -400)); im.image = bpy.data.images.load(D + f'tex_{COUL}.png'); im.interpolation = 'Cubic'
    im.extension = 'CLIP'
    L.new(tc.outputs['UV'], im.inputs['Vector'])
    pi = nd(nt, 'ShaderNodeBsdfPrincipled', (200, -400))
    L.new(im.outputs['Color'], pi.inputs['Base Color']); pi.inputs['Roughness'].default_value = f(E('RUGE', '0.42'))
    # l'encre a un très léger relief
    bi = nd(nt, 'ShaderNodeBump', (0, -600)); bi.inputs['Strength'].default_value = 0.25; bi.inputs['Distance'].default_value = 0.00005
    L.new(im.outputs['Alpha'], bi.inputs['Height']); L.new(b2.outputs['Normal'], bi.inputs['Normal']); L.new(bi.outputs['Normal'], pi.inputs['Normal'])
    mx = nd(nt, 'ShaderNodeMixShader', (600, 0))
    L.new(im.outputs['Alpha'], mx.inputs[0]); L.new(pb.outputs[0], mx.inputs[1]); L.new(pi.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], out.inputs[0]); return mat
for mm in (papier('face', True), papier('papier', False), papier('interieur', False, True), papier('interieur2', False, True)):
    sac.data.materials.append(mm)

# ---------------- studio ----------------
bmf = bmesh.new()
prof = []
for i in range(41):  # profil en L arrondi : sol puis mur au fond
    t = i/40; a = t*math.pi/2; R = 0.9
    prof.append((-1.5 + 0.0, 0)) if False else None
pts = [(y, 0.0) for y in [-3.0, -1.0, 0.0, 0.6]]
R = 0.8
for i in range(1, 21):
    a = (math.pi/2)*i/20; pts.append((0.6 + R*math.sin(a), R*(1-math.cos(a))))
pts += [(0.6 + R, 1.5), (0.6 + R, 3.0)]
cols = []
for xx in (-3.0, 3.0):
    cols.append([bmf.verts.new((xx, y, z)) for (y, z) in pts])
for i in range(len(pts)-1):
    bmf.faces.new((cols[0][i], cols[1][i], cols[1][i+1], cols[0][i+1]))
mef = bpy.data.meshes.new('fond'); bmf.to_mesh(mef); bmf.free()
sol = bpy.data.objects.new('fond', mef); sc.collection.objects.link(sol)
for pp in mef.polygons: pp.use_smooth = True
ms = bpy.data.materials.new('fond'); ms.use_nodes = True
bs = ms.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = srgb(E('FOND', '#E6E2DA')); bs.inputs['Roughness'].default_value = 0.85
sol.data.materials.append(ms)
def lampe(nom, loc, taille, watts, t2=None, cible=(0, 0, 0.13)):
    l = bpy.data.lights.new(nom, 'AREA'); l.shape = 'RECTANGLE'; l.size = taille; l.energy = watts; l.size_y = t2 or taille
    o = bpy.data.objects.new(nom, l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(cible) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
lampe('cle', (f(E('KX', '-0.9')), f(E('KY', '-1.0')), f(E('KZ', '1.0'))), 1.3, f(E('KW', '90')), 1.0)
lampe('remplissage', (1.1, -0.9, 0.6), 1.6, f(E('FW', '28')), 1.2)
lampe('contre', (0.6, 0.9, 0.9), 1.2, f(E('RW', '70')), 0.5)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.5, 0.5, 0.5, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = f(E('WW', '0.06'))

# ---------------- appareil ----------------
cam = bpy.data.cameras.new('cam'); cam.lens = f(E('LENS', '70'))
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
el = math.radians(f(E('EL', '16'))); az = math.radians(f(E('AZ', '-28'))); d = f(E('DIST', '1.0'))
tgt = Vector((0, 0, f(E('TZ', '0.17'))))
co.location = tgt + Vector((d*math.cos(el)*math.sin(az), -d*math.cos(el)*math.cos(az), d*math.sin(el)))
co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
cam.dof.use_dof = True; cam.dof.focus_distance = d; cam.dof.aperture_fstop = f(E('FSTOP', '11'))
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = int(E('SPP', '96')); sc.cycles.use_denoising = True; sc.cycles.adaptive_threshold = 0.01
r.resolution_x, r.resolution_y = 1600, 2000; r.resolution_percentage = int(E('PCT', '50'))
sc.view_settings.view_transform = E('VT', 'Standard'); sc.view_settings.look = 'None'; sc.view_settings.exposure = f(E('EXPO', '0'))
r.image_settings.file_format = 'PNG'; r.filepath = E('OUTP', D + f'rendu_{COUL}.png')
bpy.ops.render.render(write_still=True)
if E('SAVE'): bpy.ops.wm.save_as_mainfile(filepath=r.filepath.replace('.png', '.blend'))
