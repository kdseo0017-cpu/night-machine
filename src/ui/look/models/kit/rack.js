// The material rack: an equipment case with a lid of its own, the same box as the freezer rack (freezer.js), cut from granite
// [director 2026-12-25]: the two differ in colour and surface alone. A pale rim runs round it, so that every case in a row
// counts, with a dark joint between it and the lid. The box and its lid are in case.js. What lies in it is drawn by goods.js, at `shelves`.
//   state: { x, z, yaw, open: 0..1, joins: { left, right, front, back } = another one stands there, hurt }
import { lidBox, lidPose, shelves } from './case.js';
import { granite, hewn } from './hewn.js';
import { Mesher, Rig, soot } from './kit.js';

export { shelves };

export function build({ cap = 1 } = {}) {
  const m = new Mesher(), dark = granite(0.3, 1);
  const P = {
    panel: granite(0.95, 0.45), foam: granite(0.6, 0.45, true), well: granite(0.5, 0.5, true), divider: granite(0.72, 0.25, true), edge: granite(1.2, 0.3), bright: granite(1.5, 0.16), lid: granite(1.04, 0.066), hem: granite(1.1, 0.3), lining: granite(0.85, 0.2),
    slot: dark, soot, torn: granite(1.3, 1),
  };
  hewn(m, 2, () => lidBox(m, P, {
    square: true,
    joint: dark,
    // A grip, sunk in the slab.
    onLid: (y) => {
      m.plane(0, y + 0.0012, 0.335, 0.24, 0.09, granite(0.42, 0.3));
      m.plane(0, y + 0.0018, 0.373, 0.24, 0.014, granite(1.3, 0.3));
    },
  }));
  return new Rig('rack', m, { cap });
}

export const pose = (o, s) => void lidPose(o.put(s), s).done();
