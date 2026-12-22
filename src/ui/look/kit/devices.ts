/** The machines that make things: the drill, the smelter and the collector. */
import { glow, paint, tone } from '../gl/geo';
import { glowing, group, ORANGE, P, part, shine, solid, WHITE } from './parts';
import type { KitModule } from './types';

const MARK = paint('#ffffff', 1);

/** The drill stands over a hole in the deck: a turning head in an open tower, its motor at the far end, a tray in front. */
export const drill: KitModule = {
  height: 0.8,
  tray: [0, 0.2, 0.62],
  build: ({ w, h }) => {
    const head = solid('head', (m) => {
      m.cyl(0, 0.36, 0, 0.13, 0.62, 12, P.steelL, { top: P.steelD });
      for (let i = 0; i < 3; i++) m.at(0, 0.6, 0, (i / 3) * Math.PI * 2, () => m.box(0.17, 0, 0, 0.26, 0.09, 0.11, P.steelL));
      for (let i = 0; i < 6; i++) m.at(0, 0.1 + i * 0.07, 0, i * 1.05, () => m.box(0.13, 0, 0, 0.2, 0.05, 0.1, P.steelL));
      m.cyl(0, 0.69, 0, 0.09, 0.05, 8, P.yellow);
    });
    head.position.z = -0.12;
    return group(
      solid('frame', (m) => {
        m.box(0, 0.05, 0, w - 0.06, 0.1, h - 0.06, P.steelD);
        // The hole, with a striped rim.
        m.cyl(0, 0.105, -0.12, 0.33, 0.02, 20, P.black, { bevel: 0 });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          m.at(Math.cos(a) * 0.38, 0.115, -0.12 + Math.sin(a) * 0.38, -a, () => m.box(0, 0, 0, 0.08, 0.03, 0.14, i % 2 ? P.black : P.yellow, { bevel: 0 }));
        }
        // The tower's legs and beams.
        for (const x of [-1, 1]) for (const z of [-0.52, 0.28]) m.box(x * 0.4, 0.4, z, 0.1, 0.7, 0.1, P.orange);
        for (const x of [-1, 1]) m.box(x * 0.4, 0.74, -0.12, 0.11, 0.09, 0.9, P.orange);
        // The motor.
        m.box(0, 0.34, -h / 2 + 0.24, 0.62, 0.5, 0.36, P.orange);
        m.cyl(0, 0.61, -h / 2 + 0.24, 0.13, 0.06, 10, P.steelL);
        for (const s of [-1, 0, 1]) m.box(s * 0.16, 0.3, -h / 2 + 0.055, 0.07, 0.3, 0.02, P.black, { bevel: 0 });
        // The tray for what comes up.
        m.box(0, 0.14, 0.64, w - 0.16, 0.1, 0.52, tone(P.steelD, 0.8));
        for (const x of [-1, 1]) m.box(x * (w / 2 - 0.1), 0.24, 0.64, 0.06, 0.14, 0.54, P.steel);
        m.box(0, 0.24, 0.9, w - 0.16, 0.14, 0.06, P.steel);
      }),
      head,
    );
  },
  pose(object, s, time) {
    const head = part(object, 'head');
    head.rotation.y = -time * 7 * s.works;
    head.position.y = s.works > 0 ? 0.03 * Math.sin(time * 3.1 + s.seed) : 0.05;
  },
};

const MOUTH = glow('#ff7a24', 3.2);
const MELT = glow('#ffc27a', 5);

/** The smelter: a brick furnace with a glowing pot and a mouth, a flue, and a tray in front. */
export const smelter: KitModule = {
  height: 0.85,
  tray: [0, 0.22, 0.68],
  build: ({ w, h }) =>
    group(
      solid('body', (m) => {
        m.box(0, 0.05, 0, w - 0.06, 0.1, h - 0.06, P.steelD);
        m.box(0, 0.38, -0.3, w - 0.14, 0.62, 1.2, P.brick, { bevel: 0.09 });
        for (const z of [-0.78, -0.3, 0.18]) m.box(0, 0.4, z, w - 0.09, 0.6, 0.07, P.steelD);
        // The pot in the top.
        m.cyl(0, 0.72, -0.12, 0.33, 0.1, 18, P.iron);
        m.cyl(0, 0.775, -0.12, 0.25, 0.01, 18, P.black, { bevel: 0 });
        // The flue.
        m.cyl(0.18, 0.86, -0.66, 0.13, 0.42, 12, P.iron, { top: P.soot });
        m.cyl(0.18, 1.02, -0.66, 0.15, 0.06, 12, P.orange, { cap: false });
        m.box(0, 0.12, 0.68, w - 0.16, 0.1, 0.5, tone(P.steelD, 0.8));
        for (const x of [-1, 1]) m.box(x * (w / 2 - 0.1), 0.22, 0.68, 0.06, 0.14, 0.52, P.steel);
        m.box(0, 0.22, 0.93, w - 0.16, 0.14, 0.06, P.steel);
        m.box(0, 0.2, 0.36, 0.42, 0.2, 0.2, P.brickD);
      }),
      glowing('melt', (m) => m.cyl(0, 0.785, -0.12, 0.24, 0.01, 18, MELT, { bevel: 0 })),
      glowing('mouth', (m) => {
        m.box(0, 0.302, 0.38, 0.26, 0.012, 0.16, MOUTH, { bevel: 0 });
        m.box(0, 0.2, 0.465, 0.26, 0.14, 0.012, MOUTH, { bevel: 0 });
      }),
    ),
  pose(object, s, time) {
    const k = s.works * (0.92 + 0.08 * Math.sin(time * 2.6 + s.seed));
    part(object, 'melt').visible = part(object, 'mouth').visible = k > 0.01;
    shine(object, 'melt', WHITE, k);
    shine(object, 'mouth', WHITE, k);
  },
};


/** The collector: while the machine drives, rollers draw in what lies in its way. */
export const collector: KitModule = {
  height: 0.6,
  tray: [0, 0.3, 0.24],
  build: ({ w, h }) => {
    const roller = solid('roller', (m) => {
      m.cyl(0, 0, 0, 0.11, w - 0.24, 10, P.steelL, { axis: 'x', capStart: true });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        for (const x of [-0.24, 0, 0.24]) m.at(x + (i % 2) * 0.06, Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0, () => m.box(0, 0, 0, 0.05, 0.06, 0.06, P.yellow, { bevel: 0.01, bottom: true }), -a);
      }
    });
    roller.position.set(0, 0.44, -0.27);
    return group(
      solid('body', (m) => {
        m.box(0, 0.06, 0, w - 0.06, 0.12, h - 0.06, P.steelD);
        const green = paint('#6f9a8b', 0.5, 0.1);
        for (const x of [-1, 1]) m.box(x * 0.42, 0.3, 0, 0.1, 0.5, h - 0.1, green);
        m.box(0, 0.3, -0.43, w - 0.1, 0.5, 0.08, green);
        m.box(0, 0.22, 0.43, w - 0.1, 0.3, 0.08, green);
        m.box(0, 0.24, 0.16, w - 0.22, 0.06, 0.5, tone(P.steelD, 0.75), { bevel: 0 });
        // A bar of stripes between the roller and the tray.
        for (let i = 0; i < 5; i++) m.box(-0.28 + i * 0.14, 0.5, -0.08, 0.1, 0.05, 0.08, i % 2 ? P.black : P.yellow, { bevel: 0 });
      }),
      roller,
      glowing('lamp', (m) => m.box(0.42, 0.556, 0.36, 0.06, 0.012, 0.12, MARK, { bevel: 0 })),
    );
  },
  pose(object, s, time) {
    part(object, 'roller').rotation.x = time * 6 * s.works;
    shine(object, 'lamp', ORANGE, 0.2 + 1.8 * s.works);
  },
};
