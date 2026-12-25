// Generator, third tier (a drawing, not in the game): the step after heart-2c.js. The same shaft with the same two drums
// and steam pipes, but the boiler at its head now carries the great eye of heart-2a.js in its heavy ring, its flange fills
// the block from wall to wall, and long clamps run along the machine to hold it.
import { Mesher, Rig, slots } from './kit.js';
import { bar, block, clamps, drum, embers, lids, lying, materials, oblong, poseHeart } from './heart2.js';

export const EYE_AT = -0.48;
const AXIS = 0.42, FLANGE = 0.96, EYE = 0.44, TOP = 1.26;
const on = lying(AXIS);
const COIL = 1.17, IRON = 0.74;
function winding(m, M, long, wide) {
  bar(m, oblong(long, wide, 0.1, 0.12).map(([x, w]) => [...on(COIL + x, IRON + 0.045, w / (IRON + 0.045)), 0.074]), 8, M.copper, { closed: true });
}
/** A steam pipe: out of the shoulder of the boiler, along the shaft, and with one bend down into the second drum. */
function pipe(m, M, s) {
  const r = 0.15, way = [[-0.16, 0.76, 0.56], [-0.08, 0.88, 0.61], [0.02, 0.95, 0.655], [0.14, 0.97, 0.67], [0.36, 0.97, 0.67], [0.58, 0.97, 0.67], [0.7, 0.97, 0.65], [0.785, 0.97, 0.58], [0.82, 0.95, 0.47], [0.83, 0.9, 0.36], [0.83, 0.76, 0.28]];
  bar(m, way.map(([x, y, z]) => [x, y, s * z, r]), 14, M.steel);
  m.cyl(0.4, 0.97, s * 0.67, 0.21, 0.09, 20, M.castLight, { axis: 'x', bevel: 0.02, capStart: true });
}

export function build({ cap = 1 } = {}) {
  const C = slots('heart'), M = materials(C), m = new Mesher();
  block(m, C, M, () => 0.88);

  // ---- the boiler: its flange reaches in over the bunkers
  m.cyl(EYE_AT, 0.28, 0, 0.86, 0.4, 40, M.black, { cap: false });
  m.lathe(EYE_AT, 0, 0, [[0.86, 0.44], [FLANGE, 0.45, 1], [FLANGE, 0.58], [FLANGE - 0.04, 0.62, 1], [0.82, 0.62]], 48, M.cast);
  m.lathe(EYE_AT, 0, 0, [[0.87, 0.6], [0.865, 0.74], [0.81, 0.9], [0.71, 1.01], [0.62, 1.05]], 48, C.body);
  m.lathe(EYE_AT, 0, 0, [[0.645, 1.02], [0.645, TOP - 0.05], [0.6, TOP, 1], [EYE + 0.045, TOP], [EYE, TOP - 0.05, 1], [EYE, 0.72]], 44, M.cast, { paintFn: (i) => (i < 3 ? M.castLight : i === 3 ? M.steel : M.black) });
  embers(m, C, EYE_AT, 0.85, EYE - 0.03, { lumps: 13 });
  lids(m, M, EYE_AT, 0.92, EYE - 0.015, { edge: 0.06 });

  // ---- the shaft: first stage, second stage, generator
  m.box(0.76, 0.29, 0, 1.36, 0.4, 1.7, C.dark, { top: M.cast, bevel: 0.04 });
  drum(m, AXIS, 0.28, 0.64, 0.74, C.body);
  drum(m, AXIS, 0.62, 0.94, 0.55, M.castLight);
  drum(m, AXIS, 0.92, 1.42, IRON, M.black);
  winding(m, M, 0.21, 0.98);
  winding(m, M, 0.078, 0.8);
  for (const s of [-1, 1]) pipe(m, M, s);

  clamps(m, C, M, (sx, sz) => (sx < 0 ? { x: EYE_AT, long: 0.72, y: 0.78, tilt: 0.08 } : { x: -0.02, z: sz * 0.83, long: 1.2, y: 0.68, tilt: -0.02 }), { wide: 0.1, thick: 0.24, big: 0.145 });
  return new Rig('heart', m, { cap, glows: 2 });
}
export const pose = poseHeart;
