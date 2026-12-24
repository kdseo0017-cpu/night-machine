// A metalworker's bench: a pale steel top, free at the front, with small machines in their true size along the back
// (a drill press, a grinder), a vice at the edge, and a round magnifier lamp over the steel part in work.
// 2 wide, 1 deep, its front at +z.
//   state: { x, z, yaw, large: a gun is made and not a wheel, mode: 'idle' | 'work' (a wheel is cut and fitted, the lamp is on) | 'nopower', hurt }
import { blot, crack, frac, lerp, Mesher, Rig, slots, smooth, statusLight, TAU, tone } from './kit.js';

const TOP = 0.5;
const PRESS = [-0.7, -0.2]; // x, z of the drill press
const GRIND = [0.68, -0.27];
const VICE = [0.7, 0.3];
const EYE = [0, -0.03]; // the lamp's middle

/** A flat ring: a lathe of four edges. */
const ring = (m, x, y, z, r0, r1, h, seg, P, b = 0.012) =>
  m.lathe(x, y, z, [[r1, 0], [r1, h - b, 1], [r1 - b, h, 1], [r0 + b, h, 1], [r0, h - b, 1], [r0, 0]], seg, P);

/** A toothed wheel lying at y, r = to the tips. */
function gear(m, x, y, z, r, h, n, P, hub) {
  const body = r * 0.8;
  m.cyl(x, y + h / 2, z, body, h, n * 2, P, { bevel: 0.006 });
  teeth(m, x, y, z, r, h, n, P);
  m.cyl(x, y + h + 0.003, z, body * 0.42, 0.012, 10, hub, { bevel: 0 });
}
function teeth(m, x, y, z, r, h, n, P) {
  for (let i = 0; i < n; i++) m.at(x, y + h / 2, z, (i / n) * TAU, () => m.box(r * 0.86, 0, 0, r * 0.28, h, r * 0.26, P, { bevel: 0 }));
}

export function build({ cap = 1 } = {}) {
  const C = slots('workbench');
  const m = new Mesher();
  const iron = tone(C.frame, 0.66), ironTop = tone(C.frame, 0.86), pale = tone(C.light, 1.15), top = { ...tone(C.light, 0.8), r: 0.62, m: 0.08 }, hole = tone(C.dark, 0.4);
  const flat = (pts, y0, y1, P, o = {}) => m.prism(pts, y0, y1, P, { bevel: 0.012, ...o });

  // ---- the bench: a thick steel plate on two steel legs; whole, the plate is one piece
  m.box(-0.72, 0.21, 0, 0.3, 0.42, 0.78, C.frame);
  m.box(-0.2, 0.17, -0.05, 0.9, 0.06, 0.6, C.frame);
  const A = [[-0.96, -0.47], [0.44, -0.47], [0.36, -0.3], [0.47, -0.14], [0.31, 0.04], [0.4, 0.2], [0.27, 0.31], [0.31, 0.45], [-0.96, 0.45]];
  const B = [[0.46, -0.47], [0.96, -0.47], [0.96, 0.45], [0.33, 0.45], [0.29, 0.31], [0.42, 0.2], [0.33, 0.04], [0.49, -0.14], [0.38, -0.3]];
  m.part('whole', 0, 0, 0, () => {
    m.box(0.72, 0.21, 0, 0.3, 0.42, 0.78, C.frame);
    m.box(0, TOP - 0.045, -0.01, 1.92, 0.09, 0.92, C.metal, { top, bevel: 0.022 });
    // a low upstand along the back keeps small parts from rolling off
    m.box(0, TOP + 0.025, -0.45, 1.88, 0.05, 0.03, C.metal, { bevel: 0.008 });
    // two finished wheels
    gear(m, 0.36, TOP, 0.02, 0.078, 0.035, 10, C.metal, hole);
    gear(m, 0.475, TOP, 0.085, 0.05, 0.03, 8, C.metal, hole);
  });
  m.part('left', 0, 0, 0, () => {
    m.prism(A, TOP - 0.09, TOP, C.metal, { top, bevel: 0 });
    m.box(-0.26, TOP + 0.025, -0.45, 1.36, 0.05, 0.03, C.metal, { bevel: 0.008 });
  });

  // ---- the right end, with all that stands on it: it comes down as one piece
  m.part('end', 0.36, TOP - 0.05, 0, () => {
    m.part('slab', 0.36, TOP, 0, () => {
      m.prism(B, TOP - 0.09, TOP - 0.001, C.metal, { top, bevel: 0 });
      m.box(0.71, TOP + 0.025, -0.45, 0.48, 0.05, 0.03, C.metal, { bevel: 0.008 });
    }, 'end');

    // the grinder: a motor with a wheel at either end, each under its guard, a rest before each
    const [gx, gz] = GRIND;
    m.box(gx, TOP + 0.02, gz, 0.17, 0.04, 0.17, iron);
    m.box(gx, TOP + 0.07, gz, 0.09, 0.08, 0.09, iron);
    m.cyl(gx, TOP + 0.13, gz, 0.07, 0.17, 12, iron, { axis: 'x', top: ironTop });
    m.box(gx, TOP + 0.197, gz, 0.1, 0.012, 0.03, ironTop, { bevel: 0 });
    m.cyl(gx, TOP + 0.13, gz, 0.024, 0.3, 8, C.dark, { axis: 'x', bevel: 0 }); // the shaft
    for (const s of [-1, 1]) {
      m.box(gx + s * 0.15, TOP + 0.15, gz - 0.055, 0.075, 0.16, 0.09, iron, { top: ironTop, bevel: 0.02 });
      m.box(gx + s * 0.15, TOP + 0.09, gz + 0.115, 0.08, 0.016, 0.045, C.metal, { bevel: 0.005 });
    }
    m.part('wheels', gx, TOP + 0.13, gz, () => {
      for (const s of [-1, 1]) {
        m.cyl(gx + s * 0.15, TOP + 0.13, gz, 0.092, 0.05, 14, C.metal, { axis: 'x', bevel: 0.006 });
        m.cyl(gx + s * 0.182, TOP + 0.13, gz, 0.025, 0.03, 8, C.dark, { axis: 'x', bevel: 0 });
        for (let i = 0; i < 3; i++) m.at(gx + s * 0.15, TOP + 0.13, gz, 0, () => m.box(0, 0.0895, 0, 0.042, 0.01, 0.022, pale, { bevel: 0 }), (i / 3) * TAU);
      }
    }, 'end');
    m.part('spark', gx - 0.15, TOP + 0.12, gz + 0.1, () => {
      for (const [a, l] of [[-0.3, 0.06], [0.12, 0.1]]) m.at(gx - 0.15, TOP + 0.125, gz + 0.1, a, () => m.box(0, 0, l / 2 + 0.01, 0.008, 0.006, l, C.sun, { bevel: 0 }));
    }, 'end');

    // the vice: bites over the front edge, its screw toward the one who works
    const [vx, vz] = VICE;
    m.cyl(vx, TOP + 0.015, vz - 0.03, 0.085, 0.03, 14, iron);
    m.box(vx, TOP + 0.05, vz - 0.02, 0.1, 0.07, 0.2, iron);
    for (const [z, s] of [[vz - 0.05, 1], [vz + 0.055, -1]]) {
      m.box(vx, TOP + 0.085, z, 0.2, 0.1, 0.05, iron, { top: ironTop });
      m.box(vx, TOP + 0.115, z + s * 0.027, 0.18, 0.045, 0.014, pale, { bevel: 0.003 });
    }
    m.box(vx, TOP + 0.06, vz + 0.11, 0.05, 0.05, 0.09, C.metal);
    m.box(vx, TOP + 0.07, vz + 0.165, 0.17, 0.02, 0.022, C.dark, { bevel: 0.005 });
  });

  // ---- the drill press: foot, column, round table, and the head with its belt wheel and three-spoked feed handle
  const [px, pz] = PRESS;
  m.part('press', px + 0.13, TOP, pz, () => {
    m.box(px, TOP + 0.02, pz - 0.03, 0.22, 0.04, 0.38, iron);
    m.cyl(px, TOP + 0.24, pz - 0.1, 0.034, 0.44, 10, pale);
    m.cyl(px, TOP + 0.17, pz + 0.05, 0.14, 0.03, 18, C.metal, { top: tone(C.metal, 1.1), bevel: 0.008 });
    m.box(px, TOP + 0.16, pz - 0.06, 0.06, 0.05, 0.12, iron);
    m.cyl(px, TOP + 0.215, pz + 0.05, 0.012, 0.07, 6, pale, { bevel: 0 });
    m.cyl(px, TOP + 0.27, pz + 0.05, 0.032, 0.06, 10, C.metal);
    m.box(px, TOP + 0.34, pz - 0.005, 0.13, 0.1, 0.2, iron);
    m.cyl(px, TOP + 0.3, pz - 0.185, 0.065, 0.18, 12, C.dark); // the motor behind the column
    const cover = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; cover.push([px + 0.092 * Math.cos(a), pz + 0.05 + 0.092 * Math.sin(a)]); }
    for (let i = 0; i <= 6; i++) { const a = Math.PI + (i / 6) * Math.PI; cover.push([px + 0.07 * Math.cos(a), pz - 0.18 + 0.07 * Math.sin(a)]); }
    flat(cover, TOP + 0.38, TOP + 0.45, iron, { top: ironTop, bevel: 0.014 });
    m.part('pulley', px, TOP + 0.46, pz + 0.05, () => {
      m.cyl(px, TOP + 0.457, pz + 0.05, 0.062, 0.016, 14, pale, { bevel: 0.004 });
      for (let i = 0; i < 3; i++) m.at(px, TOP + 0.4665, pz + 0.05, (i / 3) * TAU, () => m.plane(0.035, 0, 0, 0.026, 0.03, C.dark));
    }, 'press');
    m.part('feed', px + 0.08, TOP + 0.35, pz + 0.03, () => {
      m.cyl(px + 0.09, TOP + 0.35, pz + 0.03, 0.026, 0.07, 8, C.metal, { axis: 'x' });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU, y = Math.cos(a), z = Math.sin(a);
        m.tube([[px + 0.115, TOP + 0.35, pz + 0.03, 0.011], [px + 0.175, TOP + 0.35 + 0.115 * y, pz + 0.03 + 0.115 * z, 0.011]], 5, pale);
        m.ball(px + 0.18, TOP + 0.35 + 0.12 * y, pz + 0.03 + 0.12 * z, 0.023, 0.023, 0.023, C.dark, { seg: 8, rings: 4 });
      }
    }, 'press');
  });

  // ---- the work: a drilled steel plate, on it the wheel that is being made; beside it two finished ones
  const [ex, ez] = EYE;
  m.part('plate', 0, 0, 0, () => {
    m.box(-0.07, TOP + 0.011, 0.02, 0.5, 0.022, 0.3, C.metal, { top: tone(C.metal, 0.95), bevel: 0.006 });
    for (const [x, z] of [[-0.28, -0.09], [-0.28, 0.13], [0.14, 0.13]]) m.plane(x, TOP + 0.0235, z, 0.028, 0.028, hole);
  });
  m.part('blank', ex, TOP, ez, () => {
    m.cyl(ex, TOP + 0.045, ez, 0.088, 0.045, 20, pale, { bevel: 0.006 });
    m.cyl(ex, TOP + 0.069, ez, 0.024, 0.006, 10, hole, { bevel: 0 });
  });
  m.part('teeth', ex, TOP + 0.045, ez, () => teeth(m, ex, TOP + 0.024, ez, 0.112, 0.043, 10, pale), 'blank');
  m.part('bush', ex, TOP + 0.07, ez, () => ring(m, ex, TOP + 0.066, ez, 0.02, 0.042, 0.014, 12, C.copper, 0.003), 'blank');

  // ---- the lamp on its jointed arm, clamped to the back edge
  const Y = TOP + 0.2;
  m.box(0.27, TOP + 0.05, -0.41, 0.09, 0.1, 0.09, iron);
  m.part('lamp', 0.27, Y, -0.41, () => {
    m.cyl(0.27, TOP + 0.15, -0.41, 0.022, 0.14, 8, iron);
    m.tube([[0.27, Y + 0.01, -0.41, 0.017], [0.03, Y + 0.04, -0.375, 0.017]], 6, iron);
    m.cyl(0.03, Y + 0.035, -0.375, 0.03, 0.05, 10, C.metal);
    m.tube([[0.03, Y + 0.03, -0.375, 0.017], [ex, Y + 0.02, ez - 0.17, 0.017]], 6, iron);
    ring(m, ex, Y - 0.02, ez, 0.128, 0.192, 0.05, 28, iron);
    ring(m, ex, Y + 0.012, ez, 0.14, 0.174, 0.024, 28, C.sun, 0.004);
    m.at(ex, Y, ez, 0.8, () => m.plane(-0.085, 0, 0, 0.016, 0.1, C.mark));
  });

  // the socket box that feeds the machines, with the status light
  m.box(-0.36, TOP + 0.04, -0.415, 0.13, 0.08, 0.07, iron);
  m.ball(-0.36, TOP + 0.08, -0.415, 0.03, 0.026, 0.03, C.status, { seg: 10, rings: 3, half: true });

  m.part('hurt', 0, 0, 0, () => {
    blot(m, 0.22, TOP + 0.004, 0.2, 0.16, 0.13, 5);
    crack(m, [[0.32, 0.27], [0.12, 0.25], [0.0, 0.35], [-0.2, 0.32]], 0.06, TOP + 0.006, hole);
    blot(m, 0.8, 0.008, 0.12, 0.13, 0.16, 9); // on the floor
  });
  return new Rig('workbench', m, { cap, glows: 2, tints: 2 });
}

export function pose(o, s, t) {
  const r = o.put(s);
  const run = s.mode === 'work' && !s.hurt, hurt = !!s.hurt;
  const u = t + (s.x || 0) * 1.7 + (s.z || 0) * 0.9;
  statusLight(r, s, t);
  r.glow(2, run ? 0.42 : 0);
  r.show('hurt', hurt).show('whole', !hurt).show('left', hurt).show('slab', hurt).show('spark', run);
  // The part goes from a blank to a toothed wheel to one with its bush, in twelve seconds.
  const step = frac(u / 12);
  r.show('teeth', run && step > 0.3).show('bush', run && step > 0.7);
  // A gun is drawn by the game: the wheel makes room for it, and the lamp swings aside.
  if (s.large) r.hide('blank').hide('plate').turn('lamp', 0, 0.95, 0);
  if (run) {
    r.turn('blank', 0, smooth(frac(u * 0.8) / 0.3) * (TAU / 10), 0);
    r.turn('pulley', 0, u * 9, 0).turn('wheels', u * 11, 0, 0);
    r.turn('feed', lerp(-0.5, 0.5, 0.5 + 0.5 * Math.sin(u * 1.3)), 0, 0);
    const k = 0.55 + 0.45 * frac(Math.sin(Math.floor(u * 14) * 12.9898) * 43758.5);
    r.size('spark', 1, 1, k);
  }
  if (hurt) {
    r.turn('end', 0.04, 0.03, -0.9).move('end', 0.03, 0.05, -0.03);
    r.turn('press', 0, -0.3, -1.5).move('press', -0.14, 0.06, 0.25);
    r.turn('lamp', 0, 0.3, 0).move('lamp', 0, -0.02, -0.02);
  }
  r.done();
}
