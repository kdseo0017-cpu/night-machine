// The thermite gun, on trial (tools/range/packs/thermite.ts), 2 x 2 tiles on a block of wall. Forward is +x.
// It throws what it is fed, no shell. High-grade fuel, a gel with metal in it, lies in two low tanks at its sides; copper pipes
// take a charge of it to the crucible in the middle, as in thermite welding: lit there, it is liquid iron a second later.
// One thick lid on a hinge lies on the crucible, and what has boiled over hangs down its side. Pressed gas throws the iron
// out over the wall through a spout like that of a ladle: short, broad, with heavy walls, open at the top, shut by two leaves.
// So whoever looks from above looks into the iron. No barrel, nothing round, nothing packed.
//   state: { x, y, z, yaw, aim: turn against yaw, load: 0..1, since: seconds since it threw or -1, cools: seconds since it last
//            threw, fuel: 0..1 in the tanks, slag: crusts on its lip, now: seconds, for the boiling, dark: 0 day .. 1 night, power: 1, or 0 = dead }
import { clamp01, lerp, Mesher, mixPaint, own, Rig, RigSet, slots, smooth, tone } from './kit.js';

const DOWN = -1.0;
/** Half of the turntable from its middle to each flat side, and the height of its top. */
const TABLE = { half: 0.82, top: 0.28 };
/** The crucible: its middle, half its width at the foot and at the rim, the height of its rim; the lid: half its width, how far up its two steps go. */
const POT = { x: -0.13, foot: 0.5, half: 0.47, in: 0.425, top: 1.2, lid: 0.385, steps: [1.33, 1.43] };
/** The spout from the side: the rear and the front end of its open top, which leans forward; half its width inside and outside; how deep the iron lies in it. */
const MOUTH = { rear: [0.62, 1.4], front: [1.58, 1.1], in: 0.31, wall: 0.375, out: 0.47, deep: 0.17 };
const SLOPE = Math.atan2(MOUTH.rear[1] - MOUTH.front[1], MOUTH.front[0] - MOUTH.rear[0]), LONG = Math.hypot(MOUTH.rear[1] - MOUTH.front[1], MOUTH.front[0] - MOUTH.rear[0]);
/** The leaves of the shutter, along the spout: they leave the lip bare. */
const LEAF = LONG * 0.63, CRUSTS = 6;
/** A tank, on the right (z > 0): its ends along x, its sides, its top; the window in it. */
const TANK = { from: -0.6, to: 0.42, in: 0.56, out: 0.86, top: 0.62, window: { from: -0.36, to: 0.33, z: 0.71, half: 0.09, y: 0.555 } };
/** What the effects know, in tiles from the middle of the gun before it aims, ahead, up and aside: where the lump leaves, the lid of the crucible, the lip, where pressed gas gets out. */
/** Where the throat hangs in its frame, and how it rises, in radians, when the gun looks so far aside that the throat hangs over a neighbour: from where on, where all the way, how much. */
const RISE = { x: 0.3, y: 1.38, from: 0.66, full: 0.9, most: 0.8 };
export const rises = (aim) => RISE.most * smooth(clamp01((Math.abs(Math.atan2(Math.sin(aim), Math.cos(aim))) - RISE.from) / (RISE.full - RISE.from)));
/** Where a spot of the throat is when the gun looks that far aside. */
export function raised([x, y, z], aim) {
  const a = rises(aim), [c, n] = [Math.cos(a), Math.sin(a)], [u, v] = [x - RISE.x, y - RISE.y];
  return [RISE.x + u * c - v * n, RISE.y + u * n + v * c, z];
}
export const PLAN = { mouth: [1.15, 1.2, 0], lid: [POT.x, POT.steps[1], 0], lip: [1.5, 1.04, 0], vent: [-0.75, 0.42, 0.3], crusts: CRUSTS };
/** One shot, in shares of the loading: the level sinks and the pipes jerk, the charge is lit, the shutter opens; and in seconds after it: the shutter falls shut. */
export const SHOT = { sinks: [0.815, 0.85], lit: 0.865, opens: 0.993, shuts: [0.26, 0.36] };
/** Channels of light and colour: the gap round the lid and its cracks, the iron in the spout and its walls, the lip; the fuel, faintly lit from behind; then a colour alone: the rubbed edges, which give a little more back by night. */
const SEAMS = 5, IRON = 6, WALLS = 7, LIP = 8, FUEL = 9, EDGE = 10;
/** At rest, with power: what is left of the last charge glows on in the gap and the cracks, a deep amber, far below the light of a charge that burns. */
const EMBERS = [0.2, 0.082, 0.01];
const hot = (ch, k = 1) => ({ c: [k, k, k], r: 0.55, m: 0, g: ch, t: ch });

/** The colours in which iron cools, as on the ground (fx/iron.ts): 1 = white-hot, below 0.12 dark. */
export function iron(h) {
  const s = (a, b) => smooth(clamp01((h - a) / (b - a)));
  // Its last glow is a dull orange, never red: red belongs to the eyes of the monsters.
  const red = 3.35 * s(0.12, 0.62) * (0.3 + 0.7 * s(0.38, 0.85));
  return [red, Math.max(0.33 * red, 2.8 * s(0.24, 0.92) ** 1.85), 1.6 * s(0.4, 0.98) ** 1.9];
}

function colours() {
  const C = slots('thermobaric');
  return {
    bed: tone(C.frame, 0.85), bedTop: tone(C.metal, 0.4), hole: tone(C.dark, 0.05), ring: own('#2c3135', 0.6, 0.35),
    // Dark gunmetal, of one family with the railgun.
    hull: own('#3e454b', 0.84, 0.12), roof: own('#464d54', 0.82, 0.12), low: own('#32383d', 0.85, 0.12), worn: { ...own('#98a1a6', 0.5, 0.25), t: EDGE }, dull: { ...own('#3a4149', 0.74, 0.2), t: EDGE },
    frame: own('#262b30', 0.7, 0.25), frameTop: own('#3d454c', 0.7, 0.22),
    // Fired clay, grey-brown and worn, blackened by the heat; and iron that ran over and set.
    clay: own('#6f675c', 0.93, 0), clayTop: own('#7d7468', 0.92, 0), burnt: own('#37322d', 0.94, 0), lid: own('#443f39', 0.93, 0.02), lidTop: own('#565049', 0.92, 0.02), slag: own('#17161a', 0.42, 0.35),
    copper: own('#96694a', 0.36, 0.66), copperDark: own('#594232', 0.48, 0.55), cap: own('#7d776a', 0.5, 0.4),
  };
}
const noise = (i, k = 0) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
/** Smooth noise in space, 0..1. */
function cloud(x, y, z) {
  const [i, j, k] = [x, y, z].map(Math.floor), [u, v, w] = [x - i, y - j, z - k].map(smooth), at = (a, b, c) => noise((i + a) * 7 + (j + b) * 131 + (k + c) * 17.3, 1);
  return lerp(lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v), lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
/** What use has done to a spot: clouds of wear, and soot that thickens toward the lip and round the lid. */
function used(P, [x, y, z]) {
  const a = cloud(x * 2.1, y * 2.1 + 9, z * 2.1), b = cloud(x * 6.3 + 5, y * 6.3, z * 6.3), soot = smooth(clamp01((x - 1.0 + 0.5 * (b - 0.5)) / 0.55)) * (Math.abs(z) < 0.5 ? 1 : 0);
  const k = (1 + 0.55 * (a - 0.5) + 0.3 * (b - 0.5)) * (1 - 0.62 * soot);
  return { ...P, c: [P.c[0] * k * (1 + 0.1 * soot), P.c[1] * k, P.c[2] * k * (1 - 0.1 * soot)] };
}
/** A flat plate that looks toward `out`, whichever way its corners run, cut small enough that wear lies on it. */
function plate(m, pts, P, out, fine = 0.3) {
  const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const way = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? pts.slice().reverse() : pts, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), mid = (p, q) => p.map((w, i) => (w + q[i]) / 2);
  // What glows is hotter here and cooler there, without an edge between.
  if (P.g) { const at = (q) => ({ ...P, c: P.c.map((v) => v * (0.62 + 0.76 * cloud(q[0] * 7 + 3, q[1] * 7, q[2] * 7 + 7))) }); for (let i = 1; i + 1 < way.length; i++) m.tri(way[0], way[i], way[i + 1], at(way[0]), at(way[i]), at(way[i + 1])); return; }
  const cutUp = (p, q, r) => {
    const [pq, qr, rp] = [far(p, q), far(q, r), far(r, p)], most = Math.max(pq, qr, rp);
    if (most < fine) return void m.tri(p, q, r, used(P, p), used(P, q), used(P, r));
    if (most === pq) { const d = mid(p, q); cutUp(p, d, r); cutUp(d, q, r); } else if (most === qr) { const d = mid(q, r); cutUp(p, q, d); cutUp(p, d, r); } else { const d = mid(r, p); cutUp(p, q, d); cutUp(d, q, r); }
  };
  for (let i = 1; i + 1 < way.length; i++) cutUp(way[0], way[i], way[i + 1]);
}
/** An edge between two plates: rubbed bare here, still dark there, never one even line. `r` = how thick at most. */
function rubbed(m, C, a, b, r = 0.011) {
  const n = Math.max(2, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.16)), bare = [], pts = [];
  for (let i = 0; i <= n; i++) {
    const p = a.map((v, k) => lerp(v, b[k], i / n)), w = smooth(clamp01((0.6 * cloud(p[0] * 2.6 + 3, p[1] * 2.6, p[2] * 2.6 + 11) + 0.4 * cloud(p[0] * 9, p[1] * 9, p[2] * 9 + 5) - 0.36) * 3.4));
    bare.push(mixPaint(C.dull, C.worn, w));
    pts.push([...p, r * (0.55 + 0.45 * w)]);
  }
  m.tube(pts, 4, C.worn, { cap: false, paintFn: (i) => bare[i] });
}
const eight = (a, b, k, x = 0) => [[x + a, -b + k], [x + a, b - k], [x + a - k, b], [x - a + k, b], [x - a, b - k], [x - a, -b + k], [x - a + k, -b], [x + a - k, -b]];
const even = (h, x = POT.x) => eight(h, h, h * 0.586, x);
const side = (s, line) => line.map(([x, z]) => [x, z * s]);
/** A body with sloping sides between two outlines of as many corners, [x, z] each; its upper edges are rubbed, `r` thick. `y1` = one height, or one for each upper corner. */
function hood(m, C, low, high, y0, y1, P, top, r = 0.011) {
  const n = low.length, cx = low.reduce((q, p) => q + p[0], 0) / n, cz = low.reduce((q, p) => q + p[1], 0) / n, roof = high.map(([x, z], i) => [x, Array.isArray(y1) ? y1[i] : y1, z]);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, A = [low[i][0], y0, low[i][1]], B = [low[e][0], y0, low[e][1]];
    plate(m, [A, B, roof[e], roof[i]], P, [(A[0] + B[0]) / 2 - cx, 0.02, (A[2] + B[2]) / 2 - cz]);
    if (r) rubbed(m, C, roof[i], roof[e], r);
  }
  if (top) plate(m, roof, top, [0, 1, 0]);
}
/** A flat ring between two outlines at one height, facing up; and the inner faces of a well. */
function rim(m, out, inn, y, P) { for (let i = 0; i < out.length; i++) { const e = (i + 1) % out.length; plate(m, [out[i], out[e], inn[e], inn[i]].map(([x, z]) => [x, y, z]), P, [0, 1, 0]); } }
function well(m, line, y0, y1, P) {
  const n = line.length, [cx, cz] = [line.reduce((q, p) => q + p[0], 0) / n, line.reduce((q, p) => q + p[1], 0) / n];
  for (let i = 0; i < n; i++) { const [a, b] = [line[i], line[(i + 1) % n]]; plate(m, [[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], P, [cx - (a[0] + b[0]) / 2, 0, cz - (a[1] + b[1]) / 2]); }
}
/** A plate that stands along x: a convex outline [x, y], from z0 to z1; `top` = the paint of what faces up. */
function slab(m, line, z0, z1, P, top = P) {
  const n = line.length, cx = line.reduce((q, p) => q + p[0], 0) / n, cy = line.reduce((q, p) => q + p[1], 0) / n;
  plate(m, line.map(([x, y]) => [x, y, z1]), P, [0, 0, 1]);
  plate(m, line.map(([x, y]) => [x, y, z0]), P, [0, 0, -1]);
  for (let i = 0; i < n; i++) {
    const [a, b] = [line[i], line[(i + 1) % n]], out = [(b[1] - a[1]), -(b[0] - a[0])], way = out[0] * ((a[0] + b[0]) / 2 - cx) + out[1] * ((a[1] + b[1]) / 2 - cy) < 0 ? -1 : 1, up = (out[1] * way) / (Math.hypot(...out) || 1);
    plate(m, [[...a, z1], [...a, z0], [...b, z0], [...b, z1]], up > 0.4 ? top : P, [out[0] * way, out[1] * way, 0]);
  }
}

function tank(m, C, s, windows) {
  const { from, to, in: a, out: b, top, window: w } = TANK, line = side(s, [[from, a], [to, a], [to, b - 0.13], [to - 0.13, b], [from + 0.2, b], [from, b - 0.2]]), mid = top - 0.1, k = 0.03;
  // It stands on the table with a dark joint under it.
  m.prism(line.map(([x, z]) => [x * 1.015, z * 1.015]), TABLE.top - 0.01, TABLE.top + 0.012, C.hole, { bevel: 0 });
  m.prism(line, TABLE.top, mid, C.low, { bevel: 0.02, top: C.hole });
  const { z, half, y } = w, inn = z - half, out = z + half;
  const bar = (low, high) => hood(m, C, side(s, low), side(s, high), mid - 0.06, top, C.hull, C.roof, 0.008);
  const front = [[w.to, a], [to, a], [to, b - 0.13], [to - 0.13, b], [w.to, b]].filter((p, i) => i !== 3 || to - 0.13 > w.to), frontIn = [[w.to, a + k], [to - k, a + k], [to - k, b - 0.14], [to - 0.14, b - k], [w.to, b - k]].filter((p, i) => i !== 3 || to - 0.13 > w.to);
  const rear = [[from, a], [w.from, a], [w.from, b], [from + 0.2, b], [from, b - 0.2]], rearIn = [[from + k, a + k], [w.from, a + k], [w.from, b - k], [from + 0.21, b - k], [from + k, b - 0.21]];
  if (windows) {
    // The roof is a frame about a narrow sunk window: thick glass, and behind it the fuel.
    bar([[w.from, a], [w.to, a], [w.to, inn], [w.from, inn]], [[w.from, a + k], [w.to, a + k], [w.to, inn], [w.from, inn]]);
    bar([[w.from, out], [w.to, out], [w.to, b], [w.from, b]], [[w.from, out], [w.to, out], [w.to, b - k], [w.from, b - k]]);
    bar(front, frontIn);
    bar(rear, rearIn);
    m.box((w.from + w.to) / 2, y - 0.014, z * s, w.to - w.from, 0.02, 2 * half, C.hole, { bevel: 0 });
    m.part(s < 0 ? 'fuel0' : 'fuel1', w.from, y, z * s, () => {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [lerp(w.from, w.to, i / n), lerp(w.from, w.to, (i + 1) / n)], u = 0.88 + 0.2 * noise(i, s + 2);
        m.plane((x0 + x1) / 2, y, z * s, x1 - x0, 2 * half - 0.024, { c: [u, 0.5 * u, 0.075 * u ** 1.3], r: 0.3, m: 0.12, g: FUEL, t: FUEL });
      }
    }, 'table');
    m.box(lerp(w.from, w.to, 0.4), y + 0.022, z * s, 0.03, 0.03, 2 * half, C.frameTop, { bevel: 0.006 });
  } else {
    // The same tank with a plain lid: one long hatch in a groove.
    bar(line.map(([x, z2]) => [x, z2 * s]), [[from + k, a + k], [to - k, a + k], [to - k, b - 0.14], [to - 0.14, b - k], [from + 0.21, b - k], [from + k, b - 0.21]]);
    m.box((w.from + w.to) / 2, top + 0.001, z * s, w.to - w.from, 0.01, 0.17, C.hole, { bevel: 0 });
    m.box((w.from + w.to) / 2, top + 0.008, z * s, w.to - w.from - 0.03, 0.024, 0.14, C.hull, { bevel: 0.01, top: C.roof });
  }
  // The cap at its rear, where an otter pours it in.
  m.cyl(-0.475, top + 0.012, 0.67 * s, 0.078, 0.03, 8, C.hole, { bevel: 0.004, turn: 0.39 });
  m.cyl(-0.475, top + 0.035, 0.67 * s, 0.062, 0.05, 8, C.cap, { bevel: 0.014, turn: 0.39 });
}
/** Iron that boiled over and set: from the gap over the rim and down the wall, thick and thin, none like another. `a` = where round the crucible, `down` = how far it ran. */
function run(m, C, a, wide, down, k) {
  const R = (h) => { const q = ((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4), t = q > Math.PI / 8 ? q - Math.PI / 4 : q; return h / Math.cos(t); }, c = Math.cos(a), d = Math.sin(a), { x, half, in: inn, top } = POT, pts = [], n = 4 + Math.round(down * 9);
  const spot = (r, y, q, j) => { const bend = 0.05 * (noise(k, j) - 0.5) * j; pts.push([x + c * r - d * bend, y, d * r + c * bend, wide * q]); };
  spot(R(inn) - 0.02, top - 0.03, 0.8, 0);
  spot(R((inn + half) / 2), top + 0.012, 1.15, 1);
  spot(R(half) + 0.03, top - 0.03, 1.0, 1.4);
  for (let j = 0; j <= n; j++) { const u = j / n; spot(R(lerp(half, POT.foot, u * down)) + 0.045, top - 0.08 - down * u, (0.8 + 0.25 * noise(k, j + 9)) * (1 - 0.35 * u) + (j === n ? 0.35 : 0), 2 + j * 0.3); }
  m.tube(pts, 7, C.slag, { flatY: 0.9 });
}
function crucible(m, C) {
  const { x, foot, half, in: r, top, lid, steps } = POT, floor = TABLE.top;
  m.prism(even(foot + 0.05), floor - 0.01, floor + 0.012, C.hole, { bevel: 0 });
  // The foot of the frame, the thick clay wall in it, and the collar that holds it; heavy steel, few parts.
  hood(m, C, even(foot + 0.03), even(foot + 0.01), floor, floor + 0.2, C.low, C.hull, 0.01);
  hood(m, C, even(foot - 0.02), even(half - 0.01), floor + 0.2, top - 0.2, C.clay, null, 0);
  hood(m, C, even(half + 0.035), even(half + 0.03), top - 0.3, top - 0.03, C.hull, null, 0.012);
  hood(m, C, even(half + 0.03), even(half), top - 0.03, top, C.roof, null, 0);
  rim(m, even(half), even(r + 0.018), top, C.burnt);
  rim(m, even(r + 0.018), even(r), top, C.hole);
  well(m, even(r), top - 0.1, top, C.burnt);
  // In the gap round the lid one sees the fire, here more and there less.
  const gap = even(r - 0.001), under = even(lid - 0.03);
  for (let i = 0; i < 8; i++) { const e = (i + 1) % 8; plate(m, [gap[i], gap[e], under[e], under[i]].map(([u, z]) => [u, top - 0.05, z]), hot(1 + (i * 3) % SEAMS, 0.55 + 0.4 * noise(i, 5)), [0, 1, 0]); }
  // The lid, one thick piece in two steps: steel below, blackened clay above.
  hood(m, C, even(lid), even(lid - 0.012), top - 0.06, steps[0] - 0.03, C.low, null, 0.012);
  hood(m, C, even(lid - 0.012), even(lid - 0.05), steps[0] - 0.03, steps[0], C.frameTop, C.frame, 0);
  hood(m, C, even(lid - 0.085), even(lid - 0.15), steps[0], steps[1], C.lid, C.lidTop, 0);
  // Its hinge at the back: two thick knuckles on the frame, and an arm that holds the lid in its middle.
  const back = x - half;
  m.box(back - 0.055, top - 0.1, 0, 0.16, 0.34, 0.48, C.low, { bevel: 0.03, top: C.hull });
  m.cyl(back - 0.05, top + 0.09, 0, 0.066, 0.42, 10, C.frame, { axis: 'z', bevel: 0.012, capStart: true, top: C.worn });
  // Along x: height of its top, half its width, and how thick it is: broad at the hinge, narrower toward its end, over the whole lid.
  const arm = [[back - 0.05, top + 0.165, 0.15, 0.12], [back + 0.15, steps[1] + 0.05, 0.135, 0.12], [x + 0.17, steps[1] + 0.05, 0.095, 0.08], [x + 0.3, steps[0] + 0.045, 0.085, 0.09], [x + lid - 0.01, steps[0] + 0.03, 0.08, 0.1]];
  for (let i = 0; i + 1 < arm.length; i++) {
    const [[x0, y0, w0, t0], [x1, y1, w1, t1]] = [arm[i], arm[i + 1]];
    plate(m, [[x0, y0, -w0], [x0, y0, w0], [x1, y1, w1], [x1, y1, -w1]], C.hull, [0, 1, 0]);
    for (const s of [-1, 1]) { plate(m, [[x0, y0, s * w0], [x1, y1, s * w1], [x1, y1 - t1, s * w1], [x0, y0 - t0, s * w0]], C.low, [0, 0, s]); rubbed(m, C, [x0, y0, s * w0], [x1, y1, s * w1], 0.01); }
  }
  const [ex, ey, ew, et] = arm[arm.length - 1];
  plate(m, [[ex, ey, -ew], [ex, ey, ew], [ex, ey - et, ew], [ex, ey - et, -ew]], C.low, [1, 0, 0]);
  // Two cracks in the clay of the lid.
  const crack = (pts, ch) => pts.slice(1).forEach(([u1, z1, w1], i) => {
    const [u0, z0, w0] = pts[i], l = Math.hypot(u1 - u0, z1 - z0), nx = -(z1 - z0) / l, nz = (u1 - u0) / l, y = steps[1] + 0.003;
    plate(m, [[x + u0 + nx * w0, y, z0 + nz * w0], [x + u1 + nx * w1, y, z1 + nz * w1], [x + u1 - nx * w1, y, z1 - nz * w1], [x + u0 - nx * w0, y, z0 - nz * w0]], hot(ch, 0.8), [0, 1, 0]);
  });
  crack([[0.12, 0.09, 0.005], [0.15, 0.125, 0.009], [0.08, 0.15, 0.007], [0.05, 0.19, 0.008], [-0.02, 0.215, 0.004]], 2);
  crack([[-0.1, -0.13, 0.003], [-0.04, -0.15, 0.007], [-0.03, -0.19, 0.006], [0.03, -0.22, 0.003]], 4);
  // What boiled over: a crust on part of the rim, and runs down its right side and two on the left.
  const crust = (from, to, k) => { const n = 14, pts = []; for (let i = 0; i <= n; i++) { const a = lerp(from, to, i / n), q = ((a % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4), t = q > Math.PI / 8 ? q - Math.PI / 4 : q; pts.push([x + (Math.cos(a) * (half - 0.018 + 0.022 * noise(i, k))) / Math.cos(t), top + 0.004, (Math.sin(a) * (half - 0.018 + 0.022 * noise(i, k))) / Math.cos(t), (0.036 + 0.02 * noise(i, k + 1)) * (i && i < n ? 1 : 0.6)]); } m.tube(pts, 7, C.slag, { flatY: 0.55 }); };
  crust(0.62, 1.95, 3);
  crust(-2.2, -1.55, 8);
  for (const [i, [a, wide, down]] of [[0.72, 0.04, 0.2], [0.95, 0.055, 0.5], [1.2, 0.036, 0.3], [1.5, 0.062, 0.62], [1.78, 0.04, 0.24], [-1.7, 0.045, 0.34], [-2.05, 0.034, 0.16]].entries()) run(m, C, a, wide, down, i + 1);
}
function spout(m, C) {
  const { rear: [rx, ry], front: [fx, fy], in: a, wall: b, out: c, deep } = MOUTH, end = LEAF / LONG;
  const at = (u, d = 0) => [lerp(rx, fx, u) - d * Math.sin(SLOPE), lerp(ry, fy, u) - d * Math.cos(SLOPE)];
  for (const s of [-1, 1]) {
    const z = (p, q) => (s < 0 ? [-q, -p] : [p, q]);
    // The lining of clay, and round it thick steel, a little lower; toward the lip the steel ends and the bare clay goes on.
    slab(m, [[rx, 0.68], [0.9, 0.74], [fx - 0.04, fy - 0.2], [fx + 0.02, fy - 0.07], [fx, fy], [rx, ry - 0.003]], ...z(a, b), C.clay, C.clayTop);
    const steel = [[0.24, 0.5], [0.86, 0.7], [1.36, 0.86], at(0.9, 0.05), at(0.84, 0.012), [rx + 0.02, ry - 0.03], [0.24, ry - 0.12]];
    slab(m, steel, ...z(b, c), C.hull, C.roof);
    rubbed(m, C, [...steel[4], s * c], [...steel[5], s * c], 0.013);
    rubbed(m, C, [...steel[5], s * c], [...steel[6], s * c], 0.011);
    rubbed(m, C, [...steel[4], s * c], [...steel[3], s * c], 0.011);
    // Inside, over the iron, the wall takes its heat.
    plate(m, [at(0.02, deep), at(end, deep), at(end, 0.004), at(0.02, 0.004)].map(([x, y]) => [x, y, s * (a - 0.002)]), hot(WALLS), [0, 0, -s]);
    plate(m, [at(end, deep), at(1, deep - 0.05), at(1, 0.03), at(end, 0.05)].map(([x, y]) => [x, y, s * (a - 0.002)]), hot(LIP, 0.6), [0, 0, -s]);
  }
  // Roof and floor.
  slab(m, [[0.24, 0.8], [rx + 0.02, 1.0], at(0.03, 0), [rx, ry], [0.24, ry - 0.02]], -c, c, C.hull, C.roof);
  rubbed(m, C, [rx, ry, -c], [rx, ry, c], 0.013);
  // A heavy strap over its root, bolted down.
  slab(m, [[0.36, ry - 0.03], [0.36, ry + 0.022], [0.375, ry + 0.034], [0.505, ry + 0.034], [0.52, ry + 0.022], [0.52, ry - 0.03]], -c - 0.035, c + 0.035, C.low, C.hull);
  for (const e of [0.37, 0.51]) rubbed(m, C, [e, ry + 0.03, -c - 0.03], [e, ry + 0.03, c + 0.03], 0.009);
  for (const s of [-1, 1]) m.cyl(0.44, ry + 0.045, s * (c - 0.06), 0.036, 0.03, 6, C.dull, { bevel: 0.008 });
  slab(m, [[0.6, 0.58], [0.9, 0.7], [fx - 0.06, fy - 0.24], at(0.97, deep + 0.02), [0.6, 0.85]], -b, b, C.low, C.clay);
  // The lip: the bare floor of the spout in front of the leaves, bent down over its end, scorched black; it glows for a while after each throw.
  const lip = [at(end - 0.02, deep - 0.03), at(0.8, deep - 0.045), at(0.95, deep - 0.05), [fx + 0.05, fy - 0.15], [fx + 0.055, fy - 0.22]];
  for (let i = 0; i + 1 < lip.length; i++) for (let j = 0; j < 4; j++) { const [z0, z1] = [-a + (a * j) / 2, -a + (a * (j + 1)) / 2]; plate(m, [[...lip[i], z0], [...lip[i + 1], z0], [...lip[i + 1], z1], [...lip[i], z1]], hot(LIP), [0.5, 1, 0]); }
  // Old slag along its end, thick and thin.
  m.tube(Array.from({ length: 15 }, (_, i) => [fx + 0.035 + 0.02 * noise(i, 41), fy - 0.18 + 0.012 * noise(i, 42), lerp(-b + 0.03, b - 0.03, i / 14), 0.026 + 0.022 * noise(i, 43)]), 7, C.slag, { flatY: 0.8 });
  // The iron, white, and uneven: brighter where it wells up, with no pattern in it.
  const n = 5, k = 4, jog = (i, j, q) => noise(i * 7 + j * 3, q + 20) - 0.5;
  const spot = (i, j) => [...at(0.02 + ((end - 0.02) * (i + (i % n ? jog(i, j, 1) * 0.9 : 0))) / n, deep), -a + (2 * a * (j + (j % k ? jog(i, j, 2) * 0.9 : 0))) / k];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) plate(m, [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)], hot(IRON), [0, 1, 0]);
}

function gun(cap, windows) {
  const m = new Mesher(), C = colours();
  // The base on the wall, and between it and the turntable a dark gap.
  m.prism(eight(0.955, 0.955, 0.3), DOWN, 0.07, C.bed, { bevel: 0.05, top: C.bedTop });
  m.lathe(0, 0, 0, [[0.945, 0.065, 1], [0.945, 0.12, 1], [0.925, 0.14, 1], [0.895, 0.14, 1], [0.88, 0.12, 1], [0.88, 0.03, 1], [0.5, 0.03]], 48, C.ring, { paintFn: (i) => (i < 1 ? C.ring : i < 3 ? C.frameTop : i < 4 ? C.ring : C.hole) });
  m.part('table', 0, 0, 0, () => {
    const h = TABLE.half, cut = 0.36;
    m.prism(eight(h - 0.06, h - 0.06, cut), 0.05, 0.17, C.hole, { bevel: 0 });
    hood(m, C, eight(h, h, cut), eight(h - 0.03, h - 0.03, cut - 0.01), 0.16, TABLE.top, C.low, C.low, 0.009);
    for (const s of [-1, 1]) tank(m, C, s, windows);
    // The receiver of the pressed gas across the back, low and plain.
    hood(m, C, [[-0.8, -0.38], [-0.62, -0.42], [-0.62, 0.42], [-0.8, 0.38]], [[-0.765, -0.33], [-0.62, -0.38], [-0.62, 0.38], [-0.765, 0.33]], 0.24, [0.5, 0.62, 0.62, 0.5], C.hull, C.roof, 0.01);
    crucible(m, C);
    // One strong arm at each side carries the throat, and goes up with it.
    m.part('arms', 0.5, TABLE.top, 0, () => {
      for (const s of [-1, 1]) slab(m, [[0.42, TABLE.top], [0.78, TABLE.top], [1.0, 0.78], [0.96, 0.94], [0.7, 0.98], [0.5, 0.8]], ...(s < 0 ? [-MOUTH.out - 0.07, -MOUTH.out] : [MOUTH.out, MOUTH.out + 0.07]), C.low, C.hull);
    }, 'table');
  });
  m.part('throat', RISE.x, RISE.y, 0, () => {
    spout(m, C);
    // Crusts of slag, frozen on the lip and on what lies under it: one more with each throw.
    const spots = [[1.5, 0.985, 0.2, 0.085], [1.38, 1.02, -0.24, 0.075], [1.6, 0.94, -0.08, 0.075], [1.3, 1.185, 0.4, 0.06], [1.54, 1.1, -0.36, 0.06], [1.4, 1.0, 0.05, 0.07]];
    spots.forEach(([x, y, z, r], i) => m.part(`crust${i}`, x, y, z, () => {
      for (let k = 0; k < 3; k++) m.ball(x + r * 1.1 * (noise(i, k + 50) - 0.5), y - 0.004 * k, z + r * 1.8 * (noise(i, k + 60) - 0.5), r * (0.6 + 0.5 * noise(i, k + 70)), r * (0.24 + 0.16 * noise(i, k + 80)), r * (0.55 + 0.6 * noise(i, k + 90)), C.slag, { seg: 7, rings: 4 });
    }, 'throat'));
  }, 'table');
  // The pipes: straight from each tank into the wall of the crucible.
  m.part('pipes', 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      const way = [[-0.46, 0.4, 0.6], [-0.44, 0.7, 0.58], [-0.43, 0.79, 0.55], [-0.41, 0.82, 0.48], [-0.34, 0.82, 0.3]];
      m.tube(way.map(([x, y, z]) => [x, y, z * s, 0.055]), 10, C.copper);
      m.cyl(-0.45, 0.63, 0.585 * s, 0.078, 0.035, 8, C.copperDark, { bevel: 0.01, turn: 0.39 });
    }
  }, 'table');
  // The shutter lies on the spout. It is made level here; the pose lays it down.
  const [rx, ry] = MOUTH.rear, wide = MOUTH.wall - 0.012;
  m.part('mouth', rx, ry, 0, () => {}, 'throat');
  for (const s of [-1, 1]) m.part(s < 0 ? 'leaf0' : 'leaf1', rx, ry + 0.02, s * wide, () => {
    const x0 = rx + 0.025, x1 = rx + LEAF, z = (q) => s * q, line = (e, i) => [[x0 + e, z(0.006 + i)], [x1 - e, z(0.006 + i)], [x1 - e, z(wide - e)], [x0 + e, z(wide - e)]];
    // Thick, in two steps; where the leaves meet it is rubbed bright, and clay lines them on the inside.
    hood(m, C, line(0, 0), line(0.01, 0), ry - 0.004, ry + 0.04, C.low, C.low, 0.009);
    hood(m, C, line(0.045, 0.03), line(0.075, 0.05), ry + 0.04, ry + 0.075, C.hull, C.roof, 0.009);
    m.box((x0 + x1) / 2, ry - 0.006, z(wide / 2), LEAF - 0.06, 0.012, wide - 0.06, hot(WALLS, 0.35), { bevel: 0, bottom: true });
  }, 'mouth');
  return new Rig('thermiteGun', m, { cap, glows: FUEL, tints: EDGE + 1 });
}
/** The lump in the air: liquid iron of no even shape, with a skin that sets on it in patches: there it is orange, and dark in their middle. */
function lump(cap) {
  const m = new Mesher(), seg = 24, rings = 16, wob = (a, b) => 1 + 0.2 * Math.sin(b) * Math.sin(2 * a + 1.3 + 2 * b) + 0.13 * Math.sin(b) * Math.cos(3 * a - 4 * b), white = iron(1), rows = [];
  for (let j = 0; j <= rings; j++) {
    const b = (j / rings) * Math.PI;
    rows.push(Array.from({ length: seg + 1 }, (_, i) => {
      const a = (i / seg) * Math.PI * 2, r = 0.2 * wob(a, b), [x, y, z] = [Math.cos(b), Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a)];
      const n = Math.sin(5.1 * x + 3.7 * z + 0.6) * Math.sin(4.3 * y - 2.9 * x + 1.1) + 0.6 * Math.sin(9.7 * z + 5.3 * x) * Math.sin(8.1 * y + 6.7 * z + 2), h = 1 - 0.68 * smooth(clamp01((n + 0.05) / 0.55)), c = iron(h).map((v, k) => v / white[k]);
      return m.v(x * r * 1.3, y * r, z * r, x, y, z, { ...hot(1), c });
    }));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) m.q(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]);
  return new Rig('thermiteLump', m, { cap, glows: 1, tints: 2 });
}

/** `windows` = whether the tanks show what is in them. */
export function build({ cap = 4, windows = true } = {}) {
  const set = new RigSet('thermite', { gun: gun(cap, windows), lump: lump(cap * 2) });
  set.windows = windows;
  return set;
}

/** What the table takes of it: it is pushed back and down, swings once, and stands. */
const jarred = (since) => Math.exp(-since * 6.5) * Math.cos(since * 19);
/** Uneven, each seam in a time of its own. */
const boils = (i, t) => 0.5 + 0.28 * Math.sin(t * (7.1 + 1.7 * i) + i * 2.4) + 0.22 * Math.sin(t * (15.3 - 1.9 * i) + i * 4.1);
/** 0..1: how far the charge has burnt up: slowly at first, then all of it. */
export const burning = (load) => clamp01((load - SHOT.lit) / (1 - SHOT.lit));
export function pose(o, s) {
  const r = o.put('gun', s), { load, since, now = 0, cools = 99, fuel = 1, slag = 0, dark = 0, power = 1 } = s, aim = s.aim || 0, gone = since >= 0;
  const j = gone ? jarred(since) : 0, lit = gone ? 0 : burning(load);
  // While it boils the whole machine trembles a little; then the blow.
  const shake = 0.0035 * lit ** 2;
  r.turn('table', 0, aim, 0.04 * j).move('table', -0.075 * j * Math.cos(aim) + shake * Math.sin(now * 83), -0.022 * Math.max(0, j), 0.075 * j * Math.sin(aim) + shake * Math.sin(now * 97 + 1));
  r.turn('throat', 0, 0, rises(aim)).turn('arms', 0, 0, 0.8 * rises(aim));
  // One jerk as the charge runs through them.
  const [a, b] = SHOT.sinks, jerk = gone ? 0 : clamp01((load - a) / 0.006) * Math.exp(-Math.max(0, load - a) * 95) * Math.cos(Math.max(0, load - a) * 330);
  r.move('pipes', 0, 0.035 * jerk, 0);
  if (o.windows) for (const k of ['fuel0', 'fuel1']) r.size(k, Math.max(0.001, fuel), 1, 1);
  const open = gone ? 1 - smooth(clamp01((since - SHOT.shuts[0]) / (SHOT.shuts[1] - SHOT.shuts[0]))) : clamp01((load - SHOT.opens) / (1 - SHOT.opens)) ** 0.7;
  // The leaves fall shut and jump once.
  const after = since - SHOT.shuts[1], jump = after > 0 ? 0.09 * Math.exp(-after * 16) * Math.abs(Math.sin(after * 24)) : 0;
  r.turn('mouth', 0, 0, -SLOPE).turn('leaf0', -1.95 * open - jump).turn('leaf1', 1.95 * open + jump);
  for (let i = 0; i < CRUSTS; i++) r.show(`crust${i}`, i < slag);
  // Heat, each in the colours of cooling iron: what leaks from the lid, the iron, the walls of the throat, the lip.
  for (let i = 1; i <= SEAMS; i++) {
    const h = lit > 0 ? 0.24 + 0.76 * lit ** 0.8 * (0.72 + 0.28 * lit) - 0.3 * (1 - boils(i, now)) * (1 - 0.6 * lit) - 0.03 * i * (1 - lit) : 0;
    const hotter = iron(Math.max(h, 0.9 * Math.exp(-cools / 1.1)));
    r.glow(i, 1).tint(i, ...EMBERS.map((v, k) => Math.max(v * power * (0.9 + 0.2 * boils(i, now * 0.12)), hotter[k])));
  }
  const full = gone ? Math.exp(-Math.max(0, since - 0.05) / 0.5) : lit;
  r.glow(IRON, 0.8).tint(IRON, ...iron(full)).glow(WALLS, 0.4).tint(WALLS, ...iron(Math.max(0.86 * full, 0.8 * Math.exp(-cools / 2))));
  r.glow(LIP, 0.95).tint(LIP, ...iron(Math.max(0.94 * Math.exp(-cools / 5.4), 0.2 * lit ** 3)));
  // By day the sun is on it, by night a weak light behind the glass is enough.
  r.glow(FUEL, 1).tint(FUEL, ...Array(3).fill(0.5 * lerp(1, 0.4, dark) * lerp(0.35, 1, power)));
  // At rest by night a faint cold light is left on the rubbed edges.
  r.tint(EDGE, 1 + 0.6 * dark, 1 + 0.85 * dark, 1 + 1.2 * dark);
  return r.done();
}
/** `heat` 0..1; `long` = how far it is drawn out along its way. */
export function poseLump(o, s) {
  const r = o.put('lump', s), { heat = 1, long = 1, spin = 0 } = s, w = 1 / Math.sqrt(long);
  return r.size('base', long, w * (1 + 0.1 * Math.sin(spin * 2.3)), w * (1 - 0.1 * Math.sin(spin * 2.3))).glow(1, 0.45).tint(1, ...iron(heat)).done();
}
