// A double-throw knife switch: two copper blades on one axle in the middle of a slab, tied by a long red bar, fall from
// one pair of jaws over the top into the other. Home = the bar lies at the far edge (-z), battle = at the near one (+z).
import { blot, clamp01, crack, lerp, Mesher, mixPaint, Rig, slots, tone } from './kit.js';

const POLE = 0.165; // the two poles, left and right of the middle
const AXLE = 0.32; // how high the axle lies
const SLAB = 0.15; // the top of the slab

export function build({ cap = 1 } = {}) {
  const C = slots('lever');
  const m = new Mesher();
  const red = tone(C.body, 0.66);
  const copper = { ...tone(mixPaint(C.copper, C.body, 0.32), 1.2), r: 0.26, m: 0.6 };
  // The slab in its steel tray: only as wide as the two poles, so that the bar sticks out on both sides.
  m.box(0, 0.065, 0, 0.7, 0.13, 0.96, C.metal, { side: C.frame, bevel: 0.03 });
  m.box(0, 0.13, 0, 0.6, 0.04, 0.85, C.dark, { bevel: 0.01 });
  // The bearings of the axle.
  for (const x of [-0.29, 0.29]) m.box(x, 0.265, 0, 0.1, 0.27, 0.2, C.metal);
  // The jaws: a fork for each blade at each end, open to the sky and to the axle. Two of them can be knocked askew.
  const jaw = (x, z) => {
    for (const s of [-1, 1]) m.box(x + s * 0.1, 0.21, z * 0.27, 0.05, 0.14, 0.2, C.light, { bevel: 0.012 });
    m.box(x, 0.17, z * 0.345, 0.22, 0.06, 0.05, C.light, { bevel: 0.012 });
  };
  jaw(POLE, 1);
  jaw(-POLE, -1);
  m.part('jaw1', -POLE, SLAB, 0.345, () => jaw(-POLE, 1));
  m.part('jaw2', POLE, SLAB, -0.345, () => jaw(POLE, -1));
  // Blades, plate and bar: one frame. Both faces are finished, for it lies on the one or on the other.
  m.part('arm', 0, AXLE, 0, () => {
    m.cyl(0, AXLE, 0, 0.07, 0.48, 12, C.metal, { axis: 'x' });
    for (const face of [0, 1]) {
      m.at(0, AXLE, 0, 0, () => {
        const z = face ? 1 : -1;
        // The plate that keeps the blades square: dark on the face that is up at home, red on the one that is up in battle.
        m.box(0, 0.015, z * 0.18, 0.54, 0.03, 0.24, face ? red : C.frame, { bevel: 0.01 });
        // The blades, from round the axle into the bar; bright along their edges, where they slide into the jaws.
        for (const x of [-POLE, POLE]) m.box(x, 0.05, z * 0.1, 0.125, 0.1, 0.42, copper, { side: tone(copper, 1.7), bevel: 0.03 });
        m.box(0, 0.06, z * 0.37, 0.96, 0.12, 0.215, red, { bevel: 0.05 });
      }, face ? Math.PI : 0);
    }
  });
  // Damage lies on both faces, too.
  m.part('hurt', 0, AXLE, 0, () => {
    for (const face of [0, 1]) {
      m.at(0, AXLE, 0, 0, () => {
        const z = face ? 1 : -1;
        blot(m, -0.29, 0.122, z * 0.37, 0.15, 0.075, 4 + face);
        blot(m, -POLE, 0.102, z * 0.14, 0.055, 0.09, 7 + face);
        crack(m, [[0.12, z * 0.44], [0.17, z * 0.38], [0.13, z * 0.35], [0.19, z * 0.29]], 0.05, 0.123);
      }, face ? Math.PI : 0);
    }
  }, 'arm');
  return new Rig('lever', m, { cap });
}

export function pose(o, s) {
  const r = o.put(s);
  // Over the top in half a circle, slowest where it stands upright: a weight that is lifted and then falls.
  const d = clamp01(s.down ?? 0), c = 2 * d - 1;
  r.turn('arm', Math.PI * (0.5 + 0.5 * lerp(c, c * c * c, 0.3)), 0, 0);
  if (s.hurt) r.turn('arm', 0, 0.11, 0.05).turn('jaw1', 0, 0.5, 0.25).move('jaw1', -0.02, 0, 0.03).turn('jaw2', 0, 0.5, -0.25).move('jaw2', 0.02, 0, -0.03);
  r.show('hurt', !!s.hurt).done();
}
