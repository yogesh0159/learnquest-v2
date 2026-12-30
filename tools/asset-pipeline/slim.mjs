// Makes the runtime GLBs smaller to DOWNLOAD without changing how they look:
//  - *.lod.rt.glb : textures are removed (AssetManager gives the LOD the main model's materials, the LOD's own copy was thrown away after
//                   the download) and vertices that no triangle uses any more are dropped;
//  - characters   : a second set of bone weights (JOINTS_1 / WEIGHTS_1) is removed: three.js reads four influences per vertex, never eight;
//  - everything   : unused vertices dropped, attributes stored as 8/16-bit integers (KHR_mesh_quantization, built into three.js: no decoder needed).
// Triangles, textures and animation clips of the visible models stay the same.  Running it twice is safe (a finished file is skipped).
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions      then      node slim.mjs <runtime folder>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, dedup, prune, quantize, resample } from '@gltf-transform/functions';
import fs from 'fs'; import path from 'path';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const DIR = process.argv[2];
const tris = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0);
let before = 0, after = 0;
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.rt.glb')).sort()) {
  const file = path.join(DIR, f); const size0 = fs.statSync(file).size; const doc = await io.read(file); const t0 = tris(doc); before += size0;
  if (doc.getRoot().listExtensionsUsed().some((e) => e.extensionName === 'KHR_mesh_quantization')) { after += size0; console.log(`${f.padEnd(34)} already slim`); continue; }
  if (f.includes('.lod.')) for (const t of doc.getRoot().listTextures()) t.dispose();
  for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    for (const s of ['JOINTS_1', 'WEIGHTS_1']) p.setAttribute(s, null);
    const w = p.getAttribute('WEIGHTS_0');
    if (w) for (let i = 0, v = []; i < w.getCount(); i++) { w.getElement(i, v); const sum = v[0] + v[1] + v[2] + v[3]; if (sum > 0) w.setElement(i, v.map((x) => x / sum)); }   // exactly what three.js does after loading
    compactPrimitive(p);
  }
  await doc.transform(resample(), dedup(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }), prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }));
  if (tris(doc) !== t0) throw new Error(`${f}: triangle count changed ${t0} -> ${tris(doc)}`);
  await io.write(file, doc); const size1 = fs.statSync(file).size; after += size1;
  console.log(`${f.padEnd(34)} ${(size0 / 1e6).toFixed(2).padStart(6)} MB -> ${(size1 / 1e6).toFixed(2).padStart(6)} MB  (${t0} triangles)`);
}
console.log(`total ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
