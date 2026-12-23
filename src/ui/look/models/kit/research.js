// The engineer's and geologist's desk: a dark steel frame round a sloped steel plate. Left the microscope in profile over a
// black piece of monster stone; right a dark wedge of instruments that turns its face to the sky (oscilloscope, a small
// screen with levels, three knobs); before it the drawing of a flange, held down by the flange itself.
// 2 wide, 1 deep, its front at +z.
//   state: { x, z, yaw, mode: 'idle' | 'work' (the screens and the lamp under the stage are lit) | 'nopower', hurt }
import { blot, Mesher, mixPaint, Rig, slots, statusLight, TAU, tone } from './kit.js';

const LEAN = 0.2, MID = 0.52; // the slope of the desk and its height in the middle
const BREAK = 0.5; // where the right end comes off when it is damaged
const SCOPE = { x: -0.56, z: 0.055, k: 0.74 }; // the microscope: its middle on the plate and its size
const SHARD = [[-0.15, 0.02], [-0.1, -0.13], [0.0, -0.2], [0.08, -0.11], [0.15, -0.05], [0.12, 0.02]];
const CASE = { x0: -0.1, x1: 0.93, back: -0.44, front: -0.03, high: 0.88, low: 0.66 }; // the instrument cabinet
const FACE = Math.atan2(CASE.high - CASE.low, CASE.front - CASE.back);
const WAVE = { x: -0.245, w: 0.4, n: 17, tall: 0.075 }; // the trace, on the face of the cabinet
const SHEET = { x: 0.31, z: 0.235, w: 0.72, d: 0.37 };

/** The turn about a part's pivot that stays in the plane of the sloped plate. */
function inPlane(a) {
  const c = Math.cos(LEAN), s = Math.sin(LEAN), ca = Math.cos(a), sa = Math.sin(a);
  return [-Math.asin(c * s * (1 - ca)), Math.atan2(sa * c, s * s + c * c * ca), Math.atan2(s * sa, c * c + s * s * ca)];
}
/** A point on the sloped plate, in the space of the thing. */
const onPlate = (x, y, z) => [x, MID + y * Math.cos(LEAN) - z * Math.sin(LEAN), y * Math.sin(LEAN) + z * Math.cos(LEAN)];

export function build({ cap = 1 } = {}) {
  const C = slots('research'), m = new Mesher();
  const steel = C.frame, deep = tone(C.frame, 0.62), plate = mixPaint(C.metal, C.light, 0.22), pale = C.light, paper = tone(C.mark, 0.86), ink = tone(C.frame, 1.1);
  const stone = tone(C.dark, 0.5);
  // One muted hue for all that shines: channel 2 the screens, 3 what is drawn on them, 4 the lamp under the stage.
  const haze = mixPaint(C.screen, { ...C.screen, c: [0.14, 0.17, 0.19] }, 0.72);
  const screen = tone(haze, 0.62), line = { ...tone(haze, 6), g: 3 }, lamp = { ...tone(haze, 7), g: 4 }, ray = { ...tone(haze, 1.9), g: 4 };
  const slope = (fn) => m.at(0, MID, 0, 0, fn, LEAN);
  const lying = (x, y, z, fn) => m.at(x, y, z, 0, fn, -Math.PI / 2);

  // --- the desk: pedestals, the frame, the plate in it; its right end is a part of its own, because it can break off
  const foot = (x0, x1) => m.box((x0 + x1) / 2, 0.21, 0, x1 - x0, 0.42, 0.82, deep, { bevel: 0.012 });
  const desk = (x0, x1, out) => {
    const w = x1 - x0, x = (x0 + x1) / 2;
    slope(() => {
      m.box(x, -0.05, 0, w, 0.1, 0.96, steel, { bevel: 0.012, bottom: true });
      for (const z of [-0.448, 0.448]) m.box(x, 0.012, z, w, 0.05, 0.064, steel, { top: tone(steel, 1.25), bevel: 0.012 });
      m.box(out < 0 ? x0 + 0.032 : x1 - 0.032, 0.012, 0, 0.064, 0.05, 0.96, steel, { top: tone(steel, 1.25), bevel: 0.012 });
      m.plane(x - out * 0.025, 0.004, 0, w - 0.05, 0.87, plate);
    });
  };
  desk(-0.98, BREAK, -1);
  foot(-0.92, BREAK - 0.1);
  m.part('foot', BREAK, 0, 0, () => foot(BREAK - 0.1, 0.92));
  m.part('end', BREAK, MID, 0, () => desk(BREAK, 0.98, 1));

  // --- the microscope, in profile
  const scope = (fn) => slope(() => m.at(SCOPE.x, 0.004, SCOPE.z, 0, fn, 0, 0, SCOPE.k));
  const pivot = onPlate(SCOPE.x, 0.05, SCOPE.z);
  m.part('scope', ...pivot, () => scope(() => {
    m.prism([[-0.4, 0.45], [-0.4, 0.38], [-0.32, 0.31], [0.3, 0.31], [0.4, 0.38], [0.4, 0.45]], 0, 0.2, deep, { top: steel });
    const arc = [];
    for (let i = 0; i <= 9; i++) { const a = 1.25 - (i / 9) * 2.5; arc.push([0.02 + Math.cos(a) * 0.33, 0.1, Math.sin(a) * 0.32, 0.078]); }
    m.tube(arc, 8, steel);
    m.box(-0.06, 0.11, 0.155, 0.6, 0.16, 0.055, pale, { top: tone(pale, 1.1) }); // the stage
    m.box(-0.1, 0.11, 0.285, 0.22, 0.17, 0.06, C.dark); // the lamp in the foot
    m.box(-0.1, 0.12, 0.245, 0.16, 0.16, 0.03, lamp, { bevel: 0 });
    m.box(0.05, 0.09, -0.215, 0.3, 0.12, 0.1, steel);
    m.cyl(0.25, 0.14, -0.2, 0.088, 0.14, 12, C.metal, { top: pale }); // the focus knob
    // the tube: objective, body, eyepiece; it leans to the one who looks
    m.at(-0.085, 0.14, -0.1, 0.42, () => lying(0, 0, 0, () => {
      m.lathe(0, 0, 0, [[0.0, 0], [0.035, 0.0, 1], [0.05, 0.06, 1], [0.075, 0.07, 1], [0.075, 0.11, 1]], 10, pale);
      m.lathe(0, 0, 0, [[0.0, 0.1], [0.108, 0.1, 1], [0.108, 0.27, 1], [0.0, 0.27]], 12, pale);
      m.lathe(0, 0, 0, [[0.0, 0.13], [0.12, 0.13, 1], [0.12, 0.17, 1], [0, 0.17]], 12, steel);
      m.lathe(0, 0, 0, [[0.075, 0.26, 1], [0.075, 0.31, 1], [0.095, 0.315, 1], [0.095, 0.37, 1], [0, 0.37]], 10, C.dark);
    }));
  }));
  m.part('ray', ...pivot, () => scope(() => m.fan([[-0.17, 0.13, 0.232], [-0.03, 0.13, 0.232], [0.05, 0.13, 0.184], [-0.25, 0.13, 0.184]], ray)));
  m.part('stone', ...onPlate(SCOPE.x - 0.07, 0.05, SCOPE.z + 0.03), () => scope(() => {
    const at = (k, y, dz = 0) => SHARD.map(([x, z]) => [-0.1 + x * k, y, 0.125 + z * k + dz]);
    const low = at(1.0, 0.04), high = at(0.5, 0.2, -0.035), n = low.length;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.fan([low[j], low[i], high[i], high[j]], tone(stone, [1, 1.7, 1.2, 3.4, 1.4, 0.8][i])); }
    m.fan(high.slice().reverse(), tone(stone, 2));
  }));

  // --- the instrument cabinet: a wedge, its face toward the sky
  const { x0, x1, back, front, high, low } = CASE, mid = (x0 + x1) / 2;
  const face = (fn) => m.at(mid, (high + low) / 2, (back + front) / 2, 0, fn, FACE);
  const inCase = (name, fn, parent) => m.part(name, mid, 0.62, -0.25, () => face(fn), parent);
  inCase('case', () => {
    const long = Math.hypot(high - low, front - back);
    m.box(0, -0.05, 0, x1 - x0, 0.1, long, deep, { top: tone(C.frame, 0.86), bevel: 0.03, bottom: true });
    m.box(WAVE.x, 0.008, 0, WAVE.w + 0.09, 0.03, long - 0.07, C.dark, { top: C.dark, bevel: 0.01 }); // the two screens in their bezels
    m.box(0.265, 0.008, -0.085, 0.4, 0.03, 0.225, C.dark, { bevel: 0.01 });
    for (const [x, r] of [[0.13, 0.042], [0.265, 0.042], [0.4, 0.042]]) { m.cyl(x, 0.025, 0.125, r, 0.05, 10, C.metal, { top: pale }); m.box(x, 0.052, 0.11, 0.012, 0.01, 0.045, C.dark, { bevel: 0 }); }
  });
  m.part('case', mid, 0.62, -0.25, () => m.box(mid, 0.6, (back + front) / 2, x1 - x0 - 0.05, 0.2, front - back - 0.06, deep, { bevel: 0.02 })); // what it stands on
  const levels = [0.09, 0.14, 0.06, 0.11, 0.04];
  inCase('screens', () => {
    m.plane(0.265, 0.025, -0.085, 0.35, 0.175, screen);
    levels.forEach((h, i) => m.plane(0.145 + i * 0.06, 0.03, -0.015 - h / 2, 0.034, h, tone(line, 0.55)));
  }, 'case');
  inCase('glass', () => {
    m.plane(WAVE.x, 0.025, 0, WAVE.w + 0.03, 0.33, screen);
    for (const dx of [-0.12, 0, 0.12]) m.plane(WAVE.x + dx, 0.027, 0, 0.006, 0.33, tone(screen, 0.45)); // the graticule
    for (const dz of [-0.09, 0, 0.09]) m.plane(WAVE.x, 0.027, dz, WAVE.w + 0.03, 0.006, tone(screen, 0.45));
  }, 'case');
  // The trace is one line whose points move: each short piece hangs between two parts.
  let last = null;
  for (let i = 0; i < WAVE.n; i++) inCase(`p${i}`, () => {
    const x = WAVE.x - WAVE.w / 2 + (i / (WAVE.n - 1)) * WAVE.w, here = [-1, 1].map((e) => m.v(x, 0.032, e * 0.0095, 0, 1, 0, line));
    if (last) m.q(last[1], here[1], here[0], last[0]);
    last = here;
  }, 'case');

  // --- the drawing: a flange from the front and cut through, with its title block; the finished part holds it down
  const { x: sx, z: sz, w: sw, d: sd } = SHEET, by = 0.018;
  const stroke = (a, b, w = 0.011) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * w / 2, nz = ((b[0] - a[0]) / l) * w / 2;
    m.fan([[a[0] + nx, by, a[1] + nz], [b[0] + nx, by, b[1] + nz], [b[0] - nx, by, b[1] - nz], [a[0] - nx, by, a[1] - nz]], ink);
  };
  const ring = (x, z, r, n = 20, w = 0.011) => { for (let i = 0; i < n; i++) { const p = (k) => [x + Math.cos((k / n) * TAU) * r, z + Math.sin((k / n) * TAU) * r]; stroke(p(i), p(i + 1), w); } };
  const path = (pts, w) => pts.forEach((p, i) => stroke(p, pts[(i + 1) % pts.length], w));
  m.part('sheet', ...onPlate(sx, 0, sz), () => slope(() => {
    m.box(sx, 0.008, sz, sw, 0.012, sd, tone(paper, 0.7), { top: paper, bevel: 0 });
    const cx = sx - 0.185, cz = sz;
    ring(cx, cz, 0.135, 24, 0.014); ring(cx, cz, 0.06, 14, 0.012);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; ring(cx + Math.cos(a) * 0.098, cz + Math.sin(a) * 0.098, 0.017, 6, 0.008); }
    stroke([cx - 0.16, cz], [cx + 0.16, cz], 0.005); stroke([cx, cz - 0.16], [cx, cz + 0.16], 0.005);
    const ex = sx + 0.06; // the section
    path([[ex - 0.03, cz - 0.135], [ex + 0.015, cz - 0.135], [ex + 0.015, cz - 0.06], [ex + 0.1, cz - 0.06], [ex + 0.1, cz + 0.06], [ex + 0.015, cz + 0.06], [ex + 0.015, cz + 0.135], [ex - 0.03, cz + 0.135]], 0.012);
    stroke([ex - 0.05, cz], [ex + 0.13, cz], 0.005);
    path([[sx + 0.2, cz + 0.085], [sx + 0.34, cz + 0.085], [sx + 0.34, cz + 0.165], [sx + 0.2, cz + 0.165]], 0.007);
    stroke([sx + 0.2, cz + 0.125], [sx + 0.34, cz + 0.125], 0.006);
  }));
  m.part('model', ...onPlate(sx + 0.27, 0.03, sz - 0.085), () => slope(() => {
    const px = sx + 0.27, pz = sz - 0.085;
    m.cyl(px, 0.035, pz, 0.082, 0.04, 14, C.metal, { top: pale, bevel: 0.01 });
    m.cyl(px, 0.075, pz, 0.044, 0.06, 12, C.metal, { top: tone(pale, 1.15), bevel: 0.008 });
    m.cyl(px, 0.107, pz, 0.026, 0.004, 10, C.dark, { bevel: 0 });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; m.cyl(px + Math.cos(a) * 0.062, 0.057, pz + Math.sin(a) * 0.062, 0.011, 0.004, 6, C.dark, { bevel: 0 }); }
  }));

  // --- the status light, on the free corner in front
  slope(() => { m.cyl(-0.17, 0.02, 0.375, 0.058, 0.04, 10, C.dark); m.ball(-0.17, 0.036, 0.375, 0.04, 0.035, 0.04, C.status, { seg: 10, rings: 3, half: true }); });

  // --- damaged: the torn edge of the plate, half of the drawing, soot
  m.part('hurt', 0, 0, 0, () => slope(() => {
    const edge = [[0.5, -0.47], [0.6, -0.36], [0.51, -0.2], [0.63, -0.06], [0.5, 0.08], [0.58, 0.2], [0.49, 0.33], [0.55, 0.47]];
    for (let i = 0; i + 1 < edge.length; i++) m.fan([[0.44, 0.006, edge[i][1]], [0.44, 0.006, edge[i + 1][1]], [edge[i + 1][0], -0.03, edge[i + 1][1]], [edge[i][0], -0.03, edge[i][1]]], tone(plate, i % 2 ? 0.8 : 1.15));
    m.fan([[-0.04, 0.014, 0.06], [-0.05, 0.014, 0.4], [0.2, 0.014, 0.42], [0.15, 0.014, 0.31], [0.24, 0.014, 0.23], [0.14, 0.014, 0.05]], paper);
    blot(m, 0.24, 0.02, -0.08, 0.3, 0.2, 4);
  }));
  // the hole in the oscilloscope, and its glass round it
  inCase('burst', () => {
    const p = (k, r) => [WAVE.x + Math.cos((k / 14) * TAU) * r * 1.25, 0.034, Math.sin((k / 14) * TAU) * r];
    const far = [0.165, 0.08, 0.14, 0.07, 0.15, 0.1, 0.16, 0.06, 0.12, 0.085, 0.155, 0.07, 0.15, 0.09], star = far.map((d, k) => p(k, d));
    m.plane(WAVE.x, 0.03, 0, WAVE.w + 0.03, 0.33, mixPaint(C.glass, pale, 0.4)); // what is left of the glass
    for (let k = 0; k < 14; k++) m.fan([[WAVE.x, 0.034, 0], star[(k + 1) % 14], star[k]], tone(C.dark, 0.3));
  }, 'case');
  return new Rig('research', m, { cap, glows: 4, tints: 2 });
}

const LAID = inPlane(1.5), ROLLED = inPlane(-0.7), SKEW = inPlane(0.5);
export function pose(o, s, t) {
  const r = o.put(s), hurt = !!s.hurt, off = s.mode === 'nopower', work = s.mode === 'work' && !hurt, id = (s.x || 0) * 0.7 + (s.z || 0) * 1.3;
  statusLight(r, s, t);
  r.glow(2, off || hurt ? 0 : work ? 0.85 : 0.18).glow(3, off || hurt ? 0 : work ? 0.9 : 0.1).glow(4, work ? 0.95 + 0.05 * Math.sin(t * 2.5 + id) : 0);
  r.show('ray', work);
  const down = Math.cos(FACE), dip = -Math.sin(FACE); // along the face of the cabinet
  for (let i = 0; i < WAVE.n; i++) {
    const u = i / (WAVE.n - 1), k = !work ? 0 : WAVE.tall * Math.sin(u * 13 - t * 3.2 + id) * (0.55 + 0.45 * Math.sin(u * 5 + t * 0.9));
    r.move(`p${i}`, 0, k * dip, k * down).show(`p${i}`, !hurt);
  }
  r.show('burst', hurt).show('hurt', hurt).show('sheet', !hurt).show('foot', !hurt);
  if (hurt) {
    r.turn('end', 0, -0.12, -0.8).move('end', 0.01, -0.03, 0);
    r.turn('case', 0.1, -0.3, -0.42).move('case', -0.03, -0.1, 0.1);
    r.turn('scope', ...LAID).move('scope', 0.06, 0, -0.03);
    r.turn('stone', ...ROLLED).move('stone', 0.0, -0.045, 0.23);
    r.turn('model', ...SKEW).move('model', -0.4, 0.0, 0.14);
  }
  r.done();
}
