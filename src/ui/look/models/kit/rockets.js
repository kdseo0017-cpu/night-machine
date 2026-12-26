// The multiple rocket launcher, on trial (tools/range/packs/fire.ts), on a block of wall of 2 x 3 tiles, and the rocket it
// throws. Forward is +x, the top of the wall is y = 0, the middle of the ring is the origin.
//   front, 2 x 2: a ring, a turntable, a narrow armoured core, and on its shaft two long pods, left and right, six tubes each,
//                 three rows of two. Between them a dark gap: the core lies lower than they do. Each pod is one heavy thick-walled
//                 mass; its front is cut at a slant, inside a heavy frame, so all six mouths look up even while it lies low. Its
//                 roof stands open over the round backs of the upper two, held by two bands. Behind each a bent plate of
//                 steel throws the fire back and up. All of this turns, all the way round, over the deck.
//   rear,  2 x 1: a low deck in one piece with the ring's base: spare rockets under a half-closed hatch, and the ram that loads.
// To be loaded the pods slide forward, out over the wall, and the rockets come up behind them through hatches in the turntable.
// They are copies of their own: the launcher only says where each lies (`SEATS`).
//   state: { x, y, z, yaw, aim: turn against yaw, up: 0 at rest .. 1 raised, out: 0 drawn in .. 1 slid out to be loaded, kick: [left, right] 0..1,
//            ready: 0..1 its amber lamp, dark: 0 day .. 1 night, plate: false = without the blast plates }
import { glowPaint, Mesher, mixPaint, own, Rig, RigSet, slots, TAU, tone } from './kit.js';

/** Dark gunmetal and dark olive plates, matt; no darker than the railgun. Only edges rubbed bare are bright. Colour, roughness, metalness. */
export const STEEL = {
  hull: ['#606970', 0.8, 0.1], roof: ['#7d868c', 0.76, 0.1], low: ['#454c53', 0.82, 0.1], olive: ['#5d624a', 0.86, 0.04], oliveTop: ['#787d5e', 0.84, 0.04],
  // The pods, two tones: frames and tubes a step darker than the rest, and one plate of dull army olive on the back, darker and greyer than the racks' green.
  frame: ['#666e74', 0.78, 0.12], side: ['#525a60', 0.82, 0.1], drab: ['#686b5a', 0.92, 0.02], drabSide: ['#525547', 0.92, 0.02], seam: ['#2c2e28', 0.95, 0], primer: ['#8d6b60', 0.94, 0],
  worn: ['#a3a9ab', 0.5, 0.35], rod: ['#c3c8ca', 0.32, 0.45], soot: ['#1d1c1b', 0.95, 0.0],
};
function colours() {
  const C = slots('rockets'), steel = Object.fromEntries(Object.entries(STEEL).map(([k, v]) => [k, own(...v)]));
  return {
    ...steel, worn: { ...steel.worn, t: 1 }, rod: { ...steel.rod, t: 1 }, tube: own('#5a6166', 0.62, 0.25), hole: tone(C.dark, 0.06), black: tone(C.dark, 0.3), rubber: own('#1b1c1c', 0.85, 0),
    amber: glowPaint('#ffa630', 2.6, 1),
    // The one colour, muted: the paint of the warheads, and a thin band on each spare rocket.
    head: own('#6e5a30', 0.6, 0.2), band: own('#b08f35', 0.7, 0.05), body: own('#6f736c', 0.6, 0.2), fin: own('#4c504c', 0.6, 0.25), tail: own('#1c1c1d', 0.7, 0.2), tip: own('#b9a878', 0.45, 0.25), spare: own('#565d60', 0.62, 0.25),
  };
}
const eight = (x0, x1, b, k) => [[x1, -b + k], [x1, b - k], [x1 - k, b], [x0 + k, b], [x0, b - k], [x0, -b + k], [x0 + k, -b], [x1 - k, -b]];

/** Tiles: a tube's radius, how far apart they lie, how long the top row is and how much each lower one reaches out, how far the mouths lie behind the lip; how far each pod lies from the middle; where they swing, how they lie at rest and how far they are raised (radians); how far they rise as they turn away from straight ahead, over what stands beside; how far they slide out to be loaded; the rocket's size as it is seen in flight. */
export const TUBES = { r: 0.148, bore: 0.132, across: 0.32, rows: 0.3, long: 2.25, step: 0.02, sunk: 0.1, aside: 0.566, pivot: [-0.12, 1.62, 0], rest: 0.21, raise: 0.63, lift: 0.5, flown: 0.86, calibre: 0.113, slide: 0.7 };
const T = TUBES, [PX, PY] = T.pivot, BACK = PX - 0.72, SIDES = [['left', -1], ['right', 1]];
const COLS = [-0.5, 0.5].map((k) => k * T.across), ROWS = [-1, 0, 1].map((r) => PY + r * T.rows), REACH = [2, 1, 0].map((k) => T.long + k * T.step);
/** Where the plane of the mouths lies at height y: it leans back. */
const LEAN = T.step / T.rows, FACE = (y) => BACK + T.long - (y - ROWS[2]) * LEAN;
/** How far a rocket's tip lies behind the middle of its mouth, and its length against that of a short one. */
const HID = 0.15, FAT = T.calibre / 0.1, SHELL = 1.38;
/** Tiles from the tail of a rocket to its tip, at size 1. */
export const LONG = 0.98;
const REST = 0.05, STRETCH = SHELL / (LONG * FAT), DEEP = T.long - HID - SHELL - REST;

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
/** One rocket, tail at the origin, along +x. */
function shell(m, C, long = 1, seg = 12, fins = true) {
  m.at(0, 0, 0, 0, () => {
    m.lathe(0, 0, 0, [[0, 0.0], [0.062, 0.0, 1], [0.075, 0.05 * long, 1], [0.1, 0.09 * long, 1], [0.1, 0.6 * long, 1]], seg, C.body, { paintFn: (i) => (i < 2 ? C.tail : C.body) });
    m.lathe(0, 0, 0, [[0.1, 0.6, 1], [0.112, 0.62, 1], [0.112, 0.74], [0.092, 0.84], [0.05, 0.93, 1], [0.03, LONG, 1], [0, LONG]].map(([r, y, k]) => [r, y * long, k]), seg, C.head, { paintFn: (i) => (i > 4 ? C.tip : C.head) });
    if (fins) for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.13, 0.11, 0, 0.12, 0.17, 0.016, C.fin, { bevel: 0.004, bottom: true }));
  }, 0, -TAU / 4);
}

/**
 * A body drawn out along x: `edge` = its outline as [height, side], `at` = stations from the back to the front, each
 * { x: a number or by height, in: how far the outline is drawn in, p: paint, or by height and side }. Flat faces; the ends are closed unless `open`.
 */
function drawn(m, edge, at, { open = false, back = null } = {}) {
  const n = edge.length, mid = edge.reduce((q, [y, z]) => [q[0] + y / n, q[1] + z / n], [0, 0]);
  const rows = at.map((s) => edge.map(([y, z]) => {
    const h = Math.sign(y - mid[0]) * Math.min(Math.abs(y - mid[0]), s.in ?? 0), w = Math.sign(z) * Math.min(Math.abs(z), s.in ?? 0), Y = y - h, Z = z - w;
    return [typeof s.x === 'function' ? s.x(Y) : s.x, Y, Z];
  }));
  const hue = (s, q) => (typeof s.p === 'function' ? s.p(q[1], q[2]) : s.p);
  const four = (a, b, c, d, pa, pb, pc, pd) => {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], N = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]], l = Math.hypot(...N) || 1;
    m.q(...[[d, pd], [c, pc], [b, pb], [a, pa]].map(([q, p]) => m.v(...q, N[0] / l, N[1] / l, N[2] / l, p)));
  };
  for (let k = 0; k + 1 < at.length; k++) for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, [A, B] = [rows[k], rows[k + 1]], s = at[k + 1].own ? at[k + 1] : null;
    four(A[i], B[i], B[e], A[e], hue(s ?? at[k], A[i]), hue(s ?? at[k + 1], B[i]), hue(s ?? at[k + 1], B[e]), hue(s ?? at[k], A[e]));
  }
  const lid = (row, s, way) => { for (let i = 0; i < n; i++) { const e = (i + 1) % n, c = [typeof s.x === 'function' ? s.x(mid[0]) : s.x, ...mid], f = way > 0 ? [c, row[i], row[e]] : [c, row[e], row[i]]; m.fan(f, hue(s, f[1])); } };
  lid(rows[0], back ?? at[0], -1);
  if (!open) lid(rows.at(-1), at.at(-1), 1);
}
/** Half the outline of a pod, from the middle of its roof to the middle of its belly: one strong bevel, a steep flank, a belly cut off below; and that of the frame round its mouths. [height, side] */
const TOP = ROWS[2] + T.r + 0.1, LOW = ROWS[0] - T.r - 0.05, WIDE = 0.402;
const HALF = [[TOP, 0.25], [TOP - 0.16, WIDE], [LOW + 0.2, WIDE], [LOW, 0.25]], HEAVY = [[TOP + 0.04, 0.26], [TOP - 0.14, WIDE + 0.028], [LOW + 0.18, WIDE + 0.028], [LOW - 0.03, 0.26]];
const outline = (half) => [...half, ...half.slice().reverse().map(([y, z]) => [y, -z])];
const POD = outline(HALF), FRAME = outline(HEAVY), CORE = outline([[ROWS[2] + 0.02, 0.29], [LOW + 0.16, 0.34], [LOW + 0.06, 0.23]]);

/** The front of the pod: a dark plate that leans back, with six round holes, a rubbed rim on each, and the dark bore behind it. */
function mouths(m, C) {
  const veil = (P, k) => mixPaint(P, C.soot, k);
  const seg = 18, put = (y, z, r, a, back) => { const h = y + Math.cos(a) * r; return [FACE(h) - back, h, z + Math.sin(a) * r]; };
  for (const [r, y] of ROWS.entries()) for (const [k, z] of COLS.entries()) {
    const up = r === 2 ? T.r + 0.012 : T.rows / 2, down = r === 0 ? T.r + 0.03 : T.rows / 2, right = k === 1 ? T.r + 0.02 : T.across / 2, left = k === 0 ? T.r + 0.02 : T.across / 2;
    const corners = [[up, right], [-down, right], [-down, -left], [up, -left]].map(([v, w]) => (Math.atan2(w, v) + TAU) % TAU);
    const turns = [...Array.from({ length: seg }, (_, i) => (i / seg) * TAU), ...corners].sort((p, q) => p - q);
    for (const [i, a] of turns.entries()) {
      const b = i + 1 < turns.length ? turns[i + 1] : turns[0] + TAU, far = (t) => Math.min(Math.cos(t) > 1e-6 ? up / Math.cos(t) : Math.cos(t) < -1e-6 ? -down / Math.cos(t) : 9, Math.sin(t) > 1e-6 ? right / Math.sin(t) : Math.sin(t) < -1e-6 ? -left / Math.sin(t) : 9);
      if (b - a < 1e-4) continue;
      m.fan([put(y, z, far(b), b, 0), put(y, z, T.bore + 0.02, b, 0), put(y, z, T.bore + 0.02, a, 0), put(y, z, far(a), a, 0)], veil(C.side, 0.35));
      // the rim stands out a little and is rubbed; behind it all is black
      m.fan([put(y, z, T.bore + 0.024, b, 0), put(y, z, T.bore + 0.014, b, -0.02), put(y, z, T.bore + 0.014, a, -0.02), put(y, z, T.bore + 0.024, a, 0)], C.roof);
      m.fan([put(y, z, T.bore + 0.014, b, -0.02), put(y, z, T.bore, b, -0.012), put(y, z, T.bore, a, -0.012), put(y, z, T.bore + 0.014, a, -0.02)], C.worn);
      m.fan([put(y, z, T.bore, b, -0.012), put(y, z, T.bore, b, 0.09), put(y, z, T.bore, a, 0.09), put(y, z, T.bore, a, -0.012)], C.black);
      m.fan([put(y, z, T.bore, b, 0.09), put(y, z, T.bore, b, 0.6), put(y, z, T.bore, a, 0.6), put(y, z, T.bore, a, 0.09)], C.hole);
    }
    m.cyl(FACE(y) - 0.62, y, z, T.bore + 0.01, 0.02, 12, C.hole, { axis: 'x', bevel: 0 });
  }
}
/** Tiles from the back of a pod: where its roof stands open, and where the two bands lie over the tubes, and how wide they are; how broad the frame round its mouths is. */
const OPEN = [0.34, 1.0], BANDS = [0.5, 0.82], BAND = 0.11, BROAD = 0.46;
/** The back of one tube of the upper row, seen through the open roof. */
function backs(m, C, z, sooty) {
  const seg = 14, R = T.r - 0.008, at = [OPEN[0] - 0.05, 0.54, 0.74, OPEN[1] + 0.08];
  const v = (u, i) => { const a = ((i / seg) * 2 - 1) * 1.75, n = [Math.cos(a), Math.sin(a)]; return m.v(BACK + u, ROWS[2] + n[0] * R, z + n[1] * R, 0, n[0], n[1], mixPaint(C.hole, sooty(BACK + u, C.tube), Math.max(0, Math.min(1, (n[0] - 0.25) / 0.6)))); };
  for (let k = 0; k + 1 < at.length; k++) for (let i = 0; i < seg; i++) m.q(v(at[k], i + 1), v(at[k + 1], i + 1), v(at[k + 1], i), v(at[k], i));
}
/** Its back from side to side: down one bevel, over the roof, down the other. [height, side] */
const OVER = [[TOP - 0.16, -WIDE], [TOP, -0.25], [TOP, 0.25], [TOP - 0.16, WIDE]], FALL = Math.hypot(0.16, WIDE - 0.25), ROUND = 2 * FALL + 0.5;
const chance = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
/** A flat patch on the back between two places along it and two on the way across it (tiles from the left lower edge); `by` = how far it stands off. */
function patch(m, xs, us, by, P) {
  const mid = (us[0] + us[1] + us[2] + us[3]) / 4, i = mid < FALL ? 0 : mid < FALL + 0.5 ? 1 : 2, from = [0, FALL, FALL + 0.5][i], long = i === 1 ? 0.5 : FALL, [A, B] = [OVER[i], OVER[i + 1]];
  const n = [(B[1] - A[1]) / long, (A[0] - B[0]) / long];
  const at = (x, u) => { const k = Math.max(0, Math.min(1, (u - from) / long)); return [x, A[0] + (B[0] - A[0]) * k + n[0] * by, A[1] + (B[1] - A[1]) * k + n[1] * by]; };
  m.fan([at(xs[3], us[3]), at(xs[2], us[2]), at(xs[1], us[1]), at(xs[0], us[0])], P);
}
const joints = (x0, x1) => [1, 2].map((k) => x0 + ((x1 - x0) * k) / 3);
/** The painted plate on the back: three pieces with two fine joints between them; the paint is gone where hands and rockets rub, along its edges. Before the front frame lies one band of dull red oxide primer. */
function back(m, C, x0, x1, s) {
  const gap = 0.0075, third = (x1 - x0) / 3, cuts = [0, FALL, FALL + 0.5, ROUND];
  for (let k = 0; k < 3; k++) {
    const [a, b] = [x0 + k * third + (k ? gap : 0), x0 + (k + 1) * third - (k < 2 ? gap : 0)];
    // Each piece has faded a little differently; its sides are darker than its top.
    const top = mixPaint(C.drab, C.drabSide, 0.18 * chance(k, s, 1));
    for (let i = 0; i < 3; i++) patch(m, [a, b, b, a], [cuts[i], cuts[i], cuts[i + 1], cuts[i + 1]], 0.008, i === 1 ? top : mixPaint(C.drab, C.drabSide, 0.45));
    // Bare metal: along the two edges of the roof, along the lower edges, and at the joints.
    for (let j = 0; j < 11; j++) {
      const h = (n) => chance(j + 31 * k, s + 2, n), long = 0.025 + 0.16 * h(1) ** 3, x = a + h(2) * (b - a - long), wide = 0.005 + 0.011 * h(3), e = cuts[1 + (j % 2)], side = h(4) > 0.5 ? 1 : -1, low = j % 5 === 4;
      const u0 = low ? (j % 2 ? 0.0 : ROUND) : e, u1 = u0 + (low ? (j % 2 ? 1 : -1) : side) * wide, [p, q] = u0 < u1 ? [u0, u1] : [u1, u0];
      patch(m, [x, x + long, x + long * (0.6 + 0.35 * h(5)), x + long * 0.3 * h(6)], u0 < u1 ? [p, p, q, q] : [p + wide * 0.4 * h(7), p, q, q], 0.011, mixPaint(C.frame, C.worn, 0.1 + 0.45 * h(8)));
    }
    for (let j = 0; j < 3; j++) {
      const h = (n) => chance(j + 57 * k, s + 5, n), x = j % 2 ? a : b, into = (j % 2 ? 1 : -1) * (0.008 + 0.014 * h(1)), u = 0.03 + h(2) * (ROUND - 0.12), w = 0.02 + 0.05 * h(3);
      const [l, g] = into > 0 ? [x, x + into] : [x + into, x];
      if (cuts.some((c) => u < c && u + w > c)) continue;
      patch(m, [l, g, g, l], [u, u + w * 0.2, u + w * 0.8, u + w], 0.011, mixPaint(C.frame, C.worn, 0.05 + 0.3 * h(4)));
    }
  }
  // Laid on by hand and chipped at both edges.
  const [f, t] = [x1 - 0.165, x1 - 0.05];
  for (let i = 0; i < 3; i++) { const n = i === 1 ? 14 : 6, d = (cuts[i + 1] - cuts[i]) / n; for (let j = 0; j < n; j++) {
    const h = (q) => chance(j + 20 * i, s + 9, q), u = cuts[i] + j * d; if (h(1) > 0.93) continue;
    const bite = (q) => (h(q) > 0.72 ? 0.026 * h(q + 3) : 0.003 * h(q + 3));
    patch(m, [f + bite(2), t - bite(3), t - bite(4), f + bite(5)], [u, u, u + d, u + d], 0.013, mixPaint(C.primer, C.drab, 0.04 + 0.12 * h(10)));
    // Here and there it is rubbed off within, down to the olive, or to the metal.
    if (h(12) > 0.8) { const x = f + 0.02 + 0.055 * h(13), v = u + d * (0.1 + 0.4 * h(14)), l = 0.012 + 0.02 * h(15); patch(m, [x, x + l, x + l * 0.8, x + l * 0.1], [v, v + d * 0.08, v + d * 0.4, v + d * 0.3], 0.016, h(16) > 0.6 ? mixPaint(C.frame, C.worn, 0.3) : C.drab); }
  } }
}
/** One pod, its middle at z = 0; `s` = the side that looks outward. */
function pod(m, C, s) {
  const b = 0.028, high = (y) => y > ROWS[1], edge = (y) => (high(y) ? C.worn : C.hull);
  // Soot from behind thins out forward along the roof.
  const sooty = (x, P) => mixPaint(C.soot, P, Math.max(0, Math.min(1, (x - BACK - 0.02) / 0.5)));
  const shade = (y, x) => sooty(x, y > ROWS[2] ? C.frame : y > ROWS[0] ? C.side : C.low);
  const veil = (P, k) => mixPaint(P, C.soot, k);
  const lip = (y) => FACE(y) + T.sunk, neck = (y) => lip(y) - BROAD, shut = BACK + OPEN[1] - 0.02;
  // One dark core, and in it, side by side, the round backs of the upper tubes: dark where they lie against each other.
  drawn(m, CORE, [{ x: BACK + 0.06, p: C.black }, { x: (y) => FACE(y) - 0.61, p: C.black }]);
  m.box(BACK + 0.74, ROWS[2] - 0.01, 0, 0.8, 0.02, 0.62, C.hole, { bevel: 0 });
  for (const z of COLS) backs(m, C, z, sooty);
  // Closed behind; then only its thick sides stand, higher than the tubes.
  const [x0, x1] = [BACK, BACK + OPEN[0]];
  drawn(m, POD, [{ x: x0, in: b, p: C.black }, { x: x0 + b, p: edge, own: true }, { x: x0 + b, p: (y) => shade(y, x0 + b) }, { x: x1 - b, p: (y) => shade(y, x1 - b) }, { x: x1, in: b, p: edge, own: true }, { x: x1, in: b, p: C.black }]);
  for (const w of [-1, 1]) {
    const wall = [[TOP - 0.05, 0.306], [TOP - 0.05, 0.314], ...HALF.slice(1, 3), [LOW, 0.21], [ROWS[2] - 0.05, 0.3]], side = w > 0 ? wall : wall.slice().reverse().map(([y, z]) => [y, -z]);
    drawn(m, side, [{ x: x1 - 0.03, p: (y, z) => (Math.abs(z) < 0.305 ? C.black : shade(y, x1)) }, { x: shut + 0.05, p: (y, z) => (Math.abs(z) < 0.305 ? C.black : shade(y, 1)) }]);
    // The one bevel is rubbed bare along both its edges.
    m.tube([[x1, TOP - 0.05, w * 0.311, 0.012], [shut + 0.03, TOP - 0.05, w * 0.311, 0.012]], 5, C.worn, { cap: false });
    m.tube([[x0 + b, TOP - 0.16, w * WIDE, 0.012], [neck(TOP - 0.16) + 0.03, TOP - 0.16, w * WIDE, 0.012]], 5, C.worn, { cap: false });
  }
  // From there on to its mouths its back is one long plate.
  drawn(m, POD, [{ x: shut, in: b, p: C.black }, { x: shut + b, p: edge, own: true }, { x: shut + b, p: (y) => shade(y, shut) }, { x: shut + 0.07, p: (y) => shade(y, 1) }, { x: shut + 0.07, p: C.drabSide, own: true }, ...joints(shut + 0.05, neck(TOP) + 0.02).flatMap((x) => [-1, 1].flatMap((e) => [C.drabSide, C.seam].map((p, i) => ({ x: x + e * 0.012, p: e < 0 ? p : [C.seam, C.drabSide][i], own: i === 1 })))), { x: (y) => neck(y) + 0.05, p: C.drabSide }]);
  back(m, C, shut + 0.05, neck(TOP) + 0.02, s);
  // Two thick bands of steel clamp the tubes down; they follow their backs.
  for (const u of BANDS) {
    m.box(BACK + u, ROWS[2] + 0.055, 0, BAND, 0.09, 0.6, C.low, { bevel: 0.014, top: C.low });
    for (const z of COLS) m.cyl(BACK + u, ROWS[2], z, T.r + 0.034, BAND, 18, C.side, { axis: 'x', bevel: 0.016, capStart: true });
  }
  // The frame round the mouths: heavier than the body, cut at the same slant before and behind.
  drawn(m, FRAME, [{ x: neck, in: 0.05, p: C.black }, { x: (y) => neck(y) + b, p: edge, own: true }, { x: (y) => neck(y) + b, p: (y) => shade(y, 1) }, { x: (y) => lip(y) - 0.24, p: (y) => shade(y, 1) }, { x: (y) => lip(y) - 0.055, p: (y) => veil(shade(y, 1), 0.42) }, { x: lip, in: 0.055, p: veil(C.worn, 0.3), own: true }, { x: lip, in: 0.055, p: veil(C.frame, 0.45), own: true }, { x: lip, in: 0.1, p: veil(C.frame, 0.5), own: true }, { x: (y) => FACE(y) - 0.015, in: 0.11, p: C.black, own: true }], { open: true });
  // What closes the gap between the holes and the frame.
  const seen = FRAME.flatMap(([y, z], i) => { const [v, w] = FRAME[(i + 1) % FRAME.length]; return Array.from({ length: 5 }, (_, k) => [y + ((v - y) * k) / 5, z + ((w - z) * k) / 5]); }), Y0 = ROWS[0] - T.r - 0.03, Y1 = ROWS[2] + T.r + 0.012, Z = COLS[1] + T.r + 0.02;
  const near = ([y, z]) => [Math.max(Y0, Math.min(Y1, y)), Math.max(-Z, Math.min(Z, z))], on = ([y, z]) => [FACE(y), y, z];
  for (const [i, q] of seen.entries()) { const e = seen[(i + 1) % seen.length]; m.fan([on(q), on(e), on(near(e)), on(near(q))], C.low); }
  mouths(m, C);
  // A flank of its own on the outer side: a skirt with a step, its olive paint rubbed off towards the front and along the bottom.
  const rubbed = (k) => (y) => (y > ROWS[1] + 0.1 ? mixPaint(C.oliveTop, C.roof, k) : y > ROWS[0] + 0.1 ? mixPaint(C.olive, C.hull, k) : mixPaint(C.olive, C.hull, Math.min(1, k + 0.35)));
  drawn(m, outline([[ROWS[1] + 0.17, 0.01], [ROWS[1] + 0.1, 0.028], [ROWS[0] + 0.02, 0.028]]).map(([y, z]) => [y, z + s * WIDE]), [[0.06, 0.5], [0.14, 0.1], [0.6, 0], [0.9, 0.35], [1.1, 0.1], [1.45, 0.7]].map(([u, k]) => ({ x: BACK + u, p: rubbed(k) })));
  // One lifting eye behind.
  m.tube([[-0.06, 0], [-0.055, 0.055], [0, 0.085], [0.055, 0.055], [0.06, 0]].map(([v, h]) => [BACK + 0.1 , TOP + h - 0.005, v * 1.3, 0.016]), 5, C.worn);
  // Behind: the ends of the nozzles in the soot.
  for (const y of ROWS) for (const z of COLS) { m.cyl(BACK - 0.04, y, z, 0.125, 0.09, 12, C.low, { axis: 'x', r2: 0.142, bevel: 0, capStart: true }); m.cyl(BACK - 0.088, y, z, 0.095, 0.008, 12, C.hole, { axis: 'x', bevel: 0, capStart: true }); }
}

function deck(m, C) {
  // Low: whatever turns passes over it. A rim round a pit; all that lies in the pit lies in the dark.
  hood(m, [[-1.96, -0.9], [-1.02, -0.9], [-1.02, 0.9], [-1.96, 0.9]], [[-1.92, -0.86], [-1.06, -0.86], [-1.06, 0.86], [-1.92, 0.86]], 0.08, 0.15, C.low, C.low);
  m.box(-1.49, 0.156, -0.2, 0.84, 0.012, 1.24, C.hole, { bevel: 0 });
  for (const [x, z, sx, sz] of [[-1.93, -0.2, 0.07, 1.36], [-1.05, -0.2, 0.07, 1.36], [-1.49, -0.85, 0.95, 0.07], [-1.49, 0.44, 0.95, 0.07]]) m.box(x, 0.24, z, sx, 0.2, sz, C.hull, { bevel: 0.02, top: C.roof });
  // Spare rockets: dark bodies, half seen, one thin band on each; two cradles hold them.
  for (let i = 0; i < 5; i++) {
    const z = -0.68 + i * 0.235;
    m.cyl(-1.55, 0.225, z, 0.088, 0.62, 12, C.spare, { axis: 'x', bevel: 0.01, capStart: true });
    m.cyl(-1.17, 0.225, z, 0.088, 0.14, 12, C.spare, { axis: 'x', r2: 0.03, bevel: 0 });
    m.cyl(-1.33, 0.225, z, 0.0915, 0.026, 12, C.band, { axis: 'x', bevel: 0 });
  }
  m.box(-1.66, 0.3, -0.2, 0.07, 0.05, 1.22, C.low, { bevel: 0.012, top: C.hull });
  // The hatch: an armoured lid in two leaves, hinged on the left, one of them shut and the other pushed half over it.
  m.box(-1.49, 0.375, -0.6, 0.9, 0.05, 0.5, C.low, { bevel: 0.018, top: C.hull });
  m.box(-1.52, 0.425, -0.42, 0.8, 0.045, 0.42, C.low, { bevel: 0.018, top: C.hull });
  for (const x of [-1.78, -1.52, -1.26]) m.box(x, 0.462, -0.42, 0.045, 0.035, 0.36, C.low, { bevel: 0.01, top: C.hull });
  m.tube([[-1.91, 0.45, -0.205, 0.012], [-1.13, 0.45, -0.205, 0.012]], 5, C.worn);
  for (const x of [-1.74, -1.24]) m.cyl(x, 0.375, -0.86, 0.036, 0.16, 8, C.low, { axis: 'x', bevel: 0.008, capStart: true });
  // The ram that loads: one thick sleeve in two clamps, its bright rod, one hose to the ring.
  m.box(-1.49, 0.156, 0.68, 0.84, 0.012, 0.32, C.black, { bevel: 0 });
  m.cyl(-1.64, 0.31, 0.68, 0.125, 0.56, 16, C.hull, { axis: 'x', bevel: 0.02, capStart: true });
  for (const x of [-1.86, -1.42]) { m.cyl(x, 0.31, 0.68, 0.145, 0.08, 16, C.low, { axis: 'x', bevel: 0.016, capStart: true }); m.box(x, 0.2, 0.68, 0.08, 0.14, 0.34, C.low, { bevel: 0.015 }); }
  m.cyl(-1.2, 0.31, 0.68, 0.072, 0.36, 14, C.rod, { axis: 'x', bevel: 0 });
  m.box(-1.06, 0.29, 0.68, 0.07, 0.24, 0.26, C.low, { bevel: 0.02, top: C.hull });
  m.tube([[-1.8, 0.42, 0.72, 0.026], [-1.72, 0.5, 0.79, 0.026], [-1.4, 0.44, 0.85, 0.026], [-1.05, 0.26, 0.84, 0.026], [-0.86, 0.2, 0.76, 0.026]], 7, C.rubber);
}

function launcher(cap) {
  const m = new Mesher(), C = colours();
  // One slab under both parts.
  m.prism(eight(-1.985, 0.97, 0.97, 0.13), -0.02, 0.1, C.low, { bevel: 0.03, top: C.hull });
  for (const [x, z] of [[0.8, 0.8], [0.8, -0.8]]) m.cyl(x, 0.115, z, 0.05, 0.04, 6, C.worn, { bevel: 0.012 });
  m.lathe(0, 0, 0, [[0.95, 0.08, 1], [0.95, 0.17, 1], [0.9, 0.21, 1], [0.84, 0.21, 1], [0.82, 0.15, 1], [0.74, 0.15, 1], [0.74, 0.32, 1]], 40, C.low, { paintFn: (i) => (i < 2 ? C.hull : i < 3 ? C.roof : C.black) });
  deck(m, C);
  m.part('table', 0, 0.3, 0, () => {
    m.prism([[0.92, -0.42], [0.92, 0.42], [0.5, 0.88], [-0.66, 0.88], [-0.94, 0.62], [-0.94, -0.62], [-0.66, -0.88], [0.5, -0.88]], 0.27, 0.4, C.low, { bevel: 0.03, top: C.hull });
    // Dark under the pods and between them: no light falls there.
    m.box(0.02, 0.404, 0, 1.6, 0.01, 1.62, C.black, { bevel: 0 });
    // The hatches through which the rockets come up, with their frames.
    for (const [, s] of SIDES) for (const u of [-1, 1]) m.box(-0.42 + u * 0.23, 0.415, s * 0.55, 0.05, 0.04, 0.46, C.hull, { bevel: 0.012 });
    // The core: narrow and armoured, lower than the pods; it bears the shaft in two cheeks.
    hood(m, [[-0.86, -0.13], [0.78, -0.13], [0.78, 0.13], [-0.86, 0.13]], [[-0.7, -0.1], [0.5, -0.1], [0.5, 0.1], [-0.7, 0.1]], 0.36, 0.86, C.black, C.low);
    for (const s of [-1, 1]) hood(m, [[PX - 0.34, s * 0.075], [PX + 0.34, s * 0.075], [PX + 0.34, s * 0.125], [PX - 0.34, s * 0.125]], [[PX - 0.13, s * 0.075], [PX + 0.13, s * 0.075], [PX + 0.13, s * 0.12], [PX - 0.13, s * 0.12]], 0.5, PY + 0.06, C.low, C.hull);
    // Its sight: one flat box with a dark window, and the amber lamp that says ready.
    m.box(0.36, 0.93, 0, 0.3, 0.16, 0.18, C.low, { bevel: 0.025, top: C.low });
    m.box(0.512, 0.95, 0, 0.008, 0.08, 0.12, C.hole, { bevel: 0 });
    m.cyl(0.3, 1.015, 0, 0.026, 0.02, 10, C.amber, { bevel: 0.005 });
    // A thick hose from the core to the ring.
    m.tube([[-0.62, 0.84, 0, 0.034], [-0.78, 0.86, 0.01, 0.034], [-0.9, 0.7, 0.03, 0.034], [-0.92, 0.42, 0.04, 0.034]], 7, C.rubber);
  });
  // The column on which the shaft rises; at rest it is sunk in the core.
  m.part('column', PX, PY, 0, () => m.box(PX, PY - 0.42, 0, 0.34, 0.76, 0.14, C.low, { bevel: 0.015 }), 'table');
  // The shaft goes through both cheeks and carries the pods; it turns with them.
  m.part('shaft', PX, PY, 0, () => {
    m.cyl(PX, PY, 0, 0.115, 0.36, 16, C.hull, { axis: 'z', bevel: 0.01 });
    m.box(PX + 0.02, PY + 0.1, 0, 0.16, 0.06, 0.14, C.low, { bevel: 0.015, top: C.low });
  }, 'table');
  for (const [name, s] of SIDES) m.part(name, PX, PY, 0, () => m.at(0, 0, s * T.aside, 0, () => pod(m, C, s)), 'table');
  // A blast plate behind each: thick steel, bent twice, burnt where the fire strikes.
  m.part('plate', -0.85, 0.42, 0, () => { for (const [, s] of SIDES) m.at(0, 0, s * T.aside, 0, () => {
    const at = [[-0.86, 0.5], [-0.95, 0.76], [-1.12, 0.98], [-1.36, 1.1]], thick = 0.055, W = 0.375, side = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((k) => k * W), last = side.length - 1;
    // Soot thins out toward the sides and the upper edge, unevenly.
    const paint = (i, k) => { const far = Math.hypot((side[k] / W) * 0.95, i * 0.27) + 0.12 * Math.sin(k * 2.7 + i * 1.9 + s); return mixPaint(C.soot, C.roof, Math.max(0, Math.min(1, (far - 0.5) / 0.65))); };
    const p = (i, k, back) => [at[i][0] - back, at[i][1] - (k === 0 || k === last ? 0.05 * i / 3 : 0), side[k]];
    for (let i = 0; i < 3; i++) {
      const l = Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]), n = [(at[i + 1][1] - at[i][1]) / l, (at[i][0] - at[i + 1][0]) / l];
      for (let k = 0; k < last; k++) {
        const [a, c, d, e] = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([u, v]) => m.v(...p(u, v, 0), n[0], n[1], 0, paint(u, v)));
        m.q(a, c, d, e);
        m.fan([p(i, k, thick), p(i, k + 1, thick), p(i + 1, k + 1, thick), p(i + 1, k, thick)], C.low);
      }
    }
    // Its upper edge is ground bright; its sides are thick.
    m.tube(side.map((_, k) => [...p(3, k, thick / 2), 0.034]), 6, C.worn);
    for (const k of [0, last]) m.tube(at.map((_, i) => [...p(i, k, thick / 2), 0.034]), 6, C.hull);
  }); }, 'table');
  return new Rig('rocketTubes', m, { cap, tints: 2 });
}

/** Where the twelve lie, in the order in which they are loaded, low row first: the middle of the rocket's tail, which way it points (level), its size and its length against its width. */
export const SEATS = ROWS.flatMap((y, r) => SIDES.flatMap(([part, s]) => COLS.map((c) => [part, s * T.aside + c])).map(([part, z]) => ({ part, at: [BACK + REST + DEEP + (2 - r) * T.step, y, z], way: [1, 0, 0], size: FAT, long: STRETCH, deep: DEEP, mouth: [BACK + REACH[r], y, z] })));
/** Radians by which a rocket stands up in the hatch when it comes. */
export const HATCH = 1.05;

/** The rim of a tube that has just fired: it glows for a moment. Points along +x, leaning back as the mouths do. */
function rim(cap) {
  const m = new Mesher(), hot = glowPaint('#c8641e', 1.1, 1), seg = 16; // orange: red belongs to the eyes of the monsters
  const put = (r, a, back) => [-Math.cos(a) * r * LEAN + back, Math.cos(a) * r, Math.sin(a) * r];
  for (const [r0, b0, r1, b1] of [[T.bore + 0.03, 0.01, T.bore + 0.014, 0.03], [T.bore + 0.014, 0.03, T.bore - 0.004, 0.02], [T.bore - 0.004, 0.02, T.bore - 0.006, -0.12]]) for (let i = 0; i < seg; i++) {
    const [a, b] = [(i / seg) * TAU, ((i + 1) / seg) * TAU];
    m.fan([put(r0, b, b0), put(r1, b, b1), put(r1, a, b1), put(r0, a, b0)], hot);
  }
  return new Rig('rocketRim', m, { cap, cast: false });
}

/** The rocket, pointing along +x, its tail at the origin. */
function rocket(cap) {
  const m = new Mesher(), C = colours();
  m.part('long', 0, 0, 0, () => shell(m, C, 1, 12, false));
  // Its fins lie folded while it is in its tube.
  m.part('fins', 0, 0, 0, () => { for (let i = 0; i < 4; i++) m.at(0, 0, 0, 0, () => m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.13, 0.11, 0, 0.12, 0.17, 0.016, C.fin, { bevel: 0.004, bottom: true })), 0, -TAU / 4); }, 'long');
  return new Rig('rocket', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('rockets', { tubes: launcher(cap), rocket: rocket(cap * 24), rim: rim(cap * 4) });
}
/** Tiles by which a shot throws its pod back in its bed. */
const KICK = 0.1;
const ease = (k) => k * k * (3 - 2 * k);
export function pose(o, s) {
  const r = o.put('tubes', s), worn = 1 + 0.3 * (s.dark ?? 0), up = Math.max(0, Math.min(1.1, s.up || 0)), slide = T.slide * ease(s.out || 0) * Math.max(0, 1 - up), level = T.rest + (T.raise - T.rest) * up;
  const aim = s.aim || 0, high = T.lift * ease(Math.min(1, Math.abs(Math.atan2(Math.sin(aim), Math.cos(aim))) / 0.8));
  r.turn('table', 0, aim, 0).turn('shaft', 0, 0, level).move('shaft', 0, high, 0).move('column', 0, high, 0);
  for (const [i, [name]] of SIDES.entries()) {
    const k = s.kick?.[i] ?? 0, lean = level + 0.03 * k, by = slide - KICK * k;
    r.turn(name, 0, 0, lean).move(name, by * Math.cos(lean), by * Math.sin(lean) + high, 0);
  }
  return r.move('plate', 0, s.plate === false ? -3 : 0, 0).glow(1, s.ready ?? 1).tint(1, worn, worn, worn).done();
}
export function poseRocket(o, s) {
  const r = o.put('rocket', s);
  if (s.long) r.size('long', s.long, 1, 1);
  const out = 0.55 + 0.45 * (s.fins ?? 0);
  r.size('fins', 1, out, out);
  return r.done();
}
/** `heat` 0-1. */
export function poseRim(o, s) {
  return o.put('rim', s).glow(1, s.heat).done();
}
