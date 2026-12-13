# Débruitage Intel Open Image Denoise (binaire officiel) pour les rendus Cycles CPU.
import bpy, os, array, subprocess

def exr_to_pfm(src, dst):
    im = bpy.data.images.load(src, check_existing=False); w, h = im.size
    px = array.array('f', [0.0]) * (w * h * 4); im.pixels.foreach_get(px)
    rgb = array.array('f', [0.0]) * (w * h * 3)
    rgb[0::3] = px[0::4]; rgb[1::3] = px[1::4]; rgb[2::3] = px[2::4]
    with open(dst, 'wb') as f:
        f.write(f'PF\n{w} {h}\n-1.0\n'.encode()); f.write(rgb.tobytes())
    return w, h

def setup_passes(sc, outdir, tag):
    """Compositing : sorties EXR linéaires image + albédo + normales. Renvoie les chemins."""
    sc.view_layers[0].cycles.denoising_store_passes = True
    if not hasattr(sc, 'node_tree'):          # Blender 5.x : arbre de compositing = groupe de nœuds
        ng = bpy.data.node_groups.new('sorties', 'CompositorNodeTree'); sc.compositing_node_group = ng
        rl = ng.nodes.new('CompositorNodeRLayers'); paths = {}
        for sock, key in (('Image', 'col'), ('Denoising Albedo', 'alb'), ('Denoising Normal', 'nrm')):
            fo = ng.nodes.new('CompositorNodeOutputFile'); fo.directory = outdir; fo.file_name = f'_{tag}_{key}_'
            if hasattr(fo.format, 'media_type'): fo.format.media_type = 'IMAGE'
            fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.format.exr_codec = 'ZIP'
            fo.file_output_items.new('RGBA' if key != 'nrm' else 'VECTOR', '')
            ng.links.new(rl.outputs[sock], fo.inputs[0])
            paths[key] = os.path.join(outdir, f'_{tag}_{key}_.exr')     # 5.x : pas de numéro d'image ajouté
        return paths
    sc.use_nodes = True; nt = sc.node_tree; nt.nodes.clear()
    rl = nt.nodes.new('CompositorNodeRLayers'); comp = nt.nodes.new('CompositorNodeComposite')
    nt.links.new(rl.outputs['Image'], comp.inputs['Image'])
    paths = {}
    for sock, key in (('Image', 'col'), ('Denoising Albedo', 'alb'), ('Denoising Normal', 'nrm')):
        fo = nt.nodes.new('CompositorNodeOutputFile'); fo.base_path = outdir
        fo.format.file_format = 'OPEN_EXR'; fo.format.color_depth = '32'; fo.format.exr_codec = 'ZIP'
        fo.file_slots[0].path = f'_{tag}_{key}_'; nt.links.new(rl.outputs[sock], fo.inputs[0])
        paths[key] = os.path.join(outdir, f'_{tag}_{key}_{sc.frame_current:04d}.exr')
    return paths

def denoise(sc, paths, png, tag, looks=None):
    """looks : liste optionnelle de (suffixe, view_transform, look) pour enregistrer des variantes d'étalonnage"""
    pf = {k: paths[k][:-4] + '.pfm' for k in paths}
    for k in paths: w, h = exr_to_pfm(paths[k], pf[k])
    out = os.path.join(os.path.dirname(paths['col']), f'_{tag}_dn.pfm')
    subprocess.run([os.environ.get('OIDN', 'oidnDenoise'), '--hdr', pf['col'], '--alb', pf['alb'], '--nrm', pf['nrm'],
                    '-q', 'high', '-o', out], check=True, stdout=subprocess.DEVNULL)
    with open(out, 'rb') as f:
        f.readline(); f.readline(); f.readline(); rgb = array.array('f'); rgb.frombytes(f.read())
    px = array.array('f', [1.0]) * (w * h * 4)
    px[0::4] = rgb[0::3]; px[1::4] = rgb[1::3]; px[2::4] = rgb[2::3]
    im = bpy.data.images.new('debruite', w, h, float_buffer=True); im.pixels.foreach_set(px)
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_depth = '16'
    im.save_render(png, scene=sc)
    for lk_ in (looks or []):
        suf, vt, lk = lk_[:3]
        v0, l0, e0 = sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure
        sc.view_settings.view_transform = vt; sc.view_settings.look = lk
        if len(lk_) > 3: sc.view_settings.exposure = lk_[3]
        im.save_render(png[:-4] + suf + '.png', scene=sc)
        sc.view_settings.view_transform = v0; sc.view_settings.look = l0; sc.view_settings.exposure = e0
    for p in list(paths.values()) + list(pf.values()) + [out]:
        try: os.remove(p)
        except OSError: pass
    print('SAVED', png, flush=True)
