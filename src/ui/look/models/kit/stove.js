// The stove: one pressed enamel top with a rolled rim on a coral cabinet, the burner seated in a brass ring, a steel board
// beside it. 2 wide, 1 deep, its front at +z.
//   state: { x, z, yaw, mode: 'idle' | 'work' (the coil glows, the pot is stirred, the knife chops) | 'nopower', hurt }
import { blot, crack, Mesher, mixPaint, own, Rig, slots, statusLight, TAU, tone } from './kit.js';

const Q = TAU / 4;
/** A rectangle with round corners: points [x, z] with the way out [nx, nz]. */
function round(cx, cz, hx, hz, r, n = 5) {
  const pts = [];
  for (const [i, [sx, sz]] of [[1, -1], [1, 1], [-1, 1], [-1, -1]].entries()) for (let k = 0; k <= n; k++) {
    const a = (i - 1 + k / n) * Q, c = Math.cos(a), s = Math.sin(a);
    pts.push([cx + sx * (hx - r) + c * r, cz + sz * (hz - r) + s * r, c, s]);
  }
  return pts;
}
/** Sheet metal along such an outline, from the outside in: profile = [[how far in, y], ...], one paint for each step; `fill` closes the middle. */
function press(m, out, profile, paints, fill) {
  const slope = (i) => { const [a, b] = [profile[i], profile[i + 1]], d = b[0] - a[0], h = b[1] - a[1], l = Math.hypot(d, h) || 1; return [h / l, d / l]; };
  for (let i = 0; i + 1 < profile.length; i++) {
    const me = slope(i), p = Array.isArray(paints) ? paints[i] : paints;
    const rows = [[i, i > 0 ? slope(i - 1) : me], [i + 1, i + 2 < profile.length ? slope(i + 1) : me]].map(([k, o]) => out.map(([x, z, nx, nz]) => m.v(x - nx * profile[k][0], profile[k][1], z - nz * profile[k][0], nx * (me[0] + o[0]), me[1] + o[1], nz * (me[0] + o[0]), p)));
    for (let j = 0; j < out.length; j++) { const k = (j + 1) % out.length; m.q(rows[0][k], rows[0][j], rows[1][j], rows[1][k]); }
  }
  if (!fill) return;
  const [d, y] = profile[profile.length - 1];
  m.fan(out.map(([x, z, nx, nz]) => [x - nx * d, y, z - nz * d]).reverse(), fill);
}

const TOP = 0.505; // the field of the top
const X = -0.47, Z = -0.03; // the middle of the burner
const HOB = 0.522, SEAT = 0.548; // the black plate, and the iron on which the pot stands
const STEW = 0.768;
const BOARD = [0.335, 0.07], ON = 0.545; // the board, and the height of what lies on it

export function build({ cap = 1 } = {}) {
  const C = slots('stove'), m = new Mesher();
  const cream = C.enamel, brass = { ...tone(mixPaint(C.copper, C.accent, 0.5), 0.95), r: 0.34, m: 0.5 };
  const red = own('#8f3520', 0.4), carrot = own('#d0793a', 0.6), leaf = own('#6a9450', 0.6), potato = own('#ecd9a6', 0.6);
  const iron = tone(C.dark, 0.75), steel = tone(C.light, 1.05), pot = C.pot;

  // The cabinet: a plinth that leaves room for the feet, coral enamel, a dark gap under the top.
  m.box(0, 0.05, -0.03, 1.76, 0.1, 0.76, C.dark, { bevel: 0 });
  press(m, round(0, 0.005, 0.955, 0.465, 0.07), [[0.02, 0.08], [0, 0.1], [0, 0.35], [0.012, 0.375], [0.055, 0.425]], C.body, C.dark);
  m.box(0, 0.43, -0.03, 1.84, 0.04, 0.8, C.dark, { bevel: 0 });
  // The top: pressed from one sheet, its edge rolled up so that nothing slides off while the base drives.
  press(m, round(0, -0.035, 0.97, 0.445, 0.1, 5), [[0, 0.44], [0, 0.535], [0.012, 0.553], [0.032, 0.553], [0.045, 0.54], [0.05, TOP]], [cream, tone(cream, 1.12), tone(cream, 1.12), tone(cream, 1.12), tone(cream, 0.4)], tone(cream, 0.96));

  // The hob: black, in a steel frame.
  press(m, round(X, Z, 0.405, 0.365, 0.075), [[0, TOP], [0, 0.522], [0.008, 0.53], [0.02, 0.53], [0.028, HOB]], [steel, steel, steel, iron], iron);
  // The burner: a brass ring let into the hob, the glowing coil, the iron cross that carries the pot.
  m.lathe(X, 0, Z, [[0.35, HOB], [0.346, 0.54], [0.334, 0.54], [0.328, HOB + 0.002]], 30, brass);
  m.part('fire', X, HOB, Z, () => m.lathe(X, 0, Z, [[0.327, HOB + 0.002], [0.32, 0.53], [0.25, 0.53]], 28, C.fire));
  for (let i = 0; i < 4; i++) m.at(X, 0, Z, (i + 0.5) * Q, () => m.box(0.235, 0.532, 0, 0.23, 0.032, 0.036, C.dark, { bevel: 0.008 }));

  const disc = (p) => m.fan(Array.from({ length: 28 }, (_, i) => [X + 0.247 * Math.cos((i / 28) * TAU), STEW, Z - 0.247 * Math.sin((i / 28) * TAU)]), p);
  // The pot: blue enamel, a rolled rim, cream inside, two loops to grasp.
  m.part('pot', X, SEAT, Z, () => {
    m.lathe(X, 0, Z, [[0.25, SEAT], [0.262, 0.77], [0.283, 0.785], [0.283, 0.8], [0.27, 0.81], [0.25, 0.805], [0.245, STEW - 0.01]], 28, pot, { paintFn: (i) => (i < 1 ? pot : i < 4 ? tone(pot, 1.35) : tone(cream, 0.8)) });
    for (const s of [-1, 1]) m.tube([[-0.02, 0.085], [0.045, 0.082], [0.082, 0.05], [0.082, -0.05], [0.045, -0.082], [-0.02, -0.085]].map(([x, z]) => [X + s * (0.27 + x), 0.755, Z + s * z, 0.021]), 6, tone(pot, 0.8), { cap: false });
    m.part('cold', X, STEW, Z, () => disc(tone(red, 0.32)), 'pot');
    m.part('soup', X, STEW, Z, () => {
      disc(red);
      const bit = (a, k, fn) => m.at(X + Math.cos(a) * k, STEW, Z + Math.sin(a) * k, a, fn);
      for (const [a, k] of [[2.5, 0.15], [5.4, 0.14]]) bit(a, k, () => m.box(0, 0.006, 0, 0.085, 0.035, 0.07, potato, { bevel: 0.014 }));
      for (const [a, k] of [[1.5, 0.165], [4.1, 0.16]]) bit(a, k, () => m.cyl(0, 0.004, 0, 0.042, 0.03, 10, carrot, { bevel: 0.01 }));
      for (const [a, k] of [[3.3, 0.18], [4.75, 0.19], [2, 0.09]]) bit(a, k, () => m.ball(0, 0, 0, 0.034, 0.02, 0.026, leaf, { seg: 7, rings: 2, half: true }));
    }, 'pot');
    m.part('ladle', X, STEW, Z, () => {
      m.lathe(X + 0.05, STEW - 0.012, Z, [[0.055, 0], [0.066, 0.035], [0.055, 0.035], [0.03, 0.016], [0, 0.016]], 14, steel, { paintFn: (i) => (i < 2 ? steel : tone(red, 0.45)) });
      m.tube([[X + 0.1, STEW + 0.02, Z, 0.017], [X + 0.27, 0.9, Z, 0.02], [X + 0.32, 0.925, Z, 0.02]], 6, steel);
    }, 'pot');
  });

  // The board: a steel sheet with a low edge that keeps the juice in.
  const plate = tone(C.metal, 1.12);
  m.part('board', BOARD[0], TOP, BOARD[1], () => press(m, round(BOARD[0], BOARD[1], 0.285, 0.225, 0.05, 4), [[0.006, TOP + 0.004], [0, TOP + 0.012], [0, 0.548], [0.007, 0.556], [0.018, 0.556], [0.026, ON]], [C.dark, steel, steel, steel, C.metal], plate));
  m.part('greens', 0.3, ON, 0.07, () => {
    // Three sprouts and two slices of carrot.
    for (const [i, [x, z, s]] of [[0.15, -0.03, 0.062], [0.25, -0.055, 0.052], [0.19, 0.09, 0.058]].entries()) {
      m.ball(x, ON, z, s, s * 0.75, s, tone(leaf, 0.8), { seg: 9, rings: 3, half: true });
      m.at(x, ON + s * 0.42, z, i, () => m.ball(0.004, 0, 0, s * 0.62, s * 0.5, s * 0.5, tone(leaf, 1.25), { seg: 7, rings: 2, half: true }));
    }
    for (const [x, z] of [[0.33, 0.15], [0.35, 0.055]]) m.cyl(x, ON + 0.014, z, 0.042, 0.03, 12, carrot, { top: tone(carrot, 1.25), bevel: 0.01 });
  });
  // The cleaver: a blade with a bright edge, a brass collar, a dark grip.
  m.part('knife', 0.37, 0.6, 0.02, () => {
    m.box(0.37, 0.625, -0.04, 0.03, 0.12, 0.25, tone(C.light, 1.3), { bevel: 0.008, bottom: true });
    m.box(0.37, 0.65, 0.1, 0.044, 0.06, 0.035, brass, { bevel: 0.008, bottom: true });
    m.box(0.37, 0.65, 0.185, 0.044, 0.056, 0.15, C.rubber, { bevel: 0.016, bottom: true });
  });
  // Three jars in a tray of steel, so that they do not wander.
  press(m, round(0.3, -0.29, 0.25, 0.085, 0.06, 4), [[0, TOP], [0, 0.535], [0.007, 0.542], [0.018, 0.542], [0.022, 0.515]], steel, C.dark);
  for (const [i, c] of [C.body, C.accent, mixPaint(leaf, cream, 0.15)].entries()) {
    const x = 0.155 + i * 0.145;
    m.part(`jar${i}`, x, 0.515, -0.29, () => {
      m.lathe(x, 0, -0.29, [[0.062, 0.52], [0.062, 0.62], [0.044, 0.645]], 14, c);
      m.lathe(x, 0, -0.29, [[0.044, 0.645], [0.04, 0.665], [0, 0.668]], 14, tone(cream, 1.05));
    });
  }
  // Two deep plates, one in the other, with a blue edge.
  for (const [y, k, from] of [[TOP, 1, 0], [TOP + 0.03, 0.9, 1]]) m.lathe(0.785, y, 0.1, [[0.055 * k, 0], [0.11 * k, 0.03], [0.108 * k, 0.045], [0.094 * k, 0.045], ...(from ? [[0.062 * k, 0.018], [0, 0.018]] : [])], 22, cream, { paintFn: (i) => (i === 1 || i === 2 ? pot : i === 3 ? tone(cream, 0.82) : tone(cream, 1.08)) });
  // The status light, in the corner.
  m.lathe(0.81, TOP, -0.3, [[0.084, 0], [0.084, 0.02], [0.074, 0.032], [0.056, 0.032], [0.05, 0.015]], 16, C.dark);
  m.ball(0.81, TOP + 0.016, -0.3, 0.054, 0.045, 0.054, C.status, { seg: 12, rings: 3, half: true });

  // The front: the door of the oven with its window and a brass rail, two brass knobs.
  m.box(X, 0.225, 0.468, 0.7, 0.23, 0.016, tone(C.body, 0.85), { bevel: 0 });
  m.box(X, 0.23, 0.476, 0.48, 0.14, 0.01, C.dark, { bevel: 0 });
  m.part('fire', X, HOB, Z, () => m.box(X, 0.23, 0.479, 0.46, 0.12, 0.01, C.fire, { bevel: 0 }));
  m.tube([[X - 0.29, 0.39, 0.42, 0.016], [X - 0.27, 0.405, 0.466, 0.018], [X + 0.27, 0.405, 0.466, 0.018], [X + 0.29, 0.39, 0.42, 0.016]], 6, brass, { cap: false });
  for (const x of [0.26, 0.42]) m.at(x, 0.395, 0.44, 0, () => {
    m.cyl(0, 0.012, 0, 0.044, 0.05, 14, brass, { bevel: 0.01 });
    m.box(0, 0.042, 0, 0.016, 0.012, 0.07, C.dark, { bevel: 0 });
  }, 0.86);

  m.part('hurt', 0, 0, 0, () => {
    // Stew over the top, soot, the front corner broken out down to the dark cabinet, a crack across the enamel from there.
    blot(m, -0.08, 0.537, 0.2, 0.17, 0.17, 3, tone(red, 0.4));
    blot(m, X - 0.2, HOB + 0.012, 0.2, 0.19, 0.12, 5);
    crack(m, [[0.72, 0.3], [0.655, 0.14], [0.69, -0.02], [0.63, -0.14], [0.66, -0.4]], 0.085, TOP + 0.005);
    m.fan([[0.63, 0.563, 0.412], [0.975, 0.563, 0.412], [0.975, 0.563, 0.09], [0.9, 0.563, 0.14], [0.84, 0.563, 0.24], [0.7, 0.563, 0.27]], iron);
    m.quad([0.7, 0.34, 0.472], [0.93, 0.34, 0.472], [0.97, 0.563, 0.412], [0.63, 0.563, 0.412], [0, 0.5, 0.8], iron);
  });
  return new Rig('stove', m, { cap, glows: 2, tints: 2 });
}

export function pose(o, s, t) {
  const r = o.put(s), work = s.mode === 'work', off = s.mode === 'nopower', id = (s.x || 0) * 1.7 + (s.z || 0);
  statusLight(r, s, t);
  r.glow(2, work ? 0.62 + 0.05 * Math.sin(t * 7 + id) + 0.03 * Math.sin(t * 19) : 0);
  // Without power the stew goes cold and dark, and nothing is laid out.
  r.show('soup', !off).show('cold', off).show('greens', !off).show('fire', work);
  if (work) {
    r.turn('ladle', 0, -t * 1.7 - id).turn('soup', 0, -t * 0.8 - id);
    const c = Math.abs(Math.sin(t * 6 + id));
    r.move('knife', 0.04 * Math.sin(t * 1.1 + id), c * 0.06, 0).turn('knife', -0.18 * c, 0, 0);
  } else r.turn('ladle', 0, 0.75).turn('knife', 0, 0.45, 1.45).move('knife', 0.12, -0.012, 0.03);
  if (s.hurt) r.move('pot', 0.13, 0.035, 0.05).turn('pot', 0.12, 0, -0.17).turn('board', 0, 0.16).move('jar2', 0.1, 0.05, 0.06).turn('jar2', 1.4, 0, -0.5);
  r.show('hurt', !!s.hurt).done();
}
