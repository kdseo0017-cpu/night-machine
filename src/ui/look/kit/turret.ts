/** The basic turret: a round foot, a head with two barrels, and a searchlight on its shoulder. */
import { Mesher, paint } from '../gl/geo';
import { rng } from '../noise';
import { glowing, group, LENS, ORANGE, P, part, RED, shine, solid } from './parts';
import type { KitModule } from './types';
import { rubble } from './wall';

const BODY = paint('#e2a726', 0.45, 0.1);
const STEEL = paint('#7c848e', 0.4, 0.4);
const DARK = paint('#3b4047', 0.45, 0.4);
const LIGHT = paint('#b2b9c1', 0.32, 0.5);
const MARK = paint('#ffffff', 1);

/** Where the searchlight's lens sits, from the turret's middle, while the head points along +x. */
export const LENS_AT = { x: 0.17, y: 0.4, z: -0.27 };

function foot(m: Mesher): void {
  m.cyl(0, 0.05, 0, 0.42, 0.1, 8, STEEL, { turn: Math.PI / 8, smooth: false });
  m.cyl(0, 0.13, 0, 0.31, 0.06, 14, DARK);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    m.cyl(Math.cos(a) * 0.35, 0.115, Math.sin(a) * 0.35, 0.035, 0.035, 6, LIGHT);
  }
}

export const turret: KitModule = {
  height: 0.55,
  breaks: true,
  build(o) {
    if (o.stage >= 5) {
      return group(
        solid('wreck', (m) => {
          foot(m);
          m.at(0.12, 0.16, 0.05, 0.7, () => m.box(0, 0, 0, 0.42, 0.22, 0.4, P.soot, { bottom: true }), 0.4, 0.3);
          m.at(0.3, 0.12, -0.2, -0.5, () => m.cyl(0, 0, 0, 0.045, 0.34, 8, DARK, { axis: 'x', capStart: true }), 0, -0.3);
          rubble(m, rng(23), 7, 0.36, 0.1, STEEL, BODY);
        }),
      );
    }
    const head = group(
      solid('body', (m) => {
        m.box(-0.04, 0.27, 0, 0.44, 0.26, 0.42, BODY);
        m.box(0.17, 0.26, 0, 0.14, 0.2, 0.46, DARK);
        m.cyl(-0.08, 0.415, 0, 0.11, 0.04, 10, LIGHT);
        m.box(-0.22, 0.34, 0, 0.1, 0.13, 0.38, DARK);
        m.box(0.04, 0.35, -0.27, 0.22, 0.18, 0.16, DARK);
      }),
      glowing('lens', (m) => {
        m.box(0.155, 0.35, -0.27, 0.02, 0.13, 0.12, MARK, { bevel: 0, bottom: true });
        m.box(0.1, 0.443, -0.27, 0.1, 0.01, 0.1, MARK, { bevel: 0 });
      }),
      glowing('sign', (m) => m.cyl(-0.08, 0.44, 0, 0.062, 0.02, 10, MARK, { bevel: 0 })),
    );
    head.name = 'head';
    const guns = solid('guns', (m) => {
      for (const s of [-1, 1]) {
        m.cyl(0.36, 0, s * 0.09, 0.045, 0.32, 8, DARK, { axis: 'x' });
        m.cyl(0.5, 0, s * 0.09, 0.058, 0.06, 8, STEEL, { axis: 'x' });
      }
    });
    head.add(guns);
    return group(solid('foot', foot), head);
  },
  pose(object, s) {
    if (object.children.length < 2) return;
    const head = part(object, 'head');
    // Folded, the head rests low and the guns hang down.
    head.position.set(-0.045 * s.kick, 0.05 - 0.07 * (1 - s.awake), 0);
    const guns = part(object, 'guns');
    guns.position.set(-0.07 * s.kick - 0.05 * (1 - s.awake), 0.26, 0);
    guns.rotation.z = -0.42 * (1 - s.awake);
    shine(object, 'lens', LENS, s.lamp * 3.2);
    shine(object, 'sign', s.off ? RED : ORANGE, s.awake * (s.off ? 3.4 : 1.9));
  },
};
