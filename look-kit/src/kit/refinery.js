// Refinery, 1 x 2: makes chemfuel or polymer, one at a time.
//   state: { x, z, yaw, mode, hurt, product: 'chemfuel' | 'polymer' }: its sight glass is orange or violet
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, frac } from './common.js';

export const WORK = [0, 1.32];
const TANK = paint('#2f8f98', 0.4, 0.15), TANK_L = tone(TANK, 1.3), PIPE = paint('#d08038', 0.32, 0.6);
const COL = { chemfuel: [1, 0.27, 0.03], polymer: [0.42, 0.14, 1] };
export function build({ cap = 2 } = {}) {
  const m = new Mesher();
  m.box(0, 0.06, 0, 0.94, 0.12, 1.94, P.steelD);
  // the tall tank at the back, a round window in its lid
  m.cyl(0, 0.46, -0.47, 0.43, 0.72, 18, TANK, { top: TANK_L });
  m.cyl(0, 0.62, -0.47, 0.445, 0.07, 18, P.steelL, { cap: false });
  m.cyl(0, 0.84, -0.47, 0.29, 0.06, 18, P.steelL, { bevel: 0.02 });
  m.cyl(0, 0.876, -0.47, 0.22, 0.012, 16, glowPaint('#ffffff', 1.5, 2, 2), { bevel: 0 });
  m.part('stir', 0, 0.88, -0.47, () => { m.box(0, 0.888, -0.47, 0.42, 0.014, 0.05, P.steelD, { bevel: 0 }); m.cyl(0, 0.9, -0.47, 0.05, 0.03, 8, P.steelL); });
  // copper pipes to two small flasks and the filling place at the front
  m.tube([[0.34, 0.66, -0.3, 0.055], [0.4, 0.66, 0.0, 0.055], [0.36, 0.6, 0.24, 0.055], [0.24, 0.52, 0.36, 0.055]], 8, PIPE, { cap: false });
  m.tube([[-0.34, 0.66, -0.3, 0.045], [-0.39, 0.64, 0.02, 0.045], [-0.3, 0.55, 0.26, 0.045]], 8, PIPE, { cap: false });
  for (const [x, z, rr] of [[0.22, 0.42, 0.19], [-0.23, 0.36, 0.16]]) {
    m.cyl(x, 0.3, z, rr, 0.4, 14, TANK, { top: TANK_L });
    m.cyl(x, 0.51, z, rr * 0.6, 0.02, 12, glowPaint('#ffffff', 0.9, 2, 2), { bevel: 0 });
  }
  m.part('wheel', -0.23, 0.5, 0.72, () => { m.cyl(-0.23, 0.42, 0.72, 0.12, 0.05, 10, P.red); m.cyl(-0.23, 0.45, 0.72, 0.045, 0.03, 8, P.steelL); m.box(-0.23, 0.45, 0.72, 0.2, 0.02, 0.04, P.cream, { bevel: 0 }); });
  m.cyl(-0.23, 0.26, 0.72, 0.04, 0.3, 6, PIPE);
  m.box(0.2, 0.15, 0.76, 0.42, 0.08, 0.34, P.black);
  m.part('can', 0.2, 0.2, 0.76, () => m.box(0.2, 0.31, 0.76, 0.28, 0.24, 0.2, tintBox(), { bevel: 0.05 }));
  lampOn(m, -0.38, 0.13, 0.42, 0.055);
  m.part('hurt', 0, 0, 0, () => { blot(m, -0.27, 0.826, -0.26, 0.12, 0.1, 3); blot(m, 0.22, 0.13, 0.16, 0.18, 0.14, 4); m.at(0.4, 0.4, 0.62, 0.8, () => m.tube([[-0.14, 0, 0, 0.045], [0, 0.03, 0, 0.045], [0.12, -0.05, 0.03, 0.045]], 7, PIPE), 0, 0.2); });
  return new Rig('refinery', m, { cap, glows: 2, tints: 4 });
}
function tintBox() { return { c: [1, 1, 1], r: 0.4, m: 0.05, g: 0, t: 3 }; }
export function pose(o, s, t) {
  const r = o.put(s), run = running(s), c = COL[s.product] || COL.chemfuel, k = frac(t / 5);
  r.tintA(2, c).tint(3, c[0] * 0.75 + 0.05, c[1] * 0.75 + 0.02, c[2] * 0.75 + 0.02);
  r.glow(2, run ? 1 + 0.2 * Math.sin(t * 2.6) : s.mode === 'nopower' ? 0.05 : 0.25);
  r.turn('stir', 0, run ? -t * 2.6 : 0.5).turn('wheel', 0, run ? t * 0.9 : 0);
  const f = run ? Math.min(1, k * 1.6) : 1;
  r.size('can', 0.55 + 0.45 * f, 0.2 + 0.8 * f, 0.55 + 0.45 * f);
  r.show('hurt', !!s.hurt);
  setLamp(r, s, t);
  r.done();
}
export function air(fx, s, t) {
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
  if (running(s)) { const [x, z] = at(0, -0.47), k = COL[s.product] || COL.chemfuel; fx.flash(x, 1.25, z, 1.8, k, 0.9); for (let i = 0; i < 4; i++) { const u = t / 2 + i / 4, a = frac(u), n = Math.floor(u) * 4 + i, [px, pz] = at(-0.23, 0.36); fx.smoke(px, 0.6 + a * 0.7, pz, 0.2 + a * 0.45, [0.7, 0.72, 0.74], 1, 0.25 * (1 - a) * Math.min(1, a * 5), n, n, 0.6); } }
  if (s.hurt) { const [x, z] = at(-0.27, -0.26); hurtAir(fx, x, 0.85, z, t, 9); }
}
export const size = [1, 2];
export const states = [{ mode: 'idle' }, { mode: 'work', product: 'chemfuel' }, { mode: 'work', product: 'polymer' }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }];
