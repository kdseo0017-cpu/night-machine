// Drill, 1 x 2: it bores through the deck into the ground while the machine is anchored, with an otter at its console.
//   state: { x, z, yaw, mode, hurt, ore: false = shale | true = ore, fill: 0..1 what lies in its tray }
// The bore is at the -z end, the console and the tray at the +z end; the otter stands at WORK.
import { Mesher, paint, tone, glowPaint, shardFaces, addFaces } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, frac, TAU } from './common.js';
import { rng } from '../core/rng.js';

export const WORK = [0, 1.32];
const YEL = paint('#e8ad20', 0.45, 0.05), YEL_D = tone(YEL, 0.75), DIRT = paint('#5d4a3b', 0.95), SHALE = paint('#46505f', 0.7), ORE = paint('#6b4a3c', 0.8), ORE_HOT = paint('#d06a2c', 0.4, 0.5);

export function build({ cap = 4 } = {}) {
  const m = new Mesher(), r = rng(31);
  m.box(0, 0.06, 0, 0.94, 0.12, 1.94, P.steelD);
  // the bore: a round collar with hazard teeth, dug earth inside
  m.cyl(0, 0.13, -0.46, 0.45, 0.1, 20, P.iron, { bevel: 0.03 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; if (i % 2) continue; m.at(Math.cos(a) * 0.4, 0.186, -0.46 + Math.sin(a) * 0.4, -a, () => m.box(0, 0, 0, 0.09, 0.014, 0.16, YEL, { bevel: 0 })); }
  m.cyl(0, 0.182, -0.46, 0.335, 0.01, 18, DIRT, { bevel: 0 });
  // the bit: a heavy rotor with three hooked arms
  m.part('bit', 0, 0.2, -0.46, () => {
    m.cyl(0, 0.24, -0.46, 0.13, 0.16, 12, P.steelL);
    for (let i = 0; i < 3; i++) m.at(0, 0, -0.46, (i / 3) * TAU, () => {
      m.box(0.19, 0.225, 0, 0.24, 0.1, 0.12, P.steelL, { bevel: 0.03 });
      m.box(0.285, 0.225, 0.06, 0.09, 0.12, 0.16, P.steel, { bevel: 0.03 });
    });
  });
  // the arm that holds it, and the motor
  m.part('body', 0, 0, 0.2, () => {
    m.box(0, 0.44, -0.14, 0.2, 0.14, 0.76, YEL, { top: tone(YEL, 1.08), bottom: true });
    m.cyl(0, 0.44, -0.46, 0.13, 0.2, 12, YEL_D, { top: P.steelL });
    m.box(0, 0.33, 0.24, 0.74, 0.46, 0.38, YEL, { top: tone(YEL, 1.05) });
    for (let i = -1; i <= 1; i++) m.box(-0.13 + i * 0.12, 0.566, 0.24, 0.06, 0.014, 0.24, P.black, { bevel: 0 });
  });
  m.part('belt', 0.24, 0, 0.24, () => { m.cyl(0.24, 0.58, 0.24, 0.1, 0.05, 10, P.steelD); m.box(0.24, 0.61, 0.24, 0.15, 0.02, 0.05, P.steelL, { bevel: 0 }); });
  // the console at the front, the tray beside it
  m.box(-0.25, 0.26, 0.72, 0.36, 0.4, 0.34, P.steel, { top: P.steelL });
  m.box(-0.3, 0.475, 0.7, 0.16, 0.02, 0.18, glowPaint('#ffc26a', 1.5, 2), { bevel: 0 });
  lampOn(m, -0.14, 0.462, 0.82, 0.06);
  m.box(0.2, 0.15, 0.68, 0.46, 0.08, 0.48, P.black);
  for (const [x, z, w, d] of [[0.2, 0.92, 0.48, 0.05], [0.42, 0.68, 0.05, 0.5], [-0.02, 0.68, 0.05, 0.5]]) m.box(x, 0.21, z, w, 0.18, d, P.steel, { bevel: 0.015 });
  for (const kind of ['shale', 'ore']) for (let i = 0; i < 4; i++) {
    const x = 0.12 + (i % 2) * 0.17, z = 0.57 + Math.floor(i / 2) * 0.2;
    m.part(`${kind}${i}`, x, 0.2, z, () => {
      if (kind === 'shale') m.at(x, 0.19, z, i * 0.9, () => m.prism([[-0.12, -0.06], [0.02, -0.11], [0.12, -0.03], [0.08, 0.1], [-0.08, 0.09]], 0, 0.09 + (i % 2) * 0.03, tone(SHALE, 1 + (i % 3) * 0.2), { flat: true, bevel: 0.025, drop: 0.025 }));
      else { const f = shardFaces(r, 0.115, 0.1, 0.1, 6, { depth: [0.5, 0.9] }); m.at(x, 0.25, z, i, () => addFaces(m, f, ORE, { paintFn: () => (r() < 0.35 ? ORE_HOT : tone(ORE, 0.85 + r() * 0.4)) })); }
    });
  }
  m.part('hurt', 0, 0, 0, () => {
    blot(m, 0.16, 0.572, 0.2, 0.17, 0.14, 2); blot(m, -0.22, 0.566, 0.34, 0.12, 0.08, 6);
    m.at(0.3, 0.6, 0.06, 0.6, () => m.box(0, 0, 0, 0.3, 0.035, 0.22, YEL_D, { bevel: 0.01, bottom: true }), 0.4, 0.4);
    blot(m, 0.0, 0.517, -0.3, 0.09, 0.14, 7);
  });
  return new Rig('drill', m, { cap, glows: 2, tints: 2 });
}

export function pose(o, s, t) {
  const r = o.put(s), run = running(s), k = s.fill ?? 0.8, kind = s.ore ? 'ore' : 'shale';
  // it bites, sticks for a moment, and bites on
  const turn = t * 4.2 + Math.sin(t * 5) * 0.55;
  r.turn('bit', 0, run ? -turn : 0.35);
  if (run) { const q = Math.sin(t * 46) * 0.008; r.move('body', q, 0, Math.cos(t * 39) * 0.006).move('bit', q * 1.4); r.turn('belt', 0, t * 11); }
  for (const g of ['shale', 'ore']) for (let i = 0; i < 4; i++) { const on = g === kind && k > (i + 0.4) / 4; r.show(`${g}${i}`, on); if (on && run) r.move(`${g}${i}`, 0, Math.abs(Math.sin(t * 23 + i)) * 0.012); }
  if (s.hurt) r.turn('body', 0, 0.05, 0.06);
  r.show('hurt', !!s.hurt).glow(2, run ? 1 + 0.15 * Math.sin(t * 7) : s.mode === 'nopower' ? 0 : 0.3);
  setLamp(r, s, t);
  r.done();
}
export function air(fx, s, t) {
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
  if (running(s)) for (let i = 0; i < 9; i++) {
    const life = 1.3, u = t / life + i / 9, k = frac(u), n = Math.floor(u) * 9 + i, a = n * 2.4, [x, z] = at(Math.cos(a) * (0.2 + k * 0.3), -0.46 + Math.sin(a) * (0.2 + k * 0.3));
    fx.smoke(x, 0.25 + k * 0.55, z, 0.25 + k * 0.6, s.ore ? [0.42, 0.29, 0.22] : [0.33, 0.33, 0.35], 1, 0.42 * Math.min(1, k * 8) * (1 - k), n, n, 0.5);
  }
  if (s.hurt) { const [x, z] = at(0.15, 0.2); hurtAir(fx, x, 0.6, z, t, 1); }
}
export const size = [1, 2];
export const states = [{ mode: 'idle', fill: 0.4 }, { mode: 'work' }, { mode: 'work', ore: true }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }];
