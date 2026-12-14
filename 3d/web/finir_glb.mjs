// Finition des GLB exportés par render/export_gltf.py : ajoute ce que l'exporteur Blender ne transporte pas
// (couches minces des traitements antireflet -> KHR_materials_iridescence), puis compresse (meshopt).
//   npm install && node finir_glb.mjs bleu blanc
//   WEB_SEUL=1 node finir_glb.mjs geom2_bleu : refait seulement la version web à partir du GLB déjà fini (la conversion
//   d'anisotropie ne doit être appliquée qu'une fois)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsIridescence, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { meshopt, dedup, prune, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

// mêmes épaisseurs que iphone18pro.py (MgF2 n = 1,38, calcul d'interférence) : [nm, indice]
const COUCHES = { saphir: [100, 1.38], lentille_frontale: [120, 1.38], lentille_traitee: [300, 1.38], lentille_traitee2: [375, 1.38] };

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const col of process.argv.slice(2).length ? process.argv.slice(2) : ['bleu', 'blanc']) {
  const doc = await io.read(`iphone18pro_${col}.glb`);
  if (!process.env.WEB_SEUL) {
  const ext = doc.createExtension(KHRMaterialsIridescence);
  for (const m of doc.getRoot().listMaterials()) {
    // anisotropie : l'exporteur recopie la valeur Blender telle quelle, mais les deux modèles ne l'interprètent pas pareil.
    // Cycles : aspect = sqrt(1 - 0,9 a), alpha_t = r² / aspect ; glTF/Three : alpha_t = mix(r², 1, s²) -> on cherche s équivalent
    const an = m.getExtension('KHR_materials_anisotropy');
    if (an) {
      const a = an.getAnisotropyStrength(), r2 = m.getRoughnessFactor() ** 2;
      const at = r2 / Math.sqrt(1 - 0.9 * a);
      an.setAnisotropyStrength(Math.sqrt(Math.max(0, (at - r2) / (1 - r2))));
    }
    const c = COUCHES[m.getName()];
    if (!c) continue;
    m.setExtension('KHR_materials_iridescence', ext.createIridescence().setIridescenceFactor(1).setIridescenceIOR(c[1])
      .setIridescenceThicknessMinimum(c[0]).setIridescenceThicknessMaximum(c[0]));
  }
  await doc.transform(dedup(), prune());
  await io.write(`iphone18pro_${col}.glb`, doc);
  }
  // image de l'écran (GEOM 2) : 1024 px en WebP pour le web (l'écran est tourné vers le bas, dans la pochette)
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 88 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  // positions sur une grille commune à toutes les pièces (et 16 bits, 2,5 µm) : quantifiées pièce par pièce, deux surfaces
  // jointives (bague et trou du bloc photo) tombaient sur des grilles différentes et s'écartaient d'un trait noir
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 12, quantizationVolume: 'scene' }));
  await io.write(`iphone18pro_${col}.web.glb`, doc);
  console.log(col, 'ok');
}
