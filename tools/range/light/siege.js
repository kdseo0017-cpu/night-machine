// Two bodies for the great beam that are weapons first (the director's word of 2026-12-27): the mirrors are inside, the
// barrel itself is the resonator and points straight at the glass of the prism tower. Both lie in peace and stand up to fire.
//   5-1 the siege gun: the mass sits at the back, a breech like a safe with a bank of thick fins on either side; a long
//       barrel that tapers, an open slot along its top, a blunt collar at the muzzle.
//   5-2 the opening armour: a shut, low slab in peace; in war the armour of both sides swings out, fins on its inner side,
//       and the bare black barrel lies open between them.
// For looking only: nothing in the game names it. All sizes: Claude, for testing. y = 0 is the floor; forward, along the
// barrel, is +x; the barrel's line runs through the shaft on which it rises.
import { lerp, Mesher, Rig, smooth, TAU } from '../../../src/ui/look/models/kit/kit.js';
import { bar, cutBox, face, glass, loft, own, pad, paints, post, ram, shrink } from './plates.js';

const LIGHT = 1, HEAT = 2, CHIP = 3;
const steel = () => ({ ...paints(), white: own('#b7b4aa', 0.92, 0), black: own('#1f2326', 0.74, 0.18), jacket: own('#3b4247', 0.8, 0.12), fin: own('#2b3033', 0.7, 0.2), ember: { c: [0.2, 0.028, 0.01], r: 0.9, m: 0, g: HEAT, t: 0 } });

/** Tiles: the shaft over the middle of the foot (x, y), from it to the muzzle; where the slot begins and ends; how far the shot throws the barrel back. */
export const SIEGE = [
  { id: 'siege', x: -0.35, y: 1.8, muzzle: 3.22, slot: [-0.15, 2.62], kick: 0.3, lift: [[1.12, 0.42], [0.42, 1.2]] },
  { id: 'armour', x: -0.5, y: 1.52, muzzle: 3.38, slot: [0.02, 2.5], kick: 0.28, lift: [[1.1, 0.42], [0.28, 0.98]] },
];

// ---- pieces

/** A solid along x: `rows` = [x, half width, top, bottom, cut of the upper corners, cut of the lower ones]. */
function hull(m, rows, bands, ends) {
  loft(m, rows.map(([x, w, t, b, k = 0.14, l = k]) => [[t, w - k], [t - k, w], [b + l, w], [b, w - l], [b, -w + l], [b + l, -w], [t - k, -w], [t, -w + k]].map(([y, z]) => [x, y, z])), bands, ends);
}
/** One half of a barrel with a slot between: `rows` = [x, half width, top, bottom, cut], from the slot's wall `gap` outward. */
function half(m, s, gap, rows, bands, ends) {
  loft(m, rows.map(([x, w, t, b, k]) => [[t, gap], [t, w - k], [t - k, w], [b + k, w], [b, w - k], [b, gap]].map(([y, z]) => [x, y, z * s])), bands, ends);
}
/** Thick fins that stand across x between x0 and x1, each `pts` = [[y, z], ...] in outline, and the dull ember deep between them. */
function fins(m, C, x0, x1, n, pts, deep, s = 1) {
  const w = 0.58 * ((x1 - x0) / n);
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, (i + 0.5) / n), l = (e, d) => shrink(pts.map(([y, z]) => [x + e * w * 0.5, y, z * s]), d);
    loft(m, [l(-1, 0.012), l(-0.7, 0), l(0.7, 0), l(1, 0.012)], [C.worn, C.fin, C.worn], [C.fin, C.fin]);
  }
  const l = (x) => shrink(pts.map(([y, z]) => [x, y, z * s]), deep);
  loft(m, [l(x0), l(x1)], [C.ember], [C.dark, C.dark]);
}
/** The foot: a thick plate inside three by three tiles, and four claws that grip the deck before and behind. */
function foot(m, C) {
  const oct = (r, k, y) => [[r, -r + k], [r, r - k], [r - k, r], [-r + k, r], [-r, r - k], [-r, -r + k], [-r + k, -r], [r - k, -r]].map(([x, z]) => [x, y, z]);
  loft(m, [oct(1.4, 0.62, 0), oct(1.4, 0.62, 0.17), oct(1.33, 0.59, 0.24)], [C.iron, C.worn], [null, C.jacket]);
  for (const z0 of [-0.98, 0.98]) for (const turn of [0, TAU / 2]) m.at(0, 0, 0, turn, () => m.at(0, 0, z0, 0, () => {
    const l = (z, d) => shrink([[0.72, 0.14], [0.72, 0.42], [1.2, 0.42], [1.5, 0.2], [1.5, 0], [1.2, 0]].map(([x, y]) => [x, y, z]), d);
    loft(m, [l(-0.27, 0.04), l(-0.23, 0), l(0.23, 0), l(0.27, 0.04)], [C.worn, C.iron, C.worn], [C.iron, C.iron]);
  }));
  post(m, 0, 0, [[1.12, 0.22], [1.12, 0.33], [1.06, 0.38]], [C.iron, C.worn], [null, C.dark]);
}
/** Two thick cheeks that carry the shaft, joined by a block; outline [[x, y], ...] from the foot's middle. */
function cheeks(m, C, o, pts, z0, z1) {
  for (const s of [-1, 1]) {
    const l = (z, d) => shrink(pts.map(([x, y]) => [x, y, z * s]), d);
    loft(m, [l(z0, 0.03), l(z0 + 0.03, 0), l(z1 - 0.05, 0), l(z1, 0.05)], [C.edge, C.skin, C.edge], [C.iron, C.skin]);
    m.cyl(o.x, o.y, s * (z1 + 0.03), 0.25, 0.1, 8, C.edge, { axis: 'z', bevel: 0.035, turn: TAU / 16 });
    m.cyl(o.x, o.y, s * (z1 + 0.075), 0.14, 0.05, 8, C.iron, { axis: 'z', bevel: 0.02, turn: TAU / 16 });
  }
}
/** The light in the slot, one tile long from its lower end; the pose gives it its length and width. */
function slotLight(m, o, y, from) {
  m.part('light', o.x + from, o.y + y, 0, () => {
    for (let i = 0; i < 24; i++) { const [a, b] = [i / 24, (i + 1) / 24], q = (t) => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => [o.x + from + t, o.y + y + u, v]); loft(m, [q(a), q(b)], [glass(LIGHT)], [null, i === 23 ? glass(LIGHT) : null]); }
  }, 'gun');
}
/** The three chips that burn out one after the other, in a row across the top of the breech; each has a lid of iron round it. */
function chips(m, C, x, y, gap) {
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * gap;
    m.box(x, y + 0.02, z, 0.34, 0.08, gap - 0.05, C.iron, { bevel: 0.025 }); m.box(x, y + 0.062, z, 0.25, 0.01, gap - 0.13, C.hole, { bevel: 0 });
    m.box(x, y + 0.075, z, 0.2, 0.05, gap - 0.17, glass(CHIP + i, 0.95), { bevel: 0.012 });
  }
}
/** A narrow shield of white ceramic along each lip of the slot: the mark of this weapon. */
function lips(m, C, a, b, z0, z1, top, parts) {
  for (const s of [-1, 1]) for (let i = 0; i < parts; i++) {
    const [p, q] = [lerp(a, b, i / parts) + 0.015, lerp(a, b, (i + 1) / parts) - 0.015];
    pad(m, [[p, top(p), s * z0], [q, top(q), s * z0], [q, top(q), s * z1(q)], [p, top(p), s * z1(p)]], [0, 1, 0], 0, 0.06, C.white, C.worn, C.dark, 0.018);
  }
}

/** A thick cable of short stiff pieces between two points that move against each other; `poseCable` lays it along its bend. */
const PIECES = 7;
function cable(m, C, name, r) {
  for (let i = 0; i < PIECES; i++) m.part(`${name}${i}`, 0, 0, 0, () => { m.tube([[-0.02, 0, 0, r], [1.02, 0, 0, r]], 8, C.dark); }, 'turn');
}
function poseCable(r, name, a, b, c, d) {
  const at = (t) => [0, 1, 2].map((i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i]);
  for (let i = 0; i < PIECES; i++) {
    const p = at(i / PIECES), q = at((i + 1) / PIECES), v = q.map((e, j) => e - p[j]), flat = Math.hypot(v[0], v[2]);
    r.move(`${name}${i}`, ...p).turn(`${name}${i}`, 0, -Math.atan2(v[2], v[0]), Math.atan2(v[1], flat)).size(`${name}${i}`, Math.hypot(...v), 1, 1);
  }
}

// ---- 5-1

function siege(m) {
  const C = steel(), o = SIEGE[0], at = (fn) => m.at(o.x, o.y, 0, 0, fn);
  foot(m, C);
  m.part('turn', 0, 0, 0, () => {
    cheeks(m, C, o, [[-0.72, 0.36], [1.02, 0.36], [1.02, 0.72], [0.16, 2.0], [-0.12, 2.16], [-0.58, 2.16], [-0.72, 1.95]], 0.7, 0.96);
    for (const s of [-1, 1]) m.box(0.72, 0.42, s * 1.12, 0.3, 0.16, 0.26, C.iron, { bevel: 0.04 });
    bar(m, [0.9, 0.56, -0.7], [0.9, 0.56, 0.7], 0.42, 0.42, C.iron, 0.42, 0.42, C.edge);
  });
  for (const s of [-1, 1]) ram(m, C, `lift${s}`, [...o.lift[0], s * 0.3], [...o.lift[1], s * 0.3], 0.14, 'turn', 0.05);
  // the cradle: a trough in which the barrel slides back
  m.part('cradle', o.x, o.y, 0, () => at(() => {
    for (const s of [-1, 1]) loft(m, [[-0.3, 0.03], [-0.26, 0], [1.36, 0], [1.42, 0.05]].map(([x, d]) => [[0.12 - d, 0.54], [0.12 - d, 0.67 - d], [-0.46, 0.67 - d], [-0.66 + d, 0.48], [-0.66 + d, 0], [-0.52, 0], [-0.52, 0.42], [-0.4, 0.54]].map(([y, z]) => [x, y, z * s])).map((l) => l.slice(0, 8)), [C.edge, C.iron, C.edge], [null, null]);
    for (const s of [-1, 1]) for (const [x, e] of [[-0.3, -1], [1.42, 1]]) { face(m, [[x, 0.09, s * 0.54], [x, 0.09, s * 0.64], [x, -0.46, s * 0.64], [x, -0.4, s * 0.54]], [e, 0, 0], C.skin); face(m, [[x, -0.46, s * 0.64], [x, -0.63, s * 0.48], [x, -0.63, 0], [x, -0.52, 0], [x, -0.52, s * 0.42], [x, -0.4, s * 0.54]], [e, 0, 0], C.skin); }
    for (const s of [-1, 1]) m.cyl(0, 0, s * 0.69, 0.27, 0.1, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 });
  }), 'turn');
  m.part('gun', o.x, o.y, 0, () => at(() => {
    // the breech, as big as a safe, its door behind
    hull(m, [[-1.1, 0.56, 0.54, -0.2, 0.18, 0.1], [-1.05, 0.61, 0.6, -0.24, 0.18, 0.1], [-0.78, 0.61, 0.6, -0.56, 0.18, 0.2], [-0.28, 0.61, 0.6, -0.56, 0.18, 0.2], [-0.2, 0.54, 0.53, -0.5, 0.16, 0.18]], [C.edge, C.skin, C.skin, C.edge], [C.iron, C.iron]);
    hull(m, [[-1.17, 0.3, 0.33, -0.08, 0.12], [-1.13, 0.36, 0.4, -0.13, 0.13], [-1.08, 0.36, 0.4, -0.13, 0.13]], [C.edge, C.iron], [C.roof, null]);
    chips(m, C, -0.68, 0.6, 0.31);
    // the barrel: two walls and a floor, a deep slot between
    const w = (x) => lerp(0.53, 0.37, (x + 0.25) / 2.95), t = (x) => lerp(0.49, 0.34, (x + 0.25) / 2.95), G = 0.1;
    for (const s of [-1, 1]) half(m, s, G, [-0.25, 1.2, 2.7].map((x) => [x, w(x), t(x), -t(x), 0.13]), [C.jacket], [null, null]);
    m.box(1.2, -0.1, 0, 3, 0.3, 2 * G + 0.02, C.hole, { bevel: 0 });
    lips(m, C, -0.12, 2.56, G + 0.005, (x) => w(x) - 0.13, t, 3);
    // the collar at the muzzle
    hull(m, [[2.5, 0.44, 0.41, -0.41, 0.14], [2.57, 0.52, 0.49, -0.48, 0.16], [3.1, 0.52, 0.49, -0.48, 0.16], [3.21, 0.42, 0.4, -0.39, 0.14]], [C.edge, C.black, C.edge], [C.iron, C.black]);
    m.box(3.205, 0.02, 0, 0.03, 0.42, 0.28, C.hole, { bevel: 0 });
    // saddle bags of thick fins, each on one fat pipe
    for (const s of [-1, 1]) {
      const bag = [[0.5, 0.69], [0.5, 1.2], [0.28, 1.42], [-0.18, 1.42], [-0.36, 1.24], [-0.36, 0.69]];
      fins(m, C, -1.02, -0.36, 4, bag, 0.09, s);
      for (const [a, b] of [[-1.14, -1.02], [-0.36, -0.25]]) { const l = (x, d) => shrink(bag.map(([y, z]) => [x, y, z * s]), d - 0.03); loft(m, [l(a, 0.04), l(a + 0.03, 0), l(b - 0.03, 0), l(b, 0.04)], [C.edge, C.skin, C.edge], [C.skin, C.skin]); }
      bar(m, [-0.7, 0.02, s * 0.56], [-0.7, 0.02, s * 0.74], 0.5, 0.5, C.iron);
      m.tube([[-0.28, 0.27, s * 0.98, 0.12], [-0.08, 0.31, s * 0.96, 0.12], [0.08, 0.35, s * 0.82, 0.12], [0.2, 0.33, s * 0.46, 0.12]], 10, C.iron);
    }
  }), 'cradle');
  for (const s of [-1, 1]) cable(m, C, `feed${s}`, 0.1);
  slotLight(m, o, 0.2, o.slot[0]);
}

// ---- 5-2

/** The armour of one side about the barrel's line, [y, z] from its lip at the top to its foot: outside, then inside. */
const SKIN = [[[0.46, 0.17], [0.46, 0.76], [0.24, 0.99], [-0.24, 0.99], [-0.48, 0.78], [-0.48, 0.44]], [[0.33, 0.17], [0.33, 0.7], [0.18, 0.84], [-0.18, 0.84], [-0.35, 0.7], [-0.35, 0.44]]];
/** The hinge of the armour, and how far it swings. */
const HINGE = [-0.46, 0.42], WIDE = 1.08;
/** By how much the hull is narrower at its nose, each side. */
const SLIM = 0.13;
function armoured(m) {
  const C = steel(), o = SIEGE[1], at = (fn) => m.at(o.x, o.y, 0, 0, fn);
  foot(m, C);
  m.part('turn', 0, 0, 0, () => {
    cheeks(m, C, o, [[-0.95, 0.36], [0.95, 0.36], [0.95, 0.6], [-0.06, 1.72], [-0.2, 1.92], [-0.8, 1.92], [-0.95, 1.7]], 0.68, 0.95);
    bar(m, [0.86, 0.52, -0.75], [0.86, 0.52, 0.75], 0.4, 0.36, C.iron, 0.4, 0.36, C.edge);
  });
  for (const s of [-1, 1]) ram(m, C, `lift${s}`, [...o.lift[0], s * 0.2], [...o.lift[1], s * 0.2], 0.13, 'turn', 0.05);
  m.part('cradle', o.x, o.y, 0, () => at(() => {
    hull(m, [[-0.35, 0.36, -0.3, -0.52, 0.06], [-0.3, 0.4, -0.28, -0.56, 0.06], [2.2, 0.36, -0.28, -0.5, 0.06], [2.3, 0.3, -0.3, -0.46, 0.06]], [C.edge, C.iron, C.edge], [C.skin, C.skin]);
    for (const s of [-1, 1]) { m.cyl(0, 0, s * 0.62, 0.26, 0.14, 8, C.edge, { axis: 'z', bevel: 0.03, turn: TAU / 16 }); for (const x of [0.62, 1.95]) m.cyl(x, HINGE[0], s * HINGE[1], 0.13, 0.42, 8, C.edge, { axis: 'x', bevel: 0.03, turn: TAU / 16 }); }
  }), 'turn');
  m.part('gun', o.x, o.y, 0, () => at(() => {
    hull(m, [[-1.0, 0.56, 0.3, -0.1, 0.1, 0.08], [-0.95, 0.63, 0.38, -0.14, 0.12, 0.1], [-0.68, 0.66, 0.46, -0.44, 0.14, 0.2], [0.24, 0.66, 0.46, -0.26, 0.14, 0.05], [0.32, 0.58, 0.4, -0.24, 0.12, 0.05]], [C.edge, C.skin, C.skin, C.edge], [C.iron, C.iron]);
    chips(m, C, -0.4, 0.46, 0.31);
    const G = 0.1, w = 0.32, t = 0.33;
    for (const s of [-1, 1]) half(m, s, G, [[0.25, w, t, -0.28, 0.1], [2.6, w - 0.03, t - 0.02, -0.28, 0.1]], [C.black], [null, null]);
    m.box(1.4, -0.08, 0, 2.5, 0.3, 2 * G + 0.02, C.hole, { bevel: 0 });
    // the nose: a blunt wedge with the muzzle in it
    hull(m, [[2.46, 0.8, 0.42, -0.44, 0.2, 0.18], [2.5, 0.86, 0.46, -0.48, 0.22, 0.2], [2.68, 0.85, 0.46, -0.48, 0.22, 0.2], [3.3, 0.7, 0.2, -0.36, 0.08, 0.14]], [C.edge, C.skin, C.jacket], [C.iron, C.black]);
    m.box(3.3, -0.06, 0, 0.03, 0.42, 0.5, C.hole, { bevel: 0 });
  }), 'cradle');
  for (const s of [-1, 1]) {
    m.part(s < 0 ? 'left' : 'right', o.x, o.y + HINGE[0], s * HINGE[1], () => at(() => {
      const [out, inn] = SKIN, [a, b] = [0.36, 2.44];
      for (let i = 0; i + 1 < out.length; i++) { const l = (x, d) => shrink([out[i], out[i + 1], inn[i + 1], inn[i]].map(([y, z]) => [x, y, (z - (z > 0.5 ? SLIM * (x - a) / (b - a) : 0)) * s]), d); loft(m, [l(a, 0.02), l(a + 0.03, 0), l(b - 0.03, 0), l(b, 0.02)], [C.edge, i < 1 ? C.roof : C.skin, C.edge], [C.iron, C.iron]); }
      fins(m, C, a + 0.1, b - 0.1, 8, [[0.31, 0.42], [0.31, 0.69], [0.17, 0.82], [-0.17, 0.82], [-0.33, 0.69], [-0.33, 0.52]].map(([y, z]) => [y, z > 0.6 ? z - 0.11 : z]), 0.09, s);
      for (const x of [0.62, 1.95]) bar(m, [x, HINGE[0], s * HINGE[1]], [x, HINGE[0] + 0.08, s * 0.74], 0.36, 0.2, C.iron, 0.36, 0.2, C.edge);
    }), 'cradle');
    // the white lips: shut over the slot in peace, apart in war
    m.part(s < 0 ? 'lipL' : 'lipR', o.x, o.y, 0, () => at(() => { for (let i = 0; i < 2; i++) { const [p, q] = [lerp(0.36, 2.44, i / 2) + 0.01, lerp(0.36, 2.44, (i + 1) / 2) - 0.01]; pad(m, [[p, 0.33, s * 0.105], [q, 0.33, s * 0.105], [q, 0.33, s * 0.26], [p, 0.33, s * 0.26]], [0, 1, 0], 0, 0.11, C.white, C.worn, C.dark, 0.02); } }), 'gun');
    // one half of the shutter before the muzzle
    m.part(s < 0 ? 'shutL' : 'shutR', o.x + 3.3, o.y, s * 0.2, () => at(() => {
      const l = (x, d) => [[0.17 - d, 0.006], [0.17 - d, 0.36 - d], [0.1, 0.43 - d], [-0.22, 0.43 - d], [-0.3 + d, 0.35 - d], [-0.3 + d, 0.006]].map(([y, z]) => [x, y, z * s]);
      loft(m, [l(3.3, 0), l(3.36, 0), l(3.39, 0.025)], [C.jacket, C.edge], [C.iron, C.jacket]);
    }), 'gun');
  }
  for (const s of [-1, 1]) { cable(m, C, `feed${s}`, 0.1); m.part(`plug${s}`, 0, 0, 0, () => m.box(-0.1, 0.42, s * 1.14, 0.3, 0.16, 0.26, C.iron, { bevel: 0.04 }), 'turn'); }
  slotLight(m, o, 0.12, o.slot[0]);
}

export function buildSiege(k) {
  const m = new Mesher();
  [siege, armoured][k](m);
  return new Rig(`bifrost-${SIEGE[k].id}`, m, { cap: 1, glows: CHIP + 3, tints: 1, room: false });
}

// ---- how they move

/** The way they lie in peace: toward the top of the picture. */
export const HOME = -Math.PI / 2;
/** How steep the barrel stands when it points at a glass `far` tiles away and `high` over the floor: its line runs through the shaft. */
export const steep = (k, far, high) => Math.atan2(high - SIEGE[k].y, far - SIEGE[k].x);
const poseRam = (r, name, a, b, now) => { const p = [b[0] - a[0], b[1] - a[1]], q = [now[0] - a[0], now[1] - a[1]], l = Math.hypot(...q) / Math.hypot(...p) - 1; r.turn(`${name}b`, 0, 0, Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])).move(`${name}r`, p[0] * l, p[1] * l, 0); };
const about = (p, o, a) => { const [x, y] = [p[0] - o.x, p[1] - o.y]; return [o.x + x * Math.cos(a) - y * Math.sin(a), o.y + x * Math.sin(a) + y * Math.cos(a)]; };
/**
 * x, y, z; aim: the way it looks (radians, x to z); up 0-1 of `slope`, the angle it has to reach; open 0-1: armour and shutter; load 0-1, out 0-1: the
 * light; hot 0-1: the fins; kick 0-1: how far it is thrown back; chips: what is left of each.
 */
export function poseSiege(k, o, s) {
  const c = SIEGE[k], a = s.slope * s.up, r = o.put({ x: s.x, y: s.y, z: s.z }), long = c.slot[1] - c.slot[0], wide = 0.03 + 0.07 * s.load + 0.06 * s.out;
  r.turn('turn', 0, -(s.aim ?? HOME)).turn('cradle', 0, 0, a).move('gun', -c.kick * (s.kick ?? 0), 0, 0);
  for (const e of [-1, 1]) poseRam(r, `lift${e}`, ...c.lift, about(c.lift[1], c, a));
  if (k === 1) {
    const w = smooth(s.open);
    r.turn('left', -WIDE * w, 0, 0).turn('right', WIDE * w, 0, 0).move('shutL', 0, 0, -0.27 * w).move('shutR', 0, 0, 0.27 * w).move('lipL', 0, 0, 0.098 * (1 - w)).move('lipR', 0, 0, -0.098 * (1 - w));
  }
  // the cables follow the breech
  const back = c.kick * (s.kick ?? 0), to = (x, y) => about([c.x + x - back, c.y + y], c, a);
  for (const e of [-1, 1]) {
    if (k === 0) { const p = to(-0.22, -0.16), q = to(0.2, -0.2); poseCable(r, `feed${e}`, [0.72, 0.48, e * 1.12], [0.72, 1.05, e * 1.14], [...q, e * 1.14], [...p, e * 1.1]); }
    else { const p = to(-0.72, 0), q = to(-0.74, -0.02); poseCable(r, `feed${e}`, [-0.1, 0.48, e * 1.14], [-0.1, 1.1, e * 1.2], [...q, e * 1.25], [...p, e * 0.6]); }
  }
  r.size('light', long * Math.max(smooth(s.load / 0.8), s.out, 0.001), wide * 1.6, Math.min(0.19, wide * 1.4));
  for (let i = 0; i < 3; i++) r.glow(CHIP + i, 0.1 + 1.5 * smooth((s.load - 0.04 - 0.3 * i) / 0.16) * (s.chips?.[i] ?? 1));
  r.glow(LIGHT, s.load + s.out > 0 ? 1.2 + 1.6 * s.load + 5 * s.out : 0).glow(HEAT, 0.12 + 2.4 * (s.hot ?? 0)).done();
}
