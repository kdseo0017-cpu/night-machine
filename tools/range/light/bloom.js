// Five pairs of bodies for the great beam after the director's two drawings, on trial: a flower of four steel leaves (as
// drawn, calmer, and tall), a turret with three claws, and a stepped obelisk with a slit; each with a prism of its family.
// For looking only: nothing in the game names them. All sizes: Claude, for testing. y = 0 is the floor (tower) or the top
// of the wall (prism); forward is +x.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';

const P = (r, g, b, rough, metal) => ({ c: [r, g, b], r: rough, m: metal, g: 0, t: 0 });
/** Worn gunmetal in three shades, its bare edges, the oily dark behind it. */
const IRON = P(0.1, 0.102, 0.105, 0.5, 0.45), PLATE = P(0.135, 0.137, 0.14, 0.46, 0.45), DEEP = P(0.05, 0.051, 0.053, 0.6, 0.35), EDGE = P(0.185, 0.186, 0.187, 0.52, 0.45);
const OIL = P(0.018, 0.018, 0.019, 0.55, 0.3), ROD = P(0.42, 0.42, 0.415, 0.24, 0.85), HOLE = P(0.007, 0.007, 0.008, 0.9, 0);
const RIM = 1, HEART = 2, CORE = 3, SEAM = 4;
const glass = (ch, k = 1) => ({ c: [0.86 * k, 0.9 * k, 0.9 * k], r: 0.12, m: 0, g: ch, t: 0 });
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
function pad(m, pts, out, gap, h, paint, rim = 0.035) {
  let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
  if (dot(n, out) < 0) n = n.map((v) => -v);
  const a = shrink(pts, gap), up = (p, k) => p.map((q) => add(q, n, k));
  loft(m, [up(a, -0.01), up(a, h * 0.6), up(shrink(a, rim), h)], [DEEP, EDGE], [null, paint]);
}
/** A straight bar between two points, w wide and h deep, its ends as they are cut. */
function bar(m, a, b, w, h, paint, w2 = w, h2 = h, edge = EDGE) {
  const d = unit(sub(b, a)), s = unit(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), u = cross(s, d);
  const ring = (c, x, y) => { const k = 0.28 * Math.min(x, y); return [[x - k, y], [x, y - k], [x, -y + k], [x - k, -y], [-x + k, -y], [-x, -y + k], [-x, y - k], [-x + k, y]].map(([p, q]) => add(add(c, s, p / 2), u, q / 2)); };
  const [p, q] = [ring(a, w, h), ring(b, w2, h2)], c = mid([a, b]);
  for (let i = 0; i < 8; i++) { const f = [p[i], p[(i + 1) % 8], q[(i + 1) % 8], q[i]]; face(m, f, sub(mid(f), add(c, d, dot(sub(mid(f), c), d))), i % 2 ? paint : edge); }
  face(m, p, d.map((v) => -v), paint); face(m, q, d, paint);
}

/**
 * Armour of a piece of a tower: `sect(r)` gives its outline at half width r ([x, z], from seam to seam), bands = [[y, r] above,
 * [y, r] below]. Along both seams runs a narrow edge of glass that lets the light out. Corners are cut and bare.
 */
function skin(m, bands, sect, o = {}) {
  const { t = 0.14, seam = 0.045, cut = 0.05, gap = 0.05, thick = 0.035, split = [0.5], plain = false, lining = DEEP } = o;
  const line = (r, d) => {
    const s = sect(r), n = s.length, out = [], tag = [], along = (a, b, k) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = Math.min(k, l * 0.3) / l; return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]; };
    out.push(s[0], along(s[0], s[1], seam)); tag.push('seam');
    for (let i = 1; i < n - 1; i++) { out.push(along(s[i], s[i - 1], cut), along(s[i], s[i + 1], cut)); tag.push('plate', 'edge'); }
    out.push(along(s[n - 1], s[n - 2], seam), s[n - 1]); tag.push('plate', 'seam');
    return { pts: out.map(([x, z]) => [x, d, z]), tag };
  };
  bands.forEach(([[y1, r1], [y0, r0]], b) => {
    const lip = Math.min(0.045, (y1 - y0) * 0.3), loops = [line(Math.max(0.02, r1 - lip), y1), line(r1, y1 - lip), line(r0, y0)], tag = loops[0].tag, L = loops.map((l) => l.pts);
    const ins = [line(Math.max(0.01, r1 - t), y1).pts, line(Math.max(0.01, r0 - t), y0).pts], c = mid([...L[2], ...L[0]]), axis = (q) => [q[0] - c[0] * 0.25, 0, q[2] - c[2] * 0.25];
    for (let i = 0; i < tag.length; i++) {
      const lipQ = [L[0][i], L[0][i + 1], L[1][i + 1], L[1][i]], q = [L[1][i], L[1][i + 1], L[2][i + 1], L[2][i]], out = axis(mid(q));
      face(m, lipQ, add(out, [0, 0.3, 0]), tag[i] === 'seam' ? glass(SEAM) : EDGE);
      face(m, q, out, tag[i] === 'seam' ? glass(SEAM) : tag[i] === 'edge' ? EDGE : DEEP);
      if (tag[i] === 'plate') {
        const cuts = [0, ...(plain ? [] : split), 1];
        for (let k = 0; k + 1 < cuts.length; k++) {
          const v = (u, w) => { const a = add(q[0], sub(q[1], q[0]), u), d = add(q[3], sub(q[2], q[3]), u); return add(a, sub(d, a), w); };
          // the joint between two plates runs aslant, and both follow it
          const lean = (c) => (c === 0 || c === cuts.length - 1 ? 0 : (i + c + b) % 2 ? 0.06 : -0.06);
          const piece = [v(0, cuts[k] + lean(k)), v(1, cuts[k] - lean(k)), v(1, cuts[k + 1] - lean(k + 1)), v(0, cuts[k + 1] + lean(k + 1))];
          pad(m, piece, out, gap, thick, (i + k * 2 + b) % 3 ? IRON : PLATE);
        }
      }
      const iq = [ins[0][i], ins[0][i + 1], ins[1][i + 1], ins[1][i]];
      face(m, iq, out.map((v) => -v), lining);
      face(m, [L[0][i], L[0][i + 1], ins[0][i + 1], ins[0][i]], [0, 1, 0], tag[i] === 'seam' ? glass(SEAM) : EDGE);
      face(m, [L[2][i], L[2][i + 1], ins[1][i + 1], ins[1][i]], [0, -1, 0], DEEP);
    }
    for (const i of [0, tag.length]) face(m, [L[1][i], L[2][i], ins[1][i], ins[0][i]], sub(L[2][i], c), DEEP);
  });
}
/** A quarter of a square that stands on its corner: from seam to seam over the ridge. */
const quarter = (r) => [[r / 2, -r / 2], [r, 0], [r / 2, r / 2]];
/** Half of a square that stands on its side, its seam in the middle of the front. */
const half = (s) => (w) => [[w, 0], [w, s * w], [-w, s * w], [-w, 0]];

const oct = (r, y, turn = TAU / 16) => Array.from({ length: 8 }, (_, i) => [Math.cos(turn + (i / 8) * TAU) * r, y, Math.sin(turn + (i / 8) * TAU) * r]);
/** A flat ring round an upright axis with broken rims. */
const ring = (m, y, h, r, hole, paint, bore = DEEP, seg = 32) => m.lathe(0, y, 0, [[hole, h - 0.03, 1], [hole, 0, 1], [r, 0, 1], [r, h - 0.04, 1], [r - 0.04, h, 1], [hole + 0.03, h, 1], [hole, h - 0.03, 1]], seg, paint, { paintFn: (i) => (i === 0 ? bore : i === 3 || i === 5 ? EDGE : paint) });
/** A thin hoop in the plane across the z axis, in place. */
const hoop = (m, x, y, z, r, w, paint, seg = 36) => m.tube(Array.from({ length: seg + 1 }, (_, i) => [x + Math.cos((i / seg) * TAU) * r, y + Math.sin((i / seg) * TAU) * r, z, w]), 6, paint, { cap: false });
/** Cut glass: a block of eight sides with sloping shoulders, or a cube on its corner. */
function crystal(m, y, r, h, ch = HEART) {
  loft(m, [oct(r * 0.45, y - h), oct(r, y - h * 0.4), oct(r, y + h * 0.4), oct(r * 0.45, y + h)], [glass(ch, 0.8), glass(ch, 1), glass(ch, 0.72)]);
}
function cube(m, x, y, z, s, ch = HEART) {
  const c = [x, y, z], a = [Math.SQRT2 / Math.sqrt(3), 1 / Math.sqrt(3), 0], b = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), Math.SQRT1_2], d = [-1 / Math.sqrt(6), 1 / Math.sqrt(3), -Math.SQRT1_2];
  [[a, b, d], [b, d, a], [d, a, b]].forEach(([n, u, v], q) => { for (const e of [-1, 1]) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(add(add(c, n, e * s), u, i * s), v, j * s)); face(m, f, n.map((w) => w * e), glass(ch, 0.7 + 0.15 * ((q * 2 + e + 1) % 3))); } });
}
/** Four short legs that spread to the corners of the three tiles and are bolted to the deck. */
function legs(m, far, high, turn = TAU / 8, wide = 0.42) {
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, turn + (i * TAU) / 4, () => {
    bar(m, [0.55, high, 0], [far - 0.28, 0.16, 0], wide, 0.24, IRON, wide * 0.8, 0.16);
    loft(m, [[[far - 0.5, 0, -0.26], [far - 0.08, 0, -0.2], [far - 0.08, 0, 0.2], [far - 0.5, 0, 0.26]], [[far - 0.5, 0.07, -0.26], [far - 0.08, 0.07, -0.2], [far - 0.08, 0.07, 0.2], [far - 0.5, 0.07, 0.26]], [[far - 0.46, 0.1, -0.22], [far - 0.12, 0.1, -0.16], [far - 0.12, 0.1, 0.16], [far - 0.46, 0.1, 0.22]]], [DEEP, EDGE], [null, PLATE]);
    for (const z of [-0.14, 0.14]) m.cyl(far - 0.18, 0.12, z * 0.8, 0.035, 0.05, 6, ROD, { bevel: 0.008 });
  });
}
/** A ram between two points of a frame: the barrel stands at `a`, the rod reaches for `b`, which moves with a leaf. */
function ram(m, name, a, b, r, parent) {
  const d = unit(sub(b, a)), L = Math.hypot(...sub(b, a));
  m.part(`${name}b`, a[0], a[1], a[2], () => { m.tube([[...add(a, d, 0.02), r], [...add(a, d, L * 0.62), r]], 10, DEEP); m.tube([[...add(a, d, L * 0.58), r * 1.18], [...add(a, d, L * 0.66), r * 1.18]], 10, EDGE); }, parent);
  m.part(`${name}r`, a[0], a[1], a[2], () => m.tube([[...add(a, d, L * 0.3), r * 0.58], [...b, r * 0.58]], 8, ROD), `${name}b`);
}
const poseRam = (r, name, a, b, now) => { const [p, q] = [sub(b, a), sub(now, a)], d = unit(p), k = Math.hypot(...q) - Math.hypot(...p); r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, d[0] * k, d[1] * k, d[2] * k); };
const swing = (p, h, a) => { const [x, y] = [p[0] - h[0], p[1] - h[1]], c = Math.cos(a), s = Math.sin(a); return [h[0] + x * c - y * s, h[1] + x * s + y * c, p[2]]; };

// ---- A the flower: four leaves on hinges round a core of glass

/** bands of a leaf; its hinge [out, up]; how far it falls open (radians); foot and head of the rams; where the light stands. */
const LEAVES = {
  drawn: { bands: [[[2.02, 0.05], [1.2, 0.92]], [[1.24, 1.0], [0.62, 1.62]]], hinge: [1.02, 0.56], fall: 1.2, foot: [0.5, 0.34], head: [1.0, 1.06], heart: 1.22, split: [0.42] },
  calm: { bands: [[[1.86, 0.05], [0.56, 1.62]]], hinge: [1.04, 0.5], fall: 1.12, foot: [0.5, 0.32], head: [0.98, 0.96], heart: 1.05, split: [] },
  tall: { bands: [[[4.1, 0.04], [2.9, 0.6]], [[2.96, 0.7], [1.72, 1.12]], [[1.78, 1.22], [0.52, 1.6]]], hinge: [1.08, 0.5], fall: 0.5, foot: [0.46, 0.34], head: [0.95, 1.36], heart: 1.85, split: [0.55] },
};
function flower(kind) {
  const F = LEAVES[kind], calm = kind === 'calm', tall = kind === 'tall';
  return (m) => {
    legs(m, 2.08, 0.34);
    loft(m, [oct(1.3, 0.02), oct(1.3, 0.24), oct(1.2, 0.32)], [DEEP, EDGE], [null, IRON]);
    // the well
    ring(m, 0.3, 0.16, 0.86, 0.6, PLATE, glass(RIM, 0.9));
    m.cyl(0, 0.33, 0, 0.6, 0.02, 32, glass(CORE, 0.8), { bevel: 0 });
    // between the leaves stand four blocks, each with a slot that shows the light within
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => {
      const box = (x, h, w, d) => [[x - d, h, -w], [x + d, h, -w], [x + d, h, w], [x - d, h, w]];
      loft(m, [box(1.12, 0.1, 0.22, 0.2), box(1.12, 0.46, 0.22, 0.2), box(1.1, 0.54, 0.16, 0.14)], [IRON, EDGE], [null, PLATE]);
      if (!calm) { m.box(1.325, 0.32, 0, 0.012, 0.05, 0.22, glass(RIM), { bevel: 0 }); m.box(1.1, 0.542, 0, 0.05, 0.012, 0.18, glass(RIM), { bevel: 0 }); }
    });
    m.part('bloom', 0, 0, 0, () => {});
    for (let i = 0; i < 4; i++) {
      m.part(`f${i}`, 0, 0, 0, () => {
        // the two arms that carry the hinge
        for (const s of [-1, 1]) bar(m, [0.7, 0.34, s * 0.3], [F.hinge[0], F.hinge[1], s * 0.3], 0.13, 0.2, IRON, 0.13, 0.15);
      }, 'bloom');
      m.part(`leaf${i}`, F.hinge[0], F.hinge[1], 0, () => {
        skin(m, F.bands, quarter, { t: calm ? 0.24 : 0.16, seam: calm ? 0.055 : 0.045, split: F.split, cut: calm ? 0.08 : 0.055, thick: calm ? 0.05 : 0.035, gap: calm ? 0.07 : 0.045 });
        m.cyl(F.hinge[0], F.hinge[1], 0, 0.105, 0.78, 14, ROD, { axis: 'z', bevel: 0.02, capStart: true });
        for (const s of [-1, 1]) m.cyl(F.hinge[0], F.hinge[1], s * 0.3, 0.15, 0.09, 14, EDGE, { axis: 'z', bevel: 0.02, capStart: true });
        // within: two ribs and a keel that carry it
        const top = F.bands[0][0], low = F.bands[F.bands.length - 1][1], keel = F.bands.flat().map(([y, r]) => [Math.max(0.03, r - 0.2), y]);
        for (let k = 0; k + 1 < keel.length; k++) if (Math.abs(keel[k][1] - keel[k + 1][1]) > 0.1) bar(m, [keel[k][0], keel[k][1] - 0.06, 0], [keel[k + 1][0], keel[k + 1][1] + 0.02, 0], 0.1, 0.12, PLATE);
        for (const q of calm ? [0.62] : [0.36, 0.66]) {
          const y = lerp(top[0], low[0], q), band = F.bands.find(([a, b]) => y <= a[0] && y >= b[0]) ?? F.bands[0], r = lerp(band[1][1], band[0][1], (y - band[1][0]) / (band[0][0] - band[1][0])) - 0.2;
          for (const s of [-1, 1]) bar(m, [r, y, 0], [r / 2 + 0.06, y, (s * r) / 2 - s * 0.06], 0.07, 0.12, IRON);
        }
      }, `f${i}`);
      for (const s of calm ? [0] : [-1, 1]) ram(m, `ram${i}${s}`, [F.foot[0], F.foot[1], s * 0.17], [F.head[0] - 0.2, F.head[1], s * 0.17], calm ? 0.085 : 0.06, `f${i}`);
    }
    // the heart of it, that rises when the leaves fall
    const y = F.heart;
    m.part('heart', 0, y, 0, () => {
      if (calm) {
        m.lathe(0, y, 0, [[0.05, -0.2, 1], [0.4, -0.1, 1], [0.46, 0, 1], [0.4, 0.1, 1], [0.28, 0.17, 1], [0.12, 0.21, 1], [0, 0.22]], 32, glass(HEART), { paintFn: (i) => glass(HEART, [0.7, 0.9, 1, 0.75, 0.95, 0.8][i]) });
        ring(m, y - 0.1, 0.2, 0.68, 0.47, PLATE, glass(RIM), 40);
      } else crystal(m, y, tall ? 0.24 : 0.25, tall ? 0.52 : 0.33);
    });
    m.part('stem', 0, 0.34, 0, () => { m.cyl(0, 0.34 + (y - 0.6) / 2, 0, 0.13, y - 0.6, 14, DEEP, { bevel: 0.01 }); m.cyl(0, y - 0.4, 0, 0.2, 0.1, 14, EDGE, { bevel: 0.02 }); });
    if (!calm) for (const [k, r, w] of [[0, 0.58, 0.032], [1, 0.48, 0.028], [2, 0.38, 0.024]]) m.part(`gyro${k}`, 0, y, 0, () => { hoop(m, 0, y, 0, r, w, k === 1 ? ROD : EDGE); for (const s of [-1, 1]) m.ball(s * r, y, 0, w * 1.9, w * 1.9, w * 1.9, PLATE, { seg: 8, rings: 5 }); }, 'heart');
    if (kind === 'drawn') m.part('beak', 0, y, 0, () => {
      // two thin blades that carry a nozzle over the core
      for (const s of [-1, 1]) { const side = (x, h, w, d) => [[x - d, h, s * w], [x + d, h, s * w], [x + d, h, s * (w + 0.07)], [x - d, h, s * (w + 0.07)]]; loft(m, [side(0, y - 0.62, 0.62, 0.1), side(0.0, y + 0.1, 0.66, 0.13), side(0.0, y + 0.62, 0.34, 0.1), side(0, y + 0.98, 0.09, 0.035)], [IRON, PLATE, IRON], [null, EDGE]); }
      m.lathe(0, y + 0.52, 0, [[0.07, 0, 1], [0.16, 0.1, 1], [0.16, 0.2, 1], [0.08, 0.32, 1], [0, 0.32]], 12, IRON, { paintFn: (i) => (i === 1 ? EDGE : i === 3 ? glass(RIM) : IRON) });
    }, 'heart');
  };
}
/** What of `open` (0-1) has a heavy thing done that begins slowly and stops hard. */
const heavy = (u, from, to) => { const k = Math.max(0, Math.min(1, (u - from) / (to - from))); return k * k * (1.55 - 0.55 * k); };
function poseFlower(kind, r, s) {
  const F = LEAVES[kind], twist = heavy(s.open, 0, 0.62);
  r.turn('bloom', 0, -(TAU / 8) * twist);
  for (let i = 0; i < 4; i++) {
    const a = -F.fall * heavy(s.open, 0.12 + 0.05 * i, 0.82 + 0.05 * i);
    r.turn(`f${i}`, 0, (-i * TAU) / 4).turn(`leaf${i}`, 0, 0, a);
    for (const e of kind === 'calm' ? [0] : [-1, 1]) { const [p, q] = [[F.foot[0], F.foot[1], e * 0.17], [F.head[0] - 0.2, F.head[1], e * 0.17]]; poseRam(r, `ram${i}${e}`, p, q, swing(q, F.hinge, a)); }
  }
  const up = (kind === 'tall' ? 0.5 : 0.22) * smooth(s.open), sink = kind === 'drawn' ? -0.36 * (1 - smooth(s.open)) : 0;
  r.move('heart', 0, up + sink, 0).size('stem', 1, 1 + (up + sink) / (F.heart - 0.6), 1);
  if (kind === 'calm') r.turn('heart', 0, -s.aim, -0.42 * smooth(s.open));
  else for (const [k, x, y] of [[0, 0.5, 0.3], [1, 1.25, 1.5], [2, 1.0, 2.9]]) r.turn(`gyro${k}`, lerp(Math.PI / 2, x, smooth(s.open)), y + s.aim + (s.spin ?? 0) * (k - 1.4), 0);
  if (kind === 'drawn') r.turn('beak', 0, -s.aim, -0.34 * smooth(s.open));
}

// ---- B three claws that close round the light

const CLAW = { x: -0.25, y: 1.25 };
function claws(m) {
  legs(m, 2.08, 0.32);
  loft(m, [oct(1.3, 0.02), oct(1.3, 0.2), oct(1.22, 0.27)], [DEEP, EDGE], [null, IRON]);
  m.part('head', 0, 0, 0, () => {
    // the geared table
    m.cyl(0, 0.33, 0, 1.06, 0.14, 40, PLATE, { bevel: 0.03 });
    for (let i = 0; i < 40; i++) m.at(0, 0, 0, (i / 40) * TAU, () => m.box(1.08, 0.33, 0, 0.09, 0.11, 0.075, IRON, { bevel: 0.012 }));
    for (const s of [-1, 1]) { const c = (x, y) => [x, y, s * 0.66], w = [[-0.75, 0.38], [0.45, 0.38], [0.05, 1.32], [-0.18, 1.48], [-0.5, 1.3]]; loft(m, [w.map(([x, y]) => add(c(x, y), [0, 0, -0.09])), w.map(([x, y]) => add(c(x, y), [0, 0, 0.06])), shrink(w.map(([x, y]) => add(c(x, y), [0, 0, 0.1])), 0.05)], [IRON, EDGE], [IRON, IRON]); m.cyl(CLAW.x, CLAW.y, s * 0.72, 0.19, 0.2, 14, ROD, { axis: 'z', bevel: 0.03, capStart: true }); }
    ram(m, 'lift', [0.78, 0.44, 0], [0.3, 1.0, 0], 0.13, 'head');
    m.part('gun', CLAW.x, CLAW.y, 0, () => {
      const { y } = CLAW, sec = (x, w, up, dn, k) => [[x, y + up, -w * k], [x, y + up, w * k], [x, y + up * 0.35, w], [x, y - dn * 0.5, w], [x, y - dn, w * 0.6], [x, y - dn, -w * 0.6], [x, y - dn * 0.5, -w], [x, y + up * 0.35, -w]];
      // the housing: thick behind, all slopes
      loft(m, [sec(-1.05, 0.3, 0.3, 0.2, 0.5), sec(-0.86, 0.46, 0.56, 0.34, 0.45), sec(-0.2, 0.54, 0.66, 0.42, 0.42), sec(0.28, 0.46, 0.46, 0.4, 0.5), sec(0.36, 0.42, 0.42, 0.36, 0.5)], [EDGE, DEEP, DEEP, EDGE], [IRON, DEEP]);
      for (const s of [-1, 1]) { pad(m, [[-0.84, y + 0.54, s * 0.2], [-0.22, y + 0.66, s * 0.22], [-0.22, y + 0.24, s * 0.54], [-0.84, y + 0.2, s * 0.46]], [0, 1, s], 0.035, 0.05, PLATE); pad(m, [[-0.18, y + 0.66, s * 0.22], [0.26, y + 0.46, s * 0.23], [0.26, y + 0.17, s * 0.46], [-0.18, y + 0.23, s * 0.54]], [0, 1, s], 0.035, 0.05, IRON); }
      pad(m, [[-0.84, y + 0.56, -0.2], [-0.22, y + 0.66, -0.22], [-0.22, y + 0.66, 0.22], [-0.84, y + 0.56, 0.2]], [0, 1, 0], 0.03, 0.05, IRON); pad(m, [[-0.18, y + 0.66, -0.22], [0.26, y + 0.46, -0.23], [0.26, y + 0.46, 0.23], [-0.18, y + 0.66, 0.22]], [0, 1, 0], 0.03, 0.05, PLATE);
      m.cyl(0.42, y, 0, 0.4, 0.14, 28, PLATE, { axis: 'x', bevel: 0.03 });
      m.cyl(0.5, y, 0, 0.31, 0.1, 28, glass(HEART), { axis: 'x', bevel: 0.05 });
      m.at(0.62, y, 0, Math.PI / 2, () => { hoop(m, 0, 0, 0, 0.36, 0.04, EDGE); hoop(m, 0, 0, 0.17, 0.28, 0.032, ROD); });
    }, 'head');
    [0, 1, 2].forEach((i) => {
      const { y } = CLAW;
      m.part(`c${i}`, CLAW.x + 0.5, y, 0, () => {}, 'gun');
      m.part(`claw${i}`, 0.3, y + 0.44, 0, () => {
        const sec = (x, lo, hi, w) => [[x, y + lo, -w], [x, y + hi - w * 0.5, -w], [x, y + hi, 0], [x, y + hi - w * 0.5, w], [x, y + lo, w]];
        const S = [sec(0.12, 0.34, 0.62, 0.17), sec(0.62, 0.42, 0.86, 0.24), sec(1.1, 0.36, 0.78, 0.2), sec(1.66, 0.14, 0.38, 0.09), sec(1.92, 0.035, 0.09, 0.02)];
        loft(m, S, [IRON, DEEP, DEEP, EDGE], [IRON, EDGE]);
        for (const s of [-1, 1]) for (const [k, p] of [[1, PLATE], [2, IRON]]) { const [A, B] = [S[k], S[k + 1]], [u, v] = s < 0 ? [1, 2] : [3, 2]; pad(m, [A[u], A[v], B[v], B[u]], [0, 0.6, s], 0.025, 0.035, p, 0.02); }
        bar(m, [0.7, y + 0.4, 0], [1.6, y + 0.13, 0], 0.03, 0.03, glass(RIM), 0.02, 0.02, glass(RIM));
        m.cyl(0.3, y + 0.44, 0, 0.1, 0.46, 12, ROD, { axis: 'z', bevel: 0.02, capStart: true });
      }, `c${i}`);
    });
  });
}
function poseClaws(r, s) {
  const u = smooth(s.open), tip = lerp(0.1, s.tip ?? 0.8, u);
  r.turn('head', 0, -s.aim).turn('gun', 0, 0, tip);
  const [p, q] = [[0.78, 0.44, 0], [0.3, 1.0, 0]]; poseRam(r, 'lift', p, q, swing(q, [CLAW.x, CLAW.y], tip));
  // open wide while it charges, and nearly shut round the light when it fires
  const spread = 0.46 * heavy(s.open, 0.1, 0.8) - 0.2 * s.out;
  [0, 1, 2].forEach((i) => r.turn(`c${i}`, (i * TAU) / 3, 0, 0).turn(`claw${i}`, 0, 0, spread));
}

// ---- C the obelisk: three steps, one slit, and a point that lifts

const STEPS = [[[3.5, 0.4], [2.5, 0.6]], [[2.56, 0.72], [1.4, 0.92]], [[1.46, 1.04], [0.3, 1.28]]];
function obelisk(m) {
  legs(m, 2.08, 0.34);
  loft(m, [oct(1.42, 0.02), oct(1.42, 0.2), oct(1.34, 0.28)], [DEEP, EDGE], [null, IRON]);
  m.part('head', 0, 0, 0, () => {
    m.box(0, 1.8, 0, 0.7, 3.1, 0.04, glass(CORE), { bevel: 0 });
    m.cyl(0, 1.85, 0, 0.13, 3.3, 12, glass(HEART), { bevel: 0.02 });
    for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => skin(m, STEPS, half(s), { t: 0.22, seam: 0.04, split: [0.6], gap: 0.05, thick: 0.045, cut: 0.09 }), 'head');
    m.part('neck', 0, 3.5, 0, () => { ring(m, 3.5, 0.06, 0.34, 0.2, PLATE, glass(RIM), 28); });
    m.part('light', 0, 3.6, 0, () => m.lathe(0, 3.6, 0, [[0.17, 0, 1], [0.24, 0.05, 1], [0.17, 0.1, 1], [0.12, 0.05, 1], [0.17, 0, 1]], 28, glass(HEART)), 'head');
    m.part('tip', 0, 3.55, 0, () => {
      const sq = (w, y) => [[w, y, -w], [w, y, w], [-w, y, w], [-w, y, -w]];
      loft(m, [sq(0.2, 3.56), sq(0.37, 3.64), sq(0.33, 3.74), sq(0.03, 4.55)], [DEEP, EDGE, DEEP], [DEEP, EDGE]);
      for (const k of [0, 1, 2, 3]) m.at(0, 0, 0, (k * TAU) / 4, () => pad(m, [[0.33, 3.74, -0.33], [0.33, 3.74, 0.33], [0.03, 4.55, 0.03], [0.03, 4.55, -0.03]], [1, 0.4, 0], 0.03, 0.03, k % 2 ? IRON : PLATE, 0.03));
    }, 'head');
  });
}
function poseObelisk(r, s) {
  const u = heavy(s.open, 0.05, 0.6), l = heavy(s.open, 0.4, 1);
  // a square house does not turn on its three tiles: only its point follows the prism
  r.move('left', 0, 0, -0.15 * u).move('right', 0, 0, 0.15 * u).move('tip', 0, 0.62 * l, 0).move('light', 0, 0.26 * l, 0).turn('tip', 0, -(s.aim + TAU / 4) * l, 0);
}

// ---- the prisms: a pier of the same plates on the wall, and what holds the glass

const whole = (w) => [[w, 0], [w, w], [-w, w], [-w, -w], [w, -w], [w, 0]];
/** `bands` from the top down; a seam of light runs up its front when `lit`. */
function pier(m, top, o = {}) {
  const { foot = 0.36, head = 0.17, steps = 2, seam = 0.02 } = o, b = [];
  for (let i = 0; i < steps; i++) { const [u, v] = [1 - i / steps, 1 - (i + 1) / steps], at = (k) => lerp(foot, head, k ** 0.8); b.push([[lerp(0.22, top, u) + (i ? 0.05 : 0), at(u) + (i ? 0.035 : 0)], [lerp(0.22, top, v), at(v)]]); }
  skin(m, b, whole, { t: 0.1, seam, split: o.split ?? [0.5], gap: 0.03, thick: 0.03, cut: 0.05 });
  const sq = (w, y) => [[w - 0.1, y, -w], [w, y, -w + 0.1], [w, y, w - 0.1], [w - 0.1, y, w], [-w + 0.1, y, w], [-w, y, w - 0.1], [-w, y, -w + 0.1], [-w + 0.1, y, -w]];
  loft(m, [sq(0.47, 0), sq(0.47, 0.16), sq(0.41, 0.24)], [DEEP, EDGE], [null, IRON]);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => { bar(m, [0.44, 0.16, 0], [0.55, -0.2, 0], 0.26, 0.1, IRON, 0.2, 0.08); });
}
/** An octagon of thick plates that is open on one side, in the plane across x; it lies back so that it is seen from above too. */
function frame(m, y, r, w, d, skip = 1) {
  const at = (i, q) => { const a = (i / 8) * TAU + TAU / 16; return [Math.cos(a) * q, Math.sin(a) * q]; };
  for (let i = 0; i < 8 - skip; i++) {
    const k = i + 1 + skip, [a, b, c, e] = [at(k, r), at(k + 1, r), at(k + 1, r - w), at(k, r - w)], q = [a, b, c, e].map(([u, v]) => [u, v]), l = (x, s) => shrink(q.map(([u, v]) => [x, y + u, v]), s);
    loft(m, [l(-d, 0.02), l(-d + 0.03, 0.004), l(d - 0.03, 0.004), l(d, 0.02)], [EDGE, i % 2 ? IRON : PLATE, EDGE], [IRON, i % 2 ? IRON : PLATE]);
  }
}
const lie = 0.72;
function prismCube(m, up, o = {}) {
  pier(m, up - 0.62, { head: 0.15, ...o });
  m.part('head', 0, up, 0, () => {
    m.at(0, up, 0, 0, () => {
      frame(m, 0, 0.7, 0.2, 0.16);
      m.at(0, 0, 0, Math.PI / 2, () => { hoop(m, 0, 0, 0, 0.45, 0.04, ROD); hoop(m, 0, 0, 0.36, 0.28, 0.034, EDGE); });
      for (const a of [0.5, 2.6, 4.7]) bar(m, [0.14, Math.cos(a) * 0.54, Math.sin(a) * 0.54], [0.4, Math.cos(a) * 0.26, Math.sin(a) * 0.26], 0.12, 0.09, PLATE, 0.035, 0.035);
      cube(m, 0, 0, 0, 0.205);
    }, 0, lie);
    bar(m, [0, up - 0.74, 0], [-0.3, up - 0.36, 0], 0.32, 0.28, IRON, 0.26, 0.22);
  });
}
function prismLens(m, up) {
  pier(m, up - 0.6, { steps: 1, split: [], foot: 0.38, head: 0.17 });
  m.part('head', 0, up, 0, () => {
    m.at(0, up, 0, 0, () => {
      frame(m, 0, 0.7, 0.23, 0.2);
      m.at(0, 0, 0, 0, () => m.lathe(0, 0, 0, [[0, -0.19], [0.3, -0.14, 1], [0.47, 0, 1], [0.3, 0.14, 1], [0.15, 0.19, 1], [0, 0.2]], 28, glass(HEART), { paintFn: (i) => glass(HEART, [0.8, 0.95, 1, 0.75, 0.9][i]) }), 0, -Math.PI / 2);
    }, 0, lie);
    bar(m, [0, up - 0.72, 0], [-0.32, up - 0.38, 0], 0.36, 0.32, IRON, 0.3, 0.26);
  });
}
const BUD = { hinge: [0.3, 0], fall: 0.62 };
function prismBud(m, up) {
  pier(m, up - 0.42, { steps: 3, head: 0.2, foot: 0.4 });
  cube(m, 0, up, 0, 0.21);
  m.part('gyro', 0, up, 0, () => hoop(m, 0, up, 0, 0.42, 0.034, ROD));
  for (let i = 0; i < 4; i++) { m.part(`f${i}`, 0, up, 0, () => {}); m.part(`leaf${i}`, 0.42, up - 0.42, 0, () => { skin(m, [[[up + 1.0, 0.03], [up - 0.42, 0.66]]], quarter, { t: 0.09, seam: 0.03, split: [], gap: 0.03, thick: 0.025, cut: 0.04 }); m.cyl(0.42, up - 0.42, 0, 0.06, 0.4, 10, ROD, { axis: 'z', bevel: 0.01, capStart: true }); }, `f${i}`); }
}
function prismClaws(m, up) {
  pier(m, up - 0.46, { steps: 2 });
  m.part('head', 0, up, 0, () => {
    bar(m, [0, up - 0.6, 0], [-0.2, up - 0.22, 0], 0.32, 0.28, IRON, 0.28, 0.24);
    m.at(0, up, 0, 0, () => {
      m.cyl(-0.05, 0, 0, 0.5, 0.24, 8, IRON, { axis: 'x', bevel: 0.05, capStart: true, top: PLATE, turn: TAU / 16 });
      m.cyl(0.1, 0, 0, 0.38, 0.14, 28, glass(HEART), { axis: 'x', bevel: 0.05 });
    }, 0, lie);
    [0, 1, 2].forEach((i) => m.at(0, up, 0, 0, () => m.at(0, 0, 0, 0, () => { const sec = (x, lo, hi, w) => [[x, lo, -w], [x, hi, -w * 0.4], [x, hi, w * 0.4], [x, lo, w]]; loft(m, [sec(-0.16, 0.4, 0.6, 0.15), sec(0.2, 0.46, 0.74, 0.18), sec(0.54, 0.34, 0.56, 0.11), sec(0.86, 0.12, 0.18, 0.025)], [IRON, PLATE, IRON], [IRON, EDGE]); }, (i * TAU) / 3 + 0.5), 0, lie));
  });
}
function prismSlit(m, up) {
  m.part('head', 0, 0, 0, () => {
    const b = [[[up - 0.3, 0.19], [up * 0.5, 0.27]], [[up * 0.5 + 0.05, 0.31], [0.22, 0.4]]];
    m.box(0, up / 2, 0, 0.3, up - 0.5, 0.03, glass(CORE), { bevel: 0 });
    for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => skin(m, b, half(s), { t: 0.12, seam: 0.022, split: [0.5], gap: 0.03, thick: 0.03, cut: 0.05 }), 'head');
    cube(m, 0, up, 0, 0.2);
    m.part('tip', 0, up, 0, () => { const sq = (w, y) => [[w, y, -w], [w, y, w], [-w, y, w], [-w, y, -w]]; loft(m, [sq(0.16, up - 0.26), sq(0.36, up - 0.16), sq(0.32, up - 0.06), sq(0.02, up + 0.95)], [DEEP, EDGE, IRON], [DEEP, EDGE]); }, 'head');
  });
  const sq = (w, y) => [[w, y, -w], [w, y, w], [-w, y, w], [-w, y, -w]];
  loft(m, [sq(0.47, 0), sq(0.47, 0.16), sq(0.41, 0.24)], [DEEP, EDGE], [null, IRON]);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => bar(m, [0.44, 0.16, 0], [0.55, -0.2, 0], 0.26, 0.1, IRON, 0.2, 0.08));
}

// ---- both together

/** `up` = from the top of the wall to the middle of the prism's glass; `mouth` = where the light leaves the tower: forward and up. */
export const BLOOMS = [
  { id: 'A1', tower: flower('drawn'), prism: prismCube, up: 7.7, mouth: [0.05, 1.5] },
  { id: 'A2', tower: flower('calm'), prism: prismLens, up: 7.7, mouth: [0.08, 1.4] },
  { id: 'A3', tower: flower('tall'), prism: prismBud, up: 7.7, mouth: [0, 2.6] },
  { id: 'B1', tower: claws, prism: prismClaws, up: 7.7, mouth: [1.1, 2.7] },
  { id: 'C1', tower: obelisk, prism: prismSlit, up: 7.7, mouth: [0, 3.86] },
];
export function buildBloom(f) {
  return ['tower', 'prism'].map((which) => { const m = new Mesher(); BLOOMS[f][which](m, BLOOMS[f].up); return new Rig(`${BLOOMS[f].id}-${which}`, m, { cap: 1, glows: 4, tints: 1, room: false }); });
}
/** open = 0-1 how far it has opened, load = 0-1 how much it holds, out = 0-1 the light goes through, seam: how bright its joints stand. */
export function poseTowerBloom(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), kind = ['drawn', 'calm', 'tall'][f];
  if (kind) poseFlower(kind, r, s); else if (f === 3) poseClaws(r, s); else poseObelisk(r, s);
  const l2 = s.load ** 2, slit = f === 4;
  r.glow(RIM, 0.12 + 0.6 * l2 + 1.6 * s.out).glow(HEART, 0.08 + 1.1 * l2 + 5 * s.out).glow(CORE, (slit ? 0.55 : 0.06) + 0.7 * l2 + 2.6 * s.out);
  r.glow(SEAM, slit ? 1.1 + 0.8 * l2 + 1.4 * s.out : lerp(1.5 + 3.5 * Math.min(1, s.load * 2), 0.06 + 0.3 * s.out, smooth(s.open * 1.6 - 0.2))).done();
}
export function posePrismBloom(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), u = smooth(s.open);
  if (f === 2) for (let i = 0; i < 4; i++) r.turn(`f${i}`, 0, (-i * TAU) / 4 + s.aim * -1).turn(`leaf${i}`, 0, 0, -BUD.fall * heavy(s.open, 0.05 * i, 0.8 + 0.05 * i));
  else r.turn('head', 0, -s.aim);
  if (f === 2) r.turn('gyro', 1.0 * u, -s.aim, 0);
  if (f === 4) r.move('left', 0, 0, -0.05 * u).move('right', 0, 0, 0.05 * u).move('tip', 0, 0.56 * u, 0);
  const l2 = s.load ** 2;
  r.glow(RIM, 0.12 + 0.5 * l2 + 1.5 * s.out).glow(HEART, 0.09 + 0.7 * l2 + 5 * s.out).glow(CORE, 0.4 + 0.6 * l2 + 2 * s.out).glow(SEAM, 0.8 + 0.6 * l2 + 0.8 * s.out).done();
}
