// The fuel tank, 2 x 1, its long side along x: a plain stand-in until the real one is drawn. A grey cylinder that lies in
// two saddles; along its top runs one narrow slot, and in it the black level.
//   state: { x, z, yaw, fill: 0..1, hurt }
import { clamp01, crack, Mesher, own, Rig, soot, blot } from './kit.js';

const R = 0.4, Y = 0.44, TOP = Y + R;
/** Half the length of the slot, half its width, and how far the level begins from its end. */
const SLOT = { long: 0.6, wide: 0.075, in: 0.015 };
const FLAT = { bevel: 0 };

export function build({ cap = 1 } = {}) {
  const m = new Mesher();
  const body = own('#7c7f7c', 0.5, 0.15), cap_ = own('#8f928e', 0.45, 0.2), frame = own('#4b4f51', 0.55, 0.25), slot = own('#565b5c', 0.8), level = own('#07080a', 0.35);
  for (const x of [-0.6, 0.6]) m.box(x, 0.14, 0, 0.14, 0.28, 0.84, frame, { bevel: 0.02 });
  m.part('tank', 0, 0, 0, () => {
    m.cyl(0, Y, 0, R, 1.6, 22, body, { axis: 'x', bevel: 0.05 });
    for (const s of [-1, 1]) m.cyl(s * 0.85, Y, 0, R * 0.72, 0.1, 18, cap_, { axis: 'x', bevel: 0.03 });
    // The rim of the slot, and its floor.
    m.box(0, TOP, 0, 2 * SLOT.long + 0.07, 0.03, 2 * SLOT.wide + 0.07, frame, { bevel: 0.008 });
    m.plane(0, TOP + 0.017, 0, 2 * SLOT.long, 2 * SLOT.wide, slot);
  });
  // It grows from one end. A turned tank has that end below, so that the level rises up the picture.
  m.part('level', -SLOT.long + SLOT.in, TOP + 0.018, 0, () => m.box(0, TOP + 0.022, 0, 2 * (SLOT.long - SLOT.in), 0.01, 2 * (SLOT.wide - SLOT.in), level, FLAT), 'tank');
  m.part('hurt', 0, 0, 0, () => {
    blot(m, 0.3, TOP + 0.02, 0.02, 0.34, 0.3, 4, soot);
    crack(m, [[-0.5, 0.2], [-0.2, 0.12], [0.1, 0.22], [0.4, 0.1]], 0.05, TOP - 0.02);
  }, 'tank');
  return new Rig('tank', m, { cap });
}

export function pose(o, s) {
  const r = o.put(s), full = clamp01(s.fill ?? 0);
  r.size('level', Math.max(0.001, full), 1, 1).show('level', full > 0.004).show('hurt', !!s.hurt);
  if (s.hurt) r.turn('tank', 0.1, 0.05, -0.06).size('tank', 0.98, 0.66, 0.98);
  r.done();
}
