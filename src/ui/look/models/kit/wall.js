// The wall: grey granite [director 2026-12-24]. All walls that touch are ONE mass; its top is one rough surface that runs
// on over every tile border. No joints, no steel, no shine. Where it stands open to the south one sees its front: low
// courses of large blocks, the real upright face and a strip of the rim above it, both as dark as any front in the picture.
//   layTile(x, y, look) -> a Mesher: the geometry of one tile, in the places of the map. look = { at(x, y): 'wall',
//     'wreck', 'door' or null; hurt(x, y): 0..3; seat(x, y): a gun stands there }. It depends on nothing farther away
//     than REACH tiles, and on its borders it has the same points as its neighbours: so a tile can be laid anew alone.
//   build, pose: one block by itself, for a plan.
import { Mesher, mixPaint, paint, shardFaces, tone } from './geo.js';
import { Rig } from './rig.js';
import { hash2, rng, vnoise } from '../core/rng.js';
import { WALL_H } from '../view/dims.js';

const TAU = Math.PI * 2;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** What stands so many tiles away can change how a tile is laid. */
export const REACH = 1;
/** How high the body inside is that throws the shadow: low where the rock has broken out, or it would fill the hole; and how far it stays behind an open side. */
export const CORE = { whole: 0.88, struck: 0.2, inset: 0.06 };
/** Where the surface has its points, in one tile: close together at both edges, where it turns over the rim. */
const CUTS = [0, 0.03, 0.08, 0.16, 0.27, 0.42, 0.58, 0.73, 0.84, 0.92, 0.97, 1], N = CUTS.length - 1, W = N + 1;
/** Close together only at an end where a side of the wall runs; else evenly, or the tile border would show. */
const cut = (k, first, last) => ((k * 2 < N ? first : last) ? CUTS[k] : k / N);

/** The plain tone, what its large patches turn to, and where it has just broken. */
const ROCK = paint('#6f6e6c', 1), COLD = paint('#616263', 1), WARM = paint('#7b7771', 1), FRESH = paint('#a19e98', 1);
/** How much paler the rock is where a gun stands on it: there it is dressed flat, and the dark gun shows on it. */
const SEAT = 1.25;
/** The front: how far its painted part reaches into the tile, and how far that falls toward the edge. */
const FACE = 0.17, FALL = 0.035;
/** By stage of damage: how wide the rock has broken out, how deep (1 = down to the floor), how many cracks run on. */
const BROKEN = { 1: [0.34, 0.24, 2], 2: [0.5, 0.45, 3], 3: [0.74, 0.7, 3] };

function colour(x, z) {
  const big = vnoise(x * 0.55 + 7, z * 0.55, 81) * 0.65 + vnoise(x * 1.7, z * 1.7, 82) * 0.35;
  return tone(big < 0.5 ? mixPaint(ROCK, COLD, Math.min(1, (0.5 - big) * 3)) : mixPaint(ROCK, WARM, Math.min(1, (big - 0.5) * 3)), 0.85 + 0.3 * big);
}
const uneven = (x, z) => 0.055 * vnoise(x * 2.3, z * 2.3, 85) + 0.025 * vnoise(x * 6.3, z * 6.3, 86) - 0.02;

/** Where a struck tile has broken: at a side that stands open, if it has one. */
export function hitOf(x, y, hurt, at) {
  const open = SIDES.filter(([dx, dy]) => at(x + dx, y + dy) === null);
  const [dx, dy] = open.length > 0 ? open[Math.floor(hash2(x, y, 41) * open.length)] : [0, 0], u = (hash2(x, y, 42) - 0.5) * 0.4, [r, deep, cracks] = BROKEN[hurt];
  return { x: x + 0.5 + dx * 0.4 + dy * u, z: y + 0.5 + dy * 0.4 + dx * u, dx, dy, r, deep, cracks, hurt, seed: Math.floor(hash2(x, y, 43) * 1e6) };
}

/** How far the rock is gone here, 0 to 1 of its height. It breaks in steps, not in a bowl. */
export function gone(hits, x, z) {
  let most = 0;
  for (const h of hits) {
    if (Math.abs(x - h.x) > 1 || Math.abs(z - h.z) > 1) continue;
    const far = Math.hypot(x - h.x, z - h.z);
    // Farther than it can reach at its roughest: the noise need not be asked.
    if (far > h.r * 1.2801) continue;
    const d = far / (h.r * (0.72 + 0.56 * vnoise(x * 4, z * 4, 44)));
    if (d < 1) most = Math.max(most, h.deep * Math.min(1, (1 - d) * 2.6) * (0.72 + 0.4 * vnoise(x * 7, z * 7, 45)));
  }
  return most;
}

export function layTile(X, Y, { at, hurt, seat }) {
  const m = new Mesher();
  const solid = (x, y) => at(x, y) === 'wall';
  if (at(X, Y) === 'wreck') return breach(m, X, Y, solid);

  const hits = [];
  for (let y = Y - REACH; y <= Y + REACH; y++) for (let x = X - REACH; x <= X + REACH; x++) if (solid(x, y) && hurt(x, y)) hits.push(hitOf(x, y, hurt(x, y), at));
  const near = hits.some((h) => Math.hypot(h.x - X - 0.5, h.z - Y - 0.5) < h.r + 0.75);
  const lost = (x, z) => (near ? gone(hits, x, z) : 0);
  const pale = seat(X, Y) ? (x, z) => Math.min(1, Math.max(0, (0.475 + 0.03 * vnoise(x * 5, z * 5, 96) - Math.hypot(x - X - 0.5, z - Y - 0.5)) / 0.05)) : () => 0;

  // ---- the top
  const free = AROUND.filter(([dx, dy]) => !solid(X + dx, Y + dy)), front = !solid(X, Y + 1);
  /** Tiles to the nearest side that stands open, and the way in from it. */
  const edge = (u, v) => {
    let best = 9, ix = 0, iz = 0;
    if (free.length === 0) return [best, 0, 0];
    for (let i = 0; i < free.length; i++) {
      const dx = free[i][0], dy = free[i][1], a = dx > 0 ? 1 - u : dx < 0 ? u : 0, b = dy > 0 ? 1 - v : dy < 0 ? v : 0, d = Math.sqrt(a * a + b * b);
      if (d > best + 1e-9) continue;
      // On a border the way in is the same from both tiles that share the point.
      const wx = a > 0 ? -dx * a / d : d === 0 && (u === 0 || u === 1) ? Math.sign(u - 0.5 - dx) : 0;
      const wz = b > 0 ? -dy * b / d : d === 0 && (v === 0 || v === 1) ? Math.sign(v - 0.5 - dy) : 0;
      if (d < best - 1e-9) { best = d; ix = wx; iz = wz; } else if (d < best + 1e-9) { ix += wx; iz += wz; }
    }
    const l = Math.max(1, Math.hypot(ix, iz));
    return [best, ix / l, iz / l];
  };
  /** The rim rolls off, more here and less there, as a tool leaves it. */
  const high = (x, z, d) => {
    const k = d < 0.1 ? Math.max(0, 1 - d / (0.05 + 0.05 * vnoise(x * 2.7, z * 2.7, 87))) : 0;
    return WALL_H - 0.04 + uneven(x, z) - 0.075 * k * k;
  };
  const differ = (a, b, c, d) => solid(a, b) !== solid(c, d);
  /** Does a side of the wall run up or down (across: left or right) from this corner of the map? */
  const upDown = (cx, cy) => differ(cx - 1, cy, cx, cy) || differ(cx - 1, cy - 1, cx, cy - 1), across = (cx, cy) => differ(cx, cy - 1, cx, cy) || differ(cx - 1, cy - 1, cx - 1, cy);
  const T = [upDown(X, Y), upDown(X + 1, Y)], B = [upDown(X, Y + 1), upDown(X + 1, Y + 1)], L = [across(X, Y), across(X, Y + 1)], R = [across(X + 1, Y), across(X + 1, Y + 1)];
  const pts = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const u = cut(i, ...T) * (1 - j / N) + cut(i, ...B) * (j / N), v = cut(j, ...L) * (1 - i / N) + cut(j, ...R) * (i / N);
    let x = i === N ? X + 1 : X + u, z = j === N ? Y + 1 : Y + v;
    const [d, ix, iz] = edge(i === N ? 1 : u, j === N ? 1 : v);
    const inn = d < 0.14 ? (1 - d / 0.14) * (0.008 + 0.034 * vnoise(x * 3.1 + 5, z * 3.1, 88)) : 0;
    x += ix * inn; z += iz * inn;
    // Its points stand a little out of line inside, or they show as rows.
    if (i > 1 && j > 1 && i < N - 1 && j < N - 1) { x += (hash2(X * 31 + i, Y * 31 + j, 89) - 0.5) * 0.05; z += (hash2(X * 31 + i, Y * 31 + j, 90) - 0.5) * 0.05; }
    const w = lost(x, z);
    pts.push({ x, z, d, ix, iz, lost: w, y: high(x, z, d) - w * WALL_H, id: -1, c: null });
  }
  const vert = (p) => {
    if (p.id >= 0) return p.id;
    // The rim leans outward: the light tells the edge, no line does.
    const e = 0.03, k = Math.max(0, 1 - p.d / 0.075) * 0.75, hx = uneven(p.x + e, p.z) - uneven(p.x - e, p.z), hz = uneven(p.x, p.z + e) - uneven(p.x, p.z - e);
    return (p.id = m.v(p.x, p.y, p.z, -hx / (2 * e) - p.ix * k, 1, -hz / (2 * e) - p.iz * k, tone(colour(p.x, p.z), (1 - 0.1 * k) * (1 + (SEAT - 1) * pale(p.x, p.z)))));
  };
  const rows = front ? N - CUTS.findIndex((c) => c > FACE + 0.03) : N;
  for (let j = 0; j < rows; j++) for (let i = 0; i < N; i++) {
    const a = pts[(j + 1) * W + i], b = pts[(j + 1) * W + i + 1], c = pts[j * W + i + 1], d = pts[j * W + i];
    if (a.lost + b.lost + c.lost + d.lost === 0) { m.q(vert(a), vert(b), vert(c), vert(d)); continue; }
    // Broken: flat faces of fresh rock, each with its own light, darker the deeper.
    const t = (p, q, r, s) => {
      const deep = (p.lost + q.lost + r.lost) / 3, P = mixPaint((p.c ??= colour(p.x, p.z)), FRESH, Math.min(1, deep * 9) * (0.5 + 0.5 * hash2(X * 97 + i, Y * 97 + j, s)));
      m.tri([p.x, p.y, p.z], [q.x, q.y, q.z], [r.x, r.y, r.z], tone(P, 1.12 - Math.min(0.78, 1.5 * deep) + 0.16 * (hash2(X * 97 + i, Y * 97 + j, s + 2) - 0.5)));
    };
    if (hash2(X * 17 + i, Y * 17 + j, 92) < 0.5) { t(a, b, c, 93); t(a, c, d, 94); } else { t(a, b, d, 93); t(b, c, d, 94); }
  }

  // ---- the sides: only the south one is ever seen
  for (const [dx, dy] of SIDES) {
    if (solid(X + dx, Y + dy) || dy > 0) continue;
    const ids = Array.from({ length: W }, (_, k) => {
      const p = pts[dx > 0 ? k * W + N : dx < 0 ? k * W : k], P = colour(p.x + p.y, p.z);
      return [m.v(p.x, p.y, p.z, dx, 0.25, dy, tone(P, 0.86)), m.v(p.x, 0, p.z, dx, 0, dy, tone(P, 0.5))];
    });
    for (let k = 0; k < N; k++) { const [a, b] = dx > 0 || dy < 0 ? [ids[k + 1], ids[k]] : [ids[k], ids[k + 1]]; m.q(a[1], b[1], b[0], a[0]); }
  }
  if (front) frontOf(m, X, Y, lost, pts.slice(rows * W, (rows + 1) * W));

  // ---- cracks, and what has fallen
  for (const h of hits) if (Math.floor(h.x) === X && Math.floor(h.z) === Y) {
    const r = rng(h.seed), into = Math.atan2(-h.dy, -h.dx);
    for (let i = 0; i < h.cracks; i++) {
      let a = h.dx || h.dy ? into + (i - (h.cracks - 1) / 2) * 1.15 + (r() - 0.5) * 0.4 : r() * TAU, x = h.x + Math.cos(a) * h.r * 0.75, z = h.z + Math.sin(a) * h.r * 0.75;
      const way = [[x, z]];
      for (let k = 0; k < 3; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 0.12; z += Math.sin(a) * 0.12; way.push([x, z]); }
      crackAlong(m, way.filter(([p, q]) => solid(Math.floor(p), Math.floor(q))), 0.05, (p, q) => WALL_H - 0.028 + uneven(p, q) - gone(hits, p, q) * WALL_H);
    }
    for (let i = 0; i < 4 + 2 * h.hurt; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * h.r * 1.15, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d, on = at(Math.floor(x), Math.floor(z)), s = 0.03 + r() * 0.045, seed = Math.floor(r() * 1e6);
      if (on !== 'door') lump(m, x, on === 'wall' ? WALL_H - 0.05 - gone(hits, x, z) * WALL_H : 0, z, s, seed);
    }
  }
  return m;
}

/** A dark line that lies on the rock and runs out to nothing. */
function crackAlong(m, way, wide, y) {
  const P = tone(ROCK, 0.13);
  for (let i = 0; i + 1 < way.length; i++) {
    const [[a, b], [c, d]] = [way[i], way[i + 1]], l = Math.hypot(c - a, d - b) || 1, nx = -(d - b) / l, nz = (c - a) / l, [w, v] = [i, i + 1].map((k) => (wide / 2) * (1 - k / (way.length - 1)));
    m.quad([a + nx * w, y(a, b), b + nz * w], [c + nx * v, y(c, d), d + nz * v], [c - nx * v, y(c, d), d - nz * v], [a - nx * w, y(a, b), b - nz * w], [0, 1, 0], P);
  }
}
/** Angular pieces, one tile large, cut once: to cut them for every chip that falls would be most of the work. */
const PIECES = Array.from({ length: 12 }, (_, i) => shardFaces(rng(300 + i), 1, 1, 0.8, 6));
/** What broke off: such a piece of the same rock (or of `of`), turned about its upright and tilted a little. */
export function lump(m, x, y, z, s, seed, flat = 0.6, of = null) {
  const r = rng(seed), k = 0.25 + r() * 0.6, P = tone(of ?? mixPaint(colour(x, z), FRESH, k), 0.92 + 0.2 * r()), a = r() * TAU, [c, d] = [Math.cos(a), Math.sin(a)], [u, v] = [(r() - 0.5) * 0.6, (r() - 0.5) * 0.6];
  const at = (p) => { const X = (c * p[0] + d * p[2]) * s, Z = (c * p[2] - d * p[0]) * s; return [x + X, y + s * flat * (0.5 + p[1]) + u * X + v * Z, z + Z]; };
  for (const face of PIECES[Math.floor(r() * PIECES.length)]) {
    // What looks down is not seen.
    const pts = face.map(at);
    if (rises(pts)) m.fan(pts, P);
  }
}
/** Does this face look up, if only a little? */
function rises([a, b, c]) {
  return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > -1e-7;
}
/** Broken through: a low ragged stump of the same rock, and on it what broke off. */
function breach(m, X, Y, solid) {
  const r = rng(Math.floor(hash2(X, Y, 71) * 1e6) + 5), turn = r() * TAU;
  m.fan(Array.from({ length: 14 }, (_, i) => { const a = turn - (i / 14) * TAU, d = 0.5 + 0.09 * r(); return [X + 0.5 + Math.cos(a) * d, 0.012, Y + 0.5 + Math.sin(a) * d]; }), tone(ROCK, 0.34));
  for (let i = 0; i < 34; i++) {
    const big = i < 8, s = big ? 0.1 + r() * 0.1 : 0.035 + r() * 0.06, wide = big ? 0.72 : 1.3, x = X + 0.5 + (r() - 0.5) * wide, z = Y + 0.5 + (r() - 0.5) * wide, up = big ? r() * 0.09 : 0, seed = Math.floor(r() * 1e6);
    if (!solid(Math.floor(x), Math.floor(z))) lump(m, x, up, z, s, seed, 0.5);
  }
  return m;
}

/**
 * The front: one course on the rim, laid back so far that one sees it, and below it the real upright face with a second
 * one. Both take the light of an upright face, as the front of a rack or a bed does. `line` = the last points of the top.
 */
function frontOf(m, X, Y, lost, line) {
  const z1 = Y + 1, x0 = line[0].x, x1 = line[N].x, z0 = z1 - FACE, y1 = WALL_H - 0.03, high = (z) => y1 - ((z - z0) / FACE) * FALL, UP = [0, 0.3, 1], lift = 0.004;
  const V = (x, z, k, up = 0) => { const w = lost(x, z); return m.v(x, high(z) + up - w * WALL_H, z, ...UP, tone(w > 0 ? mixPaint(colour(x, z), FRESH, 0.6) : colour(x, z), k * (w > 0 ? 1.2 - 0.6 * w : 1))); };
  // From the top it rolls over into the front, then comes the bed in which the blocks lie.
  for (let i = 0; i + 1 < line.length; i++) {
    const over = (x) => m.v(x, high(z0) - lost(x, z0) * WALL_H, z0, 0, 1, 0.9, tone(colour(x, z0), 1.02)), [a, b] = [line[i], line[i + 1]], A = m.v(a.x, a.y, a.z, 0, 1, 0, colour(a.x, a.z)), C = m.v(b.x, b.y, b.z, 0, 1, 0, colour(b.x, b.z));
    m.q(over(a.x), over(b.x), C, A);
  }
  const strip = (l, r, za, zb, k, up) => {
    const parts = Math.max(1, Math.round((r - l) / 0.14)), row = Array.from({ length: parts + 1 }, (_, i) => { const x = l + ((r - l) * i) / parts; return [V(x, za, k, up), V(x, zb, k, up)]; });
    for (let i = 0; i < parts; i++) m.q(row[i][1], row[i + 1][1], row[i + 1][0], row[i][0]);
  };
  const upright = (l, r, z, k, foot) => {
    const parts = Math.max(1, Math.round((r - l) / 0.2)), row = Array.from({ length: parts + 1 }, (_, i) => { const x = l + ((r - l) * i) / parts, P = tone(colour(x, z1), k); return [m.v(x, high(z1) - lost(x, z1 - 0.03) * WALL_H, z, ...UP, P), m.v(x, 0, z, ...UP, tone(P, foot))]; });
    for (let i = 0; i < parts; i++) m.q(row[i][1], row[i + 1][1], row[i + 1][0], row[i][0]);
  };
  strip(x0, x1, z0, z1, 0.55, 0);
  upright(x0, x1, z1, 0.5, 0.6);
  // The blocks run on over the tile border; the joints of one course stand over the middles of the other.
  const wide = 0.72, g = 0.008;
  for (const k of [0, 1]) {
    const joint = (i) => (i + k * 0.5 + (hash2(i, Y * 7 + k, 51) - 0.5) * 0.3) * wide;
    for (let i = Math.floor(X / wide) - 2; joint(i) < X + 1; i++) {
      const a = Math.max(x0, joint(i) + g), b = Math.min(x1, joint(i + 1) - g), shade = 0.94 + 0.12 * hash2(i, Y * 7 + k, 52);
      if (b - a < 0.01) continue;
      if (k === 0) strip(a, b, z0 + 0.004, z1 - g, shade * 0.88, lift);
      else upright(a, b, z1 + lift, shade * 0.96, 0.6);
    }
  }
}

export function build({ cap = 1 } = {}) {
  const m = layTile(0, 0, { at: (x, y) => (x === 0 && y === 0 ? 'wall' : null), hurt: () => 0, seat: () => false });
  for (let i = 0; i < m.p.length; i += 3) { m.p[i] -= 0.5; m.p[i + 2] -= 0.5; }
  return new Rig('wall', m, { cap });
}
export const pose = (o, s) => void o.put(s).done();

/** What else is cut from this rock (bed.js) takes its colours, its fresh breaks and its rubble from here. */
export { colour as granite, FRESH as freshGranite };
