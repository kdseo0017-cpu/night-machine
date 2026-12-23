// The steel cabinet with the tray drawn out of its front, 1 x 2: the body that the machines of the hall share. What each of
// them makes is seen in the opening on top and in the tray.
import { addFaces, blot, mixPaint, shardFaces, TAU, tone } from './kit.js';

export const HALF = 0.46; // half the width of the cabinet
export const TOP = 0.7; // its height
export const TRAY = { half: 0.385, y: 0.4, wall: 0.06, floor: 0.2 };

/** A flat face at height y between the rectangle [x0, x1, z0, z1] and a hole round (0, cz): hole(angle) = its radius there. */
function faceWithHole(m, [x0, x1, z0, z1], cz, hole, corners, y, P) {
  const at = [...corners];
  for (const x of [x0, x1]) for (const z of [z0, z1]) at.push(Math.atan2(z - cz, x));
  for (let i = 0; i < 28; i++) at.push(-Math.PI + (i / 28) * TAU);
  const turns = at.map((a) => (a + TAU) % TAU).sort((a, b) => a - b).filter((a, i, all) => i === 0 || a - all[i - 1] > 1e-4);
  const ring = turns.map((a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const far = Math.min(c > 1e-9 ? x1 / c : c < -1e-9 ? x0 / c : 1e9, s > 1e-9 ? (z1 - cz) / s : s < -1e-9 ? (z0 - cz) / s : 1e9), near = hole(a);
    return [[c * near, y, cz + s * near], [c * far, y, cz + s * far]];
  });
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [d, c] = ring[(i + 1) % ring.length];
    m.quad(a, d, c, b, [0, 1, 0], P);
  }
}

/** The cabinet from z0 to z1 with its opening round (0, cz). */
export function cabinet(m, C, z0, z1, cz, hole, corners) {
  const b = 0.055, x = HALF, y = TOP - b, S = C.frame, T = C.metal, mid = (z0 + z1) / 2, deep = z1 - z0;
  m.box(0, 0.05, mid, 2 * x - 0.08, 0.1, deep - 0.08, C.dark, { bevel: 0 });
  // Four walls, and the frame round the top: a chamfer that rolls from the walls to the plate, as on every box of the kit.
  const walls = [[[-x + b, z1], [x - b, z1], 0, 1], [[x, z1 - b], [x, z0 + b], 1, 0], [[x - b, z0], [-x + b, z0], 0, -1], [[-x, z0 + b], [-x, z1 - b], -1, 0]];
  const F = tone(C.frame, 1.15), rows = walls.map(([p, q, nx, nz]) => {
    const at = (c, h, P) => m.v(c[0], h, c[1], nx, 0, nz, P);
    m.q(at(p, 0.08, S), at(q, 0.08, S), at(q, y, S), at(p, y, S));
    const inside = (c) => m.v(c[0] - nx * b, TOP, c[1] - nz * b, 0, 1, 0, F);
    const r = [at(p, y, F), at(q, y, F), inside(q), inside(p), at(p, 0.08, S), at(q, 0.08, S), at(q, y, S), at(p, y, S)];
    m.q(r[0], r[1], r[2], r[3]);
    return r;
  });
  rows.forEach((r, i) => {
    const n = rows[(i + 1) % 4];
    m.q(r[5], n[4], n[7], r[6]);
    m.t(r[1], n[0], r[2]);
  });
  faceWithHole(m, [-x + b, x - b, z0 + b, z1 - b], cz, hole, corners, TOP, T);
}

/** The tray, drawn out of the cabinet's front at z0 as far as z1, with the bar it is pulled by. */
export function tray(m, C, z0, z1) {
  const { half: h, y, wall: w, floor } = TRAY, mid = (z0 + z1) / 2, deep = z1 - z0;
  m.part('tray', 0, 0, z0, () => {
    m.box(0, 0.07, mid - 0.03, 2 * h - 0.1, 0.14, deep - 0.06, C.dark, { bevel: 0 });
    m.box(0, floor - 0.04, mid, 2 * h - w, 0.08, deep - w / 2, C.dark, { bevel: 0 });
    for (const s of [-1, 1]) m.box(s * (h - w / 2), (y + 0.12) / 2, mid - 0.03, w, y - 0.12, deep - 0.06, C.frame, { top: C.light, bevel: 0.015 });
    m.box(0, (y + 0.14) / 2, z1 - 0.045, 2 * h, y - 0.1, 0.09, C.frame, { top: C.light, bevel: 0.025 });
  });
}

/** The shutter: without power a spring draws it over most of the opening. half = half the opening. */
export function shutter(m, C, cz, half) {
  m.part('shutter', 0, 0, 0, () => {
    const from = cz - half - 0.03, to = cz + half * 0.45;
    m.box(0, TOP - 0.05, (from + to) / 2, 2 * HALF - 0.08, 0.04, to - from, C.frame, { top: tone(C.metal, 0.8), bevel: 0 });
    m.box(0, TOP - 0.035, to - 0.03, 2 * HALF - 0.08, 0.05, 0.06, C.light, { bevel: 0.015 });
  });
}

/** The status light, on every module in the front corner on the right. */
export function lamp(m, C, front) {
  m.box(HALF - 0.1, TOP + 0.01, front - 0.11, 0.1, 0.03, 0.1, C.dark, { bevel: 0.01 });
  m.cyl(HALF - 0.1, TOP + 0.03, front - 0.11, 0.042, 0.04, 10, C.status, { bevel: 0.015 });
}

/** Damage: soot that has crept over the plate from a torn seam. */
export function soot(m, C, x, z, rx, rz) {
  blot(m, x, TOP + 0.003, z, rx, rz, 3, mixPaint(C.metal, C.dark, 0.6));
  blot(m, x - 0.02, TOP + 0.005, z + 0.02, rx * 0.72, rz * 0.75, 5, C.dark);
}

/** A broken lump, dark on its flanks so that one is seen beside the other. */
export const lump = (m, r, x, y, z, s, P) => m.at(x, y, z, r() * TAU, () => addFaces(m, shardFaces(r, s, s * 0.8, s, 6, { depth: [0.6, 0.95] }), P, { paintFn: (nx, ny) => tone(P, 0.5 + 0.62 * Math.max(0, ny)) }));
