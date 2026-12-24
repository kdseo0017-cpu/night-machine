// The mushroom rack: three steps in a heavy dark frame [director 2026-12-24], each a deep tray of earth that lies well
// below the rim, so that one sees a rack with something in it and not a patch of ground. No lamp, no power.
//   state: { x, z, yaw, grow: 0..1, below 0 = nothing is sown yet: bare steel trays, hurt }
// Young caps are ivory; ripe ones turn the coral with pale dots that the harvested mushrooms have (goods.js).
import { hash2, vnoise } from '../core/rng.js';
import { clamp01, Mesher, mixPaint, own, Rig, rng, smooth, TAU, tone } from './kit.js';

/** Half the rack, its outer walls, the wall between two steps, how deep the trays are; the walls inside lie a little lower. */
const HALF = 0.47, OUT = 0.072, DIVIDER = 0.036, DEEP = 0.095, SINK = 0.02;
/** The steps from the back to the front: from, to, height. */
const STEPS = [[-0.47, -0.162, 0.38], [-0.162, 0.162, 0.29], [0.162, 0.47, 0.2]];
/** The caps: step, x, z from the middle of the step, radius. */
const CAPS = [
  [0, -0.31, 0.02, 0.09], [0, -0.1, -0.035, 0.074], [0, 0.09, 0.03, 0.092], [0, 0.3, -0.015, 0.082],
  [1, -0.33, -0.02, 0.078], [1, -0.14, 0.02, 0.095], [1, 0.1, -0.03, 0.078], [1, 0.31, 0.015, 0.092],
  [2, -0.29, 0.01, 0.094], [2, -0.075, -0.03, 0.076], [2, 0.13, 0.015, 0.09], [2, 0.33, -0.02, 0.076],
];
const FRAME = own('#3d434a', 0.6, 0.1), EDGE = own('#2e3237', 0.7, 0.1), INSIDE = own('#24272b', 0.8, 0.05), PAN = own('#5b626a', 0.55, 0.15), PAN_D = own('#4a5058', 0.6, 0.15), SOIL = own('#584d43', 1);
/** The skin of a cap, and what stays pale on it: its rim and its dots. Both are tinted. */
const SKIN = { ...own('#ffffff', 0.7), t: 1 }, PALE = { ...own('#ffffff', 0.8), t: 2 }, STEM = own('#8f8069', 0.85);
const linear = (hex) => own(hex).c;
const IVORY = linear('#cdbfa8'), IVORY_RIM = linear('#a3937a'), CORAL = linear('#8a4a3c'), DOT = linear('#b9a88c');
/** From this share of its growth on a cap turns; at 1 it is ripe. */
const TURNS = 0.93;

function mushroom(m, q) {
  const seg = q > 0.082 ? 10 : 8;
  m.lathe(0, 0, 0, [[q * 0.92, q * 0.3], [q, q * 0.54], [q * 0.8, q * 0.96], [q * 0.42, q * 1.15], [0, q * 1.2]], seg, SKIN, { paintFn: (i) => (i ? SKIN : PALE) });
  m.cyl(0, q * 0.15, 0, q * 0.45, q * 0.4, 6, STEM, FLAT);
  const n = q > 0.088 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const a = i * 2.3 + q * 90, d = i ? 0.6 : 0.14, r = q * (i ? 0.17 : 0.24), up = q * (i ? 1.07 : 1.2);
    m.cyl(Math.cos(a) * q * d, up, Math.sin(a) * q * d, r, 0.008, 6, PALE, FLAT);
  }
}
const FLAT = { bevel: 0 };
/** The earth of a tray: smooth, a little uneven, darker where it meets the steel. */
function earth(m, x0, z0, x1, z1, y, seed) {
  const nx = Math.round((x1 - x0) / 0.075), nz = Math.max(3, Math.round((z1 - z0) / 0.075)), ids = [];
  const high = (x, z) => 0.02 * (vnoise(x * 7 + seed, z * 7, 3) - 0.5);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const rim = i === 0 || j === 0 || i === nx || j === nz, x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, e = 0.03;
    const k = (rim ? 0.62 : 1) * (0.94 + 0.12 * vnoise(x * 5 + seed, z * 5, 4)) * (0.95 + 0.1 * hash2(i + seed * 7, j, 5));
    ids.push(m.v(x, y + high(x, z) - (rim ? 0.012 : 0), z, (high(x - e, z) - high(x + e, z)) / (2 * e), 1, (high(x, z - e) - high(x, z + e)) / (2 * e), tone(SOIL, k)));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; m.q(ids[a + nx + 1], ids[a + nx + 2], ids[a + 1], ids[a]); }
}

export function build({ cap = 1 } = {}) {
  const m = new Mesher(), last = STEPS.length - 1;
  STEPS.forEach(([a, b, y], i) => m.part(`tray${i}`, 0.44, y, (a + b) / 2, () => {
    const front = i === last ? OUT : DIVIDER, back = i === 0 ? OUT : 0, x0 = -HALF + OUT, x1 = HALF - OUT, z0 = a + back, z1 = b - front, low = y - DEEP, mid = (z0 + z1) / 2;
    const wall = (cx, cz, sx, sz) => m.box(cx, y / 2, cz, sx, y, sz, FRAME, { bevel: 0.01 });
    for (const s of [-1, 1]) wall(s * (HALF - OUT / 2), (a + b) / 2, OUT, b - a);
    if (i === last) wall(0, b - front / 2, 2 * HALF, front);
    else m.box(0, (y - SINK) / 2, b - front / 2, 2 * HALF - 0.02, y - SINK, front, FRAME, { top: EDGE, bevel: 0.008 });
    if (back) wall(0, a + back / 2, 2 * HALF, back);
    // The dark inside of the walls, and the ground of the tray with its long ribs.
    m.quad([x0, y - 0.008, z0], [x1, y - 0.008, z0], [x1, low, z0 + 0.004], [x0, low, z0 + 0.004], [0, 0.4, 1], INSIDE);
    m.plane(0, low - 0.03, mid, x1 - x0, z1 - z0, PAN_D);
    for (const k of [0.3, 0.7]) m.box(0, low - 0.028, z0 + (z1 - z0) * k, x1 - x0 - 0.08, 0.02, 0.045, PAN, { bevel: 0.008 });
    m.part(`soil${i}`, 0, low, mid, () => earth(m, x0, z0, x1, z1, low, i * 2 + 1), `tray${i}`);
    CAPS.forEach(([step, x, dz, q], k) => {
      if (step === i) m.part(`cap${k}`, x, low, mid + dz, () => m.at(x, low - q * 0.22, mid + dz, k * 1.3, () => mushroom(m, q)), `tray${i}`);
    });
  }));
  // Broken: what was thrown out of the top tray.
  m.part('spill', 0, 0, 0, () => { const r = rng(8); for (let i = 0; i < 14; i++) m.cyl((r() - 0.5) * 0.7, STEPS[1][2] + 0.01, STEPS[1][0] + 0.05 + r() * 0.2, 0.02 + r() * 0.03, 0.02, 6, SOIL, { bevel: 0.006, turn: r() * TAU }); });
  return new Rig('mushroom', m, { cap, tints: 3 });
}

const mix = (a, b, k, light) => a.map((v, i) => (v + (b[i] - v) * k) * light);
export function pose(o, s) {
  const grow = s.grow ?? 1, bare = grow < 0, g = clamp01(grow), r = o.put(s);
  // Every second rack has its flush the other way round, so that a row of them makes no pattern.
  const side = (Math.floor(s.x || 0) + Math.floor(s.z || 0)) % 2 === 0 ? 1 : -1, swell = 0.4 + 0.6 * g * g;
  STEPS.forEach((_, i) => r.show(`soil${i}`, !bare));
  CAPS.forEach(([step, x, , q], i) => {
    // The large ones come first, the small ones later; all swell most at the end.
    const from = q > 0.088 ? 0.08 : q > 0.078 ? 0.3 : 0.5, k = bare ? 0 : clamp01((g - from) * 6) * swell;
    r.move(`cap${i}`, (side - 1) * x).size(`cap${i}`, s.hurt && step === 0 && i % 3 ? 0 : k);
  });
  // What is young is still half in the earth and takes its colour.
  const pale = 0.62 + 0.38 * g * g, ripe = smooth((g - TURNS) / (1 - TURNS));
  r.tint(1, ...mix(IVORY, CORAL, ripe, pale)).tint(2, ...mix(mix(IVORY, IVORY_RIM, 0.35, 1), DOT, ripe, pale));
  r.show('spill', !!s.hurt && !bare);
  if (s.hurt) r.turn('tray0', 0.06, 0.3, 0.05).move('tray0', -0.03, 0.03, 0.03);
  r.done();
}
