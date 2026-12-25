// Reinforced concrete, the step after granite [director 2026-12-24]: straight, clean, smooth concrete, light grey and matt,
// one body with crisp edges and a small even chamfer. No iron on it and no joints. Its bars show only while it is made,
// where it is battered, and where it has been broken through.
//   layTile(x, y, look) -> a Mesher in the places of the map, as in wall.js. look = that of wall.js, and strong(x, y): this
//     tile is concrete. It depends on nothing farther away than wall.js's REACH.
//   pour(x, y, look) -> what is seen while a tile of granite becomes concrete: { bars, wet, late, from }; see ../../pour.ts.
import { Mesher, mixPaint, paint, tone } from './geo.js';
import { around, FRONT, lay, SIDES } from './body.js';
import { gone, hitOf, lump, REACH } from './wall.js';
import { hash2, rng, vnoise } from '../core/rng.js';
import { WALL_H } from '../view/dims.js';

const TAU = Math.PI * 2;
/** So many tiles long is one form. */
const FORM = 2.4;
/** This roughness is the mark of smooth concrete for the shader (gl/rock.ts). */
const CAST = 0.93;
export const GREY = paint('#8e908f', CAST), CHAMFER = paint('#9fa19f', CAST);
/** Outside, the front lies in the cold shade of the sky; its paint makes up for that. */
const FACE = paint('#85817a', CAST), SHADED = paint('#bdb09e', CAST), WET = paint('#3a3e41', 0.42);
const FRESH = paint('#9b9d9c', 1), INSIDE = paint('#545555', 1), RUST = paint('#553526', 0.85, 0.1);
/** The outer chamfer toward the player lies in the cold shade of the sky, and would be a blue line along the wall. */
const SUNLESS = paint('#aaa59c', CAST);
/** The profile, see body.js: the chamfer, and the flat top. */
const SHAPE = { out: [[0, 0.93, CHAMFER], [0.065, 0.985, GREY], [0.5, 0.985, null]] };

/** Its tone changes only very softly, over several tiles. */
export const cast = (x, z, P = GREY) => tone(P, 0.94 + 0.12 * vnoise(x * 0.45 + 3, z * 0.45, 181));

/** Its front: poured in two lifts between large forms, whose edges one can just make out. */
export const poured = ({ X, x0, x1, out, plank }) => {
  const P = out ? SHADED : FACE;
  plank(x0, x1, 0, 1, P);
  plank(x0, x1, 0.45, 0.475, tone(P, 0.84), 0.003);
  plank(x0, x1, 0.475, 0.5, tone(P, 1.1), 0.003);
  for (let k = Math.floor(X / FORM); k * FORM < X + 1; k++) if (k * FORM >= X) plank(k * FORM, k * FORM + 0.016, 0.03, 1, tone(P, 0.86), 0.004);
};

export function layTile(X, Y, look) {
  const { at, hurt } = look, m = new Mesher(), wall = (x, y) => at(x, y) === 'wall';
  if (at(X, Y) === 'wreck') return breach(m, X, Y, wall);
  const hits = [];
  for (let y = Y - REACH; y <= Y + REACH; y++) for (let x = X - REACH; x <= X + REACH; x++) if (wall(x, y) && hurt(x, y)) hits.push(hitOf(x, y, hurt(x, y), at));
  const near = hits.filter((h) => Math.hypot(h.x - X - 0.5, h.z - Y - 0.5) < h.r + 0.75), broken = near.length > 0, lost = (x, z) => gone(near, x, z);
  // Broken open: raw, but one hollow and no heap of triangles.
  const paintOf = (P, x, z, g, to) => (g <= 0 ? cast(x, z, P === CHAMFER && to?.[1] > 0 && to[2] ? SUNLESS : P) : tone(mixPaint(FRESH, INSIDE, Math.min(1, g * 2.6)), 1 - Math.min(0.55, g) + 0.1 * (vnoise(x * 9, z * 9, 193) - 0.5)));
  lay(m, around(X, Y, look, look.strong), SHAPE, { paintOf, face: FACE, front: poured, ...(broken ? { lost, fine: 10 } : {}) });
  for (const h of near) if (Math.floor(h.x) === X && Math.floor(h.z) === Y) wound(m, X, Y, h, at, lost);
  return m;
}

const bar = (m, pts, r, k = 1) => m.tube(pts.map(([x, y, z]) => [x, y, z, r]), 4, RUST, { paintFn: (i, up) => tone(RUST, k * (0.55 + 0.55 * Math.max(0, up)) * (0.88 + 0.24 * hash2(i, Math.round(r * 1e3), 5))) });
/** What a hole lays bare: the bars, bent and torn; and crumbs. */
export function wound(m, X, Y, h, at, lost) {
  const r = rng(h.seed + 3), n = h.hurt === 1 ? 2 : 3;
  for (let i = 0; i < n; i++) for (const along of h.hurt === 1 && i > 0 ? [0] : [0, 1]) {
    const o = (i - (n - 1) / 2) * 0.2 + (r() - 0.5) * 0.05, L = Math.min(0.48, h.r * 1.1), sag = 0.05 + 0.12 * r() * h.hurt, out = (r() - 0.5) * (0.12 + 0.1 * h.hurt), torn = h.hurt > 1 && r() < 0.4, hold = (v) => Math.max(0.06, Math.min(0.94, v));
    const P = (t, y, b) => [X + hold(h.x - X + (along ? t : o + b)), y, Y + hold(h.z - Y + (along ? o + b : t))];
    bar(m, [P(-L, 0.86, 0), P(-L * 0.4, 0.86 - sag * 0.6, out * 0.6), ...(torn ? [P(L * 0.1, 0.98, out * 1.4), P(L * 0.25, 1.1, out * 2)] : [P(L * 0.2, 0.86 - sag, out), P(L, 0.86, 0)])], 0.034, along ? 1.15 : 0.9);
  }
  for (let i = 0; i < 2 + h.hurt; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * h.r * 1.2, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, on = at(Math.floor(x), Math.floor(z));
    if (on !== 'door') lump(m, x, on === 'wall' ? WALL_H - 0.04 - lost(x, z) * WALL_H : 0, z, 0.03 + r() * 0.045, Math.floor(r() * 1e6), 0.6, tone(FRESH, 0.65 + 0.3 * r()));
  }
}
/** Broken through: rubble one can walk over, and the bars that hang out of what still stands beside it. */
export function breach(m, X, Y, wall) {
  const r = rng(Math.floor(hash2(X, Y, 71) * 1e6) + 5);
  m.fan(Array.from({ length: 14 }, (_, i) => { const a = -(i / 14) * TAU, d = 0.5 + 0.09 * r(); return [X + 0.5 + Math.cos(a) * d, 0.012, Y + 0.5 + Math.sin(a) * d]; }), tone(INSIDE, 0.45));
  for (let i = 0; i < 28; i++) {
    const big = i < 9, s = big ? 0.1 + r() * 0.1 : 0.035 + r() * 0.06, wide = big ? 0.74 : 1.25, x = X + 0.5 + (r() - 0.5) * wide, z = Y + 0.5 + (r() - 0.5) * wide, seed = Math.floor(r() * 1e6);
    if (!wall(Math.floor(x), Math.floor(z))) lump(m, x, big ? r() * 0.08 : 0, z, s, seed, 0.5, tone(mixPaint(FRESH, INSIDE, r() * 0.8), 0.85));
  }
  const beside = SIDES.filter(([dx, dy]) => wall(X + dx, Y + dy));
  for (const [dx, dy] of beside) for (const k of [-1, 0, 1]) {
    const o = k * 0.24 + (r() - 0.5) * 0.06, len = 0.26 + r() * 0.24, turn = (r() - 0.5) * 0.4, P = (t, y, s) => [X + 0.5 + dx * (0.5 - t) - dy * (o + s), y, Y + 0.5 + dy * (0.5 - t) + dx * (o + s)];
    bar(m, [P(-0.02, 0.62, 0), P(len * 0.45, 0.6, turn * 0.2), P(len * 0.85, 0.44, turn * 0.7), P(len, 0.24 + r() * 0.12, turn)], 0.036, 1.1);
  }
  return m;
}

/** In small pieces, for it runs together piece by piece. Outside it makes up for the cold shade, as SHADED does. */
const wetFront = ({ x0, x1, out, plank }) => {
  const P = out ? paint('#5c564e', 0.6) : tone(WET, 0.8), w = (x1 - x0) / 12;
  for (let i = 0; i < 12; i++) for (const q of [0, 0.25, 0.5, 0.75]) plank(x0 + i * w, x0 + (i + 1) * w, q, q + 0.25, P, 0.012);
};
/**
 * The moment in which granite becomes concrete, in two pieces that ../../pour.ts moves: the bars that come up out of the
 * stone, and the wet concrete that rises between the straight edges it will have. Of each point of it: `late` = how long it
 * waits, 0..1, and `from` = the height it comes from. look = as it will be then.
 */
export function pour(X, Y, look) {
  const { wall } = around(X, Y, look, look.strong), r = 0.034, bars = new Mesher(), wet = new Mesher(), up = (wall(0, -1) || wall(0, 1)) && !(wall(-1, 0) || wall(1, 0));
  const P = (a, y, b) => (up ? [X + b, y, Y + a] : [X + a, y, Y + b]);
  for (const b of [0.27, 0.5, 0.73]) bar(bars, [P(0.06, 1.13, b), P(0.94, 1.13, b)], r);
  for (const a of [0.17, 0.39, 0.61, 0.83]) { bar(bars, [P(a, 1.18, 0.17), P(a, 1.18, 0.83)], r, 1.1); for (const b of [0.27, 0.73]) bar(bars, [P(a, 0.6, b), P(a + 0.01, 1.4, b)], r, 1.25); }
  lay(wet, around(X, Y, look, look.strong), SHAPE, { fine: 12, face: tone(WET, 0.8), front: wetFront, paintOf: (Q, x, z) => tone(Q === GREY || Q === CHAMFER ? WET : Q, 0.9 + 0.2 * vnoise(x * 3, z * 3, 202)) });
  // It wells up at two or three places and runs together.
  const wells = [0, 1, 2].map((i) => [X + 0.2 + 0.6 * hash2(X * 3 + i, Y, 204), Y + 0.2 + 0.6 * hash2(X, Y * 3 + i, 205), 0.15 * i]), late = [], from = [];
  for (let i = 0; i < wet.p.length; i += 3) {
    const [x, z] = [wet.p[i], wet.p[i + 2]];
    late.push(Math.min(1, Math.max(0, Math.min(...wells.map(([a, b, t]) => Math.hypot(x - a, z - b) * 1.15 + t)) + 0.4 * (vnoise(x * 5, z * 5, 206) - 0.5))));
    // Its sides grow from the deck, its top comes up out of the stone.
    from.push(wet.n[i + 1] < 0.5 && !(wet.n[i + 2] > 0.5 && z < Y + 1 - FRONT + 0.03) ? 0 : 0.8);
  }
  return { bars, wet, late, from };
}
