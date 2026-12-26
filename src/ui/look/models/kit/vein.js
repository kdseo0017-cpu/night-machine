// What otters dig in: rock, ore and shale, one tile each, y = 0 where feet stand. They differ by the size of their grain:
// large blocks, middle lumps, fine black grit. Rock stands up; ore and shale lie flush in the ground, and the machine
// drives over them. What is dug loses piece after piece, and what is left gets smaller.
//   state: { x, y, z, kind: 'rock' | 'ore' | 'shale', amount: 0..1 = what is left of it, n: 0..1 = a number of its own,
//   joins: { left, right, front, back, leftBack, rightBack, leftFront, rightFront } = where more of the same lies }
import { hash2 as hash } from '../../noise.ts';
import { clamp01, lerp, Mesher, mixPaint, Rig, RigSet, rng, slots, smooth, TAU, tone } from './kit.js';

// How large the pieces of a tile are (radius), the largest first. Three sizes of grain: large, middle, fine.
const ROCK = [0.42, 0.34, 0.3, 0.25, 0.21, 0.16, 0.12];
const ORE = [0.225, 0.21, 0.195, 0.18, 0.175, 0.16, 0.15, 0.135, 0.125, 0.1, 0.085];
/** In which order they are dug: large and small by turns, one of middle size is the last. */
const GOES = { rock: [5, 3, 0, 6, 1, 4, 2], ore: [7, 0, 3, 9, 1, 5, 2, 10, 6, 8, 4] };
/** What is worn flat shows more of its width. */
const FLUSH = 1.34;
export const BED = 9;
const STRAY = 6;
/** Flakes that lie on each patch of shale, and in each stray handful. */
const FLAKES = 8;
const HANDFUL = 5;

/** Places for the pieces that also fit round the edge of the tile, as if it went on for ever: so no seam is seen. */
export function layouts(radii, seed, many = 8) {
  const r = rng(seed);
  const wrap = (d) => Math.abs(d - Math.round(d));
  return Array.from({ length: many }, () => {
    const set = [];
    for (const rad of radii) {
      let best = null;
      for (let i = 0; i < 260; i++) {
        const [x, z] = [r() - 0.5, r() - 0.5];
        const room = Math.min(9, ...set.map((o) => Math.hypot(wrap(x - o.x), wrap(z - o.z)) - o.rad - rad));
        if (!best || room > best.room) best = { x, z, rad, room };
      }
      set.push(best);
    }
    return set;
  });
}
const PLACES = { rock: layouts(ROCK, 11), ore: layouts(ORE, 23) };

/** One worn block: an uneven outline, a rounded rim, a top that leans a little. The largest have a broken step on top. */
function block(m, r, rad, high, sides, P, { rim, lean, rough, step }) {
  const outline = (k0) => {
    const a0 = r() * TAU;
    const long = 1 - 0.25 * r();
    return Array.from({ length: sides }, (_, i) => {
      const a = a0 + ((i + (r() - 0.5) * 0.75) / sides) * TAU;
      const k = k0 * (1 - rough * r());
      return [Math.cos(a) * k, Math.sin(a) * k * long];
    });
  };
  const o = { bevel: rad * rim, drop: rad * rim * 1.3, top: P, side: tone(P, 0.72), foot: tone(P, 0.5) };
  m.at(0, 0, 0, r() * TAU, () => {
    m.prism(outline(rad), -0.24, step ? high * 0.72 : high, P, o);
    if (step) m.at(rad * 0.16, 0, rad * 0.1, 0, () => m.prism(outline(rad * 0.74), high * 0.5, high, P, { ...o, top: tone(P, 1.06) }));
  }, (r() - 0.5) * lean, (r() - 0.5) * lean);
}

/** The stained earth under the pieces, or the shale itself: flat patches that overlap, each running out into the ground. */
export function bed(m, r, sides, paints, edge, grains) {
  for (let i = 0; i < BED; i++) {
    m.part(`bed${i}`, 0, 0, 0, () => {
      const y = 0.004 + (i % 3) * 0.004 + Math.floor(i / 3) * 0.0015;
      const P = paints[(i * 2 + Math.floor(i / 3)) % paints.length];
      const ring = Array.from({ length: sides }, (_, j) => {
        const a = ((j + (r() - 0.5) * 0.4) / sides) * -TAU;
        const k = 0.24 + 0.05 * r();
        return [Math.cos(a), Math.sin(a), k, k + 0.09 + 0.05 * r()];
      });
      const top = ring.map(([x, z, k]) => m.v(x * k, y, z * k, 0, 1, 0, P));
      const foot = ring.map(([x, z, , k]) => m.v(x * k, -0.1, z * k, 0, 1, 0, edge));
      for (let j = 1; j + 1 < sides; j++) m.t(top[0], top[j], top[j + 1]);
      for (let j = 0; j < sides; j++) m.q(foot[j], foot[(j + 1) % sides], top[(j + 1) % sides], top[j]);
      grains?.(m, i);
    });
  }
}
/** Shale breaks into thin flat flakes: one face each, a little tilted. */
function flake(m, r, x, z, size, P, y) {
  const a = r() * TAU;
  const p = [0, 1, 2].map((i) => [x + Math.cos(a - (i * TAU) / 3) * size * (0.7 + 0.6 * r()), y + (r() - 0.5) * size * 0.7, z + Math.sin(a - (i * TAU) / 3) * size * (0.7 + 0.6 * r())]);
  m.tri(p[0], p[1], p[2], P);
}

export function build({ cap = 1 } = {}) {
  const C = slots('vein');
  const pieces = (radii, seed, paint, high, how, earth, edge) => {
    const m = new Mesher();
    const r = rng(seed);
    bed(m, r, 8, earth, edge);
    radii.forEach((rad, i) => m.part(`p${i}`, 0, 0, 0, () => block(m, r, rad, high(rad), rad > 0.15 ? 6 : 5, paint(i, r), { ...how, step: rad > 0.28 })));
    return new Rig('vein', m, { cap });
  };
  const pale = mixPaint(C.stone, C.body, 0.55);
  const rust = { ...mixPaint(C.ore, C.oreHot, 0.13), r: 1, m: 0 };
  const fresh = { ...mixPaint(C.ore, C.oreHot, 0.22), r: 1, m: 0 };

  const flat = new Mesher();
  const r = rng(77);
  // Black with a little of the brown earth in it: next to brown the slate blue would look like water.
  const black = { ...mixPaint(mixPaint(C.shale, C.oil, 0.5), C.groundDark, 0.1), r: 0.9 };
  const brown = tone(C.groundDark, 1.2);
  toBrown = [0, 1, 2].map((i) => lerp(brown.c[i] / black.c[i], 1, TRACE));
  const bits = [tone(mixPaint(C.shaleLight, C.groundDark, 0.5), 0.72), tone(C.oil, 0.8), mixPaint(C.shale, C.groundDark, 0.2), tone(C.oil, 0.65)].map((p) => ({ ...p, r: 0.9 }));
  bed(flat, r, 6, [black, tone(black, 0.93), tone(black, 1.07)], mixPaint(C.groundDark, C.shale, 0.3), (m, i) => {
    for (let k = 0; k < FLAKES; k++) {
      const [a, far] = [r() * TAU, 0.35 * Math.sqrt(r())];
      flake(m, r, Math.cos(a) * far, Math.sin(a) * far, 0.03 + 0.022 * r(), bits[(i + k) % 4], 0.036);
    }
  });
  for (let i = 0; i < STRAY; i++) flat.part(`s${i}`, 0, 0, 0, () => { for (let k = 0; k < HANDFUL; k++) flake(flat, r, (r() - 0.5) * 0.36, (r() - 0.5) * (r() - 0.5) * 0.7, 0.024 + 0.02 * r(), bits[k % 4 ? 1 : 2], 0.01); });

  return new RigSet('vein', {
    rock: pieces(ROCK, 5, (i, q) => tone(pale, 0.93 + 0.12 * q()), (rad) => 0.16 + rad * 1.35, { rim: 0.15, lean: 0.2, rough: 0.2 }, [mixPaint(C.groundDark, C.stoneDark, 0.1)], C.groundDark),
    ore: pieces(ORE, 9, (i, q) => tone(i % 4 === 1 ? fresh : rust, 0.9 + 0.2 * q()), (rad) => 0.1 + rad * 1.3, { rim: 0.36, lean: 0.4, rough: 0.2 }, [tone(mixPaint(C.groundDark, C.ore, 0.85), 0.62)], C.groundDark),
    shale: new Rig('shale', flat, { cap, cast: false }), // flat on the ground
  });
}

/** How many times brighter the black ground gets by the time it is pumped dry: then it is nearly the brown around it, with a last trace of the black. */
let toBrown = [1, 1, 1];
const TRACE = 0.1;
const NONE = {};
/** How open the patch is at a place in the tile: 0 deep inside, 1 at an open side or corner. */
export function open(j, x, z) {
  const side = Math.max(j.left ? 0 : -x, j.right ? 0 : x, j.back ? 0 : -z, j.front ? 0 : z) * 2;
  const [h, v] = [x < 0 ? 'left' : 'right', z < 0 ? 'Back' : 'Front'];
  const corner = j[h + v] ? 0 : (Math.abs(x) + Math.abs(z)) * 1.15 - 0.15;
  return clamp01(Math.max(side, corner));
}
/** Keeps a round thing inside the tile at its open sides. `out` = how far it may go: left, right, back, front. */
export const held = (j, x, z, rad, out) => [
  Math.max(j.left ? rad - 0.76 : Math.min(0, rad - out[0]), Math.min(j.right ? 0.76 - rad : Math.max(0, out[1] - rad), x)),
  Math.max(j.back ? rad - 0.76 : Math.min(0, rad - out[2]), Math.min(j.front ? 0.76 - rad : Math.max(0, out[3] - rad), z)),
];

/** The sides on which more of the same lies, as one number. */
export const joined = (j) => (j.left ? 1 : 0) + (j.right ? 2 : 0) + (j.front ? 4 : 0) + (j.back ? 8 : 0) + (j.leftBack ? 16 : 0) + (j.rightBack ? 32 : 0) + (j.leftFront ? 64 : 0) + (j.rightFront ? 128 : 0);
export function pose(o, s) {
  const r = o.put(s.kind, s);
  const j = s.joins ?? NONE;
  const n = s.n ?? 0.5;
  const id = Math.floor(n * 9973);
  const left = s.amount ?? 1;
  if (r.still(id, left, joined(j))) return;
  const by = (i, k) => hash(id + 13 * i, k, 7);
  const shale = s.kind === 'shale';
  const k0 = 0.95 + 0.1 * by(0, 1);
  if (!shale) r.tint(0, k0, k0, k0);
  else r.tintA(0, toBrown.map((k) => lerp(k, 1, left)));

  // The ground of it: three by three patches; at an open side they draw back, each tile and each patch as far as it likes.
  const small = shale ? 1 : lerp(0.78, 1, smooth(left / 0.6));
  const back = (side) => (shale ? 0.54 : 0.5) - (shale ? 0.42 * by(side, 1) ** 1.3 : 0.08 * by(side, 1));
  const out = [back(1), back(2), back(3), back(4)];
  for (let i = 0; i < BED; i++) {
    const [gx, gz] = [((i % 3) - 1) / 3, (Math.floor(i / 3) - 1) / 3];
    const far = open(j, gx * 1.4, gz * 1.4);
    const wild = by(i, 2);
    let k = far < 0.5 ? (shale && !(j.left && j.right && j.front && j.back) ? 1.03 : 1.12) : lerp(1.05, shale ? 0.42 : 0.6, wild);
    if (gx && gz && far > 0.5 && wild > 0.45) k = 0;
    k *= small;
    const jig = far < 0.5 ? 0.05 : 0.12;
    const [x, z] = held(j, gx * small + (by(i, 3) - 0.5) * jig, gz * small + (by(i, 4) - 0.5) * jig, 0.36 * k, out);
    r.move(`bed${i}`, x, 0, z).turn(`bed${i}`, 0, by(i, 5) * TAU).size(`bed${i}`, k, 1, k);
  }
  if (shale) {
    // Stray grains, only where the field ends.
    const sides = ['left', 'right', 'front', 'back'].filter((side) => !j[side]);
    for (let i = 0; i < STRAY; i++) {
      const side = sides[i % Math.max(1, sides.length)];
      const k = clamp01(left * STRAY - i);
      if (!side || k <= 0.02) { r.hide(`s${i}`); continue; }
      const [away, along] = [out[['left', 'right', 'back', 'front'].indexOf(side)] - 0.2 + 0.07 * by(i, 6), (by(i, 7) - 0.5) * 0.7];
      const [x, z] = side === 'left' ? [-away, along] : side === 'right' ? [away, along] : side === 'front' ? [along, away] : [along, -away];
      r.move(`s${i}`, x, 0, z).turn(`s${i}`, 0, side === 'left' || side === 'right' ? TAU / 4 : 0).size(`s${i}`, k, 1, k);
    }
    return void r.done();
  }

  // The pieces: they go one after the other, the largest first, and what is left gets smaller.
  const set = PLACES[s.kind];
  const places = set[id % set.length];
  const [mx, mz] = [by(1, 10) < 0.5 ? -1 : 1, by(2, 10) < 0.5 ? -1 : 1];
  const last = places.length - 1;
  places.forEach(({ x: px, z: pz, rad }, i) => {
    const part = `p${i}`;
    const far = open(j, px * mx, pz * mz);
    const there = clamp01((left - (1 - GOES[s.kind].indexOf(i) / last) * 0.82) / 0.14);
    let k = smooth(there) * lerp(0.74, 1, left) * (0.92 + 0.16 * by(i, 11));
    k *= lerp(s.kind === 'rock' ? 1.16 : 1.06, 0.62 + 0.3 * by(i, 12), clamp01(far * 2 - 1));
    if (k <= 0.02) return void r.hide(part);
    const [x, z] = held(j, px * mx + (by(i, 13) - 0.5) * 0.05, pz * mz + (by(i, 14) - 0.5) * 0.05, rad * k, out);
    if (s.kind === 'ore') {
      // Worn down to the ground: only the rough upper faces look out of the earth.
      const high = 0.1 + rad * 1.3;
      return void r.move(part, x, 0.05 + 0.02 * by(i, 16) - high * k * 0.9, z).turn(part, 0, by(i, 15) * TAU).size(part, k * FLUSH, k * 0.9, k * FLUSH);
    }
    r.move(part, x, -0.12 * (1 - Math.min(1, k)), z).turn(part, 0, by(i, 15) * TAU).size(part, k, k * lerp(1.1, 0.9, far), k);
  });
  r.done();
}
