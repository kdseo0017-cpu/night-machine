// Combat rack, 4 x 1: eight sets of combat gear, four on each long side. The guns come only from here.
//   state: { x, z, yaw, sets: 0..8 how many are in place | taken: [bool x 8], hurt }
// An empty bay shows pale marks in the shape of its gear, so "the gear has been taken" reads without words.
// spot(i) -> [x, z, facing] where otter i stands to take set i. It draws no power, so it has no lamp.
import { Mesher, paint, tone } from './geo.js';
import { Rig } from './rig.js';
import { P, blot, crack } from './common.js';
import { rifle, helmet, vest } from './gear.js';

const RACK = paint('#5f7048', 0.6), RACK_L = tone(RACK, 1.25), MARK = paint('#e3d7bc', 0.8), FLOOR = paint('#3a4031', 0.8);
export const spot = (i) => [-1.5 + (i % 4), i < 4 ? 0.95 : -0.95, i < 4 ? -Math.PI / 2 : Math.PI / 2];
export function build({ cap = 2 } = {}) {
  const m = new Mesher();
  m.box(0, 0.06, 0, 3.96, 0.12, 0.96, P.steelD);
  m.box(0, 0.42, 0, 3.96, 0.84, 0.12, RACK, { top: RACK_L }); // the spine
  for (let i = 0; i <= 4; i++) m.box(-1.93 + i * 0.965, 0.3, 0, 0.09, 0.5, 0.92, RACK, { top: RACK_L });
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? 1 : -1, x = -1.448 + (i % 4) * 0.965;
    m.at(x, 0, 0, s > 0 ? 0 : Math.PI, () => {
      m.at(0, 0.2, 0.27, 0, () => m.box(0, 0, 0, 0.84, 0.16, 0.38, FLOOR, { bevel: 0.02 }));
      // the marks: a rifle's bar, a helmet's disc
      m.box(0.0, 0.286, 0.38, 0.7, 0.008, 0.06, MARK, { bevel: 0 });
      m.box(0.24, 0.286, 0.38, 0.14, 0.008, 0.11, MARK, { bevel: 0 });
      m.cyl(-0.2, 0.286, 0.2, 0.125, 0.008, 12, MARK, { bevel: 0 });
      m.cyl(-0.2, 0.289, 0.2, 0.08, 0.008, 12, FLOOR, { bevel: 0 });
      m.box(0.0, 0.852, 0, 0.3, 0.014, 0.05, P.yellow, { bevel: 0 });
    });
    m.part(`set${i}`, x, 0.25, s * 0.27, () => m.at(x, 0, 0, s > 0 ? 0 : Math.PI, () => {
      m.at(0.2, 0.31, 0.19, 0, () => vest(m));
      m.at(-0.2, 0.31, 0.19, Math.PI / 2, () => helmet(m));
      m.at(0.0, 0.37, 0.38, Math.PI, () => rifle(m));
    }));
  }
  m.part('hurt', 0, 0, 0, () => { blot(m, 1.2, 0.29, 0.28, 0.25, 0.14, 3); blot(m, -0.4, 0.857, 0, 0.3, 0.05, 4); crack(m, [[1.0, 0.1], [1.2, 0.2], [1.24, 0.4]], 0.06, 0.295); m.at(1.55, 0.5, 0.3, 0.5, () => m.box(0, 0, 0, 0.5, 0.04, 0.2, RACK_L, { bevel: 0.012, bottom: true }), 0.2, -0.4); });
  return new Rig('combatRack', m, { cap });
}
export function pose(o, s) {
  const r = o.put(s), n = s.sets ?? 8;
  for (let i = 0; i < 8; i++) { r.show(`set${i}`, s.taken ? !s.taken[i] : i < n); if (s.hurt && i === 2) r.turn('set2', 0, 0.4, 0.3); }
  r.show('hurt', !!s.hurt).done();
}
export const size = [4, 1], gap = 4.4;
export const states = [{ sets: 8 }, { taken: [1, 0, 0, 1, 1, 1, 0, 0] }, { sets: 0 }, { sets: 6, hurt: 1 }];
