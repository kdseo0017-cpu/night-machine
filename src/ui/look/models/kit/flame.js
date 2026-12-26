// The flame projector: a low broad armoured housing, after the hull projectors of flame tanks and the fixed ones of
// fortresses. A sloped front with a slot, out of it a short thick nozzle in a slotted guard; the fuel bottle lies
// crosswise at the back, half sunk in the roof. It turns as a whole on the ring that the basic turret has. Broader than
// long: from above neither the round dome of the turret nor the square box of the mortar.
//   state: as in turret.js. wake 0 = asleep: nozzle drawn in, its shutter down; since = seconds since fuel last left it,
//          heat: 0..1 how hot the guard is, fuel: 0..1 in the window, if it has one
import { clamp01, Mesher, Rig, RigSet, shard, slots, smooth, soot, statusLight, tone } from './kit.js';
import { WALL_H } from '../view/dims.js';

const SIZE = 0.92;
const NOZZLE = { x: 0.13, y: 0.275, long: 0.44, r: 0.078, guard: 0.122 };
const PILOT = { side: 0.1, up: -0.07 };
const BOTTLE = { x: -0.215, y: 0.32, r: 0.115, half: 0.285 };
const SLOT = 0.15; // half of it
/** What the effects know of its body, in tiles: `ahead` = toward where it aims, `side` = to its right, `up` = above the wall top. */
export const PLAN = {
  nozzle: { ahead: (NOZZLE.x + NOZZLE.long) * SIZE, up: NOZZLE.y * SIZE },
  pilot: { ahead: (NOZZLE.x + NOZZLE.long - 0.03) * SIZE, side: PILOT.side * SIZE, up: (NOZZLE.y + PILOT.up) * SIZE },
};

/** The housing from the side, from the foot of its back over the roof to the foot of its nose: x, y, half its width there, and the paint of what follows. */
const SIDE = [
  [-0.36, 0.1, 0.34, 'skin'], [-0.35, 0.27, 0.35, 'edge'], [-0.32, 0.3, 0.352, 'roof'], [0.03, 0.325, 0.415, 'edge'],
  [0.065, 0.31, 0.42, 'slope'], [0.275, 0.17, 0.45, 'edge'], [0.29, 0.145, 0.45, 'skin'], [0.28, 0.1, 0.445, null],
];
const CUT = 0.035; // the chamfer along its sides

function paints() {
  const C = slots('flame');
  return {
    ...Object.fromEntries(['metal', 'light', 'dark', 'status', 'accent'].map((k) => [k, C[k]])),
    skin: tone(C.frame, 1.5), roof: tone(C.frame, 1.95), slope: tone(C.frame, 1.7), edge: tone(C.metal, 1.15), hole: tone(C.dark, 0.35), bottle: tone(C.metal, 0.9), burnt: tone(soot, 1.3),
  };
}
function strip(m, a, b, z0a, z1a, z0b, z1b, paint) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  m.quad([a[0], a[1], z1a], [b[0], b[1], z1b], [b[0], b[1], z0b], [a[0], a[1], z0a], [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0], paint);
}
function housing(m, C) {
  for (let i = 0; i + 1 < SIDE.length; i++) {
    const a = SIDE[i], b = SIDE[i + 1], wa = a[2] - CUT, wb = b[2] - CUT, front = i >= 4;
    if (front) for (const s of [-1, 1]) { const z = [s * SLOT, s * wa, s * wb]; strip(m, a, b, Math.min(z[0], z[1]), Math.max(z[0], z[1]), Math.min(z[0], z[2]), Math.max(z[0], z[2]), C[a[3]]); }
    else strip(m, a, b, -wa, wa, -wb, wb, C[a[3]]);
    // The chamfer, and the upright side below it.
    for (const s of [-1, 1]) {
      const p = [[a[0], a[1], s * wa], [b[0], b[1], s * wb], [b[0], b[1] - CUT * 0.8, s * b[2]], [a[0], a[1] - CUT * 0.8, s * a[2]]];
      m.quad(...(s > 0 ? [p[3], p[2], p[1], p[0]] : p), [0, 0.65, s * 0.75], C.edge);
      const q = [[a[0], a[1] - CUT * 0.8, s * a[2]], [b[0], b[1] - CUT * 0.8, s * b[2]], [b[0], 0.06, s * b[2]], [a[0], 0.06, s * a[2]]];
      m.quad(...(s > 0 ? [q[3], q[2], q[1], q[0]] : q), [0, 0, s], C.skin);
    }
  }
  // The slot: black inside, with thick pale lips.
  m.plane(0.17, 0.105, 0, 0.23, SLOT * 2, C.hole);
  m.quad([0.055, 0.1, SLOT], [0.055, 0.1, -SLOT], [0.055, 0.32, -SLOT], [0.055, 0.32, SLOT], [1, 0, 0], C.hole);
  for (const s of [-1, 1]) m.box(0.165, 0.215, s * (SLOT + 0.018), 0.25, 0.03, 0.036, C.edge, { bevel: 0.008 }), m.box(0.165, 0.16, s * (SLOT + 0.012), 0.23, 0.12, 0.022, C.hole, { bevel: 0 });
}
/** On trial: a narrow window along the top of the bottle, sunk in a steel frame, and behind it refined fuel, thinner and darker than what the thermite gun eats. */
const PANE = { half: 0.112, wide: 0.03, y: BOTTLE.y + BOTTLE.r + 0.002 };
function pane(m, C) {
  const { x } = BOTTLE, { half, wide, y } = PANE;
  for (const s of [-1, 1]) {
    m.box(x + s * (wide + 0.014), y - 0.014, 0, 0.028, 0.05, 2 * half + 0.02, C.skin, { bevel: 0.008, top: C.roof });
    m.box(x, y - 0.01, s * (half + 0.004), 2 * wide + 0.03, 0.044, 0.022, C.skin, { bevel: 0.007, top: C.roof });
  }
  m.box(x, y - 0.012, 0, 2 * wide, 0.02, 2 * half, C.hole, { bevel: 0 });
  m.part('fuel', x, y, -half, () => {
    const n = 5;
    for (let i = 0; i < n; i++) { const u = [1, 0.86, 1.1, 0.94, 1.04][i]; m.plane(x, y, -half + ((i + 0.5) * 2 * half) / n, 2 * wide - 0.008, (2 * half) / n, { c: [0.135 * u, 0.072 * u, 0.026 * u], r: 0.26, m: 0, g: 0, t: 0 }); }
  }, 'head');
  m.box(x, y + 0.008, -0.03, 2 * wide, 0.014, 0.016, C.skin, { bevel: 0.004 });
}
function bottle(m, C) {
  const { x, y, r, half } = BOTTLE;
  m.cyl(x, y, 0, r, half * 2, 14, C.bottle, { axis: 'z', bevel: 0.03, top: C.light, capStart: true });
  for (const z of [-0.15, 0.15]) m.cyl(x, y, z, r + 0.012, 0.05, 14, C.skin, { axis: 'z', bevel: 0.006 });
  // The valve: the one part in the colour of what one turns by hand.
  m.cyl(-0.045, 0.35, -0.235, 0.05, 0.03, 12, C.accent, { bevel: 0.01, top: C.accent });
  m.cyl(-0.045, 0.375, -0.235, 0.018, 0.03, 8, C.dark, { bevel: 0 });
}
const hot = (k) => ({ c: [k, 0.2 * k, 0.03 * k], r: 0.6, m: 0, g: 3, t: 0 });
/** From its own root along +x. */
function nozzle(m, C) {
  const { long, r, guard } = NOZZLE;
  m.cyl(long * 0.36, 0, 0, r, long * 0.72, 12, C.metal, { axis: 'x', bevel: 0 });
  // The guard: three thick rings joined by bars; between them one sees the black pipe.
  m.cyl(long * 0.58, 0, 0, r * 0.98, long * 0.62, 12, C.hole, { axis: 'x', bevel: 0 });
  for (const [at, wide, paint] of [[0.4, 0.06, C.light], [0.655, 0.042, C.metal]]) m.cyl(long * at, 0, 0, guard, wide, 14, paint, { axis: 'x', bevel: 0.01, capStart: true });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; m.at(long * 0.62, Math.sin(a) * (guard - 0.014), Math.cos(a) * (guard - 0.014), 0, () => m.box(0, 0, 0, long * 0.5, 0.024, 0.042, C.metal, { bevel: 0 }), -a + Math.PI / 2); }
  m.cyl(long * 0.8, 0, 0, guard * 0.9, 0.03, 14, hot(1), { axis: 'x', bevel: 0 });
  // The mouth, scorched by its own fire.
  m.cyl(long * 0.92, 0, 0, guard, long * 0.17, 14, C.burnt, { axis: 'x', bevel: 0.012, top: C.hole, capStart: true });
  // The igniter beside it.
  m.cyl(long * 0.68, PILOT.up, PILOT.side, 0.026, long * 0.5, 7, C.metal, { axis: 'x', bevel: 0, top: C.hole });
}
/** The shutter where it lies when it is down: over the slot. */
const shutter = (m, C) => m.at(0.17, 0.262, 0, 0, () => m.box(0, 0, 0, 0.27, 0.035, SLOT * 2 + 0.07, C.edge, { bevel: 0.012 }), 0, -0.58);

const ring = (m, C, n) => m.lathe(0, 0, 0, [[0.4, 0], [0.4, 0.075, 1], [0.38, 0.1, 1], [0, 0.1]], n, C.metal, { paintFn: (i) => (i > 1 ? C.dark : C.metal) });

/** `window` = whether its bottle shows what is in it. */
export function build({ cap = 6, window = false } = {}) {
  const C = paints(), m = new Mesher();
  ring(m, C, 24);
  m.part('head', 0, 0, 0, () => {
    housing(m, C);
    bottle(m, C);
    if (window) pane(m, C);
    m.box(0.0, 0.335, 0.25, 0.09, 0.03, 0.055, C.status, { bevel: 0.012 });
  });
  m.part('nozzle', NOZZLE.x, NOZZLE.y, 0, () => m.at(NOZZLE.x, NOZZLE.y, 0, 0, () => nozzle(m, C)), 'head');
  m.part('lid', 0.055, 0.335, 0, () => shutter(m, C), 'head');
  m.part('hurt', 0, 0, 0, () => {
    const y = 0.318;
    m.fan([[-0.02, y, 0.36], [0.03, y + 0.006, 0.24], [-0.04, y, 0.14], [-0.09, y, 0.2], [-0.07, y, 0.33]], C.hole);
    m.fan([[-0.05, y, 0.15], [-0.02, y + 0.004, 0.02], [-0.045, y + 0.002, -0.12], [-0.06, y, 0.02]], C.hole);
  }, 'head');
  return Object.assign(new RigSet('flame', { whole: new Rig('flame', m, { cap, glows: 3, tints: 2 }), wreck: new Rig('flameWreck', wreck(), { cap: 4 }) }), { window });
}
/** As goods: see piece.js. */
export function piece(m, size) {
  const C = paints(), k = size / 0.86;
  const put = (name, fn) => m.part(name, 0, 0, 0, () => m.at(0, 0, 0, 0, fn, 0, 0, k));
  put('ring', () => ring(m, C, 18));
  put('body', () => housing(m, C));
  put('arms', () => { bottle(m, C); m.at(NOZZLE.x - 0.1, NOZZLE.y, 0, 0, () => nozzle(m, C)); });
}
/** The bottle has burst: the roof is torn open to the back, all of it black, the nozzle hangs down over the front. */
function wreck() {
  const m = new Mesher(), C = paints(), B = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, tone(v, 0.6)]));
  ring(m, B, 18);
  m.plane(-0.02, 0.112, 0, 0.6, 0.66, C.hole);
  const wall = [[0.28, 0.445, 0.15], [0.06, 0.42, 0.3], [-0.1, 0.39, 0.2], [-0.22, 0.37, 0.27], [-0.35, 0.34, 0.14], [-0.37, 0.12, 0.25], [-0.36, -0.1, 0.13], [-0.34, -0.33, 0.3], [-0.16, -0.38, 0.22], [0.05, -0.42, 0.33], [0.28, -0.45, 0.16]];
  for (let i = 0; i + 1 < wall.length; i++) {
    const [ax, az, ah] = wall[i], [bx, bz, bh] = wall[i + 1], l = Math.hypot(bx - ax, bz - az), n = [-(bz - az) / l, 0.1, (bx - ax) / l], s = n[0] * (ax + bx) + n[2] * (az + bz) > 0 ? 1 : -1, t = 0.045;
    const out = n.map((v) => v * s), a = [ax, az], b = [bx, bz], inn = ([x, z]) => [x - out[0] * t, z - out[2] * t], A = inn(a), D = inn(b);
    const quad = (p, q, r2, u, nn, paint) => { const g = (q[1] - p[1]) * (u[2] - p[2]) - (q[2] - p[2]) * (u[1] - p[1]), e = (q[2] - p[2]) * (u[0] - p[0]) - (q[0] - p[0]) * (u[2] - p[2]), f = (q[0] - p[0]) * (u[1] - p[1]) - (q[1] - p[1]) * (u[0] - p[0]); if (g * nn[0] + e * nn[1] + f * nn[2] > 0) m.quad(p, q, r2, u, nn, paint); else m.quad(u, r2, q, p, nn, paint); };
    quad([ax, 0.06, az], [bx, 0.06, bz], [bx, bh, bz], [ax, ah, az], out, B.skin);
    quad([ax, ah, az], [bx, bh, bz], [D[0], bh, D[1]], [A[0], ah, A[1]], [0, 1, 0], B.edge);
    quad([A[0], 0.11, A[1]], [D[0], 0.11, D[1]], [D[0], bh, D[1]], [A[0], ah, A[1]], out.map((v) => -v), C.hole);
  }
  m.at(0.22, 0.17, 0.08, 0.5, () => nozzle(m, B), 0, -0.24);
  shard(m, -0.12, 0.15, 0.12, 0.13, 4, B.bottle);
  shard(m, 0.06, 0.14, -0.2, 0.1, 7, B.edge);
  return m;
}

const q = {};
export function pose(o, s, t) {
  const aim = s.aim || 0;
  Object.assign(q, { i: s.i, x: s.x, y: s.y ?? WALL_H, z: s.z, yaw: 0, scale: (s.scale ?? 1) * SIZE });
  if (s.hurt === 'wreck') return void o.put('wreck', Object.assign(q, { yaw: -aim })).done();
  const r = o.put('whole', q), off = s.mode === 'nopower', w = clamp01(s.wake ?? 1), slack = clamp01(s.slack ?? (off ? 1 : 0));
  // First the shutter lifts, then the nozzle runs out. Without power the nozzle sinks and the shutter falls onto it.
  const lid = smooth(clamp01(w / 0.5)) * (1 - 0.45 * slack), out = smooth(clamp01((w - 0.3) / 0.7)), since = s.since ?? -1;
  // While fuel runs through it the whole housing trembles and leans back a little.
  const run = since < 0 ? 0 : clamp01(1 - (since - 0.3) / 0.25), shake = run * 0.006;
  r.turn('head', 0, -aim, 0.018 * run).move('head', -Math.cos(aim) * 0.02 * run + Math.sin(t * 71) * shake, 0, -Math.sin(aim) * 0.02 * run + Math.sin(t * 83 + 1) * shake);
  r.move('nozzle', -0.27 * (1 - out), -0.03 * (1 - out)).turn('nozzle', 0, 0, -0.2 * slack * out);
  r.turn('lid', 0, 0, 2.55 * lid);
  if (o.window) r.size('fuel', 1, 1, Math.max(0.001, clamp01(s.fuel ?? 1)));
  if (s.hurt) r.turn('head', 0.04, 0, -0.04).turn('nozzle', 0, 0.12);
  statusLight(r, s, t);
  r.glow(3, 0.9 * (s.heat || 0) ** 2);
  r.show('hurt', !!s.hurt).done();
}
export const states = [{ wake: 0, aim: -1.2 }, { wake: 0.5, aim: -1.2 }, { wake: 1, aim: -1.2 }, { wake: 1, aim: -0.6, since: 0.1, heat: 0.8 }, { mode: 'nopower', aim: -1.2 }, { wake: 1, hurt: 1, aim: -1.2 }, { hurt: 'wreck', aim: -1 }];
