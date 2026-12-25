// What the drawings of the old bunker share (bunker.js, bunker-2.js, bunker-3.js): 5 tiles wide and 4 deep, its middle at the
// origin, y = 0 on the ground, its door in the middle of the front (+z). The earth that lies against it, its door, and rubble.
//   state: { x, y, z, open: 0..1 = how far the door stands open }
import { addFaces, mixPaint, own, rng, shardFaces, TAU, tone } from './kit.js';

/** Bare earth, as the waste around it; matt, but without the grain of rock. */
export const EARTH = own('#7d5f42', 0.96);
export const DARK = own('#0c0c0d', 0.96);
export const RUST = own('#5b3a29', 0.8, 0.1);
export const IRON = own('#4a4b4d', 0.6, 0.3);

/**
 * Earth heaped against a wall: `path` = points along the foot of the wall [x, z, how high it lies there, how far it reaches],
 * counter-clockwise seen from above, so that outside is to the right of the way.
 */
export function heap(m, path, seed, P = EARTH) {
  const r = rng(seed);
  const n = path.length;
  const rows = path.map(([x, z, h, w], i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(n - 1, i + 1)]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(dx, dz) || 1, [ox, oz] = [-dz / l, dx / l];
    const at = (far, y) => [x + ox * far, y, z + oz * far];
    const [k, q] = [0.85 + 0.3 * r(), 0.85 + 0.3 * r()];
    return [at(-0.25, h * 1.02), at(w * 0.22, h * 0.86 * k), at(w * 0.6 * q, h * 0.36 * k), at(w * q, -0.04)];
  });
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < 3; j++) {
    const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
    const Q = tone(P, 0.86 + 0.2 * r() - 0.05 * j);
    m.tri(a, d, c, Q);
    m.tri(a, c, b, tone(Q, 0.94 + 0.1 * r()));
  }
}

/** Broken pieces that lie about: [x, z, size]. */
export function rubble(m, pieces, seed, P) {
  const r = rng(seed);
  for (const [x, z, s, y = 0] of pieces) {
    const faces = shardFaces(r, s, s * 0.6, s * (0.7 + 0.4 * r()), 6, { depth: [0.45, 0.9] });
    m.at(x, y + s * 0.25, z, r() * TAU, () => addFaces(m, faces, tone(P, 0.78 + 0.35 * r())), (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }
}

/** A stained, uneven patch on a flat top. */
export function stain(m, x, y, z, rx, rz, seed, P) {
  const r = rng(seed), n = 9, c = m.v(x, y, z, 0, 1, 0, P), ring = [];
  for (let i = 0; i < n; i++) { const a = -(i / n) * TAU, k = 0.65 + r() * 0.5; ring.push(m.v(x + Math.cos(a) * rx * k, y, z + Math.sin(a) * rz * k, 0, 1, 0, P)); }
  for (let i = 0; i < n; i++) m.t(c, ring[i], ring[(i + 1) % n]);
}

/**
 * The way in: a heavy door that lies aslant between two cheeks, as over the steps of a cellar, so that it is seen from
 * above. `w` wide, from (y0, z0) at its foot up to (y1, z1), where it hangs as the moving part `door`; behind it steps go
 * down into the dark.
 */
export function wayIn(m, w, [y0, z0], [y1, z1], P, side, { thick = 0.13, cheek = 0.36 } = {}) {
  const a = Math.atan2(y1 - y0, z0 - z1), L = Math.hypot(y1 - y0, z0 - z1), edge = tone(P, 1.35), rib = tone(mixPaint(P, IRON, 0.5), 1.1);
  const down = (fn) => m.at(0, y1, z1, 0, fn, a);
  down(() => {
    m.plane(0, 0.01, L / 2, w, L, DARK);
    for (let i = 0; i < 4; i++) m.box(0, 0.02 - 0.004 * i, L * (0.9 - 0.2 * i), w - 0.06, 0.05, 0.07, tone(side, 0.5 - 0.11 * i), { bevel: 0.015 });
    for (const s of [-1, 1]) m.box(s * (w / 2 + cheek / 2), -0.12, L / 2 + 0.03, cheek, 0.62, L + 0.12, side, { bevel: 0.07, top: tone(side, 1.08) });
  });
  m.box(0, y0 - 0.02, z0 + 0.07, w + cheek, 0.16, 0.2, tone(side, 0.85), { bevel: 0.04 });
  m.part('door', 0, y1, z1, () => down(() => {
    m.box(0, 0.05 + thick / 2, L / 2, w, thick, L, P, { bevel: 0.045, top: tone(P, 1.12), bottom: true });
    for (const k of [0.17, 0.83]) m.box(0, 0.07 + thick, L * k, w * 0.92, 0.08, 0.13, rib, { bevel: 0.03, top: edge });
    // The wheel that draws its bolts.
    m.cyl(0, 0.09 + thick, L * 0.5, 0.17, 0.05, 12, IRON, { bevel: 0.015 });
    for (const turn of [0.5, 0.5 + Math.PI / 2]) m.at(0, 0.13 + thick, L * 0.5, turn, () => m.box(0, 0, 0, 0.36, 0.045, 0.055, edge, { bevel: 0.015 }));
    for (const s of [-1, 1]) m.box(s * w * 0.33, 0.06 + thick, 0.03, 0.17, 0.12, 0.2, IRON, { bevel: 0.03, top: rib });
  }));
  return a;
}

/** Throws the door up and back until it lies behind its hinges. `slant` = what `wayIn` gave. */
export const swing = (r, s, slant) => r.turn('door', -(2.75 + slant) * (s.open ?? 0));
