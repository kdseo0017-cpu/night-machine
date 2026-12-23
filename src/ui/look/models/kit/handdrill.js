// The hand drill: a stout motor block in a wide steering frame, and one thick spiral bit held level before the belly.
//   state: { x, y, z, yaw, pitch, roll, hold: 'paws' = its origin is the middle between the paws, +x ahead | 'back' = the
//   middle of the back, dig: it bites }
import { hash2 as hash } from '../../noise.ts';
import { frac, Mesher, Rig, slots, TAU, tone } from './kit.js';

const FROM = 0.2; // where the flights begin, and where they end
const TO = 0.57;
const TURNS = 3.25;
const STEPS = 13; // for each turn

/** One flight: a thick band that winds around the core. It narrows a little toward the rock. */
function flight(m, side, rim) {
  const n = Math.round(TURNS * STEPS);
  const at = (i) => {
    const k = i / n, a = k * TURNS * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const r = (0.15 - 0.03 * k) * Math.min(1, 0.6 + k * 6);
    const x = FROM + (TO - FROM) * k, p = (dx, q) => [x + dx, ca * q, sa * q];
    return { back: p(-0.032, 0.06), front: p(0.032, 0.06), rimBack: p(-0.021, r), rimFront: p(0.021, r), n: [0, ca, sa] };
  };
  const face = (a, b, c, d, nrm, P) => m.quad(a, b, c, d, nrm, P);
  for (let i = 0; i < n; i++) {
    const A = at(i), B = at(i + 1);
    const out = [0, A.n[1] + B.n[1], A.n[2] + B.n[2]];
    face(A.rimBack, B.rimBack, B.rimFront, A.rimFront, out, rim);
    face(A.rimFront, B.rimFront, B.front, A.front, [1, 0.3 * out[1], 0.3 * out[2]], side);
    face(A.back, B.back, B.rimBack, A.rimBack, [-1, 0.3 * out[1], 0.3 * out[2]], side);
  }
}

export function build({ cap = 1 } = {}) {
  const C = slots('handdrill');
  const m = new Mesher();
  // Everything hangs on one part, so that it can be slung on the back.
  m.part('all', 0, 0, 0, () => {
    // The motor block, and the gear collar in which the bit sits.
    m.box(0.02, 0, 0, 0.3, 0.25, 0.32, tone(C.metal, 0.5), { top: tone(C.metal, 0.66), bottom: true });
    m.cyl(0.18, 0, 0, 0.11, 0.05, 12, C.accent, { axis: 'x', bevel: 0.012 });
    // The steering frame: one pipe on each side, and the grip where the paw is.
    for (const s of [-1, 1]) {
      m.tube([[0.115, 0, s * 0.12, 0.028], [0.115, 0, s * 0.268, 0.028], [0.085, 0, s * 0.3, 0.028], [-0.085, 0, s * 0.3, 0.028], [-0.115, 0, s * 0.268, 0.028], [-0.115, 0, s * 0.12, 0.028]], 6, C.light, { cap: false });
      m.cyl(0, 0, s * 0.3, 0.04, 0.13, 8, C.rubber, { axis: 'x', bevel: 0 });
    }
  });
  m.part('bit', 0.3, 0, 0, () => {
    m.cyl(0.39, 0, 0, 0.08, 0.38, 8, C.dark, { axis: 'x', r2: 0.065, cap: false });
    flight(m, C.metal, tone(C.light, 1.15));
    m.cyl(0.61, 0, 0, 0.075, 0.08, 8, C.light, { axis: 'x', r2: 0.012, bevel: 0 });
  }, 'all');
  return new Rig('handdrill', m, { cap });
}

export function pose(o, s, t) {
  const r = o.put(s);
  // Slung across the back: the motor over one shoulder blade, the screw standing out on the other side.
  if (s.hold === 'back') r.turn('all', -0.65, Math.PI / 2 + 0.25, 0).move('all', -0.15, 0.06, 0.17);
  // The bands walk backwards, slowly enough to be followed.
  if (s.dig) r.turn('bit', t * 11).move('all', 0.012 * Math.sin(t * 5) + 0.004 * Math.sin(t * 60), 0, 0.003 * Math.sin(t * 47));
  r.done();
}

const DUST = [0.56, 0.44, 0.32];
/** What the screw brings out of the hole: a little brown dust on both sides of it. */
export function air(fx, s, t) {
  if (!s.dig) return;
  const c = Math.cos(s.yaw), d = Math.sin(s.yaw);
  for (let i = 0; i < 6; i++) {
    const at = t * 0.9 + i / 6, k = frac(at), seed = Math.floor(at) * 6 + i;
    const side = (i % 2 ? 1 : -1) * (0.17 + 0.2 * k * hash(seed, 1, 7)), ahead = 0.42 - 0.12 * k;
    fx.smoke(s.x + c * ahead + d * side, s.y + 0.02 + 0.16 * k, s.z - d * ahead + c * side, 0.14 + 0.26 * k, DUST, 1.3, 0.6 * Math.min(1, k * 6) * (1 - k), seed, seed, 0.4);
  }
}
