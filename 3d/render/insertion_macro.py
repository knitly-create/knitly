# -*- coding: utf-8 -*-
"""Références Cycles en très gros plan pour juger le prototype temps réel quand on zoome ou qu'on tourne
(mailles, bloc photo, vue rasante). La séquence validée n'est pas touchée : ce script importe insertion.py tel quel,
reconstruit la même scène (même image simulée, même tricot V3d, même téléphone GEOM 2, même studio, même duvet) et ne fait
que placer une autre caméra. Sorties : output/insertion/macro_<vue>_<image>.png + macro_vues.json (caméras, pour Three.js).

  /opt/bpy53/bin/python insertion_macro.py -- mailles 292 1200 160 800000
  /opt/bpy53/bin/python insertion_macro.py -- objectifs 292 1200 160 800000
  /opt/bpy53/bin/python insertion_macro.py -- rasant 292 1200 160 800000
"""
import os, sys, json, math, time
A = sys.argv[sys.argv.index('--') + 1:]
VUE, F, RES, SPP, FIB = A[0], int(A[1]), int(A[2]), int(A[3]), int(A[4])
sys.argv = ['insertion', '--', 'cle']
D = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, D)
import insertion as I
import bpy
from mathutils import Vector

def direction(az_deg, elev_deg):
    a, e = math.radians(az_deg), math.radians(elev_deg)
    return Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), math.sin(e)))

# azimut mesuré depuis -y (bas de la bande), comme la vue héros (~35°) ; distances en cm
def cadrage(sc, vue):
    if vue == 'mailles':      # sous la pointe du V, là où vise le bouton « Mailles » du prototype
        dg = bpy.context.evaluated_depsgraph_get()
        ok, loc, *_ = sc.ray_cast(dg, Vector((2.0, -26.5, 20.0)), Vector((0, 0, -1)))
        cible = loc if ok else Vector((2.0, -26.5, 0.6))
        return cible + direction(35, 49) * 10.0, cible, 70
    if vue == 'objectifs':    # bloc photo vu dans le V
        pts = [o.matrix_world.translation.copy() for o in sc.objects if o.name.startswith('saphir')]
        cible = sum(pts, Vector()) / len(pts) + Vector((0.6, 0.0, 0.0))
        return cible + direction(35, 55) * 9.0, cible, 85
    if vue == 'rasant':       # le long de la bande, presque au ras du sol : relief et lustre en incidence rasante
        return Vector((-4.0, -47.0, 2.7)), Vector((0.5, -28.0, 0.9)), 85
    raise SystemExit('vue inconnue ' + vue)

I.VUES[VUE] = ((0, -40, 10), (0, -20, 0), 70, 22.0)          # provisoire, remplacé une fois la scène construite
sc = I.scene_rendu(F, VUE, RES, SPP, FIB, False)
loc, tgt, lens = cadrage(sc, VUE)
cam = sc.camera; cam.location = loc; cam.rotation_euler = (tgt - loc).to_track_quat('-Z', 'Y').to_euler()
cam.data.lens = lens; cam.data.dof.use_dof = False           # le temps réel n'a pas de profondeur de champ : comparaison à netteté égale
nom = f'macro_{VUE}_{F:03d}'
fj = os.path.join(I.OUTI, 'macro_vues.json'); vues = json.load(open(fj)) if os.path.exists(fj) else {}
vues[nom] = dict(pos=list(loc), cible=list(tgt), focale=lens, image=F, res=[RES, int(RES * 0.75)])
json.dump(vues, open(fj, 'w'), indent=1)
import oidn_util as O
tag = 'ins_' + nom; paths = O.setup_passes(sc, I.OUTI, tag)
sc.render.filepath = os.path.join(I.OUTI, f'_{tag}_brut.png'); t0 = time.time()
bpy.ops.render.render(write_still=True)
print('RENDER_SECONDS', nom, round(time.time() - t0, 1), flush=True)
O.denoise(sc, paths, os.path.join(I.OUTI, nom + '.png'), tag)
