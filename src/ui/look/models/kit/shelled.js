// The shelled monster: the same broken stone as the basic one (monster.js), but a low broad block that carries a roof of
// thick overlapping plates. Cold, they are pale slate with chipped edges. In fire the gaps and the edges begin to glow
// first, then the plates themselves; that glow is the only gauge of how soft the shell is.
//   state: as in monster.js; heat: 0 = cold .. 1 = 1000 degrees
//   It is slow and heavy: it leans instead of jumping. Dead, its plates split away from each other, tip outward and drop.
import { paint, tone } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { clamp01, smooth, TAU } from './common.js';
import { rng, hash2 } from '../core/rng.js';
import { body, GONE as SHARD_GONE, poseAs } from './monster.js';

const SLATE = paint('#74767a', 1), SHADE = paint('#4b4c50', 1), CHIP = paint('#a3a4a6', 0.6, 0.6), DEEP = paint('#1b1a1a', 1);
/** Of a glowing paint: how late it begins to glow, 0 = first (gaps, edges) .. 1 = last. Channel 2 is the heat (view/lit.js, HOT). */
const late = (p, k) => ({ ...p, g: 2 + 0.45 * k });
export const GONE = SHARD_GONE + 0.5;

/**
 *   slabs, claws, eyes  as in monster.js: one low block, short thick claws
 *   plates  [x, z, turn, half length, half width, corners, height of the middle, thickness, tilt along x, tilt along z],
 *           from the lowest to the one on top: each lies on the one before it. No two bodies and no two sides are alike.
 */
export const BODIES = [
  { seed: 131, // a broad front plate over two that slid to the right; the largest one rides on the back
    slabs: [[0, 0, 0.2, 0.36, 0.33, 6, 0.13, 0.2]], horns: [],
    claws: [[0.24, 0.2, 0.45, 0.95, 1.6], [0.22, -0.2, -0.5, 1.05, 1.5], [-0.16, 0.24, 1.95, 0.85, 1.5], [-0.18, -0.22, -2.1, 0.8, 1.5]], eyes: [],
    plates: [[-0.3, 0.03, 0.15, 0.17, 0.27, 6, 0.2, 0.1, 0, -0.42], [0.05, 0.27, 0.35, 0.28, 0.16, 5, 0.22, 0.1, 0.46, 0], [0.02, -0.27, -0.2, 0.3, 0.15, 6, 0.23, 0.1, -0.46, 0.05], [-0.08, -0.02, 0.5, 0.29, 0.24, 6, 0.34, 0.12, 0.05, -0.06], [0.24, 0.03, -0.12, 0.17, 0.3, 6, 0.31, 0.13, 0, 0.42]],
    look: [[0.385, 0.27, 0.115], [0.4, 0.25, -0.05]] },
  { seed: 257, // the shell has broken along the middle: two rows that do not meet, a gap between them
    slabs: [[-0.02, 0.02, -0.4, 0.37, 0.32, 6, 0.13, 0.22]], horns: [],
    claws: [[0.25, 0.17, 0.35, 1.05, 1.7], [0.2, -0.22, -0.65, 0.9, 1.5], [-0.12, 0.26, 1.7, 0.8, 1.5], [-0.2, -0.2, -2.3, 0.9, 1.5]], eyes: [],
    plates: [[-0.31, 0.14, -0.25, 0.16, 0.18, 5, 0.2, 0.1, 0.2, -0.4], [-0.27, -0.17, 0.4, 0.19, 0.17, 5, 0.23, 0.11, -0.28, -0.34], [0, 0.24, 0.1, 0.24, 0.17, 6, 0.27, 0.11, 0.36, 0.02], [-0.03, -0.18, -0.15, 0.25, 0.2, 6, 0.33, 0.12, -0.22, 0], [0.26, 0.13, 0.25, 0.17, 0.2, 5, 0.27, 0.12, 0.16, 0.44], [0.24, -0.2, -0.3, 0.19, 0.15, 5, 0.26, 0.11, -0.3, 0.38]],
    look: [[0.4, 0.27, 0.02], [0.37, 0.3, -0.06]] },
  { seed: 389, // one huge slab lies askew over the whole back, splinters of others stick out from under it
    slabs: [[0.01, -0.01, 0.6, 0.36, 0.34, 6, 0.13, 0.2]], horns: [],
    claws: [[0.24, 0.22, 0.6, 0.9, 1.5], [0.25, -0.16, -0.3, 1.1, 1.75], [-0.18, 0.22, 2.2, 0.85, 1.5], [-0.14, -0.25, -1.8, 0.8, 1.5]], eyes: [],
    plates: [[-0.28, -0.14, 0.5, 0.2, 0.19, 5, 0.19, 0.1, -0.2, -0.42], [-0.18, 0.25, -0.45, 0.25, 0.14, 5, 0.2, 0.1, 0.42, -0.1], [0.12, -0.28, 0.15, 0.24, 0.14, 6, 0.22, 0.1, -0.44, 0.08], [0.28, 0.12, 0.2, 0.15, 0.25, 6, 0.24, 0.12, 0.08, 0.44], [-0.02, 0, 0.75, 0.33, 0.27, 7, 0.36, 0.13, 0.1, 0.07]],
    look: [[0.385, 0.22, -0.13], [0.4, 0.22, 0.0]] },
];

/** A thick flat stone with a broad chipped edge, lying at the origin: its top rises to a crooked ridge. */
function plate(m, r, rx, rz, n, thick) {
  const rim = [], up = [], low = []; // it is never seen from below
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.5) / n) * TAU, k = 0.92 + r() * 0.2, x = Math.cos(a) * rx * k, z = Math.sin(a) * rz * k, chip = 0.76 + r() * 0.1;
    rim.push([x, 0.1 * thick, z]); up.push([x * chip, thick * (0.62 + r() * 0.2), z * chip]); low.push([x * 0.86, -thick * 0.45, z * 0.86]);
  }
  const ra = r() * Math.PI, rl = Math.min(rx, rz) * 0.35;
  const A = [Math.cos(ra) * rl, thick * 1.12, Math.sin(ra) * rl], B = [-A[0], thick * 0.86, -A[2]];
  const near = up.map((p) => (Math.hypot(p[0] - A[0], p[2] - A[2]) <= Math.hypot(p[0] - B[0], p[2] - B[2]) ? A : B));
  const put = (f, ...paints) => {
    // A face of its own for every triangle: corners of the rim glow long before those of the ridge.
    for (let i = 1; i + 1 < f.length; i++) m.tri(f[0], f[i + 1], f[i], paints[0], paints[i + 1], paints[i]);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, face = tone(r() < 0.3 ? SHADE : SLATE, 0.86 + r() * 0.26), edge = r() < 0.4 ? CHIP : tone(SLATE, 0.8 + r() * 0.3), rimmed = late(face, 0.42), ridge = late(face, 1);
    if (near[i] === near[j]) put([up[i], up[j], near[i]], rimmed, rimmed, ridge);
    else { put([up[i], up[j], near[j]], rimmed, rimmed, ridge); put([up[i], near[j], near[i]], rimmed, ridge, ridge); }
    put([rim[i], rim[j], up[j], up[i]], late(edge, 0.05), late(edge, 0.05), late(edge, 0.4), late(edge, 0.4));
    put([low[i], low[j], rim[j], rim[i]], late(DEEP, 0), late(DEEP, 0), late(SHADE, 0.05), late(SHADE, 0.05));
  }
}

const EYE = { c: [2.4, 0.12, 0.04], r: 0.3, m: 0, g: 1, t: 0 };
function shelled(V) {
  const m = body(V), r = rng(V.seed + 7);
  // What lies under the shell glows as soon as there is any glow: it is seen only through the gaps.
  for (let i = 0; i < m.mt.length; i += 4) if (m.mt[i + 2] === 0) m.mt[i + 2] = 2 + 0.45 * 0.3;
  V.plates.forEach(([x, z, turn, rx, rz, n, y, thick, tx, tz], i) => m.part(`p${i}`, x, y - thick * 0.4, z, () => m.at(x, y, z, -turn, () => plate(m, r, rx, rz, n, thick), tx, -tz), 'body'));
  // The eyes look out from under the front plate.
  m.part('eyes', 0, 0.12, 0, () => { for (const [x, y, z] of V.look) m.ball(x, y, z, 0.05, 0.035, 0.036, EYE, { seg: 4, rings: 2, smooth: false }); }, 's0');
  return m;
}
export const KINDS = BODIES.length;
/** How far a blast throws each body: they are too heavy to fly. */
export const LIGHT = [0.12, 0.16, 0.1];
export function build({ cap = 24 } = {}) { return new RigSet('shelled', Object.fromEntries(BODIES.map((V, i) => [i, new Rig(`shelled${i}`, shelled(V), { cap, glows: 2, tints: 1 })]))); }

const h = (...k) => hash2(...k) - 0.5;
/** The plates rattle when it is struck, and stand open while a pulse has locked it. When it dies the uppermost ones go first; each tips over its outer edge and falls flat. */
function plates(r, V, seed, dead, hitK, jam) {
  const n = V.plates.length;
  V.plates.forEach(([x, z, , , , , y], i) => {
    const name = `p${i}`;
    if (jam >= 0) {
      // One after another they click open on their inner edge and hang there.
      const u = clamp01((jam - 0.05 - i * 0.045) / 0.07), open = u * u * (3 - 2 * u) * (1 + 0.25 * Math.sin(Math.min(1, u) * Math.PI)), d = Math.hypot(x, z) || 1, a = (0.34 + 0.3 * hash2(seed, i, 8)) * open + (u >= 1 ? 0.025 * Math.sin(jam * 21 + i * 2) : 0);
      r.turn(name, -(z / d) * a, 0, (x / d) * a).move(name, (x / d) * 0.05 * open, 0.07 * open, (z / d) * 0.05 * open);
      return;
    }
    if (dead < 0) { if (hitK > 0) r.turn(name, h(seed, i, 1) * 0.3 * hitK, 0, h(seed, i, 2) * 0.3 * hitK).move(name, 0, 0.03 * hitK * hash2(seed, i, 3)); return; }
    const wait = 0.04 + (n - 1 - i) * 0.05, a = Math.max(0, dead - wait), d = Math.hypot(x, z) || 1, far = 0.17 + 0.14 * hash2(seed, i, 4), out = smooth(clamp01(a / 0.34));
    // it falls from its height, strikes the ground, and lies
    const floor = -(y - 0.07), drop = Math.max(floor, 0.5 * a - 7.5 * a * a), gone = 1 - smooth((dead - 1.15) / (GONE - 1.2));
    r.move(name, (x / d) * far * out, drop, (z / d) * far * out).turn(name, (z / d) * (0.55 + 0.5 * hash2(seed, i, 5)) * out, h(seed, i, 6) * 0.9 * out, -(x / d) * (0.55 + 0.5 * hash2(seed, i, 7)) * out).size(name, gone);
  });
}
const KIND = { bodies: BODIES, slow: 0.62, loose: 0.42, more: plates };
export const pose = (o, s, t) => poseAs(o, s, t, KIND);
export const gap = 1.35;
export const states = [
  ...BODIES.map((_, kind) => ({ kind, act: 'wait', seed: kind + 1, face: 0.7 })),
  ...[0.4, 0.6, 0.8, 1].map((heat, i) => ({ kind: i % 3, act: 'wait', seed: 4, heat, face: 0.7 })),
  { kind: 0, act: 'die', since: 0.2, seed: 5, face: 0.7 }, { kind: 1, act: 'die', since: 0.7, seed: 6, face: 0.7 },
];
