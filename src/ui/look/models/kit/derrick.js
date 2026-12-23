// The rig: a pump jack that leans back against the hull (a "slant unit"), so that its side view faces the sky.
// The edge of the hull is at x = 0, out is +x, y = 0 the floor of the machine; it takes z -1 to 1 along the wall.
//   state: { x, z, yaw, down: 0 = folded into the hull .. 1 = let down, run = how much it has pumped (every motion of the
//   pumping follows it: it grows by the pace each second and never jumps), mode: 'idle' | 'work' | 'nopower' }
// It is drawn on a flat frame: u = along the wall (z), v = up the frame, from the skid (0) to the hinge at the hull.
import { clamp01, Mesher, Rig, slots, smooth, statusLight, TAU, tone } from './kit.js';

const EDGE = 0.66, HINGE = 1.52, LEVEL = 0.38; // folded: where the skid ends, the hinge, how high the frame lies
const OUT = 1.05, LEAN = 0.44, SINK = 0.13; // how far it slides, tips (radians), and its casing goes down
const POST = 1.1, REACH = 0.83, TAIL = 0.6; // the bearing of the beam, bearing to rod, bearing to pitman
const GEAR = [0.6, 0.43], CRANK = 0.2, PITMAN = POST - GEAR[1];
const PARKED = -0.6; // crank angle for folding
const STROKE = TAU / 4; // four seconds a stroke on bare ground

const X = (v) => EDGE - v;
const poly = (points) => points.map(([u, v]) => [X(v), u]);
const arc = (u, v, r, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [u + r * Math.cos(a), v + r * Math.sin(a)]; });

export function build({ cap = 1 } = {}) {
  const C = slots('rig');
  const m = new Mesher();
  const iron = tone(C.frame, 0.95), ironTop = tone(C.frame, 1.4), post = tone(C.metal, 0.85), steel = C.light;
  /** A straight bar on the frame from one point to another. */
  const bar = (a, b, y0, y1, w, P, top = P) => {
    const du = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(du, dv);
    m.at(X((a[1] + b[1]) / 2), (y0 + y1) / 2, (a[0] + b[0]) / 2, Math.atan2(du, dv), () => m.box(0, 0, 0, l, y1 - y0, w, P, { top, bottom: true, bevel: 0.025 }));
  };

  // The port in the hull, and the two slides.
  m.box(0.03, 0.05, 0, 0.1, 0.1, 1.96, iron, { top: ironTop });
  m.box(0.03, 0.87, 0, 0.1, 0.12, 1.96, iron, { top: ironTop });
  for (const s of [-1, 1]) m.box(0.03, 0.46, s * 0.94, 0.1, 0.72, 0.08, iron);
  m.box(0.0, 0.46, 0, 0.02, 0.72, 1.84, C.dark, { bevel: 0 });
  m.part('slides', -0.86, 0, 0, () => { for (const s of [-1, 1]) m.box(-0.86 + OUT / 2, LEVEL - 0.06, s * 0.34, OUT, 0.13, 0.13, C.metal, { top: steel }); });

  m.part('sled', X(HINGE), LEVEL, 0, () => {
    // Skid along the outer edge, the hinge bar at the hull, the post between them.
    m.box(X(0.1), 0.33, 0.06, 0.2, 0.18, 1.76, iron, { top: ironTop, bottom: true });
    m.cyl(X(HINGE - 0.04), LEVEL - 0.02, 0, 0.06, 0.86, 10, iron, { axis: 'z', capStart: true });
    for (const s of [-1, 1]) {
      bar([s * 0.34, 0.06], [s * 0.05, POST + 0.04], 0.3, 0.46, 0.14, iron, post);
      bar([s * 0.06, POST - 0.02], [s * 0.34, HINGE - 0.04], 0.3, 0.42, 0.1, iron, ironTop);
    }
    bar([-0.22, 0.5], [0.22, 0.5], 0.3, 0.42, 0.1, iron, post);
    // Motor between the feet of the post, gearbox under the crank.
    m.cyl(X(0.27), 0.4, 0.06, 0.1, 0.3, 12, C.metal, { axis: 'z', capStart: true });
    m.box(X(0.32), 0.33, GEAR[0], 0.46, 0.2, 0.34, iron, { top: tone(C.frame, 0.8), bottom: true });
    m.cyl(X(GEAR[1]), 0.44, GEAR[0], 0.07, 0.1, 12, C.metal);
    // What it pumps runs through this pipe into the hull.
    m.tube([[X(0.2), 0.32, -0.46, 0.045], [X(HINGE), 0.32, -0.46, 0.045]], 8, C.rubber);
    m.cyl(X(0.08), 0.43, 0.89, 0.075, 0.03, 12, C.dark);
    m.ball(X(0.08), 0.44, 0.89, 0.05, 0.05, 0.05, C.status, { seg: 10, rings: 3, half: true });
  });

  const V = (v) => X(v);
  m.part('rod', V(0.12), 0.52, -REACH, () => m.box(V(0.12) - (POST - 0.12) / 2, 0.52, -REACH, POST - 0.12, 0.055, 0.055, steel, { bevel: 0.015, bottom: true }), 'sled');
  // The clamp by which the rod hangs from the head: it shows the stroke.
  m.part('clamp', V(0.57), 0.53, -REACH, () => m.box(V(0.57), 0.53, -REACH, 0.09, 0.12, 0.2, iron, { top: ironTop, bottom: true }), 'sled');
  // Casing and foot: upright, into the ground.
  for (const [part, u, r] of [['casing', -REACH, 0.1], ['foot', 0.89, 0.065]]) {
    m.part(part, V(0.1), LEVEL, u, () => {
      m.cyl(V(0.1), 0.35, u, r, 0.28, 14, C.metal, { top: C.metal, capStart: true });
      if (u < 0) { m.cyl(V(0.1), 0.45, u, 0.155, 0.08, 16, iron, { top: ironTop }); m.cyl(V(0.1), 0.52, u, 0.075, 0.1, 12, C.metal, { top: C.dark }); }
    }, 'sled');
  }

  // Crank with its weight; at rest the pin points along +u.
  m.part('crank', V(GEAR[1]), 0.5, GEAR[0], () => {
    const [u, v] = GEAR;
    m.prism(poly([[u - 0.09, v - 0.09], ...arc(u, v, 0.37, -1.3, 1.3, 14), [u - 0.09, v + 0.09]]), 0.49, 0.6, C.metal, { top: tone(steel, 0.86), bevel: 0.025 });
    m.cyl(V(v), 0.62, u, 0.06, 0.06, 12, iron);
  }, 'sled');

  m.part('beam', V(POST), 0.5, 0, () => {
    m.prism(poly([[-0.62, POST - 0.085], [0, POST - 0.13], [TAIL + 0.1, POST - 0.075], [TAIL + 0.1, POST + 0.075], [0, POST + 0.13], [-0.62, POST + 0.085]]), 0.49, 0.66, tone(steel, 0.8), { top: steel, bevel: 0.03 });
    // The horse head: an arc about the bearing.
    const face = arc(0, POST, REACH + 0.02, Math.PI - 0.2, Math.PI + 0.66, 8);
    m.prism(poly([[-0.5, POST + 0.1], ...face, [-0.5, POST - 0.12]]), 0.47, 0.72, tone(steel, 0.8), { top: tone(steel, 1.08), bevel: 0.035 });
    m.cyl(V(POST), 0.69, 0, 0.1, 0.07, 14, iron, { top: ironTop });
  }, 'sled');

  m.part('pitman', V(GEAR[1]), 0.68, GEAR[0], () => {
    bar([GEAR[0], GEAR[1]], [GEAR[0], POST], 0.66, 0.73, 0.075, iron, ironTop);
    for (const v of [GEAR[1], POST]) m.cyl(V(v), 0.7, GEAR[0], 0.06, 0.1, 10, iron, { top: ironTop });
  }, 'sled');

  return new Rig('rig', m, { cap, glows: 2, tints: 2 });
}

const wrap = (a) => a - TAU * Math.round(a / TAU);

export function pose(o, s, t) {
  const r = o.put(s), down = clamp01(s.down ?? 1);
  // Out of the hull, down to the ground, casing in.
  const out = smooth(down / 0.66), lean = smooth((down - 0.58) / 0.3), sink = smooth((down - 0.84) / 0.12), free = smooth((down - 0.92) / 0.08);
  r.size('slides', Math.max(0.02, out), 1, 1).move('sled', OUT * out).turn('sled', 0, 0, -LEAN * lean);
  for (const part of ['casing', 'foot']) r.turn(part, 0, 0, LEAN * lean).move(part, SINK * Math.sin(LEAN * lean) * sink, -SINK * Math.cos(LEAN * lean) * sink);

  // Four bars: the crank turns, pitman and post make the beam nod.
  const turned = PARKED + STROKE * (s.run ?? 0), a = turned + wrap(PARKED - turned) * (1 - free);
  const du = CRANK * Math.cos(a), dv = CRANK * Math.sin(a);
  const pu = GEAR[0] + du, pv = GEAR[1] + dv - POST, d = Math.hypot(pu, pv);
  const tail = Math.atan2(pv, pu) + Math.acos((TAIL * TAIL + d * d - PITMAN * PITMAN) / (2 * TAIL * d));
  r.turn('crank', 0, -a).turn('beam', 0, -tail);
  r.move('pitman', -dv, 0, du).turn('pitman', 0, Math.atan2(TAIL * Math.cos(tail) - pu, TAIL * Math.sin(tail) - pv));
  r.move('clamp', REACH * tail);
  statusLight(r, s, t);
  r.glow(2, 0).done();
}
