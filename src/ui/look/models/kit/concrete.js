// Reinforced concrete, the step after granite [director 2026-12-24]: poured concrete, grey and rough, with the marks of its
// boards and pores in large patches; along every open side black iron is laid over its edge, worn and uneven, as it comes
// from the hammer. The iron runs on from tile to tile and grips the granite at both ends of a piece: it never closes to a
// frame. All tiles of concrete that touch are one mass.
//   layTile(x, y, look) -> a Mesher in the places of the map, as in wall.js. look = that of wall.js, and strong(x, y): this
//     tile is concrete. It depends on nothing farther away than wall.js's REACH.
//   pour(x, y, look) -> what is seen while a tile of granite becomes concrete: { bars, wet, iron }; see ../../pour.ts.
import { Mesher, mixPaint, paint, tone } from './geo.js';
import { gone, hitOf, lump, REACH } from './wall.js';
import { hash2, rng, vnoise } from '../core/rng.js';
import { WALL_H } from '../view/dims.js';

const TAU = Math.PI * 2;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]], ACROSS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** These two roughnesses are the marks of cast concrete for the shader (gl/rock.ts): its boards ran along x, or along z. */
const CAST = { x: 0.93, z: 0.95 };
const GREY = paint('#97958d', CAST.x), DARK = paint('#7f7d76', CAST.x), LIGHT = paint('#a5a299', CAST.x), WET = paint('#3f3d39', 0.5);
const FRESH = paint('#a5a096', 1), INSIDE = paint('#5a564f', 1);
export const IRON = paint('#292725', 0.78, 0.15), WORN = paint('#5a5550', 0.6, 0.25), BROWN = paint('#38281f', 0.9, 0.05), RUST = paint('#553526', 0.85, 0.1);
/** A little paler where a gun stands: the dark gun shows on it. */
const SEAT = 1.14;

/** The tone of the concrete here: a few large patches, one pouring darker than the other. */
export function cast(x, z, along = 'x') {
  const big = vnoise(x * 0.7 + 3, z * 0.7, 181) * 0.65 + vnoise(x * 2.1, z * 2.1, 182) * 0.35, P = tone(big < 0.5 ? mixPaint(GREY, DARK, Math.min(1, (0.5 - big) * 4)) : mixPaint(GREY, LIGHT, Math.min(1, (big - 0.5) * 4)), 0.92 + 0.16 * vnoise(x * 5, z * 5, 183));
  P.r = CAST[along];
  return P;
}
const swell = (x, z) => WALL_H - 0.012 + 0.03 * (vnoise(x * 1.9, z * 1.9, 184) - 0.5) + 0.014 * (vnoise(x * 6, z * 6, 185) - 0.5);
/** Iron here: black, brown in places, rubbed bare where the hand and the weather reach it. `k` = how far up the edge. */
export function iron(x, z, k) {
  const n = vnoise(x * 4.3, z * 4.3, 186), P = mixPaint(IRON, BROWN, Math.max(0, vnoise(x * 1.6, z * 1.6, 187) - 0.45) * 1.6);
  return tone(mixPaint(P, WORN, Math.max(0, k * (n * 1.7 - 0.45))), 0.8 + 0.45 * vnoise(x * 9, z * 9, 188));
}

const around = ({ at, strong }, X, Y) => {
  const wall = (x, y) => at(x, y) === 'wall', same = (x, y) => wall(x, y) && strong(x, y);
  const open = SIDES.filter(([dx, dy]) => !wall(X + dx, Y + dy) && at(X + dx, Y + dy) !== 'door');
  return { wall, same, open };
};
/** Which way the boards of this tile ran: along the wall. */
const boards = (wall, X, Y) => ((wall(X, Y - 1) || wall(X, Y + 1)) && !(wall(X - 1, Y) || wall(X + 1, Y)) ? 'z' : 'x');

export function layTile(X, Y, look) {
  const { at, hurt, seat } = look, m = new Mesher(), { wall, same, open } = around(look, X, Y);
  if (at(X, Y) === 'wreck') return breach(m, X, Y, wall);
  const hits = [];
  for (let y = Y - REACH; y <= Y + REACH; y++) for (let x = X - REACH; x <= X + REACH; x++) if (wall(x, y) && hurt(x, y)) hits.push(hitOf(x, y, hurt(x, y), at));
  const near = hits.filter((h) => Math.hypot(h.x - X - 0.5, h.z - Y - 0.5) < h.r + 0.75), lost = near.length > 0 ? (x, z) => gone(near, x, z) : () => 0;
  const along = boards(wall, X, Y), gun = seat(X, Y);

  // ---- the top
  const n = near.length > 0 ? 11 : 6, pts = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const inside = i > 0 && j > 0 && i < n && j < n, x = X + i / n + (inside ? (hash2(X * 31 + i, Y * 31 + j, 189) - 0.5) * 0.4 / n : 0), z = Y + j / n + (inside ? (hash2(X * 31 + i, Y * 31 + j, 190) - 0.5) * 0.4 / n : 0), w = lost(x, z);
    pts.push({ x, z, w, y: swell(x, z) - w * WALL_H, id: -1 });
  }
  const vert = (p) => {
    if (p.id < 0) { const e = 0.04, k = gun ? 1 + (SEAT - 1) * Math.min(1, Math.max(0, (0.5 - Math.hypot(p.x - X - 0.5, p.z - Y - 0.5)) / 0.08)) : 1; p.id = m.v(p.x, p.y, p.z, (swell(p.x - e, p.z) - swell(p.x + e, p.z)) / e, 1, (swell(p.x, p.z - e) - swell(p.x, p.z + e)) / e, tone(cast(p.x, p.z, along), k)); }
    return p.id;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [pts[(j + 1) * (n + 1) + i], pts[(j + 1) * (n + 1) + i + 1], pts[j * (n + 1) + i + 1], pts[j * (n + 1) + i]];
    if (a.w + b.w + c.w + d.w === 0) { m.q(vert(a), vert(b), vert(c), vert(d)); continue; }
    const t = (p, q, r, s) => { const deep = (p.w + q.w + r.w) / 3; m.tri([p.x, p.y, p.z], [q.x, q.y, q.z], [r.x, r.y, r.z], tone(mixPaint(FRESH, INSIDE, Math.min(1, deep * 2.4)), 1.02 - Math.min(0.6, deep) + 0.28 * (hash2(X * 97 + i, Y * 97 + j, s) - 0.5))); };
    if (hash2(X * 17 + i, Y * 17 + j, 191) < 0.5) { t(a, b, c, 193); t(a, c, d, 194); } else { t(a, b, d, 193); t(b, c, d, 194); }
  }

  // ---- the sides
  for (const [dx, dy] of SIDES) {
    const next = at(X + dx, Y + dy);
    if (same(X + dx, Y + dy)) continue;
    if (next === 'wall') { lip(m, X, Y, dx, dy, along, lost); continue; }
    const parts = near.length > 0 ? 6 : 2;
    for (let k = 0; k < parts; k++) {
      const P = (t) => (dx ? [X + (dx + 1) / 2, dx > 0 ? Y + 1 - t : Y + t] : [dy > 0 ? X + t : X + 1 - t, Y + (dy + 1) / 2]), [p, q] = [P(k / parts), P((k + 1) / parts)];
      const V = ([x, z], up) => m.v(x, up ? Math.max(0, 0.97 - lost(x, z) * WALL_H) : 0, z, dx, 0.3, dy, tone(cast(x, z, 'x'), (dy > 0 ? 0.42 : 0.62) * (up ? 1 : 0.55))), [a, b, c, d] = [V(p, 0), V(q, 0), V(q, 1), V(p, 1)];
      m.q(a, b, c, d);
    }
  }
  // A tile that stands alone has its two irons and no shoes: with four of each it would be a crate.
  const alone = open.length === 4;
  for (const [dx, dy] of open) if (!alone || dy !== 0) band(m, X, Y, dx, dy, look, lost);
  if (!alone) corners(m, X, Y, look, lost);
  for (const h of near) if (Math.floor(h.x) === X && Math.floor(h.z) === Y) wound(m, X, Y, h, at, lost);
  return m;
}

/** Where granite follows, the pouring has run a little way over it, here more and there less. */
function lip(m, X, Y, dx, dy, along, lost) {
  const n = 6, rows = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = X + (dx ? (dx + 1) / 2 : t), z = Y + (dy ? (dy + 1) / 2 : t), o = 0.015 + 0.06 * vnoise(x * 5, z * 5, 195), w = lost(x, z) * WALL_H, P = cast(x, z, along);
    rows.push([m.v(x, swell(x, z) - w, z, 0, 1, 0, P), m.v(x + dx * o, 0.985 - w, z + dy * o, dx, 1, dy, tone(P, 0.92)), m.v(x + dx * (o + 0.02), 0.9 - w, z + dy * (o + 0.02), dx, 0.4, dy, tone(P, 0.5))]);
  }
  for (let k = 0; k < n; k++) for (const i of [0, 1]) { const [a, b] = dx > 0 || dy < 0 ? [rows[k + 1], rows[k]] : [rows[k], rows[k + 1]]; m.q(a[i + 1], b[i + 1], b[i], a[i]); }
}

const WIDE = (x, z) => 0.155 + 0.05 * vnoise(x * 1.7, z * 1.7, 196) + 0.022 * vnoise(x * 6, z * 6, 197);
/** The iron along one open side. It depends on the place alone, so that it runs on over the border. */
function band(m, X, Y, dx, dy, look, lost) {
  const { same, wall } = around(look, X, Y), front = dy > 0, [px, pz] = dx ? [0, 1] : [1, 0], ends = [-1, 1].map((s) => [X + px * s, Y + pz * s]);
  const line = [];
  // Over granite the iron runs on a little and is beaten flat; else it ends with the tile.
  const grip = (s) => wall(...ends[(s + 1) / 2]) && !same(...ends[(s + 1) / 2]) && look.at(ends[(s + 1) / 2][0] + dx, ends[(s + 1) / 2][1] + dy) !== 'wall';
  const reach = (s, k) => 0.13 + 0.07 * hash2(X * 3 + s, Y * 3 + (dx || dy * 2), 198 + k);
  if (grip(-1)) { const r = reach(-1, 0); line.push([-r, 0.35], [-r + 0.035, 0.8]); }
  for (let k = 0; k <= 5; k++) line.push([k / 5, 1]);
  if (grip(1)) { const r = reach(1, 0); line.push([1 + r - 0.035, 0.8], [1 + r, 0.35]); }
  const rows = line.map(([t, k], at) => {
    const x = X + (dx ? (dx + 1) / 2 : t), z = Y + (dy ? (dy + 1) / 2 : t), w = (front ? 0.045 : 0) + WIDE(x, z), up = 0.012 * vnoise(x * 5, z * 5, 199), off = lost(x - dx * 0.05, z - dy * 0.05) > 0.03 ? lost(x - dx * 0.05, z - dy * 0.05) * WALL_H + 0.03 : 0, last = at === 0 || at === line.length - 1;
    // Beaten round over the edge: from the side up, over it and down to the concrete.
    return [[-0.022, front ? 0.6 : 0.78, 0, 1, 0.3], [-0.024, 0.95, 0.75, 1, 0.8], [0.03, 1.035, 1, 0.45, 1], [0.03 + (w - 0.03) * k, 1.03, 0.55, -0.3, 1], [0.045 + (w - 0.03) * k, 0.98, 0, -1, 0.35]].map(([d, y, bare, nd, ny]) => {
      const e = (1 - k) * w * 0.35 * (d > 0.03 ? 0 : 1);
      return m.v(x - dx * (d + e), y + up - off - (last && k < 1 ? 0.045 : 0), z - dy * (d + e), dx * nd, ny, dy * nd, tone(iron(x - dx * d, z - dy * d, bare), front ? 0.62 : 1));
    });
  });
  for (let i = 0; i + 1 < rows.length; i++) { const [a, b] = dx > 0 || dy < 0 ? [rows[i + 1], rows[i]] : [rows[i], rows[i + 1]]; for (let k = 0; k < 4; k++) m.q(a[k], b[k], b[k + 1], a[k + 1]); }
}

/** On an outer corner a heavy shoe, on an inner one a small piece that takes the iron round it. */
function corners(m, X, Y, look, lost) {
  const { wall, same } = around(look, X, Y), out = (x, y) => !wall(x, y) && look.at(x, y) !== 'door';
  for (const [dx, dy] of ACROSS) {
    const x = X + (dx + 1) / 2, z = Y + (dy + 1) / 2, front = dy > 0 ? 0.72 : 1;
    if (lost(x - dx * 0.1, z - dy * 0.1) > 0.02) continue;
    const plate = (a, high) => {
      // Not quite square, and its inner corner is cut off.
      const h = (k) => (hash2(X * 7 + dx, Y * 7 + dy, 200 + k) - 0.5) * 0.05;
      const o = [[-0.028, -0.028], [a + h(0), -0.026], [a * 0.98 + h(1), a * 0.55 + h(2)], [a * 0.6 + h(3), a * 0.95 + h(4)], [-0.026, a + h(5)]].map(([p, q]) => [x - dx * p, z - dy * q]);
      m.prism(o, 0.6, high, tone(iron(x, z, 0.4), front), { bevel: 0.03, top: tone(iron(x - dx * 0.1, z - dy * 0.1, 0.55), front), side: tone(IRON, 0.8 * front) });
    };
    if (out(X + dx, Y) && out(X, Y + dy)) plate(same(X - dx, Y) || same(X, Y - dy) ? 0.31 : 0.2, 1.065);
    else if (wall(X + dx, Y) && wall(X, Y + dy) && out(X + dx, Y + dy) && (same(X + dx, Y) || same(X, Y + dy))) plate(0.19, 1.045);
  }
}

const bar = (m, pts, r, k = 1) => m.tube(pts.map(([x, y, z]) => [x, y, z, r]), 4, RUST, { paintFn: (i, up) => tone(RUST, k * (0.55 + 0.55 * Math.max(0, up)) * (0.88 + 0.24 * hash2(i, Math.round(r * 1e3), 5))) });
/** What a hole lays bare: the bars, bent and torn; and crumbs. */
function wound(m, X, Y, h, at, lost) {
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
/** Broken through: rubble one can walk over, the bars that hang out of what still stands beside it, and a length of the iron. */
function breach(m, X, Y, wall) {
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
  for (const s of [-1, 1]) m.at(X + 0.5 + s * 0.3, 0.12, Y + 0.5 + s * 0.24, r() * 1.2 - 0.6 + (s > 0 ? 1.4 : 0), () => m.box(0, 0, 0, 0.4, 0.07, 0.15, tone(IRON, 1.2), { bevel: 0.025 }), 0.2 * s, 0.24);
  return m;
}

/**
 * The moment in which granite becomes concrete, in three pieces that ../../pour.ts moves: the bars that come up out of the
 * stone, the wet concrete that rises between them, and the iron that comes down on it. look = as it will be then.
 */
export function pour(X, Y, look) {
  const { open, wall } = around(look, X, Y), r = 0.036, bars = new Mesher(), wet = new Mesher(), top = new Mesher(), up = boards(wall, X, Y) === 'z';
  const P = (a, y, b) => (up ? [X + b, y, Y + a] : [X + a, y, Y + b]);
  for (const b of [0.27, 0.5, 0.73]) bar(bars, [P(0.06, 1.13, b), P(0.94, 1.13, b)], r);
  for (const a of [0.17, 0.39, 0.61, 0.83]) { bar(bars, [P(a, 1.18, 0.17), P(a, 1.18, 0.83)], r, 1.1); for (const b of [0.27, 0.73]) bar(bars, [P(a, 0.6, b), P(a + 0.01, 1.4, b)], r, 1.25); }
  const n = 8, y = (x, z) => 1.0 + 0.03 * vnoise(x * 3, z * 3, 201);
  // It is round where nothing holds it.
  const falls = (i, j) => (open.some(([dx, dy]) => (dx > 0 ? i === n : dx < 0 ? i === 0 : dy > 0 ? j === n : j === 0)) ? 0.24 : 0);
  const ids = Array.from({ length: (n + 1) ** 2 }, (_, k) => { const [i, j] = [k % (n + 1), Math.floor(k / (n + 1))], x = X + i / n, z = Y + j / n, e = 0.05; return wet.v(x, y(x, z) - falls(i, j), z, (y(x - e, z) - y(x + e, z)) / e, 1, (y(x, z - e) - y(x, z + e)) / e, tone(WET, 0.85 + 0.35 * vnoise(x * 3, z * 3, 202))); });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) wet.q(ids[(j + 1) * (n + 1) + i], ids[(j + 1) * (n + 1) + i + 1], ids[j * (n + 1) + i + 1], ids[j * (n + 1) + i]);
  for (const [dx, dy] of open) if (open.length < 4 || dy !== 0) band(top, X, Y, dx, dy, look, () => 0);
  if (open.length < 4) corners(top, X, Y, look, () => 0);
  return { bars, wet, iron: top };
}
