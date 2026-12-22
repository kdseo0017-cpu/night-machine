// Firing step, variant (b) "single pieces": one sturdy step a tile, better made. An otter stands on it and shoots over
// the wall. state: { x, z, yaw } with the wall toward -z at yaw 0 (the tread faces the room).
import { Mesher, tone } from './geo.js';
import { Rig } from './rig.js';
import { P } from './common.js';
import { STEP_H } from '../view/dims.js';

const H = STEP_H;
export function build({ cap = 32 } = {}) {
  const m = new Mesher();
  for (const x of [-0.36, 0.36]) m.box(x, 0.16, -0.06, 0.16, 0.32, 0.78, P.steelD); // two feet
  m.box(0, H - 0.09, -0.07, 0.94, 0.18, 0.82, P.steelD, { top: P.steel }); // the thick plate
  m.box(0, H + 0.003, -0.07, 0.66, 0.012, 0.52, P.steelD, { bevel: 0 }); // rubber mat, sunk into it
  for (let i = -1; i <= 1; i++) m.box(0, H + 0.012, -0.07 + i * 0.16, 0.58, 0.014, 0.07, P.rubber, { bevel: 0 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    m.box(x * 0.36, H + 0.008, -0.07 + z * 0.355, 0.16, 0.014, 0.06, P.yellow, { bevel: 0 });
    m.box(x * 0.41, H + 0.008, -0.07 + z * 0.305, 0.06, 0.014, 0.16, P.yellow, { bevel: 0 });
  }
  m.box(0, 0.1, 0.4, 0.6, 0.2, 0.18, P.steelD, { top: tone(P.steel, 1.05) }); // the tread toward the room
  return new Rig('step', m, { cap });
}
export function pose(o, s) { o.put(s).done(); }
export const height = STEP_H;
