// The multiple rocket launcher, on trial (tools/range/packs/fire.ts), on a block of wall of 2 x 3 tiles, and the rocket it
// throws. Forward is +x, the top of the wall is y = 0, the middle of the ring is the origin.
//   front, 2 x 2: a ring, a turntable, and on it an open bundle of twelve tubes, three rows of four, held by a heavy angular
//                 frame in front and behind, a band between them and an armoured cheek along each side; two thick rams that
//                 raise it; behind it a steep bent plate of steel that throws the fire back and up. All of this turns, all the
//                 way round, clear over the deck and over the small turrets beside it.
//   rear,  2 x 1: a low deck in one piece with the ring's base: spare rockets in cassettes, and the pump of the rams.
// The mouths are cut aslant and the lower a row, the further it reaches out: so the tip of every rocket is seen from above,
// close behind its rim, level or raised. To be loaded the bundle slides forward, out over the wall, and the rockets come up
// behind it through a hatch in the turntable. They are copies of their own: the launcher only says where each lies (`SEATS`).
//   state: { x, y, z, yaw, aim: turn against yaw, up: 0 level .. 1 raised, out: 0 drawn in .. 1 slid out to be loaded, kick: 0..1,
//            ready: 0..1 its amber lamp, dark: 0 day .. 1 night, plate: false = without the blast plate }
import { glowPaint, Mesher, mixPaint, own, Rig, RigSet, slots, TAU, tone } from './kit.js';

/**
 * The steel of the family: the autocannon's, a shade cooler; `pale` is a light plate of its own for the large forms. Matt:
 * a smooth one catches the night sky in a cold blue rim and looks like glass. The worn edges give a little more light back by night.
 */
export const STEEL = { skin: ['#8d908e', 0.95, 0.02], pale: ['#cdd3d6', 0.9, 0.03], shade: ['#757876', 0.95, 0.02], low: ['#5b5e5c', 0.95, 0.02], worn: ['#c4c7c4', 0.6, 0.3], rod: ['#eef1f1', 0.35, 0.3], soot: ['#262421', 0.95, 0.0] };
function colours() {
  const C = slots('rockets'), steel = Object.fromEntries(Object.entries(STEEL).map(([k, v]) => [k, own(...v)]));
  return {
    ...steel, worn: { ...steel.worn, t: 1 }, rod: { ...steel.rod, t: 1 }, tube: own('#50534f', 0.88, 0.08), tubeLow: own('#454844', 0.9, 0.06), lip: own('#a9adad', 0.8, 0.1), hole: tone(C.dark, 0.1), dark: tone(C.dark, 0.6), rubber: own('#1b1c1c', 0.85, 0),
    amber: glowPaint('#ffa630', 2.6, 1),
    // The one colour: the paint of the warheads.
    head: own('#d2a740', 0.52, 0.05), body: own('#8d9080', 0.52, 0.2), fin: own('#5b5f58', 0.55, 0.25), tail: own('#1c1c1d', 0.7, 0.2), tip: own('#d9d3c0', 0.4, 0.3),
  };
}
const eight = (x0, x1, b, k) => [[x1, -b + k], [x1, b - k], [x1 - k, b], [x0 + k, b], [x0, b - k], [x0, -b + k], [x0 + k, -b], [x1 - k, -b]];

/** Tiles: a tube's radius, how far apart they lie, how long the top row is and how much each lower one reaches out, how far each mouth is cut back at its upper lip; where the bundle swings, and how far (radians); how far it slides out to be loaded; the rocket's size as it is seen in flight. */
export const TUBES = { r: 0.168, bore: 0.14, across: 0.37, rows: 0.32, long: 1.6, step: 0.2, cut: 0.2, pivot: [-0.46, 0.88, 0], raise: 0.68, flown: 0.8, calibre: 0.119, slide: 0.7 };
const T = TUBES, [PX, PY] = T.pivot, BACK = PX - 0.18;
const COLS = [-1.5, -0.5, 0.5, 1.5].map((k) => k * T.across), ROWS = [0, 1, 2].map((r) => PY + 0.03 + r * T.rows), REACH = [2, 1, 0].map((k) => T.long + k * T.step);
/** How far a rocket's tip lies behind the lower lip of its mouth, and its length against that of a short one. */
const HID = 0.03, FAT = T.calibre / 0.1;
/** Tiles from the tail of a rocket to its tip, at size 1. */
export const LONG = 0.98;
const REST = 0.05, STRETCH = (T.long - HID - REST) / (LONG * FAT);
/** The rams that raise it: where they stand on the turntable, where they hold the bundle (level), and the length of their sleeves. */
const RAM = { x: -0.44, y: 0.6, z: 0.885, grip: [0.8, 0.84], sleeve: 0.8 };

/** A body with sloping sides: `low` and `high` are outlines with as many corners, [x, z] each, both the same way round; its upper edges are worn. */
function hood(m, low, high, y0, y1, P, top, C) {
  const n = low.length, area = low.reduce((q, [x, z], i) => { const [u, v] = low[(i + 1) % n]; return q + x * v - u * z; }, 0), at = (y, k) => (Array.isArray(y) ? y[k] : y);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, A = [low[i][0], at(y0, i), low[i][1]], B = [low[e][0], at(y0, e), low[e][1]], D = [high[i][0], at(y1, i), high[i][1]], E = [high[e][0], at(y1, e), high[e][1]];
    m.fan(area < 0 ? [A, B, E, D] : [B, A, D, E], P);
    if (C) m.tube([[...D, 0.012], [...E, 0.012]], 4, C, { cap: false });
  }
  const roof = high.map(([x, z], i) => [x, at(y1, i), z]);
  m.fan(area < 0 ? roof : roof.reverse(), top);
}
/** A slab across the bundle from x0 to x1: `edge` = its outline as [height, side], angular; its upper edges are worn. */
function frame(m, x0, x1, edge, P, top, C) {
  const n = edge.length, mid = edge.reduce((q, [y, z]) => [q[0] + y / n, q[1] + z / n], [0, 0]), b = 0.022;
  const inn = edge.map(([y, z]) => { const l = Math.hypot(y - mid[0], z - mid[1]); return [y - ((y - mid[0]) / l) * b, z - ((z - mid[1]) / l) * b]; });
  const area = edge.reduce((q, [y, z], i) => { const [u, v] = edge[(i + 1) % n]; return q + y * v - u * z; }, 0), way = area > 0 ? -1 : 1;
  const face = (pts, p) => m.fan(way > 0 ? pts : pts.slice().reverse(), p);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, [a, c] = [edge[i], edge[e]], [ia, ic] = [inn[i], inn[e]], up = (a[0] + c[0]) / 2 > mid[0];
    face([[x0 + b, ...a], [x0 + b, ...c], [x1 - b, ...c], [x1 - b, ...a]].reverse(), up ? top : P);
    face([[x1 - b, ...a], [x1 - b, ...c], [x1, ...ic], [x1, ...ia]].reverse(), up ? C : P);
    face([[x0, ...ia], [x0, ...ic], [x0 + b, ...c], [x0 + b, ...a]].reverse(), up ? C : P);
  }
  face(inn.map(([y, z]) => [x1, y, z]), P);
  face(inn.map(([y, z]) => [x0, y, z]).reverse(), P);
}
/** The mouth of a tube that points along +x and ends at x: its upper lip lies `T.cut` further back. Rings from outside to inside: [radius, how far behind the cut]. */
function mouth(m, x, y, z, rings, seg, paints) {
  const at = rings.map(([r, back]) => Array.from({ length: seg + 1 }, (_, i) => {
    const a = (i / seg) * TAU, c = Math.cos(a), d = Math.sin(a);
    return [x - T.cut * (0.5 + 0.5 * c) - back, y + c * r, z + d * r, c, d];
  }));
  for (let k = 0; k + 1 < rings.length; k++) {
    // Outside it looks outward, on the lip forward and up, inside inward.
    const [nx, side] = rings[k][0] === rings[k + 1][0] ? [0, 1] : rings[k][2] ? [0, -1] : [1, 0], put = (v) => m.v(v[0], v[1], v[2], nx, side * v[3] + nx * 0.6, side * v[4], paints[k]);
    const [A, B] = [at[k].map(put), at[k + 1].map(put)];
    for (let i = 0; i < seg; i++) m.q(A[i], A[i + 1], B[i + 1], B[i]);
  }
}
/** One rocket, tail at the origin, along +x. */
function shell(m, C, long = 1, seg = 12, fins = true) {
  m.at(0, 0, 0, 0, () => {
    m.lathe(0, 0, 0, [[0, 0.0], [0.062, 0.0, 1], [0.075, 0.05 * long, 1], [0.1, 0.09 * long, 1], [0.1, 0.6 * long, 1]], seg, C.body, { paintFn: (i) => (i < 2 ? C.tail : C.body) });
    m.lathe(0, 0, 0, [[0.1, 0.6, 1], [0.112, 0.62, 1], [0.112, 0.74], [0.092, 0.84], [0.05, 0.93, 1], [0.03, LONG, 1], [0, LONG]].map(([r, y, k]) => [r, y * long, k]), seg, C.head, { paintFn: (i) => (i > 4 ? C.tip : C.head) });
    if (fins) for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.13, 0.11, 0, 0.12, 0.17, 0.016, C.fin, { bevel: 0.004, bottom: true }));
  }, 0, -TAU / 4);
}

function deck(m, C) {
  // Low and flat: whatever turns passes over it.
  hood(m, [[-1.96, -0.9], [-1.02, -0.9], [-1.02, 0.9], [-1.96, 0.9]], [[-1.92, -0.86], [-1.06, -0.86], [-1.06, 0.86], [-1.92, 0.86]], 0.08, 0.17, C.low, C.shade);
  // The cassette: five spare rockets side by side in a trough, tips toward the hatch, held by one strap.
  m.box(-1.49, 0.176, -0.24, 0.84, 0.012, 1.16, C.hole, { bevel: 0 });
  for (const z of [-0.84, 0.36]) m.box(-1.49, 0.23, z, 0.86, 0.13, 0.05, C.skin, { bevel: 0.015, top: C.worn });
  for (let i = 0; i < 5; i++) m.at(-1.9, 0.235, -0.71 + i * 0.235, 0, () => shell(m, C, 0.83, 10, false));
  m.box(-1.62, 0.335, -0.24, 0.1, 0.03, 1.2, C.low, { bevel: 0.01, top: C.skin });
  // The pump of the rams: a motor, its block, one hose to the ring.
  m.box(-1.5, 0.25, 0.64, 0.74, 0.16, 0.34, C.shade, { bevel: 0.035, top: C.skin });
  m.cyl(-1.62, 0.31, 0.64, 0.1, 0.42, 14, C.low, { axis: 'x', bevel: 0.025, capStart: true });
  m.cyl(-1.28, 0.335, 0.64, 0.055, 0.02, 10, C.worn, { bevel: 0.008 });
  for (const z of [0.54, 0.74]) m.tube([[-1.2, 0.24, z, 0.034], [-1.06, 0.25, z, 0.034], [-0.88, 0.18, z, 0.034]], 8, C.rubber);
}

function launcher(cap) {
  const m = new Mesher(), C = colours(), HALF = 1.5 * T.across + T.r, LOW = ROWS[0] - T.r, TOP = ROWS[2] + T.r, long = REACH[2];
  // One slab under both parts.
  m.prism(eight(-1.985, 0.97, 0.97, 0.13), -0.02, 0.1, C.low, { bevel: 0.03, top: C.shade });
  for (const [x, z] of [[0.8, 0.8], [0.8, -0.8]]) m.cyl(x, 0.115, z, 0.05, 0.04, 6, C.worn, { bevel: 0.012 });
  m.lathe(0, 0, 0, [[0.95, 0.08, 1], [0.95, 0.19, 1], [0.9, 0.23, 1], [0.8, 0.23, 1], [0.78, 0.32, 1]], 40, C.low, { paintFn: (i) => (i < 2 ? C.skin : i < 3 ? C.shade : C.low) });
  deck(m, C);
  m.part('table', 0, 0.3, 0, () => {
    m.prism([[0.94, -0.42], [0.94, 0.42], [0.42, 0.97], [-0.66, 0.97], [-0.96, 0.68], [-0.96, -0.68], [-0.66, -0.97], [0.42, -0.97]], 0.3, 0.42, C.low, { bevel: 0.03, top: C.shade });
    // The floor under the bundle, and on it the two rails on which it slides out; the rockets come up on both sides of them.
    m.box(0.14, 0.424, 0, 1.44, 0.012, 1.4, C.low, { bevel: 0 });
    for (const s of [-1, 1]) m.box(0.05, 0.455, s * T.across, 1.66, 0.05, 0.07, C.shade, { bevel: 0.012, top: C.skin });
    for (const s of [-1, 1]) {
      // The posts in which it swings, their pins, and the feet of the rams.
      hood(m, [[PX - 0.24, s * 0.78], [PX + 0.3, s * 0.78], [PX + 0.3, s * 0.87], [PX - 0.24, s * 0.87]], [[PX - 0.12, s * 0.79], [PX + 0.12, s * 0.79], [PX + 0.12, s * 0.86], [PX - 0.12, s * 0.86]], 0.42, PY + 0.12, C.skin, C.skin, C.worn);
      m.box(RAM.x, RAM.y - 0.04, s * RAM.z, 0.24, 0.16, 0.2, C.low, { bevel: 0.03, top: C.skin });
    }
    // The hatch through which the rockets come up, with its frame.
    m.box(-0.42, 0.428, 0, 0.42, 0.012, 1.34, tone(C.low, 0.6), { bevel: 0 });
    for (const s of [-1, 1]) m.box(-0.42 + s * 0.23, 0.43, 0, 0.05, 0.04, 1.4, C.skin, { bevel: 0.012 });
  });
  // The rams: thick sleeves that turn in their feet, and bright rods that slide in them.
  m.part('ram', RAM.x, RAM.y, 0, () => { for (const s of [-1, 1]) {
    m.cyl(RAM.x + RAM.sleeve / 2, RAM.y, s * RAM.z, 0.115, RAM.sleeve, 14, C.shade, { axis: 'x', bevel: 0.015, capStart: true });
    for (const x of [0.06, RAM.sleeve - 0.05]) m.cyl(RAM.x + x, RAM.y, s * RAM.z, 0.13, 0.1, 14, C.low, { axis: 'x', bevel: 0.015, capStart: true });
  } }, 'table');
  m.part('rod', RAM.x, RAM.y, 0, () => { for (const s of [-1, 1]) m.cyl(RAM.x + RAM.sleeve / 2 + 0.02, RAM.y, s * RAM.z, 0.078, RAM.sleeve - 0.04, 12, C.rod, { axis: 'x', bevel: 0 }); }, 'ram');
  m.part('bundle', PX, PY, 0, () => {
    for (const [r, y] of ROWS.entries()) for (const z of COLS) {
      const L = REACH[r], end = BACK + L, paint = r === 2 ? C.tube : C.tubeLow, bare = L - T.cut - 0.08;
      m.cyl(BACK + bare / 2, y, z, T.r, bare, 16, paint, { axis: 'x', bevel: 0, cap: false });
      const from = BACK + bare, ring = (back) => T.cut + 0.08 - T.cut + back;
      // From the straight tube to the slanted lip, over it, and into the dark.
      const seg = 16, A = [], B = [];
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = Math.cos(a), d = Math.sin(a); A.push(m.v(from, y + c * T.r, z + d * T.r, 0, c, d, paint)); B.push(m.v(end - T.cut * (0.5 + 0.5 * c) - 0.05, y + c * T.r, z + d * T.r, 0, c, d, paint)); }
      for (let i = 0; i < seg; i++) m.q(A[i], A[i + 1], B[i + 1], B[i]);
      mouth(m, end, y, z, [[T.r + 0.012, ring(0) - 0.03], [T.r + 0.012, 0], [T.bore, 0], [T.bore, 0.5, true]], 16, [C.lip, C.worn, C.hole]);
      m.cyl(BACK + 0.45, y, z, T.bore, 0.02, 12, C.hole, { axis: 'x', bevel: 0 });
      // The nozzle's end.
      m.cyl(BACK - 0.02, y, z, 0.135, 0.05, 12, C.soot, { axis: 'x', r2: 0.11, bevel: 0, capStart: true });
    }
    // The frames: heavy slabs with cut corners, through which the tubes run; behind all is sooty.
    const o = 0.075, edge = (g) => [[TOP + g, -HALF + 0.12], [TOP + g, HALF - 0.12], [TOP - 0.16, HALF + g], [LOW + 0.12, HALF + g], [LOW - g * 0.6, HALF - 0.1], [LOW - g * 0.6, -HALF + 0.1], [LOW + 0.12, -HALF - g], [TOP - 0.16, -HALF - g]];
    frame(m, BACK + 0.04, BACK + 0.34, edge(o), C.shade, C.skin, C.worn);
    frame(m, BACK + 0.66, BACK + 0.8, edge(0.04), C.low, C.skin, C.worn);
    frame(m, BACK + 1.0, BACK + 1.36, edge(o + 0.045), C.skin, C.pale, C.worn);
    // The cheeks: one long sloping plate on each side, from frame to frame, lower toward the mouths.
    const a = BACK + 0.2, b = BACK + 1.02;
    for (const s of [-1, 1]) {
      hood(m, [[a, s * (HALF - 0.12)], [b, s * (HALF - 0.12)], [b, s * (HALF + 0.1)], [a + 0.08, s * (HALF + 0.1)]], [[a + 0.04, s * (HALF - 0.1)], [b, s * (HALF - 0.1)], [b, s * (HALF + 0.05)], [a + 0.14, s * (HALF + 0.05)]], LOW + 0.16, [TOP + 0.1, TOP + 0.09, TOP + 0.01, TOP + 0.03], C.skin, C.pale, C.worn);
      // Lugs for the rams.
      m.box(RAM.grip[0], RAM.grip[1], s * (RAM.z - 0.03), 0.2, 0.18, 0.24, C.low, { bevel: 0.03, bottom: true, top: C.pale });
    }
    // The one flat box of its sensors, and the amber lamp that says ready.
    m.box(BACK + 0.5, TOP + 0.055, -HALF + 0.24, 0.24, 0.07, 0.2, C.shade, { bevel: 0.018, top: C.skin });
    m.box(BACK + 0.615, TOP + 0.066, -HALF + 0.24, 0.022, 0.05, 0.13, C.hole, { bevel: 0 });
    m.cyl(BACK + 0.45, TOP + 0.1, -HALF + 0.24, 0.028, 0.025, 10, C.amber, { bevel: 0.006 });
  }, 'table');
  // The blast plate: thick steel, bent twice, its wings folded forward, burnt where the fire strikes, on ribs.
  m.part('plate', -0.8, 0.42, 0, () => {
    const at = [[-0.76, 0.42], [-0.82, 0.74], [-0.99, 1.02], [-1.26, 1.16]], thick = 0.055, W = 0.62, wing = 0.24, fold = 0.13;
    const side = [-1, -0.72, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.72, 1].map((k) => [k * (W + wing), Math.max(0, Math.abs(k) * (W + wing) - W) * (fold / wing)]), last = side.length - 1;
    // Soot thins out toward the sides and the upper edge, unevenly.
    const paint = (i, k) => { const u = side[k][0] / (W + wing), far = Math.hypot(u * 1.15, i * 0.26) + 0.12 * Math.sin(k * 2.7 + i * 1.9); return mixPaint(C.soot, C.pale, Math.max(0, Math.min(1, (far - 0.55) / 0.62))); };
    const p = (i, k, back) => [at[i][0] + side[k][1] - back, at[i][1] - (k === 0 || k === last ? 0.07 * i / 3 : 0), side[k][0]];
    for (let i = 0; i < 3; i++) {
      const l = Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]), n = [(at[i + 1][1] - at[i][1]) / l, (at[i][0] - at[i + 1][0]) / l];
      for (let k = 0; k < last; k++) {
        const lean = -Math.sign(Math.round((side[k][0] + side[k + 1][0]) * 10)) * (side[k][1] !== side[k + 1][1] ? 0.45 : 0);
        const [a, b, c, d] = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([u, v]) => m.v(...p(u, v, 0), n[0], n[1], lean, paint(u, v)));
        m.q(a, b, c, d);
        m.fan([p(i, k, thick), p(i, k + 1, thick), p(i + 1, k + 1, thick), p(i + 1, k, thick)], C.low);
      }
    }
    // Its upper edge is ground bright; two ribs hold it from behind.
    m.tube(side.map((_, k) => [...p(3, k, thick / 2), 0.034]), 6, C.worn);
    for (const k of [0, last]) m.tube(at.map((_, i) => [...p(i, k, thick / 2), 0.03]), 6, C.skin);
    for (const z of [-0.4, 0.4]) m.fan([[-0.82, 0.42, z], [-1.24, 1.08, z], [-1.02, 0.5, z]], C.low).fan([[-0.82, 0.42, z], [-1.02, 0.5, z], [-1.24, 1.08, z]], C.low);
  }, 'table');
  return new Rig('rocketTubes', m, { cap, tints: 2 });
}

/** Where the twelve lie, in the order in which they are loaded, low row first: the middle of the rocket's tail, which way it points (level), its size and its length against its width. */
export const SEATS = ROWS.flatMap((y, r) => COLS.map((z) => ({ part: 'bundle', at: [BACK + REST + (2 - r) * T.step, y, z], way: [1, 0, 0], size: FAT, long: STRETCH, mouth: [BACK + REACH[r], y, z] })));
/** Radians by which a rocket stands up in the hatch when it comes. */
export const HATCH = 1.05;

/** The rim of a tube that has just fired: it glows for a moment. Points along +x. */
function rim(cap) {
  const m = new Mesher(), hot = glowPaint('#c8641e', 1.1, 1); // orange: red belongs to the eyes of the monsters
  mouth(m, 0.004, 0, 0, [[T.r + 0.02, 0.06], [T.r + 0.02, 0], [T.bore - 0.004, 0], [T.bore - 0.012, 0.12, true]], 16, [hot, hot, hot]);
  return new Rig('rocketRim', m, { cap, cast: false });
}

/** The rocket, pointing along +x, its tail at the origin. */
function rocket(cap) {
  const m = new Mesher(), C = colours();
  m.part('long', 0, 0, 0, () => shell(m, C));
  return new Rig('rocket', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('rockets', { tubes: launcher(cap), rocket: rocket(cap * 24), rim: rim(cap * 4) });
}
/** Tiles by which a shot throws the bundle back in its bed. */
const KICK = 0.11;
const ease = (k) => k * k * (3 - 2 * k);
export function pose(o, s) {
  const r = o.put('tubes', s), worn = 1 + 0.7 * (s.dark ?? 0), k = s.kick || 0, up = ease(Math.max(0, Math.min(1, s.up || 0))), lean = T.raise * up + 0.035 * k, slide = T.slide * ease(s.out || 0) * (1 - up);
  // Where the rams hold the bundle now, seen from their feet.
  const gx = RAM.grip[0] - PX, gy = RAM.grip[1] - PY, c = Math.cos(lean), n = Math.sin(lean);
  const dx = PX + slide + gx * c - gy * n - RAM.x, dy = PY + gx * n + gy * c - RAM.y, far = Math.hypot(dx, dy);
  r.turn('table', 0, s.aim || 0, 0).turn('bundle', 0, 0, lean).move('bundle', slide - KICK * k * Math.cos(lean), -KICK * k * Math.sin(lean), 0);
  r.turn('ram', 0, 0, Math.atan2(dy, dx)).move('rod', Math.max(0, far - RAM.sleeve), 0, 0);
  return r.move('plate', 0, s.plate === false ? -3 : 0, 0).glow(1, s.ready ?? 1).tint(1, worn, worn, worn).done();
}
export function poseRocket(o, s) {
  const r = o.put('rocket', s);
  if (s.long) r.size('long', s.long, 1, 1);
  return r.done();
}
/** `heat` 0-1. */
export function poseRim(o, s) {
  return o.put('rim', s).glow(1, s.heat).done();
}
