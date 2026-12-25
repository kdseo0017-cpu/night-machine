// Generator, second tier, design B: the copper grows. One great winding fills the block from end to end, laid like a
// saddle on a lying drum, as today's small one is; the pole of iron in its middle has become the boiler with the eye.
import { Mesher, Rig, slots } from './kit.js';
import { bar, block, clamps, drum, embers, lids, lying, materials, nut, oblong, poseHeart, sheet } from './heart2.js';

export const EYE_AT = 0;
const AXIS = 0.24, DRUM = 0.8, EYE = 0.37, TOP = 1.44;
const on = lying(AXIS);
const TURNS = [[1.27, 1.04, 0.84], [1.085, 0.855, 0.655], [0.9, 0.67, 0.47]]; // half as long, half as wide (round the drum), corner
function winding(m, M, long, wide, corner, up = 0) {
  const r = DRUM + 0.05 + up;
  bar(m, oblong(long, wide, corner, 0.13, 10).map(([x, w]) => [...on(x, r, w / (DRUM + 0.05)), 0.09]), 8, M.copper, { closed: true });
}

export function build({ cap = 1 } = {}) {
  const C = slots('heart'), M = materials(C), m = new Mesher();
  block(m, C, M, () => 0.88);

  // ---- the iron that carries the winding, and a heavy flange at each end
  drum(m, AXIS, -1.3, 1.3, DRUM, M.black, { n: 28 });
  for (const s of [-1, 1]) drum(m, AXIS, s > 0 ? 1.31 : -1.43, s > 0 ? 1.43 : -1.31, 0.86, M.cast, { n: 28, bevel: 0.03 });
  for (const turn of TURNS) winding(m, M, ...turn);

  // The pole: worked iron that fills the inside of the last turn, and out of which the boiler rises.
  const rim = oblong(0.8, 0.57, 0.4, 0.13, 8), r = DRUM + 0.08;
  sheet(m, rim.length - 1, 3, (u, v) => {
    const [x, w] = rim[Math.round(u * (rim.length - 1))], k = [1, 0.94, 0.75, 0.55][Math.round(v * 3)], a = (w * k) / DRUM;
    return [...on(x * k, v === 0 ? DRUM : r, a), v < 0.5 ? x * 0.6 : 0, Math.cos(a), Math.sin(a)];
  }, M.cast);

  // ---- the boiler in the middle of it
  m.lathe(0, 0, 0, [[0.6, 0.8], [0.6, 1.12], [0.57, 1.16, 1], [0.545, 1.16], [0.535, 1.2], [0.5, 1.26], [0.45, 1.29]], 40, C.body);
  m.lathe(0, 0, 0, [[0.475, 1.24], [0.475, TOP - 0.04], [0.44, TOP, 1], [EYE + 0.03, TOP], [EYE, TOP - 0.03, 1], [EYE, 1.0]], 36, M.cast, { paintFn: (i) => (i < 3 ? M.castLight : i === 3 ? M.steel : M.black) });
  embers(m, C, 0, 1.1, EYE - 0.02, { lumps: 9 });
  lids(m, M, 0, 1.15, EYE - 0.012);

  clamps(m, C, M, (sx) => ({ x: sx * 0.7, z: 0, long: 0.5, y: 0.66, tilt: -0.02 }), { wide: 0.13 });
  return new Rig('heart', m, { cap, glows: 2 });
}
export const pose = poseHeart;

export const OFF = ['claw0', 'claw1', 'claw2', 'claw3'];
export function fitting(m, C) {
  const M = materials(C);
  // The two outer turns of the new winding are let down round the old boiler and the old winding.
  m.at(0, 0.26, 0, 0, () => winding(m, M, ...TURNS[0]), 0.02, 0.03);
  m.at(0.02, 0.36, 0.02, 0.03, () => winding(m, M, ...TURNS[1]), -0.02, -0.04);
  for (const x of [-0.6, -0.3]) nut(m, x, 0.5, 1.2, 0.13, 0.1, M.cast, M.steel);
}
