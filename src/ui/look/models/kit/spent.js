// Empty cases that lie about on one tile, on the deck or on a wall: a few scattered ones, a layer, a thick heap. One shape for
// all three: parts of it are shown as the amount grows, so that no case jumps. Brass gone dull and steel; every case is a plain
// little pipe. Every copy is turned and shifted by its place, so that no pattern repeats.
// Most places never have more than the scattered ones, so these have a small shape of their own, the same cases as in the full one.
//   state: { x, y: what they lie on, z, yaw, amount: 0..3 = nothing, scattered, a layer, a heap }
import { Mesher, own, Rig, RigSet, rng, TAU } from './kit.js';

/** Of each step: in how many parts it comes, cases in a part, how far from the middle they lie, and how high they may lie. */
const STEPS = [{ parts: 4, n: 4, far: 0.6, high: 0 }, { parts: 4, n: 15, far: 0.57, high: 0.025 }, { parts: 5, n: 28, far: 0.47, high: 0.11 }];
const LONG = 0.125, THICK = 0.024;
const BRASS = [own('#7d6239', 0.62, 0.3), own('#6a5434', 0.7, 0.24), own('#8a7044', 0.6, 0.3), own('#5a4a33', 0.76, 0.18)];
const STEEL = [own('#6d7072', 0.62, 0.3), own('#55585a', 0.7, 0.24)];
const MOUTH = own('#1b1815', 0.9);

const shape = (name, steps, cap) => {
  const m = new Mesher(), r = rng(20261226);
  steps.forEach(({ parts, n, far, high }, s) => {
    for (let p = 0; p < parts; p++) m.part(`s${s}${p}`, 0, 0, 0, () => {
      for (let i = 0; i < n; i++) {
        // Denser toward the middle, with ragged edges.
        const a = r() * TAU, d = far * (s === 2 ? r() ** 0.95 : Math.sqrt(r())) * (0.75 + 0.25 * r()), low = 1 - (d / far) ** 2;
        const paint = r() < 0.24 ? STEEL[Math.floor(r() * 2)] : BRASS[Math.floor(r() * 4)];
        m.at(Math.cos(a) * d, THICK + high * low * (s === 2 ? (p + r()) / parts : r()), Math.sin(a) * d, r() * TAU, () => m.cyl(0, 0, 0, THICK * (0.9 + 0.2 * r()), LONG * (0.85 + 0.3 * r()), 5, paint, { axis: 'x', bevel: 0, top: MOUTH }), 0, high ? (r() - 0.5) * 0.7 : 0);
      }
    });
  });
  return new Rig(name, m, { cap });
};
export function build({ cap = 32 } = {}) {
  return new RigSet('spent', { few: shape('spent:few', STEPS.slice(0, 1), cap), full: shape('spent:full', STEPS, cap) });
}

export function pose(o, s) {
  const amount = s.amount ?? 0, few = amount <= 1, r = o.put(few ? 'few' : 'full', s);
  (few ? STEPS.slice(0, 1) : STEPS).forEach(({ parts }, k) => { for (let p = 0; p < parts; p++) r.show(`s${k}${p}`, amount - k > (p + 0.5) / parts); });
  r.done();
}
export const states = [{ amount: 1 }, { amount: 2 }, { amount: 3 }];
