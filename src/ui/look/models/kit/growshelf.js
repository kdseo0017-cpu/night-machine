// The shelf of the three grow racks (mushroom.js, potato.js, fiberwood.js), 1 x 1, its front at +z: one frame, for each
// another colour and another crop.
import { crack, mixPaint, tone } from './kit.js';

/** The trays from the lowest to the highest: the outside of the back and the front wall, and the height of the rim. */
export const TRAYS = [
  { back: 0.158, front: 0.475, y: 0.19 },
  { back: -0.162, front: 0.14, y: 0.28 },
  { back: -0.48, front: -0.18, y: 0.37 },
];
const WALL = 0.032;
/** Where the end walls begin; outside of them only the frame, which touches the next rack. */
export const END = 0.462;
/**
 * Two dark end frames that step up with three trays of folded steel. `steel` = the trays, `bed` = what shows at their
 * ground, `bar(i)` = the slim bar low in both ends of tray i: the one part that differs from rack to rack.
 * fill(i, tray) adds what grows, as children of `tray0` to `tray2`.
 */
export function shelf(m, C, { steel, bed, bar }, fill) {
  for (const s of [-1, 1]) {
    TRAYS.forEach(({ back, front, y }) => m.box(s * 0.481, y / 2 + 0.005, (back + front) / 2, 0.038, y + 0.01, front - back + 0.018, C.frame, { bevel: 0.009 }));
  }
  const lip = mixPaint(steel, C.light, 0.28);
  TRAYS.forEach(({ back, front, y }, i) => {
    const mid = (back + front) / 2, z0 = back + WALL, z1 = front - WALL, low = y - 0.1;
    m.part(`tray${i}`, 0.46, y, mid, () => {
      m.box(0, y - 0.05, front - WALL / 2, 2 * END, 0.1, WALL, steel, { bevel: 0.009, bottom: true, top: lip });
      m.box(0, y - 0.05, back + WALL / 2, 2 * END, 0.1, WALL, steel, { bevel: 0.009, bottom: true, top: lip });
      m.quad([-END, low, z0], [END, low, z0], [END, low, z1], [-END, low, z1], [0, -1, 0], C.dark);
      m.plane(0, low + 0.002, mid, 2 * END, z1 - z0, bed);
      for (const s of [-1, 1]) {
        const a = [s * 0.462, y - 0.02, z1 - 0.01], b = [s * 0.462, y - 0.02, z0 + 0.01], c = [s * 0.442, y - 0.04, z0 + 0.01], d = [s * 0.442, y - 0.04, z1 - 0.01];
        if (s > 0) m.quad(d, a, b, c, [-0.7, 0.7, 0], bar(i));
        else m.quad(a, d, c, b, [0.7, 0.7, 0], bar(i));
      }
      fill(i, { ...TRAYS[i], mid, z0, z1 });
    });
  });
  // Broken: a black hole where the top tray hung, and its front wall torn through.
  m.part('hurt', 0, 0, 0, () => m.plane(0, 0.14, -0.325, 0.922, 0.29, tone(C.dark, 0.35)));
  m.part('torn', 0.46, 0.37, -0.33, () => crack(m, [[-0.17, -0.172], [-0.14, -0.19], [-0.18, -0.208], [-0.17, -0.222]], 0.07, 0.373, tone(C.dark, 0.4)), 'tray2');
}
/** The top tray is off its left hook and lies across the tray below. */
export function breakShelf(r, hurt) {
  r.show('hurt', !!hurt).show('torn', !!hurt);
  if (hurt) r.turn('tray2', 0.05, 0.37, 0.03).move('tray2', -0.035, 0.014, 0.035);
}
