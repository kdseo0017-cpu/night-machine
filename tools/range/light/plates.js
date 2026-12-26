// Tools and paints for the bodies of the great beam that are on trial (optic.js, gates.js): solids of flat plates with their
// corners cut, raised plates, bars, rams, worn patches, and the steel of the other great guns.
import { TAU } from '../../../src/ui/look/models/kit/kit.js';

/** The steel of the family (the rocket launcher and the railgun have the same): dark gunmetal, matt; only rubbed edges are bright. */
export const own = (hex, r, m) => ({ c: [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), r, m, g: 0, t: 0 });
export const paints = () => ({
  skin: own('#4a5258', 0.8, 0.1), roof: own('#626b71', 0.76, 0.1), iron: own('#31373c', 0.82, 0.1), edge: own('#8d9497', 0.55, 0.3), dark: own('#23272b', 0.8, 0.1), hole: own('#0c0d0e', 0.9, 0),
  worn: own('#737a7e', 0.65, 0.2), rod: own('#c3c8ca', 0.3, 0.5), grease: own('#14120f', 0.22, 0.1), burnt: own('#1d1c1b', 0.95, 0),
});
/** Thick glass, dull at rest; each lens has a channel of its own, 1 to 4 from the back. */
export const glass = (ch, k = 1) => ({ c: [0.86 * k, 0.9 * k, 0.9 * k], r: 0.1, m: 0, g: ch, t: 0 });
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mid = (pts) => pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]);

/** A flat face through these corners that looks the way `out` leads. */
export function face(m, pts, out, paint) {
  const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), p = dot(n, out) < 0 ? pts.slice().reverse() : pts;
  for (let i = 1; i + 1 < p.length; i++) m.tri(p[0], p[i], p[i + 1], paint);
}
/** A solid from loops of as many corners each, one after the other; paints: one for each band, then both ends. */
export function loft(m, loops, paints, ends = [paints[0], paints[paints.length - 1]]) {
  const n = loops[0].length, bands = [];
  for (let k = 0; k + 1 < loops.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    bands.push([[loops[k][i], loops[k][j], loops[k + 1][j], loops[k + 1][i]], paints[Math.min(k, paints.length - 1)]]);
  }
  bands.push([loops[0].slice().reverse(), ends[0]], [loops[loops.length - 1], ends[1]]);
  // all faces run the same way round; whether that way is outward, the volume they enclose tells
  let v = 0;
  const o = mid(loops.flat());
  for (const [q] of bands) for (let i = 1; i + 1 < q.length; i++) v += dot(sub(q[0], o), cross(sub(q[i], o), sub(q[i + 1], o)));
  for (const [q, paint] of bands) if (paint) { const f = v < 0 ? q.slice().reverse() : q; for (let i = 1; i + 1 < f.length; i++) m.tri(f[0], f[i], f[i + 1], paint); }
}
export const shrink = (pts, d) => { const c = mid(pts); return pts.map((p) => { const v = sub(c, p), l = Math.hypot(...v); return add(p, v, Math.min(0.8, d / l)); }); };
/** A plate laid on a face, smaller than it by `gap`, `h` thick, its rim broken to bare metal. */
export function pad(m, pts, out, gap, h, paint, edge, deep, rim = 0.03) {
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  if (dot(n, out) < 0) n = n.map((v) => -v);
  const a = shrink(pts, gap), up = (p, k) => p.map((q) => add(q, n, k));
  loft(m, [up(a, -0.01), up(a, h * 0.6), up(shrink(a, rim), h)], [deep, edge], [null, paint]);
}
/** A straight bar between two points, w wide and h deep, its ends as they are cut. */
export function bar(m, a, b, w, h, paint, w2 = w, h2 = h, edge = paint) {
  const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), u = cross(s, d);
  const ring = (c, x, y) => { const k = 0.28 * Math.min(x, y); return [[x - k, y], [x, y - k], [x, -y + k], [x - k, -y], [-x + k, -y], [-x, -y + k], [-x, y - k], [-x + k, y]].map(([p, q]) => add(add(c, s, p / 2), u, q / 2)); };
  const [p, q] = [ring(a, w, h), ring(b, w2, h2)], c = mid([a, b]);
  for (let i = 0; i < 8; i++) { const f = [p[i], p[(i + 1) % 8], q[(i + 1) % 8], q[i]]; face(m, f, sub(mid(f), add(c, d, dot(sub(mid(f), c), d))), i % 2 ? paint : edge); }
  face(m, p, d.map((v) => -v), paint); face(m, q, d, paint);
}

export function cube(m, x, y, z, s, ch) {
  const c = [x, y, z], a = [Math.SQRT2 / Math.sqrt(3), 1 / Math.sqrt(3), 0], b = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), Math.SQRT1_2], d = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), -Math.SQRT1_2];
  [[a, b, d], [b, d, a], [d, a, b]].forEach(([n, u, v], q) => { for (const e of [-1, 1]) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(add(c, n, e * s), u, i * s), v, j * s)); face(m, f, n.map((w) => w * e), glass(ch, 0.7 + 0.15 * ((q * 2 + e + 1) % 3))); } });
}
/** A ram between two points of a frame: the barrel stands at `a`, the rod reaches for `b`, which moves with a leaf. */
export function ram(m, C, name, a, b, r, parent, from = 0.3) {
  const d = unit(sub(b, a)), L = Math.hypot(...sub(b, a));
  m.part(`${name}b`, a[0], a[1], a[2], () => { m.tube([[...add(a, d, 0.02), r], [...add(a, d, L * 0.62), r]], 10, C.dark); m.tube([[...add(a, d, L * 0.58), r * 1.18], [...add(a, d, L * 0.66), r * 1.18]], 10, C.edge); }, parent);
  m.part(`${name}r`, a[0], a[1], a[2], () => m.tube([[...add(a, d, L * from), r * 0.58], [...b, r * 0.58]], 8, C.rod), `${name}b`);
}
export const poseRam = (r, name, a, b, now) => { const [p, q] = [sub(b, a), sub(now, a)], d = unit(p), k = Math.hypot(...q) - Math.hypot(...p); r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, d[0] * k, d[1] * k, d[2] * k); };
export const swing = (p, h, a) => { const [x, y] = [p[0] - h[0], p[1] - h[1]], c = Math.cos(a), s = Math.sin(a); return [h[0] + x * c - y * s, h[1] + x * s + y * c, p[2]]; };

/** An octagon of thick plates that is open on one side, in the plane across x; it lies back so that it is seen from above too; skip = 0 shuts it. */
export function frame(m, C, y, r, w, d, skip = 1) {
  const at = (i, q) => { const a = (i / 8) * TAU + TAU / 16; return [Math.cos(a) * q, Math.sin(a) * q]; };
  for (let i = 0; i < 8 - skip; i++) {
    const k = i + 1 + skip, [a, b, c, e] = [at(k, r), at(k + 1, r), at(k + 1, r - w), at(k, r - w)], q = [a, b, c, e].map(([u, v]) => [u, v]), l = (x, s) => shrink(q.map(([u, v]) => [x, y + u, v]), s);
    loft(m, [l(-d, 0.02), l(-d + 0.03, 0.004), l(d - 0.03, 0.004), l(d, 0.02)], [C.edge, C.skin, C.edge], [C.iron, C.roof]);
  }
}
/** What of `open` (0-1) has a heavy thing done that begins slowly and stops hard. */
export const heavy = (u, from, to) => { const k = Math.max(0, Math.min(1, (u - from) / (to - from))); return k * k * (1.55 - 0.55 * k); };

/** Where the paint is rubbed off: a flat torn patch that lies on a plane with the axes u and v; no two are alike. */
export const scuff = (m, [x, y, z], u, v, long, wide, paint, seed) => {
  const n = 9, p = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 0.3 + 0.7 * Math.abs(Math.sin(seed * 12.9 + i * 78.2)); return [0, 1, 2].map((j) => [x, y, z][j] + u[j] * Math.cos(a) * long * k + v[j] * Math.sin(a) * wide * k); });
  face(m, p, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], paint);
};
/** An upright post of eight sides: [[half width, height], ...] from below. */
export const post = (m, x, z, rows, bands, ends) => loft(m, rows.map(([r, y]) => Array.from({ length: 8 }, (_, i) => { const a = TAU / 16 + (i / 8) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; })), bands, ends);
/** A box along x with its long corners cut: half width w, from y0 to y1. */
export const cutBox = (m, x0, x1, y0, y1, w, k, bands, ends) => {
  const sec = (x, d) => { const [a, b, c, e] = [y0 + d, y1 - d, w - d, k]; return [[x, b, c - e], [x, b - e, c], [x, a + e, c], [x, a, c - e], [x, a, -c + e], [x, a + e, -c], [x, b - e, -c], [x, b, -c + e]]; };
  loft(m, [sec(x0, 0.035), sec(x0 + 0.035, 0), sec(x1 - 0.035, 0), sec(x1, 0.035)], bands, ends);
};
