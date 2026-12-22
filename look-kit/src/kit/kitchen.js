// Stove, 2 x 1: a pot on the fire at one end, a chopping board at the other. The cook stands at WORK (+z side).
//   state: { x, z, yaw, mode, hurt, dish: 0..1 how far the meal is (work) }
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, frac, crack } from './common.js';

export const WORK = [0.3, 0.85];
const ENAMEL = paint('#efe3c6', 0.45), ENAMEL_D = paint('#cf6b43', 0.5), STEW = paint('#d9772e', 0.45), POT = paint('#3f7fae', 0.4, 0.1), GREENS = paint('#6bbf3e', 0.6);
export function build({ cap = 2 } = {}) {
  const m = new Mesher();
  m.box(0, 0.24, 0, 1.92, 0.48, 0.9, ENAMEL_D, { top: ENAMEL });
  m.box(0, 0.5, 0, 1.94, 0.06, 0.92, ENAMEL, { bevel: 0.025 });
  // the cooking end: a dark plate, a ring of fire, the pot
  m.box(-0.46, 0.54, -0.02, 0.86, 0.03, 0.78, P.black, { bevel: 0.01 });
  m.cyl(-0.46, 0.557, -0.02, 0.35, 0.012, 20, glowPaint('#ff6a22', 3.2, 2), { bevel: 0 });
  m.cyl(-0.46, 0.565, -0.02, 0.27, 0.01, 18, P.black, { bevel: 0 });
  m.part('pot', -0.46, 0.56, -0.02, () => {
    m.cyl(-0.46, 0.68, -0.02, 0.275, 0.24, 18, POT, { bevel: 0.03 });
    m.cyl(-0.46, 0.802, -0.02, 0.225, 0.012, 16, STEW, { bevel: 0 });
    for (const s of [-1, 1]) m.box(-0.46 + s * 0.31, 0.74, -0.02, 0.1, 0.05, 0.14, tone(POT, 0.7), { bevel: 0.015 });
  });
  m.part('soup', -0.46, 0.8, -0.02, () => {
    for (const [x, z, c] of [[0.09, 0.05, P.cream], [-0.1, 0.03, GREENS], [0.02, -0.12, P.red]]) m.ball(-0.46 + x, 0.807, -0.02 + z, 0.045, 0.03, 0.045, c, { seg: 7, rings: 2, half: true });
    m.at(-0.42, 0.86, 0.02, 0.6, () => m.cyl(0, 0.05, 0, 0.022, 0.34, 6, P.woodL), 0.55); // the ladle
  });
  // the chopping end
  m.box(0.36, 0.555, 0.08, 0.6, 0.05, 0.48, P.woodL);
  m.part('greens', 0.3, 0.58, 0.08, () => {
    for (const [x, z, s] of [[0.18, 0.0, 0.055], [0.24, 0.12, 0.05], [0.28, -0.02, 0.05]]) m.ball(x, 0.585, z, s, s * 0.7, s, GREENS, { seg: 7, rings: 2, half: true });
    for (const [x, z] of [[0.42, 0.14], [0.5, 0.04]]) m.cyl(x, 0.6, z, 0.045, 0.04, 8, P.orange);
  });
  m.part('knife', 0.36, 0.6, 0.0, () => { m.box(0.36, 0.63, -0.04, 0.05, 0.1, 0.26, P.steelL, { bevel: 0.01 }); m.box(0.36, 0.64, 0.14, 0.06, 0.07, 0.13, P.woodD, { bevel: 0.02 }); });
  for (const [x, c] of [[0.18, P.red], [0.32, P.yellow], [0.46, P.green]]) m.cyl(x, 0.6, -0.32, 0.055, 0.14, 8, c, { top: P.cream }); // spice jars
  m.cyl(0.8, 0.545, 0.1, 0.12, 0.04, 14, P.paper, { bevel: 0.01 });
  m.cyl(0.8, 0.585, 0.1, 0.1, 0.04, 14, P.white, { bevel: 0.01 });
  lampOn(m, 0.82, 0.53, -0.32, 0.06);
  m.box(-0.46, 0.24, 0.452, 0.5, 0.2, 0.02, glowPaint('#ff7a2a', 1.6, 2), { bevel: 0 });
  m.part('hurt', 0, 0, 0, () => { blot(m, -0.2, 0.568, 0.24, 0.24, 0.16, 5); crack(m, [[0.62, 0.36], [0.5, 0.2], [0.56, 0.0], [0.44, -0.2]], 0.05, 0.585); m.at(0.1, 0.56, -0.36, 0.3, () => m.box(0, 0, 0, 0.26, 0.04, 0.18, ENAMEL, { bevel: 0.01, bottom: true }), 0.4, 0.2); });
  return new Rig('stove', m, { cap, glows: 2, tints: 2 });
}
export function pose(o, s, t) {
  const r = o.put(s), run = running(s);
  r.glow(2, run ? 1 + 0.12 * Math.sin(t * 9) : 0);
  if (run) {
    r.turn('soup', 0, -t * 1.7).move('pot', Math.sin(t * 17) * 0.004, 0, Math.cos(t * 15) * 0.004);
    const c = Math.abs(Math.sin(t * 6)); r.move('knife', 0.05 * Math.sin(t * 1.1), c * 0.07, 0).turn('knife', -0.18 * c);
  } else r.turn('knife', 0, 0.5, 1.35).move('knife', 0.22, 0, 0.1);
  if (s.hurt) r.turn('pot', 0.05, 0, 0.09).turn('soup', 0.05, 0, 0.09);
  r.show('greens', s.mode !== 'nopower').show('hurt', !!s.hurt);
  setLamp(r, s, t);
  r.done();
}
export function air(fx, s, t) {
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
  if (running(s)) for (let i = 0; i < 6; i++) {
    const u = t / 1.9 + i / 6, k = frac(u), n = Math.floor(u) * 6 + i, [x, z] = at(-0.46 + Math.sin(n * 2.3) * 0.12, -0.02 + Math.cos(n * 1.9) * 0.1);
    fx.smoke(x + k * 0.1, 0.9 + k * 0.8, z - k * 0.1, 0.22 + k * 0.55, [0.8, 0.78, 0.74], 1, 0.3 * Math.min(1, k * 5) * (1 - k), n, n, 0.7);
  }
  if (s.hurt) { const [x, z] = at(-0.2, 0.2); hurtAir(fx, x, 0.6, z, t, 4); }
}
export const size = [2, 1], gap = 2.4;
export const states = [{ mode: 'idle' }, { mode: 'work' }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }];
