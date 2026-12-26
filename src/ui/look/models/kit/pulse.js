// The pulse emitter (tools/range/packs/pulse.ts), on trial, 1 x 1 on a wall: two tall eight-sided panels of iron on either side of a
// narrow post, their faces a coarse honeycomb of dark bronze, after acoustic hailers (references of the director, 2026-12-26). The panels
// lean back, so that their faces are seen from above and still look at the enemy. Forward is +x. The post turns on its foot; the socket for
// the discharge chip is part of the foot and always lies toward the inside of the base, where an otter gets at it.
//   state: { x, y, z, out: the way outward, aim, lit: [middle, between, rim] 0..1 of the honeycomb, hot: 0 violet .. 1 blue-white,
//            chip: 0 none .. 1 pushed home, charge: 0..1 its light, kick: 0..1 how far the panels are thrown back, lamp: 0..1 }
import { clamp01, Mesher, own, Rig, slots, tone } from './kit.js';

const LEAN = (43 * Math.PI) / 180; // of the panels, back from upright
const AT = [0.05, 0.45, 0.287]; // the middle of a panel's face
const HALF = [0.385, 0.18]; // of a panel: along its slope, across
const CUT = 0.095; // its cut corners
const RIM = 0.034;
const CELL = 0.055, LONG = 1.35; // a cell, and how much longer it is along the slope: from above it looks regular
/** What the effects know of the body, in tiles: the middle between both faces, and the socket behind it, all from the middle of the tile; the foot of the post. */
export const PLAN = { ahead: AT[0] + 0.04, up: AT[1] + 0.04, side: AT[2], socket: { back: 0.385, up: 0.17 } };

function colours() {
  const C = slots('turret');
  return {
    skin: own('#41463e', 0.72, 0.25), edge: own('#646a5f', 0.55, 0.35), low: own('#2c302c', 0.8, 0.2), dark: tone(C.dark, 0.5), metal: tone(C.metal, 0.8),
    bronze: own('#8a5a35', 0.42, 0.6), bronzeLow: own('#4a3020', 0.55, 0.5), bed: own('#2a1c14', 0.7, 0.3), plate: own('#4d4a5c', 0.5, 0.2),
  };
}
/** What shines: channel 1 the chip, 2 to 4 the honeycomb from the middle outward, 5 the lamp. Each has its own colour. */
const shine = (ch, k = 1) => ({ c: [k, k, k], r: 0.35, m: 0, g: ch, t: ch < 5 ? ch : 0 });

const eight = (a, b, cut) => [[a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut], [-a + cut, -b], [a - cut, -b], [a, -b + cut]];
const up = [0, 1, 0];

/** Four corners, turned so that they are seen from the side to which `n` points. */
function face(m, a, b, c, d, n, p) {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const g = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] > 0) m.quad(a, b, c, d, n, p);
  else m.quad(a, d, c, b, n, p);
}
function cell(m, C, x, z, ch) {
  const at = (i, k, y) => { const a = (i / 6) * Math.PI * 2; return [x + Math.sin(a) * CELL * k * LONG, y, z + Math.cos(a) * CELL * k]; };
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2, n = [-Math.sin(a), 0.25, -Math.cos(a)];
    // The crest of the wall slopes to either side: that is what catches the light.
    face(m, at(i, 0.985, 0), at(i + 1, 0.985, 0), at(i + 1, 0.86, 0.013), at(i, 0.86, 0.013), [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], C.bronze);
    face(m, at(i, 0.86, 0.013), at(i + 1, 0.86, 0.013), at(i + 1, 0.74, 0), at(i, 0.74, 0), [-Math.sin(a) * 0.7, 1, -Math.cos(a) * 0.7], C.bronze);
    face(m, at(i, 0.74, 0), at(i + 1, 0.74, 0), at(i + 1, 0.66, -0.05), at(i, 0.66, -0.05), n, C.bronzeLow);
  }
  // The light lies high in the cell, or the wall toward the eye would hide half of it.
  const mid = m.v(x, -0.024, z, 0, 1, 0, shine(ch)), ring = Array.from({ length: 6 }, (_, i) => m.v(...at(i, 0.71, -0.024), 0, 1, 0, shine(ch, 0.75)));
  for (let i = 0; i < 6; i++) m.t(mid, ring[i], ring[(i + 1) % 6]);
}
/** A panel, its middle at 0 and its face up: a deep pan, a raised rim, and the honeycomb in it. */
function panel(m, C) {
  const [a, b] = HALF, outer = eight(a, b, CUT), inner = eight(a - RIM, b - RIM, CUT - RIM * 0.42);
  m.prism(eight(a, b, CUT), -0.1, -0.058, C.skin, { bevel: 0, top: C.bed });
  m.prism(eight(a - 0.05, b - 0.04, CUT), -0.17, -0.1, C.low, { bevel: 0 });
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, o = [(outer[i][0] + outer[j][0]) / 2, (outer[i][1] + outer[j][1]) / 2], l = Math.hypot(...o), n = [o[0] / l, 0, o[1] / l];
    const O = (p, y) => [p[0], y, p[1]], soft = (p, k) => [p[0] * (1 - k), p[1] * (1 - k)];
    face(m, O(outer[i], -0.06), O(outer[j], -0.06), O(outer[j], 0.008), O(outer[i], 0.008), n, C.skin);
    face(m, O(outer[i], 0.008), O(outer[j], 0.008), O(soft(outer[j], 0.035), 0.026), O(soft(outer[i], 0.035), 0.026), [n[0], 1, n[2]], C.edge);
    face(m, O(soft(outer[i], 0.035), 0.026), O(soft(outer[j], 0.035), 0.026), O(inner[j], 0.026), O(inner[i], 0.026), up, C.skin);
    face(m, O(inner[i], 0.026), O(inner[j], 0.026), O(inner[j], -0.06), O(inner[i], -0.06), [-n[0], 0.1, -n[2]], C.low);
  }
  const row = CELL * Math.sqrt(3) * LONG * 0.745, col = CELL * 1.5;
  for (const [c, rows] of [[0, [-2, -1, 0, 1, 2]], [-1, [-1.5, -0.5, 0.5, 1.5]], [1, [-1.5, -0.5, 0.5, 1.5]]]) for (const r of rows) {
    const far = Math.max(Math.abs(r), Math.abs(r) * 0.5 + Math.abs(c) * 0.75);
    cell(m, C, r * row * 1.34, c * col, far < 0.6 ? 2 : far < 1.2 ? 3 : 4);
  }
}

export function build({ cap = 4 } = {}) {
  const C = colours(), m = new Mesher();
  // The foot: an iron ring, and in it the plate on which the post turns.
  m.lathe(0.05, 0, 0, [[0.36, 0], [0.36, 0.06, 1], [0.335, 0.09, 1], [0.27, 0.09, 1], [0.255, 0.06, 1], [0, 0.06]], 20, C.metal, { paintFn: (i) => (i > 2 ? C.dark : C.metal) });
  // The socket: a thick cradle open toward the inside of the base and to the sky.
  const s = -PLAN.socket.back;
  m.box(s + 0.005, 0.05, 0, 0.19, 0.1, 0.4, C.skin, { bevel: 0.015 });
  for (const side of [-1, 1]) m.box(s + 0.005, 0.13, side * 0.172, 0.19, 0.1, 0.056, C.edge, { bevel: 0.016 });
  m.box(s + 0.093, 0.125, 0, 0.04, 0.09, 0.3, C.low, { bevel: 0.012 });
  m.plane(s, 0.102, 0, 0.17, 0.28, C.dark);
  m.part('chip', s, 0.13, 0, () => {
    m.box(s - 0.012, 0.125, 0, 0.165, 0.04, 0.27, C.plate, { bevel: 0.01 });
    // Its glass, in three fields: a plate of cells, not a lamp.
    for (const z of [-0.082, 0, 0.082]) m.box(s - 0.012, 0.147, z, 0.115, 0.016, 0.066, shine(1), { bevel: 0.006 });
  });
  m.part('head', 0.05, 0, 0, () => {
    const x = 0.05;
    m.cyl(x, 0.1, 0, 0.17, 0.09, 14, C.edge, { bevel: 0.02 });
    // The post: a narrow slab of iron with cut edges, thicker below.
    m.at(x - 0.03, 0, 0, 0, () => {
      m.prism([[0.13, 0.07], [0.09, 0.095], [-0.12, 0.095], [-0.15, 0.065], [-0.15, -0.065], [-0.12, -0.095], [0.09, -0.095], [0.13, -0.07]], 0.12, 0.6, C.skin, { bevel: 0.03, top: C.edge });
      m.box(-0.03, 0.605, 0, 0.13, 0.03, 0.09, C.low, { bevel: 0.01 });
    });
    // The axle on which both panels hang.
    m.cyl(x - 0.06, 0.38, 0, 0.055, 0.36, 10, C.metal, { axis: 'z', cap: false });
  });
  for (const [name, side] of [['left', -1], ['right', 1]]) m.part(name, AT[0] - 0.06, 0.38, side * AT[2], () => m.at(AT[0], AT[1], side * AT[2], 0, () => panel(m, C), 0, -(Math.PI / 2 - LEAN)), 'head');
  // One lamp between them, as every turret has.
  m.part('lamp', 0.05, 0.68, 0, () => m.at(0.05, 0.69, 0, 0, () => {
    m.cyl(-0.01, 0, 0, 0.055, 0.12, 12, C.low, { axis: 'x', r2: 0.08, bevel: 0.01, top: C.dark, capStart: true });
    m.ball(0.045, 0, 0, 0.018, 0.058, 0.058, { c: [5.5, 4.8, 3.6], r: 0.3, m: 0, g: 5, t: 0 }, { seg: 12, rings: 5 });
  }, 0, 0.8), 'head');
  return new Rig('pulse', m, { cap, glows: 5, tints: 5 });
}

const VIOLET = [0.335, 0.215, 1], WHITE = [0.8, 0.88, 1.12];
export function pose(r, s) {
  r.put({ i: s.i, x: s.x, y: s.y, z: s.z, yaw: -s.out });
  const back = s.kick || 0;
  r.turn('head', 0, s.out - s.aim, 0).turn('left', 0, 0, 0.16 * back).turn('right', 0, 0, 0.16 * back);
  r.move('head', -0.03 * back, 0, 0);
  const chip = clamp01(s.chip ?? 1);
  r.move('chip', -0.26 * (1 - chip), 0.05 * Math.sin(chip * Math.PI)).show('chip', chip > 0.01);
  r.tint(1, ...VIOLET).glow(1, 1.15 * (s.charge ?? 0));
  s.lit.forEach((k, i) => {
    const h = clamp01(s.hot * (1.25 - 0.18 * i));
    r.tint(2 + i, ...VIOLET.map((v, q) => v + (WHITE[q] - v) * h)).glow(2 + i, k * (1.5 + 1.7 * h));
  });
  r.glow(5, s.lamp || 0).done();
}
