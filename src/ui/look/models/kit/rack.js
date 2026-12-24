// The material rack: an equipment case with a lid of its own. Shut it is a plain box in dark slate blue with one pale latch,
// and a bright edge runs round it, so that every case in a row counts [director 2026-12-24]. The box and its lid are in case.js; the freezer rack is the same box in white. What lies in it is drawn by goods.js, at `shelves`.
//   state: { x, z, yaw, open: 0..1, joins: { left, right, front, back } = another one stands there, hurt }
import { lidBox, lidPose, shelves } from './case.js';
import { Mesher, own, Rig, slots, soot, tone } from './kit.js';

export { shelves };

export function build({ cap = 1 } = {}) {
  const C = slots('rack');
  const m = new Mesher();
  const P = {
    panel: own('#232b33', 0.7), foam: tone(C.body, 0.8), well: tone(C.body, 0.6), divider: tone(C.body, 0.62), edge: own('#5d6f7e', 0.45, 0.25), bright: own('#8c9caa', 0.4, 0.3), knob: C.light,
    lid: own('#415365', 0.8), hem: own('#8fa0ae', 0.45, 0.2), lining: { ...tone(C.body, 1.5), r: 0.9, m: 0 }, slot: tone(C.body, 0.18), soot, torn: C.light,
  };
  lidBox(m, P, {
    // A butterfly latch, sunk in its dish.
    onLid: (y) => {
      m.box(0, y, 0.335, 0.25, 0.012, 0.13, C.light, { bevel: 0.004 });
      m.plane(0, y + 0.007, 0.335, 0.2, 0.085, tone(C.body, 0.2));
      m.box(0, y + 0.006, 0.335, 0.13, 0.008, 0.032, C.light, { bevel: 0.003 });
    },
  });
  return new Rig('rack', m, { cap });
}

export const pose = (o, s) => void lidPose(o.put(s), s).done();
