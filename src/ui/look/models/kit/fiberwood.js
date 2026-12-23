// The laboratory shelf in a third colour, with an imaginary cotton tree in each tray: a dwarf tree, all bark and boughs,
// pruned to an open middle; when it is ripe its pods burst into white tufts.
//   state: { x, z, yaw, grow: 0..1, hurt }
import { breakShelf, END, shelf } from './growshelf.js';
import { clamp01, Mesher, mixPaint, own, Rig, slots, smooth, TAU, tone } from './kit.js';

/** The foot of the tree in each tray, x; where its trunk forks, x and height over the soil. */
const TREES = [{ x: -0.09, fork: -0.03, h: 0.13 }, { x: 0.12, fork: 0.06, h: 0.14 }, { x: -0.13, fork: -0.07, h: 0.13 }];
/** The ends of the boughs: tree, x, height, z from the middle of the tray, radius of the tuft, turn. */
const TUFTS = [
  [0, -0.3, 0.25, 0.0, 0.15, 0.3], [0, 0.23, 0.28, -0.01, 0.172, 1.3],
  [1, -0.2, 0.28, 0.0, 0.17, 2.2], [1, 0.32, 0.25, -0.01, 0.148, 0.7],
  [2, -0.32, 0.25, 0.0, 0.145, 1.7], [2, 0.18, 0.28, 0.0, 0.172, 0.1],
];
/** Leaves: tree, x, height, z, size, the way it points (0 = +x, a quarter turn = -z), stays: 0 = falls when it is ripe, 1 = there from the first day, 2 = comes later and stays. */
const LEAVES = [
  [0, -0.13, 0.2, 0.05, 0.18, -2.5, 1], [0, 0.03, 0.22, -0.07, 0.18, 1.2, 1], [0, 0.39, 0.19, 0.05, 0.16, -0.4, 2], [0, 0.09, 0.2, 0.08, 0.18, -0.9, 0],
  [1, 0.0, 0.2, 0.07, 0.18, -2, 1], [1, 0.15, 0.22, -0.06, 0.18, 0.9, 1], [1, -0.37, 0.19, 0.04, 0.17, 2.9, 2], [1, -0.05, 0.22, -0.08, 0.17, 2.2, 0],
  [2, -0.17, 0.2, -0.05, 0.17, 2.4, 1], [2, 0.0, 0.22, -0.06, 0.18, 0.8, 1], [2, 0.36, 0.19, 0.04, 0.18, -0.3, 2], [2, 0.0, 0.2, 0.08, 0.17, -1.1, 0],
];
/** The leaves (linear r, g, b): never the fresh green of the food crop. */
const YOUNG = [0.17, 0.22, 0.1], GROWN = [0.105, 0.155, 0.085], RIPE = [0.1, 0.14, 0.085];

/** A limb from a to b, five-sided. */
function limb(m, a, b, r0, r1, P) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], flat = Math.hypot(d[0], d[2]), long = Math.hypot(flat, d[1]);
  m.at(a[0], a[1], a[2], Math.atan2(d[0], d[2]), () => m.cyl(0, long / 2, 0, r0, long, 5, P, { r2: r1, bevel: 0, cap: false }), Math.atan2(flat, d[1]));
}
/** A leaf like a broad hand with three blunt lobes, pointing along +x, its middle at the origin. */
const HAND = [[0, 0], [0.1, 0.4], [0.42, 0.58], [0.6, 0.5], [0.66, 0.27], [0.98, 0.1], [0.98, -0.1], [0.66, -0.27], [0.6, -0.5], [0.42, -0.58], [0.1, -0.4]];
function leaf(m, k, P) {
  const mid = [0.06 * k, 0.05 * k, 0], at = HAND.map(([x, z]) => [(x - 0.4) * k, -0.13 * k * Math.hypot(x - 0.4, z), z * k]);
  at.forEach((a, i) => m.tri(mid, a, at[(i + 1) % at.length], tone(P, i < 5 ? 0.86 : 1.14)));
}
/** The open pod: its dry brown wall split into points, and four locks of wool that swell out between them. */
const LOCKS = [[0, 0.54, 0.52], [1.5, 0.48, 0.45], [3.2, 0.56, 0.5], [4.75, 0.46, 0.47]];
function tuft(m, q, W) {
  for (let i = 0; i < 4; i++) {
    const a = 0.78 + (i / 4) * TAU, at = (c, r, y) => [Math.cos(c) * q * r, q * y, Math.sin(c) * q * r];
    m.tri(at(a, 1.12, 0.1), at(a - 0.55, 0.5, 0.12), at(a + 0.55, 0.5, 0.12), W.bur);
  }
  for (const [a, d, k] of LOCKS) {
    m.at(Math.cos(a) * d * q, 0, Math.sin(a) * d * q, -a, () => {
      m.lathe(0, 0, 0, [[k, 0], [k * 0.95, k * 0.5], [k * 0.6, k * 0.95], [0, k * 1.08]].map(([x, h]) => [x * q, h * q]), 8, W.white, { paintFn: (i) => (i ? W.white : W.shade) });
    });
  }
}
/** The closed pod: a green egg with a point. */
function pod(m, q, W) {
  m.lathe(0, 0, 0, [[q * 0.3, -q * 0.4], [q * 0.55, 0], [q * 0.4, q * 0.5], [0, q * 0.9]], 7, W.pod, { paintFn: (i) => [W.podDark, W.pod, W.podTip][i] });
}

export function build({ cap = 1 } = {}) {
  const C = slots('fiberwood');
  const W = { white: own('#e2ddd0', 0.95), shade: own('#a79d8b', 0.95), bur: own('#553c2c', 0.85), pod: own('#8f9c66', 0.6), podDark: own('#5c6d42', 0.65), podTip: own('#a9b27c', 0.6) };
  const bark = own('#76523b', 0.85), green = { c: [1, 1, 1], r: 0.7, m: 0, g: 0, t: 1 };
  // The blue of the material rack, for the crop that becomes cloth.
  const steel = { ...tone(slots('rack').body, 1.45), m: 0 };
  const m = new Mesher();
  shelf(m, C, { steel, bed: tone(C.dark, 0.6), bar: () => tone(C.light, 0.8) }, (i, { y, mid, z0, z1 }) => {
    const soil = y - 0.045, { x, fork, h } = TREES[i], top = [fork, soil + h, mid];
    m.plane(0, soil, mid, 2 * END, z1 - z0, tone(mixPaint(C.soil, C.cloth, 0.27), 0.92));
    m.part(`tree${i}`, x, soil, mid, () => {
      limb(m, [x, soil - 0.01, mid + 0.01], top, 0.052, 0.044, bark);
      // Pruned: the cut end of the old trunk shows in the open middle.
      m.cyl(fork, soil + h + 0.012, mid, 0.042, 0.03, 6, bark, { bevel: 0, top: tone(bark, 1.45) });
      for (const [tree, tx, th, tz] of TUFTS) {
        if (tree !== i) continue;
        const knee = [fork + (tx - fork) * 0.5, soil + h + (th - h) * 0.4, mid + (tx > fork ? 0.03 : -0.03)];
        limb(m, [fork, soil + h - 0.015, mid], knee, 0.036, 0.031, bark);
        limb(m, knee, [tx, soil + th + 0.01, mid + tz], 0.031, 0.024, bark);
      }
    }, `tray${i}`);
    TUFTS.forEach(([tree, tx, th, tz, q, turn], n) => {
      if (tree !== i) return;
      m.part(`tuft${n}`, tx, soil + th, mid + tz, () => m.at(tx, soil + th, mid + tz, turn, () => tuft(m, q, W)), `tree${i}`);
      m.part(`pod${n}`, tx, soil + th, mid + tz, () => m.at(tx, soil + th, mid + tz, 0, () => pod(m, q * 0.8, W)), `tree${i}`);
    });
    LEAVES.forEach(([tree, lx, lh, lz, k, a], n) => {
      if (tree === i) m.part(`leaf${n}`, lx, soil + lh, mid + lz, () => m.at(lx, soil + lh, mid + lz, a, () => leaf(m, k, green)), `tree${i}`);
    });
  });
  return new Rig('fiberwood', m, { cap, tints: 2 });
}

export function pose(o, s) {
  const g = clamp01(s.grow ?? 1), r = o.put(s);
  const up = smooth(g / 0.68), wide = 0.46 + 0.54 * up, burst = smooth((g - 0.72) / 0.26), full = clamp01((g - 0.42) / 0.24);
  for (let i = 0; i < 3; i++) r.size(`tree${i}`, wide, 0.45 + 0.55 * up, wide);
  TUFTS.forEach((_, n) => r.size(`pod${n}`, burst < 0.4 ? full : 0).size(`tuft${n}`, burst > 0 ? 0.42 + 0.58 * burst : 0));
  // First two leaves on a small stump, then all; when the pods burst, half of them have fallen and the wood lies open.
  LEAVES.forEach(([, , , , , , stays], n) => r.size(`leaf${n}`, stays === 1 ? (1.3 - 0.3 * up) * (1 - 0.35 * burst) : clamp01((g - 0.1) * 4) * (stays ? 1 : 1 - burst)));
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  r.tint(1, ...mix(mix(YOUNG, GROWN, up), RIPE, burst));
  breakShelf(r, s.hurt);
  // The tree in the fallen tray has lost half of its crop, the one under it all.
  if (s.hurt) for (const part of ['tuft4', 'pod4', 'tuft2', 'pod2', 'tuft3', 'pod3', 'leaf5', 'leaf6', 'leaf7', 'leaf4', 'leaf8']) r.hide(part);
  r.done();
}
