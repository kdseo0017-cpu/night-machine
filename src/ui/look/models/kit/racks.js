// Material rack and freezer rack, 1 x 1. The goods in them are drawn by goods.js: put them at rackSpot(i, SHELF).
//   rack state:    { x, z, yaw, hurt }
//   freezer state: { x, z, yaw, mode: 'work' (cold) | 'nopower', hurt, warm: 0..1 how far it has thawed }
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, powered, blot, hurtAir, frac } from './common.js';

export const SHELF = 0.13;
const FRAME = paint('#4f6f94', 0.45, 0.2);
export const rack = {
  id: 'rack', size: [1, 1],
  build({ cap = 12 } = {}) {
    const m = new Mesher();
    for (let i = 0; i < 3; i++) m.box(0, 0.075, -0.29 + i * 0.29, 0.86, 0.09, 0.265, i % 2 ? P.woodL : tone(P.woodL, 0.92), { bevel: 0.025 });
    for (const x of [-1, 1]) {
      m.box(x * 0.44, 0.1, 0, 0.1, 0.16, 0.92, FRAME, { bevel: 0.03 });
      for (const z of [-1, 1]) m.box(x * 0.43, 0.2, z * 0.42, 0.13, 0.4, 0.13, FRAME, { top: P.yellow });
    }
    m.part('hurt', 0, 0, 0, () => { m.at(0.1, 0.16, 0.2, 0.5, () => m.box(0, 0, 0, 0.6, 0.05, 0.2, P.woodD, { bevel: 0.015, bottom: true }), 0.1, 0.2); blot(m, -0.1, 0.125, -0.1, 0.25, 0.2, 8); });
    return new Rig('rack', m, { cap });
  },
  pose(o, s) { const r = o.put(s); r.show('hurt', !!s.hurt); if (s.hurt) r.tint(0, 0.8, 0.77, 0.74); r.done(); },
  states: [{}, { hurt: 1 }],
};

const WHITE = paint('#e3eaee', 0.4), ICE = paint('#b9dff0', 0.35), GASKET = paint('#5b7f9c', 0.6);
export const FREEZER_SHELF = 0.2;
export const freezer = {
  id: 'freezer', size: [1, 1],
  build({ cap = 4 } = {}) {
    const m = new Mesher();
    m.box(0, 0.09, 0, 0.94, 0.18, 0.94, GASKET, { top: ICE });
    // thick insulated walls, open at the top; a blue light runs round the inside
    for (const s of [-1, 1]) {
      m.box(s * 0.41, 0.27, 0, 0.14, 0.54, 0.96, WHITE);
      m.box(0, 0.27, s * 0.41, 0.7, 0.54, 0.14, WHITE);
      m.box(s * 0.325, 0.44, 0, 0.03, 0.05, 0.62, glowPaint('#6fd0ff', 1.9, 2), { bevel: 0.01 });
      m.box(0, 0.44, s * 0.325, 0.62, 0.05, 0.03, glowPaint('#6fd0ff', 1.9, 2), { bevel: 0.01 });
      m.box(s * 0.41, 0.545, 0, 0.05, 0.016, 0.7, P.blue, { bevel: 0 });
    }
    m.box(0, 0.33, 0.5, 0.5, 0.3, 0.05, GASKET, { bevel: 0.02 });
    // the fan of the cooler, in a round window on the front rim
    m.cyl(-0.27, 0.55, 0.41, 0.085, 0.02, 12, P.black, { bevel: 0.005 });
    m.part('fan', -0.27, 0, 0.41, () => { for (const a of [0, Math.PI / 2]) m.at(-0.27, 0.568, 0.41, a, () => m.box(0, 0, 0, 0.14, 0.012, 0.04, P.steelL, { bevel: 0 })); });
    lampOn(m, 0.3, 0.545, 0.41, 0.06);
    m.part('hurt', 0, 0, 0, () => { blot(m, 0.05, 0.548, 0.41, 0.16, 0.06, 3); blot(m, -0.41, 0.556, -0.2, 0.06, 0.2, 5); m.at(0.42, 0.5, -0.3, 0.3, () => m.box(0, 0, 0, 0.13, 0.1, 0.3, WHITE, { bevel: 0.03, bottom: true }), 0.2, -0.5); });
    return new Rig('freezer', m, { cap, glows: 2, tints: 2 });
  },
  pose(o, s, t) {
    const r = o.put(s), on = powered(s);
    r.turn('fan', 0, on ? t * 9 : 0.4).glow(2, on ? 1 : 0).show('hurt', !!s.hurt);
    setLamp(r, { ...s, mode: on ? 'work' : 'nopower' }, t);
    r.done();
  },
  air(fx, s, t) {
    // cold mist creeps over the rim while it is cold
    const cold = powered(s) ? 1 : 1 - (s.warm ?? 1);
    if (cold > 0) for (let i = 0; i < 5; i++) {
      const life = 3.2, u = t / life + i / 5, k = frac(u), n = Math.floor(u) * 5 + i, a = n * 2.4;
      fx.smoke(s.x + Math.cos(a) * (0.15 + k * 0.35), 0.5 + 0.12 * Math.sin(k * 3.1), s.z + Math.sin(a) * (0.15 + k * 0.35), 0.4 + k * 0.45, [0.6, 0.75, 0.85], 1, 0.3 * cold * Math.sin(k * 3.14), n, n, 0.6);
    }
    if (s.hurt) hurtAir(fx, s.x + 0.35, 0.6, s.z - 0.2, t, 5);
  },
  states: [{ mode: 'work' }, { mode: 'nopower' }, { mode: 'work', hurt: 1 }],
};
