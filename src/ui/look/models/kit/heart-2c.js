// Generator, second tier, design C: a second stage on the same shaft. The boiler has moved to the left edge; behind it lie a
// large and a small turbine drum and the generator, and two thick steam pipes run past the first drum into the second.
import { blot, clamp01, Mesher, Rig, slots, smooth, tone } from './kit.js';
import { bar, block, clamps, drum, embers, lids, lying, materials, nut, oblong, poseHeart } from './heart2.js';

export const EYE_AT = -0.66;
const AXIS = 0.42, EYE = 0.3, TOP = 1.1;
const on = lying(AXIS);
const COIL = 1.13, IRON = 0.66;
const GONE = [0.36, 0.58]; // the piece of the outer turn that burns out when it is damaged, as parts of the way round
/** One turn of the winding, or a piece of it: from, to = 0..1 of the way round. */
function winding(m, P, long, wide, { from = 0, to = 1, lift = 0, thick = 0.074 } = {}) {
  const way = oblong(long, wide, 0.1, 0.12), n = way.length - 1, some = way.slice(Math.round(from * n), Math.round(to * n) + 1);
  bar(m, some.map(([x, w], i) => [...on(COIL + x, IRON + 0.045 + (lift * i) / (some.length - 1), w / (IRON + 0.045)), thick]), 8, P, { closed: to - from >= 1 });
}
const [OUTER, INNER] = [[0.205, 0.86], [0.075, 0.7]];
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
  winding(m, M.copper, ...OUTER, { to: GONE[0] });
  winding(m, M.copper, ...OUTER, { from: GONE[1] });
  m.part('whole', 0, 0, 0, () => winding(m, M.copper, ...OUTER, { from: GONE[0], to: GONE[1] }));
  winding(m, M.copper, ...INNER);
  for (const s of [-1, 1]) pipe(m, M, s);

  clamps(m, C, M, (sx) => ({ x: sx < 0 ? EYE_AT : 1.05, long: sx < 0 ? 0.62 : 0.4 }));

  // ---- damaged: the outer turn has burnt through at the front, and the clamp there has let go
  m.part('hurt', 0, 0, 0, () => {
    const soot = tone(C.dark, 0.5), [a, b] = GONE;
    winding(m, soot, ...OUTER, { from: a, to: a + 0.08, lift: 0.12, thick: 0.062 });
    winding(m, soot, ...OUTER, { from: b - 0.06, to: b, thick: 0.062 });
    blot(m, COIL + 0.02, 0.5, 0.78, 0.24, 0.07, 4, soot);
  });
  return new Rig('heart', m, { cap, glows: 2 });
}
export function pose(o, s, t) {
  poseHeart({ put: (words) => {
    const r = o.put(words);
    if (s.hurt) r.turn('claw3', 0, 0.75, 0).move('claw3', 0.02, 0.02, 0.03);
    return r.show('whole', !s.hurt).show('hurt', !!s.hurt);
  } }, s, t);
}

// ---- while it is fitted

/** What lies in it by then, one after the other: from which share of the work on, and how high it hangs before. */
const COMES = { nuts: 0.02, casing: 0.08, front: 0.38, back: 0.68 };
const [SETTLES, HANGS] = [0.1, 0.6];
/** The clamps that have come off the first machine by then, to make room; their nuts lie beside it. */
export const off = (fitted) => (fitted > COMES.nuts ? ['claw1', 'claw3'] : []);
/** The new parts that lie on the first machine: a model of its own, drawn over it. `fitted` = share of the work, 0..1. */
export const parts = {
  build({ cap = 1 } = {}) {
    const C = slots('heart'), M = materials(C), m = new Mesher();
    m.part('nuts', 0, 0, 0, () => { for (const [x, z] of [[-0.75, -1.2], [-0.4, -1.2], [-0.62, -1.02]]) nut(m, x, 0.5, z, 0.13, 0.1, M.cast, M.steel); });
    m.part('casing', 0, 0, 0, () => m.at(-0.05, 0.42, -0.04, -0.1, () => {
      drum(m, AXIS, 0.38, 0.84, 0.5, M.castLight);
      for (const x of [0.34, 0.82]) drum(m, AXIS, x, x + 0.06, 0.54, M.cast, { bevel: 0.015 });
    }, 0, 0.04));
    m.part('front', 0, 0, 0, () => m.at(-0.02, 0.3, 0.06, 0.12, () => pipe(m, M, 1)));
    m.part('back', 0, 0, 0, () => m.at(-0.02, 0.3, -0.05, -0.07, () => pipe(m, M, -1)));
    return new Rig('heart', m, { cap, glows: 1 });
  },
  pose(o, s) {
    const r = o.put(s);
    for (const [name, from] of Object.entries(COMES)) {
      const there = smooth(clamp01(((s.fitted ?? 1) - from) / SETTLES));
      r.show(name, there > 0).move(name, 0, HANGS * (1 - there), 0);
    }
    r.done();
  },
};
