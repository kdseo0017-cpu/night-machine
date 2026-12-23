// A barrack bed: a steel pipe bent in a hoop at the head, a lower one at the foot, a thin mattress, and a blanket tucked
// in all round with folded corners. 1 x 2, head at -z. Broken, it lies on the floor in two halves (bedparts.js).
//   state: { x, z, yaw, used: 0 | 1, hurt }
import { charred, dragged, halfMattress, lie, lower, stuffing, upper } from './bedparts.js';
import { Mesher, mixPaint, Rig, RigSet, slots, smooth, TAU, tone } from './kit.js';

// ---- the whole bed

/** Half the width of the frame, from the middle of one pipe to the middle of the other. */
const HALF = 0.425;
/** The hoop at the head: from the rail at z0 it leans out to z1; `bend` = the radius of its two bends. */
const HEAD = { z0: -0.67, z1: -0.925, high: 0.56, bend: 0.27 };

/** The painted steel of every pipe. */
const steel = (C) => mixPaint(C.frame, C.metal, 0.3);

/**
 * A round pipe along `line` = [[x, y, z], ...], which lies in one plane; n = across that plane. Painted steel, with the
 * light that a round pipe catches along its back: so it is known as a pipe from far above.
 */
function pipe(m, C, line, n, r, seg = 12) {
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rows = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const side = cross([0, 1, 2].map((k) => (b[k] - a[k]) / l), n);
    return Array.from({ length: seg + 1 }, (_, s) => {
      const w = (s / seg) * TAU, d = [0, 1, 2].map((k) => n[k] * Math.cos(w) + side[k] * Math.sin(w));
      return m.v(p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r, ...d, mixPaint(steel(C), C.light, 0.42 * Math.max(0, d[1]) ** 5));
    });
  });
  for (let i = 0; i + 1 < rows.length; i++) for (let s = 0; s < seg; s++) m.q(rows[i][s], rows[i][s + 1], rows[i + 1][s + 1], rows[i + 1][s]);
}

/**
 * One end of the bed: a single pipe bent in a hoop. It stands on the floor at `z0`, and from the rail up it leans out to
 * `z1`, `high` above the floor, so that its two bends are seen from the sky.
 */
function hoop(m, C, z0, z1, high, bend, wide = HALF, seg = 12, legs = [-wide, wide]) {
  const low = 0.2, r = 0.045, long = Math.hypot(z1 - z0, high - low), uy = (high - low) / long, uz = (z1 - z0) / long, half = [[-wide, 0]];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; half.push([-wide + bend - bend * Math.cos(a), long - bend + bend * Math.sin(a)]); }
  const line = [...half, ...half.map(([x, u]) => [-x, u]).reverse()].map(([x, u]) => [x, low + u * uy, z0 + u * uz]);
  pipe(m, C, line, [0, -uz, uy], r, seg);
  // The legs, and the knee where the pipe bends from the leg into the lean.
  for (const x of legs) m.cyl(x, low / 2, z0, r, low, 10, steel(C), { cap: false }).ball(x, low, z0, r, r, r, steel(C), { seg: 10, rings: 5 });
}

function frame(m, C) {
  hoop(m, C, HEAD.z0, HEAD.z1, HEAD.high, HEAD.bend);
  m.part('foot', 0, 0.2, 0.8, () => hoop(m, C, 0.79, 0.925, 0.36, 0.17));
  // The rails between the ends, and the mesh under the mattress: only its shade is seen, as a line round the bedding.
  for (const x of [-HALF, HALF]) pipe(m, C, [[x, 0.2, HEAD.z0], [x, 0.2, 0.79]], [0, 1, 0], 0.034);
  m.box(0, 0.12, 0.06, 0.82, 0.05, 1.46, C.dark, { bevel: 0 });
  m.box(0, 0.12, -0.74, 0.7, 0.05, 0.2, C.dark, { bevel: 0 });
}

const SIDE = 0.372; // half the width of the bedding
/** The height of the blanket over a sleeper: a smooth hump that comes down before the foot, where the blanket is tucked in. */
function over(x, z) {
  const u = Math.min(1, Math.abs(x) / SIDE);
  return lie + 0.035 + 0.55 * (1 - 0.1 * smooth((z - 0.1) / 0.4)) * (1 - smooth((z - 0.45) / 0.22)) * (1 - u ** 4);
}
/** Cloth on that hump, between z0 and z1, `up` above it; its upper edge is rolled in. */
function drape(m, z0, z1, up, half, P, nx, nz) {
  const e = 0.01, rows = [];
  for (let j = -1; j <= nz; j++) {
    rows.push(Array.from({ length: nx + 1 }, (_, i) => {
      const x = half * Math.sin(((i / nx) * 2 - 1) * Math.PI / 2), z = z0 + (z1 - z0) * Math.max(0, j) / nz, hx = x * SIDE / half;
      if (j < 0) return m.v(x * 0.97, Math.max(lie, over(hx, z) + up - 0.07), z + 0.012, 0, 0.2, -1, P);
      return m.v(x, over(hx, z) + up, z, over(hx - e, z) - over(hx + e, z), 2 * e, over(hx, z - e) - over(hx, z + e), P);
    }));
  }
  for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) m.q(rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1], rows[j][i]);
}

function bedding(m, C, wool) {
  const sheet = tone(C.linen, 0.8), top = lie + 0.035;
  m.box(0, 0.2, 0, 0.73, 0.14, 1.7, sheet, { bevel: 0.035 });
  m.part('pillow', 0, lie, -0.56, () => m.box(0, lie + 0.045, -0.56, 0.56, 0.13, 0.28, C.linen, { bevel: 0.055 }));
  // The blanket is tucked in all round; at the foot its two corners are folded over at 45 degrees.
  m.box(0, 0.2, 0.43, SIDE * 2, 2 * (top - 0.2), 0.85, wool, { bevel: 0.04 });
  for (const k of [-1, 1]) {
    const x = k * 0.332, a = [x, top + 0.004, 0.6], b = [x, top + 0.004, 0.815], c = [k * 0.117, top + 0.004, 0.815], w = 0.018;
    m.fan(k > 0 ? [a, c, b] : [a, b, c], tone(wool, 0.82));
    // The edge of the fold.
    const e = [[a[0], a[2]], [c[0], c[2]], [c[0] - k * w, c[2]], [a[0], a[2] - w]].map(([p, q]) => [p, top + 0.005, q]);
    m.fan(k > 0 ? e.reverse() : e, tone(wool, 1.16));
  }
  m.part('flat', 0, top, -0.1, () => {
    m.box(0, 0.2, 0, SIDE * 2, 2 * (top - 0.2), 0.42, wool, { bevel: 0.04 });
    m.box(0, 0.21, -0.17, SIDE * 2 + 0.012, 2 * (top + 0.02 - 0.21), 0.17, C.linen, { bevel: 0.03 }); // the sheet, turned down over it
  });
  // Drawn up over whoever sleeps, as far as the scarf.
  m.part('over', 0, lie, 0.3, () => {
    drape(m, 0.05, 0.67, 0, SIDE, wool, 14, 14);
    drape(m, 0.0, 0.14, 0.02, SIDE + 0.006, C.linen, 14, 3);
  });
}

/** The bed in its state; the same for every copy but for the breath. */
function lying(r, s, t) {
  const used = !!s.used;
  r.show('flat', !used).show('over', used);
  if (used) r.size('over', 1, 1 + 0.035 * (0.5 + 0.5 * Math.sin(t * 1.9 + (s.x || 0) * 5.1 + (s.z || 0) * 1.7)), 1).size('pillow', 1, 0.7, 1);
  return r;
}

/** Half the width of the lower half, its hoop bent narrower. */
const BENT = 0.37;

function wreck(m, C, wool) {
  const linen = tone(C.linen, 0.8), bare = C.light, r = 0.034;
  // The upper half still stands on its hoop; its rails have snapped, and the mesh hangs in it.
  upper(m, () => {
    hoop(m, C, HEAD.z0, HEAD.z1, HEAD.high, HEAD.bend, HALF, 8);
    for (const [x, z, out] of [[-HALF, -0.06, -0.03], [HALF, 0.0, 0.03]]) {
      pipe(m, C, [[x, 0.2, HEAD.z0], [x, 0.2, z - 0.1], [x + out, 0.23, z]], [1, 0, 0], r, 8);
      m.ball(x + out, 0.23, z, 0.036, 0.036, 0.036, bare, { seg: 6, rings: 3 });
    }
    m.box(0, 0.12, -0.42, 0.82, 0.05, 0.84, C.dark, { bevel: 0 });
    halfMattress(m, 0.73, -0.85, -0.05, lie, linen, 0);
  });
  // The lower half lies turned, down on its right side: that leg has buckled.
  lower(m, () => {
    hoop(m, C, 0.79, 0.925, 0.36, 0.17, BENT, 8, [-BENT]);
    for (const [x, z, out] of [[-BENT, 0.14, 0], [BENT, 0.02, 0.05]]) {
      pipe(m, C, [[x, 0.2, 0.79], [x, 0.2, z + 0.12], [x + out, 0.2, z]], [0, 1, 0], r, 8);
      m.ball(x + out, 0.2, z, 0.036, 0.036, 0.036, bare, { seg: 6, rings: 3 });
    }
    m.box(0, 0.14, 0.44, 0.7, 0.03, 0.72, C.dark, { bevel: 0 });
    halfMattress(m, 0.66, 0.85, 0.14, lie, linen, 1);
  });
  charred(m);
  stuffing(m, C.linen);
  m.at(0.06, 0.28, -0.5, 0.5, () => m.box(0, 0, 0, 0.52, 0.13, 0.27, C.linen, { bevel: 0.055 }), 0.12);
  lower(m, () => dragged(m, wool, BENT, 0.234));
}

export function build({ cap = 1 } = {}) {
  const C = slots('bed'), wool = mixPaint(C.blanket, slots('combat-rack').body, 0.75), whole = new Mesher(), broken = new Mesher();
  frame(whole, C);
  bedding(whole, C, wool);
  wreck(broken, C, wool);
  return new RigSet('bed', { whole: new Rig('bed', whole, { cap }), wreck: new Rig('bedWreck', broken, { cap: 4 }) });
}
export function pose(o, s, t) {
  if (s.hurt) o.put('wreck', s).done();
  else lying(o.put('whole', s), s, t).done();
}
