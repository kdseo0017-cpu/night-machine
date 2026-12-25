// Generator, second tier, design D: the boiler has become a pressure vessel. A thick stepped body stands in the middle of
// the block, its lid held down by a ring of studs as on a reactor; the eye lies at the bottom of a deep well, and the
// winding lies round the foot.
import { Mesher, Rig, slots, TAU, tone } from './kit.js';
import { block, clamps, embers, hoop, lids, materials, nut, poseHeart } from './heart2.js';

export const EYE_AT = 0;
const FOOT = 1.14, LID = 0.8, WELL = 0.42, TOP = 1.62, STUDS = 14;
const TURNS = [[1.06, 0.4], [0.93, 0.5]];

function lid(m, C, M) {
  m.lathe(0, 0, 0, [[LID, 1.14], [LID, 1.32], [LID - 0.05, 1.37, 1], [0.6, 1.37]], 44, M.castLight);
  for (let i = 0; i < STUDS; i++) { const a = ((i + 0.5) / STUDS) * TAU; nut(m, Math.cos(a) * 0.695, 1.36, Math.sin(a) * 0.695, 0.072, 0.11, M.cast, M.steel); }
  m.lathe(0, 0, 0, [[0.6, 1.36], [0.59, 1.5], [0.54, TOP - 0.03], [0.5, TOP, 1], [WELL + 0.03, TOP], [WELL, TOP - 0.04, 1]], 40, C.body, { paintFn: (i) => (i === 3 ? M.steel : C.body) });
}

export function build({ cap = 1 } = {}) {
  const C = slots('heart'), M = materials(C), m = new Mesher();
  block(m, C, M, (x) => Math.max(0.84, Math.sqrt(Math.max(0, FOOT ** 2 - x * x))));

  // ---- the foot with the winding on it, and the body in two steps
  m.lathe(0, 0, 0, [[FOOT, 0.08], [FOOT, 0.27], [FOOT - 0.04, 0.31, 1], [0.8, 0.42]], 48, M.black);
  for (const [R, y] of TURNS) hoop(m, 0, y, 0, R, 0.08, M.copper);
  m.lathe(0, 0, 0, [[0.86, 0.3], [0.86, 0.66], [0.82, 0.71, 1], [0.74, 0.71], [0.74, 1.15]], 44, M.cast);
  lid(m, C, M);

  // ---- the well: its wall takes the light of the fire below
  m.lathe(0, 0, 0, [[WELL, TOP - 0.04], [WELL - 0.02, 1.2], [WELL - 0.04, 0.85], [WELL - 0.05, 0.5]], 32, M.black, { paintFn: (i) => (i === 0 ? M.black : tone(C.fire, i === 1 ? 0.02 : 0.07)) });
  embers(m, C, 0, 0.62, WELL - 0.05, { lumps: 11 });
  lids(m, M, 0, 0.72, WELL - 0.055);

  clamps(m, C, M, () => ({ x: 0, long: 0.84, y: 0.62, tilt: 0.02 }), { wide: 0.13 });
  return new Rig('heart', m, { cap, glows: 2 });
}
export const pose = poseHeart;

export const OFF = ['claw0', 'claw2'];
export function fitting(m, C) {
  const M = materials(C);
  m.at(-0.42, 0.02, 0.04, 0, () => lid(m, C, M), 0.04, -0.05);
  hoop(m, 0.02, 1.12, 0, 1.06, 0.08, M.copper, { from: -75, to: 75, n: 24 });
}
