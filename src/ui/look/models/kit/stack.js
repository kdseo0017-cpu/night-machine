// Goods on the floor: one tile of a kind, piled up by layers. What there is less of is a lower pile.
//   state: { kind, x, y, z, amount: 0..1 = how full the tile is, n: 0..1 = a number of its own: how it is turned and which pieces lie crooked }
//   topOf(kind, amount) -> how high it is there
import { Mesher, tone, shardFaces, addFaces } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P } from './common.js';
import { rng } from '../core/rng.js';
import { hash2 as hash } from '../../noise.ts';
import { ORE, ORE_HOT, SHALE, SHALE_RIM, STEEL as BRIGHT, STEEL_D as BRIGHT_D, STONE, STONE_D, TIN as BRIGHT_TIN, LABEL, block, lyingTin } from './goods.js';

const BLOCK = 0.155;
const BARS = 0.13;
const CAN = 0.145;
const TURN = Math.PI / 2;
/** So much bare metal beside a wall lamp would be one white glare: in a pile it is brushed. */
const brushed = (p) => ({ ...p, r: 0.62 });
const [STEEL, STEEL_D, TIN] = [BRIGHT, BRIGHT_D, BRIGHT_TIN].map(brushed);

const stone = (i) => (m) => block(m, rng(71 + i), 0, 0, 0, 0.275, BLOCK - 0.008, 0.41, tone(i % 3 === 1 ? STONE_D : STONE, 0.92 + ((i * 5) % 4) * 0.05));
/** Four bars side by side on more of them, held by two straps. */
const bars = (i) => (m) => {
  m.box(0, 0.035, 0, 0.8, 0.066, 0.23, tone(STEEL_D, 0.62), { bevel: 0 });
  for (let k = 0; k < 4; k++) m.box((((i * 3 + k * 5) % 4) - 1.5) * 0.012, 0.092, (k - 1.5) * 0.06, 0.82, 0.06, 0.054, tone((i + k) % 3 ? STEEL : STEEL_D, 0.92 + ((i + k * 3) % 4) * 0.05), { bevel: 0.012 });
  for (const s of [-1, 1]) m.box(s * 0.24, 0.065, 0, 0.05, 0.136, 0.25, P.black, { bevel: 0 });
};
/** Four tins on a tray, one or two of them on their side. */
const tins = (i) => (m) => {
  const green = (k) => tone(LABEL, 0.92 + ((i * 3 + k) % 4) * 0.05);
  m.box(0, 0.008, 0, 0.4, 0.016, 0.4, tone(TIN, 0.5), { bevel: 0 });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z], k) => {
    if ((k + i) % 4 < 1 + (i % 2)) return void m.at(x * 0.1, 0.016, z * 0.1, 0.12 * x * z, () => lyingTin(m, 0, 0, 0, 0.078, 0.185, green(k)));
    m.cyl(x * 0.1, 0.075, z * 0.1, 0.086, 0.12, 9, green(k), { bevel: 0, cap: false });
    m.cyl(x * 0.1, 0.133, z * 0.1, 0.091, 0.022, 9, TIN, { bevel: 0.007 });
    m.cyl(x * 0.1, 0.146, z * 0.1, 0.058, 0.005, 9, tone(TIN, 0.72), { bevel: 0 });
  });
};
const lump = (i) => (m) => {
  const r = rng(31 + i);
  const s = 0.14 + 0.03 * r();
  addFaces(m, shardFaces(r, s, s * 0.8, s * 0.95, 6, { depth: [0.5, 0.9] }), ORE, { paintFn: () => (r() < 0.24 ? ORE_HOT : tone(ORE, 0.8 + r() * 0.5)) });
};
const slab = (i) => (m) => {
  const r = rng(57 + i);
  const poly = Array.from({ length: 6 }, (_, k) => { const b = (k / 6) * 6.283, q = 0.85 + r() * 0.3; return [Math.cos(b) * 0.2 * q, Math.sin(b) * 0.155 * q]; });
  m.prism(poly, -0.035, 0.035, tone(SHALE, 0.95 + 0.25 * r()), { flat: true, bevel: 0.022, drop: 0.022, rim: SHALE_RIM, side: tone(SHALE, 0.7) });
};
/** A heap: a wide ring, a narrow one on it, one on top. */
const heap = (first, y0, step) => [
  ...Array.from({ length: first }, (_, k) => [Math.cos((k / first) * 6.283) * 0.29, y0, Math.sin((k / first) * 6.283) * 0.29, k * 1.3]),
  [0, y0, 0, 0.4],
  ...Array.from({ length: 4 }, (_, k) => [Math.cos(k * TURN + 0.5) * 0.155, y0 + step, Math.sin(k * TURN + 0.5) * 0.155, k * 2.1]),
  [0.02, y0 + 2 * step, 0, 0.9],
];

/** Of each kind: what one piece looks like, where the pieces lie (x, y, z, turn) in the order in which they come, how high a layer is, from which one on they lie on
 * top, and how crooked they may lie: off their place, turned, and off their place on top. */
const PILES = {
  stone: {
    piece: stone, high: BLOCK, top: 11, slack: [0.012, 0.05, 0.16],
    at: [
      ...[-1, 1].flatMap((z) => [-1, 0, 1].map((x) => [x * 0.283, 0, z * 0.21, 0])),
      ...[-1, 0, 1].flatMap((z) => [-1, 1].map((x) => [x * 0.21, BLOCK, z * 0.278, TURN])).slice(0, 5),
      [-0.2, 2 * BLOCK, -0.16, 0.06], [0.1, 2 * BLOCK, -0.17, -0.04], [-0.08, 2 * BLOCK, 0.19, TURN - 0.2],
    ],
  },
  steel: {
    piece: bars, high: BARS, top: 6, slack: [0.012, 0.03, 0.14],
    at: [...[-1, 0, 1].map((z) => [0, 0, z * 0.275, 0]), ...[-1, 0, 1].map((x) => [x * 0.27, BARS, 0, TURN]), [0, 2 * BARS, -0.16, 0.05], [0.02, 2 * BARS, 0.13, -0.09]],
  },
  preservedMeal: {
    piece: tins, high: CAN, top: 7, slack: [0.01, 0.04, 0.1],
    at: [...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.207, 0, z * 0.207, 0]), [-0.2, CAN, -0.2, 0], [0.2, CAN, -0.19, 0], [-0.18, CAN, 0.2, 0], [-0.1, 2 * CAN, -0.16, 0.25]],
  },
  ore: { piece: lump, high: 0.14, top: 99, slack: [0.05, 0.6, 0], at: heap(7, 0.09, 0.13) },
  shale: { piece: slab, high: 0.09, top: 99, slack: [0.05, 0.5, 0], at: heap(7, 0.035, 0.07).flatMap((p, i) => (i < 8 ? [p, [p[0] * 0.8, p[1] + 0.07, p[2] * 0.8, p[3] + 1]] : [[p[0], p[1] + 0.07, p[2], p[3]]])).sort((a, b) => a[1] - b[1]) },
};
export const KINDS = Object.keys(PILES);

const shown = (kind, amount) => (amount <= 0 ? 0 : Math.max(1, Math.round(PILES[kind].at.length * Math.min(1, amount))));
export const topOf = (kind, amount) => {
  const n = shown(kind, amount);
  return n === 0 ? 0 : PILES[kind].at[n - 1][1] + PILES[kind].high;
};

export function build({ cap = 8 } = {}) {
  return new RigSet('stack', Object.fromEntries(KINDS.map((kind) => {
    const m = new Mesher();
    const { at, piece } = PILES[kind];
    at.forEach(([x, y, z, turn], i) => m.part(`p${i}`, x, y, z, () => m.at(x, y, z, turn, () => piece(i)(m))));
    // By this name they get the colours of the goods.
    return [kind, new Rig(`goods:${kind}`, m, { cap })];
  })));
}

export function pose(o, s) {
  const id = Math.floor((s.n ?? 0.5) * 9973);
  const by = (i, k) => hash(id + 17 * i, k, 11) - 0.5;
  const { at, top, slack: [off, turn, over] } = PILES[s.kind];
  // Quarter turns, each a little out of line, and none in the middle of its tile.
  const r = o.put(s.kind, { ...s, x: s.x + by(0, 1) * 0.1, z: s.z + by(0, 2) * 0.1, yaw: Math.floor((by(0, 3) + 0.5) * 4) * TURN + by(0, 4) * 0.3, scale: 0.97 });
  const n = shown(s.kind, s.amount ?? 1);
  const k = 0.95 + 0.1 * (by(0, 5) + 0.5);
  r.tint(0, k, k, k);
  at.forEach((_, i) => {
    if (i >= n) return r.hide(`p${i}`);
    // The pieces on top were put there last: they lie the most crooked, and some reach over to the next pile, so that many
    // of them side by side are one load and no pattern of tiles.
    const [far, wild] = i >= top ? [over, 4] : [off, 1];
    r.move(`p${i}`, by(i + 1, 6) * 2 * far, 0, by(i + 1, 7) * 2 * far).turn(`p${i}`, 0, by(i + 1, 8) * 2 * turn * wild);
  });
  r.done();
}
export const states = KINDS.map((kind) => ({ kind }));
export const gap = 1.05;
