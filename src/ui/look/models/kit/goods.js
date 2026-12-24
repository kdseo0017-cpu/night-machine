// The goods. One bundle of each kind, about 0.4 tile wide; racks, floors and paws show one or more bundles.
//   state: { kind, x, y, z, yaw, scale }: y = what it lies on. KINDS lists the names.
//   shown(volume) -> how many bundles stand for a volume;  floorSpot(i) -> where they lie on a tile
import { Mesher, paint, tone, shardFaces, addFaces } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P } from './common.js';
import { rng } from '../core/rng.js';

const SHALE = paint('#3a4250', 0.75), SHALE_L = paint('#566173', 0.7), SHALE_RIM = paint('#6b7688', 0.7), ORE = paint('#5a4640', 0.8), ORE_HOT = paint('#c9642a', 0.4, 0.55), STONE = paint('#7c8793', 0.92), STONE_D = paint('#626d7a', 0.92);
const STEEL = paint('#a4c3e8', 0.28, 0.6), STEEL_D = paint('#7596c4', 0.32, 0.55), CAP = paint('#ece0c4', 0.75), CAP_B = paint('#b98a5e', 0.8), STEM = paint('#f4eddb', 0.8);
const POT = paint('#c99a4e', 0.85), POT_D = paint('#a97a38', 0.88), CANE = paint('#cdbb66', 0.6), CANE_D = paint('#93903f', 0.65), BAND = paint('#6f9f35', 0.7);
const BOWL = paint('#8a5a34', 0.7), PLATE = paint('#f2efe6', 0.35), TRAY = paint('#8e2f45', 0.45), GOLD = paint('#e2b13c', 0.35, 0.5);
const STEW = paint('#a86a35', 0.5), GREEN = paint('#5fae3c', 0.6), CARROT = paint('#ee7d28', 0.5), MEAT = paint('#a44a34', 0.55), BERRY = paint('#c9324a', 0.4), RICE = paint('#f7efd2', 0.7);
const TIN = paint('#c4ccd2', 0.25, 0.7), LABEL = paint('#7a8c69', 0.6), CHEM = paint('#ea6a1f', 0.38, 0.1), CHEM_D = paint('#8f2f14', 0.45, 0.1), POLY = paint('#9a6be0', 0.32), POLY_D = paint('#6a43b0', 0.36), TEALC = paint('#23a79c', 0.4, 0.1);
const CORAL = paint('#d2553a', 0.55), RIM = paint('#f3e3c4', 0.75), FOOT = paint('#f7f0de', 0.8);

/** One mushroom: a round coral cap with a pale rim and pale dots, on a stout stem. */
function toadstool(m, x, y, z, R, h, dots = 4, seg = 10) {
  m.cyl(x, y + h / 2, z, R * 0.36, h, 7, FOOT, { bevel: 0 });
  m.cyl(x, y + h, z, R * 1.02, R * 0.2, seg, RIM, { bevel: R * 0.06 });
  m.ball(x, y + h + R * 0.06, z, R * 0.97, R * 0.68, R * 0.97, CORAL, { seg, rings: 4, half: true });
  for (let i = 0; i < dots; i++) { const a = i * 2.3 + x * 9 + 0.5, d = i ? 0.56 : 0.12, k = i ? 0.17 : 0.24; m.cyl(x + Math.cos(a) * R * d, y + h + R * (0.06 + 0.68 * Math.sqrt(1 - d * d)) - R * 0.02, z + Math.sin(a) * R * d, R * k, R * 0.1, 6, RIM, { bevel: R * 0.03 }); }
}

/** A block of stone as it was broken out: blunt corners, each cut off differently, a worn rim, and dark sides, so that the gap to the next one shows from above. (x, z) = its middle, y = what it lies on. */
export function block(m, r, x, y, z, sx, high, sz, P) {
  const [hx, hz] = [sx / 2, sz / 2], cut = () => 0.018 + 0.05 * r();
  const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => { const ends = [[a * hx, b * (hz - cut())], [a * (hx - cut()), b * hz]]; return a * b > 0 ? ends : ends.reverse(); });
  m.prism(poly.map(([a, b]) => [x + a, z + b]), y, y + high, P, { flat: true, bevel: 0.03, drop: 0.035, rim: tone(P, 1.06), side: tone(P, 0.16) });
}
/** A tin on its side, along z: from above one sees the ribs of its green wall. (x, z) = its middle, y = what it lies on. */
export function lyingTin(m, x, y, z, r, long, P) {
  m.cyl(x, y + r, z, r * 0.94, long, 10, P, { axis: 'z', bevel: 0, cap: false });
  for (const at of [-0.17, 0.17]) m.cyl(x, y + r, z + at * long, r * 0.98, long * 0.1, 10, tone(P, 0.6), { axis: 'z', bevel: 0 });
  for (const e of [-1, 1]) m.cyl(x, y + r, z + e * long * 0.46, r, long * 0.12, 10, TIN, { axis: 'z', bevel: 0, capStart: true });
}

const M = {
  shale(m) { // dark flat slabs, stacked crooked
    const r = rng(4);
    [[-0.05, 0.03, 0.02, 0.36, 0.28, 0.1], [0.06, 0.1, -0.03, 0.32, 0.25, -0.35], [-0.02, 0.17, 0.02, 0.25, 0.2, 0.5]].forEach(([x, y, z, w, d, a], i) => m.at(x, y, z, a, () => {
      const n = 6, poly = Array.from({ length: n }, (_, k) => { const b = (k / n) * 6.283, q = 0.85 + r() * 0.3; return [Math.cos(b) * w * 0.55 * q, Math.sin(b) * d * 0.55 * q]; });
      m.prism(poly, 0, 0.065, i === 2 ? SHALE_L : tone(SHALE, 1 + i * 0.22), { flat: true, bevel: 0.022, drop: 0.022, rim: SHALE_RIM, side: tone(SHALE, 0.7) });
    }));
  },
  ore(m) { // rusty lumps with bright copper facets
    const r = rng(12);
    for (const [x, z, s, y] of [[-0.1, 0.05, 0.15, 0.1], [0.11, 0.07, 0.13, 0.09], [0.02, -0.11, 0.14, 0.1], [0.02, 0.02, 0.12, 0.2]]) {
      const f = shardFaces(r, s, s * 0.8, s * 0.9, 6, { depth: [0.5, 0.9] });
      m.at(x, y, z, r() * 6, () => addFaces(m, f, ORE, { paintFn: () => (r() < 0.3 ? ORE_HOT : tone(ORE, 0.8 + r() * 0.5)) }));
    }
  },
  stone(m) { // broken blocks, calm grey-brown
    const r = rng(23);
    block(m, r, -0.1, 0, 0, 0.185, 0.15, 0.34, STONE);
    block(m, r, 0.1, 0, 0.01, 0.185, 0.14, 0.33, STONE_D);
    m.at(0, 0.145, 0, 0.09, () => block(m, r, 0, 0, 0, 0.34, 0.13, 0.18, tone(STONE, 1.08)));
  },
  steel(m) { // blue-white bars, crossed
    for (let i = -1; i <= 1; i++) m.box(i * 0.125, 0.045, 0, 0.1, 0.085, 0.38, i ? STEEL : STEEL_D, { bevel: 0.025 });
    for (const s of [-1, 1]) m.box(0, 0.13, s * 0.09, 0.38, 0.085, 0.12, tone(STEEL, 1.1), { bevel: 0.03 });
  },
  mushrooms(m) {
    for (const [x, z, s, h] of [[-0.1, -0.07, 0.125, 0.08], [0.11, -0.05, 0.11, 0.07], [0.01, 0.11, 0.125, 0.08]]) toadstool(m, x, 0, z, s, h, 3, 9);
  },
  potato(m) {
    for (const [x, z, y, a, s] of [[-0.1, 0.06, 0.07, 0.4, 1], [0.1, 0.08, 0.065, -0.5, 0.92], [0.0, -0.1, 0.07, 1.4, 1.04], [0.01, 0.02, 0.17, 0.2, 0.85]]) m.at(x, y, z, a, () => m.ball(0, 0, 0, 0.125 * s, 0.075 * s, 0.09 * s, POT, { seg: 9, rings: 5, paintFn: (nx, ny) => (ny < -0.1 ? POT_D : POT) }));
  },
  fiberwood(m) { // a bundle of pale green canes with an orange band
    for (const [y, z] of [[0.05, -0.1], [0.05, 0], [0.05, 0.1], [0.13, -0.05], [0.13, 0.05]]) {
      m.cyl(0, y, z, 0.052, 0.44, 7, y > 0.1 ? CANE : CANE_D, { axis: 'x', bevel: 0.01 });
      for (const e of [-1, 1]) m.cyl(e * 0.222, y, z, 0.034, 0.01, 6, P.cream, { axis: 'x', bevel: 0 });
    }
    for (const x of [-0.11, 0.11]) m.box(x, 0.1, 0, 0.05, 0.2, 0.3, BAND, { bevel: 0.03 });
  },
  simpleMeal(m) { // a wooden bowl of stew
    m.cyl(0, 0.07, 0, 0.13, 0.14, 12, BOWL, { r2: 0.19 });
    m.cyl(0, 0.138, 0, 0.155, 0.02, 12, STEW, { bevel: 0 });
    for (const [x, z] of [[0.05, 0.04], [-0.06, 0.02], [0.0, -0.07]]) m.ball(x, 0.15, z, 0.035, 0.025, 0.035, CAP, { seg: 6, rings: 2, half: true });
  },
  fineMeal(m) { // a white plate with colour on it
    m.cyl(0, 0.025, 0, 0.2, 0.05, 16, PLATE, { bevel: 0.02 });
    m.cyl(0, 0.052, 0, 0.145, 0.006, 16, tone(PLATE, 0.9), { bevel: 0 });
    m.ball(-0.05, 0.06, -0.02, 0.075, 0.06, 0.06, MEAT, { seg: 8, rings: 3, half: true });
    m.ball(0.065, 0.06, -0.045, 0.05, 0.05, 0.05, GREEN, { seg: 7, rings: 3, half: true });
    m.ball(0.04, 0.06, 0.06, 0.055, 0.04, 0.045, CARROT, { seg: 7, rings: 3, half: true });
  },
  luxuryMeal(m) { // a square tray with a dome's worth of dishes and a golden rim
    m.box(0, 0.03, 0, 0.42, 0.06, 0.36, GOLD, { bevel: 0.02 });
    m.box(0, 0.05, 0, 0.36, 0.05, 0.3, TRAY, { bevel: 0.015 });
    m.cyl(-0.07, 0.085, 0.01, 0.1, 0.03, 12, PLATE, { bevel: 0.012 });
    m.ball(-0.07, 0.1, 0.01, 0.07, 0.07, 0.055, MEAT, { seg: 8, rings: 3, half: true });
    m.cyl(0.1, 0.1, -0.06, 0.055, 0.06, 9, PLATE, { bevel: 0.012 });
    m.ball(0.1, 0.125, -0.06, 0.042, 0.03, 0.042, RICE, { seg: 7, rings: 2, half: true });
    for (const [x, z] of [[0.08, 0.075], [0.13, 0.06], [0.11, 0.11]]) m.ball(x, 0.1, z, 0.03, 0.03, 0.03, BERRY, { seg: 6, rings: 3 });
  },
  preservedMeal(m) { // tins, two of them on their side
    for (const [x, z] of [[-0.09, 0.06], [0.1, 0.05]]) {
      m.cyl(x, 0.065, z, 0.092, 0.13, 10, LABEL, { bevel: 0, cap: false });
      m.cyl(x, 0.13, z, 0.096, 0.02, 10, TIN, { bevel: 0.006 });
      m.cyl(x, 0.142, z, 0.06, 0.006, 10, tone(TIN, 0.75), { bevel: 0 });
    }
    m.at(0, 0, -0.12, 1.45, () => lyingTin(m, 0, 0, 0, 0.085, 0.2, LABEL));
    m.at(0.01, 0.13, 0.03, 0.5, () => lyingTin(m, 0, 0, 0, 0.085, 0.2, LABEL));
  },
  chemfuel(m) { // an orange-red canister with a black cap and a warning band
    m.box(0, 0.15, 0, 0.36, 0.28, 0.24, CHEM, { top: tone(CHEM, 1.1) });
    m.box(0, 0.292, 0, 0.09, 0.014, 0.2, P.cream, { bevel: 0 });
    m.box(-0.1, 0.32, 0, 0.12, 0.05, 0.05, CHEM_D, { bevel: 0.015 });
    m.cyl(0.115, 0.32, 0, 0.045, 0.06, 8, P.black);
  },
  polymer(m) { // violet spools
    for (const s of [-1, 1]) {
      m.cyl(s * 0.1, 0.11, 0, 0.085, 0.3, 12, POLY, { axis: 'z', bevel: 0.02 });
      for (const e of [-1, 1]) m.cyl(s * 0.1, 0.11, e * 0.15, 0.105, 0.03, 12, POLY_D, { axis: 'z', bevel: 0.01 });
    }
    m.cyl(0, 0.25, 0, 0.075, 0.26, 12, tone(POLY, 1.25), { axis: 'x', bevel: 0.02 });
  },
  component(m) { // a teal block with a brass gear on it
    m.box(0, 0.08, 0, 0.36, 0.16, 0.32, TEALC, { top: tone(TEALC, 1.05) });
    m.cyl(0.02, 0.185, 0, 0.1, 0.05, 12, GOLD, { bevel: 0.012 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; m.at(0.02 + Math.cos(a) * 0.105, 0.185, Math.sin(a) * 0.105, -a, () => m.box(0, 0, 0, 0.05, 0.045, 0.05, GOLD, { bevel: 0.01 })); }
    m.cyl(0.02, 0.215, 0, 0.035, 0.03, 8, P.black, { bevel: 0.005 });
    for (const s of [-1, 1]) m.box(-0.13, 0.17, s * 0.09, 0.05, 0.03, 0.06, P.steelL, { bevel: 0.01 });
  },
};
export { ORE, ORE_HOT, SHALE, SHALE_RIM, STEEL, STEEL_D, STONE, STONE_D, TIN, LABEL };
export const KINDS = Object.keys(M);

export function build({ cap = 24, kinds = KINDS, cast = false } = {}) {
  return new RigSet('goods', Object.fromEntries(kinds.map((k) => { const m = new Mesher(); M[k](m); return [k, new Rig(`goods:${k}`, m, { cap, cast })]; })));
}
export function pose(o, s) { o.put(s.kind, s).done(); }

/** How many bundles stand for a volume (a floor tile holds 25, a rack 100, an otter carries up to 75). */
export const shown = (volume) => (volume <= 0 ? 0 : Math.min(8, Math.ceil(volume / 12.5)));
const Q = [[-0.21, 0.19, 0.1], [0.21, 0.2, -0.15], [-0.2, -0.21, -0.1], [0.21, -0.2, 0.2]];
/** Bundle i of a heap on the floor of a tile: [dx, y, dz, yaw]. */
export const floorSpot = (i, one = false) => (one ? [0, 0, 0, 0.12] : [Q[i % 4][0], i < 4 ? 0 : 0.2, Q[i % 4][1], Q[i % 4][2] * 2 + (i > 3 ? 0.5 : 0)]);
export const states = KINDS.map((kind) => ({ kind }));
export const gap = 1.05;
