/** What stands still: the firing step, the bed, the combat rack and the material rack. */
import { STEP_H } from '../dims';
import { paint, tone, type Vec3 } from '../gl/geo';
import { HELMET, rifle } from './otter';
import { group, nothing, P, part, solid } from './parts';
import type { KitModule } from './types';

/** Lifts an otter's gun over the wall. */
export const firingStep: KitModule = {
  height: STEP_H,
  build: () =>
    group(
      solid('step', (m) => {
        m.box(0, STEP_H / 2, 0, 0.9, STEP_H, 0.9, P.steel);
        m.box(0, STEP_H + 0.004, 0, 0.6, 0.008, 0.6, P.rubber, { bevel: 0 });
        for (const s of [-1, 1]) {
          m.box(s * 0.36, STEP_H + 0.006, 0, 0.07, 0.012, 0.66, P.yellow, { bevel: 0 });
          m.box(0, STEP_H + 0.006, s * 0.36, 0.66, 0.012, 0.07, P.yellow, { bevel: 0 });
        }
      }),
    ),
  pose: nothing,
};

const BLANKETS = [paint('#cf4d3e', 0.92), paint('#4f9d58', 0.92), paint('#3f76bd', 0.92), paint('#dba92c', 0.92)] as const;
/** How high an otter lies in a bed. */
export const BED_TOP = 0.42;

/** Its head is at the far end, away from the viewer. */
export const bed: KitModule = {
  height: 0.5,
  variants: BLANKETS.length,
  build: ({ w, h, variant }) =>
    group(
      solid('bed', (m) => {
        const blanket = BLANKETS[variant] ?? BLANKETS[0];
        m.box(0, 0.14, 0, w - 0.14, 0.28, h - 0.12, P.woodD);
        m.box(0, 0.33, 0, w - 0.24, 0.14, h - 0.24, P.cream);
        m.box(0, 0.37, h * 0.17, w - 0.2, 0.16, h * 0.58, blanket);
        m.box(0, 0.4, -h * 0.09, w - 0.2, 0.1, 0.16, tone(blanket, 1.3));
        m.box(0, 0.43, -h / 2 + 0.3, 0.5, 0.12, 0.3, P.white);
        m.box(0, 0.3, -h / 2 + 0.08, w - 0.12, 0.6, 0.1, P.wood);
      }),
    ),
  pose: nothing,
};

/**
 * The combat rack: open bays that work like a shadow board. Pale marks in the shape of a helmet and a rifle show in an
 * empty bay, so that "the gear has been taken" reads without a word.
 */
export const gearRack: KitModule = {
  height: 0.88,
  build: ({ w }) => {
    const frame = solid('frame', (m) => {
      m.box(0, 0.07, 0, w - 0.04, 0.14, 0.86, P.steelD);
      m.box(0, 0.44, -0.36, w - 0.04, 0.88, 0.12, P.olive);
      for (let i = 0; i <= w; i++) m.box(-w / 2 + 0.04 + (i * (w - 0.08)) / w, 0.38, 0, 0.08, 0.76, 0.8, P.olive);
      for (let i = 0; i < w; i++) {
        const x = -w / 2 + 0.5 + i;
        m.box(x, 0.15, 0.03, 0.74, 0.02, 0.64, tone(P.canvas, 0.6), { bevel: 0 });
        m.box(x, 0.885, -0.36, 0.34, 0.012, 0.07, P.yellow, { bevel: 0 });
        m.box(x + 0.13, 0.166, 0.02, 0.075, 0.012, 0.6, P.cream, { bevel: 0 });
        m.box(x + 0.13, 0.166, 0.21, 0.13, 0.012, 0.14, P.cream, { bevel: 0 });
        m.cyl(x - 0.14, 0.166, -0.18, 0.135, 0.012, 10, P.cream, { bevel: 0 });
        m.cyl(x - 0.14, 0.168, -0.18, 0.085, 0.012, 10, tone(P.canvas, 0.6), { bevel: 0 });
        for (const z of [-0.16, 0.2]) m.cyl(x + 0.26, 0.2, z, 0.03, 0.08, 6, P.steelL);
      }
    });
    const object = group(frame);
    for (let i = 0; i < w; i++) {
      const x = -w / 2 + 0.5 + i;
      const set = group(
        solid('gun', (m) => m.at(x + 0.13, 0.24, 0.04, -Math.PI / 2, () => rifle(m), 0, 0.12), false),
        solid('helmet', (m) => {
          const dark = tone(HELMET, 0.72);
          m.ball(x - 0.14, 0.17, -0.18, 0.18, 0.125, 0.17, HELMET, { seg: 10, rings: 4, half: true, paintFn: (_x, ny, nz) => (Math.abs(nz) < 0.16 ? P.cream : ny > 0.5 ? HELMET : dark) });
        }, false),
      );
      set.name = `set${i}`;
      object.add(set);
    }
    return object;
  },
  pose(object, s) {
    for (let i = 0; i < object.children.length - 1; i++) part(object, `set${i}`).visible = i < s.gear;
  },
};

const SHELF_H = 0.34;
const places: Vec3[] = [];
for (const z of [-0.27, 0, 0.27]) for (const x of [-0.27, 0, 0.27]) places.push([x, SHELF_H, z]);

/** The material rack: an open crate shelf. What lies in it is drawn by whoever draws the goods. */
export const materialRack: KitModule = {
  height: 0.62,
  shelves: places,
  build: ({ w, h }) =>
    group(
      solid('rack', (m) => {
        m.box(0, 0.04, 0, w - 0.06, 0.08, h - 0.06, P.woodD);
        m.box(0, SHELF_H - 0.03, 0, w - 0.12, 0.06, h - 0.12, tone(P.wood, 0.55), { bevel: 0 });
        for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(x * (w / 2 - 0.07), 0.3, z * (h / 2 - 0.07), 0.1, 0.6, 0.1, P.woodL);
        for (const s of [-1, 1]) {
          m.box(s * (w / 2 - 0.05), 0.42, 0, 0.05, 0.14, h - 0.2, P.wood);
          m.box(0, 0.42, s * (h / 2 - 0.05), w - 0.2, 0.14, 0.05, P.wood);
          m.box(s * (w / 2 - 0.05), 0.16, 0, 0.045, 0.1, h - 0.2, P.woodD);
          m.box(0, 0.16, s * (h / 2 - 0.05), w - 0.2, 0.1, 0.045, P.woodD);
        }
      }),
    ),
  pose: nothing,
};

