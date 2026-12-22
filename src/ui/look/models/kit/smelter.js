// Smelter, 1 x 2: melts ore into steel by itself. The furnace is at the -z end, the bars are cast at the +z end.
//   state: { x, z, yaw, mode, hurt }
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, frac, lerp } from './common.js';

const BRICK = paint('#b4583a', 0.75), BRICK_D = tone(BRICK, 0.7), BAR = paint('#9fb6d4', 0.3, 0.55), HOT = glowPaint('#ff7a22', 3.0, 2), CORE = glowPaint('#ffd28a', 5, 2);
export function build({ cap = 3 } = {}) {
  const m = new Mesher();
  m.box(0, 0.06, 0, 0.94, 0.12, 1.94, P.steelD);
  // the furnace: a round brick tower with iron bands; its open mouth glows behind a grate
  m.cyl(0, 0.38, -0.47, 0.46, 0.56, 16, BRICK, { r2: 0.42, top: BRICK_D });
  m.cyl(0, 0.52, -0.47, 0.45, 0.08, 16, P.iron, { cap: false });
  m.cyl(0, 0.675, -0.47, 0.36, 0.05, 16, P.iron, { bevel: 0.015 });
  m.cyl(0, 0.702, -0.47, 0.27, 0.012, 16, HOT, { bevel: 0 });
  m.cyl(0, 0.706, -0.47, 0.12, 0.012, 12, CORE, { bevel: 0 });
  for (let i = -1; i <= 1; i++) m.box(0, 0.73, -0.47 + i * 0.16, i ? 0.44 : 0.56, 0.05, 0.05, P.steelD, { bevel: 0.015 });
  m.box(0.33, 0.62, -0.83, 0.2, 0.96, 0.2, BRICK_D, { top: P.black }); // the flue
  m.box(0.33, 1.0, -0.83, 0.26, 0.1, 0.26, P.iron);
  // the runner and three moulds
  m.box(0, 0.2, 0.0, 0.16, 0.16, 0.22, P.iron);
  m.box(0, 0.285, 0.02, 0.08, 0.01, 0.24, HOT, { bevel: 0 });
  m.box(0, 0.18, 0.52, 0.84, 0.16, 0.82, P.iron, { top: P.black });
  for (let i = 0; i < 3; i++) {
    const z = 0.28 + i * 0.25;
    m.box(0, 0.262, z + 0.125, 0.78, 0.06, 0.04, P.steelD, { bevel: 0.012 });
    m.box(-0.05, 0.27, z, 0.54, 0.05, 0.17, glowPaint(['#ffb45a', '#ff7a2a', '#ff4a18'][i], [3.2, 1.9, 0.9][i], 3 + i), { bevel: 0.02 });
    m.part(`bar${i}`, -0.05, 0.27, z, () => m.box(-0.05, 0.285, z, 0.56, 0.08, 0.18, tone(BAR, 0.8 + i * 0.12), { bevel: 0.025 }));
  }
  lampOn(m, 0.36, 0.26, 0.52, 0.06);
  m.part('hurt', 0, 0, 0, () => {
    blot(m, -0.24, 0.667, -0.18, 0.14, 0.1, 3);
    for (const [x, z, a] of [[-0.38, -0.12, 0.4], [-0.44, 0.06, 1.1], [-0.3, 0.02, 2]]) m.at(x, 0.2, z, a, () => m.box(0, 0, 0, 0.16, 0.09, 0.1, BRICK, { bevel: 0.02, bottom: true }), 0.3, 0.2);
    blot(m, 0.2, 0.3, 0.7, 0.2, 0.14, 9);
  });
  return new Rig('smelter', m, { cap, glows: 5, tints: 2 });
}
export function pose(o, s, t) {
  const r = o.put(s), run = running(s), fl = 1 + 0.12 * Math.sin(t * 6.1) + 0.08 * Math.sin(t * 13.7);
  r.glow(2, run ? fl : s.mode === 'nopower' ? 0.03 : 0.2);
  // a bar is poured, cools from yellow to red to blue steel, and moves on one mould
  const k = frac(t / 3);
  for (let i = 0; i < 3; i++) {
    const hot = run ? lerp([1, 0.75, 0.55][i], [0.75, 0.55, 0][i], k) : 0;
    r.glow(3 + i, i === 0 && run ? Math.min(1, k * 4) : hot);
    r.show(`bar${i}`, run ? i === 2 && k > 0.55 : i === 2);
  }
  r.show('hurt', !!s.hurt);
  setLamp(r, s, t);
  r.done();
}
export function air(fx, s, t) {
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
  if (running(s)) {
    const [x, z] = at(0.33, -0.83), [gx, gz] = at(0, -0.47);
    for (let i = 0; i < 6; i++) { const u = t / 2.4 + i / 6, k = frac(u), n = Math.floor(u) * 6 + i; fx.smoke(x + k * 0.25 + Math.sin(n) * 0.08, 1.1 + k * 0.9, z - k * 0.1, 0.25 + k * 0.7, [0.3, 0.28, 0.27], 1, 0.4 * (1 - k) * Math.min(1, k * 6), n, n, 0.8); }
    fx.flash(gx, 1.15, gz, 2.6, [1, 0.42, 0.12], 2.4 + 0.3 * Math.sin(t * 6.1));
  }
  if (s.hurt) { const [x, z] = at(-0.25, -0.2); hurtAir(fx, x, 0.7, z, t, 2); }
}
export const size = [1, 2];
export const states = [{ mode: 'idle' }, { mode: 'work' }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }];
