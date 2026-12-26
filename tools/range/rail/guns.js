// The railgun on trial: four bodies, each 2 x 2 tiles on a block of wall. Forward is +x, the top of the wall is y = 0.
//
//   ship    an angular turret like a warship's, cleft down the middle; out of the cleft two long deep rails, well apart
//   jaws    two armoured jaws of unequal length on a dark frame, nothing between them but the slug that waits there
//   blade   one long flat blade with a slot along its back, a round machine behind it, a cable as thick as a leg
//   disc    a solid steel disc lies flat behind a short barrel: it is spun up, and one bite of the brushes empties it
//
//   state: { x, y, z, yaw, charge: 0..1, since: seconds since it fired (-1 = not yet), turn: of the disc }
// `charge` is all that shows the loading: something heavy moves into its place, and only where current
// passes from metal to metal is there light.
import { clamp01, lerp, Mesher, own, Rig, slots, smooth, TAU, tone } from '../../../src/ui/look/models/kit/kit.js';

const DOWN = -1.0;
/** Glow channels: 1 = where the current jumps, 2-5 = the slit between the rails from the breech to the mouth, 6 = metal that is hot. */
const GLOWS = 6;
const jump = (k = 1) => ({ c: [0.62 * k, 1.05 * k, 2.5 * k], r: 0.4, m: 0, g: 1, t: 0 });
const slit = (i) => ({ c: [0.42, 0.85, 2.4], r: 0.4, m: 0, g: 2 + i, t: 0 });

function colours() {
  const C = slots('railgun');
  return {
    block: tone(C.frame, 0.95), blockTop: tone(C.metal, 0.46), hole: tone(C.dark, 0.1), black: tone(C.dark, 0.55), dark: tone(C.dark, 1.0),
    iron: tone(C.metal, 0.5), steel: tone(C.metal, 0.85), pale: tone(C.light, 1.0), bright: tone(C.light, 1.35),
    // Small shifts of colour that tell a cast housing from forged steel, a painted tank from bare metal.
    slate: own('#4a525c', 0.62, 0.25), slateTop: own('#5b646e', 0.55, 0.28), clay: own('#6a5a50', 0.72, 0.1), sand: own('#83796a', 0.72, 0.04), sandTop: own('#978c7b', 0.68, 0.05),
    copper: own('#a4643a', 0.42, 0.6), copperDark: own('#6e4630', 0.55, 0.5), haze: own('#8d9396', 0.7, 0.06), hazeTop: own('#a3a9ab', 0.66, 0.06), hazeEdge: own('#bcc1c3', 0.5, 0.2), sandEdge: own('#a5a096', 0.55, 0.1),
    gun: own('#2c3036', 0.5, 0.45), gunTop: own('#454b53', 0.42, 0.5), gunCap: own('#383d44', 0.5, 0.4), blade: own('#7f8993', 0.3, 0.6), rubber: own('#1d1f22', 0.85, 0), blued: own('#3d444f', 0.38, 0.55),
  };
}
const cut = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];
/** The block of wall it stands on, and the ring it turns on. */
function block(m, C, r = 0.9) {
  m.part('block', 0, DOWN, 0, () => {
    m.prism(cut(0.985, 0.985, 0.13), DOWN, 0.06, C.block, { bevel: 0.05, top: C.blockTop });
    m.lathe(0, 0, 0, [[r + 0.04, 0.05, 1], [r + 0.04, 0.1, 1], [r, 0.13, 1], [r - 0.12, 0.13, 1]], 40, C.steel);
  });
}
/** A heavy cable: it hangs between its ends by its own weight. */
function cable(m, a, b, r, sag, P, n = 9) {
  m.tube(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), s = 4 * t * (1 - t); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * s, lerp(a[2], b[2], t), r]; }), 9, P);
}

/** A body with sloping sides: `low` and `high` are outlines with the same number of corners, [x, z] each, both the same way round. */
function hood(m, low, high, y0, y1, P, top, C) {
  const n = low.length, area = low.reduce((q, [x, z], i) => { const [u, v] = low[(i + 1) % n]; return q + x * v - u * z; }, 0), at = (y, k) => (Array.isArray(y) ? y[k] : y);
  const face = (pts, paint) => { // outward and up, whichever way the outline runs
    const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ny = u[2] * v[0] - u[0] * v[2];
    return m.fan(ny < 0 ? pts.slice().reverse() : pts, paint);
  };
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, A = [low[i][0], at(y0, i), low[i][1]], B = [low[e][0], at(y0, e), low[e][1]], D = [high[i][0], at(y1, i), high[i][1]], E = [high[e][0], at(y1, e), high[e][1]];
    m.fan(area < 0 ? [A, B, E, D] : [B, A, D, E], P);
    // A worn edge between two plates.
    if (C) m.tube([[...D, 0.012], [...E, 0.012]], 4, C, { cap: false });
  }
  face(high.map(([x, z], i) => [x, at(y1, i), z]), top);
}
const flip = (o) => o.map(([x, z]) => [x, -z]);
/** Light on the inner faces of the rails: unequal pieces that run into each other, some nearly dark. Never a dotted line. */
function dashes(m, x0, x1, y, z, side, seed, long = 0.1) {
  let x = x0, i = 0;
  while (x < x1 - 0.02) {
    const h = Math.abs(Math.sin((i + 1) * 12.9898 + seed) * 43758.5453) % 1, w = Math.min(long * (0.5 + 2.4 * h), x1 - x), t = (x + w / 2 - x0) / (x1 - x0), q = slit(Math.min(3, Math.floor(t * 4))), k = 0.05 + 0.3 * ((h * 13.7) % 1) ** 2;
    m.box(x + w / 2, y - 0.03, z, w, 0.09, 0.01, { ...q, c: q.c.map((v) => v * k) }, { bevel: 0 });
    x += w; i++;
  }
}

// ---- ship

export const SHIP = { mouth: 2.95, up: 0.62, back: 0.42, gap: 0.17 };
function ship() {
  const m = new Mesher(), C = colours(), Y = SHIP.up, G = SHIP.gap;
  block(m, C, 0.88);
  m.part('table', 0, 0, 0, () => {
    m.lathe(0, 0, 0, [[0.86, 0.12, 1], [0.86, 0.2, 1], [0, 0.2]], 36, C.black);
    // The turret: two halves of plain sloping plate. They do not meet; the gun lies in the cleft and nothing covers it.
    const low = [[0.95, 0.62], [0.62, 0.99], [-0.62, 1.02], [-1.12, 0.66], [-1.12, 0.5], [0.95, 0.5]], high = [[0.42, 0.62], [0.3, 0.72], [-0.52, 0.76], [-0.78, 0.62], [-0.78, 0.53], [0.42, 0.53]];
    const y1 = [0.8, 0.8, 0.94, 0.94, 0.94, 0.8];
    hood(m, low, high, 0.2, y1, C.haze, C.hazeTop, C.hazeEdge);
    hood(m, flip(low), flip(high), 0.2, y1, C.haze, C.hazeTop, C.hazeEdge);
    // What a crew needs: one hatch on the left, one sight on the right.
    m.box(-0.3, 0.915, 0.66, 0.24, 0.03, 0.17, C.haze, { bevel: 0.01 });
    m.at(0.66, 0.5, -0.76, 0, () => m.box(0, 0, 0, 0.16, 0.1, 0.12, C.hole, { bevel: 0.02 }));
    // The rear plate that ties the halves together, low, so that the gun can slide back over it.
    m.box(-0.98, 0.26, 0, 0.26, 0.14, 1.0, C.iron, { bevel: 0.04 });
    m.box(0, 0.24, 0, 1.7, 0.06, 1.0, C.hole, { bevel: 0 });
  });
  m.part('gun', 0, Y, 0, () => {
    const W = 0.27, T = 0.56;
    for (const s of [-1, 1]) {
      const z = s * (G + W / 2), top = Y + T / 2;
      // A rail: a deep dark beam; a cap lies on it, stops short of the mouth and steps down once.
      m.box(0.98, Y, z, 3.78, T, W, C.gun, { bevel: 0.05, top: C.gunTop, bottom: true });
      hood(m, [[-0.6, z - 0.1], [1.5, z - 0.1], [1.72, z - 0.05], [1.72, z + 0.05], [1.5, z + 0.1], [-0.6, z + 0.1]], [[-0.52, z - 0.065], [1.46, z - 0.065], [1.6, z - 0.03], [1.6, z + 0.03], [1.46, z + 0.065], [-0.52, z + 0.065]], top - 0.005, top + 0.05, C.gunCap, C.gunCap);
      // The inner face is bare metal: here the slug runs.
      m.box(1.0, Y + 0.06, s * (G + 0.004), 3.7, 0.3, 0.02, C.copperDark, { bevel: 0 });
      dashes(m, -0.3, 2.78, Y + 0.225, s * (G - 0.012), s, s > 0 ? 1.3 : 7.7);
      // The head: a frame bolted on at the mouth, cut off aslant.
      m.prism([[2.5, s * (G + 0.0)], [2.95, s * (G + 0.0)], [2.86, s * (G + W + 0.05)], [2.5, s * (G + W + 0.05)]], Y - T / 2 - 0.02, top + 0.035, C.iron, { bevel: 0.035, top: C.steel });
      m.cyl(2.66, top + 0.03, s * (G + 0.17), 0.045, 0.03, 8, C.black, { bevel: 0.008 });
    }
    // Two yokes hold the rails apart; they pass under the gap, so it stays open from above.
    m.box(0.62, Y - 0.3, 0, 0.3, 0.12, 0.98, C.iron, { bevel: 0.03, bottom: true });
    m.box(1.86, Y - 0.3, 0, 0.18, 0.12, 0.96, C.iron, { bevel: 0.03, bottom: true });
    m.box(0.98, Y - 0.25, 0, 3.6, 0.04, 2 * G, C.hole, { bevel: 0 });
    // The breech closes the gap at the rear: here the current goes in, and here it shines first.
    m.box(-0.74, Y, 0, 0.42, 0.6, 0.84, C.iron, { bevel: 0.06, top: C.steel, bottom: true });
    m.box(-0.5, Y + 0.1, 0, 0.1, 0.24, 2 * G - 0.03, C.copper, { bevel: 0.02 });
    m.box(-0.43, Y + 0.12, 0, 0.05, 0.16, 0.2, jump(1.1), { bevel: 0.01 });
    m.cyl(-1.1, Y, 0, 0.15, 0.32, 16, C.pale, { axis: 'x', bevel: 0.03, capStart: true });
  }, 'table');
  // The cables lie in the cleft beside the breech, and are pulled along when it is thrown back.
  m.part('cables', -0.9, 0.5, 0, () => { cable(m, [-1.0, 0.34, 0.3], [-0.72, 0.94, 0.27], 0.06, -0.1, C.rubber); cable(m, [-1.02, 0.34, -0.36], [-0.8, 0.94, -0.24], 0.06, -0.06, C.rubber); cable(m, [-1.04, 0.34, -0.2], [-0.66, 0.94, -0.12], 0.045, -0.12, C.rubber); }, 'table');
  return m;
}

// ---- jaws

export const JAWS = { mouth: 2.7, up: 0.6, back: 0.72 };
function jaws() {
  const m = new Mesher(), C = colours(), Y = JAWS.up;
  block(m, C, 0.9);
  m.part('table', 0, 0, 0, () => {
    // An open bed with two polished slides: the whole gun is thrown back over it.
    m.prism(cut(0.86, 0.74, 0.24), 0.12, 0.24, C.black, { bevel: 0.04, top: C.dark });
    for (const s of [-1, 1]) { m.box(0, 0.29, s * 0.4, 1.7, 0.1, 0.12, C.bright, { bevel: 0.02 }); m.box(0.5, 0.36, s * 0.66, 0.4, 0.3, 0.16, C.iron, { bevel: 0.04 }); }
    m.cyl(-0.2, 0.4, -0.66, 0.1, 1.0, 16, C.iron, { axis: 'x', bevel: 0.03, capStart: true });
  });
  m.part('gun', 0, Y, 0, () => {
    // The dark frame: a spine under both, and a square stock behind.
    m.box(0.5, Y - 0.16, 0, 3.0, 0.2, 0.5, C.black, { bevel: 0.04, bottom: true });
    m.box(-0.72, Y + 0.02, 0.02, 0.62, 0.56, 0.86, C.black, { bevel: 0.07, top: C.dark, bottom: true });
    m.box(1.3, Y - 0.06, 0, 2.7, 0.03, 0.26, C.hole, { bevel: 0 });
    // The left jaw is the long one, broad, one shell from end to end; the right one is short, and its frame runs on bare.
    hood(m, [[-0.62, 0.14], [2.62, 0.14], [2.72, 0.24], [2.6, 0.46], [0.35, 0.52], [0.1, 0.66], [-0.62, 0.66]], [[-0.54, 0.17], [2.56, 0.17], [2.62, 0.25], [2.52, 0.4], [0.3, 0.43], [0.06, 0.55], [-0.54, 0.55]], Y - 0.16, Y + 0.32, C.sand, C.sandTop, C.sandEdge);
    hood(m, [[0.02, -0.14], [1.62, -0.14], [1.9, -0.2], [1.9, -0.34], [1.55, -0.5], [0.3, -0.54], [0.02, -0.44]], [[0.08, -0.17], [1.58, -0.17], [1.8, -0.22], [1.8, -0.31], [1.5, -0.42], [0.34, -0.45], [0.08, -0.38]], Y - 0.16, Y + 0.24, C.sand, C.sandTop, C.sandEdge);
    m.box(2.0, Y, -0.24, 1.3, 0.28, 0.2, C.gun, { bevel: 0.04, top: C.gunTop, bottom: true });
    m.box(2.58, Y + 0.02, -0.26, 0.2, 0.36, 0.28, C.iron, { bevel: 0.04, top: C.steel, bottom: true });
    m.box(-0.66, Y + 0.31, 0.3, 0.42, 0.06, 0.4, C.sand, { bevel: 0.03, top: C.sandTop });
    m.box(-0.6, Y + 0.3, -0.24, 0.3, 0.05, 0.26, C.copperDark, { bevel: 0.02 });
    m.box(0.9, Y + 0.33, 0.29, 0.42, 0.015, 0.08, C.hole, { bevel: 0 });
    for (const s of [-1, 1]) { m.box(1.1, Y + 0.05, s * 0.137, s > 0 ? 3.0 : 2.9, 0.2, 0.012, C.copperDark, { bevel: 0 }); dashes(m, -0.25, 2.5, Y + 0.13, s * 0.126, s, s > 0 ? 2.1 : 5.3, 0.16); }
    m.box(-0.38, Y + 0.1, 0, 0.06, 0.16, 0.2, jump(1), { bevel: 0.01 });
  }, 'table');
  // The slug lies open in the gap until it is gone.
  m.part('slug', 0, Y, 0, () => { m.cyl(-0.05, Y + 0.08, 0, 0.062, 0.44, 12, C.bright, { axis: 'x', bevel: 0.01, capStart: true }); m.cyl(0.27, Y + 0.08, 0, 0.062, 0.2, 12, C.bright, { axis: 'x', r2: 0.012, bevel: 0 }); m.box(-0.2, Y + 0.08, 0, 0.12, 0.15, 0.22, C.copper, { bevel: 0.02, bottom: true }); }, 'gun');
  return m;
}

// ---- blade

export const BLADE = { mouth: 2.85, up: 0.6, back: 0.38 };
function blade() {
  const m = new Mesher(), C = colours(), Y = BLADE.up;
  block(m, C, 0.92);
  m.part('table', 0, 0, 0, () => {
    // The machine: a round, squat casing of dark castings, open where the blade is stuck into it.
    m.lathe(0, 0, 0, [[0.9, 0.12, 1], [0.9, 0.42, 1], [0.84, 0.5, 1], [0.7, 0.52, 1], [0.68, 0.46, 1], [0, 0.46]], 40, C.slate, { paintFn: (i) => (i > 2 ? C.black : i === 2 ? C.slateTop : C.slate) });
    for (const [a, w, l] of [[2.1, 0.26, 0.34], [-2.35, 0.34, 0.3], [1.15, 0.2, 0.26], [-1.2, 0.24, 0.3]]) m.at(Math.cos(a) * 0.62, 0.58, Math.sin(a) * 0.62, -a, () => m.box(0, 0, 0, l, 0.24, w, C.iron, { bevel: 0.05, top: C.steel }));
    m.lathe(-0.62, 0, 0, [[0.3, 0.46, 1], [0.3, 0.78, 1], [0.25, 0.84, 1], [0.13, 0.84, 1], [0.11, 0.78, 1], [0, 0.78]], 26, C.iron, { paintFn: (i) => (i > 2 ? C.black : i === 2 ? C.steel : C.iron) });
  });
  m.part('gun', 0, Y, 0, () => {
    // The blade: one slab, its long edges ground off, a little broader toward the machine.
    const o = [[-0.3, -0.36], [2.55, -0.3], [2.85, -0.12], [2.85, 0.2], [2.55, 0.3], [-0.3, 0.36]], q = [[-0.3, -0.24], [2.5, -0.19], [2.66, -0.09], [2.66, 0.13], [2.5, 0.19], [-0.3, 0.24]];
    hood(m, o, q, Y - 0.02, Y + 0.14, C.blued, C.blade, C.pale);
    m.prism(o, Y - 0.16, Y - 0.02, C.gun, { bevel: 0.03, bottom: true });
    // The slot along its back, uneven in width because heat has eaten it.
    m.box(1.24, Y + 0.142, 0, 2.7, 0.012, 0.12, C.hole, { bevel: 0 });
    for (let i = 0; i < 4; i++) { const a = lerp(-0.08, 2.58, i / 4), b = lerp(-0.08, 2.58, (i + 1) / 4); m.box((a + b) / 2, Y + 0.152, 0, b - a, 0.006, 0.035 + 0.012 * ((i * 7) % 3), slit(i), { bevel: 0 }); }
    // One strut below it on the right, the only thing that breaks its outline.
    m.box(0.95, Y - 0.12, -0.42, 1.3, 0.14, 0.09, C.iron, { bevel: 0.03, top: C.steel, bottom: true });
    for (const x of [0.42, 1.48]) m.box(x, Y - 0.12, -0.35, 0.1, 0.12, 0.14, C.iron, { bevel: 0.02, bottom: true });
    m.box(-0.12, Y + 0.02, 0, 0.42, 0.44, 0.8, C.iron, { bevel: 0.06, top: C.steel, bottom: true });
    m.box(0.1, Y + 0.2, 0, 0.06, 0.08, 0.26, jump(1), { bevel: 0.01 });
  }, 'table');
  // The cable: out of the machine, over the edge of the wall and down into the base.
  m.part('cables', -0.62, 0.8, 0, () => m.tube([[-0.62, 0.72, 0, 0.13], [-0.74, 0.94, 0.03, 0.13], [-0.96, 0.92, 0.12, 0.13], [-1.12, 0.6, 0.24, 0.13], [-1.2, 0.1, 0.34, 0.13], [-1.28, -0.5, 0.4, 0.13], [-1.4, -0.92, 0.42, 0.13]], 12, C.rubber), 'table');
  return m;
}

// ---- disc

export const DISC = { mouth: 1.95, up: 0.62, back: 0.2, wheel: 0.66, at: -0.3 };
function disc() {
  const m = new Mesher(), C = colours(), Y = DISC.up, R = DISC.wheel, X = DISC.at;
  block(m, C, 0.94);
  m.part('table', 0, 0, 0, () => {
    // A cast pan: closed round the rear, open toward the barrel.
    m.lathe(0, 0, 0, [[0.92, 0.12, 1], [0.92, 0.3, 1], [0.86, 0.35, 1], [0, 0.35]], 40, C.slate);
    m.at(X, 0, 0, 0, () => m.lathe(0, 0, 0, [[R + 0.18, 0.3, 1], [R + 0.18, 0.6, 1], [R + 0.13, 0.66, 1], [R + 0.05, 0.66, 1], [R + 0.03, 0.62, 1], [R + 0.03, 0.36, 1]], 44, C.slate, { paintFn: (i) => (i === 2 || i === 1 ? C.slateTop : i > 3 ? C.hole : C.slate) }));
    // The bridge over the middle carries the upper bearing: one arm, not across the middle but aslant.
    m.at(X, 0, 0, 0.95, () => { m.box(0.42, 0.84, 0, 0.98, 0.12, 0.2, C.iron, { bevel: 0.04, top: C.steel, bottom: true }); m.box(0.84, 0.7, 0, 0.18, 0.34, 0.26, C.iron, { bevel: 0.04, top: C.steel }); });
    m.cyl(X, 0.8, 0, 0.19, 0.16, 20, C.iron, { bevel: 0.03, top: C.steel, capStart: true });
    m.cyl(X, 0.92, 0, 0.085, 0.08, 14, C.pale, { bevel: 0.02 });
  });
  m.part('wheel', X, 0.6, 0, () => {
    // Solid steel, turned bright; what was drilled out to balance it is the only thing one can follow with the eye.
    m.lathe(X, 0, 0, [[R, 0.42, 1], [R, 0.64, 1], [R - 0.03, 0.67, 1], [R - 0.13, 0.67, 1], [R - 0.15, 0.64, 1], [0.26, 0.64, 1], [0.24, 0.7, 1], [0, 0.7]], 48, C.steel, { paintFn: (i) => (i < 3 ? C.bright : i < 5 ? C.iron : i < 6 ? C.steel : C.pale) });
    for (const [a, r, s] of [[0.2, 0.44, 0.07], [0.52, 0.45, 0.055], [2.5, 0.42, 0.08], [4.1, 0.46, 0.045]]) m.cyl(X + Math.cos(a) * r, 0.644, Math.sin(a) * r, s, 0.004, 14, C.hole, { bevel: 0, top: C.hole });
    m.box(X + R - 0.08, 0.672, 0, 0.1, 0.012, 0.05, C.hole, { bevel: 0 });
  }, 'table');
  // Two shoes of copper that bite the rim: in front beside the barrel, one on each side.
  for (const [name, a] of [['shoeL', 0.62], ['shoeR', -0.62]]) m.part(name, X, 0.6, 0, () => m.at(X, 0, 0, -a, () => {
    m.box(R + 0.1, 0.66, 0, 0.3, 0.24, 0.3, C.copper, { bevel: 0.04, bottom: true }); m.box(R + 0.3, 0.64, 0, 0.2, 0.3, 0.4, C.iron, { bevel: 0.05, top: C.steel, bottom: true });
    m.box(R - 0.03, 0.72, 0, 0.05, 0.12, 0.26, jump(0.9), { bevel: 0 });
  }), 'table');
  m.part('gun', 0, Y, 0, () => {
    // A short slab of a barrel, higher than it is wide, split down the middle.
    for (const s of [-1, 1]) {
      m.box(1.22, Y, s * 0.17, 1.42, 0.5, 0.2, C.blued, { bevel: 0.05, top: C.steel, bottom: true });
      m.box(1.24, Y + 0.02, s * 0.066, 1.4, 0.44, 0.02, C.copperDark, { bevel: 0 });
      m.box(0.7, Y, s * 0.36, 0.44, 0.36, 0.22, C.copper, { bevel: 0.04, bottom: true });
    }
    m.box(1.2, Y - 0.18, 0, 1.4, 0.05, 0.13, C.hole, { bevel: 0 });
    m.box(0.98, Y, 0, 0.3, 0.6, 0.66, C.slate, { bevel: 0.06, top: C.slateTop, bottom: true });
    for (let i = 1; i < 4; i++) { const x0 = lerp(1.14, 1.9, (i - 1) / 3), x1 = lerp(1.14, 1.9, i / 3); m.box((x0 + x1) / 2, Y + 0.12, 0, x1 - x0, 0.02, 0.034, slit(i), { bevel: 0 }); }
  }, 'table');
  return m;
}

export const FORMS = { ship: SHIP, jaws: JAWS, blade: BLADE, disc: DISC };
const MADE = { ship, jaws, blade, disc };
export const buildGun = (form, cap = 4) => new Rig(`railgun-${form}`, MADE[form](), { cap, glows: GLOWS });

// ---- how they move

/** Thrown back within two pictures, a moment of rest, then let forward. `slow` = seconds it takes to come home. */
const thrown = (since, slow) => (since < 0 ? 0 : since < 0.05 ? clamp01(since / 0.05 + 0.4) : 1 - smooth(clamp01((since - 0.16) / slow)));
/** What the wall under it takes of the blow: pressed back once, one swing, still. */
export const jarred = (since) => (since < 0 ? 0 : Math.exp(-since * 7) * Math.cos(since * 20));

export function poseGun(o, form, s) {
  const r = o.put(s), { charge = 0, since = -1 } = s, F = FORMS[form], j = jarred(since), part = (a, b) => smooth(clamp01((charge - a) / (b - a)));
  // The whole block gives a little; the table a little more.
  r.move('block', -0.022 * j, 0, 0).turn('block', 0, 0, 0.008 * j);
  r.move('table', -0.06 * j, -0.015 * Math.max(0, j), 0).turn('table', 0, form === 'disc' ? 0.09 * j : 0, 0.035 * j);
  const hot = since < 0 ? 0 : Math.exp(-since / 0.22), home = form === 'jaws' ? 0.7 : 0.9;
  // In the gap the light creeps forward from the breech, and it is weak until the last moment.
  for (let i = 0; i < 4; i++) r.glow(2 + i, (since >= 0 ? 0 : 0.8 * smooth(clamp01(charge * 4.4 - i)) * (0.25 + 0.75 * charge * charge)) + 2.4 * hot);
  r.glow(1, (since >= 0 ? 0 : 1.3 * part(0.02, 0.2) * (0.4 + 0.6 * charge)) + 2.6 * hot).glow(6, 0);
  // The jaws stay where the shot has thrown them, and loading pushes them home; the others come back by themselves.
  const back = form === 'jaws' ? (since >= 0 ? thrown(Math.min(since, 0.12), home) : 1 - part(0, 0.5)) : thrown(since, home);
  r.move('gun', -F.back * back, 0, 0);
  if (form === 'ship') r.move('cables', -0.2 * back, 0.03 * back, 0).turn('cables', 0, 0, 0.12 * back);
  if (form === 'blade') r.move('cables', -0.05 * back, 0, 0).turn('cables', 0, 0.06 * j, 0.1 * back);
  if (form === 'jaws') r.show('slug', since < 0 && charge > 0.52).move('slug', -0.22 * (1 - part(0.55, 0.75)), 0, 0);
  if (form === 'disc') {
    r.turn('wheel', 0, s.turn || 0, 0);
    const open = 0.09 * (since >= 0 ? clamp01((since - 0.3) / 0.4) : 1 - part(0.86, 0.97)), c = Math.cos(0.62) * open, d = Math.sin(0.62) * open;
    r.move('shoeL', c, 0, d).move('shoeR', c, 0, -d).glow(1, (since >= 0 ? 0 : 1.2 * part(0.86, 1)) + 2 * hot);
  }
  return r.done();
}
