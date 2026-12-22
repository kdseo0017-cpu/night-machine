// The lever, 1 x 1: up = the machine lives, down = everything goes to the guns.
//   state: { x, z, yaw, down: 0..1 }
import { Mesher, paint, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P } from './common.js';
export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  m.box(0, 0.23, 0, 0.84, 0.46, 0.88, P.steelD);
  m.box(0, 0.48, 0, 0.54, 0.05, 0.74, P.steelL);
  m.box(0, 0.507, 0, 0.12, 0.012, 0.58, P.black, { bevel: 0 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) m.box(s * 0.335, 0.466, -0.3 + i * 0.2, 0.1, 0.012, 0.12, P.yellow, { bevel: 0 });
  m.cyl(0.19, 0.52, -0.26, 0.065, 0.03, 10, glowPaint('#6dffae', 2.4, 1), { bevel: 0.01 });
  m.cyl(0.19, 0.52, 0.26, 0.065, 0.03, 10, glowPaint('#ff4a22', 3.4, 2), { bevel: 0.01 });
  m.part('arm', 0, 0.44, 0, () => {
    m.box(0, 0.68, 0, 0.09, 0.46, 0.09, P.steelL, { bottom: true });
    m.box(0, 0.96, 0, 0.42, 0.15, 0.15, paint('#d8402a', 0.42), { bottom: true });
  });
  return new Rig('lever', m, { cap, glows: 2 });
}
export function pose(o, s) { const d = s.down || 0; o.put(s).turn('arm', -0.85 + 1.7 * d).glow(1, 1 - d).glow(2, d).done(); }
export const states = [{ down: 0 }, { down: 0.5 }, { down: 1 }];
