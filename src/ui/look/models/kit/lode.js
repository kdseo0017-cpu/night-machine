// A great lode of iron, one tile each, y = 0 where feet stand. Its tiles read as one broken seam: thick blocks of ore,
// rust red on their flanks and dark steel grey where they broke, stand close together in stained earth. It lies low: the
// machine drives over it. What is dug goes block after block and leaves a trench with a rim of thrown-up earth and crumbs.
//   state: { x, y, z, amount: 0..1 = what is left of it, n: 0..1 = a number of its own,
//   joins: { left, right, front, back, leftBack, rightBack, leftFront, rightFront } = where more of the lode lies, dug out or not }
import { hash2 as hash } from '../../noise.ts';
import { addFaces, clamp01, lerp, Mesher, mixPaint, Rig, rng, shardFaces, slots, smooth, TAU, tone } from './kit.js';
import { bed, BED, held, layouts, open } from './vein.js';

/** Which of the three drafts in docs/art/iron-lode.png: 1 slabs that lean one way, 2 boulders, 3 layers. The others go when one is chosen. */
const DRAFT = /** @type {number} */ (1);
/** How large the blocks of a tile are (half their length), the largest first. */
const BLOCKS = DRAFT === 2 ? [0.3, 0.27, 0.24, 0.21, 0.19, 0.17, 0.14, 0.12, 0.1, 0.09] : DRAFT === 3 ? [0.33, 0.3, 0.28, 0.25, 0.22, 0.2, 0.17, 0.14] : [0.27, 0.25, 0.23, 0.21, 0.19, 0.18, 0.16, 0.14, 0.13, 0.11, 0.1, 0.09];
/** The order in which they are dug: large and small by turns. */
const GOES = BLOCKS.map((_, i) => (i * 5 + 3) % BLOCKS.length);
if (new Set(GOES).size !== BLOCKS.length) GOES.forEach((_, i) => { GOES[i] = (i * 3 + 1) % BLOCKS.length; });
const PLACES = layouts(BLOCKS.map((r) => r * 0.8), 41);
const HEAPS = 3;
const CRUMBS = 9;
/** Stained earth and stray lumps round the seam, on its open sides. */
const STAINS = 2;
const SIDES = ['left', 'right', 'back', 'front'];

export function build({ cap = 1 } = {}) {
  const C = slots('vein');
  const m = new Mesher();
  const r = rng(19);
  const red = { ...mixPaint(C.ore, C.oreHot, 0.3), r: 1, m: 0 };
  const dull = { ...tone(red, 0.62), r: 1, m: 0 };
  const iron = { ...C.iron };
  const earth = tone(mixPaint(C.groundDark, C.ore, 0.8), 0.6);
  bed(m, r, 8, [earth, tone(earth, 0.88), tone(mixPaint(earth, red, 0.12), 0.95)], C.groundDark);
  const halo = [0.3, 0.42, 0.22].map((k) => tone(mixPaint(C.groundDark, red, k), 0.86));
  for (const side of SIDES) for (let i = 0; i < STAINS; i++) m.part(`h${side}${i}`, 0, 0, 0, () => {
    const ring = Array.from({ length: 9 }, (_, k) => [(k / 9) * -TAU, 0.8 + 0.35 * r()]);
    const top = ring.map(([a, k]) => m.v(Math.cos(a) * k * 0.3, 0.003 + 0.001 * i, Math.sin(a) * k * 0.3, 0, 1, 0, halo[i % 3]));
    const foot = ring.map(([a, k]) => m.v(Math.cos(a) * k * 0.42, -0.02, Math.sin(a) * k * 0.42, 0, 1, 0, C.groundDark));
    for (let k = 1; k < 8; k++) m.t(top[0], top[k], top[k + 1]);
    for (let k = 0; k < 9; k++) m.q(foot[k], foot[(k + 1) % 9], top[(k + 1) % 9], top[k]);
  });
  for (let i = 0; i < 6; i++) m.part(`s${i}`, 0, 0, 0, () => addFaces(m, shardFaces(r, 0.075, 0.05, 0.055, 4), red, { paintFn: (nx, ny) => (ny > 0.6 && i % 2 ? iron : red) }));
  BLOCKS.forEach((rad, i) => m.part(`p${i}`, 0, 0, 0, () => {
    const q = 0.88 + 0.24 * r();
    // What broke faces up and shows the metal; the flanks are weathered.
    const bare = i % 4 !== 1;
    const paintFn = DRAFT === 2 ? (nx, ny) => tone(ny > 0.35 ? (bare ? iron : red) : ny > 0 ? red : dull, q * (0.85 + 0.3 * r())) : (nx, ny) => (ny > 0.62 && r() < 0.72 ? tone(iron, q * (0.85 + 0.4 * r())) : tone(ny > 0.1 ? red : dull, q * (0.85 + 0.3 * r())));
    if (DRAFT === 2) addFaces(m, shardFaces(r, rad, rad * 0.8, rad * 0.86, 16, { depth: [0.62, 0.84] }), red, { paintFn });
    else if (DRAFT === 3) {
      // Layers of iron and of rust, seen from their edge.
      const layers = 3 + (i % 2);
      for (let k = 0; k < layers; k++) m.box(0, 0, ((k + 0.5) / layers - 0.5) * rad * 1.5, rad * 2 * (0.8 + 0.2 * r()), rad * (0.9 + 0.35 * r()), (rad * 1.5) / layers, tone(k % 2 ? iron : red, q * (0.85 + 0.3 * r())), { bevel: 0.012 });
    } else addFaces(m, shardFaces(r, rad, rad * 0.95, rad * 0.62, 7, { depth: [0.6, 0.92] }), red, { paintFn });
  }));
  for (const side of SIDES) for (let i = 0; i < HEAPS; i++) m.part(`${side}${i}`, 0, 0, 0, () => {
    // A low mound with an uneven foot, long as the edge it lies on.
    const P = tone(mixPaint(C.groundDark, red, 0.28), 0.9 + 0.14 * r());
    const ring = Array.from({ length: 7 }, (_, k) => [(k / 7) * -TAU, 0.75 + 0.5 * r()]);
    const at = (k, long, wide, y, up) => m.v(Math.cos(ring[k][0]) * ring[k][1] * long, y, Math.sin(ring[k][0]) * ring[k][1] * wide, Math.cos(ring[k][0]) * (1 - up), up, Math.sin(ring[k][0]) * (1 - up), P);
    const [foot, back] = [ring.map((_, k) => at(k, 0.36, 0.26, -0.01, 0.9)), ring.map((_, k) => at(k, 0.17, 0.09, 0.045 + 0.02 * r(), 0.8))];
    const top = m.v(0.02, 0.06, 0, 0, 1, 0, P);
    for (let k = 0; k < 7; k++) { m.q(foot[k], foot[(k + 1) % 7], back[(k + 1) % 7], back[k]); m.t(top, back[k], back[(k + 1) % 7]); }
  });
  for (let i = 0; i < CRUMBS; i++) m.part(`c${i}`, 0, 0, 0, () => addFaces(m, shardFaces(r, 0.05, 0.035, 0.04, 3), i % 3 ? red : iron));
  return new Rig('lode', m, { cap });
}

const NONE = {};
export function pose(r, s) {
  r.put(s);
  const j = s.joins ?? NONE;
  const id = Math.floor((s.n ?? 0.5) * 9973);
  const left = s.amount ?? 1;
  const by = (i, k) => hash(id + 17 * i, k, 9);
  const gone = 1 - left;
  const k0 = lerp(0.6, 1, left) * (0.94 + 0.12 * by(0, 1));
  r.tint(0, k0, k0, k0);
  // Each open side draws back or bulges out by itself, so that nobody counts the tiles along the edge.
  const out = [1, 2, 3, 4].map((side) => 0.36 + 0.34 * by(side, 1));
  for (let i = 0; i < BED; i++) {
    const [gx, gz] = [((i % 3) - 1) / 3, (Math.floor(i / 3) - 1) / 3];
    const far = open(j, gx * 1.4, gz * 1.4);
    const wild = by(i, 2);
    const k = gx && gz && far > 0.5 && wild > 0.6 ? 0 : far < 0.5 ? 1.12 : lerp(1.1, 0.7, wild);
    const [x, z] = held(j, gx + (by(i, 3) - 0.5) * 0.08, gz + (by(i, 4) - 0.5) * 0.08, 0.36 * k, out);
    r.move(`bed${i}`, x, 0, z).turn(`bed${i}`, 0, by(i, 5) * TAU).size(`bed${i}`, k, 1, k);
  }
  const places = PLACES[id % PLACES.length];
  const [mx, mz] = [by(1, 10) < 0.5 ? -1 : 1, by(2, 10) < 0.5 ? -1 : 1];
  const last = places.length - 1;
  places.forEach(({ x: px, z: pz }, i) => {
    const part = `p${i}`;
    const rad = BLOCKS[i];
    const far = open(j, px * mx, pz * mz);
    const there = clamp01((left - (1 - GOES[i] / last) * 0.86) / 0.1);
    const k = smooth(there) * (0.92 + 0.2 * by(i, 11)) * lerp(1.14, 0.35 + 0.6 * by(i, 12), clamp01(far * 2.2 - 1));
    if (k <= 0.02) return void r.hide(part);
    const [x, z] = held(j, px * mx + (by(i, 13) - 0.5) * 0.06, pz * mz + (by(i, 14) - 0.5) * 0.06, rad * k * 0.85, out);
    // They all lean the same way, as the layers in the rock do; each a little its own way.
    if (DRAFT === 1) r.move(part, x, -rad * 0.12, z).turn(part, 0.42 + 0.3 * (by(i, 16) - 0.5), 0.6 + (by(i, 15) - 0.5) * 0.9, 0.25 * (by(i, 17) - 0.5)).size(part, k, k * (0.75 + 0.5 * by(i, 18)), k);
    else if (DRAFT === 2) r.move(part, x, -rad * 0.32, z).turn(part, 0.3 * (by(i, 16) - 0.5), by(i, 15) * TAU, 0.3 * (by(i, 17) - 0.5)).size(part, k * 1.1, k, k * 1.1);
    else r.move(part, x, -rad * 0.2, z).turn(part, 0.16 * (by(i, 16) - 0.5), 0.6 + (by(i, 15) - 0.5) * 0.7, 0.2 * (by(i, 17) - 0.5)).size(part, k * 1.05, k * (0.7 + 0.5 * by(i, 18)), k * 1.05);
  });
  SIDES.forEach((side, k) => {
    for (let i = 0; i < STAINS; i++) {
      if (j[side]) { r.hide(`h${side}${i}`); continue; }
      const [away, along] = [out[k] - 0.08 + 0.2 * by(i + 5 * k, 40), (i - 0.5) * 0.52 + (by(i + 5 * k, 41) - 0.5) * 0.2];
      const [x, z] = k === 0 ? [-away, along] : k === 1 ? [away, along] : k === 2 ? [along, -away] : [along, away];
      const size = 0.75 + 0.55 * by(i + 5 * k, 42);
      r.move(`h${side}${i}`, x, 0, z).turn(`h${side}${i}`, 0, by(i, 43) * TAU).size(`h${side}${i}`, size, 1, size);
    }
  });
  const sides = SIDES.filter((side) => !j[side]);
  for (let i = 0; i < 6; i++) {
    const side = sides[i % Math.max(1, sides.length)];
    const size = 0.5 + 0.9 * by(i, 50);
    if (!side || by(i, 51) > 0.8) { r.hide(`s${i}`); continue; }
    const k = SIDES.indexOf(side);
    const [away, along] = [out[k] + 0.06 + 0.36 * by(i, 52) ** 2, (by(i, 53) - 0.5) * 0.95];
    const [x, z] = k === 0 ? [-away, along] : k === 1 ? [away, along] : k === 2 ? [along, -away] : [along, away];
    r.move(`s${i}`, x, 0.01, z).turn(`s${i}`, 0, by(i, 54) * TAU).size(`s${i}`, size);
  }
  // The trench: earth thrown up round what is dug out, and crumbs of ore on its floor.
  const dug = smooth(clamp01(gone * 1.4 - 0.15));
  SIDES.forEach((side, k) => {
    for (let i = 0; i < HEAPS; i++) {
      const part = `${side}${i}`;
      if (j[side] || dug <= 0.02 || by(i + 9 * k, 25) < 0.22) { r.hide(part); continue; }
      const along = (i - 1) * 0.33 + (by(i + 9 * k, 20) - 0.5) * 0.3;
      const away = 0.5 + 0.16 * (by(i + 9 * k, 21) - 0.5);
      const size = dug * (0.6 + 0.9 * by(i + 9 * k, 22));
      const [x, z] = k === 0 ? [-away, along] : k === 1 ? [away, along] : k === 2 ? [along, -away] : [along, away];
      r.move(part, x, 0, z).turn(part, 0, (k < 2 ? TAU / 4 : 0) + (by(i + 9 * k, 23) - 0.5) * 1.3).size(part, size, dug * (0.8 + 0.5 * by(i + 9 * k, 24)), size);
    }
  });
  for (let i = 0; i < CRUMBS; i++) {
    const k = clamp01(gone * CRUMBS * 1.3 - i) * (0.7 + 0.8 * by(i, 30));
    if (k <= 0.02) r.hide(`c${i}`);
    else r.move(`c${i}`, (by(i, 31) - 0.5) * 0.8, 0.035, (by(i, 32) - 0.5) * 0.8).turn(`c${i}`, 0, by(i, 33) * TAU).size(`c${i}`, k);
  }
  r.done();
}
