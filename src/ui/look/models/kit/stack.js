// Goods on the floor: one tile of a kind, piled up by layers. What there is less of is a lower pile.
//   state: { kind, x, y, z, amount: 0..1 = how full the tile is, n: 0..1 = a number of its own: how it is turned and which pieces lie crooked }
//   topOf(kind, amount) -> how high it is there
import { Mesher, tone, shardFaces, addFaces } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P } from './common.js';
import { rng } from '../core/rng.js';
import { hash2 as hash } from '../../noise.ts';
import { ORE, ORE_HOT, STEEL as BRIGHT, STEEL_D as BRIGHT_D, TIN as BRIGHT_TIN, LABEL, boulder, coal, beam, lyingTin, cog, can, rounds, shell } from './goods.js';

const BEAM = 0.25;
const CAN = 0.145;
const WHEEL = 0.085;
const FUEL_CAN = 0.46;
const AMMO_BOX = 0.4;
const SHELL = 0.4;
const TURN = Math.PI / 2;
/** So much bare metal beside a wall lamp would be one white glare: in a pile it is brushed. */
const brushed = (p) => ({ ...p, r: 0.62 });
const [STEEL, STEEL_D, TIN] = [BRIGHT, BRIGHT_D, BRIGHT_TIN].map(brushed);

const stone = (i) => (m) => boulder(m, rng(71 + i), 0, 0, 0, [0.2, 0.15, 0.175, 0.12][i % 4]);
/** Short pieces of a beam: upright, on their side, so that one sees the waist, and on their end, where one sees the whole outline. */
const steel = (i) => (m) => {
  const P = tone(i % 3 === 1 ? STEEL_D : STEEL, 0.94 + ((i * 5) % 4) * 0.05);
  if (i === 7) m.at(0, BEAM * 0.6, 0, 0, () => beam(m, BEAM * 1.2, BEAM * 1.2, P), TURN);
  else m.at(0, BEAM / 2, 0, 0, () => beam(m, BEAM, 0.43, P), 0, i === 4 || i === 6 ? TURN : 0);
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
const ore = (i) => (m) => {
  const r = rng(31 + i);
  const s = 0.14 + 0.03 * r();
  addFaces(m, shardFaces(r, s, s * 0.8, s * 0.95, 6, { depth: [0.5, 0.9] }), ORE, { paintFn: () => (r() < 0.24 ? ORE_HOT : tone(ORE, 0.8 + r() * 0.5)) });
};
const shale = (i) => (m) => { const r = rng(57 + i); coal(m, r, 0, 0, 0, 0.095 + 0.045 * r()); };
/** Toothed wheels: large ones flat, small ones leaning on them. */
const cogs = (i) => (m) => (i < 5 ? cog(m, 0, 0, 0, 0.215, WHEEL) : m.at(0, 0, 0, 0, () => cog(m, 0, 0, 0, i % 2 ? 0.215 : 0.15, WHEEL), i % 3 ? 0.16 : -0.12));
/** Fuel cans on their broad side, head to foot. */
const cans = (i) => (m) => m.at(0, 0, 0, i % 2 ? Math.PI : 0, () => can(m, FUEL_CAN));
/** Open boxes of cartridges. */
const boxes = () => (m) => rounds(m, AMMO_BOX);
/** Two shells side by side, every second pair the other way round. */
const shells = (i) => (m) => m.at(0, 0, 0, i % 2 ? Math.PI : 0, () => { for (const x of [-0.115, 0.115]) shell(m, x, 0, 0, SHELL); });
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
  stone: { piece: stone, high: 0.17, top: 99, slack: [0.03, 0.6, 0], at: heap(6, 0.12, 0.15) },
  steel: {
    piece: steel, high: BEAM, top: 6, slack: [0.008, 0.03, 0.03],
    at: [...[-1, 1].flatMap((z) => [-1, 0, 1].map((x) => [x * 0.295, 0, z * 0.23, 0])), [-0.18, BEAM, -0.2, TURN], [0.26, BEAM, 0.2, 0.15], [-0.16, BEAM, 0.24, TURN]],
  },
  preservedMeal: {
    piece: tins, high: CAN, top: 7, slack: [0.01, 0.04, 0.1],
    at: [...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => [x * 0.207, 0, z * 0.207, 0]), [-0.2, CAN, -0.2, 0], [0.2, CAN, -0.19, 0], [-0.18, CAN, 0.2, 0], [-0.1, 2 * CAN, -0.16, 0.25]],
  },
  component: {
    piece: cogs, high: WHEEL + 0.02, top: 5, slack: [0.015, 0.5, 0.05],
    at: [...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([x, z]) => [x * 0.225, 0, z * 0.225, 0.2]), [0, WHEEL, 0.02, 0], [-0.24, WHEEL, 0.22, 0.4], [0.22, WHEEL, -0.2, 0.1], [0.2, WHEEL, 0.24, 0.7], [-0.17, 2 * WHEEL, -0.16, 0.3]],
  },
  chemfuel: {
    piece: cans, high: 0.36 * FUEL_CAN, top: 4, slack: [0.01, 0.04, 0.06],
    at: [...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([x, z]) => [x * 0.215, 0, z * 0.235, 0]), [-0.16, 0.36 * FUEL_CAN, 0.18, TURN], [0.2, 0.36 * FUEL_CAN, -0.18, 0.25], [-0.2, 0.36 * FUEL_CAN, -0.2, 0.1]],
  },
  steelRound: {
    piece: boxes, high: 0.42 * AMMO_BOX, top: 5, slack: [0.01, 0.05, 0.05],
    at: [...[-1, 0, 1].map((z) => [-0.215, 0, z * 0.295, 0]), ...[-1, 1].map((z) => [0.215, 0, z * 0.295, 0]), [0.215, 0, 0, 0], [-0.2, 0.38 * AMMO_BOX, -0.14, 0.1], [0.19, 0.38 * AMMO_BOX, 0.16, TURN]],
  },
  explosiveShell: {
    piece: shells, high: 0.54 * SHELL, top: 4, slack: [0.01, 0.04, 0.05],
    at: [...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([x, z]) => [x * 0.23, 0, z * 0.22, 0]), [-0.12, 0.5 * SHELL, -0.2, 0], [0.14, 0.5 * SHELL, 0.19, 0.1], [-0.18, 0.5 * SHELL, 0.22, TURN]],
  },
  ore: { piece: ore, high: 0.14, top: 99, slack: [0.05, 0.6, 0], at: heap(7, 0.09, 0.13) },
  shale: { piece: shale, high: 0.11, top: 99, slack: [0.05, 0.6, 0], at: [...heap(9, 0.07, 0.1), ...[0, 1, 2, 3, 4].map((k) => [Math.cos(k * 1.257) * 0.16, 0.09, Math.sin(k * 1.257) * 0.16, k])].sort((a, b) => a[1] - b[1]) },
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
