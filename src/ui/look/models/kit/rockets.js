// The multiple rocket launcher, on trial (tools/range/packs/fire.ts), 2 x 2 tiles on a block of wall of that size, and the
// rocket it throws. Forward is +x. Twelve long open tubes, three rows of four, bound by three thick collars, on a turntable:
// level while they are loaded, raised to fire. To be loaded the bundle slides forward, out over the wall, and the rockets come
// up behind it through a hatch in the turntable: nothing ever reaches over the rooms. The lower a row, the further it reaches
// out, so that from above all twelve mouths show. Behind them, on the mount, stands a steep steel plate that throws their fire back and up.
// The rockets are copies of their own: the launcher only says where each of its twelve lies (`SEATS`).
//   state: { x, y, z, yaw, aim: turn against yaw, up: 0 level .. 1 raised, kick: 0..1, plate: false = without the blast plate }
import { glowPaint, Mesher, Rig, RigSet, slots, TAU, tone, own } from './kit.js';

function colours() {
  const C = slots('rockets');
  const tube = own('#4d5148', 0.5, 0.42);
  return {
    bed: tone(C.frame, 1.0), bedTop: tone(C.metal, 0.5), edge: tone(C.metal, 0.8), tube, tubeLow: tone(tube, 0.72), sooty: own('#2b2a27', 0.72, 0.25), collar: own('#3f423d', 0.46, 0.5), worn: own('#8f918a', 0.36, 0.6),
    lip: own('#6d7067', 0.4, 0.5), dark: tone(C.dark, 0.6), hole: tone(C.dark, 0.1), beam: tone(C.frame, 1.15), rod: own('#a7abab', 0.25, 0.7), scorch: tone(C.dark, 0.75), shield: own('#46443f', 0.62, 0.4),
    // The one colour: the paint of the warheads.
    head: own('#b9a06a', 0.5, 0.1), body: own('#8d9080', 0.46, 0.25), fin: own('#5b5f58', 0.5, 0.3), tail: own('#1c1c1d', 0.7, 0.2), tip: own('#d9d3c0', 0.35, 0.4),
  };
}
const eight = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];

/** Tiles: a tube's radius, how far apart they lie, how long the top row is and how much each lower one reaches out; where the bundle swings, and how far (radians). */
export const TUBES = { r: 0.132, bore: 0.108, across: 0.295, rows: 0.27, long: 1.48, step: 0.075, pivot: [-0.52, 0.5, 0], raise: 0.68, calibre: 0.088, slide: 0.62 };
const T = TUBES, [PX, PY] = T.pivot, BACK = PX - 0.1;
const COLS = [-1.5, -0.5, 0.5, 1.5].map((k) => k * T.across), ROWS = [0, 1, 2].map((r) => PY + 0.03 + r * T.rows), REACH = [2, 1, 0].map((k) => T.long + k * T.step);
/** The rams that raise it: where they stand on the turntable, where they hold the bundle (level), and their halves. */
const RAM = { x: 0.3, y: 0.3, z: 0.76, grip: [0.36, 0.44], sleeve: 0.42 };

function launcher(cap) {
  const m = new Mesher(), C = colours(), wide = 3 * T.across + 2 * T.r, high = 2 * T.rows + 2 * T.r, mid = ROWS[1];
  m.prism(eight(0.955, 0.955, 0.16), -0.02, 0.12, C.bed, { bevel: 0.045, top: C.bedTop });
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.cyl(x * 0.79, 0.13, z * 0.79, 0.055, 0.05, 6, C.edge, { bevel: 0.012 });
  m.cyl(0, 0.15, 0, 0.91, 0.08, 40, C.beam, { bevel: 0.025, top: C.scorch });
  m.part('table', 0, 0.2, 0, () => {
    m.cyl(0, 0.225, 0, 0.8, 0.08, 36, C.bed, { bevel: 0.025, top: C.dark });
    for (const s of [-1, 1]) {
      // The cheeks in which it swings, and their pins.
      m.prism([[PX - 0.17, s * 0.7 - 0.05], [PX + 0.42, s * 0.7 - 0.05], [PX + 0.42, s * 0.7 + 0.05], [PX - 0.17, s * 0.7 + 0.05]], 0.2, 0.36, C.beam, { bevel: 0.02 });
      m.box(PX + 0.02, 0.42, s * 0.7, 0.3, 0.42, 0.1, C.beam, { bevel: 0.03 });
      m.cyl(PX, PY, s * 0.72, 0.1, 0.15, 14, C.edge, { axis: 'z', bevel: 0.02, capStart: true });
      m.box(RAM.x, RAM.y - 0.03, s * RAM.z, 0.2, 0.1, 0.17, C.beam, { bevel: 0.025 });
    }
  });
  // The rams, lying toward the front at rest: the sleeve turns, the bright rod slides in it.
  m.part('ram', RAM.x, RAM.y, 0, () => { for (const s of [-1, 1]) m.cyl(RAM.x + RAM.sleeve / 2, RAM.y, s * RAM.z, 0.065, RAM.sleeve, 12, C.beam, { axis: 'x', bevel: 0.012, capStart: true }); }, 'table');
  m.part('rod', RAM.x, RAM.y, 0, () => { for (const s of [-1, 1]) m.cyl(RAM.x + RAM.sleeve / 2, RAM.y, s * RAM.z, 0.038, RAM.sleeve, 10, C.rod, { axis: 'x', bevel: 0 }); }, 'ram');
  m.part('bundle', PX, PY, 0, () => {
    for (const [r, y] of ROWS.entries()) for (const z of COLS) m.at(BACK, y, z, 0, () => {
      const L = REACH[r];
      m.lathe(0, 0, 0, [[0.1, 0, 1], [T.r, 0.015, 1], [T.r, L - 0.4, 1], [T.r, L - 0.075, 1], [T.r + 0.014, L - 0.07, 1], [T.r + 0.014, L - 0.01, 1], [T.r + 0.004, L, 1], [T.bore, L, 1], [T.bore - 0.012, L - 0.4, 1], [0, L - 0.4]], 16, C.tube, { paintFn: (i) => (i < 2 ? (r === 2 ? C.tube : C.tubeLow) : i < 3 ? C.sooty : i < 7 ? C.lip : C.hole) });
      // The nozzle's end.
      m.lathe(0, 0, 0, [[0.092, -0.075, 1], [0.074, 0.0, 1], [0.1, 0.0, 1]], 12, C.dark);
      m.lathe(0, 0, 0, [[0, -0.02], [0.08, -0.06, 1], [0.092, -0.075]].reverse(), 12, C.hole);
    }, 0, -TAU / 4);
    // Three thick collars, bright where their edges have worn.
    for (const [x, d] of [[0.2, 0.15], [0.76, 0.15], [1.29, 0.17]]) {
      m.box(BACK + x, mid, 0, d, high + 0.09, wide + 0.09, C.collar, { bevel: 0.035, bottom: true });
      for (const s of [-1, 1]) {
        m.box(BACK + x + s * (d / 2 - 0.012), mid + high / 2 + 0.043, 0, 0.022, 0.012, wide, C.worn, { bevel: 0.004 });
        m.box(BACK + x, mid + high / 2 + 0.03, s * (wide / 2 + 0.02), d - 0.03, 0.045, 0.045, C.worn, { bevel: 0.012 });
        // Where the paint is gone, bare iron shows in uneven flakes.
        for (const [u, w] of [[0.16, 0.1], [0.74, 0.16]]) m.box(BACK + x + s * (d / 2 - 0.026), mid + high / 2 + 0.046, s * (0.5 - u + 0.6 * x) * wide * 0.7, 0.016, 0.006, w, C.worn, { bevel: 0 });
        m.cyl(BACK + x, mid + high / 2 + 0.055, s * wide * 0.3, 0.028, 0.03, 6, C.edge, { bevel: 0.006 });
      }
    }
    // Lugs for the rams.
    for (const s of [-1, 1]) m.box(RAM.grip[0], RAM.grip[1], s * (RAM.z - 0.06), 0.16, 0.13, 0.2, C.edge, { bevel: 0.025, bottom: true });
  }, 'table');
  // The hatch in the turntable through which the rockets come up, with its frame.
  m.part('hatch', 0, 0.2, 0, () => {
    m.box(-0.47, 0.268, 0, 0.5, 0.008, 1.12, C.hole, { bevel: 0 });
    for (const s of [-1, 1]) {
      m.box(-0.47, 0.262, s * 0.585, 0.58, 0.04, 0.05, C.edge, { bevel: 0.012 });
      m.box(-0.47 + s * 0.27, 0.262, 0, 0.045, 0.04, 1.2, C.edge, { bevel: 0.012 });
    }
  }, 'table');
  // The blast plate: one thick sheet of steel, bent once, steep and leaning back, burnt where the fire strikes it, on ribs. It
  // sinks a little into the mount while they load.
  m.part('plate', -0.74, 0.24, 0, () => {
    const W = 0.66, at = [[-0.71, 0.2], [-0.79, 0.5], [-0.93, 0.98]], thick = 0.05;
    for (const [i, [x0, y0]] of at.slice(0, 2).entries()) {
      const [x1, y1] = at[i + 1], l = Math.hypot(x1 - x0, y1 - y0), n = [(y1 - y0) / l, (x0 - x1) / l, 0], paint = i ? C.shield : C.scorch;
      m.quad([x0, y0, -W], [x1, y1, -W], [x1, y1, W], [x0, y0, W], n, paint);
      m.quad([x0 - thick, y0, W], [x1 - thick, y1, W], [x1 - thick, y1, -W], [x0 - thick, y0, -W], [-n[0], -n[1], 0], C.dark);
      for (const s of [-1, 1]) m.tube([[x0 - thick / 2, y0, s * W, 0.034], [x1 - thick / 2, y1, s * W, 0.034]], 6, C.edge);
    }
    // Its upper edge is ground bright, with bolts along it; three ribs hold it from behind.
    m.box(at[2][0] - thick / 2, at[2][1], 0, 0.085, 0.05, 2 * W + 0.06, C.worn, { bevel: 0.014, bottom: true });
    for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) m.cyl(at[2][0] - thick / 2, at[2][1] + 0.03, z, 0.02, 0.02, 6, C.edge, { bevel: 0.004 });
  }, 'table');
  return new Rig('rocketTubes', m, { cap });
}

/** Where the twelve lie, in the order in which they are loaded, low row first: the middle of the rocket's tail, which way it points (level), its size and its length against its width. */
export const SEATS = ROWS.flatMap((y, r) => COLS.map((z) => ({ part: 'bundle', at: [BACK + 0.06 + (2 - r) * T.step, y, z], way: [1, 0, 0], size: T.calibre / 0.1, long: 1.5, mouth: [BACK + REACH[r], y, z] })));
/** Radians by which a rocket stands up in the hatch when it comes. */
export const HATCH = 1.05;
/** Tiles from the tail of a rocket to its tip, at size 1. */
export const LONG = 0.98;

/** The rim of a tube that has just fired: it glows for a moment. Points along +x. */
function rim(cap) {
  const m = new Mesher(), hot = glowPaint('#b3240a', 1.5, 1);
  m.at(0, 0, 0, 0, () => m.lathe(0, 0, 0, [[T.r + 0.02, -0.06, 1], [T.r + 0.02, 0.0, 1], [T.r + 0.006, 0.012, 1], [T.bore - 0.004, 0.012, 1], [T.bore - 0.012, -0.12]], 16, hot), 0, -TAU / 4);
  return new Rig('rocketRim', m, { cap, cast: false });
}

/** The rocket, pointing along +x, its tail at the origin. */
function rocket(cap) {
  const m = new Mesher(), C = colours();
  // A lathe stands up; laid on its side it points forward.
  m.part('long', 0, 0, 0, () => m.at(0, 0, 0, 0, () => {
    m.lathe(0, 0, 0, [[0, 0.0], [0.062, 0.0, 1], [0.075, 0.05, 1], [0.1, 0.09, 1], [0.1, 0.6, 1]], 12, C.body, { paintFn: (i) => (i < 2 ? C.tail : C.body) });
    m.lathe(0, 0, 0, [[0.1, 0.6, 1], [0.112, 0.62, 1], [0.112, 0.74], [0.092, 0.84], [0.05, 0.93, 1], [0.03, LONG, 1], [0, LONG]], 12, C.head, { paintFn: (i) => (i > 3 ? C.tip : C.head) });
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i / 4) * TAU + TAU / 8, () => m.box(0.13, 0.11, 0, 0.12, 0.17, 0.016, C.fin, { bevel: 0.004, bottom: true }));
  }, 0, -TAU / 4));
  return new Rig('rocket', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('rockets', { tubes: launcher(cap), rocket: rocket(cap * 24), rim: rim(cap * 4) });
}
/** Tiles by which a shot throws the bundle back in its bed. */
const KICK = 0.11;
const ease = (k) => k * k * (3 - 2 * k);
export function pose(o, s) {
  const r = o.put('tubes', s), k = s.kick || 0, up = ease(Math.max(0, Math.min(1, s.up || 0))), lean = T.raise * up + 0.035 * k, slide = T.slide * (1 - up);
  // Where the rams hold the bundle now, seen from their feet.
  const gx = RAM.grip[0] - PX, gy = RAM.grip[1] - PY, c = Math.cos(lean), n = Math.sin(lean);
  const dx = PX + slide + gx * c - gy * n - RAM.x, dy = PY + gx * n + gy * c - RAM.y, far = Math.hypot(dx, dy);
  r.turn('table', 0, s.aim || 0, 0).turn('bundle', 0, 0, lean).move('bundle', slide - KICK * k * Math.cos(lean), -KICK * k * Math.sin(lean), 0);
  r.turn('ram', 0, 0, Math.atan2(dy, dx)).size('ram', Math.min(1, far / RAM.sleeve), 1, 1).move('rod', Math.max(0, far - RAM.sleeve), 0, 0);
  return r.move('plate', 0, s.plate === false ? -2 : -0.3 * (1 - up), 0).done();
}
export function poseRocket(o, s) {
  const r = o.put('rocket', s);
  if (s.long) r.size('long', s.long, 1, 1);
  return r.done();
}
/** `heat` 0-1. */
export function poseRim(o, s) {
  return o.put('rim', s).glow(1, s.heat).done();
}
