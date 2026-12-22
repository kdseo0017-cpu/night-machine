// Collector, 1 x 1: it scoops up ground while the machine drives and turns it into stone. It needs no power.
//   state: { x, z, yaw, mode: 'idle' | 'work', hurt: 0 | 1, fill: 0..1 stone in its tray }. The mouth faces -z.
import { Mesher, tone, paint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, shard, frac } from './common.js';

const BLOCK = paint('#aeb1b2', 0.8), DIRT = paint('#5b4c3f', 0.95), BODY = paint('#5a7d9a', 0.5, 0.1);
export function build({ cap = 2 } = {}) {
  const m = new Mesher();
  m.box(0, 0.1, 0, 0.94, 0.2, 0.94, P.steelD);
  for (const s of [-1, 1]) {
    m.box(s * 0.385, 0.36, -0.04, 0.17, 0.62, 0.86, BODY, { top: tone(BODY, 1.15) });
    m.box(s * 0.385, 0.675, -0.3, 0.1, 0.014, 0.2, P.yellow, { bevel: 0 });
  }
  m.box(0, 0.42, 0.06, 0.62, 0.5, 0.2, BODY, { top: tone(BODY, 1.05) });
  m.box(0, 0.2, -0.2, 0.6, 0.06, 0.4, DIRT, { bevel: 0 });
  // the drum that eats the ground: a dark roller with three rows of steel teeth
  m.part('drum', 0, 0.36, -0.22, () => {
    m.cyl(0, 0.36, -0.22, 0.17, 0.58, 12, P.iron, { axis: 'x' });
    for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
      const a = (k / 4) * Math.PI * 2 + (i % 2) * 0.4;
      m.at(-0.21 + i * 0.14, 0.36, -0.22, 0, () => m.box(0, 0.2, 0, 0.08, 0.1, 0.075, P.steelL, { bevel: 0.02, bottom: true }), a);
    }
  });
  // the tray behind it, where the stone comes out
  m.box(0, 0.24, 0.33, 0.56, 0.08, 0.3, P.black);
  for (const s of [-1, 1]) m.box(s * 0.26, 0.32, 0.33, 0.06, 0.14, 0.32, P.steel);
  for (let i = 0; i < 3; i++) m.part(`b${i}`, -0.15 + i * 0.15, 0.28, 0.33, () => m.box(-0.15 + i * 0.15, 0.36, 0.33, 0.14, 0.15, 0.22, tone(BLOCK, 0.92 + i * 0.07)));
  lampOn(m, 0.385, 0.68, 0.24);
  m.part('hurt', 0, 0, 0, () => {
    blot(m, -0.36, 0.684, 0.05, 0.09, 0.24, 3);
    blot(m, 0.05, 0.676, 0.06, 0.2, 0.1, 5);
    m.at(-0.3, 0.73, -0.24, 0.5, () => m.box(0, 0, 0, 0.26, 0.035, 0.2, BODY, { bevel: 0.01, bottom: true }), 0.2, 0.45);
    shard(m, 0.1, 0.42, -0.2, 0.09, 6, P.steelD);
  });
  return new Rig('collector', m, { cap, glows: 1, tints: 2 });
}
export function pose(o, s, t) {
  const r = o.put(s), run = running(s), fill = s.fill ?? 0.7;
  r.turn('drum', run ? -t * 5 : 0.3);
  for (let i = 0; i < 3; i++) {
    const on = fill > (i + 0.5) / 3.01;
    r.show(`b${i}`, on);
    if (on && run && i === Math.min(2, Math.floor(fill * 3.01 - 0.5))) { const k = Math.min(1, frac(t * 0.5) * 2); r.size(`b${i}`, k, k, k).move(`b${i}`, 0, 0, -0.18 * (1 - k)); }
  }
  if (s.hurt) r.turn('drum', 0, 0.09, 0.06);
  r.show('hurt', !!s.hurt);
  setLamp(r, s, t);
  r.done();
}
export function air(fx, s, t) {
  const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
  if (running(s)) for (let i = 0; i < 6; i++) {
    const u = t / 0.9 + i / 6, a = frac(u), n = Math.floor(u) * 6 + i, [x, z] = at(Math.sin(n * 3.7) * 0.25, -0.25 - a * 0.2);
    fx.smoke(x, 0.5 + a * 0.4, z, 0.25 + a * 0.5, [0.37, 0.33, 0.28], 1, 0.4 * (1 - a) * Math.min(1, a * 8), n, n, 0.5);
  }
  if (s.hurt) { const [x, z] = at(-0.25, -0.1); hurtAir(fx, x, 0.72, z, t, 3); }
}
export const states = [{ mode: 'idle' }, { mode: 'work' }, { mode: 'idle', hurt: 1 }];
