// Stones torn out of the ground by a pulse (fx/hang.ts): broken blocks of the pale rock that lies under the sand, with dark earth still on
// their undersides. Five shapes, flat facets, nothing rounded. (0, 0, 0) = the middle of a stone; at scale 1 it is about one tile across.
//   state: { x, y, z, yaw, pitch, roll, scale, kind: which shape, shade: 1 = as it is }
import { addFaces, paint, shardFaces, tone } from './geo.js';
import { Mesher, Rig, RigSet, rng } from './kit.js';

export const KINDS = 5;
const PALE = paint('#a8947a', 0.95), EDGE = paint('#d6c5a6', 0.9), EARTH = paint('#4b3828', 1);

function clod(seed) {
  const r = rng(seed), m = new Mesher(), wide = 0.5 + 0.1 * r(), deep = 0.36 + 0.14 * r();
  addFaces(m, shardFaces(r, wide, 0.36 + 0.12 * r(), deep, 13 + (seed % 4), { depth: [0.48, 0.78], keepBottom: false }), null, {
    paintFn: (nx, ny) => (ny < -0.25 ? EARTH : ny > 0.6 ? tone(EDGE, 0.9 + 0.2 * r()) : tone(PALE, 0.62 + 0.45 * r())),
  });
  return m;
}
export function build({ cap = 40 } = {}) {
  return new RigSet('clods', Object.fromEntries(Array.from({ length: KINDS }, (_, i) => [i, new Rig(`clods${i}`, clod(i * 13 + 5), { cap, glows: 1, tints: 1 })])));
}
export function pose(o, s) {
  const k = s.shade ?? 1;
  o.put(s.kind % KINDS, s).tint(0, k, k, k).done();
}
