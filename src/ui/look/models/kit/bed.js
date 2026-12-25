// A bed in a frame of square-cut granite bars [director 2026-12-25]: at the head two posts with a bar between them and upright
// bars under it, a lower rail at the foot, and slim rails that close round the mattress, with a blanket tucked in all
// round. 1 x 2, head at -z. Broken, it lies on the floor in two halves (bedparts.js).
//   state: { x, z, yaw, used: 0 | 1, hurt }
import { charred, dragged, halfMattress, lie, lower, stuffing, upper } from './bedparts.js';
import { granite, hewn } from './hewn.js';
import { Mesher, mixPaint, Rig, RigSet, slots, smooth, tone } from './kit.js';
import { lump } from './wall.js';

// ---- the whole bed

/** A bar of square section `w`, from the point a to b, which lie on one line along x, y or z. */
function bar(m, a, b, w, P = granite(1.2, 0.09), bevel = 0.012) {
  m.box(...[0, 1, 2].map((k) => (a[k] + b[k]) / 2), ...[0, 1, 2].map((k) => Math.abs(a[k] - b[k]) + w), P, { bevel, bottom: true });
}
/** What stands on the floor at z0 and leans from `low` up to z1, `high` above the floor: fn(long) draws it upright, with y from 0 to `long`. */
const leaning = (m, z0, z1, low, high, fn) => m.at(0, low, z0, 0, () => fn(Math.hypot(z1 - z0, high - low)), Math.atan2(z1 - z0, high - low));

/** From the middle to the middle of a post, and how thick posts and rails are. */
const X = 0.402, POST = 0.118, RAIL = 0.074;
/** The head rail: how high its posts and its top bar are, and where its bars stand: at the mattress they are nearest, at the top they lean away. */
const HEAD = { post: 0.555, bar: 0.48, z: -0.93, low: -0.8, bars: 5 };
/** Where the mattress begins and ends: it fills the frame. */
const FROM = -0.79, TO = 0.862;

/** A post that stands on the floor: what is seen of it from above is its `top`, dressed and pale, the more so the higher it is, and under that its front in the shade. */
function post(m, x, z, high, top) {
  bar(m, [x, POST / 2, z], [x, high - 0.05 - POST / 2, z], POST, granite(1, 0.12), 0.014);
  m.box(x, high - 0.025, z, POST + 0.022, 0.05, POST + 0.022, granite(top, 0.07), { bevel: 0.014, bottom: true });
}
/** The head stands up behind the pillow like that of a barrack bed: two posts, a bar between their heads and upright bars under it. */
function head(m, parts = [[0, 0.42, 0.72], [0.42, 0.7, 1.05], [0.7, 1, 1.45]], x = X) {
  for (const s of [-x, x]) post(m, s, HEAD.z, HEAD.post, 2.3);
  bar(m, [-x + POST / 2 + 0.035, HEAD.bar, HEAD.z], [x - POST / 2 - 0.035, HEAD.bar, HEAD.z], 0.08, granite(2.1, 0.08));
  const wide = 2 * x - POST, gap = wide / HEAD.bars;
  leaning(m, HEAD.low, HEAD.z + 0.012, 0.2, HEAD.bar - 0.035, (l) => {
    // Each bar comes out of the shade behind the mattress into the light.
    for (let i = 0; i < HEAD.bars; i++) for (const [from, to, k] of parts) m.box((i - (HEAD.bars - 1) / 2) * gap, (l * (from + to)) / 2, 0, 0.07, l * (to - from), 0.05, granite(k, 0.09), { bevel: 0 });
  });
}
/** The foot is low: two short posts and a bar, close to the blanket. */
function foot(m, x = X) {
  for (const s of [-x, x]) post(m, s, 0.915, 0.33, 1.3);
  bar(m, [-x + POST / 2 + 0.035, 0.25, 0.915], [x - POST / 2 - 0.035, 0.25, 0.915], 0.08, granite(1.15, 0.09));
}
/** The rails lie against the mattress on both sides. */
const rails = (m, x, from, to) => bar(m, [x, 0.215, from], [x, 0.215, to], RAIL, granite(1.2, 0.1));

function frame(m, C) {
  hewn(m, 1, () => head(m));
  m.part('foot', 0, 0.2, 0.8, () => hewn(m, 2, () => foot(m)));
  hewn(m, 3, () => { for (const s of [-1, 1]) rails(m, s * (X + 0.008), -0.83, 0.83); });
  // Under the mattress and between the bars one looks into the shade.
  m.box(0, 0.1, (HEAD.z + TO) / 2, 0.76, 0.05, TO - HEAD.z, C.dark, { bevel: 0 });
  m.box(0, 0.3, HEAD.z - 0.03, 2 * X - POST, 0.5, 0.012, C.dark, { bevel: 0 });
}

/** The middle of the pillow. */
const PILLOW = -0.555;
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
  m.box(0, 0.2, (FROM + TO) / 2, 0.735, 0.14, TO - FROM, sheet, { bevel: 0.03 });
  // The head rail stands over this end, and its shade lies on the sheet up to the pillow.
  m.box(0, 0.2, FROM + 0.025, 0.737, 0.142, 0.054, tone(sheet, 0.4), { bevel: 0.03 });
  const shade = [[0.02, 0.35], [0.08, 0.5], [0.2, 1]].map(([z, k]) => [-0.337, 0.337].map((x) => m.v(x, lie + 0.003, FROM + z, 0, 1, 0, tone(sheet, k))));
  for (let i = 0; i < 2; i++) m.q(shade[i][0], shade[i + 1][0], shade[i + 1][1], shade[i][1]);
  m.part('pillow', 0, lie, PILLOW, () => m.box(0, lie + 0.045, PILLOW, 0.56, 0.13, 0.28, C.linen, { bevel: 0.055 }));
  // The blanket is tucked in all round; at the foot its two corners are folded over at 45 degrees.
  m.box(0, 0.2, 0.43, SIDE * 2, 2 * (top - 0.2), 0.85, wool, { bevel: 0.04 });
  for (const k of [-1, 1]) {
    const x = k * 0.332, a = [x, top + 0.004, 0.545], b = [x, top + 0.004, 0.76], c = [k * 0.117, top + 0.004, 0.76], w = 0.018;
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

/** Half the width of the lower half, whose foot is bent narrower. */
const BENT = 0.385;
/** Broken stone on the floor: x, z, size. */
const RUBBLE = [[-0.42, 0.06, 0.07], [-0.5, 0.2, 0.05], [0.42, -0.08, 0.075], [0.5, 0.06, 0.05], [0.36, 0.09, 0.04], [0.47, -0.2, 0.045], [-0.47, 0.9, 0.05], [-0.03, 0.05, 0.045]];

function wreck(m, C, wool) {
  const linen = tone(C.linen, 0.8);
  // The upper half still stands on its frame; its rails have broken off.
  upper(m, () => {
    hewn(m, 1, () => head(m, [[0, 1, 1]]));
    hewn(m, 3, () => { rails(m, -X, -0.83, -0.14); rails(m, X, -0.83, -0.05); });
    m.box(0, 0.12, -0.38, 0.76, 0.05, 0.76, C.dark, { bevel: 0 });
    halfMattress(m, 0.73, FROM, -0.05, lie, linen, 0);
  });
  // The lower half lies turned, down on its right side.
  lower(m, () => {
    hewn(m, 2, () => foot(m, BENT));
    hewn(m, 4, () => { rails(m, -BENT, 0.2, 0.83); rails(m, BENT, 0.12, 0.83); });
    m.box(0, 0.14, 0.44, 0.7, 0.03, 0.72, C.dark, { bevel: 0 });
    halfMattress(m, 0.66, 0.85, 0.14, lie, linen, 1);
  });
  charred(m);
  stuffing(m, C.linen);
  RUBBLE.forEach(([x, z, size], i) => lump(m, x, 0, z, size, 40 + i));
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
