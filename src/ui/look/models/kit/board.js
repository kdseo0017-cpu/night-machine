// The pebble board, 1 x 1: a round shallow dish of steel on the floor with a few worn pebbles from outside in it.
//   state: { x, z, yaw, taken: how many pebbles are in play }
// `pebble` is one of them in a paw or in the air: { x, y, z, scale }.
import { Mesher, own, Rig, rng, TAU } from './kit.js';

const HIGH = 0.045;
const STONES = ['#b4ada0', '#8f8a84', '#c4bcab', '#a3927d', '#77746f', '#aaa59c'];
const PLACES = [[-0.12, -0.1], [0.08, -0.14], [0, 0.03], [0.16, 0.05], [-0.14, 0.1], [0.05, 0.17]];

/** A worn stone: flat, and never quite round. */
function stone(m, x, y, z, s, i) {
  const r = rng(i * 7 + 3), a = r() * TAU, long = 1 + 0.25 * r();
  m.at(x, y + s * 0.5, z, a, () => m.ball(0, 0, 0, s * long, s * 0.55, s, own(STONES[i % STONES.length], 0.7), { seg: 10, rings: 5 }));
}

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  const plate = own('#565959', 0.6, 0.12), rim = own('#8b8d8b', 0.45, 0.25), dark = own('#3d3f40', 0.65, 0.2), well = own('#454847', 0.65, 0.1);
  m.lathe(0, 0, 0, [[0.36, 0], [0.42, 0.085, true], [0.39, 0.1, true], [0.35, 0.07], [0.3, 0.045], [0, 0.04]], 32, plate, { paintFn: (i) => (i < 1 ? dark : i < 3 ? rim : plate) });
  m.cyl(0, 0.044, 0, 0.12, 0.004, 20, well, { bevel: 0 });
  PLACES.forEach(([x, z], i) => m.part(`s${i}`, x, 0, z, () => stone(m, x, HIGH, z, 0.062 + 0.008 * ((i * 5) % 3), i)));
  return new Rig('board', m, { cap });
}

export function pose(o, s) {
  const r = o.put(s);
  PLACES.forEach((_, i) => r.show(`s${i}`, i >= (s.taken ?? 0)));
  r.done();
}

export const pebble = {
  build({ cap = 1 } = {}) {
    const m = new Mesher();
    stone(m, 0, 0, 0, 0.075, 2);
    return new Rig('pebble', m, { cap });
  },
  pose: (o, s) => o.put(s).done(),
};
