/** A door of two leaves that slide apart along x, between two posts. Its lamps say whether it is locked. */
import { DOOR_H, WALL_H } from '../dims';
import { paint, tone } from '../gl/geo';
import { rng } from '../noise';
import { GREEN, glowing, group, P, part, RED, shine, solid } from './parts';
import type { KitModule } from './types';
import { rubble } from './wall';

const LEAF = paint('#3f8794', 0.45, 0.2);
const MARK = paint('#ffffff', 1);

export const door: KitModule = {
  height: DOOR_H,
  variants: 1,
  breaks: true,
  build(o) {
    if (o.stage >= 5) {
      return group(
        solid('wreck', (m) => {
          const r = rng(5);
          rubble(m, r, 12, 0.4, 0.18, LEAF, P.wallFresh);
          m.at(0.1, 0.1, -0.12, 0.5, () => m.box(0, 0, 0, 0.42, 0.07, 0.5, tone(LEAF, 0.8), { bottom: true }), 0.12, 0.1);
          for (const s of [-1, 1]) m.box(s * 0.45, 0.2, 0, 0.1, 0.4, 0.4, P.steelD);
        }),
      );
    }
    const worn = 1 - o.stage * 0.1;
    const leaf = (side: number) =>
      solid(side < 0 ? 'left' : 'right', (m) => {
        const r = rng(9 + o.stage * 3 + side);
        m.box(0, DOOR_H / 2, 0, 0.45, DOOR_H, 0.36, tone(LEAF, (side < 0 ? 1 : 0.92) * worn));
        m.box(0, DOOR_H + 0.006, 0, 0.27, 0.012, 0.14, P.yellow, { bevel: 0 });
        // Dents and torn plates.
        for (let i = 0; i < o.stage * 2; i++) m.at((r() - 0.5) * 0.34, DOOR_H + 0.008, (r() - 0.5) * 0.24, r() * 3, () => m.box(0, 0, 0, 0.05 + r() * 0.12, 0.014, 0.03 + r() * 0.05, P.black, { bevel: 0 }));
      });
    return group(
      solid('frame', (m) => {
        m.box(0, 0.012, 0, 1, 0.024, 0.98, P.steelD, { bevel: 0 });
        for (const s of [-1, 1]) {
          m.box(s * 0.46, WALL_H / 2, 0, 0.1, WALL_H, 0.62, P.steelD);
          m.box(s * 0.46, WALL_H + 0.004, 0, 0.06, 0.01, 0.4, P.steel, { bevel: 0 });
          for (const k of [-1, 1]) m.box(s * 0.25, 0.03, k * 0.38, 0.4, 0.012, 0.08, P.yellow, { bevel: 0 });
        }
      }),
      leaf(-1),
      leaf(1),
      glowing('lamps', (m) => {
        for (const s of [-1, 1]) for (const k of [-1, 1]) m.box(s * 0.46, WALL_H + 0.016, k * 0.25, 0.07, 0.02, 0.07, MARK, { bevel: 0 });
      }),
    );
  },
  pose(object, s) {
    if (object.children.length < 3) return;
    // An open leaf slides into its post and under the wall beside it.
    part(object, 'left').position.x = -0.232 - 0.42 * s.open;
    part(object, 'right').position.x = 0.232 + 0.42 * s.open;
    shine(object, 'lamps', s.locked ? RED : GREEN, s.locked ? 2.2 : 0.9);
  },
};
