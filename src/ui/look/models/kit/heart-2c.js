// Generator, second tier, design C: a second stage on the same shaft. The boiler has moved to the left edge; behind it lie a
// large and a small turbine drum and the generator, and two thick steam pipes run past the first drum into the second.
import { Mesher, Rig, slots } from './kit.js';
import { bar, block, clamps, drum, embers, lids, lying, materials, nut, oblong, poseHeart } from './heart2.js';

export const EYE_AT = -0.66;
const AXIS = 0.42, EYE = 0.3, TOP = 1.1;
const on = lying(AXIS);
const COIL = 1.13, IRON = 0.66;
function winding(m, M, long, wide, up = 0) {
  bar(m, oblong(long, wide, 0.1, 0.12).map(([x, w]) => [...on(COIL + x, IRON + 0.045 + up, w / (IRON + 0.045)), 0.074]), 8, M.copper, { closed: true });
}
/** A steam pipe: out of the shoulder of the boiler, straight along the shaft, and with one bend down into the second drum. */
function pipe(m, M, s) {
  const r = 0.14, way = [[-0.52, 0.74, 0.5], [-0.44, 0.84, 0.545], [-0.33, 0.89, 0.625], [-0.2, 0.9, 0.64], [0.1, 0.9, 0.64], [0.42, 0.9, 0.64], [0.55, 0.9, 0.625], [0.645, 0.9, 0.53], [0.7, 0.89, 0.44], [0.715, 0.86, 0.34], [0.715, 0.74, 0.27]];
  bar(m, way.map(([x, y, z]) => [x, y, s * z, r]), 14, M.steel);
  // The one joint of each: two flanges against each other.
  m.cyl(-0.03, 0.9, s * 0.64, 0.2, 0.09, 20, M.castLight, { axis: 'x', bevel: 0.02, capStart: true });
}

export function build({ cap = 1 } = {}) {
  const C = slots('heart'), M = materials(C), m = new Mesher();
  block(m, C, M, () => 0.88);

  // ---- the boiler, as today
  m.cyl(EYE_AT, 0.28, 0, 0.7, 0.4, 32, M.black, { cap: false });
  m.lathe(EYE_AT, 0, 0, [[0.7, 0.44], [0.79, 0.45, 1], [0.79, 0.57], [0.76, 0.6, 1], [0.66, 0.6]], 40, M.cast);
  m.lathe(EYE_AT, 0, 0, [[0.71, 0.58], [0.705, 0.7], [0.64, 0.84], [0.52, 0.95], [0.4, 1.0]], 40, C.body);
  m.lathe(EYE_AT, 0, 0, [[0.41, 0.96], [0.41, TOP - 0.04], [0.375, TOP, 1], [EYE + 0.03, TOP], [EYE, TOP - 0.03, 1], [EYE, 0.68]], 32, M.cast, { paintFn: (i) => (i < 3 ? M.castLight : i === 3 ? M.steel : M.black) });
  embers(m, C, EYE_AT, 0.78, EYE - 0.02);
  lids(m, M, EYE_AT, 0.83, EYE - 0.012);

  // ---- the shaft: first stage, second stage, generator
  m.box(0.72, 0.29, 0, 1.4, 0.4, 1.66, C.dark, { top: M.cast, bevel: 0.04 });
  drum(m, AXIS, 0.02, 0.4, 0.68, C.body);
  drum(m, AXIS, 0.38, 0.84, 0.5, M.castLight);
  drum(m, AXIS, 0.39, 0.45, 0.54, M.cast, { bevel: 0.015 });
  drum(m, AXIS, 0.84, 1.4, IRON, M.black);
  winding(m, M, 0.205, 0.86);
  winding(m, M, 0.075, 0.7);
  for (const s of [-1, 1]) pipe(m, M, s);

  clamps(m, C, M, (sx) => ({ x: sx < 0 ? EYE_AT : 1.05, long: sx < 0 ? 0.62 : 0.4 }));
  return new Rig('heart', m, { cap, glows: 2 });
}
export const pose = poseHeart;

export const OFF = ['claw1', 'claw3'];
export function fitting(m, C) {
  const M = materials(C);
  // The casing of the second drum lies on the shaft, and one of the two pipes is laid across.
  m.at(-0.05, 0.42, -0.04, -0.1, () => { drum(m, AXIS, 0.38, 0.84, 0.5, M.castLight); drum(m, AXIS, 0.34, 0.4, 0.54, M.cast, { bevel: 0.015 }); drum(m, AXIS, 0.82, 0.88, 0.54, M.cast, { bevel: 0.015 }); }, 0, 0.04);
  m.at(-0.02, 0.18, 0.06, 0.12, () => pipe(m, M, 1));
  for (const x of [-0.75, -0.4]) nut(m, x, 0.5, -1.2, 0.13, 0.1, M.cast, M.steel);
}
