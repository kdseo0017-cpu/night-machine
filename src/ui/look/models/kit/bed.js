// A bed of cut granite, the rock of the first walls: a slab at the head, a lower one at the foot, and between them a low
// curb of two blocks on each side [director 2026-12-25]. Square corners, open joints, no ornament. In it lie a thin mattress
// and a blanket tucked in all round with folded corners. 1 x 2, head at -z. Broken, its blocks are knocked apart and the
// mattress is torn in two (bedparts.js).
//   state: { x, z, yaw, used: 0 | 1, hurt }
import { charred, dragged, halfMattress, lie, lower, stuffing, upper } from './bedparts.js';
import { Mesher, mixPaint, Rig, RigSet, slots, smooth, tone } from './kit.js';
import { coldGranite, freshGranite, granite, lump } from './wall.js';

// ---- the whole bed

/** The frame, from the middle: its outside and its inside to the left and right, and to the head and foot. */
const OUT = 0.478, IN = 0.376, END = 0.968, BED = 0.862;
/** How high the blocks stand: head, foot, sides. The mattress lies a little above the sides. */
const HIGH = { head: 0.42, foot: 0.31, side: 0.245 };
/** The joint between two blocks. */
const JOINT = 0.014;

/**
 * The rock of a block: each comes from another place in it, so no two are quite alike. It is dressed flat, and so paler than
 * a wall left rough, as the rock is where a gun stands on it (wall.js, SEAT). The blocks are cut from its cool grey veins:
 * under the warm lamps of a room the brown ones would look like the floor.
 */
const rock = (n) => ({ ...tone(mixPaint(granite(3.7 * n + 0.4, 2.9 * n), coldGranite, 0.8), 2.05 + 0.16 * (n % 3)), r: 0.94 });
/** What stands upright gets less light, as the front of a wall does. */
const faces = (n) => ({ side: tone(rock(n), 0.5), bevel: 0.012 });

/** Block number `n`, on the floor. */
function block(m, n, x0, x1, z0, z1, high) {
  m.box((x0 + x1) / 2, high / 2, (z0 + z1) / 2, x1 - x0, high, z1 - z0, rock(n), faces(n));
}

function frame(m, C) {
  // In the joints and round the mattress one looks into the shade.
  m.box(0, 0.09, 0, 2 * OUT - 0.05, 0.18, 2 * END - 0.05, C.dark, { bevel: 0 });
  block(m, 1, -OUT, OUT, -END, -BED, HIGH.head);
  m.part('foot', 0, 0.2, 0.8, () => block(m, 2, -OUT, OUT, BED, END, HIGH.foot));
  for (const [k, n] of [[-1, 3], [1, 5]]) {
    const [x0, x1] = k < 0 ? [-OUT, -IN] : [IN, OUT], half = JOINT / 2;
    block(m, n, x0, x1, -BED + JOINT, -half, HIGH.side);
    block(m, n + 1, x0, x1, half, BED - JOINT, HIGH.side);
  }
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

/** Half the width of the lower half of the mattress. */
const HALF = 0.33;

/**
 * What is left of block `n` of a side: whole at z0, broken off aslant at `left` and `right`. The break is pale, as fresh rock is.
 */
function stump(m, n, x0, x1, z0, left, right, high) {
  m.prism([[x0, z0], [x1, z0], [x1, right], [x0, left]], 0, high, rock(n), faces(n));
  const out = left > z0 ? 0.003 : -0.003, P = tone(freshGranite, 0.62), [a, b, c, d] = [[x0, 0, left + out], [x1, 0, right + out], [x1, high - 0.02, right + out], [x0, high - 0.02, left + out]];
  m.fan(out > 0 ? [a, b, c, d] : [b, a, d, c], P);
}
/** Broken rock on the floor: x, z, size. */
const RUBBLE = [[-0.42, 0.06, 0.1], [-0.5, 0.2, 0.06], [-0.36, 0.17, 0.05], [0.42, -0.08, 0.11], [0.5, 0.06, 0.06], [0.36, 0.09, 0.045], [0.47, -0.2, 0.05], [0.4, -0.99, 0.09], [0.28, -0.95, 0.05], [0.5, -0.86, 0.045], [-0.47, 0.9, 0.055], [-0.03, 0.05, 0.05]];

function wreck(m, C, wool) {
  const linen = tone(C.linen, 0.8);
  // The slab at the head still stands, but for a corner; the sides are broken through at the waist.
  block(m, 1, -OUT, 0.2, -END, -BED, HIGH.head);
  block(m, 1, 0.19, OUT, -END, -BED, 0.17);
  stump(m, 3, -OUT, -IN, -BED + JOINT, -0.14, -0.06, HIGH.side);
  stump(m, 5, IN, OUT, -BED + JOINT, -0.3, -0.22, HIGH.side);
  upper(m, () => {
    m.box(0, 0.12, -0.42, 0.74, 0.05, 0.84, C.dark, { bevel: 0 });
    halfMattress(m, 0.73, -0.85, -0.05, lie, linen, 0);
  });
  // The other end is knocked round. The block on the left is gone: there the blanket hangs down to the floor.
  m.at(0.02, 0, 0.42, 0.13, () => {
    block(m, 2, -OUT, OUT, BED - 0.42, END - 0.42, HIGH.foot);
    stump(m, 6, IN, OUT, BED - JOINT - 0.42, -0.14, -0.24, HIGH.side);
  });
  lower(m, () => {
    m.box(0, 0.14, 0.44, 0.64, 0.03, 0.72, C.dark, { bevel: 0 });
    halfMattress(m, 2 * HALF, 0.85, 0.14, lie, linen, 1);
  });
  charred(m);
  stuffing(m, C.linen);
  RUBBLE.forEach(([x, z, size], i) => lump(m, x, 0, z, size, 40 + i));
  m.at(0.06, 0.28, -0.5, 0.5, () => m.box(0, 0, 0, 0.52, 0.13, 0.27, C.linen, { bevel: 0.055 }), 0.12);
  lower(m, () => dragged(m, wool, HALF, lie));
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
