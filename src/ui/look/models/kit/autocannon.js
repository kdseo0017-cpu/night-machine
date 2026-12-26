// The autocannon (tools/range/packs/autocannon.ts), on trial: a rotary gun of six barrels in an angular armoured turret, 2 x 2 on a
// block of wall (docs/DECISIONS.md, 2026-12-26, addendum 47). Forward is +x; its middle is the middle of the four tiles.
// Two tall housings of flat slopes, and the gun hung between them: a short stout bundle with a pierced clamp at its mouth;
// behind, the big drum, out of which the rounds run through an open trough over the top into the breech. The family is that of
// the basic turret: the iron ring in which it turns, dark cast iron for what carries, machined steel for what moves, one
// searchlight, one status light. Brass is seen only where the rounds run. The barrels glow dully after long fire, nothing else.
// In the inner corner of its block of wall, beside the turning ring, stands the hopper by which an otter loads it.
//   state: { x, y: the wall top, z, out: outward, aim, wake: 0 asleep .. 1 ready, beam: where its searchlight looks, lit: 0..1 the lamp, spin: turns of the
//            barrels, kick: 0..1 how far the gun is pushed back, fed: rounds fed so far, heat: 0..1 }
import { clamp01, glowPaint, Mesher, own, Rig, RigSet, slots, smooth, statusLight, TAU, tone } from './kit.js';

function colours() {
  const C = slots('turret');
  return {
    // The same iron as the dome of the basic turret, its worn edges, and what lies in shade.
    skin: own('#8b8b80', 0.66, 0.15), edge: tone(C.metal, 1.75), low: own('#5a5b54', 0.68, 0.2), drum: own('#878b84', 0.42, 0.45), metal: C.metal, dark: C.dark, hole: tone(C.dark, 0.25), plate: tone(C.frame, 0.72),
    steel: tone(C.metal, 1.3), pale: C.light, rod: own('#b4b8b8', 0.22, 0.75), sooty: own('#2c2b29', 0.7, 0.3),
    amber: glowPaint('#ffa630', 3, 2), brass: own('#96713a', 0.38, 0.55), tip: own('#5c5f60', 0.35, 0.6), lens: C.lens, status: C.status,
  };
}

/** Steel after long fire: a dull red, dark while it is cold; the same as on the basic turret (turret.js). */
const hot = (k) => ({ c: [k, 0.14 * k, 0.02 * k], r: 0.5, m: 0, g: 3, t: 0 });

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
    const a = at(r, i), b = at(r + 1, i), along = (p, q, k) => { const d = sub(q, p), l = Math.hypot(...d); return p.map((v, j) => v + (d[j] / l) * k); }, w = 0.024, o = 0.002;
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
/** The iron ring in which it turns, as the basic turret has it. It stands still. */
const ring = (m, C) => m.lathe(0, 0, 0, [[0.95, 0], [0.95, 0.1, 1], [0.91, 0.15, 1], [0.85, 0.15, 1], [0.82, 0.1, 1], [0, 0.1]], 40, C.metal, { paintFn: (i) => (i > 2 ? C.dark : C.metal) });
const table = (m, C) => m.cyl(0, 0.15, 0, 0.8, 0.1, 36, C.low, { bevel: 0.03, top: C.plate });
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

/** Tiles, before it aims: the axis of the bundle, its mouth, how many barrels and how far from the axis. */
const AXIS = 0.66, MOUTH = 2.1, N = 6, RING = 0.152;
/** It stands behind the outer wall and fires over the small turrets on it (0.6 high): so far its turntable is raised above the wall top. */
export const LIFT = 0.36;
/** Rounds in the trough, and how far apart. */
const PITCH = 0.088, SHOWN = 7;
const LAMP = [0.34, 0.86, -0.5];
/** What the fire knows of the body: tiles from its middle, heights above the wall top. */
export const BODY = { mouth: MOUTH, up: AXIS + LIFT, barrels: N, ring: RING, lamp: [LAMP[0], LAMP[1] + LIFT, LAMP[2]], port: { ahead: -0.3, side: 0.34, up: 0.62 + LIFT }, clamp: MOUTH - 0.16, wide: 0.24 };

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

export function build({ cap = 8 } = {}) {
  const m = new Mesher(), C = colours(), Y = AXIS;
  // The barbette: a plain round wall of armour that carries the ring, on a worn foot.
  m.cyl(0, -LIFT / 2, 0, 0.9, LIFT, 32, C.low, { bevel: 0.02, top: C.low });
  m.cyl(0, 0.05 - LIFT, 0, 0.965, 0.1, 32, C.metal, { bevel: 0.03, top: C.metal });
  ring(m, C);
  m.part('head', 0, 0, 0, () => {
    table(m, C);
    for (const s of [-1, 1]) housing(m, C, s);
    // The sight: one small box on the right housing, a dark lens, one tiny amber point.
    m.box(-0.02, 1.1, 0.4, 0.2, 0.13, 0.15, C.low, { bevel: 0.022, top: C.skin });
    m.cyl(0.075, 1.11, 0.4, 0.045, 0.03, 12, C.metal, { axis: 'x', bevel: 0, top: C.hole });
    m.box(-0.07, 1.168, 0.44, 0.03, 0.012, 0.03, C.amber, { bevel: 0 });
    // The trunnions on which the gun hangs between them.
    m.cyl(0.02, Y, 0, 0.12, 0.66, 14, C.metal, { axis: 'z', bevel: 0, cap: false });
  });
  // The hopper stands still in the inner corner, to the right: an open box in which rounds lie, and a low chute into the ring.
  m.part('hopper', 0, 0, 0, () => m.at(0, -LIFT, 0, 0, () => {
    m.box(-0.79, 0.17, 0.79, 0.38, 0.34, 0.38, C.low, { bevel: 0.03, top: C.edge });
    m.plane(-0.79, 0.343, 0.79, 0.3, 0.3, C.hole);
    for (let i = 0; i < 4; i++) round(m, C, -0.83, 0.35, 0.69 + i * 0.068, 0.03, 0.17);
    m.at(-0.62, 0, 0.62, TAU / 8, () => m.box(0, 0.14, 0, 0.3, 0.2, 0.2, C.skin, { bevel: 0.03 }));
    // Its lid, thrown back toward the room.
    m.box(-0.985, 0.36, 0.79, 0.03, 0.16, 0.36, C.skin, { bevel: 0.01 });
  }));
  m.part('gun', 0, Y, 0, () => {
    // The drum lies along the gun: a wide smooth casing between two worn rims.
    pipe(m, -0.9, -0.34, Y, 0, 0.275, C.drum, { seg: 26, cap: true, capStart: true, top: C.dark });
    for (const x of [-0.885, -0.36]) pipe(m, x - 0.028, x + 0.028, Y, 0, 0.293, C.edge, { seg: 26, cap: true, capStart: true });
    // Its back is closed by a lid under a bar.
    pipe(m, -0.945, -0.91, Y, 0, 0.17, C.metal, { seg: 18, capStart: true, top: C.metal });
    m.box(-0.955, Y, 0, 0.03, 0.05, 0.4, C.edge, { bevel: 0.01, bottom: true });
    // The breech, and the cradle that draws in toward the barrels.
    m.box(-0.08, Y - 0.02, 0, 0.5, 0.42, 0.46, C.low, { bevel: 0.03, bottom: true });
    m.prism([[0.12, -0.27], [0.12, 0.27], [0.44, 0.265], [0.64, 0.225], [0.64, -0.225], [0.44, -0.265]], Y - 0.22, Y + 0.25, C.skin, { bevel: 0.05 });
    pipe(m, 0.62, 0.74, Y, 0, 0.245, C.metal, { seg: 20, cap: true, top: C.dark });
    // The motor that turns the bundle, beside the cradle's back.
    pipe(m, 0.16, 0.44, Y + 0.23, 0.15, 0.065, C.metal, { seg: 12, cap: true, capStart: true });
    // The way of the rounds: a dark trough between two rims, from the drum to the hood of the breech.
    m.box(-0.21, Y + 0.245, 0, 0.66, 0.1, 0.36, C.low, { bevel: 0.01 });
    m.plane(-0.21, Y + 0.299, 0, 0.64, 0.3, C.hole);
    for (const s of [-1, 1]) m.box(-0.21, Y + 0.305, s * 0.17, 0.68, 0.06, 0.035, C.edge, { bevel: 0.012 });
    m.box(0.16, Y + 0.285, -0.02, 0.15, 0.15, 0.38, C.skin, { bevel: 0.035 });
    m.box(-0.62, Y + 0.3, 0, 0.13, 0.05, 0.08, C.status, { bevel: 0.018 });
  }, 'head');
  m.part('feed', 0, Y, 0, () => { for (let i = 0; i < SHOWN; i++) m.at(-0.53 + i * PITCH, Y + 0.325, 0.05, TAU / 4, () => round(m, C, 0, 0, 0, 0.037, 0.165)); }, 'gun');
  m.part('slide', 0, Y, 0, () => {}, 'gun');
  m.part('spin', 0, Y, 0, () => {
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TAU, y = Y + Math.cos(a) * RING, z = Math.sin(a) * RING;
      pipe(m, 0.6, 1.66, y, z, 0.058, i % 2 ? C.steel : tone(C.steel, 0.8), { seg: 10 });
      // Behind the clamp the steel is burnt dark; after long fire this is where it glows.
      pipe(m, 1.66, 1.73, y, z, 0.057, hot(0.07), { seg: 10 });
      pipe(m, 1.73, 1.84, y, z, 0.056, hot(0.16), { seg: 10 });
      pipe(m, 1.84, MOUTH - 0.05, y, z, 0.055, C.sooty, { seg: 10 });
      pipe(m, MOUTH - 0.05, MOUTH, y, z, 0.055, hot(0.12), { seg: 10, cap: true, top: C.hole });
    }
    // Between them it is dark.
    pipe(m, 0.6, 2, Y, 0, 0.09, C.hole, { seg: 8, cap: true });
    pipe(m, 1.18, 1.25, Y, 0, 0.225, C.metal, { seg: 24, cap: true, capStart: true, top: C.dark });
    // The clamp at the mouth: a thick sleeve pierced all round, so that the blast can leave it.
    pipe(m, 1.81, 2.07, Y, 0, 0.24, C.sooty, { seg: 28, cap: true, capStart: true, top: C.dark });
    for (const x of [1.81, 2.07]) pipe(m, x - 0.014, x + 0.014, Y, 0, 0.247, x > 1.9 ? hot(0.05) : C.metal, { seg: 28, cap: true, capStart: true, top: C.dark });
    for (let i = 0; i < N; i++) for (const [x, off] of [[1.885, 0], [1.995, 0.5]]) {
      const a = ((i + off) / N) * TAU, o = [0, Math.cos(a), Math.sin(a)], u = [0, -Math.sin(a), Math.cos(a)], q = 0.2425, h = 0.043;
      const p = (dx, du) => [x + dx, Y + o[1] * q + u[1] * du, o[2] * q + u[2] * du], k = h * 0.42;
      // A round hole, as an eight-sided one: a bright worn rim on which the light runs round, black inside.
      for (const [f, paint, up] of [[1.28, C.metal, 0], [1, C.hole, 0.002]]) for (const c of [[p(-h * f, -k * f), p(-h * f, k * f), p(h * f, k * f), p(h * f, -k * f)], [p(-h * f, k * f), p(-k * f, h * f), p(k * f, h * f), p(h * f, k * f)], [p(-h * f, -k * f), p(-k * f, -h * f), p(k * f, -h * f), p(h * f, -k * f)]]) flat(m, c.map((v) => [v[0], v[1] + o[1] * up, v[2] + o[2] * up]), [x, Y, 0], paint);
    }
  }, 'slide');
  m.part('lamp', ...LAMP, () => m.at(...LAMP, 0, () => lamp(m, C, 0.95)), 'head');
  return new RigSet('autocannon', { whole: new Rig('autocannon', m, { cap, glows: 3, tints: 2 }) });
}

export function pose(o, s, t) {
  const r = o.put('whole', { x: s.x, y: s.y + LIFT, z: s.z, yaw: 0 }), w = clamp01(s.wake), asleep = 1 - smooth(w);
  r.turn('head', 0, -s.aim).turn('hopper', 0, -s.out);
  // Asleep it lets its barrels hang a little, and the bundle is drawn in.
  r.turn('gun', 0, 0, 0.012 * s.kick - 0.07 * asleep);
  r.move('slide', -0.05 * s.kick - 0.16 * asleep);
  r.turn('spin', s.spin * TAU);
  r.move('feed', PITCH * (s.fed % 1));
  r.turn('lamp', 0, s.beam === undefined ? 0 : s.aim - s.beam, 0);
  statusLight(r, { wake: w, lit: s.lit, mode: 'on' }, t);
  return r.glow(2, 0.03 + 0.97 * s.lit).glow(3, 3.4 * smooth((s.heat - 0.3) / 0.65)).done();
}
