// A sliding door in a wall that runs along x (turn it with yaw for the other way).
//   state: { x, z, yaw, open: 0..1, lock: 0..1, hurt: 0..3 | 'wreck' }
// Its two leaves slide into the walls beside it; a locked door has a heavy bar across and red lights.
import { Mesher, paint, tone } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P, blot, crack, shard } from './common.js';
import { WALL_H, DOOR_H } from '../view/dims.js';

const LEAF = paint('#3f8a99', 0.45, 0.2), LEAF_L = tone(LEAF, 1.18), LEAF_D = tone(LEAF, 0.62);
const LIGHT = { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 };

function body() {
  const m = new Mesher();
  m.box(0, 0.004, 0, 0.98, 0.012, 0.98, P.steelD, { bevel: 0 }); // threshold
  m.box(0, 0.014, 0, 0.94, 0.012, 0.1, P.black, { bevel: 0 }); // the rail the leaves run in
  for (const s of [-1, 1]) {
    for (const k of [-1, 1]) m.box(s * 0.22, 0.012, k * 0.38, 0.3, 0.012, 0.1, P.yellow, { bevel: 0 });
    m.box(s * 0.45, WALL_H / 2 - 0.02, 0, 0.1, WALL_H - 0.04, 0.62, P.steelD, { top: P.steel });
    for (const k of [-1, 1]) m.box(s * 0.45, WALL_H - 0.03, k * 0.2, 0.065, 0.035, 0.14, LIGHT, { bevel: 0.012 });
    m.part(s < 0 ? 'left' : 'right', s * 0.235, 0, 0, () => {
      m.box(s * 0.235, DOOR_H / 2, 0, 0.462, DOOR_H, 0.4, s < 0 ? LEAF : tone(LEAF, 0.92), { top: s < 0 ? LEAF_L : LEAF });
      m.box(s * 0.26, DOOR_H + 0.012, 0, 0.27, 0.03, 0.2, LEAF_D, { bevel: 0.012 }); // a sunk panel
      m.box(s * 0.045, DOOR_H + 0.012, 0, 0.055, 0.03, 0.34, P.yellow, { bevel: 0.012 }); // the meeting edge
    });
  }
  // damage, hidden on a whole door
  m.part('scuff', 0, 0, 0, () => { blot(m, -0.24, DOOR_H + 0.032, 0.05, 0.16, 0.14, 4); crack(m, [[-0.42, -0.1], [-0.3, 0.02], [-0.16, 0.0]], 0.05, DOOR_H + 0.036); }, 'left');
  m.part('hole', 0, 0, 0, () => {
    blot(m, 0.25, DOOR_H + 0.032, -0.02, 0.17, 0.17, 9);
    for (const [x, z, a] of [[0.12, -0.12, 0.5], [0.34, 0.1, 2.2], [0.3, -0.16, 1.2]]) m.at(x, DOOR_H + 0.05, z, a, () => m.box(0, 0, 0, 0.13, 0.03, 0.06, LEAF_L, { bevel: 0.01, bottom: true }), 0, 0.6);
  }, 'right');
  m.part('bar', 0, 0, 0, () => {
    m.box(0, DOOR_H + 0.09, 0, 0.98, 0.11, 0.2, P.steel, { bottom: true, top: P.steelL });
    for (let i = -1; i <= 1; i++) m.box(i * 0.27, DOOR_H + 0.147, 0, 0.12, 0.014, 0.2, P.red, { bevel: 0 });
  });
  return m;
}

// A leaf that lies shows its broad side: lighter than the narrow top of one that stands, or it would be lost at a glance.
const FACE = tone(LEAF, 1.75), FACE_B = tone(LEAF, 1.45);
/** One half of a leaf, lying: its face up, from the fold at z = 0 to z = long. */
function half(m, wide, long, { edge = 0, panel = false, top = FACE } = {}) {
  m.box(0, 0, long / 2, wide, 0.075, long, LEAF, { top, bottom: true });
  if (panel) m.box(0, 0.042, long * 0.5, wide * 0.5, 0.02, long * 0.42, LEAF_D, { bevel: 0.008 });
  if (edge) m.box(edge * (wide / 2 - 0.028), 0.042, long / 2, 0.045, 0.022, long * 0.96, P.yellow, { bevel: 0.008 });
}

/**
 * Torn down: the sill with its rail is still there, two stumps of the frame, and the two leaves, bent and out of their
 * rail. No stone: it must not be taken for the wreck of a wall.
 */
function fallen() {
  const m = new Mesher();
  m.box(0, 0.004, 0, 0.98, 0.012, 0.98, P.steelD, { bevel: 0 });
  m.box(0, 0.014, 0, 0.94, 0.012, 0.1, P.black, { bevel: 0 });
  // the frame: one post broken off at half its height and leaning, the other down to a stump, both with torn ends
  m.at(-0.44, 0, 0, 0, () => {
    m.box(0, 0.24, 0, 0.12, 0.48, 0.66, P.steelD, { top: P.steelL });
    for (const [z, h, a] of [[-0.22, 0.17, 0.2], [-0.02, 0.1, -0.2], [0.2, 0.2, 0.1]]) m.at(0, 0.46 + h / 2, z, 0, () => m.box(0, 0, 0, 0.1, h, 0.13, P.steel, { top: P.steelL, bevel: 0.02 }), a);
  }, 0.04, 0.12);
  m.at(0.45, 0, 0.02, 0, () => {
    m.box(0, 0.12, 0, 0.12, 0.24, 0.62, P.steelD, { top: P.steelL });
    for (const [z, h, a] of [[-0.2, 0.12, -0.3], [0.12, 0.17, 0.25]]) m.at(0, 0.23 + h / 2, z, 0, () => m.box(0, 0, 0, 0.1, h, 0.14, P.steel, { top: P.steelL, bevel: 0.02 }), a);
  }, -0.05, -0.1);
  // the right leaf lies across the sill, folded over its middle
  m.at(0.18, 0.17, -0.02, 0.3, () => {
    m.at(0, 0, 0, 0, () => half(m, 0.46, 0.5, { edge: -1, panel: true }), 0.26);
    m.at(0, 0, 0, Math.PI, () => half(m, 0.46, 0.46, { edge: 1, top: FACE_B }), 0.24);
  });
  // the left one still hangs on its post by a corner and has crumpled under itself
  m.at(-0.23, 0.28, 0.02, -0.28, () => {
    m.at(0, 0, 0, 0, () => half(m, 0.36, 0.42, { top: FACE_B }), 0.42, -0.2);
    m.at(0, 0, 0, Math.PI, () => half(m, 0.36, 0.42, { edge: -1 }), 0.24, 0.2);
  });
  for (const [x, z, s, i] of [[0.42, -0.44, 0.05, 72], [-0.06, 0.46, 0.05, 73]]) shard(m, x, 0.012, z, s, i, LEAF);
  return m;
}

export function build({ cap = 16 } = {}) {
  return new RigSet('door', {
    whole: new Rig('door', body(), { cap, glows: 1, tints: 2 }),
    wreck: new Rig('doorWreck', fallen(), { cap: 2 }),
  });
}

export function pose(o, s) {
  if (s.hurt === 'wreck') return void o.put('wreck', s).done();
  const r = o.put('whole', s), open = s.open || 0, lock = s.lock || 0, h = s.hurt || 0, slide = 0.475 * open * open * (3 - 2 * open);
  r.move('left', -slide).move('right', slide);
  r.move('bar', -1.02 * (1 - lock)).show('bar', lock > 0.01);
  r.show('scuff', h >= 1).show('hole', h >= 2);
  if (h >= 2) r.turn('right', 0.06, -0.16, -0.05).move('right', 0.03, 0, 0.05);
  if (h >= 3) r.turn('left', -0.1, 0.24, 0.1).move('left', -0.03, -0.05, -0.07).turn('right', 0.08, -0.14, -0.1).move('right', 0.02, -0.08, 0.05);
  if (lock > 0.5) r.tint(1, 1, 0.12, 0.06).glow(1, 2.6);
  else if (open > 0.05) r.tint(1, 0.3, 1, 0.45).glow(1, 1.8);
  else r.tint(1, 1, 0.78, 0.5).glow(1, 0.7);
  r.done();
}
export const states = [{ open: 0 }, { open: 1 }, { lock: 1 }, { hurt: 1 }, { hurt: 2 }, { hurt: 3 }, { hurt: 'wreck' }];
