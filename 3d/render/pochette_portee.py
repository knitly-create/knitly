# Knitly — pochette PORTÉE sur l'avant-bras de Lina (photo validée « terrasse v2 »), sans génération IA.
# On réutilise tel quel le modèle validé du site : forme simulée output/pochette_v2.blend (objet pochette_sim),
# matière V3d (PRESET=v3d), téléphone iphone18pro.py, cordons de la fente et duvet de pochette_v2.py.
# Rien n'est remodelé : la pochette est seulement « enfilée » sur un avant-bras (simulation de tissu) puis rendue
# dans une caméra calée sur la photo. Le visage et la scène viennent de la photo, jamais régénérés.
#   /opt/bpy53/bin/python pochette_portee.py -- sim                       -> output/portee_terrasse.blend
#   /opt/bpy53/bin/python pochette_portee.py -- render <samples> [fibres] [apercu]
# Repère : caméra à l'origine, regard +Y, Z vers le haut, 1 unité = 1 cm (objectif 50 mm, capteur 24 mm en largeur).
import bpy, bmesh, math, os, sys, json
from mathutils import Vector, Matrix

D = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault('PRESET', 'v3d')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = ARGS[0] if ARGS else 'sim'
sys.argv = [sys.argv[0], '--', 'portee']          # pochette_v2 lit ses propres arguments à l'import
sys.path.insert(0, D)
import pochette_v2 as P
OUT = P.OUT
BLEND = os.path.join(OUT, 'portee_terrasse.blend')

# ---------------------------------------------------------------- scène mesurée sur la photo (1856 x 2304)
# Table : plateau de bistrot Ø 60 cm, dessus à 15,2 cm sous l'objectif (ellipse du plateau + tasse de 5,6 cm).
# Avant-bras : passe au bout gauche de la table (A0) et descend vers le poignet (W), à ~45° du plan de l'image.
CFG = dict(LENS=50.0, SENSOR=24.0, RES=(1856, 2304),
           A0=(11.2, 169.0, -13.6), W=(6.46, 164.3, -15.14), T_POS=0.75, R_ARM=2.35,
           TABLE_C=(40.7, 167.5), TABLE_TOP=-15.2, TABLE_R=30.0, TABLE_H=3.5,
           Y_ARM=-8.7, Y_ARM0=-10.0, SWING=0.0, GRAV=120.0, FRAMES=110)
for k in list(CFG):
    if os.environ.get('P_' + k): CFG[k] = json.loads(os.environ['P_' + k])

def V(t): return Vector(t)
def geom():
    global A0, Wr, E, AP, NRM, UP, PW, ROT
    A0, Wr = V(CFG['A0']), V(CFG['W'])
    E = (A0 - Wr).normalized()                     # axe du bras, du poignet vers le coude
    AP = A0 + CFG['T_POS'] * (Wr - A0)             # centre du bras à l'endroit de la pochette
    NRM = -E                                       # face « objectifs » de la pochette tournée vers le poignet / l'objectif
    UP = (V((0, 0, 1)) - V((0, 0, 1)).dot(NRM) * NRM).normalized()
    PW = UP.cross(NRM).normalized()                # largeur de la bande (horizontale)
    ROT = Matrix((PW, UP, NRM)).transposed()       # repère pochette (x largeur, y longueur, z épaisseur) -> monde
geom()

def look_rot(axis):
    return axis.to_track_quat('Z', 'Y').to_matrix().to_4x4()

def pouch_matrix(me):
    """repère de la pochette simulée à plat -> monde : la fente (à Y_ARM) sur l'axe du bras"""
    ys = [v.co for v in me.vertices if abs(v.co.y - CFG['Y_ARM']) < 0.3]
    ref = sum(ys, Vector()) / len(ys); ref.y = CFG['Y_ARM']
    return Matrix.Translation(AP) @ ROT.to_4x4() @ Matrix.Translation(-ref)

def phone_mask(me):
    """zone du téléphone (rigide) : poids 1 sur l'empreinte du téléphone, décroissance sur 0,8 cm"""
    x0, x1 = P.PHONE_X - P.PH_W / 2, P.PHONE_X + P.PH_W / 2
    y1, y0 = P.PT, P.PT - P.PH_H
    w = []
    for v in me.vertices:
        x, y = v.co.x - P.bow(v.co.y), v.co.y
        dx = max(x0 + 0.2 - x, x - x1 + 0.2, 0.0); dy = max(y0 + 0.2 - y, y - y1 + 0.2, 0.0)
        d = math.hypot(dx, dy)
        w.append(1.0 - P.smooth(0.0, 0.8, d))
    return w

def hang_rotation():
    """le téléphone pend à la verticale sous le bras (rotation autour du centre du bras), + balancement éventuel"""
    a = UP.angle(V((0, 0, 1)))
    r = Matrix.Rotation(-a, 4, PW) if (Matrix.Rotation(-a, 3, PW) @ UP).z > (Matrix.Rotation(a, 3, PW) @ UP).z \
        else Matrix.Rotation(a, 4, PW)
    eh = V((E.x, E.y, 0)).normalized()
    s = Matrix.Rotation(math.radians(CFG['SWING']), 4, eh)
    return Matrix.Translation(AP) @ s @ r @ Matrix.Translation(-AP)

def cylinder(name, r, length, seg=48):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = True
    return ob

# ---------------------------------------------------------------- simulation : enfiler la pochette sur le bras
def simulate():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(OUT, 'pochette_v2.blend'))
    sc = bpy.context.scene
    ob = bpy.data.objects['pochette_sim']; me = ob.data
    M = pouch_matrix(me)
    wts = phone_mask(me)
    me.transform(M); ob.matrix_world = Matrix.Identity(4)
    g = ob.vertex_groups.new(name='tel')
    for i, w in enumerate(wts):
        if w > 0.001: g.add([i], w, 'REPLACE')
    # pivot du téléphone : un repère animé ; le téléphone suit ce repère (épingle + crochet)
    piv = bpy.data.objects.new('pivot_tel', None); sc.collection.objects.link(piv)
    piv.location = AP; piv.keyframe_insert('location', frame=1)
    piv.rotation_mode = 'QUATERNION'; piv.rotation_quaternion = (1, 0, 0, 0)
    for f in (1, 25): piv.keyframe_insert('rotation_quaternion', frame=f)
    HR = hang_rotation()
    q = HR.to_quaternion(); piv.rotation_quaternion = q; piv.keyframe_insert('rotation_quaternion', frame=55)
    bpy.context.view_layer.update()
    hk = ob.modifiers.new('crochet', 'HOOK'); hk.object = piv; hk.vertex_group = 'tel'; hk.falloff_type = 'NONE'
    sc.frame_set(1); bpy.context.view_layer.update()
    hk.matrix_inverse = piv.matrix_world.inverted(); hk.center = AP
    # avant-bras (manche) : naît fin dans la fente puis prend son diamètre, en remontant sous le haut de la fente
    arm = cylinder('bras_col', CFG['R_ARM'], 30.0)
    base = Matrix.Translation(AP + E * 9.0) @ look_rot(E)
    start = Matrix.Translation(-UP * (CFG['Y_ARM'] - CFG['Y_ARM0'])) @ base
    s0 = 0.4 / CFG['R_ARM']
    arm.matrix_world = start; arm.scale = (s0, s0, 1); arm.keyframe_insert('location', frame=1); arm.keyframe_insert('scale', frame=1)
    arm.matrix_world = base; arm.scale = (1, 1, 1); arm.keyframe_insert('location', frame=25); arm.keyframe_insert('scale', frame=25)
    arm.modifiers.new('col', 'COLLISION'); arm.collision.thickness_outer = float(os.environ.get('ARM_EP', '0.25')); arm.collision.cloth_friction = 8
    arm.collision.thickness_inner = 1.5
    # table (plateau + jonc)
    tb = cylinder('table_col', CFG['TABLE_R'], CFG['TABLE_H'], seg=96)
    tb.location = (CFG['TABLE_C'][0], CFG['TABLE_C'][1], CFG['TABLE_TOP'] - CFG['TABLE_H'] / 2)
    tb.modifiers.new('col', 'COLLISION'); tb.collision.thickness_outer = 0.05; tb.collision.cloth_friction = 5
    sc.gravity = (0, 0, -CFG['GRAV'])
    cl = ob.modifiers.new('tissu', 'CLOTH'); s = cl.settings
    s.quality = 12; s.mass = 0.05; s.air_damping = 1.5
    s.tension_stiffness = 6; s.compression_stiffness = 4; s.shear_stiffness = 3; s.bending_stiffness = 0.09
    s.tension_damping = 8; s.compression_damping = 8; s.bending_damping = 0.5
    s.vertex_group_mass = 'tel'; s.pin_stiffness = 5
    cc = cl.collision_settings; cc.collision_quality = 8; cc.distance_min = 0.06
    cc.use_self_collision = True; cc.self_distance_min = 0.022; cc.self_friction = 8
    F = CFG['FRAMES']
    cl.point_cache.frame_start = 1; cl.point_cache.frame_end = F
    sc.frame_start, sc.frame_end = 1, F
    import time; t0 = time.time()
    dbg = os.environ.get('DBG') == '1'
    if dbg:
        top = [i for i, v in enumerate(me.vertices) if (M.inverted() @ v.co).y > -1.0]
    for f in range(1, F + 1):
        sc.frame_set(f)
        if f % 10 == 0: print('sim frame', f, round(time.time() - t0), 's', flush=True)
        if dbg and f % 5 == 0:
            ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            zs = [ev.vertices[i].co.z for i in top]
            al = arm.matrix_world.translation; asc = arm.matrix_world.to_scale()
            print('  f', f, 'haut z moy', round(sum(zs) / len(zs), 2), 'bras', [round(x, 2) for x in al], 'echelle', round(asc.x, 2), flush=True)
    dg = bpy.context.evaluated_depsgraph_get()
    fin = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    res = bpy.data.objects.new('pochette_portee', fin); sc.collection.objects.link(res)
    for p in fin.polygons: p.use_smooth = True
    res['tel_matrix'] = [x for row in (HR @ M) for x in row]     # repère du téléphone (à plat -> monde)
    res['cfg'] = json.dumps(CFG)
    for o in list(sc.objects):
        if o.name != 'pochette_portee': bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print('SIM_SAVED', BLEND, flush=True)

# ---------------------------------------------------------------- rendu dans la caméra de la photo
BORDER = tuple(json.loads(os.environ.get('BORDER', '[960, 1360, 1360, 1800]')))   # x0, y0, x1, y1 (pixels photo)
CREME = (0.80, 0.75, 0.70)          # albédo du pull (calé sur la manchette éclairée de la photo)

def plain_material(name, col, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = tuple(col) + (1,); b.inputs['Roughness'].default_value = rough
    return m

def stand_in(ob, col, catcher=True):
    """élément de la photo (bras, table, corps) : reçoit l'ombre de la pochette, la masque s'il est devant,
    renvoie la lumière, mais n'apparaît pas lui-même (la photo reste intacte)"""
    ob.data.materials.append(plain_material(ob.name + '_m', col))
    ob.is_shadow_catcher = catcher
    return ob

def camera(sc):
    cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
    cd.lens = CFG['LENS']; cd.sensor_fit = 'HORIZONTAL'; cd.sensor_width = CFG['SENSOR']
    cam.location = (0, 0, 0); cam.rotation_euler = (math.radians(90), 0, 0)
    sc.render.resolution_x, sc.render.resolution_y = CFG['RES']; sc.render.resolution_percentage = 100
    x0, y0, x1, y1 = BORDER; Wd, Hd = CFG['RES']
    sc.render.use_border = True; sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x = x0 / Wd, x1 / Wd
    sc.render.border_min_y, sc.render.border_max_y = 1 - y1 / Hd, 1 - y0 / Hd
    return cam

def lights(sc):
    """ombre ouverte sous un store : grande source douce venant de l'avant gauche (reflets de la tasse, joue gauche
    éclairée), ciel diffus, rebond du trottoir et du store crème"""
    k = float(os.environ.get('LUM_K', '1.0'))
    P.area(sc, 'ouverture_rue', tuple(AP + V((-190, -170, 110))), 160, 900000 * k, (1.0, 0.985, 0.97), target=tuple(AP))
    P.area(sc, 'store', tuple(AP + V((0, 20, 120))), 300, 160000 * k, (1.0, 0.95, 0.88), target=tuple(AP))
    w = bpy.data.worlds.new('ciel'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.78, 0.80, 0.84, 1)
    bg.inputs['Strength'].default_value = float(os.environ.get('CIEL', '0.55')) * k
    bpy.ops.mesh.primitive_plane_add(size=2000, location=(0, 150, -88)); sol = bpy.context.object; sol.name = 'trottoir'
    sol.data.materials.append(plain_material('trottoir_m', (0.32, 0.31, 0.30), 0.9)); sol.visible_camera = False

def render(samples, fib, apercu):
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    sc = bpy.context.scene
    pouch = bpy.data.objects['pochette_portee']
    CFG.update(json.loads(pouch['cfg']))
    geom()
    mt = list(pouch['tel_matrix']); MT = Matrix([mt[0:4], mt[4:8], mt[8:12], mt[12:16]])
    if P.MATIERE != 'knit_v2':                     # UV de la simulation en tuiles V2 -> tuiles V3d (comme pochette_v2)
        for uvl in pouch.data.uv_layers:
            for l in uvl.data: l.uv = (l.uv[0] * P.KJ2['tile_w_cm'] / P.TW, l.uv[1] * P.KJ2['tile_h_cm'] / P.TH)
    mat = P.knit_material(); pouch.data.materials.clear(); pouch.data.materials.append(mat)
    sub = pouch.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; P.adaptive(pouch, sub)
    phone = P.IP.build_iphone(sc, coloris=os.environ.get('IPHONE', 'bleu'))
    phone.matrix_world = MT @ Matrix.Translation(P.phone_root_location())
    cords = P.slit_cords(sc, pouch, mat)
    if fib:
        P.add_fuzz(sc, pouch, fib)
        a0 = sum(p.area for p in pouch.data.polygons)
        for c in cords: P.add_fuzz(sc, c, int(fib * sum(p.area for p in c.data.polygons) / a0))
    # éléments de la photo (doublures invisibles)
    arm = cylinder('bras', CFG['R_ARM'], 30.0); arm.matrix_world = Matrix.Translation(AP + E * 9.0) @ look_rot(E)
    stand_in(arm, CREME)
    tb = cylinder('table', CFG['TABLE_R'], CFG['TABLE_H'], seg=128)
    tb.location = (CFG['TABLE_C'][0], CFG['TABLE_C'][1], CFG['TABLE_TOP'] - CFG['TABLE_H'] / 2)
    stand_in(tb, (0.78, 0.77, 0.75))
    bpy.ops.mesh.primitive_plane_add(size=80, location=(AP.x - 6, AP.y + 12.0, AP.z - 10)); corps = bpy.context.object
    corps.name = 'corps'; corps.rotation_euler = (math.radians(90), 0, math.radians(-30)); stand_in(corps, CREME)
    camera(sc); lights(sc)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = False; sc.cycles.max_bounces = 10; sc.cycles.sample_clamp_indirect = 6
    sc.cycles.transmission_bounces = 12; sc.cycles.glossy_bounces = 6
    sc.cycles.dicing_rate = 1.0 if not apercu else 4.0; sc.cycles.max_subdivisions = 12; sc.cycles.offscreen_dicing_scale = 8
    sc.render.hair_type = 'STRIP'; sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0.0
    vl = sc.view_layers[0]; vl.cycles.use_pass_shadow_catcher = True; vl.cycles.denoising_store_passes = True
    # sorties EXR linéaires : image RGBA, ombre portée, albédo, normales
    tag = os.environ.get('NOM', 'portee_terrasse')
    ng = bpy.data.node_groups.new('sorties', 'CompositorNodeTree'); sc.compositing_node_group = ng
    rl = ng.nodes.new('CompositorNodeRLayers'); paths = {}
    for sock, key, kind in (('Image', 'col', 'RGBA'), ('Shadow Catcher', 'omb', 'RGBA'),
                            ('Denoising Albedo', 'alb', 'RGBA'), ('Denoising Normal', 'nrm', 'VECTOR')):
        fo = ng.nodes.new('CompositorNodeOutputFile'); fo.directory = OUT; fo.file_name = f'_{tag}_{key}_'
        if hasattr(fo.format, 'media_type'): fo.format.media_type = 'IMAGE'
        fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.format.exr_codec = 'ZIP'
        fo.file_output_items.new(kind, ''); ng.links.new(rl.outputs[sock], fo.inputs[0])
        paths[key] = os.path.join(OUT, f'_{tag}_{key}_.exr')
    sc.render.filepath = os.path.join(OUT, f'_{tag}_brut.png')
    import time; t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print('RENDER_SECONDS', round(time.time() - t0, 1), flush=True)
    # débruitage OIDN de la couleur (l'alpha reste celle du rendu), export en tableaux numpy linéaires
    import numpy as np, subprocess, array
    from oidn_util import exr_to_pfm
    def load(p):
        im = bpy.data.images.load(p, check_existing=False); w, h = im.size
        a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[::-1]
    col = load(paths['col']); omb = load(paths['omb'])
    pf = {k: paths[k][:-4] + '.pfm' for k in ('col', 'alb', 'nrm')}
    for k in pf: exr_to_pfm(paths[k], pf[k])
    dn = paths['col'][:-4] + '_dn.pfm'
    subprocess.run([os.environ.get('OIDN', 'oidnDenoise'), '--hdr', pf['col'], '--alb', pf['alb'], '--nrm', pf['nrm'],
                    '-q', 'high', '-o', dn], check=True, stdout=subprocess.DEVNULL)
    with open(dn, 'rb') as f:
        f.readline(); wh = f.readline().split(); f.readline()
        rgb = np.frombuffer(f.read(), np.float32).reshape(int(wh[1]), int(wh[0]), 3)[::-1]
    out = np.concatenate([rgb, col[..., 3:4]], -1)
    np.save(os.path.join(OUT, f'{tag}_rgba.npy'), out); np.save(os.path.join(OUT, f'{tag}_brut.npy'), col)
    np.save(os.path.join(OUT, f'{tag}_ombre.npy'), omb)
    for p in list(paths.values()) + list(pf.values()) + [dn]:
        try: os.remove(p)
        except OSError: pass
    print('SAVED', tag, flush=True)

if __name__ == '__main__':
    if MODE == 'sim': simulate()
    elif MODE == 'render':
        render(int(ARGS[1]) if len(ARGS) > 1 else 128, int(ARGS[2]) if len(ARGS) > 2 else 0,
               len(ARGS) > 3 and ARGS[3] == 'apercu')
