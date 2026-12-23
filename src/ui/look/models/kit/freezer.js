// The freezer rack: the box of the material rack (rack.js) in white. Its cooler sits in the front right corner, which the
// lid leaves free, so that the blue is at the same corner whether it is shut or open; inside, the cold plate runs along the
// back edge.
//   state: that of rack.js, and { mode: 'nopower' | any other, warm: 0..1 = how far it has thawed }
//   air(fx, state): its cold breath, with { opened: seconds since the lid began to lift, -1 = it is shut }
import { hash2 as hash } from '../../noise.ts';
import { BACK, CORNER, lidBox, lidPose, shelves, TOP, WELLS } from './case.js';
import { clamp01, Mesher, mixPaint, Rig, slots, soot, statusLight, tone } from './kit.js';

export { shelves };

export function build({ cap = 1 } = {}) {
  const C = slots('freezer');
  const m = new Mesher();
  const blue = tone(C.cold, 0.42); // less of it than of the light inside: a colour, not a lamp
  const ice = mixPaint(tone(C.body, 0.55), tone(C.cold, 0.4), 0.35);
  const P = {
    panel: C.body, foam: tone(C.body, 0.95), well: tone(C.body, 0.8), divider: tone(C.body, 0.7), edge: tone(C.light, 0.95), bright: tone(C.body, 1.15), knob: C.metal,
    lid: { ...tone(C.body, 0.7), r: 0.6 }, hem: tone(C.body, 1.15), lining: tone(C.body, 0.95), slot: tone(C.metal, 0.4), soot, torn: C.metal,
  };
  lidBox(m, P, {
    corner: true,
    onLid: (y) => {
      m.box(0, y, 0.335, 0.25, 0.012, 0.13, tone(C.body, 0.52), { bevel: 0.004 });
      m.box(0, y + 0.006, 0.335, 0.13, 0.008, 0.032, C.body, { bevel: 0.003 });
    },
  });
  // The cooler: a blue corner with two arms along the edges, the status light on it.
  const at = (CORNER + 0.49) / 2, wide = 0.49 - CORNER;
  m.box(at, TOP / 2 + 0.01, at, wide, TOP + 0.03, wide, C.metal, { bevel: 0.02 });
  m.box(at, TOP + 0.026, at, wide - 0.024, 0.014, wide - 0.024, blue, { bevel: 0.006 });
  m.box(CORNER - 0.15, TOP + 0.004, 0.461, 0.31, 0.018, 0.05, blue, { bevel: 0.004 });
  m.box(0.461, TOP + 0.004, CORNER - 0.15, 0.05, 0.018, 0.31, blue, { bevel: 0.004 });
  m.cyl(at, TOP + 0.036, at, 0.045, 0.02, 10, C.dark, { bevel: 0.004 });
  m.ball(at, TOP + 0.044, at, 0.034, 0.022, 0.034, C.status, { seg: 10, rings: 3, half: true });
  // The cold plate along the back edge of the wells, and hoarfrost on their floors, which draws back as it thaws.
  m.box(0, 0.41, BACK + 0.014, 0.86, 0.075, 0.03, C.cold, { bevel: 0.006 });
  WELLS.forEach(([x0, x1, z0, z1], i) => m.part(`ice${i}`, (x0 + x1) / 2, 0, (z0 + z1) / 2, () => m.plane((x0 + x1) / 2, 0.034, (z0 + z1) / 2, x1 - x0 - 0.08, z1 - z0 - 0.08, ice)));
  return new Rig('freezer', m, { cap, glows: 2, tints: 2 });
}

export function pose(o, s, t) {
  const r = lidPose(o.put(s), s);
  for (let i = 0; i < 4; i++) r.size(`ice${i}`, 1 - 0.85 * clamp01(s.warm ?? 0));
  statusLight(r, s, t);
  r.glow(2, s.mode === 'nopower' ? 0 : 0.8).done();
}

/** The cold breath: `opened` = seconds since the lid began to lift. It wells up, rolls over the rim and is gone. */
export function air(fx, s) {
  const cold = 1 - (s.warm ?? 0), long = 2.6;
  if (!(s.opened >= 0) || cold <= 0.1) return;
  for (let i = 0; i < 9; i++) {
    const seed = (s.x || 0) * 7.1 + (s.z || 0) * 3.7 + i, k = (s.opened - 0.12 - i * 0.05) / long;
    if (k <= 0 || k >= 1) continue;
    const a = i * 2.4 + hash(i, seed, 1), out = 0.12 + 0.42 * (1 - (1 - k) ** 2) * (0.6 + 0.6 * hash(i, seed, 2));
    const thick = Math.min(1, k / 0.08) * (1 - k) ** 1.6;
    fx.smoke(s.x + Math.cos(a) * out, 0.45 + 0.28 * Math.sin(Math.min(1, k * 1.6) * Math.PI), s.z + Math.sin(a) * out, 0.34 + k * 0.6, [0.62, 0.78, 0.9], 1.25, 0.5 * cold * thick, a + k, seed, 0.6);
  }
}
