/**
 * The generator, the heart: an open frame around a glowing core, like a lantern. A ring of twelve lights around the
 * drum tells how much fuel it has.
 */
import * as THREE from 'three';
import { glow, paint, tone } from '../gl/geo';
import { glowing, group, ORANGE, P, part, RED, shine, solid } from './parts';
import type { KitModule } from './types';

const COALS = glow('#ff8426', 3.4);
const HOT = glow('#ffd9a0', 6.5);
const MARK = paint('#ffffff', 1);
export const GAUGE = 12;
/** The four pillars around the core, from its middle: they throw long shadows across the hall. */
export const PILLARS = { at: 1.12, half: 0.2 };
const DIM = new THREE.Color();

export const heart: KitModule = {
  height: 0.95,
  build: ({ w, h }) => {
    const object = group(
      solid('frame', (m) => {
        m.box(0, 0.07, 0, w - 0.2, 0.14, h - 0.2, P.steelD);
        for (const s of [-1, 1]) {
          m.box(0, 0.142, s * 1.3, 2.6, 0.012, 0.09, P.yellow, { bevel: 0 });
          m.box(s * 1.3, 0.142, 0, 0.09, 0.012, 2.6, P.yellow, { bevel: 0 });
        }
        for (const x of [-1, 1]) for (const z of [-1, 1]) {
          m.box(x * PILLARS.at, 0.52, z * PILLARS.at, 0.4, 0.94, 0.4, P.steel);
          m.box(x * PILLARS.at, 1.01, z * PILLARS.at, 0.26, 0.06, 0.26, P.yellow);
          m.at(x * 0.86, 0.6, z * 0.86, Math.atan2(-z, x), () => m.cyl(0, 0, 0, 0.09, 0.5, 8, P.copper, { axis: 'x', cap: false }));
        }
        m.cyl(0, 0.42, 0, 1.0, 0.74, 24, P.iron, { top: P.steelD });
        m.cyl(0, 0.81, 0, 1.02, 0.07, 24, P.steel, { cap: false });
        m.cyl(0, 0.796, 0, 0.77, 0.01, 24, P.black, { bevel: 0 });
        // A heavy grille over the glowing bed.
        for (let i = -2; i <= 2; i++) {
          const z = i * 0.28;
          m.box(0, 0.85, z, Math.sqrt(Math.max(0.01, 0.78 * 0.78 - z * z)) * 2, 0.07, 0.1, P.steelD);
        }
        m.box(0, 0.875, 0, 0.13, 0.07, 1.54, P.steelD);
      }),
      glowing('coals', (m) => {
        m.cyl(0, 0.805, 0, 0.76, 0.01, 24, COALS, { bevel: 0 });
        for (const y of [0.24, 0.52]) m.cyl(0, y, 0, 1.005, 0.05, 24, tone(COALS, 0.8), { cap: false });
      }),
      glowing('core', (m) => m.cyl(0, 0.815, 0, 0.34, 0.01, 16, HOT, { bevel: 0 })),
    );
    for (let i = 0; i < GAUGE; i++) {
      const a = ((i + 0.5) / GAUGE) * Math.PI * 2 - Math.PI / 2;
      object.add(glowing(`gauge${i}`, (m) => m.at(Math.cos(a) * 0.9, 0.862, Math.sin(a) * 0.9, -a, () => m.box(0, 0, 0, 0.11, 0.02, 0.3, MARK, { bevel: 0 }))));
    }
    return object;
  },
  pose(object, s, time) {
    // Steady, with a slow breath: no flicker.
    const breath = 1 + 0.035 * Math.sin(time * 2.1) + 0.015 * Math.sin(time * 5.3 + 1);
    const burns = s.fuel > 0 ? (0.8 + 0.5 * s.drive) * breath : 0.12;
    (part(object, 'coals').userData.tint as THREE.Color).setScalar(burns);
    (part(object, 'core').userData.tint as THREE.Color).setScalar(burns);
    const full = s.fuel * GAUGE;
    const low = s.fuel < 0.2;
    for (let i = 0; i < GAUGE; i++) {
      const k = Math.max(0, Math.min(1, full - i));
      shine(object, `gauge${i}`, k > 0 ? (low ? RED : ORANGE) : DIM.set('#2a2f36'), k > 0 ? 0.35 + 1.25 * k : 1);
    }
  },
};
