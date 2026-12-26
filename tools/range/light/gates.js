// Five bodies for the great beam on trial, all with one thought: the light is born in the body. Three chips burn one after
// another and feed it, it runs to and fro in an open slot and grows, and a large mirror at the end throws it off at an angle
// to the prism. The body stands on its own line, one of four, like other furniture: only the mirror turns.
//   1 the gate: two thick slabs that part, the mirror over their ends.
//   2 the gate that rises: a long pair of rails that lies level, and stands up to fire.
//   3 the leaning rails: the same pair fixed at a slant on a massive foot.
//   4 the long walls: two blades as deep as the foot and a sheet of light between them.
//   5 the gun between pillars: a long gun on its trunnions between two tall pillars.
// For looking only: nothing in the game names it. All sizes: Claude, for testing. y = 0 is the floor (tower) or the top of
// the wall (prism); forward, along the body, is +x.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';
import { add, bar, cross, cutBox, face, glass, heavy, loft, own, pad, paints, post, ram, scuff, shrink } from './plates.js';

const LIGHT = 1, MIRROR = 2, LINE = 3, CHIP = 4, LINING = 7;
/** Matt off-white plates that keep the heat off: they mark this gun from above. */
const steel = () => ({ ...paints(), white: own('#b4b1a6', 0.9, 0), dim: own('#8f8d84', 0.92, 0), lining: { ...glass(LINING), c: [0.8, 0.82, 0.82], r: 0.5 }, rubbed: own('#85837b', 0.8, 0.1), pane: own('#93a6b0', 0.42, 0.1), pane2: own('#e4ecef', 0.06, 0.05), pane3: own('#b3c0c6', 0.08, 0.1), pane4: own('#a6b7bf', 0.07, 0.15), sky: own('#a6b7bf', 0.42, 0.1) });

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

/** The foot, three by three tiles and low, with three slots for the chips on its top, on the side where nothing lies over them: 0 = to the right in the picture, 2 = toward the camera. */
function foot(m, C, at) {
  post(m, 0, 0, [[1.6, 0], [1.6, 0.12], [1.52, 0.18], [1.5, 0.27], [1.46, 0.3]], [C.iron, C.skin, C.iron, C.edge], [null, C.skin]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    // sloped plates at the corners; between them bare bolts
    if (i % 2 && i !== at) m.at(0, 0, 0, -a, () => pad(m, [[1.06, 0.3, -0.42], [1.31, 0.3, -0.5], [1.31, 0.3, 0.5], [1.06, 0.3, 0.42]], [0, 1, 0], 0, 0.06, C.white, C.edge, C.dark));
    else if (i !== at) m.at(0, 0, 0, -a, () => { for (const z of [-0.36, 0.36]) m.cyl(1.2, 0.32, z, 0.05, 0.05, 6, C.edge, { bevel: 0.01 }); });
  }
  m.at(0, 0, 0, (-at / 8) * TAU, () => {
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * 0.36;
      m.box(1.24, 0.31, z, 0.27, 0.07, 0.31, C.edge, { bevel: 0.02 }); m.box(1.24, 0.347, z, 0.22, 0.01, 0.26, C.hole, { bevel: 0 });
      m.box(1.24, 0.365, z, 0.18, 0.05, 0.21, glass(CHIP + k, 0.95), { bevel: 0.012 });
    }
  });
}
/** The bed the body stands on. */
function bed(m, C) {
  post(m, 0, 0, [[1.03, 0.3], [1.03, 0.4], [0.98, 0.44]], [C.dark, C.edge], [null, C.iron]);
}
/**
 * Armour of several plates side by side, on a flat side: `o` = a point of it, eu and ev along it, en outward. U = where they
 * meet along eu, V = [from, to] along ev. Dark seams, sunk bolts, here and there the paint rubbed off.
 */
function armour(m, C, o, eu, ev, en, U, [v0, v1], paint, h = 0.05, seed = 1) {
  const at = (u, v, up) => add(add(add(o, eu, u), ev, v), en, up), side = cross(en, eu), g = 0.018;
  for (let i = 0; i + 1 < U.length; i++) {
    const [a, b] = [U[i] + g, U[i + 1] - g], q = [at(a, v0, 0), at(b, v0, 0), at(b, v1, 0), at(a, v1, 0)];
    pad(m, q, en, 0, h, Array.isArray(paint) ? paint[i % paint.length] : paint, C.edge, C.dark, 0.02);
    if (b - a > 0.3 && v1 - v0 > 0.24) for (const u of [a + 0.085, b - 0.085]) for (const v of [v0 + 0.08, v1 - 0.08]) face(m, Array.from({ length: 6 }, (_, k) => at(u + Math.cos((k / 6) * TAU) * 0.026, v + Math.sin((k / 6) * TAU) * 0.026, h + 0.003)), en, C.dark);
    const w = (k) => Math.abs(Math.sin((seed * 7.3 + i) * 41.7 + k * 9.1)) % 1;
    if (w(1) > 0.35) scuff(m, at(lerp(a + 0.1, b - 0.1, w(2)), w(3) > 0.5 ? v0 + 0.035 : v1 - 0.035, h + 0.002), eu, side, 0.05 + 0.1 * w(4), 0.016 + 0.014 * w(5), C.rubbed, seed + i);
  }
}
/** A frame of eight sides across x, a rectangle with its corners cut: half high, half wide, how thick its bars are, half its depth; `open`: sides left out. */
function rim(m, C, hy, hz, w, d, paint = C.skin, lit = C.roof, open = []) {
  const k = 0.32 * Math.min(hy, hz), ring8 = (q) => { const [a, b, c] = [hy - q, hz - q, k - q * 0.414]; return [[a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c], [-a + c, -b], [a - c, -b]]; }, out = ring8(0), inn = ring8(w);
  for (let i = 0; i < 8; i++) if (!open.includes(i)) {
    const j = (i + 1) % 8, l = (x, s) => shrink([out[i], out[j], inn[j], inn[i]].map(([y, z]) => [x, y, z]), s);
    loft(m, [l(-d, 0.022), l(-d + 0.03, 0.002), l(d - 0.03, 0.002), l(d, 0.022)], [C.edge, paint, C.edge], [lit, lit]);
  }
  return inn;
}
/** Tiles: half the mirror's length and width with its frame, and half of the hoop it hangs in. */
const GLASS = { y: 0.55, z: 0.5, hoop: 0.66, arm: 0.74 };
/**
 * The mirror: a plate of glass in a heavy frame, seen from both sides, in a yoke that a fork holds. The hoop tilts about z,
 * the plate turns in it. Built looking back along -x.
 */
function mirror(m, C, x, y, parent, upright = false) {
  // the hoop is open where the light comes in, or its bar would cut the light in two
  const far = upright ? -1 : 1;
  m.part('hoop', x, y, 0, () => m.at(x, y, 0, 0, () => {
    rim(m, C, GLASS.hoop, GLASS.hoop - 0.04, 0.085, 0.07, C.iron, C.edge, upright ? [7, 0, 1] : [3, 4, 5]);
    m.cyl(0, far * (GLASS.y + 0.03), 0, 0.09, 0.14, 8, C.edge, { bevel: 0.02 });
    for (const s of [-1, 1]) { m.cyl(0, 0, s * (GLASS.hoop - 0.01), 0.11, 0.14, 8, C.edge, { axis: 'z', bevel: 0.02, turn: TAU / 16 }); }
  }), parent);
  m.part('mirror', x, y, 0, () => m.at(x, y, 0, 0, () => {
    const inn = rim(m, C, GLASS.y, GLASS.z, 0.13, 0.1, C.iron, C.skin);
    face(m, inn.map(([a, b]) => [-0.03, a, b]), [-1, 0, 0], C.pane);
    // the sky in it, so that it is glass from far away
    face(m, [[-0.032, -0.32, -0.3], [-0.032, 0, -0.3], [-0.032, 0.24, 0.3], [-0.032, -0.08, 0.3]], [-1, 0, 0], C.sky);
    // its back is steel, with fins that cool it, and stays dark
    m.box(0.03, 0, 0, 0.08, 2 * GLASS.y - 0.2, 2 * GLASS.z - 0.2, C.iron, { bevel: 0.02 });
    for (let i = -2; i <= 2; i++) m.box(0.09, 0, i * 0.135, 0.06, 2 * GLASS.y - (Math.abs(i) === 2 ? 0.46 : 0.34), 0.06, C.roof, { bevel: 0.012 });
  }), 'hoop');
  // the light of the slot stands in the glass as a narrow streak, from the edge it comes in by to where the ray strikes; the rest stays cold
  m.part('shine', x, y, 0, () => m.at(x, y, 0, 0, () => face(m, [[-0.42, 0.15], [-0.42, -0.15], [0.15, -0.13], [0.19, -0.09], [0.19, 0.09], [0.15, 0.13]].map(([a, b]) => [-0.075, far * a, b]), [-1, 0, 0], glass(MIRROR))), 'mirror');
}
/**
 * The light that stands in the slot, one tile long along x or y; the pose gives it its size. It is dim where it begins and
 * grows toward the mirror.
 */
function light(m, x, y, parent, up, flat = 0) {
  // sections across the way it runs: `t` along it, half its size there
  const at = (t, a, c) => [[-a, -c], [a, -c], [a, c], [-a, c]].map(([p, q]) => (up ? [x + p, y + t, q] : [x + t, y + p, q])), wide = flat ? flat / 2 : 0.5;
  m.part('light', x, y, 0, () => {
    for (let i = 0; i < 40; i++) { const [a, b] = [i / 40, (i + 1) / 40], k = (t) => 0.72 + 0.28 * t, w = (t) => (flat ? wide : wide * k(t)); loft(m, [at(a, w(a), 0.5 * k(a)), at(b, w(b), 0.5 * k(b))], [glass(LIGHT, 0.35 + 0.65 * (i / 39) ** 1.2)], [null, i === 39 ? glass(LIGHT) : null]); }
  }, parent);
}
/** One slab that stands upright beside the slot: x0..x1 along it, z0 at the slot, z1 outside. */
function slab(m, C, x0, x1, z0, z1, y0, y1, side, cut = 0.2, top = 0.14, foot = 0) {
  const sec = (y, d, out = 0) => { const [a, b, o, c] = [x0 + d - out, x1 - d + out, z1 - d + out, cut]; return [[a + 0.04, z0], [b - 0.04, z0], [b, z0 + 0.04], [b, o - c], [b - c, o], [a + c, o], [a, o - c], [a, z0 + 0.04]].map(([x, z]) => [x, y, z * side]); };
  // the shoe it stands in, then the slab itself
  if (foot) loft(m, [sec(y0, 0, foot), sec(y0 + 0.56, 0, foot), sec(y0 + 0.64, 0.05, foot)], [C.iron, C.edge], [null, C.iron]);
  loft(m, [sec(y0 + (foot ? 0.5 : 0), 0), sec(y1 - top, 0), sec(y1, top)], [C.skin, C.edge], [null, C.iron]);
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
 * hair; and at their end a fork with the mirror. `o`: back, front: tiles from the pivot; gap: half the slot; wide, h: of a rail, h = half.
 */
const REACH = 0.74;
function rails(m, C, X, Y, parent, o) {
  const { back, front, gap, wide, h } = o, z1 = gap + wide, near = (fn) => m.at(X, Y, 0, 0, fn), long = front - back, end = front + REACH;
  m.part('rails', X, Y, 0, () => near(() => {
    for (const s of [-1, 1]) {
      if (o.open) {
        // two chords with posts between: the light is seen from the side and from below
        for (const [lo, hi] of [[-h, -h + 0.15], [h - 0.16, h]]) loft(m, [[back, 0.04], [back + 0.05, 0], [front - 0.06, 0], [front, 0.05]].map(([x, d]) => [[lo + d, gap], [hi - d, gap], [hi - d, z1 - 0.08 - d], [hi - d - 0.06, z1 - d], [lo + d + 0.06, z1 - d], [lo + d, z1 - 0.08 - d]].map(([y, z]) => [x, y, z * s])), [C.edge, C.skin, C.edge], [C.iron, C.roof]);
        for (const x of [back + 0.5, 0, 0.88, front - 0.3]) bar(m, [x, -h + 0.05, s * (gap + wide / 2)], [x, h - 0.05, s * (gap + wide / 2)], 0.28, 0.24, C.iron, 0.28, 0.24, C.edge);
        for (const x of [0.88, front - 0.3]) armour(m, C, [0, 0, s * (gap + wide / 2 + 0.12)], [1, 0, 0], [0, 1, 0], [0, 0, s], [x - 0.11, x + 0.11], [-0.18, 0.17], C.white, 0.05, 4 + s);
      } else {
        const sec = (x, d) => { const [a, b, c, k] = [-h + d, h - d, z1 - d, 0.15]; return [[a, gap], [b, gap], [b, c - k], [b - k, c], [a + k, c], [a, c - k]].map(([y, z]) => [x, y, z * s]); };
        loft(m, [sec(back, 0.05), sec(back + 0.05, 0), sec(front - 0.06, 0), sec(front, 0.06)], [C.edge, C.skin, C.edge], [C.iron, C.roof]);
        ribs(m, C, 'x', back + 0.45, front - 0.12, -h + 0.04, h - 0.04, gap, s);
        const a = back + long * 0.22, b = front - 0.42;
        armour(m, C, [0, 0, s * z1], [1, 0, 0], [0, 1, 0], [0, 0, s], [a, lerp(a, b, 0.42), lerp(a, b, 0.62), b], [-h + 0.17, h - 0.17], [C.white, C.skin, C.white], 0.05, 3 + s);
      }
      // the fork: two arms that hold the hoop
      const arm = (z, d) => shrink([[front - 0.62, -0.24], [front - 0.1, -0.24], [end + 0.1, -0.15], [end + 0.2, -0.05], [end + 0.2, 0.05], [end + 0.1, 0.15], [front - 0.1, 0.24], [front - 0.62, 0.24]].map(([x, y]) => [x, y, z * s]), d);
      loft(m, [arm(GLASS.arm - 0.05, 0.025), arm(GLASS.arm - 0.02, 0), arm(GLASS.arm + 0.1, 0), arm(GLASS.arm + 0.13, 0.03)], [C.edge, C.roof, C.edge], [C.iron, C.skin]);
      m.cyl(end, 0, s * (GLASS.arm + 0.14), 0.1, 0.05, 8, C.edge, { axis: 'z', bevel: 0.015, turn: TAU / 16 });
    }
    // what holds the two together, underneath
    for (const x of o.ties) bar(m, [x, -h - 0.02, -z1 + 0.06], [x, -h - 0.02, z1 - 0.06], 0.26, 0.13, C.iron, 0.26, 0.13, C.edge);
    // the breech, in which the lower mirror and the light sit
    const b = o.breech;
    cutBox(m, back - b, back + 0.42, -h - 0.08, h + 0.1, z1 + 0.05, 0.2, [C.edge, C.iron, C.edge], [C.skin, C.dark]);
    m.box(back + 0.425, 0, 0, 0.02, 2 * h - 0.12, 2 * gap - 0.06, C.lining, { bevel: 0 });
    cutBox(m, back - b - 0.1, back - b + 0.05, -h + 0.08, h - 0.06, z1 - 0.14, 0.14, [C.edge, C.skin, C.edge], [C.roof, null]);
    armour(m, C, [0, h + 0.1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [-z1 + 0.2, -0.12, 0.12, z1 - 0.2], [back - b + 0.08, back + 0.34], [C.roof, C.iron, C.roof], 0.04, 5);
  }), parent);
  light(m, X + back + 0.12, Y, 'rails', false);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', X, Y, 0, () => near(() => {
    const y = h + 0.02, a = back + 0.5, b = front - 0.04, z0 = 0.1, zo = z1 - 0.2;
    m.box((a + b) / 2, y + 0.035, s * (0.012 + (z1 - 0.05) / 2), b - a, 0.07, z1 - 0.062, C.iron, { bevel: 0.02 });
    armour(m, C, [0, y + 0.07, 0], [1, 0, 0], [0, 0, s], [0, 1, 0], [a + 0.03, lerp(a, b, 0.36), lerp(a, b, 0.72), b - 0.03], [z0, zo], [C.white, C.white, C.dim], 0.045, 8 + s);
    // soot along the lip; there the light of the slot will lie
    m.box((a + b) / 2, y + 0.09, s * 0.068, b - a - 0.05, 0.045, 0.05, C.lining, { bevel: 0 });
    // between plate and frame a dark channel with fins along it, a cable and two clamps
    m.box((a + b) / 2, y + 0.072, s * (zo + 0.065), b - a - 0.1, 0.008, 0.11, C.hole, { bevel: 0 });
    for (const e of [0.03, 0.062]) m.box((a + b) / 2, y + 0.085, s * (zo + e), b - a - 0.14, 0.035, 0.012, C.iron, { bevel: 0 });
    for (const t of [0.36, 0.72]) m.box(lerp(a, b, t), y + 0.09, s * (zo + 0.07), 0.09, 0.05, 0.12, C.iron, { bevel: 0.012 });
    m.tube([[a + 0.02, y + 0.09, s * (zo + 0.1), 0.02], [lerp(a, b, 0.5), y + 0.09, s * (zo + 0.095), 0.02], [b - 0.1, y + 0.09, s * (zo + 0.1), 0.02]], 6, C.dark);
    m.box((a + b) / 2, y + 0.04, s * 0.011, b - a - 0.04, 0.04, 0.014, glass(LINE), { bevel: 0 });
  }), 'rails');
  mirror(m, C, X + end, Y, 'rails');
}

// ---- the five towers

/** Tiles over the floor: where the slabs end, and the middle of the mirror over them. */
const HIGH = { gate: [5.95, 6.5], walls: [5.6, 6.12] };
/** Two posts beside the ends of the slabs hold the mirror. They stay lower than its middle, so that the light may leave to any side. */
function holders(m, C, from, y, paint) {
  for (const s of [-1, 1]) {
    const l = (z, d) => shrink([[-0.34, from], [0.34, from], [0.2, y - 0.02], [0.1, y + 0.1], [-0.1, y + 0.1], [-0.2, y - 0.02]].map(([x, v]) => [x, v, z * s]), d);
    loft(m, [l(GLASS.arm - 0.05, 0.025), l(GLASS.arm - 0.02, 0), l(GLASS.arm + 0.12, 0), l(GLASS.arm + 0.16, 0.035)], [C.edge, paint, C.edge], [C.iron, C.skin]);
    m.cyl(0, y, s * (GLASS.arm + 0.17), 0.1, 0.05, 8, C.edge, { axis: 'z', bevel: 0.015, turn: TAU / 16 });
  }
}
function gate(m) {
  const C = steel(), [top, y] = HIGH.gate;
  foot(m, C, 2);
  m.part('turn', 0, 0, 0, () => { bed(m, C); post(m, 0, 0, [[0.34, 0.44], [0.34, 0.52], [0.28, 0.56]], [C.iron, C.edge], [null, C.hole]); holders(m, C, 5.4, y, C.skin); });
  light(m, 0, 0.5, 'turn', true);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    slab(m, C, -0.92, 0.92, 0.27, 0.9, 0.42, top, s, 0.22, 0.1, 0.1);
    ribs(m, C, 'y', 0.7, top - 0.16, -0.84, 0.84, 0.27, s, 0.42);
    // the lips of the slot: it shuts but for a hair
    for (const x of [-0.88, 0.88]) { m.box(x, 3.2, s * 0.242, 0.08, 5.1, 0.062, C.iron, { bevel: 0.01 }); m.box(x, 3.2, s * 0.206, 0.03, 5.1, 0.012, glass(LINE), { bevel: 0 }); m.box(x * 1.04, 3.2, s * 0.3, 0.03, 5.0, 0.05, C.lining, { bevel: 0 }); }
    m.box(0, top - 0.03, s * 0.242, 1.7, 0.05, 0.062, C.iron, { bevel: 0.01 }); m.box(0, top - 0.02, s * 0.206, 1.7, 0.03, 0.012, glass(LINE), { bevel: 0 });
    armour(m, C, [0, 0, s * 0.9], [0, 1, 0], [1, 0, 0], [0, 0, s], [1.3, 2.75, 4.35, 5.2, top - 0.22], [-0.64, 0.64], [C.white, C.white, C.skin, C.white], 0.05, 11 + s);
    for (const e of [-1, 1]) armour(m, C, [e * 0.92, 0, 0], [0, 1, 0], [0, 0, s], [e, 0, 0], [1.3, 2.5, 4.35, top - 0.22], [0.37, 0.67], [C.white, C.skin, C.white], 0.045, 14 + e + s);
    // seen from above: a shield before and behind the mirror
    for (const e of [-1, 1]) armour(m, C, [0, top, 0], [0, 0, s], [e, 0, 0], [0, 1, 0], [0.33, 0.7], [0.42, 0.78], C.white, 0.05, 17 + e + s);
  }, 'turn');
  mirror(m, C, 0, y, 'turn', true);
}
function walls(m) {
  const C = steel(), [top, y] = HIGH.walls;
  foot(m, C, 0);
  m.part('turn', 0, 0, 0, () => holders(m, C, 4.75, y, C.skin));
  light(m, 0, 0.3, 'turn', true, 2.5);
  for (const s of [-1, 1]) m.part(s < 0 ? 'left' : 'right', 0, 0, 0, () => {
    const blade = (pts, a, b, paint = C.skin) => sheet(m, C, pts, a, b, paint, s);
    blade([[-1.4, 0.3], [1.4, 0.3], [1.4, top - 0.35], [1.05, top], [-1.05, top], [-1.4, top - 0.35]], 0.24, 0.66);
    // the thick shoe it stands in
    blade([[-1.2, 0.3], [1.2, 0.3], [1.05, 1.15], [-1.05, 1.15]], 0.64, 0.86, C.iron);
    ribs(m, C, 'y', 0.5, top - 0.5, -1.3, 1.3, 0.24, s, 0.43);
    for (const x of [-1.36, 1.36]) { m.box(x, 2.8, s * 0.211, 0.08, 4.9, 0.062, C.iron, { bevel: 0.01 }); m.box(x, 2.8, s * 0.175, 0.03, 4.9, 0.012, glass(LINE), { bevel: 0 }); m.box(x * 1.028, 2.8, s * 0.27, 0.03, 4.8, 0.05, C.lining, { bevel: 0 }); }
    m.box(0, top - 0.02, s * 0.211, 2.0, 0.05, 0.062, C.iron, { bevel: 0.01 }); m.box(0, top - 0.01, s * 0.175, 2.0, 0.03, 0.012, glass(LINE), { bevel: 0 });
    armour(m, C, [0, 0, s * 0.66], [1, 0, 0], [0, 1, 0], [0, 0, s], [-1.24, -0.42, 0.42, 1.24], [1.32, 4.55], [C.white, C.skin, C.white], 0.05, 21 + s);
    armour(m, C, [0, 0, s * 0.66], [1, 0, 0], [0, 1, 0], [0, 0, s], [-1.24, -0.42], [4.62, top - 0.42], C.skin, 0.05, 23 + s); armour(m, C, [0, 0, s * 0.66], [1, 0, 0], [0, 1, 0], [0, 0, s], [0.42, 1.24], [4.62, top - 0.42], C.skin, 0.05, 24 + s);
    for (const e of [-1, 1]) {
      armour(m, C, [e * 1.4, 0, 0], [0, 1, 0], [0, 0, s], [e, 0, 0], [0.55, 2.2, 3.9, top - 0.45], [0.32, 0.58], [C.white, C.white, C.skin], 0.045, 26 + e + s);
      armour(m, C, [0, top, 0], [e, 0, 0], [0, 0, s], [0, 1, 0], [0.7, 1.0], [0.3, 0.6], C.white, 0.045, 28 + e + s);
    }
  }, 'turn');
  mirror(m, C, 0, y, 'turn', true);
}
const RISE = { x: -0.55, y: 2.4, back: -0.5, front: 3.0, gap: 0.25, wide: 0.45, h: 0.35, ties: [0.25, 1.5], breech: 0.12, rises: true }, LIFT = [[1.02, 0.52], [0.1, 2.03]];
/** The same with rails a tile shorter: at rest it hides less of the floor before its foot. */
const RISE_B = { ...RISE, front: 2.0, ties: [0.25, 1.3] };
const rises = (m) => rising(m, RISE), risesB = (m) => rising(m, RISE_B);
function rising(m, o) {
  const C = steel();
  foot(m, C, 0);
  m.part('turn', 0, 0, 0, () => {
    bed(m, C);
    // two cheeks with the hinge, and the cradle it lies in
    for (const s of [-1, 1]) {
      sheet(m, C, [[-1.12, 0.42], [1.14, 0.42], [1.06, 1.45], [-0.12, 2.76], [-0.76, 2.76], [-1.02, 2.4]], 0.76, 0.98, C.skin, s);
      armour(m, C, [0, 0, s * 0.98], [1, 0, 0], [0, 1, 0], [0, 0, s], [-0.9, -0.12, 0.46], [0.62, 1.62], [C.white, C.white], 0.05, 31 + s); armour(m, C, [0, 0, s * 0.98], [1, 0, 0], [0, 1, 0], [0, 0, s], [0.46, 0.96], [0.62, 1.3], C.skin, 0.05, 33 + s);
      m.cyl(RISE.x, RISE.y, s * 1.02, 0.24, 0.12, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 });
    }
    // its back is shut with a plate as well
    armour(m, C, [-1.06, 0, 0], [0, 0, 1], [0, 1, 0], [-1, 0, 0], [-0.72, 0, 0.72], [0.55, 1.55], C.white, 0.06, 35);
    bar(m, [-0.95, 1.05, -0.8], [-0.95, 1.05, 0.8], 0.3, 1.1, C.iron, 0.3, 1.1, C.edge);
    const l = (z, d) => shrink([[0.5, 0.42], [1.02, 0.42], [0.94, 1.94], [0.62, 1.94]].map(([x, y]) => [x, y, z]), d);
    loft(m, [l(-0.3, 0.04), l(-0.26, 0), l(0.26, 0), l(0.3, 0.04)], [C.edge, C.iron, C.edge], [C.skin, C.skin]);
    m.box(0.78, 1.93, 0, 0.36, 0.1, 1.1, C.edge, { bevel: 0.03 });
  });
  for (const s of [-1, 1]) ram(m, C, `lift${s}`, [...LIFT[0], s * 0.52], [...LIFT[1], s * 0.52], 0.12, 'turn', 0.04);
  rails(m, C, RISE.x, RISE.y, 'turn', o);
}
/** It stops a little before upright: so its slot, with the light in it, still looks up at the camera of the game. */
const STAND = (66 / 180) * Math.PI;
const SLANT = (55 / 180) * Math.PI, LEAN = { x: -0.72, y: 1.22, back: -0.3, front: 4.7, gap: 0.25, wide: 0.45, h: 0.35, ties: [3.3, 4.4], breech: 0.1 };
function leans(m) {
  const C = steel();
  foot(m, C, 0);
  m.part('turn', 0, 0, 0, () => {
    bed(m, C);
    // one massive block under them, two cheeks at their sides
    for (const s of [-1, 1]) sheet(m, C, [[-0.62, 0.42], [1.22, 0.42], [1.22, 2.1], [0.86, 2.72], [-0.62, 0.62]], 0, 0.58, C.iron, s);
    for (const s of [-1, 1]) { sheet(m, C, [[-1.05, 0.42], [1.12, 0.42], [1.02, 1.6], [0.42, 2.95], [0.02, 2.95], [-1.05, 1.42]], 0.74, 0.96, C.skin, s); 
      const plate = (pts, paint) => { pad(m, pts.map(([x, y]) => [x, y, s * 0.96]), [0, 0, s], 0, 0.05, paint, C.edge, C.dark, 0.022); for (const [x, y] of shrink(pts.map(([x, y]) => [x, y, 0]), 0.13)) face(m, Array.from({ length: 6 }, (_, k) => [x + 0.03 * Math.cos((k / 6) * TAU), y + 0.03 * Math.sin((k / 6) * TAU), s * 1.013]), [0, 0, s], C.dark); };
      plate([[-0.84, 0.62], [-0.06, 0.62], [-0.06, 2.08], [-0.84, 1.24]], C.white); plate([[-0.02, 0.62], [0.88, 0.62], [0.82, 1.42], [-0.02, 1.42]], C.white); plate([[-0.02, 1.46], [0.8, 1.46], [0.36, 2.52], [-0.02, 2.12]], C.skin); scuff(m, [0.5, 0.66, s * 1.013], [s, 0, 0], [0, 1, 0], 0.14, 0.025, C.rubbed, 3); scuff(m, [-0.8, 1.0, s * 1.013], [s, 0, 0], [0, 1, 0], 0.02, 0.11, C.rubbed, 5);
    }
    armour(m, C, [1.22, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0.6, 1.3, 1.98], [-0.42, 0.42], [C.skin, C.iron], 0.05, 41);
  });
  rails(m, C, LEAN.x, LEAN.y, 'turn', LEAN);
}
/** `lift`: how far it raises its head to fire. */
const SLUNG = { x: 0, y: 3.35, back: -1.3, front: 2.1, gap: 0.24, wide: 0.43, h: 0.35, ties: [-0.5, 1.05], breech: 0.12, lift: 0.46, open: true }, TILT = [[0.62, 0.5], [0.98, 2.96]];
function slung(m) {
  const C = steel();
  foot(m, C, 2);
  m.part('turn', 0, 0, 0, () => {
    bed(m, C);
    for (const s of [-1, 1]) {
      // two cheeks, broad below and narrow above: a mount that carries, not a post that the gun would cross
      const L = (y) => -1.2 + (0.45 * (y - 0.42)) / 5.18, R = (y) => 1.05 - (0.6 * (y - 0.42)) / 5.18, d = 0.12;
      const legs = (y0, y1, w0, w1) => { for (const [X, e] of [[L, 1], [R, -1]]) { const q = [[X(y0), y0], [X(y0) + e * w0, y0], [X(y1) + e * w1, y1], [X(y1), y1]]; sheet(m, C, q, 0.8, 1.22, C.skin, s); } };
      const across = (y0, y1) => sheet(m, C, [[L(y0), y0], [R(y0), y0], [R(y1), y1], [L(y1), y1]], 0.8, 1.22, C.skin, s);
      // open between the legs, above and below the bearing
      across(0.42, 1.0); legs(0.95, 2.85, 0.5, 0.42); across(2.8, 3.9); legs(3.85, 5.05, 0.38, 0.33); sheet(m, C, [[L(5.0), 5.0], [R(5.0), 5.0], [R(5.6), 5.6], [0.18, 6.0], [-0.48, 6.0], [L(5.6), 5.6]], 0.8, 1.22, C.skin, s);
      const plate = (y0, y1, a, b, paint) => {
        const at = (y, k) => lerp(L(y) + d, R(y) - d, k), pts = [[at(y0, a), y0], [at(y0, b), y0], [at(y1, b), y1], [at(y1, a), y1]].map(([x, y]) => [x, y, s * 1.22]);
        pad(m, pts, [0, 0, s], 0, 0.05, paint, C.edge, C.dark, 0.022);
        for (const [x, y] of shrink(pts, 0.1)) face(m, Array.from({ length: 6 }, (_, k) => [x + 0.028 * Math.cos((k / 6) * TAU), y + 0.028 * Math.sin((k / 6) * TAU), s * 1.273]), [0, 0, s], C.dark);
      };
      plate(0.5, 0.94, 0, 0.49, C.skin); plate(0.5, 0.94, 0.51, 1, C.skin); plate(1.08, 2.74, 0, 0.17, C.white); plate(1.08, 2.74, 0.83, 1, C.white); plate(3.96, 4.92, 0, 0.17, C.skin); plate(3.96, 4.92, 0.83, 1, C.skin); plate(5.1, 5.58, 0, 1, C.white);
      scuff(m, [-0.9, 0.55, s * 1.274], [s, 0, 0], [0, 1, 0], 0.12, 0.022, C.rubbed, 7 + s); scuff(m, [0.3, 5.5, s * 1.274], [s, 0, 0], [0, 1, 0], 0.02, 0.1, C.rubbed, 9 + s);
      // their sloping back and front, seen from above
      for (const [X, e] of [[L, -1], [R, 1]]) for (const [y0, y1, paint] of [[0.8, 2.4, C.skin], [2.46, 4.1, C.white], [4.16, 5.5, e < 0 ? C.white : C.skin]]) pad(m, [[X(y0), y0, s * 0.87], [X(y1), y1, s * 0.87], [X(y1), y1, s * 1.15], [X(y0), y0, s * 1.15]], [e, 0, 0], 0, 0.045, paint, C.edge, C.dark, 0.02);
      m.cyl(0, SLUNG.y, s * 1.24, 0.3, 0.12, 8, C.edge, { axis: 'z', bevel: 0.04, turn: TAU / 16 }); m.cyl(0, SLUNG.y, s * 0.76, 0.26, 0.2, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 });
      topPad(m, C, -0.4, 0.1, s * 0.9, s * 1.12, 6.0, C.white, 0.05);
    }
    // a beam between their feet keeps them from spreading
    bar(m, [-0.12, 0.72, -0.85], [-0.12, 0.72, 0.85], 0.4, 0.5, C.iron, 0.4, 0.5, C.edge);
  });
  ram(m, C, 'tilt', [...TILT[0], 0], [...TILT[1], 0], 0.13, 'turn', 0.04);
  rails(m, C, SLUNG.x, SLUNG.y, 'turn', SLUNG);
}

/** The glass, half its height, width and depth, and how far aside of the middle the steel begins. */
export const BLOCK = { h: 0.92, z: 0.27, x: 0.42, gap: 0.31 };
/** The slit through each blade: half its height and width. */
const SLIT = { h: 0.46, w: 0.075 };
/** The tall block of glass about (0, y): loops from its foot to its top. */
export const block = (y, k = 0) => [[-1, 0.5], [-0.8, 0.96], [-0.12, 1], [0.12, 1], [0.8, 0.96], [1, 0.5]].map(([v, w]) => { const [a, b, c] = [BLOCK.x * w + k, BLOCK.z * w + k, 0.13 * w]; return [[a, -b + c], [a, b - c], [a - c * 1.5, b], [-a + c * 1.5, b], [-a, b - c], [-a, -b + c], [-a + c * 1.5, -b], [a - c * 1.5, -b]].map(([x, z]) => [x, y + v * (BLOCK.h + k), z]); });
/** The prism: one upright body from foot to top. Its upper third splits into two thick blades, and a tall block of clear glass stands between them; that third turns about its upright axis. */
function prism(m, up) {
  const C = steel(), split = up - BLOCK.h - 0.1, seat = split - 0.95, top = up + BLOCK.h + 0.12;
  const col = (y, w) => { const k = 0.36 * w; return [[w, -w + k], [w, w - k], [w - k, w], [-w + k, w], [-w, w - k], [-w, -w + k], [-w + k, -w], [w - k, -w]].map(([x, z]) => [x, y, z]); };
  loft(m, [col(0, 0.6), col(0.8, 0.6), col(0.88, 0.56)], [C.iron, C.edge], [null, C.iron]);
  loft(m, [col(0.8, 0.55), col(seat - 0.05, 0.55), col(seat, 0.52)], [C.skin, C.edge], [null, C.iron]);
  post(m, 0, 0, [[0.565, seat - 0.05], [0.565, seat + 0.08]], [C.hole], [null, null]);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i * TAU) / 4, () => {
    bar(m, [0.58, 0.13, 0], [0.62, -0.24, 0], 0.4, 0.1, C.iron, 0.32, 0.08, C.edge);
    armour(m, C, [0.55, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], [1.05, 2.35, 3.5, seat - 0.2], [-0.27, 0.27], i % 2 ? [C.white, C.skin, C.white] : [C.skin, C.white, C.skin], 0.045, 61 + i);
  });
  m.part('head', 0, up, 0, () => {
    loft(m, [col(seat + 0.05, 0.535), col(seat + 0.08, 0.56), col(split, 0.56)], [C.edge, C.skin], [C.iron, C.iron]);
    for (const s of [-1, 1]) {
      // the blade: as wide as the column it grows from, thick, its outer corners cut
      const sec = (y, d) => [[-0.56 + d, BLOCK.gap], [0.56 - d, BLOCK.gap], [0.56 - d, 0.36], [0.36, 0.56 - d], [-0.36, 0.56 - d], [-0.56 + d, 0.36]].map(([x, z]) => [x, y, z * s]), [y0, y1] = [up - SLIT.h, up + SLIT.h];
      loft(m, [sec(split - 0.04, 0), sec(y0, 0)], [C.skin], [null, C.hole]); loft(m, [sec(y1, 0), sec(top - 0.16, 0), sec(top, 0.14)], [C.skin, C.edge], [C.hole, C.roof]);
      // beside the slit: through it the glass is seen from the side as well
      for (const e of [-1, 1]) {
        const half = (y) => [[SLIT.w, BLOCK.gap], [0.56, BLOCK.gap], [0.56, 0.36], [0.36, 0.56], [SLIT.w, 0.56]].map(([x, z]) => [x * e, y, z * s]);
        loft(m, [half(y0 - 0.01), half(y1 + 0.01)], [C.skin], [null, null]);
        armour(m, C, [0, 0, s * 0.56], [0, 1, 0], [e, 0, 0], [0, 0, s], [split + 0.12, top - 0.24], [SLIT.w + 0.05, 0.33], C.white, 0.045, 71 + s + e);
        m.box(e * (SLIT.w + 0.39) / 2, up, s * (BLOCK.gap - 0.012), 0.39 - SLIT.w, 1.7, 0.03, C.hole, { bevel: 0 });
      }
      armour(m, C, [0, 0, s * 0.56], [0, 1, 0], [1, 0, 0], [0, 0, s], [seat + 0.24, split + 0.06], [-0.29, 0.29], C.skin, 0.045, 71 + s);
      topPad(m, C, -0.34, 0.34, s * 0.325, s * 0.41, top, C.white, 0.03);
      // what holds the glass: two shoes
      for (const e of [-1, 1]) m.box(0, up + e * 0.62, s * (BLOCK.gap - 0.03), 0.5, 0.16, 0.06, C.iron, { bevel: 0.012 });
    }
    for (const e of [-1, 1]) armour(m, C, [e * 0.56, 0, 0], [0, 1, 0], [0, 0, 1], [e, 0, 0], [seat + 0.24, split - 0.08], [-0.29, 0.29], C.white, 0.045, 75 + e);
    cutBox(m, -0.4, 0.4, split - 0.02, up - BLOCK.h * 0.93, 0.27, 0.08, [C.edge, C.iron, C.edge], [C.dark, C.dark]);
  });
  m.part('pane', 0, up, 0, () => {
    const L = block(up), P = [C.pane2, C.pane4, C.pane3];
    for (let k = 0; k + 1 < L.length; k++) for (let i = 0; i < 8; i++) { const n = (i + 1) % 8, q = [L[k][i], L[k][n], L[k + 1][n], L[k + 1][i]]; face(m, q, [q[0][0] + q[1][0], (k - 2) * 0.3, q[0][2] + q[1][2]], P[(i + k * 2) % 3]); }
    face(m, L[L.length - 1], [0, 1, 0], C.pane2);
  }, 'head');
  m.part('shine', 0, up, 0, () => loft(m, block(up, 0.012), [glass(1)]), 'head');
  // the root of the great beam: as tall as the glass, narrowing to the beam
  m.part('way', 0, up, 0, () => {});
  m.part('root', 0, up, 0, () => { const q = (x, h, z) => [[x, up - h, -z * 0.4], [x, up - h, z * 0.4], [x, up - h * 0.8, z], [x, up + h * 0.8, z], [x, up + h, z * 0.4], [x, up + h, -z * 0.4], [x, up + h * 0.8, -z], [x, up - h * 0.8, -z]]; loft(m, [q(0.2, 0.86, 0.27), q(0.9, 0.66, 0.29), q(1.9, 0.42, 0.29), q(3.4, 0.24, 0.2)], [glass(1)]); }, 'way');
}

// ---- how they move, and where the light leaves them

/** `up` = from the top of the wall to the middle of the prism's glass. */
export const GATES = [
  { id: 'gate', tower: gate, prism, up: 7.7 }, { id: 'rises', tower: rises, prism, up: 7.7, rails: RISE }, { id: 'leans', tower: leans, prism, up: 7.7, rails: LEAN },
  { id: 'walls', tower: walls, prism, up: 7.7 }, { id: 'slung', tower: slung, prism, up: 7.7, rails: SLUNG }, { id: 'rises-b', tower: risesB, prism, up: 7.7, rails: RISE_B },
];
export function buildGate(f) {
  return ['tower', 'prism'].map((which) => { const m = new Mesher(); GATES[f][which](m, GATES[f].up); return new Rig(`${GATES[f].id}-${which}`, m, { cap: 1, glows: 8, tints: 1, room: false }); });
}
/**
 * Standing ready to fire at a glass `far` tiles away and `high` over the floor, `off` = aside of its own line (radians): how its
 * rails stand, where the middle of its mirror is (ahead, up), and how the hoop tilts and the mirror turns in it.
 */
export function aimed(f, far, high, off) {
  const o = GATES[f].rails, slope = !o ? Math.PI / 2 : o.rises ? STAND : f === 2 ? SLANT : SLUNG.lift, l = o ? o.front + REACH : 0, at = o ? [o.x + Math.cos(slope) * l, o.y + Math.sin(slope) * l] : [0, HIGH[f === 0 ? 'gate' : 'walls'][1]];
  const to = [far * Math.cos(off) - at[0], high - at[1], far * Math.sin(off)], k = Math.hypot(...to), r = to.map((v) => v / k);
  // in the frame of the hoop: along the rails, or upright over the slabs
  const turn = o ? slope : 0, c = Math.cos(turn), d = Math.sin(turn), n = o ? [r[0] * c + r[1] * d - 1, r[1] * c - r[0] * d, r[2]] : [r[0], r[1] - 1, r[2]], q = Math.hypot(...n);
  return { slope, at, tilt: Math.atan2(-n[1], -n[0]), yaw: Math.asin(n[2] / q) };
}
/** The way the body stands, one of four: here with its light toward the top of the picture. */
export const HOME = -Math.PI / 2;
const poseRam = (r, name, a, b, now) => { const p = [b[0] - a[0], b[1] - a[1]], q = [now[0] - a[0], now[1] - a[1]], k = Math.hypot(...q) / Math.hypot(...p) - 1; r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, p[0] * k, p[1] * k, 0); };
const about = (p, o, a) => { const [x, y] = [p[0] - o.x, p[1] - o.y]; return [o.x + x * Math.cos(a) - y * Math.sin(a), o.y + x * Math.sin(a) + y * Math.cos(a)]; };
/** How hard each of the three chips burns while it is loaded: they light one after the other and stay lit. */
export const burning = (load, i) => smooth((load - 0.04 - 0.3 * i) / 0.16);
/** open 0-1: how far it has opened; load 0-1: how much it holds; out 0-1: the light goes through; aim, far, high: where the glass is, seen from its foot; up 0-1: how far it has raised its rails; chips: how much of each is left; dir: the way it stands; time: seconds, for the life in the light. */
export function poseGate(f, o, s) {
  const r = o.put({ x: s.x, y: s.y, z: s.z }), k = GATES[f].rails, dir = s.dir ?? HOME, { slope, tilt, yaw } = aimed(f, s.far ?? 5, s.high ?? 8.7, s.aim - dir), parted = heavy(s.open, 0, 0.45);
  const fed = [0, 1, 2].map((i) => burning(s.load, i)), all = (fed[0] + fed[1] + fed[2]) / 3, grown = smooth(s.load / 0.22), wide = 0.05 + 0.13 * all + 0.12 * s.out;
  // the mirror lies flat like a lid, its glass up; when all is fed it rises and turns, and the light is out
  const up = s.up ?? heavy(s.open, 0.08, 0.8), turned = Math.max(s.out, heavy(s.open, 0.62, 1) * (k?.rises || f === 4 ? heavy(up, 0.75, 1) : 1)), flat = -Math.PI / 2;
  r.turn('turn', 0, -dir).turn('hoop', 0, 0, lerp(flat, tilt, turned)).turn('mirror', 0, yaw * turned);
  if (k) {
    const stands = f === 2 ? slope : slope * up;
    const long = (k.front - k.back - 0.12 + (REACH - 0.36) * turned) * Math.max(grown, 0.001);
    r.turn('rails', 0, 0, stands).move('left', 0, 0, -0.4 * parted).move('right', 0, 0, 0.4 * parted).size('light', long, wide * 1.5, wide * 1.5);
    if (k.rises) for (const i of [-1, 1]) poseRam(r, `lift${i}`, ...LIFT, about(LIFT[1], k, stands));
    if (f === 4) poseRam(r, 'tilt', ...TILT, about(TILT[1], k, stands));
  } else {
    const shut = f === 0 ? 0.2 - 0.3 * parted : 0.17 - 0.22 * parted, tall = (HIGH[f === 0 ? 'gate' : 'walls'][f === 0 ? 1 : 0] - (f === 0 ? 0.92 : 0.45)) * Math.max(grown, 0.001);
    r.move('left', 0, 0, shut).move('right', 0, 0, -shut).size('light', f === 0 ? wide * 1.4 : 1, tall, f === 0 ? wide * 1.4 : wide * 0.8);
  }
  // calm, but never quite still
  const t = s.time ?? 0, alive = 1 + 0.07 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 5.1 + 1);
  for (let i = 0; i < 3; i++) r.glow(CHIP + i, 0.1 + 1.5 * fed[i] * (s.chips?.[i] ?? 1));
  r.glow(LIGHT, (1.2 + 1.6 * all + 5 * s.out) * alive).size('shine', ...(all * turned + s.out > 0.05 ? [1, 1, 0.45 + 0.55 * Math.max(all * 0.75, s.out)] : [0.001, 0.001, 0.001])).glow(MIRROR, 0.1 + 0.8 * all * turned + 6 * s.out).glow(LINING, 0.35 * all + 0.6 * s.out);
  // at rest hardly more than a hair of light; the first chip already makes it bright
  r.glow(LINE, lerp(0.5 + 4 * Math.min(1, s.load * 3), 0, smooth(parted * 1.5 - 0.4))).done();
}
/** Where the light lies in the slot of a body with rails, from its breech to where the mirror hides it: two points in the world, y up; null for the others. */
export function slotOf(f, s) {
  const k = GATES[f].rails, dir = s.dir ?? HOME;
  if (!k) return null;
  const a = f === 2 ? SLANT : (k.rises ? STAND : SLUNG.lift) * (s.up ?? 1);
  return [k.back + 0.46, k.front + 0.12].map((l) => { const e = k.x + Math.cos(a) * l; return [s.x + Math.cos(dir) * e, k.y + Math.sin(a) * l, s.z + Math.sin(dir) * e]; });
}
/** How the upper third of a prism tower stands about the upright: at rest square with its column. */
export function prismTurn(s) {
  return -HOME - Math.atan2(Math.sin(s.aim - HOME), Math.cos(s.aim - HOME)) * heavy(s.open ?? 1, 0, 0.8);
}
/** aim: how its upper third stands about the upright axis; go: the way the great beam leaves, [x, up, z]; root: false = its first stretch is drawn elsewhere; clear: its glass is drawn elsewhere (crystal.ts). */
export function posePrismGate(f, o, s) {
  // clear glass while the body fills; a glimmer from within at the last, then all of it
  const near = smooth((s.load - 0.7) / 0.3), [gx, gy, gz] = s.go ?? [Math.cos(s.aim), -0.6, Math.sin(s.aim)], lit = Math.min(1, s.out * 3), k = s.out > 0 ? 1 : 0.3 + 0.62 * near;
  o.put({ x: s.x, y: s.y, z: s.z }).turn('head', 0, prismTurn(s)).turn('way', 0, -Math.atan2(gz, gx)).turn('root', 0, 0, Math.atan2(gy, Math.hypot(gx, gz))).size('root', ...(s.out > 0 && s.root !== false ? [1, Math.max(lit, 0.001), Math.max(lit, 0.001)] : [0, 0, 0]))
    .size('pane', s.clear ? 0 : 1).size('shine', s.clear ? 0 : k).glow(1, 0.3 + 0.5 * near + 5 * s.out).done();
}
