// Bed and hospital bed, 1 x 2, head at -z. The sleeping otter is drawn by otter.js (act 'sleep') at LIE; the blanket
// here lies over its body and rises and falls with its breath.
//   bed state:      { x, z, yaw, used: 0 | 1, color: [r, g, b] blanket, hurt }
//   hospital state: { x, z, yaw, used, mode: 'work' (monitor on) | 'idle' | 'nopower', hurt }
import { Mesher, paint, tone, tintPaint, glowPaint, lin } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, blot, hurtAir, frac } from './common.js';

/** Where the otter lies: its middle, and the height of the mattress. */
export const LIE = { x: 0, z: 0.05, y: 0.27 };
export const breath = (t, seed = 0) => 0.5 + 0.5 * Math.sin(t * 1.9 + seed * 1.7);
export const BLANKETS = ['#d2563f', '#4f9d58', '#3f76bd', '#dba92c', '#8d62b8', '#2fa39b', '#d9763a', '#6f7f3a'].map((h) => lin(h));

function mattress(m, frame, frameTop) {
  m.box(0, 0.12, 0, 0.88, 0.24, 1.86, frame, { top: frameTop });
  m.box(0, 0.24, 0, 0.76, 0.1, 1.72, P.paper);
}
/** The blanket, thrown back (free) and over a sleeper (a soft hill with a ridge). */
function blankets(m, paintA, paintB) {
  m.part('flat', 0, 0.28, 0.5, () => {
    m.box(0, 0.3, 0.36, 0.82, 0.08, 0.98, paintA, { bevel: 0.035 });
    m.box(0, 0.35, -0.08, 0.82, 0.06, 0.2, paintB, { bevel: 0.03 });
  });
  m.part('hill', 0, 0.26, 0.3, () => {
    m.box(0, 0.29, 0.32, 0.84, 0.08, 1.06, paintB, { bevel: 0.035 });
    m.ball(0, 0.28, 0.26, 0.36, 0.26, 0.56, paintA, { seg: 14, rings: 5, half: true });
    m.box(0, 0.4, -0.19, 0.62, 0.08, 0.13, paintB, { bevel: 0.035 });
  });
}
export const bed = {
  id: 'bed', size: [1, 2],
  build({ cap = 8 } = {}) {
    const m = new Mesher();
    mattress(m, P.woodD, P.wood);
    m.box(0, 0.28, -0.92, 0.94, 0.5, 0.12, P.wood, { top: P.woodL });
    m.box(0, 0.2, 0.93, 0.94, 0.34, 0.1, P.wood, { top: P.woodL });
    m.part('pillow', 0, 0.3, -0.64, () => m.box(0, 0.33, -0.64, 0.56, 0.13, 0.32, P.cream, { bevel: 0.05 }));
    blankets(m, tintPaint(2, 1, 0.92), tintPaint(2, 0.72, 0.92));
    m.part('hurt', 0, 0, 0, () => { m.at(-0.42, 0.2, 0.5, 0.1, () => m.box(0, 0, 0, 0.1, 0.16, 0.6, P.woodL, { bottom: true }), 0.25, 0.3); blot(m, 0.12, 0.352, 0.5, 0.24, 0.26, 3); });
    return new Rig('bed', m, { cap, tints: 3 });
  },
  pose(o, s, t) {
    const r = o.put(s), b = breath(t, s.x * 3 + s.z), c = s.color || BLANKETS[2];
    r.tintA(2, c).show('flat', !s.used).show('hill', !!s.used).show('hurt', !!s.hurt);
    if (s.used) r.size('hill', 1 + b * 0.035, 1 + b * 0.13, 1 + b * 0.025).size('pillow', 1.06, 0.8, 1.05);
    if (s.hurt) r.turn('pillow', 0, 0.3);
    r.done();
  },
  states: [{}, { used: 1 }, { hurt: 1 }],
};
export const hospital = {
  id: 'hospital', size: [1, 2],
  build({ cap = 4 } = {}) {
    const m = new Mesher();
    mattress(m, P.steel, P.white);
    m.box(0, 0.3, -0.92, 0.94, 0.5, 0.12, P.white);
    for (const s of [-1, 1]) m.box(s * 0.46, 0.34, 0.1, 0.06, 0.1, 0.9, P.steelL, { bevel: 0.02 });
    m.box(0, 0.33, -0.64, 0.56, 0.12, 0.32, P.white, { bevel: 0.05 });
    const T = paint('#35b3a8', 0.9);
    blankets(m, T, tone(T, 0.72));
    m.box(0, 0.557, -0.92, 0.2, 0.012, 0.055, P.red, { bevel: 0 }); m.box(0, 0.557, -0.92, 0.06, 0.013, 0.12, P.red, { bevel: 0 });
    // the monitor on its stand, screen up toward the camera, and the drip
    m.box(0.33, 0.62, -0.74, 0.3, 0.1, 0.26, P.white, { top: P.black });
    m.cyl(0.33, 0.4, -0.78, 0.035, 0.4, 6, P.steelL);
    m.box(0.33, 0.674, -0.74, 0.24, 0.012, 0.19, glowPaint('#2fd8c8', 0.55, 2), { bevel: 0 });
    m.part('beat', 0.33, 0.68, -0.74, () => { for (const [x, z, a] of [[-0.02, 0, 0.9], [0.015, 0, -0.9]]) m.at(0.33 + x, 0.684, -0.74 + z, a, () => m.box(0, 0, 0, 0.1, 0.008, 0.02, glowPaint('#c8fff4', 2.6, 2), { bevel: 0 })); });
    m.cyl(-0.4, 0.5, -0.76, 0.022, 0.9, 6, P.steelL);
    m.box(-0.4, 0.92, -0.76, 0.15, 0.16, 0.09, P.cyan, { bevel: 0.03 });
    lampOn(m, 0.42, 0.34, 0.92, 0.055);
    m.part('hurt', 0, 0, 0, () => { blot(m, -0.1, 0.352, 0.6, 0.22, 0.24, 6); blot(m, 0.33, 0.69, -0.72, 0.1, 0.08, 7); });
    return new Rig('hospital', m, { cap, glows: 2, tints: 2 });
  },
  pose(o, s, t) {
    const r = o.put(s), on = s.mode !== 'nopower', b = breath(t, s.x), k = frac(t * 0.9);
    r.show('flat', !s.used).show('hill', !!s.used).show('hurt', !!s.hurt);
    if (s.used) r.size('hill', 1 + b * 0.03, 1 + b * 0.1, 1 + b * 0.02);
    r.glow(2, on && !(s.hurt && frac(t * 2.3) < 0.4) ? (s.used ? 1 : 0.45) : 0);
    r.move('beat', -0.09 + 0.18 * k, 0, 0).show('beat', on && !!s.used).size('beat', 1, 1, 0.5 + Math.abs(Math.sin(k * 9)) * 0.8);
    setLamp(r, { ...s, mode: on ? (s.used ? 'work' : 'idle') : 'nopower' }, t);
    r.done();
  },
  air(fx, s, t) { if (s.hurt) hurtAir(fx, s.x + 0.33, 0.7, s.z - 0.74, t, 8, 0.7); },
  states: [{ mode: 'idle' }, { mode: 'work', used: 1 }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }],
};
