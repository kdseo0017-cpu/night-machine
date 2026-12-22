/** The mortar: the round one. A turntable that fills its tile, and a short, very thick barrel tilted up. */
import { paint, tone, type Vec3 } from '../gl/geo';
import { rng } from '../noise';
import { glowing, group, ORANGE, P, part, RED, shine, solid } from './parts';
import type { KitModule } from './types';
import { rubble } from './wall';

const GREEN = paint('#5d8a4f', 0.5, 0.1);
const DARK = paint('#31363c', 0.5, 0.4);
const BORE = paint([0.004, 0.004, 0.004], 1);
const RIM = paint('#c9cfc0', 0.5, 0.3);
const LIGHT = paint('#b2b9c1', 0.32, 0.5);
const MARK = paint('#ffffff', 1);

export const mortar: KitModule = {
  height: 0.62,
  breaks: true,
  build(o) {
    const base = solid('base', (m) => {
      m.cyl(0, 0.05, 0, 0.47, 0.1, 20, DARK, { top: tone(DARK, 1.35) });
      m.cyl(0, 0.125, 0, 0.35, 0.07, 20, GREEN, { top: tone(GREEN, 0.85) });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        m.cyl(Math.cos(a) * 0.41, 0.105, Math.sin(a) * 0.41, 0.035, 0.03, 6, LIGHT);
      }
    });
    if (o.stage >= 5) {
      return group(
        base,
        solid('wreck', (m) => {
          m.at(0.08, 0.2, 0.04, 0.9, () => m.cyl(0, 0, 0, 0.24, 0.5, 14, P.soot, { axis: 'x', capStart: true }), 0.2, -0.15);
          rubble(m, rng(29), 7, 0.38, 0.1, DARK, GREEN);
        }),
      );
    }
    const tube = solid('tube', (m) => {
      m.at(0, 0.27, 0, 0, () => {
        m.cyl(0.13, 0, 0, 0.25, 0.6, 18, GREEN, { axis: 'x', top: RIM, bevel: 0.06 });
        m.cyl(0.432, 0, 0, 0.16, 0.004, 16, BORE, { axis: 'x', bevel: 0 });
        m.cyl(-0.08, 0, 0, 0.28, 0.13, 18, DARK, { axis: 'x', cap: false });
        m.cyl(0.27, 0, 0, 0.265, 0.05, 18, DARK, { axis: 'x', cap: false });
      }, 0, 1.0);
      m.box(-0.15, 0.22, 0, 0.2, 0.26, 0.62, DARK);
    });
    // The power ring on the turntable: four gaps make it read as a powered device, not as a lamp.
    const ring = glowing('ring', (m) => {
      const n = 24;
      const r0 = 0.36;
      const r1 = 0.425;
      const at = (a: number, r: number): Vec3 => [Math.cos(a) * r, 0.104, Math.sin(a) * r];
      for (let i = 0; i < n; i++) {
        if (i % 6 === 5) continue;
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        m.quad(at(a1, r0), at(a1, r1), at(a0, r1), at(a0, r0), [0, 1, 0], MARK);
      }
    });
    return group(base, tube, ring);
  },
  pose(object, s) {
    if (object.children.length < 3) return;
    const tube = part(object, 'tube');
    tube.position.set(-0.06 * s.kick, -0.08 * s.kick - 0.06 * (1 - s.awake), 0);
    tube.rotation.z = -0.5 * (1 - s.awake);
    shine(object, 'ring', s.off ? RED : ORANGE, s.awake * (s.off ? 2.6 : 1.5));
  },
};
