// The basic monster: six bodies of the same broken stone. It moves like a badly cut film: it stands, snaps, stands.
//   state: { x, y, z, face, act, kind: 0..5, seed, since, speed, scale }
//     face    where it goes: an angle on the map, 0 = +x (right), a quarter turn = +z (down the picture)
//     act     'walk' | 'push' (in the crowd before the wall) | 'strike' | 'cling' (on a hull that drives) | 'wait' | 'die'
//     since   strike: seconds since the blow was begun (else it strikes by the clock, once a second); die: seconds since death
//     hit     seconds since a bullet struck it (any act): it flinches and flashes pale
//     speed   tiles per second along `face`: walking happens in darts, this is how far apart they are
//   A dead one falls apart by itself within GONE seconds; air() adds its dust and splinters. Then do not draw it any more.
import { Mesher, paint, tone, addFaces } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { clamp01, smooth, frac, TAU } from './common.js';
import { rng, hash2 } from '../core/rng.js';
import { CRUMBLE_DEBRIS, ASH_COL } from '../view/fx.js';

const TOP = paint('#615d57', 1), MID = paint('#47433d', 1), SIDE = paint('#2a2725', 1), UNDER = paint('#100f0e', 1), BROWN = paint('#5b483a', 1);
// a few narrow ridges answer a searchlight with a broad dull flash; never wet
const GLINT = paint('#8a8782', 0.5, 1), EYE = { c: [2.6, 1.05, 0.34], r: 0.3, m: 0, g: 1, t: 0 };
export const GONE = 1.7;

/**
 *   slabs  the pieces the body is made of: [x, z, turn, radius x, radius z, corners, rim height, peak height]
 *   horns  bent thorns: [slab, base x y z, thickness, bend x y z, tip x y z]
 *   claws  [x, z, direction (0 = ahead, positive = toward its right), length, thickness]
 *   eyes   [x, z, size]
 * Everything stays inside one tile.
 */
export const BODIES = [
  { seed: 11, // a wide slab with a block riding one shoulder; two long claws on one side, a stub on the other
    slabs: [[-0.03, 0.02, 0.3, 0.31, 0.24, 6, 0.15, 0.3], [0.13, -0.12, -0.5, 0.18, 0.15, 4, 0.24, 0.4], [-0.2, 0.12, 0.9, 0.12, 0.1, 4, 0.2, 0.33]],
    horns: [[2, -0.2, 0.24, 0.12, 0.08, -0.32, 0.4, 0.22, -0.45, 0.3, 0.3], [0, 0.05, 0.2, 0.2, 0.06, 0.1, 0.34, 0.3, 0.05, 0.3, 0.42]],
    claws: [[0.12, 0.1, 0.55, 1, 1.1], [-0.06, 0.15, 1.6, 0.85, 1], [0.08, -0.16, -0.75, 0.62, 1], [-0.16, -0.08, -2.35, 0.95, 0.9]], eyes: [[0.21, -0.06, 1], [0.18, 0.08, 0.7]] },
  { seed: 24, // a tall broken wedge leaning on a low block; three claws crowded on one flank
    slabs: [[0.02, -0.04, -0.2, 0.25, 0.22, 5, 0.2, 0.5], [-0.15, 0.1, 0.8, 0.19, 0.16, 5, 0.13, 0.24], [0.13, 0.12, 0.2, 0.12, 0.11, 4, 0.14, 0.26]],
    horns: [[0, -0.08, 0.34, -0.12, 0.085, -0.18, 0.46, -0.26, -0.28, 0.32, -0.4], [0, 0.0, 0.4, 0.04, 0.06, -0.08, 0.56, 0.08, -0.22, 0.54, 0.12]],
    claws: [[0.13, 0.1, 0.4, 0.75, 1], [0.0, 0.14, 1.15, 1, 1.1], [-0.13, 0.14, 1.95, 0.65, 0.9], [0.1, -0.13, -0.45, 1, 1.1], [-0.1, -0.13, -2.0, 0.8, 1]], eyes: [[0.2, -0.1, 0.9], [0.2, 0.03, 0.8]] },
  { seed: 37, // a long low shard on three claws: one huge in front, two behind
    slabs: [[0.05, 0.0, 0.15, 0.34, 0.19, 6, 0.13, 0.24], [-0.15, -0.09, -0.9, 0.18, 0.15, 5, 0.17, 0.38]],
    horns: [[1, -0.2, 0.28, -0.06, 0.09, -0.34, 0.42, -0.02, -0.48, 0.28, 0.12], [0, 0.0, 0.18, 0.08, 0.055, -0.02, 0.32, 0.2, -0.1, 0.3, 0.32]],
    claws: [[0.2, 0.06, 0.2, 1.1, 1.5], [-0.1, 0.13, 2.1, 0.8, 1], [-0.08, -0.15, -1.9, 0.9, 1.1]], eyes: [[0.25, -0.07, 1.1], [0.22, 0.07, 0.6]] },
  { seed: 52, // two fused blocks, the tall one in front; the long pair of claws on the same side
    slabs: [[-0.08, -0.03, 0.7, 0.25, 0.24, 5, 0.14, 0.26], [0.12, 0.08, -0.3, 0.19, 0.17, 5, 0.22, 0.48], [-0.05, 0.18, 0.4, 0.13, 0.11, 4, 0.13, 0.24]],
    horns: [[0, -0.14, 0.22, -0.14, 0.085, -0.24, 0.4, -0.26, -0.22, 0.3, -0.42], [1, 0.08, 0.36, 0.14, 0.06, 0.02, 0.52, 0.24, -0.06, 0.5, 0.36]],
    claws: [[0.13, -0.12, -0.55, 1.05, 1.1], [-0.07, -0.15, -1.65, 1, 1.1], [0.18, 0.12, 0.6, 0.62, 1], [-0.14, 0.12, 2.2, 0.85, 0.9]], eyes: [[0.24, 0.12, 0.9], [0.24, -0.02, 0.75]] },
  { seed: 66, // three thin plates standing like a broken fan, thorns along the back
    slabs: [[0.1, 0.0, 0.1, 0.24, 0.13, 4, 0.2, 0.42], [-0.05, -0.12, -0.55, 0.26, 0.1, 4, 0.18, 0.46], [-0.06, 0.13, 0.6, 0.27, 0.1, 4, 0.15, 0.36]],
    horns: [[1, -0.14, 0.34, -0.14, 0.07, -0.28, 0.5, -0.22, -0.44, 0.44, -0.24], [2, -0.14, 0.26, 0.16, 0.07, -0.28, 0.4, 0.26, -0.45, 0.32, 0.26], [0, -0.02, 0.32, 0.0, 0.065, -0.18, 0.5, 0.02, -0.34, 0.48, 0.05]],
    claws: [[0.18, 0.07, 0.35, 0.9, 0.9], [0.18, -0.07, -0.65, 1.05, 0.9], [-0.06, 0.16, 1.7, 0.9, 0.9], [-0.1, -0.16, -1.8, 0.75, 0.9]], eyes: [[0.26, -0.03, 0.8], [0.22, 0.05, 1]] },
  { seed: 79, // a squat heavy lump, one arm like an axe, the other withered
    slabs: [[0.0, 0.0, 0.5, 0.29, 0.28, 7, 0.18, 0.34], [0.08, 0.17, 0.2, 0.2, 0.14, 5, 0.22, 0.44], [-0.14, -0.14, -0.4, 0.14, 0.13, 4, 0.2, 0.34]],
    horns: [[2, -0.18, 0.26, -0.18, 0.08, -0.3, 0.38, -0.3, -0.36, 0.26, -0.42]],
    claws: [[0.14, 0.17, 0.35, 1.05, 1.7], [0.14, -0.14, -0.6, 0.55, 0.9], [-0.14, 0.17, 2.0, 0.75, 1.1], [-0.05, -0.2, -1.6, 0.7, 1.1], [-0.2, -0.06, -2.7, 0.7, 0.9]], eyes: [[0.22, -0.03, 1], [0.2, -0.13, 0.65]] },
];

function slabFaces(r, [x, z, turn, rx, rz, n, edge, top]) {
  const ct = Math.cos(turn), st = Math.sin(turn), at = (lx, y, lz) => [x + lx * ct - lz * st, y, z + lx * st + lz * ct];
  const rim = [], sh = [], base = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.55) / n) * TAU, k = 0.82 + r() * 0.28, e = edge * (0.75 + r() * 0.5);
    const lx = Math.cos(a) * rx * k, lz = Math.sin(a) * rz * k, l = Math.hypot(lx, lz), ox = (lx / l) * 0.055, oz = (lz / l) * 0.055;
    rim.push(at(lx, e, lz)); sh.push(at(lx + ox, Math.max(0.05, e - 0.055), lz + oz)); base.push(at(lx * 0.8, 0.02, lz * 0.8));
  }
  const ra = r() * Math.PI, rl = Math.min(rx, rz) * (0.3 + r() * 0.3), ox = (r() - 0.5) * rx * 0.5, oz = (r() - 0.5) * rz * 0.5;
  const A = at(ox - Math.cos(ra) * rl, top, oz - Math.sin(ra) * rl), B = at(ox + Math.cos(ra) * rl, top * (0.6 + r() * 0.25), oz + Math.sin(ra) * rl);
  const near = rim.map((p) => (Math.hypot(p[0] - A[0], p[2] - A[2]) <= Math.hypot(p[0] - B[0], p[2] - B[2]) ? A : B));
  const faces = [], roof = (f) => { f.roof = true; faces.push(f); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (near[i] === near[j]) roof([rim[i], rim[j], near[i]]);
    else { roof([rim[i], rim[j], near[j]]); roof([rim[i], near[j], near[i]]); }
    const chamfer = [rim[i], rim[j], sh[j], sh[i]];
    chamfer.glint = r() < 0.45;
    faces.push(chamfer, [sh[i], sh[j], base[j], base[i]]);
  }
  faces.push(base.slice());
  return faces;
}
function hornFaces(r, [x, y, z, rad, mx, my, mz, tx, ty, tz]) {
  const t0 = r() * TAU, ring = (cx, cy, cz, rr, turn) => [0, 1, 2].map((i) => [cx + Math.cos(turn + (i * TAU) / 3) * rr, cy, cz + Math.sin(turn + (i * TAU) / 3) * rr]);
  const a = ring(x, y - 0.08, z, rad * 1.15, t0), m = ring(mx, my, mz, rad * 0.6, t0 + 0.3), tip = [tx, ty, tz], faces = [];
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, side = [a[i], a[j], m[j], m[i]], point = [m[i], m[j], tip]; side.glint = point.glint = i === 0; faces.push(side, point); }
  return faces;
}
const KNEE = 0.19;
function body(V) {
  const r = rng(V.seed), m = new Mesher(), roofs = [];
  const face = (nx, ny, nz, f) => {
    if (f.glint) return GLINT;
    if (ny < -0.15) return UNDER;
    if (!f.roof) return ny > 0.45 ? MID : SIDE;
    const u = r();
    return tone(u < 0.14 ? BROWN : u < 0.5 ? MID : TOP, 0.92 + r() * 0.2);
  };
  m.part('body', 0, 0.12, 0, () => {});
  V.slabs.forEach((S, i) => m.part(`s${i}`, S[0], S[6] * 0.6, S[1], () => {
    const faces = slabFaces(r, S);
    for (const f of faces) if (f.roof) roofs.push(f);
    addFaces(m, faces, null, { paintFn: face });
    for (const [on, ...H] of V.horns) if (on === i) addFaces(m, hornFaces(r, H), null, { paintFn: (nx, ny, nz, f) => (f.glint ? GLINT : ny < -0.2 ? UNDER : ny > 0.4 ? TOP : SIDE) });
  }, 'body'));
  const roofAt = (x, z) => {
    let best = 0.1;
    for (const [a, b, c] of roofs) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
      if (u >= 0 && v >= 0 && w >= 0) best = Math.max(best, u * a[1] + v * b[1] + w * c[1]);
    }
    return best;
  };
  m.part('eyes', 0, 0.12, 0, () => { for (const [x, z, s] of V.eyes) m.ball(x, roofAt(x, z) + 0.012, z, 0.048 * s, 0.03, 0.034 * s, EYE, { seg: 4, rings: 2, smooth: false }); }, 's0');
  // the claws: an upper piece up to a knee, then a blade hooked down to a point on the ground
  V.claws.forEach(([x, z, dir, len, w], i) => {
    const c = Math.cos(dir), s = Math.sin(dir), L = 0.262 * len, side = i % 2 ? 1 : -1;
    const at = (a, y, b) => [x + c * a - s * b, y, z + s * a + c * b]; // a = out, b = across
    const root = [at(0, 0.09, -0.085 * w), at(0, 0.09, 0.085 * w), at(-0.02, 0.26, 0)], knee = [at(L * 0.6, KNEE, -0.066 * w), at(L * 0.64, KNEE, 0.066 * w), at(L * 0.58, KNEE + 0.14, 0.01 * side)], tip = at(L * 1.36, 0.0, 0.09 * side * w);
    const q = (nx, ny, nz, f) => (f.glint ? GLINT : ny > 0.35 ? TOP : ny > -0.2 ? MID : UNDER);
    m.part(`u${i}`, x, 0.17, z, () => { const F = []; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; F.push([root[k], root[j], knee[j], knee[k]]); } addFaces(m, F, null, { paintFn: q }); }, 'body');
    m.part(`l${i}`, knee[2][0], KNEE + 0.05, knee[2][2], () => { const F = [knee.slice()]; for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, f = [knee[k], knee[j], tip]; f.glint = k === 1; F.push(f); } addFaces(m, F, null, { paintFn: q }); }, `u${i}`);
  });
  return m;
}
export const KINDS = BODIES.length;
export function build({ cap = 60 } = {}) { return new RigSet('monster', Object.fromEntries(BODIES.map((V, i) => [i, new Rig(`monster${i}`, body(V), { cap, glows: 1, tints: 1 })]))); }

/** Lift claw i of body V by a (its point goes up), swing it by b (about the vertical), stretch its blade by c. */
function claw(r, V, i, a, b, c) {
  const d = V.claws[i][2], x = Math.cos(d), z = Math.sin(d);
  r.turn(`u${i}`, -z * a, b, x * a).turn(`l${i}`, -z * c, 0, x * c);
}
const h = (n, seed, k) => hash2(n, seed, k) - 0.5, q = {};
/** A dart: nothing, then nearly all of the way in a tenth of a second, then still. */
const dart = (u, from = 0, len = 0.3) => { const k = clamp01((u - from) / len); return 1 - (1 - k) ** 3; };
export function pose(o, s, t) {
  const kind = (s.kind || 0) % BODIES.length, V = BODIES[kind], seed = s.seed ?? 1, act = s.act || 'walk', f = s.face || 0, N = V.claws.length;
  const rate = act === 'walk' ? 4.2 + hash2(seed, 3) * 1.6 : act === 'push' ? 6 + hash2(seed, 3) * 3 : 1.1 + hash2(seed, 3) * 0.8;
  const beat = t * rate + hash2(seed, 5) * 10, n = Math.floor(beat), u = beat - n, e = dart(u, 0, act === 'wait' ? 0.09 : 0.42);
  // everything that jerks: from the value of the last beat to the value of this one
  const j = (k) => { const a = h(n - 1, seed, k), b = h(n, seed, k); return a + (b - a) * e; };
  let fwd = 0, side = 0, up = 0, lean = 0, roll = 0, twist = 0, grow = s.scale ?? 1;
  const dying = act === 'die', a = s.since ?? 0;
  if (act === 'walk') { fwd = ((s.speed ?? 3) / rate) * (e - u - 0.18); side = j(1) * 0.14; twist = j(2) * 0.5; roll = j(3) * 0.22; lean = -0.06 + 0.16 * (1 - e); up = 0.05 * Math.sin(e * Math.PI); }
  else if (act === 'push') { fwd = j(1) * 0.16 + 0.04; side = j(2) * 0.16; twist = j(3) * 0.45; lean = 0.1 + j(4) * 0.3; roll = j(5) * 0.24; up = 0.03 + 0.05 * Math.sin(e * Math.PI); }
  else if (act === 'wait') { twist = j(2) * 0.8; lean = j(4) * 0.12; }
  let hitK = 0, wind = 0, slam = 0;
  if (act === 'strike') {
    // the blow: 0.3 s it rears up and trembles, then comes down in a blink; the rest it hangs there and shakes
    const b = s.since ?? frac(t + hash2(seed, 7)), w = clamp01(b / 0.3), x = clamp01((b - 0.3) / 0.055);
    wind = smooth(w) * (1 - x); slam = x * (b < 0.62 ? 1 : 1 - smooth((b - 0.62) / 0.3));
    const tr = Math.floor(t * 34);
    fwd = -0.17 * wind + 0.2 * slam + h(tr, seed, 1) * 0.035 * (wind + slam * 0.5); side = h(tr, seed, 2) * 0.05 * (wind + slam * 0.4);
    lean = 0.62 * wind - 0.2 * slam; twist = h(tr, seed, 3) * 0.12 * wind + h(Math.floor(t + hash2(seed, 7)), seed, 4) * 0.5; up = 0.1 * wind;
  }
  if (act === 'cling') {
    // flat against the hull, claws hooked over its top, thrown about by every jolt; now and then it hauls itself up
    const jolt = Math.floor(t * 11 + seed), haul = smooth(Math.sin(t * 1.3 + seed) * 3 - 1.6);
    lean = 0.95 - 0.2 * haul; up = 0.34 + 0.12 * haul + h(jolt, seed, 1) * 0.05; fwd = 0.05 + 0.1 * haul; side = h(jolt, seed, 2) * 0.05; roll = 0.24 * Math.sin(t * 2.3 + seed) + h(jolt, seed, 3) * 0.16; twist = 0.2 * Math.sin(t * 1.7 + seed * 2);
  }
  if (s.hit !== undefined && s.hit >= 0 && !dying) { hitK = Math.exp(-s.hit * 9); fwd -= 0.12 * hitK; twist += (h(Math.floor(t * 3), seed, 8) > 0 ? 0.5 : -0.5) * hitK; lean += 0.25 * hitK; }
  const ca = Math.cos(f), sa = Math.sin(f);
  q.i = s.i; q.x = s.x + ca * fwd - sa * side; q.z = s.z + sa * fwd + ca * side; q.y = (s.y || 0) + up; q.yaw = -f - twist; q.roll = 0; q.pitch = 0; q.scale = grow;
  const r = o.put(kind, q);
  r.turn('body', roll, 0, lean);
  if (dying) crumble(r, V, seed, a);
  else {
    for (let i = 1; i < V.slabs.length; i++) r.turn(`s${i}`, j(20 + i) * 0.22, j(23 + i) * 0.4, j(26 + i) * 0.22).move(`s${i}`, j(29 + i) * 0.05, 0, j(32 + i) * 0.05);
    for (let i = 0; i < N; i++) {
      const d = V.claws[i][2], front = Math.cos(d) > 0.55, right = Math.sin(d) > 0 ? 1 : -1;
      if (act === 'walk') { const g = (i + n) % 2 ? 1 : -1, p = g * (1 - 2 * e), lift = g > 0 ? 0 : Math.sin(e * Math.PI) * 0.75; claw(r, V, i, lift + 0.05, p * 0.42 * right, -lift * 0.5); }
      else if (act === 'push') { const g = j(40 + i); claw(r, V, i, front ? 0.35 + g * 1.3 : g * 0.3, g * 0.6, front ? -0.5 * g : 0); }
      else if (act === 'strike') claw(r, V, i, front ? 1.25 * wind - 0.3 * slam : -0.25 * wind, front ? -0.3 * right * wind : 0, front ? 0.5 * wind - 0.55 * slam : 0);
      else if (act === 'cling') claw(r, V, i, front ? -0.35 + 0.3 * h(Math.floor(t * 3 + i), seed, i) : 0.5 + 0.7 * Math.sin(t * 7 + i * 2 + seed), front ? 0 : 0.5 * Math.sin(t * 5 + i), front ? -0.7 : 0.2);
      else claw(r, V, i, j(40 + i) > 0.3 ? 0.4 * Math.sin(e * Math.PI) : 0, j(50 + i) * 0.4, 0);
    }
  }
  const fl = 1 + hitK * 3.2, dark = dying ? 1 - 0.55 * clamp01(a / 0.8) : 1;
  r.tint(0, fl * dark, fl * dark * (1 - hitK * 0.08), fl * dark * (1 - hitK * 0.2)).glow(1, dying ? Math.max(0, 1 - a * 14) : act === 'strike' ? 1 + wind * 0.6 : 0.9 + 0.2 * h(n, seed, 60));
  r.done();
}
/** It holds for a blink, then the pieces drop out of each other, tumble, and sink into ash. */
function crumble(r, V, seed, a) {
  const b = Math.max(0, a - 0.05), out = 1 - Math.exp(-b * 5), fall = 1 - smooth((a - 0.55) / (GONE - 0.65));
  const piece = (name, x, z, y, k, i) => {
    const d = Math.hypot(x, z) || 1, v = 0.2 + hash2(seed, i, 71) * 0.3, dy = Math.max(-y * 0.75, b * (0.7 + hash2(seed, i, 72)) - b * b * 6);
    r.move(name, (x / d) * v * out * k, dy, (z / d) * v * out * k).turn(name, h(seed, i, 73) * 3 * out, h(seed, i, 74) * 4 * out, h(seed, i, 75) * 3 * out).size(name, fall * (1 - 0.15 * out));
  };
  V.slabs.forEach((S, i) => piece(`s${i}`, S[0] + 0.04, S[1] + 0.02, S[6] * 0.6, 1, i));
  V.claws.forEach((C, i) => { piece(`u${i}`, Math.cos(C[2]), Math.sin(C[2]), 0.17, 1.15, 10 + i); r.turn(`l${i}`, 0.9 * out, 0, 0.6 * out).move(`l${i}`, Math.cos(C[2]) * 0.1 * out, 0, Math.sin(C[2]) * 0.1 * out); });
  r.hide('eyes');
}
const ASH = { n: 5, chunks: CRUMBLE_DEBRIS, dust: ASH_COL, puff: 0.42, puffs: 5, life: 1.3 };
export function air(fx, s, t) {
  if (s.act === 'die') fx.crash(s.x, (s.y || 0) + 0.2, s.z, s.floor ?? s.y ?? 0, s.seed ?? 1, (s.since ?? 0) - 0.05, ASH);
}
export const gap = 1.25;
export const states = [
  ...BODIES.map((_, kind) => ({ kind, act: 'wait', seed: kind + 1, face: 0.7 })),
  ...['walk', 'push', 'strike', 'cling'].map((act, i) => ({ kind: i, act, seed: i + 9, face: 0.7, speed: 0 })),
  { kind: 5, act: 'strike', since: 0.25, seed: 3, face: 0.7 }, { kind: 0, act: 'wait', hit: 0.03, seed: 4, face: 0.7 },
  { kind: 1, act: 'die', since: 0.12, seed: 5, face: 0.7 }, { kind: 2, act: 'die', since: 0.4, seed: 6, face: 0.7 }, { kind: 3, act: 'die', since: 0.9, seed: 7, face: 0.7 },
];
