// The target of the firing range: a monster as large as a hut, a broad block under a roof of thick slate. It is no monster
// of the game, only something large enough to see what one slug does to a thick shell. Forward is +x, the ground y = 0.
//   state: { x, y, z, yaw, walk: how far it has come, hits: seconds since each of the two slugs went through it (-1 = not
//            yet), dead: seconds since it fell (-1 = alive), stagger: -1..1 }
import { clamp01, Mesher, Rig, rng, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';
import { hash2 } from '../../../src/ui/look/noise.ts';
import { paint, tone } from '../../../src/ui/look/models/kit/geo.js';

const SLATE = paint('#74767a', 1), SHADE = paint('#4b4c50', 1), CHIP = paint('#a3a4a6', 0.6, 0.6), DEEP = paint('#1b1a1a', 1), FLESH = paint('#2c2624', 0.8), INNER = paint('#0c0a0a', 1);
const EYE = { c: [2.4, 0.12, 0.04], r: 0.3, m: 0, g: 1, t: 0 };
/** Stone that glows where the slug tore it: channel 2 for the first, 3 for the second. */
const torn = (k, hot) => ({ c: [2.2 * hot, 0.52 * hot, 0.09 * hot], r: 0.8, m: 0, g: 2 + k, t: 0 });

/** Where the two slugs go through it, across; and how high. */
export const LINES = [0.46, -0.2];
export const HIGH = 0.95;
const HALF = [0.2, 0.25];

//  x, z, half length, half width, corners, height, thickness, tilt (x, z), turn; from the lowest to the uppermost
const PLATES = [
  [-1.7, 0.1, 0.5, 0.95, 7, 0.62, 0.2, 0, -0.5, 0.05], [1.62, 0.02, 0.42, 1.0, 7, 0.6, 0.22, 0, 0.62, -0.06],
  [-0.95, 1.2, 0.72, 0.42, 6, 0.6, 0.18, 0.62, -0.1, 0.12], [0.05, 1.36, 0.62, 0.4, 6, 0.58, 0.2, 0.66, 0.04, -0.05], [0.98, 1.14, 0.56, 0.42, 5, 0.62, 0.18, 0.58, 0.2, -0.3],
  [-0.8, -1.22, 0.8, 0.44, 6, 0.62, 0.2, -0.6, -0.08, -0.1], [0.42, -1.32, 0.78, 0.42, 7, 0.6, 0.2, -0.64, 0.06, 0.1], [1.22, -0.98, 0.42, 0.4, 5, 0.66, 0.17, -0.45, 0.3, 0.4],
  [-1.2, 0.62, 0.55, 0.6, 6, 0.98, 0.2, 0.24, -0.24, 0.3], [-1.12, -0.52, 0.62, 0.62, 6, 1.0, 0.22, -0.22, -0.2, -0.2],
  [-0.22, 0.74, 0.7, 0.56, 7, 1.12, 0.22, 0.26, -0.04, -0.1], [-0.12, -0.72, 0.78, 0.6, 6, 1.14, 0.24, -0.24, 0, 0.14],
  [0.92, 0.5, 0.62, 0.62, 6, 1.02, 0.24, 0.16, 0.24, 0.2], [0.94, -0.46, 0.58, 0.58, 7, 1.04, 0.22, -0.18, 0.24, -0.25],
  [-0.5, 0.06, 0.66, 0.42, 7, 1.34, 0.2, 0.03, -0.1, 0.1], [0.46, -0.04, 0.6, 0.4, 6, 1.32, 0.2, -0.02, 0.1, -0.14],
];
const LEGS = [[1.25, 1.05, 0.7], [0.1, 1.3, 1.5], [-1.15, 1.1, 2.3], [1.2, -1.08, -0.65], [0.05, -1.32, -1.6], [-1.2, -1.05, -2.35]];

/** A thick flat stone over the outline `o` ([x, z, torn?] round its middle): chipped along its rim, a crooked top. */
function stone(m, r, o, thick, k) {
  const n = o.length, up = o.map(([x, z, t]) => [x * (t ? 0.985 : 0.8 + r() * 0.08), thick * (t ? 0.78 + r() * 0.3 : 0.56 + r() * 0.24), z * (t ? 0.985 : 0.8 + r() * 0.08)]);
  const far = Math.max(...o.map(([x, z]) => Math.hypot(x, z))), a = r() * TAU, A = [Math.cos(a) * far * 0.2, thick * 1.1, Math.sin(a) * far * 0.2], B = [-A[0], thick * 0.9, -A[2]];
  const near = up.map((p) => (Math.hypot(p[0] - A[0], p[2] - A[2]) <= Math.hypot(p[0] - B[0], p[2] - B[2]) ? A : B));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, face = tone(r() < 0.3 ? SHADE : SLATE, 0.84 + r() * 0.3), cut = o[i][2] && o[j][2];
    if (near[i] === near[j]) m.tri(up[i], near[i], up[j], face); else { m.tri(up[i], near[j], up[j], face); m.tri(up[i], near[i], near[j], face); }
    const [x0, z0] = o[i], [x1, z1] = o[j], b0 = [x0 * (cut ? 1 : 0.88), -thick * 0.5, z0 * (cut ? 1 : 0.88)], b1 = [x1 * (cut ? 1 : 0.88), -thick * 0.5, z1 * (cut ? 1 : 0.88)];
    if (cut) { // the broken face: it glows along the lower edge, where the slug went by
      m.quad(b0, up[i], up[j], b1, [0, 0.3, z0 > 0 ? -0.95 : 0.95], FLESH); m.quad([b0[0], b0[1], b0[2]], [x0, thick * 0.12, z0], [x1, thick * 0.12, z1], b1, [0, 0.3, 0.9], r() < 0.35 ? torn(k, 0.15 + 0.5 * r()) : INNER);
      continue;
    }
    const rim0 = [x0, 0.1 * thick, z0], rim1 = [x1, 0.1 * thick, z1], edge = r() < 0.4 ? CHIP : tone(SLATE, 0.8 + r() * 0.3);
    m.tri(rim0, up[i], up[j], edge); m.tri(rim0, up[j], rim1, edge); m.tri(b0, rim0, rim1, DEEP); m.tri(b0, rim1, b1, DEEP);
  }
}
/** The part of an outline on one side of the line z = at (sign +1: beyond it), with a ragged edge along the cut. */
function half(o, at, sign, wide, r) {
  const keep = [], n = o.length, inside = (p) => (p[1] - at) * sign > wide;
  for (let i = 0; i < n; i++) {
    const p = o[i], q = o[(i + 1) % n];
    if (inside(p)) keep.push([p[0], p[1], false]);
    if (inside(p) !== inside(q)) { const t = (at + sign * wide - p[1]) / (q[1] - p[1]); keep.push([p[0] + (q[0] - p[0]) * t, at + sign * wide, true]); }
  }
  // Teeth between the two corners of the cut.
  const c = keep.findIndex((p, i) => p[2] && keep[(i + 1) % keep.length][2]);
  if (c < 0) return null;
  const a = keep[c], b = keep[(c + 1) % keep.length], teeth = [1, 2, 3, 4].map((i) => [a[0] + ((b[0] - a[0]) * i) / 5, at + sign * wide * (0.45 + 1.5 * r()), true]);
  keep.splice(c + 1, 0, ...teeth);
  return keep;
}

function hulk() {
  const m = new Mesher(), r = rng(977);
  // Under the shell: a broad broken block, almost black.
  const ring = (k, y) => Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU, q = k * (0.92 + 0.16 * hash2(i, 5, 3)); return [Math.cos(a) * 1.72 * q, y, Math.sin(a) * 1.22 * q]; });
  m.part('body', 0, 0.3, 0, () => {
    const a = ring(0.8, 0.12), b = ring(1, 0.5), c = ring(0.74, 0.98);
    for (let i = 0; i < 11; i++) { const j = (i + 1) % 11; for (const [p, q] of [[a, b], [b, c]]) { m.tri(p[i], q[i], q[j], tone(FLESH, 0.8 + r() * 0.4)); m.tri(p[i], q[j], p[j], tone(FLESH, 0.8 + r() * 0.4)); } }
    m.fan(c.slice().reverse(), INNER);
    // What one sees at the bottom of the two rifts: a channel straight through it, and its heat.
    LINES.forEach((z, k) => { for (let i = 0; i < 9; i++) { if (hash2(i, k, 12) < 0.62) continue; const x = -1.5 + i * 0.36, w = HALF[k] * (0.35 + 0.5 * hash2(i, k, 8)); m.box(x + 0.18, 0.985, z + (hash2(i, k, 9) - 0.5) * 0.07, 0.3 + 0.1 * hash2(i, k, 4), 0.014, w * 0.55, torn(k, 0.1 + 0.35 * hash2(i, k, 13)), { bevel: 0 }); } });
  });
  m.part('eyes', 1.8, 0.4, 0, () => { for (const [z, s] of [[0.36, 1], [0.1, 0.8], [-0.34, 1.1]]) m.ball(1.94, 0.52, z, 0.09 * s, 0.07 * s, 0.075 * s, EYE, { seg: 5, rings: 3, smooth: false }); }, 'body');
  LEGS.forEach(([x, z, a], i) => m.part(`leg${i}`, x, 0.45, z, () => m.at(x, 0.4, z, -a, () => {
    const L = [[-0.3, 0.05, 0.3], [0.42, 0.22, 0.22], [0.98, -0.38, 0.07]];
    for (let q = 0; q < 2; q++) { const [x0, y0, w0] = L[q], [x1, y1, w1] = L[q + 1], P = [[x0, y0 + w0 * 0.7, 0], [x0, y0 - w0 * 0.4, w0], [x0, y0 - w0 * 0.4, -w0]], Q = [[x1, y1 + w1 * 0.7, 0], [x1, y1 - w1 * 0.4, w1], [x1, y1 - w1 * 0.4, -w1]], p = tone(SHADE, 0.8 + r() * 0.35); m.tri(P[0], P[1], Q[1], p); m.tri(P[0], Q[1], Q[0], p); m.tri(P[2], P[0], Q[0], tone(p, 0.85)); m.tri(P[2], Q[0], Q[2], tone(p, 0.85)); }
  })));
  const struck = [];
  PLATES.forEach(([x, z, rx, rz, n, y, thick, tx, tz, turn], i) => {
    const o = Array.from({ length: n }, (_, q) => { const a = ((q + (r() - 0.5) * 0.45) / n) * TAU + turn, k = 0.95 + r() * 0.18; return [Math.cos(a) * rx * k, Math.sin(a) * rz * k]; });
    const place = (name, outline, k) => { // the torn pieces turn round their own middle
      const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
      m.part(name, x + cx, y, z + cz, () => m.at(x, y, z, 0, () => m.at(cx, 0, cz, 0, () => stone(m, r, outline.map((p) => [p[0] - cx, p[1] - cz, p[2]]), thick, k)), tx, -tz), 'body');
    };
    // Which slug meets this plate first: the one whose line runs through it well within its edge.
    const k = [0, 1].findIndex((q) => Math.abs(LINES[q] - z) < rz * 0.72);
    place(`p${i}`, o, 0);
    const parts = [];
    if (k >= 0) for (const s of [1, -1]) { const h = half(o, LINES[k] - z, s, HALF[k] * (x > 0.8 ? 0.16 : x < -0.6 ? 1.35 : 0.5), r); if (h) { place(`p${i}${s > 0 ? 'a' : 'b'}`, h, k); parts.push([`p${i}${s > 0 ? 'a' : 'b'}`, s]); } }
    struck.push({ k, parts, x, z, y });
  });
  return { mesh: m, struck };
}
let struck = [];
export function buildHulk(cap = 1) {
  const made = hulk();
  struck = made.struck;
  return new Rig('hulk', made.mesh, { cap, glows: 3 });
}

const rnd = (...k) => hash2(...k) - 0.5;
export function poseHulk(o, s) {
  const r = o.put(s), { walk = 0, hits = [-1, -1], dead = -1 } = s, down = dead < 0 ? 0 : smooth(clamp01(dead / 0.75)), sink = dead < 0 ? 0 : 1 - (1 - clamp01(dead / 0.6)) ** 2;
  const knock = Math.max(...hits.map((h) => (h < 0 ? 0 : Math.exp(-h * 3.2) * Math.cos(h * 9))));
  r.move('body', -0.42 * knock, 0.02 * Math.sin(walk * 5) * (1 - down) - 0.26 * sink, 0).turn('body', 0.05 * Math.sin(walk * 2.5) * (1 - down) + 0.1 * down, 0, 0.15 * knock - 0.05 * down);
  LEGS.forEach(([x, z, a], i) => { const f = walk * 5 + (i % 2) * Math.PI + (i > 2 ? Math.PI : 0); r.turn(`leg${i}`, 0, 0.26 * Math.sin(f) * (1 - down) * (z > 0 ? 1 : -1), 0).move(`leg${i}`, 0.24 * down * Math.cos(a), 0.09 * Math.max(0, Math.cos(f)) * (1 - down) - 0.18 * down, 0.24 * down * Math.sin(a)); });
  struck.forEach(({ k, parts, x, z, y }, i) => {
    const open = k >= 0 && hits[k] >= 0 && parts.length > 0, t = open ? hits[k] : -1, d = Math.hypot(x, z) || 1;
    r.show(`p${i}`, !open);
    const pieces = open ? parts : [[`p${i}`, 0]];
    for (const [name, side] of parts) if (!open) r.show(name, false);
    for (const [name, side] of pieces) {
      // Flung up and apart by the blow, most where the slug came out; it falls back and does not close again.
      if (t >= 0) { const g = smooth(clamp01(t / 0.12)), hop = Math.max(0, Math.sin(clamp01(t / 0.42) * Math.PI)), out = x < -0.6 ? 2.3 : x > 0.8 ? 0.25 : 0.9; r.move(name, -0.06 * out * g, 0.16 * out * hop + 0.02 * g, side * 0.055 * out * g).turn(name, side * (0.1 + 0.16 * hop) * out * g, rnd(i, side, 3) * 0.22 * out * g, rnd(i, 4) * 0.12 * g); }
      const near = Math.min(...hits.filter((h) => h >= 0), 9); if (near < 0.6 && !open) { const w = Math.exp(-near * 6) * Math.sin(near * 34 + i); r.move(name, 0, 0.035 * Math.abs(w), 0).turn(name, 0.06 * w, 0, 0.05 * w); }
      if (dead >= 0) {
        // The roof comes apart: the uppermost slide off first, over their outer edges.
        const wait = 0.1 + (PLATES.length - 1 - i) * 0.035, a = Math.max(0, dead - wait), far = 0.3 + 0.5 * hash2(i, side + 2, 5), go = smooth(clamp01(a / 0.55)), floor = -(y - 0.16) + 0.26, drop = Math.max(floor * (i > 7 ? 0.62 : 1), 0.7 * a - 7 * a * a);
        r.move(name, (x / d) * far * go, drop, (z / d) * far * go + side * 0.12 * go).turn(name, (z / d) * 0.5 * go * hash2(i, 6), rnd(i, side, 7) * 0.8 * go, -(x / d) * 0.5 * go * hash2(i, 8));
      }
    }
  });
  r.glow(1, dead < 0 ? 1 : Math.max(0, 1 - dead / 0.25));
  hits.forEach((h, k) => r.glow(2 + k, h < 0 ? 0 : 1.8 * Math.exp(-h / 0.12) + 0.55 * Math.exp(-h / 0.7)));
  return r.done();
}
