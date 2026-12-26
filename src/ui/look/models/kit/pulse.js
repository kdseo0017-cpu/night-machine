// The pulse emitter (tools/range/packs/pulse.ts), on trial, 1 x 1 on a wall: a heavy square pillar on a round turning base, on either side
// of it a tall eight-sided panel with a riveted rim and a fine mesh of dark bare steel, on top one round searchlight and a small camera side by side
// (order of the director, 2026-12-26, after photographs of acoustic hailers). Panels and lamp look forward and up. Forward is +x. The
// socket for the discharge chip is at the back of the pillar, toward the inside of the base while it waits.
//   state: { x, y, z, out: the way outward, aim, lit: [middle, between, rim] 0..1 of the mesh, hot: 0 violet .. 1 blue-white,
//            chip: 0 none .. 1 pushed home, charge: 0..1 its light, kick: 0..1 how far the panels are thrown back, lamp: 0..1 }
import { clamp01, Mesher, own, Rig, slots, tone } from './kit.js';

const LEAN = (35 * Math.PI) / 180; // of the panels, back from upright
const AT = [0.03, 0.385, 0.322]; // the middle of a panel's face
const HALF = [0.415, 0.17]; // of a panel: along its slope, across
const CUT = 0.098; // its cut corners
const RIM = 0.032;
const HOLE = 0.0205, PITCH = [0.046, 0.05]; // of the mesh: a hole, from one to the next across and along
const LAMP = { x: 0.02, y: 0.6, z: -0.028, r: 0.122, up: 0.86 }; // `up` = how far it looks up
const SOCKET = { x: -0.255, y: 0.2 };
/** What the effects know of the body, in tiles from the middle of the tile and over the wall: the middle between both faces, the socket behind the pillar, the glass of the lamp. */
export const PLAN = { ahead: AT[0] + 0.04, up: AT[1] + 0.04, side: AT[2], socket: { back: -SOCKET.x, up: SOCKET.y }, lamp: { ahead: LAMP.x + 0.07, side: LAMP.z, up: LAMP.y + 0.06 } };

function colours() {
  const C = slots('turret');
  return {
    skin: own('#5d6367', 0.72, 0.2), edge: own('#8f9599', 0.55, 0.3), low: own('#3a3e42', 0.8, 0.2), dark: tone(C.dark, 0.5), metal: tone(C.metal, 0.8),
    mesh: own('#41464b', 0.5, 0.5), hole: own('#0d0e11', 0.7, 0.3), plate: own('#4d4a5c', 0.5, 0.2), yellow: own('#c9a227', 0.7), black: own('#15161a', 0.8),
  };
}
/** What shines: channel 1 the chip, 2 to 4 the mesh from the middle outward, 5 the lamp. Each but the lamp has its own colour. */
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
/** One hole of the mesh: its edge slopes into the dark, and on its ground lies the light. */
function hole(m, C, x, z, ch) {
  const at = (i, k, y) => { const a = (i / 6) * Math.PI * 2; return [x + Math.sin(a) * HOLE * k, y, z + Math.cos(a) * HOLE * k]; };
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    face(m, at(i, 1, 0.0015), at(i + 1, 1, 0.0015), at(i + 1, 0.8, 0.001), at(i, 0.8, 0.001), [-Math.sin(a), 0.6, -Math.cos(a)], C.hole);
  }
  const ring = Array.from({ length: 6 }, (_, i) => m.v(...at(i, 0.8, 0.001), 0, 1, 0, shine(ch)));
  for (let i = 1; i < 5; i++) m.t(ring[0], ring[i], ring[i + 1]);
}
/** A panel, its middle at 0 and its face up: a shallow pan, the mesh in it, a raised rim with rivets. */
function panel(m, C) {
  const [a, b] = HALF, outer = eight(a, b, CUT), inner = eight(a - RIM, b - RIM, CUT - RIM * 0.42);
  m.prism(eight(a - 0.004, b - 0.004, CUT), -0.07, 0, C.skin, { bevel: 0, top: C.mesh });
  m.prism(eight(a - 0.06, b - 0.045, CUT), -0.125, -0.07, C.low, { bevel: 0 });
  const O = (p, y) => [p[0], y, p[1]], soft = (p, k) => [p[0] * (1 - k), p[1] * (1 - k)];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, o = [(outer[i][0] + outer[j][0]) / 2, (outer[i][1] + outer[j][1]) / 2], l = Math.hypot(...o), n = [o[0] / l, 0, o[1] / l];
    face(m, O(outer[i], -0.05), O(outer[j], -0.05), O(outer[j], 0.014), O(outer[i], 0.014), n, C.skin);
    face(m, O(outer[i], 0.014), O(outer[j], 0.014), O(soft(outer[j], 0.03), 0.028), O(soft(outer[i], 0.03), 0.028), [n[0], 1, n[2]], C.edge);
    face(m, O(soft(outer[i], 0.03), 0.028), O(soft(outer[j], 0.03), 0.028), O(inner[j], 0.028), O(inner[i], 0.028), up, C.skin);
    face(m, O(inner[i], 0.028), O(inner[j], 0.028), O(inner[j], 0), O(inner[i], 0), [-n[0], 0.1, -n[2]], C.low);
    // Rivets: one at each corner, on the long sides more.
    const long = Math.hypot(outer[j][0] - outer[i][0], outer[j][1] - outer[i][1]), many = Math.max(1, Math.round(long / 0.11));
    for (let k = 0; k < many; k++) {
      const t = (k + 0.5) / many, q = (f) => ((outer[i][f] + inner[i][f]) * (1 - t) + (outer[j][f] + inner[j][f]) * t) / 2;
      m.cyl(q(0), 0.031, q(1), 0.0095, 0.012, 6, C.edge, { bevel: 0.004 });
    }
  }
  const [cols, rows] = [Math.floor((b - RIM) / PITCH[0]), Math.floor((a - RIM) / PITCH[1])];
  for (let c = -cols; c <= cols; c++) for (let r = -rows; r <= rows; r++) {
    const x = (r + (c % 2 ? 0.5 : 0)) * PITCH[1], z = c * PITCH[0], room = RIM + HOLE + 0.004;
    if (Math.abs(x) > a - room || Math.abs(z) > b - room || Math.abs(x) + Math.abs(z) > a + b - CUT - room * 1.41) continue;
    const far = Math.hypot(x / a, (z / b) * 0.75);
    hole(m, C, x, z, far < 0.34 ? 2 : far < 0.64 ? 3 : 4);
  }
}
/** The sign for high voltage: yellow, a black three-cornered field, in it a yellow stroke. Turned so that it is read from behind. */
function sign(m, C, x, y, z) {
  const tri = (p, h, P) => m.t(...p.map(([a, b]) => m.v(x + a, y + h, z + b, 0, 1, 0, P)));
  m.plane(x, y, z, 0.074, 0.074, C.yellow);
  tri([[0.032, 0], [-0.027, -0.033], [-0.027, 0.033]], 0.0015, C.black);
  tri([[0.014, 0.002], [-0.006, -0.01], [-0.004, 0.004]], 0.003, C.yellow);
  tri([[-0.022, 0.001], [0, 0.01], [-0.002, -0.004]], 0.003, C.yellow);
}

export function build({ cap = 4 } = {}) {
  const C = colours(), m = new Mesher();
  m.lathe(0, 0, 0, [[0.35, 0], [0.35, 0.05, 1], [0.332, 0.07, 1], [0.305, 0.07, 1], [0.305, 0.03, 1], [0, 0.03]], 24, C.metal, { paintFn: (i) => (i > 3 ? C.dark : C.metal) });
  m.part('head', 0, 0, 0, () => {
    m.cyl(0, 0.075, 0, 0.298, 0.09, 24, C.skin, { bevel: 0.022 });
    for (const [x, z] of [[0.215, 0.12], [0.215, -0.12]]) m.cyl(x, 0.124, z, 0.02, 0.016, 6, C.edge, { bevel: 0.005 });
    // The pillar: one square block of iron, a broader foot, a cap.
    m.box(-0.02, 0.15, 0, 0.3, 0.08, 0.26, C.low, { bevel: 0.02 });
    m.box(-0.02, 0.335, 0, 0.23, 0.37, 0.2, C.skin, { bevel: 0.024 });
    m.box(-0.02, 0.528, 0.012, 0.19, 0.024, 0.23, C.edge, { bevel: 0.01 });
    // What carries the panels: two arms through the pillar.
    for (const y of [0.25, 0.42]) m.cyl(-0.035 - (y - 0.33) * 0.55, y, 0, 0.032, 0.5, 8, C.metal, { axis: 'z', cap: false });
    // The socket: a thick cradle, open to the back and to the sky.
    const { x, y } = SOCKET;
    m.box(x, y - 0.06, 0, 0.16, 0.06, 0.32, C.skin, { bevel: 0.012 });
    for (const side of [-1, 1]) m.box(x, y - 0.002, side * 0.142, 0.16, 0.07, 0.036, C.edge, { bevel: 0.012 });
    m.box(x + 0.072, y, 0, 0.03, 0.074, 0.25, C.low, { bevel: 0.01 });
    m.plane(x - 0.01, y - 0.028, 0, 0.14, 0.24, C.dark);
    for (const side of [-1, 1]) sign(m, C, -0.2, 0.122, side * 0.198);
    // The camera: a small dark barrel beside the lamp, a hood over its glass.
    m.at(0.0, 0.665, 0.128, 0, () => {
      m.cyl(-0.02, 0, 0, 0.041, 0.19, 12, C.edge, { axis: 'x', bevel: 0.006, top: C.black, capStart: true });
      m.cyl(0.065, 0, 0, 0.047, 0.05, 12, C.low, { axis: 'x', bevel: 0.006, top: C.black, capStart: true });
      m.box(-0.02, -0.07, 0, 0.05, 0.09, 0.03, C.metal, { bevel: 0.005 });
    }, 0, 0.3);
    // The stand of the lamp.
    m.box(LAMP.x - 0.02, 0.55, LAMP.z, 0.07, 0.06, 0.12, C.metal, { bevel: 0.01 });
  });
  m.part('chip', SOCKET.x, SOCKET.y, 0, () => {
    const { x, y } = SOCKET;
    m.box(x - 0.012, y - 0.008, 0, 0.13, 0.036, 0.235, C.plate, { bevel: 0.009 });
    // Its glass, in three fields: a plate of cells, not a lamp.
    for (const z of [-0.071, 0, 0.071]) m.box(x - 0.014, y + 0.012, z, 0.092, 0.012, 0.056, shine(1), { bevel: 0.005 });
  }, 'head');
  for (const [name, side] of [['left', -1], ['right', 1]]) m.part(name, AT[0] - 0.08, 0.33, side * AT[2], () => m.at(AT[0], AT[1], side * AT[2], 0, () => panel(m, C), 0, -(Math.PI / 2 - LEAN)), 'head');
  m.part('lamp', LAMP.x, LAMP.y, LAMP.z, () => m.at(LAMP.x, LAMP.y, LAMP.z, 0, () => {
    const { r } = LAMP;
    m.cyl(-0.035, 0, 0, r * 0.72, 0.09, 18, C.low, { axis: 'x', r2: r, bevel: 0, cap: false, capStart: true });
    m.cyl(0.025, 0, 0, r, 0.05, 18, C.edge, { axis: 'x', bevel: 0.012, top: C.dark });
    // The glass: a pale field, in it the round heart that dazzles.
    m.ball(0.046, 0, 0, 0.012, r * 0.82, r * 0.82, { c: [0.42, 0.52, 0.68], r: 0.25, m: 0, g: 5, t: 0 }, { seg: 20, rings: 6 });
    m.ball(0.056, 0, 0, 0.012, r * 0.5, r * 0.5, { c: [4.1, 4.7, 5.6], r: 0.25, m: 0, g: 5, t: 0 }, { seg: 16, rings: 5 });
  }, 0, LAMP.up), 'head');
  return new Rig('pulse', m, { cap, glows: 5, tints: 5 });
}

const VIOLET = [0.47, 0.37, 1], WHITE = [0.8, 0.88, 1.12];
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
