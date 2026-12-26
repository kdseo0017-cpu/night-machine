// The railgun on trial: one machine of two parts on a block of wall of 2 x 3 tiles. Forward is +x, the top of the wall is
// y = 0, the middle of the ring is the origin.
//   front, 2 x 2: a ring, a high neck, an angular turret, and two long rails side by side with an open slot between them.
//                 Only this turns, all the way round, clear over the small turrets that stand beside it.
//   rear,  2 x 1: a low deck in one piece with the ring's base: capacitors, fins, cables into the neck, and the slots for
//                 the flat chips that hold its charge.
//
//   state: { x, y, z, yaw: of the base, turn: of the turret against the base, charge: 0..1, since: seconds since it fired
//            (-1 = not yet), store: 0..1 light of each chip }
import { clamp01, lerp, Mesher, own, Rig, slots, smooth, tone } from '../../../src/ui/look/models/kit/kit.js';

/** Tiles: from the middle of the ring to the mouth, its height over the wall, how far the rails slide back, half the slot. */
export const GUN = { mouth: 3.7, up: 1.12, back: 0.5, gap: 0.25, from: 0.62, ribs: 22 };
const N = GUN.ribs, PITCH = (GUN.mouth - 0.22 - GUN.from) / N;
const noise = (i, k = 0) => Math.abs(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1;
/** Every groove of each rail has a light and a colour of its own; the last two channels are the breech and the chips. */
const BREECH = 2 * N + 1, CHIPS = 2 * N + 2;
const groove = (i, k = 1) => ({ c: [k, k, k], r: 0.5, m: 0, g: i + 1, t: i + 1 });
const breech = { c: [1, 1, 1], r: 0.4, m: 0, g: BREECH, t: BREECH };
const chip = (k) => ({ c: [0.012 * k, 0.15 * k, 0.85 * k], r: 0.4, m: 0, g: CHIPS, t: 0 });

function colours() {
  const C = slots('railgun');
  return {
    hole: tone(C.dark, 0.1), black: tone(C.dark, 0.55), iron: tone(C.metal, 0.42), steel: tone(C.metal, 0.8), bright: tone(C.light, 1.3),
    hull: own('#515c68', 0.74, 0.1), roof: own('#64707c', 0.7, 0.1), low: own('#39424c', 0.76, 0.12), worn: own('#8b949b', 0.5, 0.35),
    base: own('#33393f', 0.72, 0.2), baseTop: own('#444b52', 0.66, 0.25), gun: own('#23272d', 0.5, 0.45), gunTop: own('#3b424a', 0.44, 0.5), cap: own('#2f353c', 0.52, 0.4),
    copper: own('#a8653a', 0.42, 0.6), copperDark: own('#6e4630', 0.55, 0.5), rubber: own('#1b1d20', 0.85, 0), can: own('#59616a', 0.5, 0.35),
  };
}
const cut = (x0, x1, b, k) => [[x1, -b + k], [x1, b - k], [x1 - k, b], [x0 + k, b], [x0, b - k], [x0, -b + k], [x0 + k, -b], [x1 - k, -b]];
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
    if (C) m.tube([[...D, 0.011], [...E, 0.011]], 4, C, { cap: false });
  }
  face(high.map(([x, z], i) => [x, at(y1, i), z]), top);
}
const flip = (o) => o.map(([x, z]) => [x, -z]);

function model() {
  const m = new Mesher(), C = colours(), Y = GUN.up, G = GUN.gap, W = 0.29, T = 0.5;
  m.part('base', 0, 0, 0, () => {
    // One slab under both parts: the ring's base and the deck are one piece.
    m.prism(cut(-2.96, 0.97, 0.97, 0.12), -0.02, 0.1, C.base, { bevel: 0.03, top: C.baseTop });
    m.lathe(0, 0, 0, [[0.93, 0.08, 1], [0.93, 0.19, 1], [0.86, 0.23, 1], [0.7, 0.23, 1], [0.66, 0.3, 1], [0.6, 0.46, 1], [0.52, 0.46, 1]], 44, C.iron, { paintFn: (i) => (i < 2 ? C.steel : i < 4 ? C.iron : C.low) });
  });
  m.part('deck', -2, 0, 0, () => {
    // Seen from above it is a low, flat machine: chips at its rear edge, cans on one side, fins on the other.
    hood(m, [[-2.9, -0.9], [-1.06, -0.9], [-1.06, 0.9], [-2.9, 0.9]], [[-2.86, -0.86], [-1.12, -0.86], [-1.12, 0.86], [-2.86, 0.86]], 0.08, 0.24, C.low, C.hull);
    // The cassette: a strong box with four slots; the chips stand out of it a little, so that a hand can take them.
    m.box(-2.48, 0.31, 0, 0.5, 0.17, 1.62, C.base, { bevel: 0.035, top: C.baseTop });
    for (let i = 0; i < 4; i++) {
      const z = -0.6 + i * 0.4;
      m.box(-2.52, 0.397, z, 0.38, 0.012, 0.29, C.hole, { bevel: 0 });
      m.part(`chip${i}`, -2.6, 0.38, z, () => { m.box(-2.6, 0.395, z, 0.46, 0.05, 0.24, C.can, { bevel: 0.012, bottom: true }); m.box(-2.47, 0.424, z, 0.12, 0.012, 0.15, chip(1), { bevel: 0 }); m.box(-2.8, 0.424, z, 0.05, 0.012, 0.16, C.black, { bevel: 0 }); }, 'deck');
    }
    // Three cans of unequal length lie across, tied down by one strap.
    for (const [x, z0, z1] of [[-2.02, 0.06, 0.78], [-1.71, 0.02, 0.78], [-1.41, 0.2, 0.78]]) { m.cyl(x, 0.34, (z0 + z1) / 2, 0.135, z1 - z0, 16, C.can, { axis: 'z', bevel: 0.03, capStart: true }); m.cyl(x, 0.34, z0 - 0.03, 0.05, 0.06, 10, C.copper, { axis: 'z', bevel: 0.01, capStart: true }); }
    m.box(-1.71, 0.478, 0.52, 0.86, 0.02, 0.09, C.iron, { bevel: 0.006 });
    // The fins stand in a trough, and it is dark between them: what is hot goes out here.
    m.box(-1.72, 0.25, -0.5, 0.86, 0.03, 0.6, C.hole, { bevel: 0 });
    for (let i = 0; i < 8; i++) m.box(-1.72, 0.34, -0.76 + i * 0.074, 0.82, 0.17, 0.022, C.iron, { bevel: 0, top: C.steel });
  });
  m.part('cables', -1.1, 0.3, 0, () => { cable(m, [-1.41, 0.36, 0.14], [-0.55, 0.36, 0.2], 0.085, -0.1, C.rubber); cable(m, [-1.75, 0.36, -0.06], [-0.55, 0.38, -0.04], 0.085, -0.12, C.rubber); cable(m, [-1.3, 0.3, -0.34], [-0.5, 0.34, -0.3], 0.06, -0.09, C.rubber); }, 'base');
  m.part('table', 0, 0, 0, () => {
    // The neck: high enough for the rails to pass over whatever stands on the walls beside it.
    m.lathe(0, 0, 0, [[0.5, 0.4, 1], [0.5, 0.66, 1], [0.62, 0.76, 1], [0.86, 0.8, 1], [0, 0.8]], 32, C.iron);
    // The turret: two halves of plain sloping plate, broad and low. The gun lies in the cleft, open to the sky.
    const low = [[1.08, 0.56], [0.7, 1.04], [-0.5, 1.1], [-1.06, 0.8], [-1.06, 0.56]], high = [[0.36, 0.56], [0.22, 0.7], [-0.44, 0.76], [-0.7, 0.68], [-0.7, 0.56]], y1 = [1.34, 1.34, 1.5, 1.5, 1.5];
    for (const f of [(o) => o, flip]) hood(m, f(low), f(high), 0.76, y1, C.hull, C.roof, C.worn);
    m.box(0, 0.8, 0, 1.9, 0.06, 1.14, C.hole, { bevel: 0 });
    // Slides on which the gun is thrown back.
    for (const s of [-1, 1]) m.box(0.0, 0.85, s * 0.4, 2.0, 0.05, 0.1, C.bright, { bevel: 0.01 });
    // A hatch on one side, the sight's window on the other; fins at the rear of both halves.
    m.box(-0.2, 1.475, 0.66, 0.24, 0.03, 0.14, C.hull, { bevel: 0.01 });
    m.at(0.6, 1.12, -0.86, 0, () => m.box(0, 0, 0, 0.18, 0.1, 0.1, C.hole, { bevel: 0.02 }));
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.box(-1.0, 1.12, s * (0.6 + i * 0.075), 0.42, 0.4 - i * 0.04, 0.026, C.iron, { bevel: 0, top: C.steel });
  });
  m.part('gun', 0, Y, 0, () => {
    const x0 = -0.62, x1 = GUN.mouth, mid = (x0 + x1) / 2, top = Y + T / 2;
    for (const s of [-1, 1]) {
      const z = s * (G + W / 2);
      // A rail: one long deep beam, heavier over its rear half, plain toward the mouth.
      m.box(mid, Y, z, x1 - x0, T, W, C.gun, { bevel: 0.045, top: C.gunTop, bottom: true });
      hood(m, [[-0.5, z - 0.12], [2.05, z - 0.12], [2.3, z - 0.06], [2.3, z + 0.06], [2.05, z + 0.12], [-0.5, z + 0.12]], [[-0.44, z - 0.085], [2.02, z - 0.085], [2.18, z - 0.04], [2.18, z + 0.04], [2.02, z + 0.085], [-0.44, z + 0.085]], top - 0.005, top + 0.055, C.cap, C.cap);
      // Edges rubbed bright: at night they are what one sees of the rails.
      for (const e of [-1, 1]) m.tube([[-0.5, top - 0.008, z + e * (W / 2 - 0.012), 0.013], [3.4, top - 0.008, z + e * (W / 2 - 0.012), 0.013]], 5, C.worn, { cap: false });
      m.box(3.0, top + 0.012, z + s * 0.03, 0.7, 0.03, 0.12, C.cap, { bevel: 0.01 });
      // The head at the mouth: a cast shoe, cut off aslant, with one lug.
      m.prism([[3.36, s * G], [x1, s * G], [x1 - 0.12, s * (G + W + 0.05)], [3.36, s * (G + W + 0.05)]], Y - T / 2 - 0.02, top + 0.04, C.iron, { bevel: 0.03, top: C.steel });
      m.cyl(3.52, top + 0.035, s * (G + 0.17), 0.045, 0.03, 8, C.black, { bevel: 0.008 });
      // The inner face: ribs of copper and steel, close together, and a groove between every two.
      for (let i = 0; i < N; i++) {
        const x = GUN.from + i * PITCH;
        m.box(x, Y - 0.01, s * (G - 0.045), 0.07, 0.36, 0.09, i % 3 === 2 ? C.steel : C.copper, { bevel: 0.008 });
        // No groove is as wide or as deep as the next: the current has eaten at them.
        const q = noise(i, s + 2), w = (PITCH - 0.066) * (0.35 + 0.65 * q);
        m.box(x + PITCH / 2 + (q - 0.5) * 0.02, Y - 0.04 - 0.1 * noise(i, s + 5), s * (G - 0.02 - 0.03 * noise(i, s + 9)), w, 0.3, 0.05, groove(i + (s > 0 ? N : 0)), { bevel: 0 });
      }
    }
    // The bottom of the slot: dark metal that takes a little of the light above it.
    m.box(mid + 0.2, Y - 0.25, 0, x1 - x0 - 0.5, 0.03, 2 * G, C.hole, { bevel: 0 });
    for (let i = 0; i < N; i++) for (const s of [-1, 1]) m.box(GUN.from + (i + 0.25) * PITCH, Y - 0.23, s * (G - 0.11) * 0.62, PITCH, 0.01, 0.1 + 0.06 * noise(i, s + 3), groove(i + (s > 0 ? N : 0), 0.16), { bevel: 0 });
    // Two yokes under the rails keep them apart.
    for (const [x, w] of [[1.35, 0.26], [2.75, 0.18]]) m.box(x, Y - 0.3, 0, w, 0.12, 1.12, C.iron, { bevel: 0.03, bottom: true });
    // The breech.
    m.box(-0.62, Y, 0, 0.36, 0.56, 0.86, C.iron, { bevel: 0.06, top: C.steel, bottom: true });
    m.box(-0.38, Y + 0.05, 0, 0.14, 0.3, 0.42, C.copper, { bevel: 0.03 });
    m.box(-0.29, Y + 0.12, 0, 0.05, 0.14, 0.24, breech, { bevel: 0.01 });
    m.cyl(-0.9, Y, 0, 0.17, 0.26, 16, C.steel, { axis: 'x', bevel: 0.03, capStart: true });
  }, 'table');
  // The slug lies in sight, pointed, until it is gone.
  m.part('slug', 0, Y, 0, () => { m.cyl(-0.02, Y + 0.08, 0, 0.088, 0.44, 14, C.copper, { axis: 'x', bevel: 0.012, capStart: true }); m.cyl(0.34, Y + 0.08, 0, 0.088, 0.28, 14, C.bright, { axis: 'x', r2: 0.012, bevel: 0 }); m.cyl(0.1, Y + 0.08, 0, 0.096, 0.05, 14, C.steel, { axis: 'x', bevel: 0.01, capStart: true }); }, 'gun');
  return m;
}
export const buildGun = (cap = 2) => new Rig('railgun', model(), { cap, glows: CHIPS, tints: BREECH + 1 });

// ---- how it moves

/** Thrown back within two pictures, held there for a moment, then let forward. */
const thrown = (since) => (since < 0 ? 0 : since < 0.05 ? clamp01(since / 0.05 + 0.4) : 1 - smooth(clamp01((since - 0.22) / 1.1)));
/** What the block under it takes of the blow: pressed back once, one swing, still. */
export const jarred = (since) => (since < 0 ? 0 : Math.exp(-since * 7) * Math.cos(since * 20));
/** Electric blue to blinding blue-white. */
const BLUE = [0.012, 0.2, 1.0], WHITE = [0.5, 0.8, 1.1];
/** Seconds after the shot -> the colour of a rib that cools: blue-white, violet for a moment, dull dark red, black. */
export function cooling(t) {
  const a = Math.exp(-t / 0.09), b = Math.exp(-t / 0.16), c = Math.exp(-t / 0.95) * smooth(clamp01((t - 0.3) / 0.5));
  return [2.2 * a * WHITE[0] + 0.02 * b + 0.42 * c, 2.2 * a * WHITE[1] + 0.24 * b + 0.03 * c, 2.2 * a * WHITE[2] + 1.2 * b + 0.012 * c];
}
/** How far the light has come, 0..1 of the ribs: slow at the breech, faster and faster. */
export const front = (charge) => 0.02 + 1.03 * charge ** 2.1;

export function poseGun(o, s) {
  const r = o.put(s), { charge = 0, since = -1, turn = 0, store = 1 } = s, j = jarred(since), c = Math.cos(turn), d = Math.sin(turn), far = front(charge);
  // The block gives a little toward where it was pushed; the turret a little more.
  r.move('base', -0.055 * j * c, 0, 0.055 * j * d);
  r.turn('table', 0, turn, 0).move('table', -0.1 * j * c, -0.02 * Math.max(0, j), 0.1 * j * d);
  r.move('gun', -GUN.back * thrown(since), 0, 0);
  const loud = since < 0 && charge > 0, clock = charge * 1.1, blaze = smooth(clamp01((charge - 0.636) / 0.364)) ** 1.4;
  for (let n = 0; n < 2 * N; n++) {
    const i = n % N, side = n < N ? 0 : 1, at = (i + 0.5) / N; let q = [0, 0, 0];
    if (since >= 0) { const w = 0.35 + 1.0 * noise(i, side + 11), k = cooling(since * (0.8 + 0.6 * noise(i, side + 4))); q = k.map((v) => v * w * (0.45 + 0.55 * at)); }
    else if (loud) {
      // Waves run through it toward the mouth, faster with the charge; each groove takes them in its own way, and all
      // are brighter the nearer they are to the mouth. Behind a wave it is nearly dark again.
      const on = smooth(clamp01((far - at) * N * 0.8 + 0.4)), fresh = on * Math.exp(-Math.max(0, far - at) * 9);
      const run = 0.5 + 0.5 * Math.sin((at * 2.3 - clock * (2.2 + 2.2 * charge)) * 6.283 + side * 1.1 + noise(i, side) * 1.6), own = 0.4 + 0.75 * noise(i, side + 7) ** 1.5;
      const k = on * (0.3 + 0.85 * at ** 1.3) * own * (0.25 + 1.5 * run * run) * (0.8 + 0.7 * charge ** 3 + 7.5 * blaze) + (0.5 + blaze) * fresh, white = clamp01(fresh * 0.35 + (k - 1.6) * 0.2 + 0.35 * blaze);
      q = BLUE.map((v, z) => k * lerp(v, WHITE[z], white));
    }
    r.glow(n + 1, 1).tint(n + 1, ...q);
  }
  const b = since >= 0 ? 3 * Math.exp(-since / 0.1) : loud ? 0.4 + 2.4 * charge : 0;
  r.glow(BREECH, 1).tint(BREECH, b * lerp(BLUE[0], WHITE[0], charge), b * lerp(BLUE[1], WHITE[1], charge), b);
  r.glow(CHIPS, store * (0.9 - 0.75 * (since < 0 ? smooth(charge) : Math.exp(-since / 0.6))));
  // The next slug is pushed in from the breech while the rails come home.
  const ready = since < 0 ? 1 : smooth(clamp01((since - 1.5) / 0.4));
  r.show('slug', ready > 0.02).move('slug', -0.5 * (1 - ready), 0, 0);
  return r.done();
}
