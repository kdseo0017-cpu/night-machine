// The basic turret: a cast-iron half-dome, after the chilled-iron cupolas of the 1870s (director, 2026-12-23): one thick
// lump out of one mould, broad in the shoulders. Its back half is whole; at the crown a slot begins on the right, for the
// gun, and a step on the left, for the searchlight, which leans back in it and shows its glass to the sky. The lump sits
// in an iron ring and rolls in it like an eye: asleep only its closed dark back is seen.
//   state: { x, z, y (default: the wall top), aim, wake: 0..1, mode: 'on' | 'nopower', since: seconds since its last shot
//            (< 0 = none), hurt: 0 | 1 | 'wreck', heat: 0..1 how hot the barrel is,
//            slack: 0..1 how far it hangs its gun without power, full: 0..1 how much of its magazine is left; none given = full }
// beam (optional): where its searchlight looks, else it looks where the gun does. Turn it slowly and keep it lit from
// one target to the next: beams that jump with every new target flicker over the crowd (measured: 8 large flashes a second).
// aim is an angle on the map: 0 = +x (right), a quarter turn = +z (down the picture). wake 0 = asleep: rolled shut, the
// barrel drawn in, the lamp dark; 1 = ready.
import { Mesher, own, Rig, RigSet, clamp01, shard, slots, smooth, statusLight, tone } from './kit.js';
import { WALL_H } from '../view/dims.js';

const SIZE = 0.86; // of the whole gun on its tile: between two of them the top of the wall is seen
const R = 0.318; // the dome, round about its axle ...
const WIDE = 0.385; // ... and broader along it
const D = [-0.055, 0.29, 0.045]; // its middle: behind and to the right of the axis on which the turret turns
const LIP = 0.03; // the bevel along every cut: the thick edge of the casting
const STEP = -0.05; // the step takes all that is further left than this, down to the axle
const PORT = [0.065, 0.275]; // the slot of the gun, from side to side
const PORT_DEEP = -0.09;
const GUN = [0, 0.07, 0.17]; // the axis of the barrel, from the dome's middle
const REACH = 0.96; // the muzzle, from the dome's middle
const RIB = 0.042; // how far it stands out
const LAMP = [0.115, 0.125, -0.205];
const LEAN = 0.95; // the lamp looks up so far
const SEEN = 0.55; // the status light, so far behind the crown: on top awake and asleep
const add = (a, b) => a.map((v, i) => v + b[i]);
const lampAt = add(D, LAMP), gunAt = add(D, GUN);

/**
 * All that the flame, the tracer, the casings and the searchlight know of the body, in tiles: `ahead` = toward where it
 * aims, `side` = to its right, `up` = above the wall top.
 */
const sized = (at) => Object.fromEntries(Object.entries(at).map(([k, v]) => [k, v * SIZE]));
export const PLAN = {
  barrel: sized({ side: gunAt[2], up: gunAt[1], mouth: D[0] + REACH }), // one barrel, right of the middle; the searchlight sits on the other side
  port: sized({ ahead: 0.12, side: 0.33, up: 0.42 }), // where the casings fall out: over the right shoulder
  lamp: sized({ ahead: lampAt[0], side: lampAt[2], up: lampAt[1] }), // the searchlight turns on this point and shines from it
};
/** How it moves, in the measure of the shape. */
const MOVE = {
  shot: { recoil: 0.27, shove: 0.05, twist: 0.06, climb: 0.07 }, // the barrel back, the dome back in its ring and round, the barrel up
  shut: { bow: 0.3, roll: 0.8 }, // like an eye: the gun tips down, the dome rolls so much further
  sleep: { tuck: 0.32, aside: 0.3 }, // the barrel drawn in, and turned aside
  slack: { tuck: 0.12, lean: 0.07 }, // without power it shuts as well, but its barrel hangs out
};

const RAD = Math.PI / 180;
/** One facet with the normals of its corners, turned so that it faces that way. */
function facet(m, p, n, paint) {
  const N = Array.isArray(n[0]) ? n : [n, n, n];
  const [a, b, c] = p;
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  if (Math.hypot(...g) < 1e-6) return;
  const [i, j, k] = p.map((q, s) => m.v(...q, ...N[s], paint));
  if (g.reduce((sum, v, s) => sum + v * (N[0][s] + N[1][s] + N[2][s]), 0) > 0) m.t(i, j, k);
  else m.t(i, k, j);
}
function four(m, [a, b, c, d], n, paint) {
  const N = Array.isArray(n[0]) ? n : [n, n, n, n];
  facet(m, [a, b, c], [N[0], N[1], N[2]], paint);
  facet(m, [a, c, d], [N[0], N[2], N[3]], paint);
}

// The dome is made of slices from left (-z) to right; a place on it is z and the angle from the back (0) over the crown
// (90) to the front (180).
const POW = 2.5;
const tall = (z) => R * Math.max(0, 1 - Math.abs(z / WIDE) ** POW) ** (1 / POW);
const on = (z, deg, off = 0) => [-Math.cos(deg * RAD) * (tall(z) + off), Math.sin(deg * RAD) * (tall(z) + off), z];
const away = (z, deg) => {
  const k = Math.min(0.999, Math.abs(z / WIDE)), lean = (R / WIDE) * k ** (POW - 1) * (1 - k ** POW) ** (1 / POW - 1);
  const l = Math.hypot(1, lean);
  return [-Math.cos(deg * RAD) / l, Math.sin(deg * RAD) / l, (Math.sign(z) * lean) / l];
};
const TIP = LIP / R / RAD;
const BACK = [-90, -68, -48, -28, -8, 10, 28, 45, 60, 90 - TIP], FRONT = [104, 118, 133, 149, 165, 180, 180 + TIP, 208];
const WHOLE = [...BACK, 90, ...FRONT];
const run = (zs, f) => zs.slice(1).forEach((z, i) => f(zs[i], z));
const LEFT = [-1, -0.985, -0.9, -0.75, -0.5, -0.27].map((k) => k * WIDE), RIGHT = [0.82, 0.93, 0.985, 1].map((k) => k * WIDE);

function skinned(m, C, z0, z1, list = WHOLE) {
  for (let i = 0; i + 1 < list.length; i++) {
    const c = [[z0, list[i]], [z1, list[i]], [z1, list[i + 1]], [z0, list[i + 1]]];
    four(m, c.map((p) => on(...p)), c.map((p) => away(...p)), C.skin);
  }
}
/** From z0 to z1 the front half is cut down to `deep`. */
function cut(m, C, z0, z1, deep, raw) {
  skinned(m, C, z0, z1, BACK);
  const top = (z) => [0, Math.max(deep, tall(z) - LIP), z];
  const edge = (z) => [Math.max(0, Math.sqrt(Math.max(0, tall(z) ** 2 - deep * deep)) - LIP), deep, z];
  four(m, [on(z0, 90 - TIP), on(z1, 90 - TIP), top(z1), top(z0)], [0.6, 0.8, 0], C.lip);
  four(m, [top(z0), top(z1), [0, deep, z1], [0, deep, z0]], [1, 0, 0], raw);
  four(m, [[0, deep, z0], [0, deep, z1], edge(z1), edge(z0)], [0, 1, 0], raw);
  if (deep < 0) return;
  four(m, [edge(z0), edge(z1), on(z1, 180 + TIP), on(z0, 180 + TIP)], [0.6, 0.8, 0], C.lip);
  skinned(m, C, z0, z1, [180 + TIP, 208]);
}
/** The flat side of a cut at z; the skin begins again a bevel further, at z + s * LIP. */
function cheek(m, C, z, s, deep, raw) {
  const arc = [90, ...FRONT.filter((a) => a <= 180), ...(deep < 0 ? [196] : [])], o = z + s * LIP;
  run(arc, (a, b) => {
    four(m, [on(o, a), on(o, b), on(z, b, -LIP), on(z, a, -LIP)], [away(o, a), away(o, b), [0, 0, -s], [0, 0, -s]], C.lip);
    facet(m, [[0, deep, z], on(z, a, -LIP), on(z, b, -LIP)], [0, 0, -s], raw);
  });
  skinned(m, C, Math.min(z, o), Math.max(z, o), BACK);
  // Where the bevel runs out on the crown.
  facet(m, [on(o, 90 - TIP), on(o, 90), on(z, 90 - TIP)], [away(o, 90 - TIP), away(o, 90), away(z, 90 - TIP)], C.skin);
  facet(m, [on(o, 90), on(z, 90, -LIP), on(z, 90 - TIP)], [0.3, 0.9, -s * 0.3], C.lip);
}
/** The rib that holds the casting together where the two cuts weaken it: from the back over the crown and down between them. */
function rib(m, C) {
  const [a, b] = [STEP + 0.004, PORT[0] - 0.004], arc = [-42, -21, 0, 20, 38, 55, 72, 90, 106, 122, 140, 158, 176];
  const up = (z, deg) => on(z, deg, tall(0) - tall(z) + RIB), k = 0.018;
  run(arc, (p, q) => {
    four(m, [up(a + k, p), up(b - k, p), up(b - k, q), up(a + k, q)], [away(0, p), away(0, p), away(0, q), away(0, q)], C.skin);
    for (const [z, s] of [[a, 1], [b, -1]]) {
      const foot = (deg) => on(z, deg, -LIP), edge = (deg) => on(z, deg, tall(0) - tall(z) + RIB - k);
      four(m, [up(z + s * k, p), up(z + s * k, q), edge(q), edge(p)], [away(0, p), away(0, q), [0, 0, -s], [0, 0, -s]], C.edge);
      four(m, [edge(p), edge(q), foot(q), foot(p)], [0, 0, -s], C.skin);
    }
  });
  four(m, [up(a + k, -42), up(b - k, -42), on(b, -42, -LIP), on(a, -42, -LIP)], [-0.6, -0.8, 0], C.skin);
}
const leftSide = (m, C) => {
  run([...LEFT, STEP], (a, b) => cut(m, C, a, b, 0, C.step));
  cheek(m, C, STEP, 1, 0, C.step);
  skinned(m, C, STEP + LIP, PORT[0] - LIP);
  cheek(m, C, PORT[0], -1, PORT_DEEP, C.port);
};
const rightSide = (m, C) => {
  cheek(m, C, PORT[1], 1, PORT_DEEP, C.port);
  run([PORT[1] + LIP, ...RIGHT], (a, b) => skinned(m, C, a, b));
};
const middle = (m, C) => run([PORT[0], (PORT[0] + PORT[1]) / 2, PORT[1]], (a, b) => cut(m, C, a, b, PORT_DEEP, C.port));

/** Steel that has fired for long: a dull red, strongest behind the muzzle and below white even at its hottest. A dark ring while it is cold. */
const hot = (k) => ({ c: [k, 0.14 * k, 0.02 * k], r: 0.5, m: 0, g: 3, t: 0 });
const barrel = (m, C) => {
  const [, y, z] = GUN;
  m.cyl((0.24 + REACH) / 2, y, z, 0.08, REACH - 0.24, 14, tone(C.metal, 1.3), { axis: 'x', bevel: 0, cap: false, capStart: true });
  m.cyl(REACH - 0.165, y, z, 0.084, 0.04, 14, hot(1), { axis: 'x', bevel: 0 });
  m.cyl(REACH - 0.205, y, z, 0.083, 0.04, 14, hot(0.35), { axis: 'x', bevel: 0 });
  // The muzzle is cast thicker, as on every old gun.
  m.cyl(REACH - 0.075, y, z, 0.107, 0.15, 16, C.light, { axis: 'x', top: C.dark, capStart: true, bevel: 0.018 });
};
/** The lamp about its own middle: a shallow dark bowl, all glass in front. */
const drum = (m, C) => {
  m.cyl(0, 0, 0, 0.07, 0.1, 16, C.dark, { axis: 'x', r2: 0.13, bevel: 0.01, top: C.dark, capStart: true });
  m.ball(0.045, 0, 0, 0.03, 0.1, 0.1, C.lens, { seg: 16, rings: 6 });
};

/** The feed: a slot let into the back behind the gun, in line with it, in which the next rounds lie across. */
const FEED = { z: [0.085, 0.17, 0.255], deg: [28, 45, 60, 78], rounds: 5, last: 2 };
const feedAt = (i) => 71 - i * 9;
const feed = (m, C, P) => {
  const [z0, , z1] = FEED.z, a = FEED.deg[0], b = FEED.deg[3], w = 0.016, d = 3;
  const strip = (y0, y1, p, q, off, paint) => four(m, [on(y0, p, off), on(y1, p, off), on(y1, q, off), on(y0, q, off)], [away(y0, p), away(y1, p), away(y1, q), away(y0, q)], paint);
  run(FEED.deg, (p, q) => { run(FEED.z, (y0, y1) => strip(y0, y1, p, q, 0.006, tone(C.dark, 0.5))); strip(z0 - w, z0, p, q, 0.009, P.lip); strip(z1, z1 + w, p, q, 0.009, P.lip); });
  for (const [p, q] of [[a - d, a], [b, b + d]]) run([z0 - w, FEED.z[1], z1 + w], (y0, y1) => strip(y0, y1, p, q, 0.009, P.lip));
};
/** One round of it: its case, and its tip to the left. The last ones of a magazine have pale green cases. */
const fed = (m, i, paint = own('#96713a', 0.38, 0.55)) => {
  const [x, y] = on(0.17, feedAt(i), 0.006);
  m.cyl(x, y, 0.19, 0.021, 0.1, 8, paint, { axis: 'z', bevel: 0, capStart: true });
  m.cyl(x, y, 0.117, 0.008, 0.046, 8, own('#5c5f60', 0.35, 0.6), { axis: 'z', r2: 0.017, bevel: 0, capStart: true });
};

const paints = (C) => ({ skin: tone(C.frame, 1.85), edge: tone(C.frame, 2.5), lip: C.metal, step: tone(C.metal, 0.75), port: C.dark });
const inDome = (m, fn) => m.at(...D, 0, fn);

export function build({ cap = 12 } = {}) {
  const C = slots('turret'), P = paints(C);
  const m = new Mesher();
  // The ring in which it rolls and turns. It stands still.
  m.lathe(0, 0, 0, [[0.425, 0], [0.425, 0.11, 1], [0.4, 0.15, 1], [0.375, 0.15, 1], [0.36, 0.11, 1], [0, 0.11]], 24, C.metal, { paintFn: (i) => (i > 2 ? C.dark : C.metal) });
  m.part('head', 0, 0, 0, () => {});
  m.part('gun', ...D, () => inDome(m, () => {
    // The sleeve that the barrel runs back into.
    m.cyl(0.145, GUN[1], GUN[2], 0.097, 0.29, 14, tone(C.frame, 1.1), { axis: 'x', bevel: 0.012, top: C.dark });
  }), 'head');
  m.part('dome', ...D, () => inDome(m, () => {
    leftSide(m, P);
    middle(m, P);
    rightSide(m, P);
    rib(m, P);
    m.at(0, 0, 0, 0, () => m.box(0, R + RIB, 0.0075, 0.1, 0.04, 0.055, C.status, { bevel: 0.015 }), 0, SEEN);
    feed(m, C, P);
  }), 'gun');
  for (let i = 0; i < FEED.rounds; i++) m.part('round' + i, ...D, () => inDome(m, () => fed(m, i)), 'dome');
  for (let i = 0; i < FEED.last; i++) m.part('last' + i, ...D, () => inDome(m, () => fed(m, i, own('#a3b88c', 0.5, 0.2))), 'dome');
  m.part('barrel', D[0] + 0.2, D[1] + GUN[1], D[2] + GUN[2], () => inDome(m, () => barrel(m, C)), 'gun');
  m.part('lamp', ...lampAt, () => m.at(...lampAt, 0, () => {
    m.cyl(-0.01, -0.09, 0, 0.045, 0.07, 8, C.metal, { bevel: 0 });
    m.at(0, 0, 0, 0, () => drum(m, C), 0, LEAN);
  }), 'head');
  m.part('hurt', ...D, () => inDome(m, () => broken(m, C)), 'dome');
  return new RigSet('turret', { whole: new Rig('turret', m, { cap, glows: 3, tints: 2 }), wreck: new Rig('turretWreck', wreck(C), { cap: 4 }) });
}

/**
 * The gun as a piece of goods, before it stands on a wall: `size` = tiles of its ring, its barrel drawn in, its lamp
 * dark. In parts, as they are put together at the workbench: the ring, the dome in it, then what sticks out of the dome.
 */
export function piece(m, size) {
  const C = slots('turret'), P = paints(C), k = size / 0.85;
  const put = (name, fn) => m.part(name, 0, 0, 0, () => m.at(0, 0, 0, 0, fn, 0, 0, k));
  put('ring', () => m.lathe(0, 0, 0, [[0.425, 0], [0.425, 0.11, 1], [0.4, 0.15, 1], [0.375, 0.15, 1], [0.36, 0.11, 1], [0, 0.11]], 18, C.metal, { paintFn: (i) => (i > 2 ? C.dark : C.metal) }));
  put('body', () => inDome(m, () => { leftSide(m, P); middle(m, P); rightSide(m, P); rib(m, P); }));
  put('arms', () => {
    m.at(D[0] - 0.24, D[1], D[2], 0, () => barrel(m, C));
    m.at(...lampAt, 0, () => { m.cyl(-0.01, -0.09, 0, 0.045, 0.07, 8, C.metal, { bevel: 0 }); m.at(0, 0, 0, 0, () => drum(m, C), 0, LEAN); });
  });
}

/** Cast iron does not dent, it breaks: a piece of the back is out, pale where it broke, and a crack runs on from there. */
function broken(m, C) {
  const patch = (mid, rim, off, paint) => rim.forEach((p, i) => {
    const q = rim[(i + 1) % rim.length], half = (a) => [(a[0] + mid[0]) / 2, (a[1] + mid[1]) / 2];
    const at = (a) => on(a[0], a[1], off), out = (a) => away(...a);
    facet(m, [at(mid), at(half(p)), at(half(q))], [out(mid), out(half(p)), out(half(q))], paint);
    four(m, [at(half(p)), at(p), at(q), at(half(q))], [out(half(p)), out(p), out(q), out(half(q))], paint);
  });
  const mid = [0.19, 45], rim = [[0.075, 52], [0.12, 74], [0.21, 66], [0.29, 80], [0.34, 46], [0.27, 14], [0.17, 20], [0.12, 30]];
  patch(mid, rim, 0.006, C.light);
  patch(mid, rim.map(([z, a]) => [mid[0] + (z - mid[0]) * 0.8, mid[1] + (a - mid[1]) * 0.8 - 3]), 0.013, tone(C.dark, 0.4));
  // The crack: over the rib and down the other shoulder.
  const line = [[0.09, 50, 0.02], [0.02, 40, 0.02], [-0.06, 50, 0.018], [-0.13, 36, 0.014], [-0.23, 44, 0.004]];
  const lift = (z) => (z > STEP && z < PORT[0] ? tall(0) - tall(z) + RIB : 0) + 0.007;
  run(line, ([z0, a0, w0], [z1, a1, w1]) => {
    const n = [away(z0, a0), away(z1, a1), away(z1, a1), away(z0, a0)], d = 1 / R / RAD;
    four(m, [on(z0, a0 - w0 * d, lift(z0)), on(z1, a1 - w1 * d, lift(z1)), on(z1, a1 + w1 * d, lift(z1)), on(z0, a0 + w0 * d, lift(z0))], n, tone(C.dark, 0.4));
  });
}

/** Burst: the front and the crown are gone, the back still stands in the ring like a broken egg, black inside; the gun has snapped. */
function wreck(C) {
  const m = new Mesher();
  const B = { ...C }, black = tone(C.dark, 0.35);
  for (const k of ['body', 'frame', 'metal', 'light']) B[k] = tone(C[k], 0.7);
  m.cyl(0, 0.035, 0, 0.425, 0.07, 20, B.metal, { bevel: 0.025, top: tone(C.dark, 0.6) });
  // How high the wall still stands, from the front round by the right.
  const high = [0.08, 0.1, 0.3, 0.2, 0.42, 0.36, 0.52, 0.46, 0.53, 0.33, 0.44, 0.24, 0.3, 0.08], n = high.length;
  const at = (i, y, less) => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c / R) ** POW + Math.abs(s / WIDE) ** POW) ** (-1 / POW);
    const bow = Math.sqrt(1 - (Math.max(0, y - D[1]) / R) ** 2);
    return [D[0] + c * (k * bow - less), y, D[2] + s * (k * bow - less)];
  };
  for (let i = 0; i < n; i++) {
    const h = high[i], g = high[(i + 1) % n], c = at(i + 0.5, 0, 0), out = [c[0] - D[0], 0.25, c[2] - D[2]];
    const low = [Math.min(h, D[1]), Math.min(g, D[1])];
    four(m, [at(i, 0.05, 0), at(i + 1, 0.05, 0), at(i + 1, low[1], 0), at(i, low[0], 0)], out, tone(B.frame, 2));
    four(m, [at(i, low[0], 0), at(i + 1, low[1], 0), at(i + 1, g, 0), at(i, h, 0)], out, tone(B.frame, 2));
    four(m, [at(i, h, 0), at(i + 1, g, 0), at(i + 1, g, 0.05), at(i, h, 0.05)], [0, 1, 0], B.light);
    four(m, [at(i, h, 0.05), at(i + 1, g, 0.05), at(i + 1, 0.075, 0.05), at(i, 0.075, 0.05)], [-out[0], 0.2, -out[2]], black);
  }
  m.at(0.3, 0.12, -0.12, 1.02, () => {
    m.cyl(-0.05, 0, 0, 0.073, 0.42, 14, B.light, { axis: 'x', bevel: 0, capStart: true, top: C.dark });
    m.cyl(0.2, 0, 0, 0.1, 0.14, 16, B.light, { axis: 'x', bevel: 0.018, capStart: true, top: C.dark });
  }, 0, -0.06);
  shard(m, 0.2, 0.07, 0.22, 0.1, 3, B.frame);
  return m;
}

const q = {};
const place = (s) => Object.assign(q, { i: s.i, x: s.x, y: s.y ?? WALL_H, z: s.z, yaw: 0, scale: (s.scale ?? 1) * SIZE });
/** Rises past its goal by a tenth and settles on it, all within 0..1. */
const spring = (u) => { const k = clamp01(u) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
/** The kick of a shot, 1 = all the way back: it is thrown back at once, stands there for a blink and is pushed home. */
const kick = (a) => (a < 0 || a > 0.34 ? 0 : a < 0.045 ? 1 : 1 - smooth((a - 0.045) / 0.295));

export function pose(o, s, t) {
  const aim = s.aim || 0;
  if (s.hurt === 'wreck') return void o.put('wreck', Object.assign(place(s), { yaw: -aim })).done();
  const r = o.put('whole', place(s)), off = s.mode === 'nopower', w = clamp01(s.wake ?? 1);
  const { shot, shut, sleep, slack: hang } = MOVE, slack = clamp01(s.slack ?? (off ? 1 : 0)), back = kick(s.since ?? -1);
  // Waking: first the dome rolls open, a little too far, then the barrel shoots out; to sleep it goes the other way round.
  const down = 1 - spring(w / 0.7), out = spring((w - 0.4) / 0.6), closed = down + (1 - down) * slack;
  // The barrel sits beside the middle: the blow throws the dome back in its ring, and round to that side.
  r.turn('head', hang.lean * slack, -aim + down * sleep.aside * Math.sin((s.x * 1.7 + s.z) * 5) - shot.twist * Math.sign(GUN[2]) * back);
  r.move('head', -Math.cos(aim) * shot.shove * back, 0, -Math.sin(aim) * shot.shove * back);
  const bow = shot.climb * back - shut.bow * closed, roll = -shut.roll * closed;
  r.turn('gun', 0, 0, bow).turn('dome', 0, 0, roll).move('barrel', -sleep.tuck * (1 - out) - hang.tuck * slack * out - shot.recoil * back);
  if (s.hurt) r.turn('head', 0.05, 0, -0.05).turn('barrel', 0, 0.12);
  // The lamp stands in the step and rolls with the dome, but hangs on the head: it must be free to turn by itself.
  const a = bow + roll, c = Math.cos(a), k = Math.sin(a);
  r.move('lamp', LAMP[0] * (c - 1) - LAMP[1] * k, LAMP[0] * k + LAMP[1] * (c - 1)).turn('lamp', 0, s.beam === undefined ? 0 : aim - s.beam, a);
  // The next round is the one at the gun: the row grows shorter from behind.
  const left = Math.ceil(clamp01(s.full ?? 1) * FEED.rounds);
  for (let i = 0; i < FEED.rounds; i++) r.show('round' + i, i < left && left > FEED.last);
  for (let i = 0; i < FEED.last; i++) r.show('last' + i, i < left && left <= FEED.last);
  statusLight(r, s, t);
  r.glow(2, off ? 0 : 0.05 + 0.95 * w * w * (s.lit ?? 1)).glow(3, 0.35 * (s.heat || 0) ** 2);
  r.show('hurt', !!s.hurt).done();
}
export const states = [{ wake: 0, aim: -1.2 }, { wake: 0.5, aim: -1.2 }, { wake: 1, aim: -1.2 }, { wake: 1, aim: -0.6, since: 0.03 }, { mode: 'nopower', aim: -1.2 }, { wake: 1, hurt: 1, aim: -1.2 }, { hurt: 'wreck', aim: -1 }];
