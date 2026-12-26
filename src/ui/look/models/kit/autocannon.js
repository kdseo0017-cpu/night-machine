// The autocannon: a rotary gun of six barrels in an angular armoured turret, 2 x 2 on a block of walls (docs/DECISIONS.md,
// 2026-12-26, addenda 47, 49 and 52). Forward is +x; its middle is the middle of the four tiles.
// A low bolted plate of the whole 2 x 2, a slim neck, and on it a small angular house: two housings of flat slopes, and the gun
// hung between them: a long bundle with a pierced clamp at its mouth; behind, the big drum, out of which the rounds run through
// an open trough over the top into the breech. The family is that of the basic turret: dark cast iron for what carries, machined
// steel for what moves, one searchlight, one status light. Brass is seen only where the rounds run. After long fire the front
// half of the barrels glows. In the inner corner of its block, beside the neck, stands the hopper by which an otter loads it.
// Plate, neck and hopper stand still and look `out`; only the house turns.
//   state: { x, y: the wall top, z, aim, out: outward from the block (both as angles from +x toward +z), wake: 0 asleep .. 1 ready,
//            beam: where its searchlight looks, lit: 0..1 the lamp, spin: turns of the barrels so far, since: seconds since the last
//            shot, shot: how many there were, heat: 0..1, slack: 0..1 how far it hangs its head for want of power, dark: 0 by day
//            .. 1 by night, rise: tiles the house stands higher than usual, mode: 'on' | 'nopower', hurt: 0 | 'wreck', fallen: which way lies the broken wall of its block, NaN = none,
//            full: 0..1 how much of its magazine is left; none given = full }
import { clamp01, frac, glowPaint, Mesher, own, Rig, RigSet, shard, slots, smooth, statusLight, TAU, tone } from './kit.js';

/** Matt: rough steel that throws back no light of the sky. */
const matt = (p, r = 0.93, m = 0.04) => ({ ...p, r, m });
/** Worn edges give a little more of what light there is back by night, so that the gun does not sink into the dark (tint 2). */
const dull = (p) => ({ ...p, t: 2 });
function colours() {
  const C = slots('turret'), metal = matt(C.metal), dark = matt(C.dark);
  return {
    // The same iron as the dome of the basic turret. Only the worn edges and what turns in the bundle catch a light.
    skin: own('#8b8b80', 0.95, 0.02), edge: dull(own('#c3c3b9', 0.6, 0.3)), rim: dull(tone(metal, 1.25)), low: own('#5a5b54', 0.95, 0.02), drum: own('#7b7f78', 0.88, 0.08), metal, dark, hole: tone(dark, 0.25), plate: tone(matt(C.frame), 0.72),
    steel: matt(tone(C.metal, 1.3), 0.6, 0.3), pale: C.light, rod: own('#b4b8b8', 0.22, 0.75), sooty: own('#2c2b29', 0.85, 0.1),
    amber: glowPaint('#ffa630', 3, 2), brass: own('#96713a', 0.38, 0.55), tip: own('#5c5f60', 0.35, 0.6), lens: C.lens, status: C.status,
  };
}

/** Steel after long fire: orange, and yellow where it is hottest, never the red of the eyes; dark while it is cold. */
const hot = (k, yellow = 0.4) => ({ c: [k, yellow * k, 0.16 * yellow * k], r: 0.5, m: 0, g: 3, t: 0 });

// ---- shapes

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A flat facet of four corners that faces away from `from`, whichever way round they are given. */
function flat(m, [a, b, c, d], from, p) {
  const n = unit(cross(sub(b, a), sub(d, a))), mid = a.map((v, i) => (v + b[i] + c[i] + d[i]) / 4), k = sub(mid, from);
  if (n[0] * k[0] + n[1] * k[1] + n[2] * k[2] >= 0) m.quad(a, b, c, d, n, p);
  else m.quad(d, c, b, a, n.map((v) => -v), p);
}
/** A casting of flat slopes over a convex outline: rings = [[outline, height], ...] from the foot up; the ridges between the slopes are worn. */
function casting(m, C, rings, roof) {
  const n = rings[0][0].length, mid = [0, 0, 0];
  for (const [x, z] of rings[0][0]) { mid[0] += x / n; mid[2] += z / n; }
  mid[1] = rings[0][1];
  const at = (r, i) => { const [x, z] = rings[r][0][i % n]; return [x, rings[r][1], z]; };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    flat(m, [at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)], mid, rings[r][2] ?? C.skin);
    // The ridge, as a narrow facet that looks out between its two slopes.
    const a = at(r, i), b = at(r + 1, i), along = (p, q, k) => { const d = sub(q, p), l = Math.hypot(...d); return p.map((v, j) => v + (d[j] / l) * k); }, w = 0.022, o = 0.002;
    const lift = (p) => p.map((v, j) => v + (j === 1 ? 0 : (v - mid[j]) * 0.006) + (j === 1 ? o : 0));
    if (!rings[r][2]) flat(m, [along(a, at(r, i + n - 1), w), along(a, at(r, i + 1), w), along(b, at(r + 1, i + 1), w), along(b, at(r + 1, i + n - 1), w)].map(lift), mid, C.edge);
  }
  const top = rings.length - 1, c = m.v(mid[0], rings[top][1], mid[2], 0, 1, 0, roof), rim = rings[top][0].map(([x, z]) => m.v(x, rings[top][1], z, 0, 1, 0, roof));
  let area = 0;
  for (let i = 0; i < n; i++) { const p = rings[top][0][i], q = rings[top][0][(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < n; i++) if (area > 0) m.t(c, rim[(i + 1) % n], rim[i]); else m.t(c, rim[i], rim[(i + 1) % n]);
}
/** An outline drawn in by k on every side. */
const drawn = (poly, k) => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length; return poly.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [cx + ((x - cx) * (l - k)) / l, cz + ((z - cz) * (l - k)) / l]; }); };
const pipe = (m, x0, x1, y, z, r, p, o = {}) => m.cyl((x0 + x1) / 2, y, z, r, x1 - x0, o.seg ?? 14, p, { axis: 'x', bevel: 0, cap: false, ...o });
/** A square of half size a with its corners cut off by k. */
const eight = (a, k) => [[a, -a + k], [a, a - k], [a - k, a], [-a + k, a], [-a, a - k], [-a, -a + k], [-a + k, -a], [a - k, -a]];
/** What stands still: a low steel plate, bolted down, that shows the place it takes, and on it a slim neck of four broad slopes with the ring in which the house turns. */
function base(m, C) {
  const at = FOOT + PLATE * L, a = 0.93 * L;
  m.prism(eight(a, 0.1 * L), FOOT, at, C.low, { bevel: 0.02, top: tone(C.low, 0.8) });
  for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || z) m.cyl(x * a * 0.87, at + 0.012, z * a * 0.87, 0.04, 0.03, 6, C.metal, { bevel: 0.008 });
  casting(m, C, [[eight(0.72, 0.24), at, C.metal], [eight(0.7, 0.24), at + 0.07], [eight(0.52, 0.2), -0.02]], C.low);
  m.cyl(0, 0.04, 0, 0.6, 0.12, 28, C.metal, { bevel: 0.03, top: C.dark });
}
/** The floor of the house, as angular as what stands on it. */
const table = (m, C) => m.prism([[0.5, -0.5], [0.5, 0.5], [0.26, 0.8], [-0.44, 0.84], [-0.7, 0.64], [-0.7, -0.64], [-0.44, -0.84], [0.26, -0.8]], 0.1, 0.2, C.low, { bevel: 0.03, top: C.plate });
/** One round, its tip toward +x: the middle of its case, and how large. */
function round(m, C, x, y, z, r = 0.03, long = 0.2) {
  pipe(m, x - long / 2, x + long / 2, y, z, r, C.brass, { seg: 8, capStart: true });
  pipe(m, x + long / 2, x + long / 2 + long * 0.55, y, z, r * 0.8, C.tip, { seg: 8, r2: r * 0.22 });
}
/** The searchlight about its own middle: a shallow dark bowl, all glass in front, leaning back so that its glass is seen from above. */
const LEAN = 0.95;
const lamp = (m, C, k) => m.at(0, 0, 0, 0, () => {
  m.cyl(0, 0, 0, 0.07 * k, 0.1 * k, 14, C.dark, { axis: 'x', r2: 0.125 * k, bevel: 0.01, top: C.dark, capStart: true });
  m.ball(0.045 * k, 0, 0, 0.03 * k, 0.098 * k, 0.098 * k, C.lens, { seg: 14, rings: 5 });
}, 0, LEAN);

/** A flat eight-sided hatch let into a slope: the slope's four corners drawn in toward its middle and cut off, lifted by a finger. */
function hatch(m, C, face, from, k = 0.7) {
  const mid = [0, 1, 2].map((i) => face.reduce((s, v) => s + v[i], 0) / 4), n = unit(cross(sub(face[1], face[0]), sub(face[3], face[0]))), away = sub(mid, from), s = n[0] * away[0] + n[1] * away[1] + n[2] * away[2] < 0 ? -1 : 1;
  const mix = (a, b, f) => a.map((x, i) => x + (b[i] - x) * f), cut = face.flatMap((v, i) => [mix(v, face[(i + 3) % 4], 0.3), mix(v, face[(i + 1) % 4], 0.3)]);
  const at = (f, h) => cut.map((v) => v.map((x, i) => mid[i] + (x - mid[i]) * f + n[i] * s * h)), [foot, lip] = [at(k, 0.002), at(k - 0.05, 0.02)], top = tone(C.skin, 0.8), c = mid.map((x, i) => x + n[i] * s * 0.02);
  for (let i = 0; i < 8; i++) {
    const q = (i + 1) % 8;
    flat(m, [foot[i], foot[q], lip[q], lip[i]], mid, C.edge);
    if (i % 2 === 0) flat(m, [c, lip[i], lip[q], lip[(i + 2) % 8]], from, top);
  }
}

/**
 * The house is a size smaller than its place: this gun ranks below the thermite gun, the rocket launcher and the railgun
 * (director, 2026-12-26). Everything that turns is drawn in units of the house, SIZE tiles each; the barrels keep their reach.
 */
const SIZE = 0.78, L = 1 / SIZE;
/** In tiles: how high its turntable stands over the wall top (it fires over the small turrets on the wall before it, 0.6 high), and how far ahead of its middle the mouth is: a hand's breadth beyond that wall; how thick the plate is. */
const LIFT = 0.5, REACH = 2.12, PLATE = 0.1;
/** In units of the house: the axis of the bundle, its mouth, the foot of its neck; how thick the bundle is against the house. */
const AXIS = 0.66, MOUTH = REACH * L, FOOT = -LIFT * L, BUNDLE = 0.92 * L;
const N = 6, RING = 0.152 * BUNDLE;
/** Rounds in the trough, and how far apart. */
const PITCH = 0.088, SHOWN = 7;
/** Rounds that lie ready in the hopper; and by quarters of the magazine, how many are left there and in the trough, whose end comes nearer to the breech. */
const SPARE = 4, LEFT = [[0, 0], [0, 3], [1, 5], [2, 7], [4, 7]];
const LAMP = [0.34, 0.86, -0.5];
/** What the fire knows of the body: tiles from its middle, heights above the wall top. */
export const PLAN = { mouth: REACH, up: AXIS * SIZE + LIFT, barrels: N, ring: RING * SIZE, lamp: { ahead: LAMP[0] * SIZE, side: LAMP[2] * SIZE, up: LAMP[1] * SIZE + LIFT }, port: { ahead: -0.3 * SIZE, side: 0.34 * SIZE, up: 0.62 * SIZE + LIFT }, clamp: REACH - 0.16, wide: 0.24 * BUNDLE * SIZE };

/** One of the two housings, s = the side: an outline at the foot, one at the waist where it is widest, one at the shoulders, and a roof. */
function housing(m, C, s) {
  const on = (poly) => poly.map(([x, z]) => [x, z * s]);
  const waist = on([[0.52, 0.32], [0.52, 0.52], [0.26, 0.82], [-0.42, 0.86], [-0.7, 0.64], [-0.7, 0.32]]);
  const roof = on([[0.1, 0.32], [0.1, 0.44], [-0.02, 0.58], [-0.36, 0.6], [-0.5, 0.5], [-0.5, 0.32]]);
  const foot = on([[0.4, 0.32], [0.4, 0.5], [0.2, 0.74], [-0.38, 0.78], [-0.6, 0.6], [-0.6, 0.32]]);
  casting(m, C, [[foot, 0.18, C.low], [waist, 0.46], [roof, 1.02]], C.skin);
  const at = (i) => [[waist[i][0], 0.46, waist[i][1]], [waist[i + 1][0], 0.46, waist[i + 1][1]], [roof[i + 1][0], 1.02, roof[i + 1][1]], [roof[i][0], 1.02, roof[i][1]]], mid = [-0.1, 0.6, 0.4 * s];
  // A large hatch on the flank, and a smaller one on the slope behind it.
  hatch(m, C, at(2), mid, 0.74);
  hatch(m, C, at(3), mid, 0.62);
  // The lid of the roof, with its hinge toward the gun.
  m.box(-0.2, 1.03, s * 0.455, 0.4, 0.03, 0.17, C.low, { bevel: 0.01, top: tone(C.skin, 0.84) });
  for (const x of [-0.32, -0.08]) m.box(x, 1.04, s * 0.355, 0.07, 0.035, 0.04, C.metal, { bevel: 0.01 });
}

/** So many tiles behind the mouth. */
const from = (tiles) => MOUTH - tiles * L;
const Y = AXIS;
/** What turns on the ring: the two housings, the sight, the trunnions. */
function house(m, C) {
  table(m, C);
  // The shaft it turns on, inside the neck: it shows where the house stands higher.
  m.cyl(0, -0.16, 0, 0.44, 0.56, 24, C.metal, { bevel: 0 });
  for (const s of [-1, 1]) housing(m, C, s);
  // The sight: one small box on the right housing, a dark lens, one tiny amber point.
  m.box(-0.02, 1.1, 0.4, 0.2, 0.13, 0.15, C.low, { bevel: 0.022, top: C.skin });
  m.cyl(0.075, 1.11, 0.4, 0.045, 0.03, 12, C.metal, { axis: 'x', bevel: 0, top: C.hole });
  m.box(-0.07, 1.168, 0.44, 0.03, 0.012, 0.03, C.amber, { bevel: 0 });
  // The trunnions on which the gun hangs between them.
  m.cyl(0.02, Y, 0, 0.12, 0.66, 14, C.metal, { axis: 'z', bevel: 0, cap: false });
}
/** Drum, trough, breech and cradle. */
function breech(m, C) {
  // The drum lies along the gun behind the house, and is the counterweight of the long barrels: a plain casing between two worn rims.
  pipe(m, -1.14, -0.34, Y, 0, 0.3, C.drum, { seg: 26, cap: true, capStart: true, top: C.dark });
  for (const x of [-1.125, -0.74, -0.36]) pipe(m, x - 0.026, x + 0.026, Y, 0, 0.318, C.rim, { seg: 26, cap: true, capStart: true });
  // Its back is closed by a lid under a bar.
  pipe(m, -1.18, -1.15, Y, 0, 0.19, C.metal, { seg: 18, capStart: true, top: C.metal });
  m.box(-1.19, Y, 0, 0.03, 0.05, 0.42, C.edge, { bevel: 0.01, bottom: true });
  // The breech, and the cradle that draws in toward the barrels.
  m.box(-0.08, Y - 0.02, 0, 0.5, 0.42, 0.46, C.low, { bevel: 0.03, bottom: true });
  m.prism([[0.12, -0.27], [0.12, 0.27], [0.44, 0.265], [0.64, 0.25], [0.64, -0.25], [0.44, -0.265]], Y - 0.22, Y + 0.25, C.skin, { bevel: 0.05 });
  pipe(m, 0.62, 0.76, Y, 0, 0.285, C.rim, { seg: 20, cap: true, top: C.dark });
  // The motor that turns the bundle, beside the cradle's back.
  pipe(m, 0.16, 0.44, Y + 0.23, 0.15, 0.065, C.metal, { seg: 12, cap: true, capStart: true });
  // The way of the rounds: a dark trough between two rims, from the drum to the hood of the breech.
  m.box(-0.21, Y + 0.245, 0, 0.66, 0.1, 0.36, C.low, { bevel: 0.01 });
  m.plane(-0.21, Y + 0.299, 0, 0.64, 0.3, C.hole);
  for (const s of [-1, 1]) m.box(-0.21, Y + 0.305, s * 0.17, 0.68, 0.06, 0.035, C.edge, { bevel: 0.012 });
  m.box(0.16, Y + 0.285, -0.02, 0.15, 0.15, 0.38, C.skin, { bevel: 0.035 });
  m.box(-0.62, Y + 0.3, 0, 0.13, 0.05, 0.08, C.status, { bevel: 0.018 });
}
/** One round in the trough. */
const belted = (m, C, i) => m.at(-0.53 + i * PITCH, Y + 0.325, 0.05, TAU / 4, () => round(m, C, 0, 0, 0, 0.037, 0.165));
/** The last rounds of a magazine have pale green cases: seen in the trough once no more than a quarter is left. */
const last = (C) => ({ ...C, brass: own('#a3b88c', 0.5, 0.2) });
/** The six barrels and what holds them together. */
function bundle(m, C) {
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU, y = Y + Math.cos(a) * RING, z = Math.sin(a) * RING;
    pipe(m, 0.6, from(0.44), y, z, 0.058 * BUNDLE, i % 2 ? C.steel : tone(C.steel, 0.8), { seg: 10 });
    // Behind the clamp the steel is burnt dark; after long fire this is where it glows.
    pipe(m, from(0.44), from(0.37), y, z, 0.057 * BUNDLE, hot(0.07), { seg: 10 });
    pipe(m, from(0.37), from(0.26), y, z, 0.056 * BUNDLE, hot(0.16), { seg: 10 });
    pipe(m, from(0.26), from(0.05), y, z, 0.055 * BUNDLE, C.sooty, { seg: 10 });
    pipe(m, from(0.05), MOUTH, y, z, 0.055 * BUNDLE, hot(0.12), { seg: 10, cap: true, top: C.hole });
  }
  // Between them it is dark.
  pipe(m, 0.6, from(0.1), Y, 0, 0.09 * BUNDLE, C.hole, { seg: 8, cap: true });
  for (const x of [from(1.03), from(0.68)]) pipe(m, x, x + 0.07, Y, 0, 0.222 * BUNDLE, C.rim, { seg: 24, cap: true, capStart: true, top: C.dark });
  // The clamp at the mouth: a thick sleeve pierced all round, so that the blast can leave it.
  const [c0, c1] = [from(0.29), from(0.03)];
  pipe(m, c0, c1, Y, 0, 0.24 * BUNDLE, C.sooty, { seg: 28, cap: true, capStart: true, top: C.dark });
  for (const x of [c0, c1]) pipe(m, x - 0.016, x + 0.016, Y, 0, 0.247 * BUNDLE, x === c1 ? hot(0.05) : C.rim, { seg: 28, cap: true, capStart: true, top: C.dark });
  for (let i = 0; i < N; i++) for (const [x, off] of [[from(0.215), 0], [from(0.105), 0.5]]) {
    const a = ((i + off) / N) * TAU, o = [0, Math.cos(a), Math.sin(a)], u = [0, -Math.sin(a), Math.cos(a)], q = 0.2425 * BUNDLE, h = 0.043 * BUNDLE;
    const p = (dx, du) => [x + dx, Y + o[1] * q + u[1] * du, o[2] * q + u[2] * du], k = h * 0.42;
    // A round hole, as an eight-sided one: a bright worn rim on which the light runs round, black inside.
    for (const [f, paint, up] of [[1.28, C.rim, 0], [1, C.hole, 0.002]]) for (const c of [[p(-h * f, -k * f), p(-h * f, k * f), p(h * f, k * f), p(h * f, -k * f)], [p(-h * f, k * f), p(-k * f, h * f), p(k * f, h * f), p(h * f, k * f)], [p(-h * f, -k * f), p(-k * f, -h * f), p(k * f, -h * f), p(h * f, -k * f)]]) flat(m, c.map((v) => [v[0], v[1] + o[1] * up, v[2] + o[2] * up]), [x, Y, 0], paint);
  }
}

export function build({ cap = 8 } = {}) {
  const m = new Mesher(), C = colours();
  m.part('plate', 0, 0, 0, () => base(m, C));
  m.part('head', 0, 0, 0, () => house(m, C));
  // The hopper stands still in the inner corner, to the right: an open box in which rounds lie, and a low chute into the ring.
  m.part('hopper', 0, 0, 0, () => m.at(-0.2, FOOT + PLATE * L, 0.2, 0, () => {
    m.box(-0.79, 0.17, 0.79, 0.38, 0.34, 0.38, C.low, { bevel: 0.03, top: C.edge });
    m.plane(-0.79, 0.343, 0.79, 0.3, 0.3, C.hole);
    m.at(-0.5, 0, 0.5, TAU / 8, () => m.box(0, 0.11, 0, 0.5, 0.14, 0.2, C.skin, { bevel: 0.03 }));
    // Its lid, thrown back toward the room.
    m.box(-0.985, 0.36, 0.79, 0.03, 0.16, 0.36, C.skin, { bevel: 0.01 });
  }));
  // What lies in it: the rounds sink away from the edge toward the chute.
  for (let i = 0; i < SPARE; i++) m.part('spare' + i, 0, 0, 0, () => m.at(-0.2, FOOT + PLATE * L, 0.2, 0, () => round(m, C, -0.83, 0.35, 0.69 + i * 0.068, 0.03, 0.17)), 'hopper');
  m.part('gun', 0, Y, 0, () => breech(m, C), 'head');
  m.part('feed', 0, Y, 0, () => {}, 'gun');
  for (let i = 0; i < SHOWN; i++) m.part('round' + i, 0, Y, 0, () => belted(m, C, i), 'feed');
  for (let i = SHOWN - LEFT[1][1]; i < SHOWN; i++) m.part('last' + i, 0, Y, 0, () => belted(m, last(C), i), 'feed');
  m.part('slide', 0, Y, 0, () => {}, 'gun');
  m.part('spin', 0, Y, 0, () => bundle(m, C), 'slide');
  m.part('lamp', ...LAMP, () => m.at(...LAMP, 0, () => lamp(m, C, 0.95)), 'head');
  // The heat creeps back from the clamp over the front half of the barrels: a skin on each that grows out from there.
  m.part('hot', from(0.26), Y, 0, () => {
    const steps = 6, back = 0.84;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TAU, y = Y + Math.cos(a) * RING, z = Math.sin(a) * RING;
      for (let k = 0; k < steps; k++) {
        const x0 = back - ((back - 0.26) * k) / steps, x1 = back - ((back - 0.26) * (k + 1)) / steps, f = (k + 0.6) / steps;
        pipe(m, from(x0), from(x1), y, z, 0.0605 * BUNDLE, hot(0.05 + 0.33 * f ** 1.1, 0.27 + 0.17 * f), { seg: 10 });
      }
    }
  }, 'spin');
  return new RigSet('autocannon', { whole: new Rig('autocannon', m, { cap, glows: 3, tints: 3 }), wreck: new Rig('autocannonWreck', wreck(C), { cap: 2 }) });
}

/**
 * The gun as a piece of goods, before it stands on its walls: `size` = tiles its house is wide, its bundle drawn in as far as it
 * goes. In parts, as they are put together at the workbench: the plate, the house on it, then the gun in the house.
 */
export function piece(m, size) {
  const C = colours(), k = size / 1.8, drawn = 0.7;
  // Its middle is that of its length, from the drum to the mouth.
  const put = (name, fn) => m.part(name, 0, 0, 0, () => m.at(-0.42 * k, -FOOT * k, 0, 0, fn, 0, 0, k));
  put('ring', () => base(m, C));
  put('body', () => house(m, C));
  put('arms', () => { breech(m, C); for (let i = 0; i < SHOWN; i++) belted(m, C, i); m.at(-drawn, 0, 0, 0, () => bundle(m, C)); });
}

/** Shot to pieces: the plate still lies there, the house has slid off its ring and lies on its side, burnt out; the gun has dropped out of it across the plate, its bundle bent. */
function wreck(C) {
  const m = new Mesher(), burnt = (p, k = 0.6) => ({ ...tone(p, k), t: 0, r: 0.96, m: 0 }), B = Object.fromEntries(Object.entries(C).map(([k, p]) => [k, burnt(p)]));
  B.lens = B.status = B.amber = B.hole;
  const at = FOOT + PLATE * L;
  m.prism(eight(0.93 * L, 0.1 * L), FOOT, at, B.low, { bevel: 0.02, top: burnt(C.low, 0.45) });
  casting(m, B, [[eight(0.72, 0.24), at, B.metal], [eight(0.7, 0.24), at + 0.07], [eight(0.56, 0.2), at + 0.3]], B.hole);
  // The half of the house that still holds together, on its side.
  m.at(-0.12, at + 0.02, -0.12, 0.5, () => { table(m, B); housing(m, B, 1); }, 0.34, 0.1);
  // The other housing lies beside it, its open back up.
  m.at(-0.5, at + 0.12, -0.62, 2.3, () => housing(m, B, -1), -0.62, 0, 0.86);
  // Drum and breech, rolled to the rim.
  m.at(-0.1, at + 0.36, 0.5, -0.42, () => {
    pipe(m, -1.02, -0.3, 0, 0, 0.29, B.drum, { seg: 18, cap: true, capStart: true, top: B.hole });
    for (const x of [-1, -0.32]) pipe(m, x - 0.026, x + 0.026, 0, 0, 0.31, B.rim, { seg: 18, cap: true, capStart: true });
    m.box(-0.02, 0, 0, 0.5, 0.4, 0.44, B.low, { bevel: 0.03, bottom: true });
    // Four barrels are left; they hang down toward the ground and part from each other.
    for (const [y, z, up, side, long] of [[0.1, 0.02, -0.12, 0.05, 1.5], [-0.02, 0.12, -0.2, -0.06, 1.34], [-0.05, -0.1, -0.16, 0.14, 1.42], [0.06, -0.08, -0.05, 0.3, 0.7]]) m.at(0.2, y, z, side, () => pipe(m, 0, long, 0, 0, 0.056 * BUNDLE, B.steel, { seg: 8, cap: true, top: B.hole }), 0, up);
    pipe(m, 0.8, 0.88, -0.1, 0, 0.2 * BUNDLE, B.rim, { seg: 16, cap: true, capStart: true, top: B.hole });
  });
  for (const [x, z, k, n] of [[0.72, -0.5, 0.13, 3], [0.5, -0.86, 0.09, 5], [-0.86, 0.82, 0.1, 7]]) shard(m, x, at, z, k, n, B.skin);
  return m;
}

/** Seconds between two shots, for what moves with each: the rounds in the trough. */
const EVERY = 1 / 12;
/** How the gun takes its own fire: tiles it is pushed back on its ring, for how long after the last shot, and how far it trembles. */
const SHAKE = { back: 0.055, tremble: 0.022, until: 0.7 };
/** How a gun without power hangs its head, and how a wreck leans over a gap in its block (radians, tiles down). */
const HANG = 0.13, LEANS = { by: 0.3, down: 0.22 };

export function pose(o, s, t) {
  const at = { x: s.x, y: s.y + LIFT * (s.scale ?? 1), z: s.z, yaw: 0, scale: SIZE * (s.scale ?? 1) }, aim = s.aim ?? 0, out = s.out ?? 0;
  if (s.hurt === 'wreck') {
    // Over a wall that has fallen it has lost its hold: it leans that way.
    const f = s.fallen ?? NaN, gap = !Number.isNaN(f);
    return void o.put('wreck', { ...at, yaw: -out, y: at.y - (gap ? LEANS.down : 0), pitch: gap ? Math.sin(f - out) * LEANS.by : 0, roll: gap ? -Math.cos(f - out) * LEANS.by : 0 }).done();
  }
  const r = o.put('whole', { ...at, pitch: s.pitch, roll: s.roll }), off = s.mode === 'nopower', w = clamp01(s.wake ?? 1), asleep = 1 - smooth(w), since = s.since ?? 1000, slack = clamp01(s.slack ?? (off ? 1 : 0));
  // Its fire pushes the house back on its ring for as long as it lasts, and it trembles.
  const shake = (q) => (frac(Math.sin((s.shot ?? 0) * 78.233 + q * 37.719) * 43758.5453) - 0.5) * 2 * SHAKE.tremble * Math.exp(-since / 0.06);
  const back = SHAKE.back * smooth(clamp01((SHAKE.until - since) / SHAKE.until)) * L, aside = shake(1) * L, c = Math.cos(aim), n = Math.sin(aim);
  const kick = Math.exp(-Math.max(0, since) / 0.05) * (0.7 + 0.6 * frac(Math.sin((s.shot ?? 0) * 12.9898) * 43758.5453));
  r.turn('head', 0, -aim, 0.35 * shake(3)).move('head', -c * back - n * aside, (s.rise ?? 0) * L, -n * back + c * aside).turn('hopper', 0, -out).turn('plate', 0, -out);
  // Asleep it lets its barrels hang a little, and the bundle is drawn in; without power they sink as far as the wall lets them.
  r.turn('gun', 0, 0, 0.012 * kick - Math.max(0.07 * asleep, HANG * slack));
  r.move('slide', -0.05 * kick - 0.16 * asleep);
  r.turn('spin', (s.spin ?? 0) * TAU);
  r.move('feed', PITCH * frac((s.shot ?? 0) + clamp01(since / EVERY)));
  const quarters = Math.ceil(clamp01(s.full ?? 1) * 4), [spare, belt] = LEFT[quarters];
  for (let i = 0; i < SPARE; i++) r.show('spare' + i, i < spare);
  for (let i = 0; i < SHOWN; i++) r.show('round' + i, quarters > 1 && i >= SHOWN - belt);
  for (let i = SHOWN - LEFT[1][1]; i < SHOWN; i++) r.show('last' + i, quarters === 1);
  const glow = clamp01(((s.heat || 0) - 0.16) / 0.6);
  r.size('hot', 0.001 + 0.999 * smooth(glow), glow > 0 ? 1 : 0, glow > 0 ? 1 : 0);
  r.turn('lamp', 0, s.beam === undefined ? 0 : aim - s.beam, 0);
  statusLight(r, s, t);
  const worn = 1 + 0.7 * (s.dark ?? 0);
  r.tint(2, worn, worn, worn).glow(2, off ? 0 : 0.03 + 0.97 * w * w * (s.lit ?? 1)).glow(3, 7.5 * glow ** 1.4).done();
}
export const states = [{ wake: 0, aim: -1.2, out: -1.571 }, { wake: 1, aim: -1.2, out: -1.571 }, { wake: 1, aim: -0.6, out: -1.571, since: 0.03, heat: 1 }, { mode: 'nopower', aim: -1.2, out: -1.571 }, { hurt: 'wreck', out: -1.571 }, { hurt: 'wreck', out: -1.571, fallen: -0.785 }];
