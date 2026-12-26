// The body of the great beam on trial: a long optical gun, high in the air, D1 on one hydraulic pillar, D2 between two
// uprights like a telescope in its fork; and its prism, an angular frame on a truss. Made in the factory of the other great
// guns: the same paints, thick plates, corners cut at 45 degrees. At rest two covers are shut over the lenses with a line of
// light between them; to fire they slide apart, the frame runs out in hard steps and the lenses light up one by one.
// For looking only: nothing in the game names it. All sizes: Claude, for testing. y = 0 is the floor (tower) or the top of
// the wall (prism); forward is +x.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';

/** The steel of the family (the rocket launcher and the railgun have the same): dark gunmetal, matt; only rubbed edges are bright. */
const own = (hex, r, m) => ({ c: [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }), r, m, g: 0, t: 0 });
const paints = () => ({
  skin: own('#4a5258', 0.8, 0.1), roof: own('#626b71', 0.76, 0.1), iron: own('#31373c', 0.82, 0.1), edge: own('#8d9497', 0.55, 0.3), dark: own('#23272b', 0.8, 0.1), hole: own('#0c0d0e', 0.9, 0),
  worn: own('#737a7e', 0.65, 0.2), rod: own('#c3c8ca', 0.3, 0.5), grease: own('#14120f', 0.22, 0.1), burnt: own('#1d1c1b', 0.95, 0),
});
const CORE = 5, SLIT = 6, CHIP = 7;
/** Thick glass, dull at rest; each lens has a channel of its own, 1 to 4 from the back. */
const glass = (ch, k = 1) => ({ c: [0.86 * k, 0.9 * k, 0.9 * k], r: 0.1, m: 0, g: ch, t: 0 });
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (pts) => pts.reduce((a, p) => add(a, p, 1 / pts.length), [0, 0, 0]);

/** A flat face through these corners that looks the way `out` leads. */
function face(m, pts, out, paint) {
  const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), p = dot(n, out) < 0 ? pts.slice().reverse() : pts;
  for (let i = 1; i + 1 < p.length; i++) m.tri(p[0], p[i], p[i + 1], paint);
}
/** A solid from loops of as many corners each, one after the other; paints: one for each band, then both ends. */
function loft(m, loops, paints, ends = [paints[0], paints[paints.length - 1]]) {
  const c = mid(loops.flat()), n = loops[0].length;
  for (let k = 0; k + 1 < loops.length; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, q = [loops[k][i], loops[k][j], loops[k + 1][j], loops[k + 1][i]];
    face(m, q, sub(mid(q), c), paints[Math.min(k, paints.length - 1)]);
  }
  for (const [l, p] of [[loops[0], ends[0]], [loops[loops.length - 1], ends[1]]]) if (p) face(m, l, sub(mid(l), c), p);
}
const shrink = (pts, d) => { const c = mid(pts); return pts.map((p) => { const v = sub(c, p), l = Math.hypot(...v); return add(p, v, Math.min(0.8, d / l)); }); };
/** A plate laid on a face, smaller than it by `gap`, `h` thick, its rim broken to bare metal. */
function pad(m, pts, out, gap, h, paint, edge, deep, rim = 0.03) {
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  if (dot(n, out) < 0) n = n.map((v) => -v);
  const a = shrink(pts, gap), up = (p, k) => p.map((q) => add(q, n, k));
  loft(m, [up(a, -0.01), up(a, h * 0.6), up(shrink(a, rim), h)], [deep, edge], [null, paint]);
}
/** A straight bar between two points, w wide and h deep, its ends as they are cut. */
function bar(m, a, b, w, h, paint, w2 = w, h2 = h, edge = paint) {
  const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), u = cross(s, d);
  const ring = (c, x, y) => { const k = 0.28 * Math.min(x, y); return [[x - k, y], [x, y - k], [x, -y + k], [x - k, -y], [-x + k, -y], [-x, -y + k], [-x, y - k], [-x + k, y]].map(([p, q]) => add(add(c, s, p / 2), u, q / 2)); };
  const [p, q] = [ring(a, w, h), ring(b, w2, h2)], c = mid([a, b]);
  for (let i = 0; i < 8; i++) { const f = [p[i], p[(i + 1) % 8], q[(i + 1) % 8], q[i]]; face(m, f, sub(mid(f), add(c, d, dot(sub(mid(f), c), d))), i % 2 ? paint : edge); }
  face(m, p, d.map((v) => -v), paint); face(m, q, d, paint);
}

function cube(m, x, y, z, s, ch = CORE) {
  const c = [x, y, z], a = [Math.SQRT2 / Math.sqrt(3), 1 / Math.sqrt(3), 0], b = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), Math.SQRT1_2], d = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), -Math.SQRT1_2];
  [[a, b, d], [b, d, a], [d, a, b]].forEach(([n, u, v], q) => { for (const e of [-1, 1]) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(add(c, n, e * s), u, i * s), v, j * s)); face(m, f, n.map((w) => w * e), glass(ch, 0.7 + 0.15 * ((q * 2 + e + 1) % 3))); } });
}
/** A ram between two points of a frame: the barrel stands at `a`, the rod reaches for `b`, which moves with a leaf. */
function ram(m, C, name, a, b, r, parent) {
  const d = unit(sub(b, a)), L = Math.hypot(...sub(b, a));
  m.part(`${name}b`, a[0], a[1], a[2], () => { m.tube([[...add(a, d, 0.02), r], [...add(a, d, L * 0.62), r]], 10, C.dark); m.tube([[...add(a, d, L * 0.58), r * 1.18], [...add(a, d, L * 0.66), r * 1.18]], 10, C.edge); }, parent);
  m.part(`${name}r`, a[0], a[1], a[2], () => m.tube([[...add(a, d, L * 0.3), r * 0.58], [...b, r * 0.58]], 8, C.rod), `${name}b`);
}
const poseRam = (r, name, a, b, now) => { const [p, q] = [sub(b, a), sub(now, a)], d = unit(p), k = Math.hypot(...q) - Math.hypot(...p); r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, d[0] * k, d[1] * k, d[2] * k); };
const swing = (p, h, a) => { const [x, y] = [p[0] - h[0], p[1] - h[1]], c = Math.cos(a), s = Math.sin(a); return [h[0] + x * c - y * s, h[1] + x * s + y * c, p[2]]; };

/** An octagon of thick plates that is open on one side, in the plane across x; it lies back so that it is seen from above too; skip = 0 shuts it. */
function frame(m, C, y, r, w, d, skip = 1) {
  const at = (i, q) => { const a = (i / 8) * TAU + TAU / 16; return [Math.cos(a) * q, Math.sin(a) * q]; };
  for (let i = 0; i < 8 - skip; i++) {
    const k = i + 1 + skip, [a, b, c, e] = [at(k, r), at(k + 1, r), at(k + 1, r - w), at(k, r - w)], q = [a, b, c, e].map(([u, v]) => [u, v]), l = (x, s) => shrink(q.map(([u, v]) => [x, y + u, v]), s);
    loft(m, [l(-d, 0.02), l(-d + 0.03, 0.004), l(d - 0.03, 0.004), l(d, 0.02)], [C.edge, C.skin, C.edge], [C.iron, C.roof]);
  }
}
/** What of `open` (0-1) has a heavy thing done that begins slowly and stops hard. */
const heavy = (u, from, to) => { const k = Math.max(0, Math.min(1, (u - from) / (to - from))); return k * k * (1.55 - 0.55 * k); };

/** Where the paint is rubbed off: a flat torn patch that lies on a plane with the axes u and v; no two are alike. */
const scuff = (m, [x, y, z], u, v, long, wide, paint, seed) => {
  const n = 9, p = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, k = 0.3 + 0.7 * Math.abs(Math.sin(seed * 12.9 + i * 78.2)); return [0, 1, 2].map((j) => [x, y, z][j] + u[j] * Math.cos(a) * long * k + v[j] * Math.sin(a) * wide * k); });
  face(m, p, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], paint);
};
/** An upright post of eight sides: [[half width, height], ...] from below. */
const post = (m, x, z, rows, bands, ends) => loft(m, rows.map(([r, y]) => Array.from({ length: 8 }, (_, i) => { const a = TAU / 16 + (i / 8) * TAU; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; })), bands, ends);
/** A box along x with its long corners cut: half width w, from y0 to y1. */
const cutBox = (m, x0, x1, y0, y1, w, k, bands, ends) => {
  const sec = (x, d) => { const [a, b, c, e] = [y0 + d, y1 - d, w - d, k]; return [[x, b, c - e], [x, b - e, c], [x, a + e, c], [x, a, c - e], [x, a, -c + e], [x, a + e, -c], [x, b - e, -c], [x, b, -c + e]]; };
  loft(m, [sec(x0, 0.035), sec(x0 + 0.035, 0), sec(x1 - 0.035, 0), sec(x1, 0.035)], bands, ends);
};

// ---- the gun, about its trunnion

/** Middle of the trunnion over the middle of the tower; the way the front frame runs; [place, half width] of the lenses run out. */
const GUN = { x: -0.28, y: 3.2, run: 1.62, lift: 0.3, lenses: [[0.12, 0.5], [0.98, 0.42], [2.14, 0.33], [2.98, 0.26]] };
function gun(m, C, parent) {
  const X = GUN.x, Y = GUN.y, at = (fn) => m.at(X, Y, 0, 0, fn);
  /** A frame one sees through: four long beams, and the hoops that hold them. */
  const cage = (x0, x1, w, h, t, hoops) => {
    for (const s of [-1, 1]) for (const e of [-1, 1]) bar(m, [x0, e * h, s * w], [x1, e * h, s * w], t, t, C.skin, t, t, C.edge);
    for (const [x, open, sooty] of hoops) {
      const [a, b, c] = sooty ? [C.burnt, C.burnt, C.iron] : [C.roof, C.skin, C.edge];
      // seen from above no bar may lie over a lens: some hoops are open at the top
      for (const e of open ? [-1] : [-1, 1]) bar(m, [x, e * h, -w], [x, e * h, w], t * 1.15, t * 1.1, a, t * 1.15, t * 1.1, c);
      for (const s of [-1, 1]) bar(m, [x, -h, s * w], [x, h, s * w], t * 1.15, t * 1.1, b, t * 1.15, t * 1.1, c);
    }
  };
  /** A lens in a thick rim of eight sides, that four struts hold in the frame. */
  const lens = (i, x, r, w, h, rim) => {
    const row = (q, d) => Array.from({ length: 8 }, (_, k) => { const a = TAU / 16 + (k / 8) * TAU; return [x + d, Math.cos(a) * q, Math.sin(a) * q]; }), t = 0.03 + r * 0.1, R = r + t * 0.9;
    const rows = [row(r, -t), row(R - 0.02, -t), row(R, -t + 0.025), row(R, t - 0.025), row(R - 0.02, t), row(r, t), row(r, -t)], c = [x, 0, 0];
    for (let k = 0; k < 6; k++) for (let j = 0; j < 8; j++) {
      const n = (j + 1) % 8, q = [rows[k][j], rows[k][n], rows[k + 1][n], rows[k + 1][j]], v = sub(mid(q), c);
      face(m, q, k === 0 ? [-1, 0, 0] : k === 4 ? [1, 0, 0] : k === 5 ? [0, -v[1], -v[2]] : [v[0] * 0.5, v[1], v[2]], k === 2 ? rim : k === 5 ? C.dark : k === 1 || k === 3 ? C.edge : rim);
    }
    m.at(x, 0, 0, 0, () => m.lathe(0, 0, 0, [[0, -0.5 * r], [r * 0.6, -0.4 * r], [r, -0.02 * r, 1], [r, 0.02 * r, 1], [r * 0.62, 0.4 * r, 1], [r * 0.3, 0.5 * r, 1], [0, 0.52 * r]], 24, glass(i), { paintFn: (k) => glass(i, [0.75, 0.9, 1, 1, 0.85, 0.97][k]) }), 0, -Math.PI / 2);
    for (const s of [-1, 1]) for (const e of [-1, 1]) bar(m, [x, e * R * 0.66, s * R * 0.66], [x, e * h, s * w], 0.09, 0.07, C.skin, 0.09, 0.07, C.edge);
  };
  m.part('gun', X, Y, 0, () => at(() => {
    // the housing: all slopes, thick, wider than what it carries
    cutBox(m, -1.12, -0.12, -0.52, 0.5, 0.66, 0.2, [C.edge, C.skin, C.edge], [C.skin, C.iron]);
    cutBox(m, -1.3, -1.1, -0.36, 0.32, 0.46, 0.14, [C.edge, C.iron, C.edge], [C.dark, C.iron]);
    pad(m, [[-1.04, 0.5, -0.44], [-0.2, 0.5, -0.44], [-0.2, 0.5, 0.44], [-1.04, 0.5, 0.44]], [0, 1, 0], 0.03, 0.05, C.roof, C.edge, C.dark);
    for (const s of [-1, 1]) pad(m, [[-1.04, 0.28, s * 0.66], [-0.2, 0.28, s * 0.66], [-0.2, -0.3, s * 0.66], [-1.04, -0.3, s * 0.66]], [0, 0, s], 0.05, 0.05, C.skin, C.edge, C.dark);
    // its back: a breech in steps with a lever across
    cutBox(m, -1.4, -1.28, -0.24, 0.22, 0.32, 0.12, [C.edge, C.skin, C.edge], [C.roof, null]);
    bar(m, [-1.44, -0.01, -0.2], [-1.44, -0.01, 0.2], 0.09, 0.09, C.edge); m.cyl(-1.41, -0.01, 0, 0.1, 0.1, 8, C.iron, { axis: 'x', bevel: 0.02, turn: TAU / 16 });
    for (const s of [-1, 1]) for (const y of [-0.27, 0.23]) m.cyl(-1.31, y, s * 0.36, 0.045, 0.05, 6, C.edge, { axis: 'x', bevel: 0.01 });
    // its core of cut glass stands in a well of eight sides on the roof
    post(m, -0.72, 0, [[0.36, 0.52], [0.36, 0.6], [0.31, 0.64]], [C.iron, C.edge], [null, C.hole]);
    post(m, -0.72, 0, [[0.25, 0.6], [0.25, 0.68], [0.13, 0.78]], [glass(CORE), glass(CORE, 0.8)], [null, glass(CORE, 0.95)]);
    // three slots for the chips, in the slope of the left side
    m.at(0, 0.41, 0.57, 0, () => { for (const x of [-0.98, -0.62, -0.26]) { m.box(x, 0, 0, 0.2, 0.05, 0.2, C.edge, { bevel: 0.015 }); m.box(x, 0.022, 0, 0.13, 0.012, 0.15, C.hole, { bevel: 0 }); m.box(x, 0.036, 0, 0.055, 0.05, 0.13, glass(CHIP, 0.9), { bevel: 0.008 }); } }, Math.PI / 4);
    // the trunnion
    for (const s of [-1, 1]) m.cyl(0, 0, s * 0.74, 0.2, 0.26, 8, C.edge, { axis: 'z', bevel: 0.03, capStart: true, turn: TAU / 16 });
    // the frame that stands still, with the two great lenses
    cage(-0.14, 1.58, 0.55, 0.49, 0.17, [[1.49, true]]);
    // the beam under it that the ram takes hold of
    bar(m, [1.16, -0.5, -0.56], [1.16, -0.5, 0.56], 0.24, 0.2, C.iron, 0.24, 0.2, C.edge);
    lens(1, GUN.lenses[0][0], GUN.lenses[0][1] - 0.09, 0.56, 0.5, C.iron);
    lens(2, GUN.lenses[1][0], GUN.lenses[1][1] - 0.06, 0.56, 0.5, C.iron);
    for (const s of [-1, 1]) bar(m, [0, -0.36, s * 0.45], [1.5, -0.36, s * 0.45], 0.05, 0.05, C.rod);
  }), parent);
  // the frame that runs out
  m.part('run', X, Y, 0, () => at(() => {
    const r = GUN.run;
    cage(-0.02, 1.45, 0.4, 0.35, 0.13, [[0.05, true], [1.37, false, true]]);
    lens(3, GUN.lenses[2][0] - r, GUN.lenses[2][1] - 0.05, 0.41, 0.36, C.iron);
    lens(4, GUN.lenses[3][0] - r, GUN.lenses[3][1] - 0.04, 0.41, 0.36, C.burnt);
  }), 'gun');
  // the two covers: roof, slope, side and front, shut but for a line
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', X, Y, 0, () => at(() => {
    const [x0, x1] = [0.06, 1.64], slab = (p, q, t, paint, a = x0, b = x1) => { const n = unit([0, q[1] - p[1], p[0] - q[0]]), out = n[1] * p[0] + n[2] * p[1] < 0 ? -1 : 1, l = (x, d) => [[x, p[0], p[1] * s], [x, q[0], q[1] * s], [x, q[0] + n[1] * out * d, (q[1] + n[2] * out * d) * s], [x, p[0] + n[1] * out * d, (p[1] + n[2] * out * d) * s]]; loft(m, [l(a, t), l(b, t)], [paint], [paint, paint]); };
    slab([0.6, 0.03], [0.6, 0.48], 0.09, C.skin); slab([0.6, 0.48], [0.44, 0.65], 0.09, C.edge); slab([0.44, 0.65], [-0.3, 0.65], 0.09, C.skin);
    pad(m, [[x0, 0.69, s * 0.05], [x1, 0.69, s * 0.05], [x1, 0.69, s * 0.48], [x0, 0.69, s * 0.48]], [0, 1, 0], 0.045, 0.045, C.roof, C.edge, C.dark);
    pad(m, [[x0, 0.4, s * 0.74], [x1, 0.4, s * 0.74], [x1, -0.28, s * 0.74], [x0, -0.28, s * 0.74]], [0, 0, s], 0.05, 0.045, C.skin, C.edge, C.dark);
    // worn: along the lips that meet, and at the corner that strikes the stop
    for (const [x, z, a, b, q] of s < 0 ? [[0.32, 0.1, 0.16, 0.02, 1], [1.5, 0.42, 0.08, 0.05, 3]] : [[1.05, 0.095, 0.24, 0.018, 2], [0.2, 0.44, 0.06, 0.035, 4], [1.46, 0.12, 0.06, 0.03, 9]]) scuff(m, [x, 0.738, s * z], [0, 0, 1], [1, 0, 0], b, a, C.worn, q);
    if (s < 0) scuff(m, [1.3, 0.15, s * 0.788], [s, 0, 0], [0, 1, 0], 0.12, 0.05, C.worn, 5); else scuff(m, [0.35, -0.2, s * 0.788], [s, 0, 0], [0, 1, 0], 0.16, 0.03, C.worn, 7);
    // the front leaf
    const leaf = (x, d) => [[x, 0.66 - d, s * (0.03 + d * 0.4)], [x, 0.66 - d, s * (0.48 - d)], [x, 0.46 - d, s * (0.7 - d)], [x, -0.42 + d, s * (0.7 - d)], [x, -0.56 + d, s * (0.55 - d)], [x, -0.56 + d, s * (0.03 + d * 0.4)]];
    loft(m, [leaf(1.62, 0), leaf(1.72, 0), leaf(1.76, 0.05)], [C.skin, C.edge], [C.dark, C.roof]);
    // the crack: its two lips are lit from within
    m.box((x0 + x1) / 2, 0.64, s * 0.024, x1 - x0, 0.085, 0.014, glass(SLIT), { bevel: 0 }); m.box(1.69, 0.05, s * 0.024, 0.07, 1.2, 0.014, glass(SLIT), { bevel: 0 });
  }), 'gun');
}
/** The plate of eight sides that is bolted to the deck. */
function plate(m, C) {
  post(m, 0, 0, [[1.56, 0], [1.56, 0.1], [1.5, 0.15]], [C.iron, C.edge], [null, C.skin]);
  // boots and dropped tools have bared it here and there
  for (const [x, z, a, b, q] of [[1.05, 0.72, 0.2, 0.05, 1], [-1.1, -0.5, 0.13, 0.08, 2], [-0.35, 1.3, 0.22, 0.04, 3], [1.28, -0.35, 0.05, 0.15, 4]]) scuff(m, [x, 0.153, z], [0, 0, 1], [1, 0, 0], b, a, C.worn, q);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; m.cyl(Math.cos(a) * 1.36, 0.17, Math.sin(a) * 1.36, 0.05, 0.05, 6, C.edge, { bevel: 0.01 }); }
}
/** D1: one pillar, four cylinders beside it that lift, and a saddle. */
const LIFTS = [[0.52, 0.52], [0.52, -0.52], [-0.52, 0.52], [-0.52, -0.52]], TILT = [[0.42, 2.46], [0.88, 2.68]];
function pillar(m) {
  const C = paints();
  plate(m, C);
  post(m, 0, 0, [[0.86, 0.14], [0.86, 0.3], [0.78, 0.36]], [C.iron, C.edge], [null, C.skin]);
  post(m, 0, 0, [[0.52, 0.3], [0.46, 0.5], [0.46, 1.62], [0.54, 1.68], [0.54, 1.8], [0.48, 1.86]], [C.edge, C.iron, C.edge, C.skin, C.edge], [null, C.dark]);
  for (const [x, z] of LIFTS) { m.cyl(x, 0.9, z, 0.13, 1.16, 14, C.dark, { bevel: 0.02 }); m.cyl(x, 1.47, z, 0.15, 0.09, 14, C.edge, { bevel: 0.015 }); m.cyl(x, 1.53, z, 0.1, 0.045, 14, C.grease, { bevel: 0.015 }); m.cyl(x, 0.37, z, 0.21, 0.02, 14, C.grease, { bevel: 0.005 }); m.cyl(x, 1.38, z, 0.134, 0.1, 14, C.grease, { bevel: 0 }); }
  m.part('mast', 0, 1.9, 0, () => {
    post(m, 0, 0, [[0.37, 1.0], [0.37, 2.18]], [C.rod], [null, C.rod]);
    for (const [x, z] of LIFTS) m.cyl(x, 1.72, z, 0.065, 0.95, 12, C.rod, { bevel: 0.01 });
    post(m, 0, 0, [[0.8, 2.14], [0.86, 2.2], [0.86, 2.34], [0.78, 2.4]], [C.edge, C.iron, C.edge], [C.dark, C.skin]);
  });
  m.part('head', 0, 0, 0, () => {
    post(m, 0, 0, [[0.62, 2.38], [0.62, 2.48], [0.57, 2.52]], [C.skin, C.edge], [null, C.iron]);
    // two cheeks that hold the trunnion
    for (const s of [-1, 1]) { const w = [[0.3, 2.42], [0.2, 3.2], [0.02, 3.44], [-0.5, 3.44], [-0.62, 3.28], [-0.5, 2.42]], l = (z, d) => shrink(w.map(([x, y]) => [x, y, s * z]), d); loft(m, [l(0.75, 0.03), l(0.78, 0), l(0.88, 0), l(0.92, 0.04)], [C.edge, C.skin, C.edge], [C.iron, C.roof]); bar(m, [-0.1, 2.46, s * 0.5], [-0.1, 2.46, s * 0.84], 0.7, 0.12, C.iron, 0.7, 0.12, C.edge); m.cyl(GUN.x, GUN.y, s * 0.95, 0.15, 0.08, 8, C.edge, { axis: 'z', bevel: 0.02, capStart: true, turn: TAU / 16 }); }
    ram(m, C, 'tilt', [...TILT[0], 0], [...TILT[1], 0], 0.12, 'head');
    gun(m, C, 'head');
  }, 'mast');
}
/** D2: a turning plate and two uprights, nothing under the gun but air. */
function fork(m) {
  const C = paints();
  plate(m, C);
  m.part('mast', 0, 0, 0, () => {});
  m.part('head', 0, 0, 0, () => {
    post(m, 0, 0, [[1.3, 0.16], [1.3, 0.3], [1.22, 0.36]], [C.iron, C.edge], [null, C.skin]);
    for (const s of [-1, 1]) {
      const w = [[0.52, 0.3], [0.52, 0.62], [0.1, 1.7], [0.1, 3.34], [-0.06, 3.54], [-0.5, 3.54], [-0.66, 3.34], [-0.66, 1.7], [-0.86, 0.62], [-0.86, 0.3]], l = (z, d) => shrink(w.map(([x, y]) => [x, y, s * z]), d);
      loft(m, [l(0.82, 0.03), l(0.86, 0), l(1.06, 0), l(1.11, 0.045)], [C.edge, C.skin, C.edge], [null, null]);
      for (const [z, d, dir] of [[1.11, 0.045, s], [0.82, 0.03, -s]]) { const p = l(z, d); face(m, [p[0], p[1], p[8], p[9]], [0, 0, dir], C.iron); face(m, [p[1], p[2], p[7], p[8]], [0, 0, dir], C.skin); face(m, [p[2], p[3], p[6], p[7]], [0, 0, dir], C.skin); face(m, [p[3], p[4], p[5], p[6]], [0, 0, dir], C.roof); }
      pad(m, [[0.06, 2.88, s * 1.1], [-0.62, 2.88, s * 1.1], [-0.62, 1.72, s * 1.1], [0.06, 1.72, s * 1.1]], [0, 0, s], 0.08, 0.04, C.roof, C.edge, C.dark);
      m.cyl(GUN.x, GUN.y, s * 1.16, 0.2, 0.1, 8, C.edge, { axis: 'z', bevel: 0.025, capStart: true, turn: TAU / 16 });
    }
    ram(m, C, 'tilt', [0.86, 0.42, 0], [0.88, 2.68, 0], 0.13, 'head');
    post(m, 0.86, 0, [[0.2, 0.34], [0.2, 0.46], [0.16, 0.5]], [C.iron, C.edge], [null, C.grease]);
    gun(m, C, 'head');
  }, 'mast');
}
/** The prism: an angular frame that is open on one side, clear glass in the middle, on a truss of the same iron. */
function prism(m, up) {
  const C = paints(), top = up - 0.7, half = (y) => lerp(0.36, 0.2, y / top), corner = (i, y) => { const a = TAU / 8 + (i * TAU) / 4, r = half(y) * Math.SQRT2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  post(m, 0, 0, [[0.52, 0], [0.52, 0.14], [0.46, 0.2]], [C.iron, C.edge], [null, C.skin]);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => bar(m, [0.44, 0.13, 0], [0.55, -0.24, 0], 0.26, 0.1, C.iron, 0.2, 0.08, C.edge));
  const levels = [0.18, 2.5, 4.6, top];
  for (let i = 0; i < 4; i++) {
    bar(m, corner(i, 0.16), corner(i, top), 0.13, 0.13, C.skin, 0.1, 0.1, C.edge);
    for (let k = 0; k + 1 < levels.length; k++) { const [a, b] = (i + k) % 2 ? [i, (i + 1) % 4] : [(i + 1) % 4, i]; bar(m, corner(a, levels[k] + 0.1), corner(b, levels[k + 1] - 0.1), 0.055, 0.055, C.iron); }
  }
  for (const y of levels.slice(1)) { const r = half(y) * 1.42 + 0.05; post(m, 0, 0, [[r - 0.03, y - 0.09], [r, y - 0.06], [r, y + 0.06], [r - 0.03, y + 0.09]], [C.edge, C.iron, C.edge], [C.dark, C.skin]); }
  m.part('head', 0, up, 0, () => {
    m.at(0, up, 0, 0, () => {
      frame(m, C, 0, 0.72, 0.21, 0.18);
      cube(m, 0, 0, 0, 0.22, 1);
      for (const a of [TAU / 16 + TAU / 4, TAU / 16 + TAU / 2, TAU / 16 + (3 * TAU) / 4]) bar(m, [0, Math.cos(a) * 0.52, Math.sin(a) * 0.52], [0, Math.cos(a) * 0.3, Math.sin(a) * 0.3], 0.13, 0.1, C.edge, 0.07, 0.07);
    }, 0, 0.72);
    bar(m, [0, top + 0.05, 0], [-0.32, up - 0.4, 0], 0.36, 0.3, C.iron, 0.3, 0.26, C.edge);
  });
}

// ---- both together

/** `up` = from the top of the wall to the middle of the prism's glass. */
export const OPTICS = [{ id: 'D1', tower: pillar, prism, up: 7.7 }, { id: 'D2', tower: fork, prism, up: 7.7 }];
export function buildOptic(f) {
  return ['tower', 'prism'].map((which) => { const m = new Mesher(); OPTICS[f][which](m, OPTICS[f].up); return new Rig(`${OPTICS[f].id}-${which}`, m, { cap: 1, glows: 8, tints: 1, room: false }); });
}
const lifted = (f, open) => (f === 0 ? GUN.lift * smooth(open * 1.8) : 0);
/** How high it must look to see the prism `far` tiles away with its glass `high` over the floor. */
export function tipFor(f, far, high) { return Math.atan2(high - GUN.y - lifted(f, 1), far - GUN.x); }
/** Where the light leaves it, run out: forward and up from its foot. */
export function muzzle(f, tip) { const l = GUN.lenses[3][0] + 0.1; return [GUN.x + Math.cos(tip) * l, GUN.y + lifted(f, 1) + Math.sin(tip) * l]; }
/** Three hard steps. */
const steps = (u) => { const k = Math.max(0, Math.min(1, u)) * 3, i = Math.min(2, Math.floor(k)); return (i + heavy(k - i, 0.15, 0.8)) / 3; };
/** open = 0-1 how far it has opened, load = 0-1 how much it holds, out = 0-1 the light goes through, tip = how high it looks. */
export function poseTowerOptic(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), part = heavy(s.open, 0, 0.42), tip = s.tip * heavy(s.open, 0.25, 0.85), l2 = s.load ** 2;
  r.turn('head', 0, -s.aim).move('mast', 0, lifted(f, s.open), 0).turn('gun', 0, 0, tip).move('run', GUN.run * steps((s.open - 0.4) / 0.6), 0, 0);
  r.move('left', 0, -0.1 * part, -0.52 * part).move('right', 0, -0.1 * part, 0.52 * part);
  const [a, b] = f === 0 ? TILT : [[0.86, 0.42], [0.88, 2.68]], h = [GUN.x, GUN.y];
  poseRam(r, 'tilt', [...a, 0], [...b, 0], swing([...b, 0], h, tip));
  for (let i = 0; i < 4; i++) r.glow(i + 1, 0.05 + 1.1 * smooth((s.load * 1.12 - 0.2 - 0.22 * i) / 0.22) + 3.6 * s.out);
  r.glow(CORE, 0.25 + 1.1 * l2 + 2.5 * s.out).glow(SLIT, lerp(1.5 + 4 * Math.min(1, s.load * 3), 0.1 + 0.4 * s.out, smooth(part * 1.6 - 0.5))).glow(CHIP, 0.5 + 0.7 * s.load * (1 - s.out)).done();
}
export function posePrismOptic(f, o, s) {
  o.put({ x: s.x, y: s.y, z: s.z }).turn('head', 0, -s.aim).glow(1, 0.1 + 0.7 * s.load ** 2 + 5 * s.out).done();
}
