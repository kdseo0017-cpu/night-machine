// Writes one otter of the game, armed, standing still and looking out, and the basic turret, as finished triangles with their colours.
//   node tools/trailer/export-otter.mjs <folder>
import { build } from 'esbuild';
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = resolve(process.argv[2]), root = fileURLToPath(new URL('../..', import.meta.url)), file = join(out, 'otter.tmp.mjs');
await build({ stdin: { contents: `export * as otter from './src/ui/look/models/kit/otter.js'; export * as turret from './src/ui/look/models/kit/turret.js';`, resolveDir: root, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'error' });
const M = await import(pathToFileURL(file).href);
rmSync(file);
for (const [name, state] of [['otter', { act: 'ready', outfit: 'combat', who: 3, seed: 3 }], ['turret', { wake: 1, aim: -0.6 }]]) {
  const made = M[name].build({ cap: 1 }), rig = made.rigs ? made.rigs.whole : made;
  M[name].pose(made, { i: 0, x: 0, y: 0, z: 0, face: 0, ...state }, 4.2);
  const g = rig.geometry, A = g.attributes, P = A.position, W = rig.instanceMatrix.array, m = rig.mat, row = rig.row, at = rig.uniforms.uRigAt.value.y;
  const index = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i), position = [], color = [];
  for (const i of index) {
    const b = A.aBone.getX(i) * 12, v = [P.getX(i), P.getY(i), P.getZ(i)], q = [0, 1, 2].map((r) => m[b + r * 4] * v[0] + m[b + r * 4 + 1] * v[1] + m[b + r * 4 + 2] * v[2] + m[b + r * 4 + 3]);
    position.push(...[0, 1, 2].map((r) => W[r] * q[0] + W[4 + r] * q[1] + W[8 + r] * q[2] + W[12 + r]));
    const t = (at + Math.round(A.aMat.getW(i))) * 4;
    color.push(A.color.getX(i) * (row[t] || 1), A.color.getY(i) * (row[t + 1] || 1), A.color.getZ(i) * (row[t + 2] || 1));
  }
  writeFileSync(join(out, `${name}.json`), JSON.stringify({ position: position.map((v) => +v.toFixed(5)), color: color.map((v) => +v.toFixed(4)) }));
}
