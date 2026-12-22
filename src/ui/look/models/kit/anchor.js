// The anchor leg: folded away along the hull while driving, swung out and pressed on the ground before the drills start.
//   state: { x, z, side: +1 / -1 (which way is out), fold: 0..1, down: 0..1, lift } (see pod.js: anchorPhases)
import { Mesher, paint, tone } from './geo.js';
import { Rig } from './rig.js';
import { P, frac } from './common.js';
import { GROUND_Y } from '../view/dims.js';

const GUN = paint('#34373d', 0.55, 0.6), GUN_TOP = paint('#474b52', 0.5, 0.6), GUN_EDGE = paint('#5d626a', 0.45, 0.65), BOLT = paint('#8d939b', 0.4, 0.7);
const REACH = 1.05, HINGE = -0.26, Y = -0.14, FOOT_UP = -0.24;

export function build({ cap = 6 } = {}) {
  const m = new Mesher();
  m.part('arm', HINGE, Y, 0, () => {
    m.box(HINGE + REACH / 2, Y, 0, REACH, 0.18, 0.36, GUN, { bevel: 0.04, top: GUN_TOP, bottom: true });
    for (const x of [0.12, 0.3]) m.box(x, Y + 0.095, 0, 0.1, 0.03, 0.27, P.orange, { bevel: 0.01 });
    m.box(0.0, Y + 0.1, 0, 0.12, 0.03, 0.12, { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 }, { bevel: 0.01 });
    m.cyl(HINGE + REACH, Y + 0.02, 0, 0.23, 0.24, 12, GUN_TOP, { top: GUN_EDGE });
    m.cyl(HINGE + REACH, Y + 0.155, 0, 0.11, 0.04, 8, BOLT);
  });
  m.part('foot', HINGE + REACH, 0, 0, () => {
    const x = HINGE + REACH;
    m.cyl(x, 0.03, 0, 0.46, 0.06, 8, P.steelD, { turn: Math.PI / 8, smooth: false, top: tone(P.steelD, 1.15), bevel: 0.02 });
    m.cyl(x, 0.05, 0, 0.34, 0.1, 8, P.steel, { turn: Math.PI / 8, smooth: false, top: tone(P.steel, 1.12), bevel: 0.025 });
    m.cyl(x, 0.17, 0, 0.075, 0.22, 8, P.steelL);
  }, 'arm');
  return new Rig('anchor', m, { cap, glows: 1, tints: 2 });
}

const q = {};
export function pose(o, s, t = 0) {
  const fold = s.fold || 0, down = s.down || 0;
  q.i = s.i; q.x = s.x; q.y = s.y; q.z = s.z; q.yaw = (s.side ?? 1) > 0 ? 0 : Math.PI;
  const r = o.put(q);
  r.turn('arm', 0, (1 - fold) * Math.PI * 0.5);
  r.move('foot', 0, FOOT_UP + (GROUND_Y + 0.01 - FOOT_UP) * down - (s.lift || 0), 0);
  r.size('foot', 0.62 + 0.38 * Math.min(1, fold * 1.4), 1, 0.62 + 0.38 * Math.min(1, fold * 1.4));
  if (fold <= 0) r.glow(1, 0);
  else if (down < 1) r.tint(1, 1, 0.52, 0.07).glow(1, frac(t * 1.6) < 0.5 ? 3 : 0.25);
  else r.tint(1, 0.3, 1, 0.5).glow(1, 1.6);
  r.done();
}
export const states = [{ fold: 0, down: 0 }, { fold: 0.55, down: 0 }, { fold: 1, down: 0 }, { fold: 1, down: 1 }];
