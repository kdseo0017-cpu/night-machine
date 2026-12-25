// A bed on a skeleton of square-cut granite bars [director 2026-12-25]: an open frame at the head, a lower one at the foot, slim
// rails between them, and air round a thin mattress with a blanket tucked in all round. 1 x 2, head at -z. Broken, it lies
// on the floor in two halves (bedparts.js).
//   state: { x, z, yaw, used: 0 | 1, hurt }
import { charred, dragged, halfMattress, lie, lower, stuffing, upper } from './bedparts.js';
import { granite, hewn } from './hewn.js';
import { Mesher, mixPaint, Rig, RigSet, slots, smooth, tone } from './kit.js';
import { lump } from './wall.js';

// ---- the whole bed

/** A bar of square section `w`, from the point a to b, which lie on one line along x, y or z. */
function bar(m, a, b, w, P = granite(1.02, 0.08), bevel = 0.012) {
  m.box(...[0, 1, 2].map((k) => (a[k] + b[k]) / 2), ...[0, 1, 2].map((k) => Math.abs(a[k] - b[k]) + w), P, { bevel, bottom: true });
}
/** What stands on the floor at z0 and leans from `low` up to z1, `high` above the floor: fn(long) draws it upright, with y from 0 to `long`. */
const leaning = (m, z0, z1, low, high, fn) => m.at(0, low, z0, 0, () => fn(Math.hypot(z1 - z0, high - low)), Math.atan2(z1 - z0, high - low));

const X = 0.436; // from the middle to the middle of a post
/** The two frames the director chooses from; the game has `three`. `mattress`: where it begins at the head. */
const FRAMES = {
  // The bed of steel pipe, bar for bar.
  three: {
    mattress: -0.8,
    head(m, x = X) {
      const w = 0.108;
      for (const s of [-x, x]) bar(m, [s, w / 2, -0.67], [s, 0.2, -0.67], w);
      leaning(m, -0.67, -0.935, 0.2, 0.5, (l) => { for (const s of [-x, x]) bar(m, [s, 0, 0], [s, l - w, 0], w); bar(m, [-x, l, 0], [x, l, 0], w, granite(1.06, 0.08)); });
    },
    foot(m, x = X) {
      const w = 0.108;
      for (const s of [-x, x]) bar(m, [s, w / 2, 0.8], [s, 0.2, 0.8], w);
      leaning(m, 0.8, 0.935, 0.2, 0.35, (l) => { for (const s of [-x, x]) bar(m, [s, 0, 0], [s, l - w, 0], w); bar(m, [-x, l, 0], [x, l, 0], w, granite(1.06, 0.08)); });
    },
    rail: [-0.67, 0.8],
  },
  // The bed of squared timber: strong posts, and at the head a row of bars under a straight rail.
  four: {
    mattress: -0.72,
    head(m, x = X) {
      const w = 0.125;
      for (const s of [-x + 0.005, x - 0.005]) bar(m, [s, w / 2, -0.93], [s, 0.52, -0.93], w, granite(1.08, 0.08), 0.016);
      bar(m, [-x + 0.115, 0.48, -0.945], [x - 0.115, 0.48, -0.945], 0.09, granite(1.1, 0.08));
      bar(m, [-x + 0.115, 0.2, -0.77], [x - 0.115, 0.2, -0.77], 0.06);
      leaning(m, -0.77, -0.93, 0.2, 0.46, (l) => { for (let i = -2; i <= 2; i++) bar(m, [i * 0.145, 0, 0], [i * 0.145, l, 0], 0.066, granite(1.1, 0.08)); });
    },
    foot(m, x = X) {
      const w = 0.125;
      for (const s of [-x + 0.005, x - 0.005]) bar(m, [s, w / 2, 0.93], [s, 0.27, 0.93], w, granite(1.08, 0.08), 0.016);
      bar(m, [-x + 0.115, 0.22, 0.935], [x - 0.115, 0.22, 0.935], 0.09, granite(1.03, 0.08));
    },
    rail: [-0.86, 0.86],
  },
};
const RAIL = 0.082;

function frame(m, C, F) {
  hewn(m, 1, () => F.head(m));
  m.part('foot', 0, 0.2, 0.8, () => hewn(m, 2, () => F.foot(m)));
  hewn(m, 3, () => { for (const x of [-X - 0.012, X + 0.012]) bar(m, [x, 0.2, F.rail[0]], [x, 0.2, F.rail[1]], RAIL); });
  // Under the mattress one looks into the shade.
  m.box(0, 0.1, (F.mattress + 0.8) / 2, 0.72, 0.05, 0.8 - F.mattress, C.dark, { bevel: 0 });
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

function bedding(m, C, wool, from) {
  const sheet = tone(C.linen, 0.8), top = lie + 0.035;
  m.box(0, 0.2, (from + 0.85) / 2, 0.73, 0.14, 0.85 - from, sheet, { bevel: 0.035 });
  m.part('pillow', 0, lie, from + 0.2, () => m.box(0, lie + 0.045, from + 0.2, 0.56, 0.13, 0.28, C.linen, { bevel: 0.055 }));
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

function wreck(m, C, wool, F) {
  const linen = tone(C.linen, 0.8);
  // The upper half still stands on its frame; its rails have broken off.
  upper(m, () => {
    hewn(m, 1, () => F.head(m));
    hewn(m, 3, () => { bar(m, [-X, 0.2, F.rail[0]], [-X, 0.2, -0.14], RAIL); bar(m, [X, 0.2, F.rail[0]], [X, 0.2, -0.05], RAIL); });
    m.box(0, 0.12, -0.38, 0.76, 0.05, 0.76, C.dark, { bevel: 0 });
    halfMattress(m, 0.73, F.mattress, -0.05, lie, linen, 0);
  });
  // The lower half lies turned, down on its right side.
  lower(m, () => {
    hewn(m, 2, () => F.foot(m, BENT + 0.02));
    hewn(m, 4, () => { bar(m, [-BENT, 0.2, 0.2], [-BENT, 0.2, F.rail[1]], RAIL); bar(m, [BENT, 0.2, 0.12], [BENT, 0.2, F.rail[1]], RAIL); });
    m.box(0, 0.14, 0.44, 0.7, 0.03, 0.72, C.dark, { bevel: 0 });
    halfMattress(m, 0.66, 0.85, 0.14, lie, linen, 1);
  });
  charred(m);
  stuffing(m, C.linen);
  RUBBLE.forEach(([x, z, size], i) => lump(m, x, 0, z, size, 40 + i));
  m.at(0.06, 0.28, -0.5, 0.5, () => m.box(0, 0, 0, 0.52, 0.13, 0.27, C.linen, { bevel: 0.055 }), 0.12);
  lower(m, () => dragged(m, wool, BENT, 0.234));
}

export function build({ cap = 1, frame: kind = 'three' } = {}) {
  const F = FRAMES[kind];
  const C = slots('bed'), wool = mixPaint(C.blanket, slots('combat-rack').body, 0.75), whole = new Mesher(), broken = new Mesher();
  frame(whole, C, F);
  bedding(whole, C, wool, F.mattress);
  wreck(broken, C, wool, F);
  return new RigSet('bed', { whole: new Rig('bed', whole, { cap }), wreck: new Rig('bedWreck', broken, { cap: 4 }) });
}
export function pose(o, s, t) {
  if (s.hurt) o.put('wreck', s).done();
  else lying(o.put('whole', s), s, t).done();
}
