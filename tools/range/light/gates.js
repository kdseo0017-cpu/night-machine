// Five bodies for the great beam on trial, all with one thought: the light is born in the body. Three chips burn one after
// another and feed it, it runs to and fro between two mirrors in an open slot and grows, and at last the mirror at the end
// turns and lets it out to the prism.
//   1 the gate: two thick slabs that part, the mirror sunk between their ends; it turns slowly on a ring.
//   2 the gate that rises: a long pair of rails that lies level, and stands up to fire.
//   3 the leaning rails: the same pair fixed at a slant on a massive foot.
//   4 the long walls: two blades as deep as the foot and a sheet of light between them; only the mirror turns, in a notch.
//   5 the gun between pillars: a long gun on its trunnions between two tall pillars.
// For looking only: nothing in the game names it. All sizes: Claude, for testing. y = 0 is the floor (tower) or the top of
// the wall (prism); forward, toward the prism, is +x.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';
import { bar, cube, cutBox, face, frame, glass, heavy, loft, own, pad, paints, post, ram, shrink } from './plates.js';

const LIGHT = 1, MIRROR = 2, LINE = 3, CHIP = 4, LINING = 7;
/** Matt off-white plates that keep the heat off: they mark this gun from above. */
const steel = () => ({ ...paints(), white: own('#b4b1a6', 0.9, 0), dim: own('#8f8d84', 0.92, 0), lining: { ...glass(LINING), c: [0.8, 0.82, 0.82], r: 0.5 } });

// ---- pieces they share

/** A plate with any flat outline [[x, y], ...] that stands across z, its rims broken to bare metal. */
function sheet(m, C, pts, z0, z1, paint, side = 1) {
  const l = (z, d) => shrink(pts.map(([x, y]) => [x, y, z * side]), d);
  loft(m, [l(z0, 0.03), l(z0 + 0.03, 0), l(z1 - 0.045, 0), l(z1, 0.045)], [C.edge, paint, C.edge], [C.iron, paint]);
}
/** A pad on a side that looks along z: from x0 to x1, y0 to y1. */
const sidePad = (m, C, x0, x1, y0, y1, z, s, paint, h = 0.05) => pad(m, [[x0, y0, s * z], [x1, y0, s * z], [x1, y1, s * z], [x0, y1, s * z]], [0, 0, s], 0, h, paint, C.edge, C.dark);
const topPad = (m, C, x0, x1, z0, z1, y, paint, h = 0.05) => pad(m, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], 0, h, paint, C.edge, C.dark);
const endPad = (m, C, y0, y1, z0, z1, x, s, paint, h = 0.045) => pad(m, [[s * x, y0, z0], [s * x, y1, z0], [s * x, y1, z1], [s * x, y0, z1]], [s, 0, 0], 0, h, paint, C.edge, C.dark);

/** The foot, three by three tiles and low, with three slots for the chips on its top: toward the camera, or at the corner where a long gun does not lie over them. */
function foot(m, C, corner) {
  post(m, 0, 0, [[1.6, 0], [1.6, 0.12], [1.52, 0.18], [1.5, 0.27], [1.46, 0.3]], [C.iron, C.skin, C.iron, C.edge], [null, C.skin]);
  const at = corner ? 1 : 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    // sloped plates at the corners; between them bare bolts
    if (i % 2 && i !== at) m.at(0, 0, 0, -a, () => pad(m, [[1.06, 0.3, -0.42], [1.31, 0.3, -0.5], [1.31, 0.3, 0.5], [1.06, 0.3, 0.42]], [0, 1, 0], 0, 0.06, C.white, C.edge, C.dark));
    else if (i !== at) m.at(0, 0, 0, -a, () => { for (const z of [-0.36, 0.36]) m.cyl(1.2, 0.32, z, 0.05, 0.05, 6, C.edge, { bevel: 0.01 }); });
  }
  m.at(0, 0, 0, (-at / 8) * TAU, () => {
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * 0.36;
      m.box(1.18, 0.31, z, 0.3, 0.07, 0.3, C.edge, { bevel: 0.02 }); m.box(1.18, 0.347, z, 0.24, 0.01, 0.24, C.hole, { bevel: 0 });
      m.box(1.18, 0.365, z, 0.21, 0.05, 0.17, glass(CHIP + k, 0.95), { bevel: 0.012 });
    }
  });
}
/** The ring it turns on. */
function ringOf(m, C) {
  post(m, 0, 0, [[1.03, 0.3], [1.03, 0.4], [0.98, 0.44]], [C.dark, C.edge], [null, C.iron]);
}
/** The mirror at the end: a flat plate of glass in a thick frame, ribs on its back that cool it. It looks down; `way` turns it about z. */
function mirror(m, C, x, y, long, wide, parent, way = 0, arms = 0.14) {
  m.part('mirror', x, y, 0, () => m.at(x, y, 0, 0, () => {
    for (const s of [-1, 1]) { m.box(s * (long / 2 - 0.04), 0.02, 0, 0.09, 0.13, wide, C.skin, { bevel: 0.025 }); m.box(0, 0.02, s * (wide / 2 - 0.035), long - 0.1, 0.13, 0.075, C.skin, { bevel: 0.02 }); }
    m.box(0, 0.01, 0, long - 0.14, 0.05, wide - 0.12, C.dark, { bevel: 0 });
    m.box(0, -0.02, 0, long - 0.14, 0.02, wide - 0.12, glass(MIRROR), { bevel: 0 });
    for (let i = 0; i < 5; i++) m.box(((i - 2) / 5) * (long - 0.14), 0.09, 0, 0.055, 0.12, wide - 0.13, C.roof, { bevel: 0.012 });
    for (const s of [-1, 1]) m.cyl(0, 0.01, s * (wide / 2 + arms / 2), 0.07, arms, 8, C.edge, { axis: 'z', bevel: 0.01, turn: TAU / 16 });
  }, 0, way), parent);
}
/** The light that stands in the slot, one tile long along x or y; the pose gives it its size. */
function light(m, x, y, parent, up, flat = 0) {
  m.part('light', x, y, 0, () => {
    if (flat) m.box(x, y + 0.5, 0, flat, 1, 1, glass(LIGHT), { bevel: 0 });
    else m.cyl(x + (up ? 0 : 0.5), y + (up ? 0.5 : 0), 0, 0.5, 1, 14, glass(LIGHT), { axis: up ? 'y' : 'x', bevel: 0 });
  }, parent);
}
/** One slab that stands upright beside the slot: x0..x1 along it, z0 at the slot, z1 outside. */
function slab(m, C, x0, x1, z0, z1, y0, y1, side, cut = 0.2, top = 0.14, foot = 0) {
  const sec = (y, d, out = 0) => { const [a, b, o, c] = [x0 + d - out, x1 - d + out, z1 - d + out, cut]; return [[a + 0.04, z0], [b - 0.04, z0], [b, z0 + 0.04], [b, o - c], [b - c, o], [a + c, o], [a, o - c], [a, z0 + 0.04]].map(([x, z]) => [x, y, z * side]); };
  loft(m, foot ? [sec(y0, 0, foot), sec(y0 + 0.5, 0, foot), sec(y0 + 0.5 + foot * 1.6, 0), sec(y1 - top, 0), sec(y1, top)] : [sec(y0, 0), sec(y1 - top, 0), sec(y1, top)], foot ? [C.iron, C.skin, C.skin, C.edge] : [C.skin, C.edge], [null, C.iron]);
}
/** Ribs that cool the inside of the slot, dense and thin, before a lining that takes the light. They run the way the light runs, so that nothing breaks its edge. */
function ribs(m, C, along, from, to, a0, a1, z, side, step = 0.13) {
  const n = Math.round((a1 - a0) / step), mid = (from + to) / 2, long = to - from, up = along === 'y', put = (a, q, wide, deep, paint) => (up ? m.box(a, mid, side * q, wide, long, deep, paint, { bevel: 0 }) : m.box(mid, a, side * q, long, wide, deep, paint, { bevel: 0 }));
  put((a0 + a1) / 2, z - 0.004, a1 - a0, 0.012, C.lining);
  for (let i = 0; i <= n; i++) put(lerp(a0, a1, i / n), z - 0.03, 0.035, 0.06, C.dark);
  // both ends lie behind a strip, or they would look like teeth from above
  for (const e of [from, to]) { if (up) m.box((a0 + a1) / 2, e, side * (z - 0.035), a1 - a0 + 0.06, 0.1, 0.08, C.iron, { bevel: 0.015 }); else m.box(e, (a0 + a1) / 2, side * (z - 0.035), 0.1, a1 - a0 + 0.02, 0.08, C.iron, { bevel: 0.015 }); }
}

/**
 * Two rails side by side along x about the pivot X, Y, with the light between them; two covers over the slot, shut but for a
 * line; and the mirror at their end. `o`: back, front: tiles from the pivot; gap: half the slot; wide, h: of a rail, h = half.
 */
function rails(m, C, X, Y, parent, o) {
  const { back, front, gap, wide, h } = o, z1 = gap + wide, near = (fn) => m.at(X, Y, 0, 0, fn), long = front - back;
  m.part('rails', X, Y, 0, () => near(() => {
    for (const s of [-1, 1]) {
      const sec = (x, d) => { const [a, b, c, k] = [-h + d, h - d, z1 - d, 0.15]; return [[a, gap], [b, gap], [b, c - k], [b - k, c], [a + k, c], [a, c - k]].map(([y, z]) => [x, y, z * s]); };
      loft(m, [sec(back, 0.05), sec(back + 0.05, 0), sec(front - 0.06, 0), sec(front, 0.06)], [C.edge, C.skin, C.edge], [C.iron, C.roof]);
      ribs(m, C, 'x', back + 0.45, front - 0.95, -h + 0.04, h - 0.04, gap, s);
      // heat shields of unequal length on the outer side, with bare steel between them
      sidePad(m, C, back + long * 0.2, back + long * 0.52, -h + 0.17, h - 0.17, z1, s, C.white);
      sidePad(m, C, back + long * 0.55, front - 0.5, -h + 0.17, h - 0.17, z1, s, C.skin);
      m.cyl(front - 0.42, 0, s * (z1 + 0.01), 0.17, 0.07, 8, C.edge, { axis: 'z', bevel: 0.02, turn: TAU / 16 });
    }
    // what holds the two together, underneath
    for (const x of o.ties) bar(m, [x, -h - 0.02, -z1 + 0.06], [x, -h - 0.02, z1 - 0.06], 0.26, 0.13, C.iron, 0.26, 0.13, C.edge);
    // the breech, in which the lower mirror and the light sit
    const b = o.breech;
    cutBox(m, back - b, back + 0.42, -h - 0.1, h + 0.12, z1 + 0.07, 0.2, [C.edge, C.iron, C.edge], [C.skin, C.dark]);
    cutBox(m, back - b - 0.12, back - b + 0.05, -h + 0.08, h - 0.06, z1 - 0.12, 0.14, [C.edge, C.skin, C.edge], [C.roof, null]);
    topPad(m, C, back - b + 0.08, back + 0.32, -z1 + 0.18, z1 - 0.18, h + 0.12, C.roof);
  }), parent);
  light(m, X + back + 0.4, Y, 'rails', false);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', X, Y, 0, () => near(() => {
    const y = h + 0.02, a = back + 0.5, b = front - 0.1, split = lerp(a, b, 0.62), slabOf = (x0, x1, paint) => pad(m, [[x0, y + 0.07, s * 0.06], [x1, y + 0.07, s * 0.06], [x1, y + 0.07, s * (z1 - 0.12)], [x0, y + 0.07, s * (z1 - 0.12)]], [0, 1, 0], 0.03, 0.05, paint, C.edge, C.dark);
    m.box((a + b) / 2, y + 0.035, s * (0.03 + (z1 - 0.07) / 2), b - a, 0.07, z1 - 0.07, C.iron, { bevel: 0.02 });
    slabOf(a + 0.02, split - 0.02, C.white); slabOf(split + 0.02, b - 0.02, C.dim);
    m.box((a + b) / 2, y + 0.05, s * 0.0135, b - a - 0.04, 0.05, 0.025, glass(LINE), { bevel: 0 });
  }), 'rails');
  mirror(m, C, X + front - 0.42, Y, 2 * h - 0.02, 2 * gap - 0.05, 'rails', -Math.PI / 2, 0.06);
}

// ---- the five towers

const HIGH = { gate: 6.7, walls: 6.2 };
function gate(m) {
  const C = steel();
  foot(m, C, false);
  m.part('turn', 0, 0, 0, () => { ringOf(m, C); post(m, 0, 0, [[0.34, 0.44], [0.34, 0.52], [0.28, 0.56]], [C.iron, C.edge], [null, C.hole]); });
  light(m, 0, 0.5, 'turn', true);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    const top = HIGH.gate, step = 5.55;
    slab(m, C, -0.92, 0.92, 0.27, 0.9, 0.42, step, s, 0.22, 0.02, 0.1);
    // above the step the slabs are thinner: there the mirror has its room
    slab(m, C, -0.92, 0.92, 0.48, 0.9, step - 0.03, top, s, 0.2, 0.12);
    ribs(m, C, 'y', 0.7, step - 0.15, -0.84, 0.84, 0.27, s);
    // the line of light: the slot is not quite shut
    for (const x of [-0.89, 0.89]) m.box(x, 3, s * 0.236, 0.03, 4.9, 0.068, glass(LINE), { bevel: 0 });
    m.box(0, step + 0.03, s * 0.236, 1.78, 0.03, 0.068, glass(LINE), { bevel: 0 });
    // heat shields, of unequal height, and bare steel between them
    sidePad(m, C, -0.66, 0.66, 1.35, 3.1, 0.9, s, C.white); sidePad(m, C, -0.66, 0.66, 3.2, 5.3, 0.9, s, C.white); sidePad(m, C, -0.6, 0.6, 5.42, 6.42, 0.9, s, C.skin);
    for (const e of [-1, 1]) { endPad(m, C, 1.35, 4.2, s * 0.36, s * 0.66, 0.92, e, C.white); endPad(m, C, 4.32, 5.4, s * 0.36, s * 0.66, 0.92, e, C.skin); }
    // seen from above: a shield over the front, bare ribs behind it
    topPad(m, C, -0.24, 0.76, s * 0.62, s * 0.8, top, C.white, 0.06);
    for (let i = 0; i < 3; i++) m.box(-0.42 - i * 0.14, top + 0.02, s * 0.7, 0.06, 0.07, 0.17, C.dark, { bevel: 0.01 });
    for (const e of [-1, 1]) topPad(m, C, e < 0 ? -0.86 : 0.56, e < 0 ? -0.56 : 0.86, s * 0.29, s * 0.46, step - 0.02, C.roof, 0.03);
  }, 'turn');
  mirror(m, C, 0, 6.15, 0.98, 0.5, 'turn', 0, 0.3);
}
function walls(m) {
  const C = steel(), top = HIGH.walls, sill = 5.2;
  foot(m, C, false);
  m.part('turn', 0, 0, 0, () => {});
  light(m, 0, 0.3, 'turn', true, 2.5);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    const blade = (pts, a, b, paint = C.skin) => sheet(m, C, pts, a, b, paint, s);
    blade([[-1.4, 0.3], [1.4, 0.3], [1.4, sill], [-1.4, sill]], 0.24, 0.66);
    for (const e of [-1, 1]) blade([[e * 0.62, sill - 0.02], [e * 1.4, sill - 0.02], [e * 1.4, top - 0.34], [e * 1.06, top], [e * 0.62, top]], 0.24, 0.66);
    // the thick shoe it stands in
    blade([[-1.2, 0.3], [1.2, 0.3], [1.05, 1.15], [-1.05, 1.15]], 0.64, 0.86, C.iron);
    ribs(m, C, 'y', 0.5, sill - 0.12, -1.3, 1.3, 0.24, s);
    for (const x of [-1.37, 1.37]) m.box(x, 2.85, s * 0.206, 0.03, 4.7, 0.066, glass(LINE), { bevel: 0 });
    for (const e of [-1, 1]) m.box(e * 1.0, top - 0.32, s * 0.206, 0.74, 0.03, 0.066, glass(LINE), { bevel: 0 });
    sidePad(m, C, -1.24, 0.3, 1.35, 4.2, 0.66, s, C.white); sidePad(m, C, 0.42, 1.24, 1.35, 4.9, 0.66, s, C.skin); sidePad(m, C, -1.24, 0.3, 4.32, 4.98, 0.66, s, C.skin);
    for (const e of [-1, 1]) { endPad(m, C, 0.6, 3.7, s * 0.31, s * 0.58, 1.4, e, C.white); endPad(m, C, 3.82, 5.6, s * 0.31, s * 0.58, 1.4, e, C.skin); topPad(m, C, e < 0 ? -1.0 : 0.68, e < 0 ? -0.68 : 1.0, s * 0.3, s * 0.6, top, C.white, 0.05); }
    topPad(m, C, -0.52, 0.52, s * 0.5, s * 0.61, sill, C.roof, 0.03);
  }, 'turn');
  // the ring in the notch: only this turns
  m.part('ring', 0, 0, 0, () => {
    for (let i = 0; i < 8; i++) { const a = (k) => [Math.cos(((i + k) / 8) * TAU) * 0.46, sill + 0.09, Math.sin(((i + k) / 8) * TAU) * 0.46]; bar(m, a(0), a(1), 0.13, 0.12, C.iron, 0.13, 0.12, C.edge); }
    for (const s of [-1, 1]) sheet(m, C, [[-0.17, sill + 0.1], [0.17, sill + 0.1], [0.1, sill + 0.62], [-0.1, sill + 0.62]], 0.35, 0.47, C.iron, s);
  }, 'turn');
  mirror(m, C, 0, sill + 0.5, 0.86, 0.6, 'ring', 0, 0.06);
}
const RISE = { x: -0.55, y: 2.36, back: -0.5, front: 3.85, gap: 0.25, wide: 0.45, h: 0.35, ties: [0.25, 1.5], breech: 0.12 }, LIFT = [[1.02, 0.52], [0.1, 2.03]];
function rises(m) {
  const C = steel();
  foot(m, C, true);
  m.part('turn', 0, 0, 0, () => {
    ringOf(m, C);
    // two cheeks with the hinge, and the cradle it lies in
    for (const s of [-1, 1]) { sheet(m, C, [[-1.12, 0.42], [0.12, 0.42], [-0.12, 2.35], [-0.34, 2.72], [-0.76, 2.72], [-0.98, 2.4]], 0.76, 0.98, C.skin, s); sidePad(m, C, -0.9, -0.28, 0.75, 1.9, 0.98, s, C.white); m.cyl(RISE.x, RISE.y, s * 1.02, 0.2, 0.12, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 }); }
    bar(m, [-0.95, 0.75, -0.8], [-0.95, 0.75, 0.8], 0.3, 0.5, C.iron, 0.3, 0.5, C.edge);
    const l = (z, d) => shrink([[0.5, 0.42], [1.02, 0.42], [0.94, 1.94], [0.62, 1.94]].map(([x, y]) => [x, y, z]), d);
    loft(m, [l(-0.3, 0.04), l(-0.26, 0), l(0.26, 0), l(0.3, 0.04)], [C.edge, C.iron, C.edge], [C.skin, C.skin]);
    m.box(0.78, 1.93, 0, 0.36, 0.1, 1.1, C.edge, { bevel: 0.03 });
  });
  for (const s of [-1, 1]) ram(m, C, `lift${s}`, [...LIFT[0], s * 0.52], [...LIFT[1], s * 0.52], 0.12, 'turn', 0.04);
  rails(m, C, RISE.x, RISE.y, 'turn', RISE);
}
/** It stops a little before upright: so its slot, with the light in it, still looks up at the camera of the game. */
const STAND = (74 / 180) * Math.PI;
const SLANT = (55 / 180) * Math.PI, LEAN = { x: -0.72, y: 1.22, back: -0.3, front: 5.55, gap: 0.25, wide: 0.45, h: 0.35, ties: [3.3, 4.4], breech: 0.1 };
function leans(m) {
  const C = steel();
  foot(m, C, true);
  m.part('turn', 0, 0, 0, () => {
    ringOf(m, C);
    // one massive block under them, two cheeks at their sides
    for (const s of [-1, 1]) sheet(m, C, [[-0.62, 0.42], [1.22, 0.42], [1.22, 2.1], [0.86, 2.72], [-0.62, 0.62]], 0, 0.58, C.iron, s);
    for (const s of [-1, 1]) { sheet(m, C, [[-1.05, 0.42], [1.12, 0.42], [1.02, 1.6], [0.42, 2.95], [0.02, 2.95], [-1.05, 1.42]], 0.74, 0.96, C.skin, s); pad(m, [[-0.78, 0.7, s * 0.96], [0.82, 0.7, s * 0.96], [0.74, 1.5, s * 0.96], [0.3, 2.45, s * 0.96], [-0.78, 1.25, s * 0.96]], [0, 0, s], 0, 0.05, C.white, C.edge, C.dark); }
    endPad(m, C, 0.62, 1.95, -0.42, 0.42, 1.22, 1, C.skin);
  });
  rails(m, C, LEAN.x, LEAN.y, 'turn', LEAN);
}
const SLUNG = { x: 0, y: 3.75, back: -1.45, front: 2.75, gap: 0.24, wide: 0.43, h: 0.35, ties: [-0.5, 1.05], breech: 0.4 }, TILT = [[0.62, 0.5], [0.98, 3.36]];
function slung(m) {
  const C = steel();
  foot(m, C, true);
  m.part('turn', 0, 0, 0, () => {
    ringOf(m, C);
    for (const s of [-1, 1]) {
      slab(m, C, -0.4, 0.4, 0.8, 1.22, 0.42, 6.3, s, 0.14, 0.12, 0.09);
      sidePad(m, C, -0.24, 0.24, 1.4, 3.3, 1.22, s, C.white); sidePad(m, C, -0.24, 0.24, 4.2, 6.0, 1.22, s, C.white);
      for (const e of [-1, 1]) { endPad(m, C, 1.4, 3.2, s * 0.86, s * 1.04, 0.4, e, C.skin); endPad(m, C, 4.3, 6.0, s * 0.86, s * 1.04, 0.4, e, C.white); }
      m.cyl(0, SLUNG.y, s * 1.24, 0.3, 0.12, 8, C.edge, { axis: 'z', bevel: 0.04, turn: TAU / 16 }); m.cyl(0, SLUNG.y, s * 0.76, 0.26, 0.2, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 });
      topPad(m, C, -0.24, 0.24, s * 0.9, s * 1.1, 6.3, C.white, 0.05);
    }
    // a beam between their feet keeps them from spreading
    bar(m, [-0.12, 0.72, -0.85], [-0.12, 0.72, 0.85], 0.4, 0.5, C.iron, 0.4, 0.5, C.edge);
  });
  ram(m, C, 'tilt', [...TILT[0], 0], [...TILT[1], 0], 0.13, 'turn', 0.04);
  rails(m, C, SLUNG.x, SLUNG.y, 'turn', SLUNG);
}

/** The prism: a cube of clear glass in an upright ring of eight thick sides, open to the front and the back, on a post of the same steel. */
function prism(m, up) {
  const C = steel(), top = up - 0.82;
  post(m, 0, 0, [[0.52, 0], [0.52, 0.16], [0.46, 0.22]], [C.iron, C.edge], [null, C.skin]);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => bar(m, [0.44, 0.13, 0], [0.55, -0.24, 0], 0.26, 0.1, C.iron, 0.2, 0.08, C.edge));
  post(m, 0, 0, [[0.4, 0.2], [0.4, 1.0], [0.33, 1.12], [0.26, top - 0.3], [0.36, top - 0.12], [0.36, top], [0.3, top + 0.06]], [C.iron, C.edge, C.skin, C.edge, C.iron, C.edge], [null, C.skin]);
  for (let i = 0; i < 8; i += 2) m.at(0, 0, 0, -(i / 8) * TAU, () => { const q = (y) => lerp(0.33, 0.26, (y - 1.12) / (top - 1.42)) * Math.cos(TAU / 16), p = (a, b, paint) => pad(m, [[q(a), a, -0.1], [q(b), b, -0.08], [q(b), b, 0.08], [q(a), a, 0.1]], [1, 0, 0], 0, 0.045, paint, C.edge, C.dark); p(1.35, 3.6, C.white); p(3.75, top - 0.5, i % 4 ? C.white : C.skin); });
  m.part('head', 0, up, 0, () => {
    m.at(0, up, 0, 0, () => {
      frame(m, C, 0, 0.72, 0.17, 0.19, 0);
      cube(m, 0, 0, 0, 0.23, 1);
      for (const a of [TAU / 4, TAU / 2, (3 * TAU) / 4, 0]) bar(m, [0, Math.cos(a) * 0.54, Math.sin(a) * 0.54], [0, Math.cos(a) * 0.32, Math.sin(a) * 0.32], 0.13, 0.1, C.edge, 0.07, 0.07);
    }, 0, 0.5);
    bar(m, [0, top, 0], [-0.1, up - 0.62, 0], 0.36, 0.34, C.iron, 0.34, 0.3, C.edge);
  });
}

// ---- how they move, and where the light leaves them

/** `up` = from the top of the wall to the middle of the prism's glass. */
export const GATES = [
  { id: 'gate', tower: gate, prism, up: 7.7 }, { id: 'rises', tower: rises, prism, up: 7.7, rails: RISE }, { id: 'leans', tower: leans, prism, up: 7.7, rails: LEAN },
  { id: 'walls', tower: walls, prism, up: 7.7 }, { id: 'slung', tower: slung, prism, up: 7.7, rails: SLUNG },
];
export function buildGate(f) {
  return ['tower', 'prism'].map((which) => { const m = new Mesher(); GATES[f][which](m, GATES[f].up); return new Rig(`${GATES[f].id}-${which}`, m, { cap: 1, glows: 8, tints: 1, room: false }); });
}
/** Standing ready to fire at a glass `far` tiles away and `high` over the floor: how its rails stand, where its mirror is (ahead, up), how steeply the light leaves. */
export function aimed(f, far, high) {
  const o = GATES[f].rails;
  if (!o) { const y = f === 0 ? 6.15 : 5.7; return { slope: Math.PI / 2, at: [0, y], rise: Math.atan2(high - y, far) }; }
  const slope = f === 1 ? STAND : f === 2 ? SLANT : Math.atan2(high - o.y, far - o.x), l = o.front - 0.42, at = [o.x + Math.cos(slope) * l, o.y + Math.sin(slope) * l];
  return { slope, at, rise: f === 4 ? slope : Math.atan2(high - at[1], far - at[0]) };
}
const HOME = -Math.PI / 2;
const poseRam = (r, name, a, b, now) => { const p = [b[0] - a[0], b[1] - a[1]], q = [now[0] - a[0], now[1] - a[1]], k = Math.hypot(...q) / Math.hypot(...p) - 1; r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, p[0] * k, p[1] * k, 0); };
const about = (p, o, a) => { const [x, y] = [p[0] - o.x, p[1] - o.y]; return [o.x + x * Math.cos(a) - y * Math.sin(a), o.y + x * Math.sin(a) + y * Math.cos(a)]; };
/** How hard each of the three chips burns while it is loaded: they light one after the other and stay lit. */
export const burning = (load, i) => smooth((load - 0.04 - 0.3 * i) / 0.16);
/** open 0-1: how far it has opened; load 0-1: how much it holds; out 0-1: the light goes through; far, high: of the glass it aims at; chips: how much of each is left. */
export function poseGate(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), k = GATES[f].rails, { slope, rise } = aimed(f, s.far ?? 5, s.high ?? 8.7), parted = heavy(s.open, 0, 0.45);
  const fed = [0, 1, 2].map((i) => burning(s.load, i)), all = (fed[0] + fed[1] + fed[2]) / 3, grown = smooth(s.load / 0.22), wide = 0.05 + 0.13 * all + 0.12 * s.out;
  // the mirror lies shut over the end; when all is fed it turns, and the light is out
  const turned = Math.max(s.out, heavy(s.open, 0.72, 1)), tip = Math.PI / 2 + (rise - slope) / 2;
  r.turn('turn', 0, f === 3 ? -HOME : -s.aim).turn('mirror', 0, 0, tip * turned);
  if (f === 3) r.turn('ring', 0, HOME - s.aim);
  if (k) {
    const stands = f === 1 ? slope * heavy(s.open, 0.08, 0.8) : f === 2 ? slope : slope * heavy(s.open, 0.2, 0.8);
    r.turn('rails', 0, 0, stands).move('left', 0, 0, -0.4 * parted).move('right', 0, 0, 0.4 * parted).size('light', (k.front - k.back - 0.85) * Math.max(grown, 0.001), wide * 1.5, wide * 1.5);
    if (f === 1) for (const i of [-1, 1]) poseRam(r, `lift${i}`, ...LIFT, about(LIFT[1], k, stands));
    if (f === 4) poseRam(r, 'tilt', ...TILT, about(TILT[1], k, stands));
  } else {
    const shut = f === 0 ? 0.2 - 0.33 * parted : 0.17 - 0.22 * parted, tall = (f === 0 ? 5.55 : 4.95) * Math.max(grown, 0.001);
    r.move('left', 0, 0, shut).move('right', 0, 0, -shut).size('light', f === 0 ? wide * 1.4 : 1, tall, f === 0 ? wide * 1.4 : wide * 0.8);
  }
  for (let i = 0; i < 3; i++) r.glow(CHIP + i, 0.1 + 1.5 * fed[i] * (s.chips?.[i] ?? 1));
  r.glow(LIGHT, 1.2 + 2 * all + 4 * s.out).glow(MIRROR, 0.05 + 1.2 * all + 3 * s.out).glow(LINING, 0.02 + 0.35 * all + 0.6 * s.out);
  r.glow(LINE, lerp(1.6 + 4 * Math.min(1, s.load * 3), 0, smooth(parted * 1.5 - 0.4))).done();
}
export function posePrismGate(f, o, s) {
  o.put({ x: s.x, y: s.y, z: s.z }).turn('head', 0, -s.aim).glow(1, 0.12 + 0.5 * s.load ** 2 + 5 * s.out).done();
}
