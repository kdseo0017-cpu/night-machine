// Generator, second tier, design A: the eye grows. The boiler has taken over the block; a lid ring twice as heavy carries
// an eye half as wide again, four long clamps hold it down, and the winding closes up to it as a crescent.
import { Mesher, Rig, slots } from './kit.js';
import { bar, block, clamps, embers, lids, materials, nut, oblong, poseHeart, RAD, sheet } from './heart2.js';

export const EYE_AT = -0.3;
const FLANGE = 1.09, EYE = 0.47, TOP = 1.2;
const POLE = 1.42; // how far the middle of the crescent lies from the eye

/** Where a point of the winding lies: a = along the crescent, b = across it, in tiles; up = how high over the iron. */
const onCrescent = (a, b, up = 0) => {
  const r = POLE + b, w = (a / POLE);
  return [EYE_AT + Math.cos(w) * r, 0.88 - 0.55 * Math.max(0, b + 0.24) ** 1.6 + up, Math.sin(w) * r];
};
function winding(m, M, long, wide, thick, up = 0) {
  bar(m, oblong(long, wide, Math.min(0.2, wide * 0.95), 0.13).map(([a, b]) => [...onCrescent(a, b, up), thick]), 8, M.copper, { closed: true });
}
const TURNS = [[0.79, 0.27, 0.088], [0.615, 0.115, 0.08]];

export function build({ cap = 1 } = {}) {
  const C = slots('heart'), M = materials(C), m = new Mesher();
  block(m, C, M, (x) => { const d = x - EYE_AT; return Math.max(0.86, Math.sqrt(Math.max(0, 1.02 ** 2 - d * d))); });

  // ---- the boiler: a cast body, its flange, the shoulder, and the heavy ring of the lid
  m.cyl(EYE_AT, 0.28, 0, 0.98, 0.4, 40, M.black, { cap: false });
  m.lathe(EYE_AT, 0, 0, [[0.98, 0.42], [FLANGE, 0.43, 1], [FLANGE, 0.57], [FLANGE - 0.04, 0.61, 1], [0.95, 0.61]], 48, M.cast);
  m.lathe(EYE_AT, 0, 0, [[0.96, 0.6], [0.955, 0.72], [0.89, 0.88], [0.77, 0.99], [0.68, 1.02]], 48, C.body);
  m.lathe(EYE_AT, 0, 0, [[0.7, 0.98], [0.7, TOP - 0.05], [0.65, TOP, 1], [EYE + 0.045, TOP], [EYE, TOP - 0.05, 1], [EYE, 0.7]], 44, M.cast, { paintFn: (i) => (i < 3 ? M.castLight : i === 3 ? M.steel : M.black) });
  embers(m, C, EYE_AT, 0.82, EYE - 0.03, { lumps: 14 });
  lids(m, M, EYE_AT, 0.88, EYE - 0.015, { edge: 0.06 });

  // ---- the winding on its cradle of iron
  const half = 40 * RAD;
  sheet(m, 14, 4, (u, v) => { const b = (v - 0.5) * 0.66, [x, y, z] = onCrescent((u * 2 - 1) * half * POLE, b, -0.07); return [x, y, z, 0.25, 1, 0]; }, M.black);
  sheet(m, 14, 1, (u, v) => { const a = (u * 2 - 1) * half, r = POLE + 0.33, [, y] = onCrescent(0, 0.33, -0.07); return [EYE_AT + Math.cos(a) * r, v ? y : 0.08, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a)]; }, M.black);
  // Its pole: a bar of iron that fills the middle of the turns.
  sheet(m, 14, 4, (u, v) => { const b = (v - 0.5) * 0.12, [x, y, z] = onCrescent((u * 2 - 1) * 0.53, b, 0.03 - (Math.abs(v - 0.5) > 0.4 ? 0.05 : 0)); return [x, y, z, (v - 0.5) * 1.5, 1, 0]; }, M.cast);
  for (const [long, wide, thick] of TURNS) winding(m, M, long, wide, thick);

  clamps(m, C, M, (sx) => ({ x: EYE_AT, long: sx < 0 ? 0.68 : 0.98, y: 0.78, tilt: sx < 0 ? 0.12 : 0.1 }), { wide: 0.15, thick: 0.26, big: 0.15 });
  return new Rig('heart', m, { cap, glows: 2 });
}
export const pose = poseHeart;

/** Off the old machine while it is fitted, and what lies in it by then. */
export const OFF = ['lidB', 'lidF', 'claw0', 'claw2'];
export function fitting(m, C) {
  const M = materials(C);
  // The new ring of the lid hangs a little askew over the old eye.
  m.at(-0.42, 0.2, 0.06, 0, () => {
    m.lathe(0, 0, 0, [[0.7, 0.98], [0.7, TOP - 0.05], [0.65, TOP, 1], [EYE + 0.045, TOP], [EYE, TOP - 0.05, 1], [EYE, 0.9]], 44, M.cast, { paintFn: (i) => (i < 3 ? M.castLight : i === 3 ? M.steel : M.black) });
  }, 0.03, -0.05);
  // The first turn of the new winding lies over the old one.
  m.at(-0.06, 0.3, 0.05, 0.08, () => winding(m, M, ...TURNS[0]), 0.02, -0.12);
  // An arm of the new clamps, and its nut, on the front bunker.
  m.at(-0.75, 0.55, 1.18, 0.12, () => {
    m.prism([[0.7, -0.15], [0.7, 0.15], [-0.1, 0.2], [-0.2, 0], [-0.1, -0.2]], 0, 0.22, M.black, { top: M.castLight, bevel: 0.05 });
  });
  nut(m, 0.42, 0.55, 1.16, 0.15, 0.1, M.cast, M.steel);
}
