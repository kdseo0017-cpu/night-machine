// The goods. One bundle of each kind, about 0.4 tile wide; racks, floors and paws show one or more bundles.
//   state: { kind, x, y, z, yaw, scale }: y = what it lies on. KINDS lists the names.
//   shown(volume) -> how many bundles stand for a volume;  floorSpot(i) -> where they lie on a tile
import { Mesher, paint, tone, shardFaces, addFaces } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P } from './common.js';
import { rng } from '../core/rng.js';

const SHALE = paint('#15171b', 0.5), SHALE_L = paint('#4b5564', 0.3), ORE = paint('#5a4640', 0.8), ORE_HOT = paint('#c9642a', 0.4, 0.55), STONE = paint('#687683', 0.95);
const STEEL = paint('#a4c3e8', 0.28, 0.6), STEEL_D = paint('#7596c4', 0.32, 0.55), CAP = paint('#ece0c4', 0.75), CAP_B = paint('#b98a5e', 0.8), STEM = paint('#f4eddb', 0.8);
const POT = paint('#c99a4e', 0.85), POT_D = paint('#a97a38', 0.88), CANE = paint('#cdbb66', 0.6), CANE_D = paint('#93903f', 0.65), BAND = paint('#6f9f35', 0.7);
const BOWL = paint('#8a5a34', 0.7), PLATE = paint('#f2efe6', 0.35), TRAY = paint('#8e2f45', 0.45), GOLD = paint('#e2b13c', 0.35, 0.5);
const STEW = paint('#a86a35', 0.5), GREEN = paint('#5fae3c', 0.6), CARROT = paint('#ee7d28', 0.5), MEAT = paint('#a44a34', 0.55), BERRY = paint('#c9324a', 0.4), RICE = paint('#f7efd2', 0.7);
const TIN = paint('#c4ccd2', 0.25, 0.7), LABEL = paint('#7a8c69', 0.6), CAN = paint('#556372', 0.6, 0.15), CAN_L = paint('#c3cdd6', 0.55, 0.2), SPOUT = paint('#e08f22', 0.6), POLY = paint('#9a6be0', 0.32), POLY_D = paint('#6a43b0', 0.36);
const COG = paint('#97a4af', 0.6, 0.25), BUSH = paint('#b9753c', 0.55, 0.3), HOLE = paint('#12151a', 0.9);
const BOX = paint('#66755a', 0.7, 0.1), BRASS = paint('#e0a63c', 0.45, 0.25), POINT = paint('#b9c6d1', 0.35, 0.4), LINK = paint('#2b343d', 0.6, 0.2), HE = paint('#7f8f63', 0.55, 0.1), RING = paint('#ffd23e', 0.55), COPPER = paint('#d07a3a', 0.45, 0.4);
const CORAL = paint('#d2553a', 0.55), RIM = paint('#f3e3c4', 0.75), FOOT = paint('#f7f0de', 0.8);

/** One mushroom: a round coral cap with a pale rim and pale dots, on a stout stem. */
function toadstool(m, x, y, z, R, h, dots = 4, seg = 10) {
  m.cyl(x, y + h / 2, z, R * 0.36, h, 7, FOOT, { bevel: 0 });
  m.cyl(x, y + h, z, R * 1.02, R * 0.2, seg, RIM, { bevel: R * 0.06 });
  m.ball(x, y + h + R * 0.06, z, R * 0.97, R * 0.68, R * 0.97, CORAL, { seg, rings: 4, half: true });
  for (let i = 0; i < dots; i++) { const a = i * 2.3 + x * 9 + 0.5, d = i ? 0.56 : 0.12, k = i ? 0.17 : 0.24; m.cyl(x + Math.cos(a) * R * d, y + h + R * (0.06 + 0.68 * Math.sqrt(1 - d * d)) - R * 0.02, z + Math.sin(a) * R * d, R * k, R * 0.1, 6, RIM, { bevel: R * 0.03 }); }
}

/** A lump as it was broken out of the ground; `paintFn` colours its faces, by how far each looks up. (x, y, z) = its middle. */
const lump = (m, r, x, y, z, s, cuts, paintFn) => m.at(x, y, z, r() * 6, () => addFaces(m, shardFaces(r, s, s * 0.8, s * 0.92, cuts, { depth: [0.62, 0.9] }), STONE, { paintFn }));
/** A grey boulder: flat faces, the upper ones light, and dark sides, so that the gap to the next one shows from above. */
export const boulder = (m, r, x, y, z, s) => lump(m, r, x, y, z, s, 14, (_x, up) => tone(STONE, up < 0.35 ? 0.16 : 0.42 + 0.6 * up + 0.22 * r()));
/** A lump of shale: black, and here and there a face that shines. */
export const coal = (m, r, x, y, z, s) => lump(m, r, x, y, z, s, 10, (_x, up) => (up > 0.3 && r() < 0.18 ? SHALE_L : tone(SHALE, 0.45 + 0.8 * r())));
/** Half the outline of a beam's end, from the middle of its foot up to the middle of its top, in shares of its height: x, y, and how light the side is that starts there. */
const BEAM = [[0, 0, 0.5], [0.5, 0, 0.6], [0.5, 0.2, 0.5], [0.2, 0.38, 0.2], [0.2, 0.7, 0.14], [0.5, 0.76, 0.62], [0.5, 1, 1], [0, 1, 1]];
/** A short, heavy piece of a steel beam, along z: a wide top plate, a drawn-in waist, a wide foot. (0, 0, 0) = its middle, so that it can also lie on its side or stand on its end. */
export function beam(m, high, long, P) {
  const at = (i, s, z) => [s * BEAM[i][0] * high, (BEAM[i][1] - 0.5) * high, z * long * 0.5];
  const face = (pts, s, light) => m.fan(s > 0 ? pts : pts.reverse(), tone(P, light));
  for (const s of [-1, 1]) {
    for (let i = 0; i + 1 < BEAM.length; i++) face([at(i, s, -1), at(i + 1, s, -1), at(i + 1, s, 1), at(i, s, 1)], s, BEAM[i][2]);
    // the end: foot, waist and plate
    for (const [from, to] of [[1, 3], [3, 4], [4, 6]]) {
      const half = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => i >= from && i <= to);
      face([...half.map((i) => at(i, 1, s)), ...half.reverse().map((i) => at(i, -1, s))], s, 0.92);
    }
  }
}
/** A tin on its side, along z: from above one sees the ribs of its green wall. (x, z) = its middle, y = what it lies on. */
export function lyingTin(m, x, y, z, r, long, P) {
  m.cyl(x, y + r, z, r * 0.94, long, 10, P, { axis: 'z', bevel: 0, cap: false });
  for (const at of [-0.17, 0.17]) m.cyl(x, y + r, z + at * long, r * 0.98, long * 0.1, 10, tone(P, 0.6), { axis: 'z', bevel: 0 });
  for (const e of [-1, 1]) m.cyl(x, y + r, z + e * long * 0.46, r, long * 0.12, 10, TIN, { axis: 'z', bevel: 0, capStart: true });
}

/** A toothed wheel lying flat, r = to the tips of its eight teeth: a raised rim, a copper bush, a hole. (x, z) = its middle, y = what it lies on. */
export function cog(m, x, y, z, r, h, P = COG) {
  const body = r * 0.74;
  m.cyl(x, y + h / 2, z, body, h, 14, tone(P, 0.8), { top: tone(P, 1.12), bevel: h * 0.18 });
  for (let i = 0; i < 8; i++) m.at(x, y + h / 2, z, (i / 8) * Math.PI * 2, () => m.box(r * 0.83, 0, 0, r * 0.34, h, r * 0.3, tone(P, 0.72), { top: P, bevel: h * 0.14 }));
  m.cyl(x, y + h + 0.002, z, body * 0.78, 0.004, 14, tone(P, 0.5), { bevel: 0 });
  m.cyl(x, y + h + 0.008, z, body * 0.52, 0.018, 12, BUSH, { bevel: 0.005 });
  m.cyl(x, y + h + 0.019, z, body * 0.27, 0.004, 10, HOLE, { bevel: 0 });
}
/** The outline of a fuel can from its broad side, in shares of its height: a cut-off shoulder under the spout. */
const CAN_AT = [[-0.37, 0.5], [0.37, 0.5], [0.37, 0.02], [0.13, -0.2], [-0.37, -0.2]];
/** A fuel can on its broad side, `long` from its foot to its handle: the handle with its gap, the cross pressed into its sheet, the slanting spout, which alone is amber. (0, 0, 0) = its middle, on what it lies on; its foot is at +z. */
export function can(m, long, P = CAN) {
  const deep = 0.36 * long, d = deep / 2;
  m.prism(CAN_AT.map(([x, z]) => [x * long, z * long]), 0, deep, P, { top: tone(P, 1.12), bevel: 0.022 });
  for (const s of [-1, 1]) m.at(0, deep, 0.17 * long, s * 0.8, () => m.box(0, 0, 0, 0.7 * long, 0.05 * long, 0.075 * long, tone(P, 1.5), { bevel: 0.006 }));
  for (const x of [-0.31, 0.05]) m.box(x * long, d, -0.29 * long, 0.12 * long, deep * 0.6, 0.22 * long, CAN_L, { bevel: 0.012 });
  m.box(-0.13 * long, d, -0.44 * long, 0.48 * long, deep * 0.6, 0.12 * long, CAN_L, { bevel: 0.014 });
  m.at(0.27 * long, d, -0.11 * long, -0.74, () => m.box(0, 0, -0.14 * long, 0.21 * long, deep * 0.72, 0.36 * long, SPOUT, { bevel: 0.016 }));
}

/** An open box of cartridges, `long` along x: from above one sees the belt that lies folded in it, brass beside brass with the points one way. (0, 0, 0) = its middle, on what it lies on. */
export function rounds(m, long, P = BOX) {
  const deep = 0.7 * long, high = 0.36 * long, edge = 0.05 * long, wide = (long - 2 * edge) / 5;
  m.box(0, high * 0.3, 0, long, high * 0.6, deep, tone(P, 0.6), { bevel: 0.004 });
  for (const s of [-1, 1]) {
    m.box(0, high * 0.45, s * (deep - edge) / 2, long, high * 0.9, edge, P, { bevel: 0.005 });
    m.box(s * (long - edge) / 2, high * 0.45, 0, edge, high * 0.9, deep, P, { bevel: 0.005 });
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * wide, r = wide * 0.47, y = high * 0.6 + r;
    m.cyl(x, y, deep * 0.12, r, deep * 0.56, 8, BRASS, { axis: 'z', bevel: 0, capStart: true });
    m.cyl(x, y, -deep * 0.28, r * 0.25, deep * 0.24, 8, POINT, { axis: 'z', r2: r * 0.86, bevel: 0 });
  }
  m.box(0, high * 0.6 + wide * 0.86, deep * 0.12, long - 2 * edge, wide * 0.24, deep * 0.1, LINK, { bevel: 0 });
}
/** A stubby shell on its side, `long` along z with its point at +z: a wide body, a yellow ring, a copper band. (x, z) = its middle, y = what it lies on. */
export function shell(m, x, y, z, long, P = HE) {
  const r = 0.27 * long, tube = (at, h, wide, paintOf, to = wide, seg = 11) => m.cyl(x, y + r, z + at * long, wide * r, h * long, seg, paintOf, { axis: 'z', r2: to * r, bevel: 0, capStart: true });
  tube(-0.25, 0.5, 0.96, P);
  tube(-0.36, 0.09, 1.02, COPPER);
  tube(0.03, 0.06, 1, RING);
  tube(0.17, 0.24, 0.96, P, 0.68);
  tube(0.38, 0.18, 0.68, tone(P, 1.15), 0.34);
  tube(0.48, 0.06, 0.4, TIN, 0.2, 8);
}

const M = {
  shale(m) { // one large black lump, split into three that shine
    const r = rng(86);
    for (const [x, y, z, s] of [[-0.07, 0.12, -0.05, 0.145], [0.1, 0.1, -0.02, 0.12], [0, 0.09, 0.11, 0.115]]) coal(m, r, x, y, z, s);
  },
  ore(m) { // rusty lumps with bright copper facets
    const r = rng(12);
    for (const [x, z, s, y] of [[-0.1, 0.05, 0.15, 0.1], [0.11, 0.07, 0.13, 0.09], [0.02, -0.11, 0.14, 0.1], [0.02, 0.02, 0.12, 0.2]]) {
      const f = shardFaces(r, s, s * 0.8, s * 0.9, 6, { depth: [0.5, 0.9] });
      m.at(x, y, z, r() * 6, () => addFaces(m, f, ORE, { paintFn: () => (r() < 0.3 ? ORE_HOT : tone(ORE, 0.8 + r() * 0.5)) }));
    }
  },
  stone(m) { // one heavy boulder with a lower shoulder, as in its sign
    const r = rng(23);
    for (const [x, y, z, s] of [[-0.05, 0.14, -0.02, 0.17], [0.11, 0.08, 0.06, 0.125]]) boulder(m, r, x, y, z, s);
  },
  steel(m) { // a piece of a beam on its side: from above one sees its waist
    m.at(0, 0.12, 0, 0, () => beam(m, 0.27, 0.42, STEEL), 0, Math.PI / 2);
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
  chemfuel(m) { // one fuel can, on its broad side
    m.at(0, 0, 0, 0.12, () => can(m, 0.42));
  },
  steelRound(m) { // an open box of cartridges
    m.at(0, 0, 0, 0.1, () => rounds(m, 0.4));
  },
  explosiveShell(m) { // three stubby shells
    for (const x of [-0.095, 0.095]) shell(m, x, 0, 0, 0.34);
    m.at(0, 0.145, 0, 0.12, () => shell(m, 0, 0, 0, 0.34, tone(HE, 1.12)));
  },
  polymer(m) { // violet spools
    for (const s of [-1, 1]) {
      m.cyl(s * 0.1, 0.11, 0, 0.085, 0.3, 12, POLY, { axis: 'z', bevel: 0.02 });
      for (const e of [-1, 1]) m.cyl(s * 0.1, 0.11, e * 0.15, 0.105, 0.03, 12, POLY_D, { axis: 'z', bevel: 0.01 });
    }
    m.cyl(0, 0.25, 0, 0.075, 0.26, 12, tone(POLY, 1.25), { axis: 'x', bevel: 0.02 });
  },
  component(m) { // one large toothed wheel, and a small one on its rim
    cog(m, 0, 0, 0, 0.2, 0.075);
    m.at(0.115, 0.08, 0.1, 0.4, () => cog(m, 0, 0, 0, 0.105, 0.05), 0.1);
  },
};
export { ORE, ORE_HOT, STEEL, STEEL_D, TIN, LABEL };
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
