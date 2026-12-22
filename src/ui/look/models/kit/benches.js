// Workbench and research bench, 2 x 1. The otter stands at WORK (+z side).
//   state: { x, z, yaw, mode, hurt }
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, running, blot, hurtAir, frac, crack, TAU } from './common.js';

export const WORK = [0, 0.85];
const TEALC = paint('#23a79c', 0.4, 0.1), GRIND = paint('#9b8f86', 0.9);
export const workbench = {
  id: 'workbench', size: [2, 1], WORK,
  build({ cap = 2 } = {}) {
    const m = new Mesher();
    m.box(0, 0.2, 0, 1.78, 0.4, 0.74, P.steelD);
    m.box(0, 0.44, 0, 1.94, 0.13, 0.92, P.wood, { top: P.woodL });
    m.box(0, 0.6, -0.4, 1.9, 0.24, 0.1, P.steelD, { top: P.steel }); // the tool board at the back
    for (const [x, c, w] of [[-0.75, P.red, 0.1], [-0.6, P.yellow, 0.07], [-0.47, P.steelL, 0.05], [-0.36, P.blue, 0.09]]) m.box(x, 0.74, -0.36, w, 0.05, 0.16, c, { bevel: 0.015 });
    m.box(-0.62, 0.58, 0.14, 0.32, 0.18, 0.34, P.blue); // vice
    m.box(-0.62, 0.685, 0.14, 0.34, 0.06, 0.09, P.steelL, { bevel: 0.02 });
    m.cyl(-0.62, 0.6, 0.38, 0.035, 0.2, 8, P.steelL, { axis: 'z' });
    // the grinder and the piece on it
    m.box(0.6, 0.57, -0.1, 0.28, 0.14, 0.3, P.steelD);
    m.part('wheel', 0.6, 0.7, 0.03, () => { m.cyl(0.6, 0.7, 0.03, 0.17, 0.1, 14, GRIND, { axis: 'x' }); for (const a of [0, 1.57]) m.at(0.6, 0.7, 0.03, 0, () => m.box(0, 0, 0, 0.13, 0.06, 0.29, P.steelL, { bevel: 0.01 }), a); });
    m.part('piece', 0.02, 0.52, 0.12, () => { m.box(0.02, 0.57, 0.12, 0.34, 0.14, 0.28, TEALC, { top: tone(TEALC, 1.1) }); m.cyl(0.04, 0.655, 0.12, 0.09, 0.05, 10, P.brass); });
    m.part('hammer', 0.24, 0.6, 0.28, () => { m.box(0.24, 0.62, 0.28, 0.3, 0.05, 0.05, P.woodD, { bevel: 0.015 }); m.box(0.11, 0.625, 0.28, 0.09, 0.09, 0.15, P.steelL, { bevel: 0.02 }); });
    lampOn(m, 0.84, 0.72, -0.4, 0.05);
    m.box(0.3, 0.725, -0.4, 0.5, 0.02, 0.06, glowPaint('#ffd590', 1.7, 2), { bevel: 0 });
    m.part('hurt', 0, 0, 0, () => { blot(m, 0.3, 0.512, 0.22, 0.3, 0.17, 4); crack(m, [[-0.3, 0.44], [-0.16, 0.2], [-0.28, 0.0], [-0.1, -0.2]], 0.07, 0.512); m.at(0.84, 0.5, 0.36, 0.5, () => m.box(0, 0, 0, 0.36, 0.1, 0.2, P.woodL, { bottom: true, bevel: 0.02 }), 0.3, 0.3); });
    return new Rig('workbench', m, { cap, glows: 2, tints: 2 });
  },
  pose(o, s, t) {
    const r = o.put(s), run = running(s);
    r.turn('wheel', run ? -t * 14 : 0.4).glow(2, run ? 1 : s.mode === 'nopower' ? 0 : 0.35);
    if (run) { const u = frac(t * 1.5), k = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.12); r.turn('hammer', 0, -0.5 + 0.7 * k, 0.5 * k).move('hammer', -0.02, 0.05 + 0.1 * k, -0.06).turn('piece', 0, Math.floor(t * 0.5) * 0.7); }
    else r.turn('hammer', 0, 0.5).show('piece', s.mode !== 'nopower');
    r.show('hurt', !!s.hurt);
    setLamp(r, s, t);
    r.done();
  },
  air(fx, s, t) {
    const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0), at = (x, z) => [s.x + x * c + z * q, s.z - x * q + z * c];
    if (running(s)) { const u = t * 1.6, a = frac(u) / 1.6; if (Math.floor(u) % 4 < 3) { const [x, z] = at(0.6, 0.2); fx.sparks(x, 0.75, z, Math.floor(u), a, 5, undefined, 0.45); } }
    if (s.hurt) { const [x, z] = at(0.3, 0.2); hurtAir(fx, x, 0.6, z, t, 6); }
  },
  states: [{ mode: 'idle' }, { mode: 'work' }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }],
};

const TOP = paint('#e6eaee', 0.35), BASE = paint('#51617a', 0.5, 0.15), SCREEN = (k = 1) => glowPaint('#4fd6ff', k, 2);
export const research = {
  id: 'research', size: [2, 1], WORK,
  build({ cap = 2 } = {}) {
    const m = new Mesher();
    m.box(0, 0.2, 0, 1.8, 0.4, 0.76, BASE);
    m.box(0, 0.44, 0, 1.94, 0.12, 0.92, TOP);
    // two screens leaning back toward the camera
    for (const [x, w] of [[-0.62, 0.56], [-0.02, 0.5]]) m.at(x, 0.62, -0.24, 0, () => { m.box(0, 0, 0, w, 0.06, 0.36, P.black, { bottom: true, bevel: 0.02 }); m.box(0, 0.034, 0, w - 0.08, 0.008, 0.28, SCREEN(0.55), { bevel: 0 }); }, 0.45);
    for (let i = 0; i < 4; i++) m.part(`bar${i}`, -0.8 + i * 0.12, 0.62, -0.13, () => m.at(-0.62, 0.62, -0.24, 0, () => m.box(-0.18 + i * 0.12, 0.042, 0.02, 0.07, 0.008, 0.2, SCREEN(2.3), { bevel: 0 }), 0.45));
    m.part('scan', -0.02, 0.62, -0.24, () => m.at(-0.02, 0.62, -0.24, 0, () => m.box(0, 0.042, 0, 0.4, 0.008, 0.03, SCREEN(3), { bevel: 0 }), 0.45));
    // the centrifuge: a white drum with four coloured samples going round
    m.cyl(0.62, 0.58, -0.02, 0.27, 0.16, 18, P.steel, { top: P.steelL });
    m.cyl(0.62, 0.664, -0.02, 0.2, 0.012, 16, P.black, { bevel: 0 });
    m.part('spin', 0.62, 0.68, -0.02, () => {
      m.cyl(0.62, 0.69, -0.02, 0.05, 0.05, 8, P.steelL);
      [P.red, P.yellow, P.green, P.blue].forEach((c, i) => { const a = (i / 4) * TAU; m.at(0.62 + Math.cos(a) * 0.115, 0.695, -0.02 + Math.sin(a) * 0.115, -a, () => m.box(0, 0, 0, 0.13, 0.05, 0.065, c, { bevel: 0.02 })); });
    });
    m.box(-0.55, 0.51, 0.24, 0.42, 0.03, 0.17, P.steelD, { bevel: 0.01 }); // keys
    m.at(-0.02, 0.505, 0.24, 0.25, () => m.box(0, 0, 0, 0.24, 0.016, 0.3, P.paper, { bevel: 0 }));
    m.at(0.1, 0.515, 0.28, -0.3, () => m.box(0, 0, 0, 0.22, 0.016, 0.28, tone(P.paper, 0.9), { bevel: 0 }));
    for (const [x, c] of [[0.4, P.orange], [0.52, P.teal]]) m.cyl(x, 0.56, 0.34, 0.05, 0.13, 8, c, { top: P.white });
    lampOn(m, 0.86, 0.5, 0.34, 0.055);
    m.part('hurt', 0, 0, 0, () => { blot(m, 0.3, 0.506, 0.0, 0.2, 0.24, 4); m.at(-0.02, 0.62, -0.24, 0, () => { crack(m, [[-0.2, -0.12], [-0.04, 0.0], [-0.1, 0.06], [0.1, 0.12]], 0.05, 0.048, P.white); crack(m, [[-0.04, 0.0], [0.14, -0.08]], 0.04, 0.048, P.white); }, 0.45); });
    return new Rig('research', m, { cap, glows: 2, tints: 2 });
  },
  pose(o, s, t) {
    const r = o.put(s), run = running(s), on = s.mode !== 'nopower';
    r.turn('spin', 0, run ? -t * 9 : 0.3).glow(2, !on ? 0 : s.hurt ? (frac(t * 3.1) < 0.7 ? 0.7 : 0.1) : run ? 1 : 0.4);
    for (let i = 0; i < 4; i++) r.size(`bar${i}`, 1, 1, run ? 0.35 + 0.65 * Math.abs(Math.sin(t * (0.9 + i * 0.35) + i)) : 0.3);
    r.move('scan', 0, 0, run ? Math.sin(t * 1.6) * 0.1 : 0.1).show('scan', on).show('hurt', !!s.hurt);
    for (let i = 0; i < 4; i++) r.show(`bar${i}`, on);
    setLamp(r, s, t);
    r.done();
  },
  air(fx, s, t) { if (s.hurt) { const c = Math.cos(s.yaw || 0), q = Math.sin(s.yaw || 0); hurtAir(fx, s.x + 0.2 * c, 0.6, s.z - 0.2 * q, t, 7); } },
  states: [{ mode: 'idle' }, { mode: 'work' }, { mode: 'nopower' }, { mode: 'idle', hurt: 1 }],
};
workbench.gap = research.gap = 2.4;
