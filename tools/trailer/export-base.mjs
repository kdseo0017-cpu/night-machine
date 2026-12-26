// Writes what stands in the starting base (the generator, its lever, a door, a firing step, stacks of goods, otters by the
// fire) as finished triangles with their colours, and which of them glow.
//   node tools/trailer/export-base.mjs <folder>
import { build } from 'esbuild';
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = resolve(process.argv[2]), root = fileURLToPath(new URL('../..', import.meta.url)), file = join(out, 'base.tmp.mjs');
const kit = ['heart', 'lever', 'door', 'step', 'stack', 'otter'];
await build({ stdin: { contents: kit.map((k) => `export * as ${k} from './src/ui/look/models/kit/${k}.js';`).join(''), resolveDir: root, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'error' });
const M = await import(pathToFileURL(file).href);
rmSync(file);
const THINGS = [
  ['heart', 'heart', { burn: 1, fuel: 0.9, light: 1 }], ['lever', 'lever', { down: 0 }], ['door', 'door', { open: 0 }], ['step', 'step', {}],
  ...['steel', 'stone', 'preservedMeal'].flatMap((kind) => [0.13, 0.47, 0.81].map((n, i) => ['stack', `${kind}${i}`, { kind, n, amount: 1000 }])),
  ['otter', 'otter-idle', { act: 'idle', who: 1, seed: 1 }], ['otter', 'otter-warm', { act: 'warm', who: 2, seed: 2 }],
];
for (const [k, name, state] of THINGS) {
  const made = M[k].build({ cap: 1 }), rig = made.rigs ? made.rigs[state.kind ?? 'whole'] : made;
  M[k].pose(made, { i: 0, x: 0, y: 0, z: 0, face: 0, ...state }, 4.2);
  const g = rig.geometry, A = g.attributes, P = A.position, W = rig.instanceMatrix.array, m = rig.mat, row = rig.row, at = rig.uniforms.uRigAt.value.y;
  const index = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i), position = [], color = [], glow = [];
  for (let c = 0; c < index.length; c += 3) {
    const tri = index.slice(c, c + 3).map((i) => {
      const b = A.aBone.getX(i) * 12, v = [P.getX(i), P.getY(i), P.getZ(i)], q = [0, 1, 2].map((r) => m[b + r * 4] * v[0] + m[b + r * 4 + 1] * v[1] + m[b + r * 4 + 2] * v[2] + m[b + r * 4 + 3]);
      return [0, 1, 2].map((r) => W[r] * q[0] + W[4 + r] * q[1] + W[8 + r] * q[2] + W[12 + r]);
    });
    if (Math.hypot(...tri[0].map((v, i) => v - tri[1][i])) < 1e-6) continue; // a part that is hidden
    position.push(...tri.flat());
    glow.push(Math.round(A.aMat.getZ(index[c])));
    for (const i of index.slice(c, c + 3)) {
      const t = (at + Math.round(A.aMat.getW(i))) * 4;
      color.push(A.color.getX(i) * (row[t] || 1), A.color.getY(i) * (row[t + 1] || 1), A.color.getZ(i) * (row[t + 2] || 1));
    }
  }
  writeFileSync(join(out, `${name}.json`), JSON.stringify({ position: position.map((v) => +v.toFixed(4)), color: color.map((v) => +v.toFixed(4)), glow }));
  const lo = [0, 1, 2].map((r) => Math.min(...position.filter((_, i) => i % 3 === r)).toFixed(2)), hi = [0, 1, 2].map((r) => position.reduce((a, v, i) => (i % 3 === r && v > a ? v : a), -9).toFixed(2));
  console.log(name, position.length / 9, 'triangles', lo.join(' '), '..', hi.join(' '), [...new Set(glow)].join());
}
