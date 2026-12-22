// What the machine stands and moves on: a corner track pod and the anchor leg beside it (round 7's, as one thing each).
//   pod state:   { x, z, yaw, travel: tiles driven (the plates roll), tuck: 0..1 slid in under the hull }
//                it lies along z and drives toward -z; x, z = its middle
//   anchor state: { x, z, side: +1 / -1 (which way is out), fold: 0..1 swung out from under the hull, down: 0..1 foot on
//                the ground, lift: how far the hull has risen }; x = the hull's side, z = where the leg sits along it
import { Mesher, paint, tone } from './geo.js';
import { Rig } from './rig.js';
import { P, smooth } from './common.js';
import { GROUND_Y, POD } from '../view/dims.js';

const L = POD.len, W = POD.wid, TOP = POD.top, BOTTOM = GROUND_Y + 0.02;
const SPINE = 0.2, EDGE = 0.02, BELT_W = W / 2 - SPINE - EDGE, BELT_C = SPINE + BELT_W / 2, ARC = 0.14;
const RUN = L / 2 - ARC - 0.03, PLATE_Y = TOP - 0.115, LOOP = 4 * RUN + 2 * Math.PI * ARC, PLATES = 19, PITCH = LOOP / PLATES, COVER = 1.15;
const GUN = paint('#34373d', 0.55, 0.6), GUN_TOP = paint('#474b52', 0.5, 0.6), GUN_EDGE = paint('#5d626a', 0.45, 0.65);
const SHOE = paint('#62676f', 0.5, 0.6), BAR = paint('#989fa8', 0.42, 0.65), BOLT = paint('#8d939b', 0.4, 0.7);

export function build({ cap = 6 } = {}) {
  const b = new Mesher(), h = TOP - BOTTOM;
  b.box(0, BOTTOM + (h - 0.02) / 2, 0, SPINE * 2, h - 0.02, L - 0.2, GUN, { bevel: 0.035, top: GUN_TOP });
  for (const s of [-1, 1]) {
    b.box(0, BOTTOM + h / 2, s * (L / 2 - 0.09), SPINE * 2 + 0.1, h, 0.18, GUN, { bevel: 0.04, top: GUN_EDGE });
    b.cyl(0, TOP - 0.004, s * (L / 2 - 0.36), 0.085, 0.03, 8, BOLT);
    b.box(s * BELT_C, BOTTOM + 0.1, 0, BELT_W - 0.04, 0.17, L - 0.4, P.black, { bevel: 0 });
    for (const e of [-1, 1]) b.cyl(s * BELT_C, PLATE_Y - ARC, e * RUN, ARC - 0.045, BELT_W + 0.02, 10, P.iron, { axis: 'x' });
  }
  b.box(0, TOP - 0.04, 0, W + 0.06, 0.1, COVER, GUN, { bevel: 0.05, top: GUN_TOP });
  for (const e of [-1, 1]) b.box(0, TOP - 0.035, e * (COVER / 2 - 0.07), W + 0.08, 0.1, 0.1, GUN_EDGE, { bevel: 0.025 });
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.cyl(s * BELT_C, TOP + 0.012, e * 0.24, 0.075, 0.022, 8, BOLT, { top: tone(BOLT, 1.1) });
  for (let i = 0; i < PLATES; i++) b.part(`p${i}`, 0, 0, 0, () => {
    for (const s of [-1, 1]) { b.box(s * BELT_C, 0, 0, BELT_W, 0.1, PITCH - 0.045, SHOE, { bevel: 0.035 }); b.box(s * BELT_C, 0.055, 0, BELT_W - 0.08, 0.045, 0.14, BAR, { bevel: 0.02 }); }
  });
  return new Rig('pod', b, { cap });
}

export function pose(o, s) {
  const r = o.put(s), shift = (((s.travel || 0) % PITCH) + PITCH) % PITCH;
  for (let i = 0; i < PLATES; i++) {
    const d = i * PITCH + shift, n = `p${i}`;
    let y, z, pitch;
    if (d < 2 * RUN) { y = PLATE_Y; z = RUN - d; pitch = 0; }
    else if (d < 2 * RUN + Math.PI * ARC * 0.5) { const a = (d - 2 * RUN) / ARC; y = PLATE_Y - ARC + Math.cos(a) * ARC; z = -RUN - Math.sin(a) * ARC; pitch = a; }
    else if (d > LOOP - Math.PI * ARC * 0.5) { const a = (LOOP - d) / ARC; y = PLATE_Y - ARC + Math.cos(a) * ARC; z = RUN + Math.sin(a) * ARC; pitch = -a; }
    else { r.hide(n); continue; } // underneath
    r.move(n, 0, y, z).turn(n, pitch);
  }
  r.done();
}
/** Where a pod's middle is for the hull corner (x, z) that points (sx, sz) away from the hull. */
export const podAt = (x, z, sx, sz) => ({ x: x + sx * (POD.side - W / 2), z: z + sz * (POD.end - L / 2) });
/** How far along the hull's side from the corner the anchor leg sits. */
export const ANCHOR_ALONG = L - POD.end + 0.85;
/** The phases of anchoring from one number a (0..1): legs swing out, feet go down, the hull rises a little. */
export const anchorPhases = (a) => ({ fold: smooth((a - 0.05) / 0.45), down: smooth((a - 0.5) / 0.28), lift: 0.1 * smooth((a - 0.78) / 0.2) });
