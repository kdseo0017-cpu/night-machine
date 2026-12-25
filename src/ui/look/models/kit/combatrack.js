// Eight sealed boxes in a carrying frame of the same steel: shut they are one closed body. Each box is a slight wedge, tight when it is pushed home.
// The frame stays, the boxes are swapped for heavier ones.
import { charge } from './gear.js';
import { blot, clamp01, crack, Mesher, Rig, slots, smooth, tone } from './kit.js';

const PITCH = 0.95;
/** Box i: 0..3 on the side +z, 4..7 on the side -z, from -x to +x. */
const placeOf = (i) => [((i % 4) - 1.5) * PITCH, i < 4 ? 1 : -1];
/**
 * back, front = half widths at the spine and at the otter; z0..z1 = from the spine outward; cut = the front corners; lid = where it begins,
 * top = its upper face; rim = how wide its slopes are; grip = [wide, thick]; out = how far it slides; lean = how far the lid turns: less than upright, so that it stays a field of colour from above.
 */
const LIGHT = { id: 'a', back: 0.36, front: 0.4, z0: 0.065, z1: 0.42, cut: 0.05, lid: 0.44, top: 0.56, rim: 0.055, grip: [0.22, 0.045], out: 0.07, lean: 1.05 };
const HEAVY = { id: 'b', back: 0.42, front: 0.465, z0: 0.025, z1: 0.42, cut: 0.11, lid: 0.68, top: 0.83, rim: 0.085, grip: [0.34, 0.06], out: 0.07, lean: 1.05 };
/** The box that was hit, and the one behind it. */
const HIT = 1, BEHIND = 5;

export function build({ cap = 1 } = {}) {
  const C = slots('combat-rack');
  const m = new Mesher();
  frame(m, C);
  for (let i = 0; i < 8; i++) for (const T of [LIGHT, HEAVY]) box(m, C, i, T);
  return new Rig('combat-rack', m, { cap });
}

function frame(m, C) {
  // Of the boxes' own colour, a shade deeper: frame and boxes are one closed body.
  const steel = tone(C.body, 0.62), top = tone(C.body, 0.8);
  m.box(0, 0.07, 0, 3.8, 0.1, 0.7, C.dark, { bevel: 0.03 });
  m.box(0, 0.31, 0, 3.94, 0.66, 0.11, steel, { top });
  m.part('scorch', 0, 0, 0, () => {
    blot(m, 0, 0.608, 0.24, 0.07, 0.17, 3);
    blot(m, -0.2, 0.644, 0, 0.3, 0.05, 4);
  });
  // Five plain ribs, a little wider at the spine than at the head: they hold the boxes and part the places.
  for (let k = -2; k <= 2; k++) {
    const x = k * PITCH, l = k === -2 ? 0.075 : 0.105, r = k === 2 ? 0.075 : 0.105, a = 0.065;
    for (const s of [-1, 1]) m.prism([[x - l, 0], [x - a, s * 0.43], [x - a + 0.03, s * 0.49], [x + a - 0.03, s * 0.49], [x + a, s * 0.43], [x + r, 0]], 0, 0.6, steel, { bevel: 0.03, top });
  }
}

function box(m, C, i, T) {
  const [x, s] = placeOf(i);
  const slant = (T.front - T.back) / (T.z1 - T.z0);
  const outline = (g) => {
    const b = T.back - g, f = T.front - g, z0 = T.z0 + g, z1 = T.z1 - g, zc = z1 - T.cut, w = f - slant * T.cut;
    return [[-b, z0], [b, z0], [w, zc], [f - T.cut, z1], [T.cut - f, z1], [-w, zc]].map(([px, pz]) => [x + px, s * pz]);
  };
  const field = tone(C.body, 0.92);
  // Charges for the launchers lie under the lid, at the front: open, it still hides the back from above.
  if (T === LIGHT) m.part(`charge${i}`, x, 0.1, s * T.z0, () => charge(m, x, T.lid + 0.035, s * 0.33, 0.05, 0.3), `tub${T.id}${i}`);
  m.part(`tub${T.id}${i}`, x, 0.1, s * T.z0, () => {
    m.prism(outline(0), 0.12, T.lid - 0.02, tone(C.body, 0.5), { bevel: 0, top: tone(C.metal, 1.3) });
    m.prism(outline(0.045), T.lid - 0.03, T.lid - 0.012, C.dark, { bevel: 0 });
  });
  m.part(`lid${T.id}${i}`, x, T.lid, s * T.z0, () => {
    m.prism(outline(0), T.lid, T.top, field, { rim: tone(C.body, 1.05), flat: true, bevel: T.rim, drop: 0.07 });
    // Its underside: seen when it stands open.
    const under = outline(0.004).map(([px, pz]) => [px, T.lid, pz]);
    m.fan(s > 0 ? under : under.reverse(), C.dark);
    const grip = () => m.box(x, T.top + 0.015, s * (T.z1 - T.rim - 0.035), T.grip[0], 0.05, T.grip[1], C.metal, { bevel: 0.02 });
    if (i === HIT) m.part(`grip${T.id}`, x, T.top, 0, grip, `lid${T.id}${i}`);
    else grip();
    const zm = (T.z0 + T.z1) / 2, y = T.top + 0.004;
    if (i === HIT) m.part(`soot${T.id}`, x, T.top, s * zm, () => blot(m, x + 0.14, y, s * zm, 0.2, 0.12, 5), `lid${T.id}${i}`);
    if (i === BEHIND) m.part(`crack${T.id}`, x, T.top, s * zm, () => {
      crack(m, [[x + 0.2, s * (T.z0 + T.rim + 0.01)], [x + 0.06, s * (zm + 0.01)], [x - 0.02, s * (zm - 0.03)], [x - 0.19, s * (T.z1 - T.rim - 0.02)]], 0.07, y);
    }, `lid${T.id}${i}`);
  }, `tub${T.id}${i}`);
}

export function pose(o, s) {
  const r = o.put(s);
  const heavy = (s.tier || 1) > 1;
  for (let i = 0; i < 8; i++) {
    const side = placeOf(i)[1];
    // Each box by itself, or all of them, but not at the same moment.
    const u = s.uses ? clamp01(s.uses[i]) : clamp01((s.use || 0) * 1.28 - 0.04 * ((i * 3) % 8));
    for (const T of [LIGHT, HEAVY]) {
      const tub = `tub${T.id}${i}`, lid = `lid${T.id}${i}`, bad = s.hurt && i === HIT;
      r.show(tub, heavy === (T === HEAVY));
      if (T === LIGHT) r.show(`charge${i}`, !heavy && i < (s.charges ?? 0));
      r.move(tub, 0, 0, side * T.out * smooth(u / 0.45) * (bad ? 0.3 : 1));
      const open = smooth((u - 0.35) / 0.65);
      let lift = T.lean * open;
      if (bad) {
        // Knocked askew in its bay, its lid sprung and stuck half way.
        lift = 0.36 + 0.4 * open;
        r.turn(tub, 0, 0.14, 0.05).turn(lid, 0, 0.12, 0.1);
      }
      r.turn(lid, -side * lift);
    }
  }
  for (const mark of ['scorch', 'soota', 'sootb', 'cracka', 'crackb']) r.show(mark, !!s.hurt);
  r.show('gripa', !s.hurt).show('gripb', !s.hurt).done();
}
