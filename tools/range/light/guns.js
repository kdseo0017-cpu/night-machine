// The bodies of the railguns and the light throwers that are on trial. For looking only: nothing in the game names them.
// Forward is +x, the top of the wall is y = 0. The camera stands almost straight above: what a gun is and how far it is
// charged must be read from its outline and from what slides, turns and closes, never from its height.
import { clamp01, lerp, Mesher, Rig, slots, smooth, soot, TAU, tone } from '../../../src/ui/look/models/kit/kit.js';

function paints() {
  const C = slots('flame');
  const { frame, metal, light, dark } = C;
  return {
    frame, metal, light, dark,
    skin: tone(frame, 1.35), roof: tone(frame, 1.75), edge: tone(metal, 1.2), pale: tone(light, 1.05), hole: tone(dark, 0.3), burnt: tone(soot, 1.3),
    copper: { ...tone(metal, 1), c: [0.36, 0.145, 0.055], r: 0.42, m: 0.45 }, can: { ...tone(metal, 1), c: [0.115, 0.135, 0.15], r: 0.4, m: 0.35 },
    clay: { ...tone(light, 1), c: [0.42, 0.39, 0.34], r: 0.8, m: 0 },
  };
}
/** Heat that shines by itself, one channel for each place of it. */
const hot = (ch, k = 1) => ({ c: [k, 0.2 * k, 0.03 * k], r: 0.6, m: 0, g: ch, t: 0 });
/** The light of an arc behind glass or in a slot. */
const arc = (ch, k = 1) => ({ c: [k, k, k], r: 0.4, m: 0, g: ch, t: 1 });

/** From the orange of glowing coal to white. */
const white = (r, k) => r.tint(1, 1, lerp(0.3, 0.93, k), lerp(0.06, 0.84, k));

const ring = (m, C, r) => m.lathe(0, 0, 0, [[r, 0], [r, 0.06, 1], [r - 0.03, 0.085, 1], [0, 0.085]], 28, C.metal, { paintFn: (i) => (i > 1 ? C.dark : C.metal) });
const bolts = (m, C, at, r = 0.026, y = 0) => { for (const [x, z] of at) m.cyl(x, y, z, r, 0.03, 6, C.edge, { bevel: 0.006 }); };
/** A deck of two by two tiles: over the wall and one tile inward, on two heavy brackets. Its middle is 0, the wall lies toward -z. */
function deck(m, C) {
  const e = 0.94, c = 0.24;
  m.prism([[-e + c, -e], [e - c, -e], [e, -e + c], [e, e - c], [e - c, e], [-e + c, e], [-e, e - c], [-e, -e + c]], 0, 0.12, C.skin, { top: C.roof, bevel: 0.035 });
  for (const s of [-1, 1]) {
    m.box(s * 0.66, -0.5, 0.72, 0.17, 1, 0.17, C.metal, { bevel: 0.02 });
    m.box(s * 0.66, -0.07, 0.3, 0.13, 0.14, 1.1, C.metal, { bevel: 0.02 });
  }
  bolts(m, C, [[-0.76, -0.6], [0.76, -0.6], [-0.76, 0.6], [0.76, 0.6], [-0.5, 0.84], [0.5, 0.84], [-0.5, -0.84], [0.5, -0.84]], 0.034, 0.13);
}

// ---- railgun 1: long rails. The shot throws the whole carriage back; it creeps forward again, and when it is home it fires.

export const LONG = { mouth: 1.4, up: 0.3, back: 0.52, clamps: [0.02, 0.36, 0.7, 1.04] };
export function buildLong() {
  const m = new Mesher(), C = paints();
  ring(m, C, 0.42);
  m.part('head', 0, 0, 0, () => {
    // the cradle: a flat trough that the carriage slides in; behind it one sees the bare slideway
    m.box(-0.3, 0.13, 0, 1.15, 0.09, 0.74, C.skin, { bevel: 0.025, top: C.frame });
    for (const s of [-1, 1]) {
      m.box(-0.28, 0.22, s * 0.31, 1.18, 0.12, 0.085, C.roof, { bevel: 0.02 });
      // the capacitors: thick cans in a row on either side
      for (let i = 0; i < 3; i++) {
        m.cyl(-0.68 + i * 0.27, 0.2, s * 0.475, 0.118, 0.3, 14, C.can, { bevel: 0.02, top: C.clay });
        m.cyl(-0.68 + i * 0.27, 0.365, s * 0.475, 0.04, 0.04, 8, C.copper, { bevel: 0.008 });
      }
      m.box(-0.41, 0.385, s * 0.475, 0.62, 0.028, 0.05, C.copper, { bevel: 0.006 });
    }
    m.box(-0.62, 0.178, 0, 0.44, 0.012, 0.44, C.edge, { bevel: 0 });
  });
  m.part('slide', 0, 0, 0, () => {
    // the breech, a heavy block with a wedge across it
    m.box(-0.36, 0.3, 0, 0.36, 0.27, 0.48, C.roof, { bevel: 0.045 });
    m.box(-0.36, 0.45, 0, 0.13, 0.05, 0.56, C.pale, { bevel: 0.015 });
    // two rails and nothing between them but black
    m.box(0.58, 0.235, 0, 1.6, 0.1, 0.13, C.hole, { bevel: 0 });
    for (const s of [-1, 1]) {
      m.box(0.61, 0.29, s * 0.135, 1.58, 0.22, 0.115, C.metal, { bevel: 0.022, top: C.edge });
      m.box(0.66, 0.33, s * 0.071, 1.46, 0.1, 0.016, hot(3), { bevel: 0 });
      m.box(0.66, 0.404, s * 0.09, 1.46, 0.006, 0.03, hot(3), { bevel: 0 });
      m.box(1.36, 0.3, s * 0.135, 0.1, 0.23, 0.13, C.burnt, { bevel: 0.015 });
    }
    // the clamps that hold them together against the push
    for (const x of LONG.clamps) {
      m.box(x, 0.3, 0, 0.12, 0.31, 0.5, C.skin, { bevel: 0.03, top: C.roof });
      for (const s of [-1, 1]) m.cyl(x, 0.46, s * 0.185, 0.034, 0.03, 6, C.pale, { bevel: 0.006 });
    }
  }, 'head');
  return new Rig('railLong', m, { cap: 4, glows: 3 });
}
/** back 0-1 = how far the shot has thrown it back; heat 0-1. */
export function poseLong(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim, -0.02 * s.kick).move('head', -Math.cos(s.aim) * 0.05 * s.kick, 0, -Math.sin(s.aim) * 0.05 * s.kick);
  r.move('slide', -LONG.back * s.back).glow(3, 2.6 * s.heat ** 2).done();
}

// ---- railgun 2: a flywheel and coils. The wheel spins up; the shot takes all of it at once and the wheel stands still.

export const WHEEL = { mouth: 1.62, up: 0.46, coils: [0.42, 0.72, 1.02, 1.32], wheel: -0.32 };
export function buildWheel() {
  const m = new Mesher(), C = paints();
  deck(m, C);
  m.lathe(0, 0.12, 0, [[0.86, 0], [0.86, 0.05, 1], [0.82, 0.07, 1], [0, 0.07]], 36, C.metal, { paintFn: (i) => (i > 1 ? C.frame : C.metal) });
  m.part('head', 0, 0, 0, () => {
    // the well of the wheel: a round wall, open to the sky
    m.lathe(WHEEL.wheel, 0.19, 0, [[0.62, 0], [0.62, 0.23, 1], [0.6, 0.255, 1], [0.545, 0.255, 1], [0.53, 0.23, 1], [0.53, 0.02, 1], [0, 0.02]], 36, C.skin, { paintFn: (i) => (i < 1 ? C.skin : i < 4 ? C.roof : C.hole) });
    // the brushes that take the current off the rim
    for (const a of [2.3, -2.3, 1.2, -1.2]) m.at(WHEEL.wheel + Math.cos(a) * 0.56, 0.46, Math.sin(a) * 0.56, -a, () => m.box(0, 0, 0, 0.2, 0.07, 0.15, C.copper, { bevel: 0.015 }));
    // the barrel in its bed
    m.box(0.72, 0.25, 0, 1.0, 0.13, 0.36, C.skin, { bevel: 0.025 });
    m.cyl(0.9, WHEEL.up, 0, 0.115, 1.42, 14, C.metal, { axis: 'x', bevel: 0.02, top: C.hole });
    m.cyl(1.57, WHEEL.up, 0, 0.15, 0.1, 14, C.burnt, { axis: 'x', bevel: 0.015, top: C.hole, capStart: true });
    WHEEL.coils.forEach((x, i) => {
      m.cyl(x, WHEEL.up, 0, 0.27, 0.15, 20, C.copper, { axis: 'x', bevel: 0.03, capStart: true });
      for (const d of [-0.095, 0.095]) m.cyl(x + d, WHEEL.up, 0, 0.3, 0.035, 20, C.dark, { axis: 'x', bevel: 0.008, capStart: true });
      m.cyl(x, WHEEL.up, 0, 0.276, 0.05, 20, hot(3 + i), { axis: 'x', bevel: 0 });
    });
    for (const s of [-1, 1]) m.box(0.12, 0.42, s * 0.2, 0.36, 0.06, 0.07, C.copper, { bevel: 0.01 });
  });
  m.part('wheel', WHEEL.wheel, 0, 0, () => {
    const x = WHEEL.wheel, y = 0.33;
    m.lathe(x, y - 0.06, 0, [[0.5, 0], [0.5, 0.1, 1], [0.48, 0.12, 1], [0.385, 0.12, 1], [0.37, 0.1, 1], [0.37, 0, 1]], 36, C.edge, { paintFn: (i) => (i === 2 ? C.pale : C.metal) });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.at(x + Math.cos(a) * 0.22, y, Math.sin(a) * 0.22, -a, () => m.box(0, 0, 0, 0.32, 0.07, 0.075, C.edge, { bevel: 0.012 })); }
    m.cyl(x, y + 0.01, 0, 0.11, 0.15, 14, C.pale, { bevel: 0.025 });
    // two of its spokes carry a weight: so one sees it turn
    for (const a of [0, (2 / 5) * TAU]) m.at(x + Math.cos(a) * 0.43, y + 0.07, Math.sin(a) * 0.43, -a, () => m.box(0, 0, 0, 0.08, 0.03, 0.16, C.copper, { bevel: 0.01 }));
  }, 'head');
  return new Rig('railWheel', m, { cap: 4, glows: 6 });
}
/** turn = how far the wheel has turned, twist = how the stopped wheel wrenches the body round, coils = four levels. */
export function poseWheel(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim + 0.09 * s.twist, 0).move('head', -Math.cos(s.aim) * 0.07 * s.kick, 0, -Math.sin(s.aim) * 0.07 * s.kick);
  r.turn('wheel', 0, -s.turn);
  for (let i = 0; i < 4; i++) r.glow(3 + i, s.coils[i]);
  r.done();
}

// ---- railgun 3: jaws. Two half blocks close from the sides on one slug; the shot throws them apart again.

export const JAWS = { mouth: 0.72, up: 0.24, open: 0.17 };
export function buildJaws() {
  const m = new Mesher(), C = paints();
  ring(m, C, 0.43);
  const half = (s) => {
    // a wedge of iron, thick behind and cut away in front
    m.prism([[-0.44, s * 0.012], [0.7, s * 0.012], [0.7, s * 0.12], [0.36, s * 0.285], [-0.3, s * 0.285], [-0.44, s * 0.2]], 0.1, 0.4, C.skin, { top: C.roof, bevel: 0.04 });
    m.box(0.12, 0.395, s * 0.028, 1.1, 0.035, 0.034, C.copper, { bevel: 0.006 });
    m.box(0.12, 0.39, s * 0.0085, 1.12, 0.05, 0.01, hot(3), { bevel: 0 });
    for (const x of [-0.24, 0.14]) m.box(x, 0.43, s * 0.165, 0.15, 0.06, 0.15, C.pale, { bevel: 0.02 });
    m.box(0.68, 0.24, s * 0.066, 0.07, 0.24, 0.1, C.burnt, { bevel: 0.012 });
  };
  m.part('head', 0, 0, 0, () => {
    m.box(-0.02, 0.105, 0, 0.94, 0.05, 0.36, C.hole, { bevel: 0 });
    // the two bars they ride on, and the cylinders at their ends
    for (const x of [-0.24, 0.14]) {
      m.cyl(x, 0.24, 0, 0.055, 1.02, 10, C.pale, { axis: 'z', bevel: 0.01, capStart: true });
      for (const s of [-1, 1]) m.cyl(x, 0.24, s * 0.49, 0.095, 0.09, 12, C.metal, { axis: 'z', bevel: 0.015, capStart: true });
    }
    m.box(-0.5, 0.21, 0, 0.12, 0.24, 0.3, C.metal, { bevel: 0.03 });
  });
  m.part('left', 0, 0, 0, () => half(-1), 'head');
  m.part('right', 0, 0, 0, () => half(1), 'head');
  return new Rig('railJaws', m, { cap: 4, glows: 3 });
}
/** open 0-1; heat 0-1. */
export function poseJaws(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim).move('head', -Math.cos(s.aim) * 0.12 * s.kick, 0, -Math.sin(s.aim) * 0.12 * s.kick);
  r.move('left', 0, 0, -JAWS.open * s.open).move('right', 0, 0, JAWS.open * s.open).glow(3, 5 * s.heat ** 2).done();
}

// ---- light 1: an arc light. A thick drum with an arc in it; its slots light up from the back to the front.

export const DRUM = { front: 0.74, up: 0.74, r: 0.6, slots: 5 };
export function buildDrum() {
  const m = new Mesher(), C = paints();
  deck(m, C);
  m.lathe(0, 0.12, 0, [[0.8, 0], [0.8, 0.06, 1], [0.76, 0.09, 1], [0, 0.09]], 36, C.metal, { paintFn: (i) => (i > 1 ? C.frame : C.metal) });
  m.part('head', 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      m.box(0, 0.45, s * 0.73, 0.4, 0.62, 0.15, C.skin, { bevel: 0.04, top: C.roof });
      m.cyl(0, DRUM.up, s * 0.76, 0.15, 0.17, 16, C.pale, { axis: 'z', bevel: 0.02, capStart: true });
    }
    const y = DRUM.up, r = DRUM.r;
    m.cyl(-0.05, y, 0, r - 0.035, 1.0, 30, C.hole, { axis: 'x', bevel: 0 });
    // ribs with slots between them: what burns inside is seen through the slots
    for (let i = 0; i <= DRUM.slots; i++) m.cyl(-0.5 + i * 0.19, y, 0, r, 0.125, 30, i === DRUM.slots ? C.edge : C.roof, { axis: 'x', bevel: 0.02, capStart: true });
    for (let i = 0; i < DRUM.slots; i++) m.cyl(-0.405 + i * 0.19, y, 0, r - 0.03, 0.055, 30, arc(3 + i), { axis: 'x', bevel: 0, cap: false });
    // a spine along the top, and the two ribs that carry it: the slots are short, like those of an engine
    m.box(-0.03, y + r - 0.015, 0, 1.0, 0.09, 0.3, C.skin, { bevel: 0.025, top: C.roof });
    for (const x of [-0.42, 0, 0.36]) m.cyl(x, y + r + 0.035, 0, 0.05, 0.03, 8, C.pale, { bevel: 0.008 });
    // the front: a thick hoop round the glass
    m.cyl(0.6, y, 0, r + 0.055, 0.17, 30, C.edge, { axis: 'x', bevel: 0.03, capStart: true, top: C.metal });
    m.cyl(0.69, y, 0, r - 0.05, 0.02, 30, arc(8), { axis: 'x', bevel: 0 });
    // the back runs together to where the rod goes in
    m.cyl(-0.68, y, 0, 0.27, 0.26, 24, C.skin, { axis: 'x', r2: r - 0.04, bevel: 0, capStart: true });
    m.box(-0.86, y, 0, 0.16, 0.3, 0.34, C.metal, { bevel: 0.03 });
  });
  m.part('rod', 0, 0, 0, () => {
    m.cyl(-1.12, DRUM.up, 0, 0.062, 0.62, 10, C.dark, { axis: 'x', bevel: 0.01, capStart: true });
    m.cyl(-1.4, DRUM.up, 0, 0.1, 0.09, 12, C.copper, { axis: 'x', bevel: 0.015, capStart: true });
  }, 'head');
  return new Rig('lightDrum', m, { cap: 2, glows: 8, tints: 2 });
}
/** fill = 0-1, how far it is charged; out = 0-1, how much light leaves the glass. */
export function poseDrum(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim, -s.tip).move('rod', 0.42 * s.fill);
  for (let i = 0; i < DRUM.slots; i++) {
    const k = clamp01(s.fill * DRUM.slots - i);
    r.glow(3 + i, 0.015 + (0.4 + 0.9 * s.fill ** 8) * k * k * s.live + 1.7 * s.out);
  }
  // like coal at first; only just before it fires does it turn white
  white(r, Math.max(s.fill ** 14, s.out));
  r.glow(8, 0.05 + 1.2 * s.fill ** 3 * s.live + 16 * s.out).done();
}

// ---- light 2: the generator itself. Blades close over its fire like the shutter of a camera, until all of it leaves through one slit.

export const IRIS = { r: 1.12, up: 1.5, blades: 8, front: 1.3 };
export function buildIris() {
  const m = new Mesher(), C = paints(), { r, blades } = IRIS;
  // a hoop on four legs round the generator
  m.lathe(0, 0, 0, [[r, 0], [r, 0.16, 1], [r - 0.03, 0.19, 1], [r - 0.24, 0.19, 1], [r - 0.26, 0.16, 1], [r - 0.26, 0, 1], [r, 0]], 48, C.skin, { paintFn: (i) => (i === 2 ? C.roof : C.skin) });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; m.box(Math.cos(a) * (r - 0.16), -0.75, Math.sin(a) * (r - 0.16), 0.17, 1.5, 0.17, C.metal, { bevel: 0.02 }); }
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU, px = Math.cos(a) * (r - 0.13), pz = Math.sin(a) * (r - 0.13), y = 0.205 + i * 0.011;
    m.part(`blade${i}`, px, 0, pz, () => {
      // a sickle that lies along the hoop when it is open; it turns about one of its ends
      const R0 = r - 0.36, R1 = r - 0.02, n = 9, wide = 1.5, P = i % 2 ? C.skin : C.roof;
      const at = (R, k) => { const b = a - 0.08 + (k / n) * wide; return [Math.cos(b) * R, y, Math.sin(b) * R]; };
      for (let k = 0; k < n; k++) {
        const thin = (q) => lerp(R0, R0 + 0.05, q / n);
        const A = at(R1, k), B = at(R1, k + 1), D = at(thin(k), k), E = at(thin(k + 1), k + 1);
        m.quad(A, D, E, B, [0, 1, 0], P);
        const drop = (p) => [p[0], y - 0.03, p[2]], b = a + ((k + 0.5) / n) * wide;
        m.quad(drop(A), A, B, drop(B), [Math.cos(b), 0, Math.sin(b)], C.pale);
        m.quad(drop(E), E, D, drop(D), [-Math.cos(b), 0, -Math.sin(b)], C.pale);
      }
      m.cyl(px, y, pz, 0.075, 0.07, 10, C.pale, { bevel: 0.012 });
    });
  }
  m.part('cowl', 0, 0, 0, () => {
    // the slit: a hood on the hoop, with three bars across that cut the light into four
    for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.42, () => m.box(r + 0.1, 0.1, 0, 0.42, 0.36, 0.14, C.skin, { bevel: 0.03, top: C.roof }));
    m.box(r + 0.06, 0.3, 0, 0.3, 0.09, 1.12, C.roof, { bevel: 0.03 });
    m.box(r + 0.02, 0.1, 0, 0.05, 0.22, 0.98, arc(3), { bevel: 0 });
    for (const z of [-0.25, 0, 0.25]) m.box(r + 0.16, 0.08, z, 0.2, 0.3, 0.07, C.metal, { bevel: 0.015 });
  });
  m.part('cowl2', 0, 0, 0, () => {
    for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.42, () => m.box(-r - 0.1, 0.1, 0, 0.42, 0.36, 0.14, C.skin, { bevel: 0.03, top: C.roof }));
    m.box(-r - 0.06, 0.3, 0, 0.3, 0.09, 1.12, C.roof, { bevel: 0.03 });
    m.box(-r - 0.02, 0.1, 0, 0.05, 0.22, 0.98, arc(3), { bevel: 0 });
    for (const z of [-0.25, 0, 0.25]) m.box(-r - 0.16, 0.08, z, 0.2, 0.3, 0.07, C.metal, { bevel: 0.015 });
  });
  return new Rig('lightIris', m, { cap: 1, glows: 3, tints: 2 });
}
/** shut = 0-1: the blades close one after another; out = 0-1, how much light leaves the slit. */
export function poseIris(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  for (let i = 0; i < IRIS.blades; i++) r.turn(`blade${i}`, 0, -0.95 * smooth(clamp01(s.shut * IRIS.blades - i)));
  r.turn('cowl', 0, -s.aim).turn('cowl2', 0, -s.aim).show('cowl2', s.two);
  white(r, Math.max(s.shut, s.out));
  r.glow(3, 0.03 + 0.7 * s.shut ** 3 * s.live + 14 * s.out).done();
}

// ---- light 3: a kettle. An arc furnace with twelve ports in a ring; they light up one after another like the hours of a clock.

export const POT = { front: 0.98, up: 0.42, ports: 12 };
export function buildPot() {
  const m = new Mesher(), C = paints();
  deck(m, C);
  m.lathe(0, 0.12, 0, [[0.86, 0], [0.86, 0.06, 1], [0.82, 0.09, 1], [0, 0.09]], 40, C.metal, { paintFn: (i) => (i > 1 ? C.frame : C.metal) });
  m.part('head', 0, 0, 0, () => {
    // the belly and its lid, low and very broad
    m.lathe(-0.08, 0.2, 0, [[0.7, 0], [0.76, 0.12], [0.76, 0.34, 1], [0.72, 0.4, 1], [0.42, 0.52, 1], [0.38, 0.55, 1], [0, 0.6]], 40, C.skin, { paintFn: (i) => (i < 2 ? C.skin : i === 2 ? C.edge : i === 3 ? C.roof : i === 4 ? C.edge : C.skin) });
    for (let i = 0; i < POT.ports; i++) {
      const a = Math.PI + ((i + 0.5) / POT.ports) * TAU, x = -0.08 + Math.cos(a) * 0.575, z = Math.sin(a) * 0.575;
      m.at(x, 0.655, z, -a, () => { m.box(0, 0.012, 0, 0.17, 0.05, 0.17, C.metal, { bevel: 0.012 }); m.box(0, 0.032, 0, 0.115, 0.02, 0.115, arc(3 + i), { bevel: 0 }); }, 0, -0.3);
    }
    // three carbon rods through the lid, with their clamps
    for (let i = 0; i < 3; i++) {
      const a = Math.PI + (i - 1) * (TAU / 3), x = -0.08 + Math.cos(a) * 0.2, z = Math.sin(a) * 0.2;
      m.cyl(x, 0.92, z, 0.075, 0.42, 14, C.dark, { bevel: 0.012, top: C.hole });
      m.cyl(x, 0.86, z, 0.115, 0.09, 14, C.copper, { bevel: 0.015 });
      m.tube([[x, 0.88, z, 0.04], [x + Math.cos(a) * 0.3, 0.92, z + Math.sin(a) * 0.3, 0.04], [x + Math.cos(a) * 0.62, 0.55, z + Math.sin(a) * 0.62, 0.04]], 7, C.dark);
    }
    // the spout: a broad low slot of thick iron
    for (const s of [-1, 1]) m.box(0.8, POT.up, s * 0.27, 0.52, 0.34, 0.15, C.skin, { bevel: 0.03, top: C.roof });
    m.box(0.76, 0.56, 0, 0.42, 0.1, 0.46, C.roof, { bevel: 0.025 });
    m.box(0.78, POT.up - 0.05, 0, 0.4, 0.16, 0.4, arc(15), { bevel: 0 });
    for (const z of [-0.27, 0.27]) for (const x of [0.66, 0.92]) m.cyl(x, 0.6, z, 0.035, 0.03, 6, C.pale, { bevel: 0.006 });
  });
  return new Rig('lightPot', m, { cap: 2, glows: 15, tints: 2 });
}
export function posePot(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z, scale: s.scale });
  r.turn('head', 0, -s.aim);
  for (let i = 0; i < POT.ports; i++) { const k = clamp01(s.fill * POT.ports - i); r.glow(3 + i, 0.015 + (0.45 + 1.0 * s.fill ** 8) * k * s.live + 1.7 * s.out); }
  white(r, Math.max(s.fill ** 14, s.out));
  r.glow(15, 0.04 + 0.9 * s.fill ** 3 * s.live + 14 * s.out).done();
}

// ---- light 4: a dish. The arc burns in the open between two horns, in front of a great hollow mirror of iron plates.

export const DISH = { front: 0.42, up: 0.62, gap: 0.5 };
export function buildDish() {
  const m = new Mesher(), C = paints();
  deck(m, C);
  m.lathe(0, 0.12, 0, [[0.74, 0], [0.74, 0.06, 1], [0.7, 0.09, 1], [0, 0.09]], 36, C.metal, { paintFn: (i) => (i > 1 ? C.frame : C.metal) });
  m.part('head', 0, 0, 0, () => {
    // the mirror from above: a crescent of seven thick plates; its hollow side takes the light of the arc
    const n = 7, R = 0.9, cx = 0.28;
    for (let i = 0; i < n; i++) {
      const a = Math.PI + ((i - (n - 1) / 2) / n) * 2.5, x = cx + Math.cos(a) * R, z = Math.sin(a) * R;
      m.at(x, 0.62, z, -a, () => {
        m.box(0.05, 0, 0, 0.11, 0.92, 0.33, C.skin, { bevel: 0.03, top: C.roof });
        m.box(-0.012, 0.0, 0, 0.02, 0.8, 0.27, arc(3), { bevel: 0 });
        m.box(0.15, -0.08, 0, 0.12, 0.6, 0.09, C.metal, { bevel: 0.02 });
      });
    }
    m.box(-0.38, 0.26, 0, 0.62, 0.12, 0.5, C.metal, { bevel: 0.03 });
    m.box(0.2, 0.25, 0, 0.5, 0.1, 1.5, C.skin, { bevel: 0.03, top: C.frame });
    for (const s of [-1, 1]) m.box(0.2, 0.44, s * 0.76, 0.3, 0.36, 0.2, C.roof, { bevel: 0.035 });
  });
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    // a horn of carbon in a copper shoe; its tip glows
    m.cyl(0.2, DISH.up, s * 0.47, 0.085, 0.72, 14, C.dark, { axis: 'z', bevel: 0.015, capStart: true });
    m.cyl(0.2, DISH.up, s * 0.135, 0.09, 0.09, 14, arc(4), { axis: 'z', bevel: 0.015, capStart: true });
    m.cyl(0.2, DISH.up, s * 0.72, 0.14, 0.2, 16, C.copper, { axis: 'z', bevel: 0.02, capStart: true });
    m.cyl(0.2, DISH.up, s * 0.9, 0.09, 0.14, 12, C.metal, { axis: 'z', bevel: 0.015, capStart: true });
  }, 'head');
  return new Rig('lightDish', m, { cap: 2, glows: 4, tints: 2 });
}
export function poseDish(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z, scale: s.scale });
  const apart = DISH.gap * (1 - smooth(s.fill));
  r.turn('head', 0, -s.aim).move('left', 0, 0, -apart).move('right', 0, 0, apart);
  white(r, Math.max(s.fill ** 1.5, s.out));
  r.glow(3, 0.02 + 0.6 * s.fill ** 2.5 * s.live + 4 * s.out).glow(4, 0.05 + 4 * s.fill * s.live + 8 * s.out).done();
}

// ---- what feeds it: a bank of capacitors, and thick lines on the floor like the game's own. Only their end at the gun's foot shines.

export function buildFeed() {
  const m = new Mesher(), C = paints();
  // the bank, two tiles by one; its middle is 0
  m.box(0, 0.06, 0, 1.86, 0.12, 0.84, C.metal, { bevel: 0.03 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const x = -0.66 + i * 0.44, z = s * 0.2;
    m.cyl(x, 0.42, z, 0.185, 0.62, 18, C.can, { bevel: 0.03, top: C.clay });
    m.cyl(x, 0.76, z, 0.06, 0.07, 10, C.copper, { bevel: 0.012 });
  }
  for (const s of [-1, 1]) m.box(0, 0.805, s * 0.2, 1.5, 0.035, 0.075, C.copper, { bevel: 0.008 });
  m.box(-0.84, 0.5, 0, 0.09, 0.72, 0.7, C.skin, { bevel: 0.02, top: C.roof });
  return new Rig('lightBank', m, { cap: 2, glows: 3 });
}
/** Lines along `runs` = [[x, z], ...] each; the last tile of each glows on its channel 3. */
export function buildLines(runs) {
  const m = new Mesher(), C = paints();
  for (const run of runs) for (let i = 1; i < run.length; i++) {
    const [ax, az] = run[i - 1], [bx, bz] = run[i], long = Math.hypot(bx - ax, bz - az), last = i === run.length - 1;
    m.at((ax + bx) / 2, 0.004, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), () => {
      m.box(0, 0.01, 0, long + 0.1, 0.02, 0.42, C.hole, { bevel: 0 });
      for (const s of [-1, 1]) {
        m.box(0, 0.03, s * 0.095, long + 0.08, 0.05, 0.11, C.dark, { bevel: 0.012 });
        m.box(0, 0.056, s * 0.095, long + 0.06, 0.006, 0.055, arc(4, 0.08), { bevel: 0 });
        if (last) m.box(long / 2 - 0.28, 0.062, s * 0.095, 0.56, 0.008, 0.05, arc(3), { bevel: 0 });
      }
      for (let d = 0.24; d < long - 0.1; d += 0.5) m.box(d - long / 2, 0.05, 0, 0.13, 0.05, 0.46, C.metal, { bevel: 0.012 });
    });
  }
  return new Rig('lightLines', m, { cap: 1, glows: 4, tints: 2 });
}
/** glow = the foot of the lines; heat = 0-1, how hot the whole of them is. */
export function poseFeed(o, s) {
  const r = o.put({ x: s.x, y: 0, z: s.z, yaw: s.yaw });
  if (s.heat !== undefined) heatTint(r, Math.max(0.5, s.heat)).glow(4, 10 * s.heat ** 2.2);
  r.glow(3, s.glow || 0).done();
}

// ---- the great gun, three by three tiles. An arc column in coils lies between two half shells of thick iron. Charging, the shells
// draw apart and the coils heat from the back to the front, dark red to white; the shot drives all of it back on its rails.

export const GREAT = { front: 1.4, up: 0.66, coils: 8 };
/** Iron that heats: dark red, orange, white. */
const heatTint = (r, k) => (k < 0.5 ? r.tint(1, 1, lerp(0.07, 0.3, k * 2), lerp(0.008, 0.05, k * 2)) : r.tint(1, 1, lerp(0.3, 0.93, k * 2 - 1), lerp(0.05, 0.84, k * 2 - 1)));
export function buildGreat() {
  const m = new Mesher(), C = paints();
  const e = 1.44, c = 0.42, up = GREAT.up;
  m.prism([[-e + c, -e], [e - c, -e], [e, -e + c], [e, e - c], [e - c, e], [-e + c, e], [-e, e - c], [-e, -e + c]], 0, 0.14, C.skin, { top: C.roof, bevel: 0.04 });
  for (const s of [-1, 1]) for (const z of [0.3, 1.2]) m.box(s * 1.12, -0.5, z, 0.22, 1, 0.22, C.metal, { bevel: 0.025 });
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; m.cyl(Math.cos(a) * 1.37, 0.15, Math.sin(a) * 1.37, 0.045, 0.04, 6, C.edge, { bevel: 0.008 }); }
  m.lathe(0, 0.14, 0, [[1.28, 0], [1.28, 0.06, 1], [1.22, 0.1, 1], [0, 0.1]], 44, C.metal, { paintFn: (i) => (i > 1 ? C.dark : C.metal) });
  m.part('head', 0, 0, 0, () => {
    // the slideway it is driven back on
    for (const s of [-1, 1]) {
      m.box(-0.12, 0.29, s * 0.8, 2.36, 0.12, 0.2, C.metal, { bevel: 0.025, top: C.edge });
      m.cyl(-0.95, 0.4, s * 0.47, 0.055, 0.7, 12, C.pale, { axis: 'x', bevel: 0.008 });
    }
    m.box(-1.28, 0.36, 0, 0.16, 0.26, 1.9, C.skin, { bevel: 0.035, top: C.roof });
    m.box(1.0, 0.28, 0, 0.16, 0.12, 1.5, C.skin, { bevel: 0.03, top: C.roof });
  });
  m.part('gun', 0, 0, 0, () => {
    m.box(0, 0.4, 0, 1.96, 0.12, 1.24, C.skin, { bevel: 0.03, top: C.frame });
    for (const s of [-1, 1]) for (const x of [-0.72, 0.78]) m.box(x, 0.38, s * 0.8, 0.42, 0.14, 0.3, C.roof, { bevel: 0.03 });
    m.cyl(0, up, 0, 0.3, 1.95, 24, C.hole, { axis: 'x', bevel: 0 });
    for (let i = 0; i < GREAT.coils; i++) m.cyl(-0.76 + i * 0.215, up, 0, 0.365, 0.12, 28, arc(3 + i), { axis: 'x', bevel: 0.02, capStart: true });
    for (let i = 0; i <= GREAT.coils; i++) m.cyl(-0.868 + i * 0.215, up, 0, 0.395, 0.07, 28, C.dark, { axis: 'x', bevel: 0.012, capStart: true });
    // the breech, where the copper goes in
    m.box(-1.02, up - 0.04, 0, 0.26, 0.72, 1.02, C.skin, { bevel: 0.045, top: C.roof });
    for (const s of [-1, 1]) {
      m.box(-1.02, up + 0.36, s * 0.27, 0.2, 0.09, 0.2, C.copper, { bevel: 0.015 });
      m.tube([[-1.02, up + 0.4, s * 0.27, 0.05], [-1.2, up + 0.34, s * 0.42, 0.05], [-1.22, 0.3, s * 0.62, 0.05]], 8, C.dark);
    }
    // the mouth: a hoop as thick as an arm round a lens
    m.cyl(1.1, up, 0, 0.62, 0.26, 36, C.edge, { axis: 'x', bevel: 0.045, capStart: true, top: C.metal });
    m.cyl(1.28, up, 0, 0.52, 0.12, 36, C.metal, { axis: 'x', bevel: 0.03, top: C.dark });
    m.cyl(1.35, up, 0, 0.44, 0.02, 32, arc(11), { axis: 'x', bevel: 0 });
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.18 + i * 0.16); m.cyl(1.1, up + Math.sin(a) * 0.61, Math.cos(a) * 0.61, 0.045, 0.3, 6, C.pale, { axis: 'x', bevel: 0.01, capStart: true }); }
  }, 'head');
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    // a half shell: roof, shoulder and flank, held by three straps
    m.box(0, up + 0.47, s * 0.2, 1.72, 0.1, 0.4, C.skin, { bevel: 0.03, top: C.roof });
    m.at(0, up + 0.36, s * 0.47, 0, () => m.box(0, 0, 0, 1.72, 0.1, 0.32, C.skin, { bevel: 0.03, top: C.roof }), 0, 0);
    m.box(0, up + 0.05, s * 0.6, 1.72, 0.62, 0.1, C.skin, { bevel: 0.03, top: C.edge });
    m.box(0, up + 0.08, s * 0.542, 1.6, 0.42, 0.016, arc(12), { bevel: 0 });
    m.box(0, up + 0.45, s * 0.012, 1.6, 0.07, 0.016, arc(12), { bevel: 0 });
    for (const x of [-0.62, 0, 0.62]) {
      m.box(x, up + 0.53, s * 0.22, 0.15, 0.05, 0.38, C.metal, { bevel: 0.015 });
      m.box(x, up + 0.42, s * 0.52, 0.15, 0.05, 0.26, C.metal, { bevel: 0.015 });
      m.cyl(x, up + 0.555, s * 0.31, 0.04, 0.03, 6, C.edge, { bevel: 0.008 });
    }
  }, 'gun');
  return new Rig('lightGreat', m, { cap: 2, glows: 12, tints: 2 });
}
/** open, heat, out = 0-1; kick = tiles it stands back; live = how it flickers, near 1. */
export function poseGreat(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim).move('gun', -s.kick).move('left', 0, 0, -0.4 * s.open).move('right', 0, 0, 0.4 * s.open);
  for (let i = 0; i < GREAT.coils; i++) {
    const k = clamp01(s.heat * 1.5 - (i / GREAT.coils) * 0.5);
    r.glow(3 + i, 0.01 + (0.6 * k ** 1.2 + 0.8 * k ** 7) * s.live + 0.9 * s.out);
  }
  heatTint(r, Math.max(s.heat ** 1.5, s.out));
  r.glow(11, 0.02 + 0.8 * s.heat ** 5 * s.live + 15 * s.out).glow(12, 0.3 * s.heat ** 1.5 * s.live + 0.7 * s.out).done();
}

// ---- the sky gun, three by three tiles: a deep shaft that looks straight up, shut by two plates of heavy steel on rails, like
// the port of a ship's gun. Under them coils sit at three depths behind their clamps. Coolant comes in on one side, power on the other.

export const SKY = { up: 0.5, vent: [-1.12, 1.17] };
export function buildSky() {
  const m = new Mesher(), C = paints();
  const worn = tone(C.edge, 1.15), old = tone(C.skin, 0.82), oily = tone(C.dark, 1.6);
  // the bed: four slabs round a square hole, not all of one casting
  m.box(-0.1, 0.09, -1.13, 2.66, 0.18, 0.66, C.skin, { bevel: 0.035, top: C.frame });
  m.box(0.06, 0.08, 1.13, 2.78, 0.16, 0.66, old, { bevel: 0.035, top: C.skin });
  for (const s of [-1, 1]) m.box(s * 1.13, 0.085, 0, 0.66, 0.17, 1.66, s < 0 ? old : C.skin, { bevel: 0.03, top: C.frame });
  m.box(1.36, 0.06, -1.3, 0.2, 0.12, 0.3, C.metal, { bevel: 0.02 });
  for (const s of [-1, 1]) for (const z of [-1.1, 1.1]) m.box(s * 1.1, -0.5, z, 0.26, 1, 0.26, C.metal, { bevel: 0.025 });
  // the rails, worn bright where the plates run
  for (const s of [-1, 1]) {
    m.box(0, 0.21, s * 0.885, 2.88, 0.1, 0.13, C.dark, { bevel: 0.015 });
    m.box(0, 0.27, s * 0.885, 2.84, 0.03, 0.05, worn, { bevel: 0.008 });
    for (const x of [-1.38, -0.62, 0.7, 1.38]) m.box(x, 0.2, s * 0.885, 0.1, 0.13, 0.2, C.metal, { bevel: 0.015 });
  }
  m.part('well', 0, 0, 0, () => {
    // the collar, then a shaft that steps down into the dark
    m.lathe(0, 0, 0, [[1.16, 0.15], [1.16, 0.19, 1], [0.8, 0.19, 1], [0.77, 0.16, 1], [0.76, -0.12, 1], [0.6, -0.14, 1], [0.59, -0.42, 1], [0.44, -0.44, 1], [0.43, -0.8, 1], [0, -0.8]], 44, C.hole, { paintFn: (i) => (i < 2 ? C.metal : i === 2 ? C.edge : i === 4 || i === 6 ? oily : C.hole) });
    const coil = (r, y, t, P) => m.tube(Array.from({ length: 37 }, (_, k) => { const a = (k / 36) * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r, t]; }), 8, P);
    coil(0.685, -0.04, 0.05, hot(3)); coil(0.525, -0.33, 0.045, hot(4)); coil(0.375, -0.66, 0.05, arc(5));
    m.cyl(0, -0.8, 0, 0.31, 0.05, 28, arc(11), { bevel: 0 });
    // iron clamps over the coils, set where there was room for them
    for (const [a, r0, r1, y, w] of [[0.35, 0.56, 0.83, 0.05, 0.17], [1.75, 0.56, 0.83, 0.05, 0.13], [2.9, 0.5, 0.83, 0.05, 0.2], [4.3, 0.56, 0.83, 0.05, 0.13], [5.35, 0.54, 0.83, 0.05, 0.15], [1.1, 0.4, 0.62, -0.25, 0.13], [3.5, 0.42, 0.62, -0.25, 0.16], [5.0, 0.4, 0.62, -0.25, 0.12]]) m.at(0, 0, 0, -a, () => {
      m.box((r0 + r1) / 2, y, 0, r1 - r0, 0.09, w, C.metal, { bevel: 0.015, top: C.dark });
      m.cyl(r1 - 0.06, y + 0.045, 0, 0.025, 0.025, 6, C.edge, { bevel: 0.006 });
    });
  });
  // the plates: the larger one laps over the other; ribs, bolts, a bare bright lip where they meet
  m.part('left', 0, 0, 0, () => {
    m.box(-0.36, 0.38, 0, 0.8, 0.2, 1.72, C.skin, { bevel: 0.045, top: C.roof });
    m.box(0.015, 0.43, 0, 0.09, 0.1, 1.6, worn, { bevel: 0.02 });
    for (const z of [-0.6, -0.08, 0.5]) m.box(-0.4, 0.5, z, 0.62, 0.08, 0.11, C.skin, { bevel: 0.025, top: C.edge });
    m.box(-0.66, 0.51, 0.22, 0.14, 0.1, 0.3, C.dark, { bevel: 0.02 });
    for (const [x, z] of [[-0.7, -0.76], [-0.42, -0.76], [-0.14, -0.76], [-0.7, 0.76], [-0.42, 0.76], [-0.14, 0.76], [-0.1, -0.34], [-0.1, 0.22]]) m.cyl(x, 0.48, z, 0.034, 0.03, 6, C.edge, { bevel: 0.008 });
  });
  m.part('right', 0, 0, 0, () => {
    m.box(0.4, 0.35, -0.03, 0.74, 0.16, 1.62, old, { bevel: 0.04, top: C.skin });
    m.box(0.05, 0.37, -0.03, 0.06, 0.09, 1.5, C.edge, { bevel: 0.015 });
    m.box(0.44, 0.45, -0.42, 0.5, 0.06, 0.1, C.metal, { bevel: 0.02 });
    m.box(0.44, 0.45, 0.4, 0.5, 0.06, 0.1, C.metal, { bevel: 0.02 });
    m.box(0.52, 0.45, 0, 0.26, 0.05, 0.4, C.dark, { bevel: 0.015, top: C.frame });
    for (const [x, z] of [[0.68, -0.72], [0.38, -0.72], [0.14, -0.72], [0.68, 0.66], [0.38, 0.66], [0.14, 0.66]]) m.cyl(x, 0.43, z, 0.03, 0.03, 6, C.pale, { bevel: 0.008 });
  });
  // north: coolant. Two pipes, a flange, an elbow down into the bed, and the pump that drives it
  for (const [z, r, x1] of [[-1.1, 0.075, 0.42], [-1.29, 0.06, 0.62]]) m.tube([[-1.32, 0.2, z, r], [-1.2, 0.3, z, r], [x1 - 0.12, 0.3, z, r], [x1, 0.24, z, r], [x1 + 0.03, 0.12, z, r]], 10, r > 0.07 ? C.can : C.pale);
  m.cyl(-0.42, 0.3, -1.1, 0.115, 0.06, 14, C.metal, { axis: 'x', bevel: 0.012 });
  m.cyl(0.08, 0.3, -1.29, 0.095, 0.05, 14, C.edge, { axis: 'x', bevel: 0.012 });
  m.cyl(0.98, 0.17, -1.16, 0.235, 0.24, 24, C.can, { bevel: 0.04, top: C.metal });
  m.cyl(0.98, 0.41, -1.16, 0.12, 0.07, 16, C.dark, { bevel: 0.015 });
  m.box(0.72, 0.24, -1.13, 0.2, 0.12, 0.14, C.metal, { bevel: 0.02 });
  // south: power. Three thick cables from the lugs, clamped down, into the shaft; copper only at their ends
  for (const [i, z] of [[0, 1.02], [1, 1.16], [2, 1.3]]) {
    m.tube([[1.42, 0.24, z, 0.055], [1.1, 0.25, z, 0.055], [0.62 - i * 0.14, 0.24, z - 0.01, 0.055], [0.34 - i * 0.2, 0.22, 1.1, 0.055], [0.2 - i * 0.22, 0.17, 0.93, 0.055]], 9, C.dark);
    m.box(1.36, 0.25, z, 0.14, 0.1, 0.1, C.copper, { bevel: 0.015 });
  }
  m.box(0.86, 0.29, 1.16, 0.1, 0.07, 0.46, C.metal, { bevel: 0.015, top: C.edge });
  // the vent in the corner: a box with slats
  m.box(-1.12, 0.26, 1.17, 0.56, 0.22, 0.46, C.skin, { bevel: 0.03, top: C.dark });
  for (let i = 0; i < 4; i++) m.at(-1.31 + i * 0.13, 0.385, 1.17, 0, () => m.box(0, 0, 0, 0.09, 0.03, 0.36, C.edge, { bevel: 0.006 }));
  m.box(-0.62, 0.23, 1.2, 0.3, 0.14, 0.3, C.metal, { bevel: 0.025, top: C.frame });
  return new Rig('lightSky', m, { cap: 1, glows: 12, tints: 2 });
}
/** open, heat, out = 0-1; kick = how hard it is pressed down; live = how it flickers, near 1. */
export function poseSky(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  // the larger plate goes first, the other a little behind it
  r.move('well', 0, -0.06 * s.kick, 0).move('left', -0.7 * smooth(clamp01(s.open * 1.25)) - 0.03 * s.kick, 0, 0).move('right', 0.68 * smooth(clamp01(s.open * 1.25 - 0.25)) + 0.03 * s.kick, 0, 0);
  const k = (i) => clamp01(s.heat * 1.6 - i * 0.25);
  r.glow(3, 0.01 + 0.34 * k(2) ** 1.5 * s.live + 0.5 * s.out).glow(4, 0.01 + 0.75 * k(1) ** 1.4 * s.live + s.out).glow(5, 0.01 + 1.1 * k(0) ** 1.4 * s.live + 2 * s.out);
  heatTint(r, Math.max(s.heat ** 1.5, s.out));
  r.glow(11, 0.01 + 1.3 * s.heat ** 3 * s.live + 15 * s.out).done();
}

// ---- the prism: the lens of a lighthouse in an iron cage on an iron post, one tile on top of a wall. It turns by itself and bends the beam down over the wall.

export const PRISM = { up: 1.27, front: 0.4 };
export function buildPrism() {
  const m = new Mesher(), C = paints();
  const glass = (ch) => ({ c: [0.5, 0.56, 0.55], r: 0.12, m: 0, g: ch, t: 1 });
  m.box(0, 0.05, 0, 0.94, 0.1, 0.94, C.metal, { bevel: 0.025, top: C.roof });
  const leg = (h) => 0.38 - 0.16 * (h / 0.95);
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  corners.forEach(([sx, sz], i) => {
    m.tube([[sx * 0.38, 0.08, sz * 0.38, 0.05], [sx * 0.22, 0.95, sz * 0.22, 0.042]], 6, C.skin);
    const [tx, tz] = corners[(i + 1) % 4];
    for (let k = 0; k < 2; k++) {
      const a = 0.1 + k * 0.41, b = a + 0.41, [p, q] = k % 2 ? [[tx, tz], [sx, sz]] : [[sx, sz], [tx, tz]];
      m.tube([[p[0] * leg(a), a, p[1] * leg(a), 0.02], [q[0] * leg(b), b, q[1] * leg(b), 0.02]], 5, C.metal);
      m.tube([[sx * leg(b), b, sz * leg(b), 0.018], [tx * leg(b), b, tz * leg(b), 0.018]], 5, C.metal);
    }
  });
  m.cyl(0, 0.5, 0, 0.12, 0.9, 16, C.skin, { bevel: 0.01 });
  m.lathe(0, 0.91, 0, [[0.44, 0], [0.44, 0.05, 1], [0.4, 0.07, 1], [0, 0.07]], 28, C.metal, { paintFn: (i) => (i > 1 ? C.dark : C.metal) });
  m.part('head', 0, 0, 0, () => {
    // rings of ground glass, one over the other, as thick as a hand
    [0.21, 0.27, 0.3, 0.27, 0.21].forEach((r, i) => m.cyl(0, 1.03 + i * 0.115, 0, r, 0.095, 26, glass(3), { bevel: 0.03 }));
    m.cyl(0, 1.57, 0, 0.12, 0.05, 18, glass(3), { bevel: 0.02 });
    // the bull's eye, toward the enemy
    for (const [r, x] of [[0.23, 0.27], [0.16, 0.31], [0.08, 0.35]]) m.cyl(x, PRISM.up, 0, r, 0.05, 24, glass(4), { axis: 'x', bevel: 0.018 });
    m.cyl(0.24, PRISM.up, 0, 0.27, 0.06, 24, C.edge, { axis: 'x', bevel: 0.015 });
    // the cage
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * TAU, x = Math.cos(a), z = Math.sin(a);
      m.tube([[x * 0.4, 0.98, z * 0.4, 0.024], [x * 0.42, 1.33, z * 0.42, 0.024], [x * 0.34, 1.61, z * 0.34, 0.024], [x * 0.07, 1.71, z * 0.07, 0.024]], 6, C.skin);
    }
    const hoop = []; for (let i = 0; i <= 24; i++) hoop.push([Math.cos((i / 24) * TAU) * 0.42, 1.33, Math.sin((i / 24) * TAU) * 0.42, 0.026]);
    m.tube(hoop, 6, C.edge, { cap: false });
    m.cyl(0, 1.72, 0, 0.09, 0.05, 14, C.metal, { bevel: 0.015 });
  });
  return new Rig('lightPrism', m, { cap: 1, glows: 4, tints: 2 });
}
export function posePrism(o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z });
  r.turn('head', 0, -s.aim).tint(1, 1, 0.98, 0.94).glow(3, 0.02 + 1.6 * s.out).glow(4, 0.02 + 9 * s.out).done();
}
