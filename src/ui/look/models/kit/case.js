/**
 * The box of every storage rack: a road case of four wells whose lid comes off the way as it opens. The lid is in two
 * leaves: the front one folds back onto the rear one, both rise together, lean back and sink into a slot behind the
 * wells. So nothing ever hangs over what stands beside or behind it, and boxes can touch on all four sides.
 */
import { blot, clamp01, smooth } from './common.js';

const OUT = 0.485; // the outer face
const RIM = 0.05; // how wide the aluminium is
const IN = OUT - RIM;
export const TOP = 0.5;
const LIP = 0.46; // where the foam begins
const FLOOR = 0.03;
const WALL = 0.022; // half a divider
const SLOPE = 0.04; // how far a foam wall leans in on its way down
/** Between here and the front lie the wells, behind it the slot of the lid. */
export const BACK = -0.285;
const SPLIT = (BACK + IN) / 2;
/** The wells [x0, x1, z0, z1] in the order in which they are packed: from the back to the front, where one takes out first. */
export const WELLS = [[BACK, SPLIT - WALL], [SPLIT + WALL, IN]].flatMap(([z0, z1]) => [[-IN, -WALL, z0, z1], [WALL, IN, z0, z1]]);
/** Two bundles in each well, one on the other; no kind of goods reaches the lid. */
export const shelves = WELLS.flatMap(([x0, x1, z0, z1]) => [0, 0.17].map((up) => [(x0 + x1) / 2, FLOOR + up, (z0 + z1) / 2, 0]));

/** The lid: its half thickness, half its width, and the place that it leaves free at the front right corner for a unit of the box. */
const THICK = 0.012;
const WIDE = IN - 0.004;
export const CORNER = 0.33;

const SIDES = [['front', 0], ['right', Math.PI / 2], ['back', Math.PI], ['left', -Math.PI / 2]];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * P: panel (the sides), foam, well (its floor), divider, edge (the aluminium), bright (where it is the outside of a
 * group), knob (the corners), lid, lining (its inside), hem (its edges), slot, soot, torn (the bent edge of a gash). `corner` = true leaves the front right
 * corner of the lid free. `joint` = a dark line between the lid and its box; `square` = no steel caps on the corners. `onLid` adds to the front leaf, which is modelled shut, its face at `TOP + 0.012`.
 */
export function lidBox(m, P, { corner = false, onLid, joint, square = false } = {}) {
  for (const s of [-1, 1]) {
    m.quad([-OUT * s, 0, OUT * s], [OUT * s, 0, OUT * s], [OUT * s, TOP - 0.04, OUT * s], [-OUT * s, TOP - 0.04, OUT * s], [0, 0, s], P.panel);
    m.quad([OUT * s, 0, OUT * s], [OUT * s, 0, -OUT * s], [OUT * s, TOP - 0.04, -OUT * s], [OUT * s, TOP - 0.04, OUT * s], [s, 0, 0], P.panel);
  }
  // Wells: four walls of foam that lean in, and a floor.
  for (const [x0, x1, z0, z1] of WELLS) {
    const a0 = x0 + SLOPE, a1 = x1 - SLOPE, c0 = z0 + SLOPE, c1 = z1 - SLOPE;
    const h = LIP - FLOOR, n = Math.hypot(h, SLOPE), up = SLOPE / n, side = h / n;
    m.quad([x0, LIP, z0], [a0, FLOOR, c0], [a1, FLOOR, c0], [x1, LIP, z0], [0, up, side], P.foam);
    m.quad([x1, LIP, z1], [a1, FLOOR, c1], [a0, FLOOR, c1], [x0, LIP, z1], [0, up, -side], P.foam);
    m.quad([x0, LIP, z1], [a0, FLOOR, c1], [a0, FLOOR, c0], [x0, LIP, z0], [side, up, 0], P.foam);
    m.quad([x1, LIP, z0], [a1, FLOOR, c0], [a1, FLOOR, c1], [x1, LIP, z1], [-side, up, 0], P.foam);
    m.plane((a0 + a1) / 2, FLOOR, (c0 + c1) / 2, a1 - a0, c1 - c0, P.well);
  }
  m.box(0, LIP - 0.03, SPLIT, IN * 2, 0.06, WALL * 2, P.divider, { bevel: 0.01 });
  for (const [z0, z1] of [[BACK, SPLIT], [SPLIT, IN]]) m.box(0, LIP - 0.03, (z0 + z1) / 2, WALL * 2, 0.06, z1 - z0, P.divider, { bevel: 0.01 });
  // The slot behind the wells.
  m.box(0, (TOP - 0.02) / 2, BACK - 0.007, IN * 2, TOP - 0.02, 0.014, P.edge, { bevel: 0.004 });
  m.plane(0, 0.2, (BACK - IN) / 2, IN * 2, BACK + IN, P.slot);
  m.quad([-IN, 0.2, -IN], [IN, 0.2, -IN], [IN, TOP - 0.03, -IN], [-IN, TOP - 0.03, -IN], [0, 0, 1], P.slot);
  // The aluminium rim, dull; round the outside of a group the bright edge lies on it.
  for (const [side, turn] of SIDES) {
    m.at(0, 0, 0, turn, () => {
      m.box(0, TOP - 0.035, OUT - RIM / 2, OUT * 2 - RIM * 2, 0.05, RIM, P.edge, { bevel: 0.012 });
      m.part(side, 0, TOP, OUT, () => {
        m.box(0, TOP - 0.02, OUT - 0.017, OUT * 2 - 0.1, 0.05, 0.046, P.bright, { bevel: 0.006 });
        m.box(0, 0.03, OUT - 0.005, OUT * 2 - 0.1, 0.05, 0.02, P.edge, { bevel: 0 });
      });
    });
  }
  CORNERS.forEach(([sx, sz], i) => {
    m.box(sx * (OUT - RIM / 2), TOP / 2 - 0.005, sz * (OUT - RIM / 2), RIM, TOP - 0.01, RIM, P.edge, { bevel: 0.012 });
    if (corner && i === 2) return;
    m.part(`corner${i}`, sx * 0.44, TOP, sz * 0.44, () => {
      if (square) return void m.box(sx * 0.4615, TOP - 0.02, sz * 0.4615, 0.057, 0.05, 0.057, P.bright, { bevel: 0.006 });
      m.box(sx * 0.41, TOP - 0.01, sz * 0.462, 0.15, 0.05, 0.06, P.knob, { bevel: 0.014 });
      m.box(sx * 0.462, TOP - 0.01, sz * 0.41, 0.06, 0.05, 0.15, P.knob, { bevel: 0.014 });
      m.ball(sx * 0.435, TOP - 0.005, sz * 0.435, 0.062, 0.062, 0.062, P.knob, { seg: 10, rings: 3, half: true });
    });
  });
  if (joint) for (const [, turn] of SIDES) m.at(0, 0, 0, turn, () => m.plane(0, TOP - 0.008, IN + 0.003, IN * 2 + 0.02, 0.016, joint));
  // The lid, modelled shut.
  const under = TOP - THICK, face = TOP + THICK;
  const lining = (x0, x1, z0, z1, y, paint) => m.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], paint);
  m.part('lid', 0, TOP, -IN, () => {
    m.box(0, TOP, -IN / 2, WIDE * 2, THICK * 2, IN - 0.006, P.lid, { bevel: 0.01 });
    lining(-WIDE, WIDE, -IN + 0.004, -0.003, under, P.hem);
    lining(-WIDE + 0.03, WIDE - 0.03, -IN + 0.03, -0.034, under - 0.002, P.lining);
    // The bar at its end is all that is seen of its edge when it stands open.
    m.box(0, under - 0.008, -0.02, WIDE * 2, 0.018, 0.034, P.hem, { bevel: 0.003, bottom: true });
    m.part('hurtLid', 0, 0, 0, () => gashes(m, P, face, -IN + 0.1, -0.003), 'lid');
  });
  m.part('flap', 0, face, 0, () => {
    if (corner) {
      // It begins at the inner corner, from where all others are seen.
      const poly = [[CORNER, CORNER], [WIDE, CORNER], [WIDE, 0.003], [-WIDE, 0.003], [-WIDE, WIDE], [CORNER, WIDE]];
      m.prism(poly, under, face, P.lid, { bevel: 0.01 });
      lining(-WIDE, WIDE, 0.003, CORNER, under, P.hem);
      lining(-WIDE, CORNER, CORNER, WIDE, under, P.hem);
    } else {
      m.box(0, TOP, IN / 2, WIDE * 2, THICK * 2, IN - 0.006, P.lid, { bevel: 0.01 });
      lining(-WIDE, WIDE, 0.003, WIDE, under, P.hem);
    }
    lining(-WIDE + 0.03, (corner ? CORNER : WIDE) - 0.03, 0.034, WIDE - 0.03, under - 0.002, P.lining);
    onLid?.(face);
    m.part('hurtFlap', 0, 0, 0, () => gashes(m, P, face, 0.003, 0.2), 'flap');
  }, 'lid');
  m.part('hurt', 0, 0, 0, () => {
    blot(m, -0.4, TOP + 0.014, 0.4, 0.1, 0.12, 5);
    blot(m, -0.2, FLOOR + 0.004, 0.24, 0.17, 0.14, 7);
  });
}

/** Three claws went across the lid, from the back left to the front right: cuts from z0 to z1 with bent edges. */
function gashes(m, P, y, z0, z1) {
  const at = (z) => 0.36 * z, long = [[-0.36, 0.12], [-0.43, 0.2], [-0.33, 0.05]];
  long.forEach(([from, to], i) => {
    const a = Math.max(z0, from), b = Math.min(z1, to), off = (i - 1) * 0.15;
    if (b - a < 0.02) return;
    const half = (z) => 0.032 * Math.sqrt(Math.max(0, 1 - ((2 * (z - from)) / (to - from) - 1) ** 2)) + 0.004;
    const steps = 4, line = Array.from({ length: steps + 1 }, (_, k) => a + ((b - a) * k) / steps);
    for (let k = 0; k < steps; k++) {
      const [p, q] = [line[k], line[k + 1]], [x, w] = [at(p) + off, at(q) + off], [h, g] = [half(p), half(q)];
      m.quad([x - h - 0.016, y + 0.003, p], [w - g - 0.016, y + 0.003, q], [w + g, y + 0.003, q], [x + h, y + 0.003, p], [0, 1, 0], P.torn);
      m.quad([x - h, y + 0.005, p], [w - g, y + 0.005, q], [w + g, y + 0.005, q], [x + h, y + 0.005, p], [0, 1, 0], P.soot);
    }
  });
}

const DEG = Math.PI / 180;
/** Where the lid is when it stands open: how far it leans, and where its foot has gone from its place at the back rim. */
const OPEN = { lean: 111 * DEG, up: -0.23, on: 0.145 };

/** Poses the whole box from `open` (0 shut, 1 open), `joins` and `hurt`. Ends without `done`. */
export function lidPose(r, { open = 0, joins: j = {}, hurt }) {
  for (const [side] of SIDES) r.show(side, !j[side]);
  const free = [!j.left && !j.back, !j.right && !j.back, !j.right && !j.front, !j.left && !j.front];
  free.forEach((on, i) => r.has(`corner${i}`) && r.show(`corner${i}`, on));
  const o = clamp01(open);
  // The front leaf is lifted, tips over and falls onto the rear one, a little harder than it needs to.
  const f = clamp01(o / 0.52);
  const over = f < 1 ? f * f * (2.2 - 1.2 * f) : 1;
  const knock = 0.035 * hop(o, 0.52, 0.16);
  // Then both go up, back and down into the slot, and come to rest there.
  const rise = smooth(clamp01((o - 0.36) / 0.4));
  const sink = smooth(clamp01((o - 0.58) / 0.3));
  const rest = hop(o, 0.88, 0.12);
  r.turn('flap', -Math.PI * (over - knock));
  r.turn('lid', -(0.8 * rise + 0.2 * sink) * OPEN.lean - 0.06 * rest);
  r.move('lid', 0, OPEN.up * sink + 0.018 * rest, OPEN.on * (0.6 * rise + 0.4 * sink));
  const broken = !!hurt;
  for (const part of ['hurt', 'hurtLid', 'hurtFlap']) r.show(part, broken);
  if (!broken) return r;
  // One hinge is off: shut, the front leaf lies askew over its box; open, the whole lid hangs to one side.
  const shut = 1 - over;
  r.turn('flap', -0.1 * shut, 0.13 * shut, 0.05 * shut).move('flap', 0.02 * shut, 0.012, 0.012 * shut);
  r.turn('lid', 0, 0.06 * sink, 0.13 * sink).move('lid', 0, 0, 0.02 * sink);
  // The front left corner has burst.
  r.turn('front', 0, 0.06, 0).move('front', 0.02, 0, -0.01).turn('corner3', 0.3, -0.7, 0.4).move('corner3', 0.05, 0.02, -0.05);
  return r;
}
/** One small bounce of height 1, from `at` on, `long` long. */
const hop = (o, at, long) => (o > at && o < at + long ? Math.sin(((o - at) / long) * Math.PI) : 0);
