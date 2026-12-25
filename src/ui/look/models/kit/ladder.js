// DRAFT, for the eye only: the steps of the wall one above the other [redesigned on the director's word 2026-12-24]. Only
// granite and reinforced concrete are decided. All of them are the same plain straight wall. What changes is the surface:
// how rough it is, how it takes the light, how it is joined and how it wears; its colour shifts a little. No devices.
//   0 granite  1 squared, smoothly dressed stone, held by flat iron along its edges  2 reinforced concrete  3 rolled steel plate, welded
//   4 dead matt composite  5 thick painted plates side by side on the outer half, on a cable: the active wall
//   (6 = 5 when its charge is spent, 7 = 5 at the moment it strikes)
// Seams, bolts and rolling marks come from the shader (gl/rock.ts), tone on tone; from afar they melt into the surface.
import { around, FRONT, lay, SIDES } from './body.js';
import { Mesher, paint, tone } from './geo.js';
import { hitOf, layTile as granite, lump } from './wall.js';
import { breach, layTile as concrete, wound } from './concrete.js';
import { hash2, rng, vnoise } from '../core/rng.js';

const TAU = Math.PI * 2;
/**
 * Roughness is the mark by which the shader knows a surface. Two numbers for plate: what is rolled or set side by side runs
 * along x, or along z.
 */
const MARK = { stone: [0.83, 0.84], block: 0.85, steel: [0.42, 0.43], steelEdge: 0.44, band: 0.46, plate: [0.5, 0.51], painted: 0.52, paintedEdge: 0.53, black: 0.9, blackEdge: 0.91 };
const along = (hex, marks, metal) => marks.map((r) => paint(hex, r, metal));
const BAND = paint('#27282a', MARK.band, 0.2);
const STONE = along('#696661', MARK.stone, 0), BROKE = paint('#8e887e', 1), RUBBLE = paint('#8a857d', 1);
const STEEL = along('#4d555c', MARK.steel, 0.3), STEELEDGE = paint('#73797d', MARK.steelEdge, 0.3);
const BLACK = paint('#222324', MARK.black), BLACKEDGE = paint('#2a2b2c', MARK.blackEdge);
const PLATE = along('#42433f', MARK.plate, 0.05), PAINTED = paint('#3e3f3b', MARK.painted, 0.05), PAINTEDGE = paint('#595a54', MARK.paintedEdge, 0.05);
const CABLE = paint('#151514', 0.75), AMBER = paint('#ffa04a', 1.6), DEAD = paint('#2c251d', 0.7), STRIKE = paint('#fff1dc', 1.8);
const RAW = paint('#666663', 1), HOLLOW = paint('#1d1c1c', 1);

const family = (s) => Math.min(s, 5);
/** See body.js. From steel on, a plate a little thicker lies outside. */
const PROFILE = {
  1: { out: [[0, 0.945, BAND], [0.012, 0.992, BAND], [0.08, 0.992, BAND], [0.086, 0.98, STONE], [0.5, 0.98, null]] },
  3: { far: 0.03, face: tone(STEEL[0], 0.9), out: [[0, 0.915, STEELEDGE], [0.06, 0.985, STEEL], [0.5, 0.985, null]] },
  4: { far: 0.05, face: BLACK, out: [[0, 0.86, BLACKEDGE, 1], [0.05, 0.945, BLACKEDGE, 1], [0.12, 0.985, BLACK], [0.5, 0.985, null]] },
  5: {
    far: 0.07, face: PLATE,
    out: [[0, 0.955, PAINTEDGE], [0.03, 1.002, PLATE], [0.44, 1.002, PAINTEDGE], [0.45, 0.985, PAINTED], [0.5, 0.985, null]],
    in: [[0, 0.935, PAINTEDGE], [0.05, 0.985, PAINTED], [0.1, 0.985, CABLE, 1], [0.115, 1.004, CABLE, 1], [0.13, 0.985, PAINTED], [0.5, 0.985, null]],
    // Between two rooms there is nothing to ward off: plain paint.
    plain: { face: PAINTED, out: [[0, 0.935, PAINTEDGE], [0.05, 0.985, PAINTED], [0.5, 0.985, null]] },
  },
};
/** The skins of the doors that go with them, for door.js. */
export const SKIN = { 1: { top: paint('#726f6a', MARK.block), rim: paint('#8a857d', MARK.block), iron: BAND }, 3: { top: STEEL[0], rim: STEELEDGE }, 4: { top: BLACK, rim: BLACKEDGE }, 5: { top: PAINTED, rim: PAINTEDGE } };

const broad = (x, z, P) => tone(P, 0.92 + 0.16 * vnoise(x * 0.9 + 3, z * 0.9, 401));
/** Plate runs along the side it lies at. */
const paintOf = (P, x, z, g, to) => {
  const Q = broad(x, z, Array.isArray(P) ? P[to && to[0] ? 1 : 0] : P);
  // The edge toward the player lies in the cold shade of the sky, and would be a blue line along the wall.
  return P === STEELEDGE && to?.[1] > 0 && to[2] ? { ...Q, c: [Q.c[0] * 1.15, Q.c[1] * 0.92, Q.c[2] * 0.72] } : Q;
};

export function layStep(X, Y, look) {
  const s = look.step(X, Y), f = family(s);
  if (look.at(X, Y) === 'wreck') return ruin(X, Y, look, f);
  if (f === 0) return granite(X, Y, look);
  if (f === 2) return concrete(X, Y, { ...look, strong: (x, y) => look.step(x, y) === 2 });
  const a = around(X, Y, look, (x, y) => family(look.step(x, y)) === f);
  if (f === 1) return banded(a);
  const m = new Mesher(), P = (a.inner && PROFILE[f].plain) || PROFILE[f];
  const hit = look.hurt(X, Y) > 0 ? struck(a, f, 22) : null;
  lay(m, a, P, { paintOf, face: P.face, front: (q) => { FRONTS[f](q); hit?.rents(q, LAYERS[f].map(([k, L], i) => { const Q = shaded(L, q.out, i === 0 ? 1.2 : 0.9); return [k, () => Q]; })); } });
  if (f === 5) powered(m, a, s);
  if (hit) hole(m, a, f, hit);
  return m;
}

/** Struck, a piece breaks out of the squared stone and of the iron before it: pale broken faces, a dark ground, and rubble. */
function banded(a) {
  const { X, Y, look } = a, m = new Mesher();
  // A tile is laid in one direction, also where walls meet, or slabs would end in the middle of nowhere.
  const down = a.side(1, 0).at === null && a.side(-1, 0).at === null ? 1 : 0, hit = look.hurt(X, Y) > 0 ? struck(a, 1, 13) : null;
  const cuts = [[1, 1], [0.7, 0.52], [0.4, 0.2]], facet = (i, j) => 0.78 + 0.44 * hash2(i, j + X * 7, 407);
  lay(m, a, PROFILE[1], { paintOf: (P, x, z, g) => paintOf(P, x, z, g, [down, 0]), face: STONE[0], front: (q) => {
    courses(q);
    hit?.rents(q, cuts.map(([k, t], j) => { const Q = shaded(BROKE, q.out, 1.7 * t); return [k, (i) => tone(Q, facet(i, j))]; }));
  } });
  if (!hit) return m;
  const { r, cx, cz, ring, hurt } = hit, rings = cuts.map(([k]) => ring(k)), n = rings[0].length;
  // It lies flat on the top, but takes the light as the sides of a hollow do.
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
    const [p, q, u, v] = [rings[j][i], rings[j][(i + 1) % n], rings[j + 1][(i + 1) % n], rings[j + 1][i]], y = 0.998, face = (x, z) => { const [dx, dz] = [cx - x, cz - z], l = Math.hypot(dx, dz) || 1; return [(dx / l) * 0.8, 1, (dz / l) * 0.8]; };
    for (const [k, tri] of [[p, q, u], [p, u, v]].entries()) {
      const N = face((tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3), P = tone(BROKE, cuts[j][1] * facet(i * 2 + k, j + 3));
      m.t(...tri.map(([x, z]) => m.v(x, y, z, ...N, P)));
    }
  }
  m.fan(rings[2].map(([x, z]) => [x, 0.998, z]), tone(BROKE, 0.14));
  for (let i = 0; i < 6 + 3 * hurt; i++) {
    const q = r() * TAU, d = hit.big * (0.3 + 1.1 * r()), x = cx + Math.cos(q) * d * 1.2, z = cz + Math.sin(q) * d, on = look.at(Math.floor(x), Math.floor(z));
    if (on !== 'door') lump(m, x, on === 'wall' && !(a.front && z > Y + 1 - FRONT) ? 0.97 : 0, z, 0.035 + r() * 0.06, Math.floor(r() * 1e6), 0.6, RUBBLE);
  }
  return m;
}

// ---- the fronts, as high as that of granite and no louder; see lay() in body.js

/** Outside, a front lies in the cold shade of the sky; its paint makes up for that. */
const shaded = (P, out, k = 2) => (out ? { ...P, c: [P.c[0] * k * 1.22, P.c[1] * k, P.c[2] * k * 0.82] } : tone(P, 0.85));
/** Two courses of squared blocks. They run on over the tile border; the joints of one stand over the middles of the other. */
function courses({ X, x0, x1, out, plank }) {
  const P = shaded(STONE[0], out), wide = 0.96;
  plank(x0, x1, 0, 1, tone(P, 0.42));
  for (const k of [0, 1]) for (let i = Math.floor(X / wide) - 1; (i + k / 2) * wide < X + 1; i++) {
    const [l, r] = [(i + k / 2) * wide + 0.008, (i + 1 + k / 2) * wide - 0.008], Q = tone(P, 0.93 + 0.14 * hash2(i, k, 404)), [s0, s1] = [0.015 + 0.5 * k, 0.485 + 0.5 * k];
    if (r <= X && !(r > x0)) continue;
    plank(l, r, s0, s1, Q, 0.004);
    plank(l, r, s0, s0 + 0.035, tone(Q, 1.28), 0.005);
  }
}
/** One thick plate: the cut edge of the plate on top, its shadow, and far below a long weld. */
function plated({ x0, x1, out, plank }) {
  const Q = shaded(STEEL[0], out, 2.9), P = out ? { ...Q, c: [Q.c[0] * 1.05, Q.c[1] * 0.98, Q.c[2] * 0.9] } : Q;
  plank(x0, x1, 0, 1, P);
  plank(x0, x1, 0, 0.12, tone(P, 1.7), 0.008);
  plank(x0, x1, 0.12, 0.16, tone(P, 0.45), 0.004);
  plank(x0, x1, 0.58, 0.625, tone(P, 1.7), 0.004);
  plank(x0, x1, 0.625, 0.665, tone(P, 0.5), 0.004);
}
/** Three thick mats, one on the other. */
function matted({ x0, x1, out, plank }) {
  const P = shaded(BLACK, out, 6);
  plank(x0, x1, 0, 1, tone(P, 0.35));
  [[0, 0.32], [0.36, 0.66], [0.7, 1]].forEach(([s0, s1], i) => { plank(x0, x1, s0, s1, tone(P, 1.15 - 0.08 * i), 0.004); plank(x0, x1, s0, s0 + 0.06, tone(P, 2.2), 0.005); });
}
/** Outside two rows of plates, side by side, each held by its bolts, as on the flank of a tank. Toward the rooms it is plain. */
function flanked({ X, x0, x1, out, plank }) {
  const P = shaded(PAINTED, out, 3.6), wide = 0.5, g = 0.007;
  if (!out) {
    plank(x0, x1, 0, 1, P);
    plank(x0, x1, 0.49, 0.52, tone(P, 0.7), 0.003);
    return;
  }
  plank(x0, x1, 0, 1, tone(P, 0.34));
  for (let i = Math.floor((X - 0.1) / wide); i * wide < X + 1.1; i++) {
    const l = i * wide + g, r = (i + 1) * wide - g;
    // At a corner the last plate runs on to the end.
    if (l >= X + 1 - 1e-6 || r <= X + 1e-6) continue;
    const [a, b] = [l - X < 0.1 ? Math.min(l, x0) : l, X + 1 - r < 0.1 && x1 > X + 1 ? x1 : r];
    for (const [k, s0, s1] of [[0, 0.02, 0.5], [1, 0.535, 0.99]]) {
      const Q = tone(P, 0.95 + 0.1 * hash2(i, k, 405));
      plank(a, b, s0, s1, Q, 0.006);
      plank(a, b, s0, s0 + 0.045, tone(Q, 1.35), 0.007);
      for (const x of [l + 0.06, r - 0.06]) { const q = k ? s1 - 0.17 : s0 + 0.13; plank(x - 0.013, x + 0.013, q, q + 0.075, tone(Q, 1.4), 0.012); plank(x - 0.013, x + 0.013, q + 0.075, q + 0.1, tone(Q, 0.5), 0.012); }
    }
  }
}
const FRONTS = { 3: plated, 4: matted, 5: flanked };
/**
 * Where a tile has been struck: ring(k, jag) = its outline on the top, k = how much of it. Where it reaches the edge over the
 * front it ends there in a straight line, and goes on down the front: rents() draws that, one piece within the other.
 */
function struck(a, f, n) {
  const { X, Y, look } = a, hurt = look.hurt(X, Y), h = hitOf(X, Y, hurt, look.at), r = rng(h.seed + 9), big = Math.min(0.46, h.r * 0.74), long = h.dx ? [0.85, 1.3] : [1.3, 0.85], far = PROFILE[f].far ?? 0;
  const lo = (dx, dy) => (a.free(dx, dy) ? (a.outer(a.side(dx, dy)) ? -far * 0.5 : 0) : 0.03), south = Y + 1 - (a.front ? FRONT - far * 0.4 - 0.014 : lo(0, 1));
  const cx = X + 0.5 + h.dx * 0.16, cz = Y + 0.5 + h.dy * 0.16, wild = Array.from({ length: n }, (_, i) => 0.55 + 0.75 * vnoise((i * 12) / n, h.seed % 97, 412) + 0.25 * r()), lean = r() < 0.5 ? -0.8 : 0.8;
  const ring = (k, jag = 1) => Array.from({ length: n }, (_, i) => { const t = -(i / n) * TAU, d = big * k * (1 + (wild[(i + Math.round(0.4 * n * (1 - k))) % n] - 1) * jag), off = (1 - k) * 0.22; return [Math.min(X + 1 - lo(1, 0), Math.max(X + lo(-1, 0), cx + h.dx * off + (h.dx ? 0 : off * lean) + Math.cos(t) * d * long[0])), Math.min(south, Math.max(Y + lo(0, -1), cz + h.dy * off + (h.dx ? off * lean : 0) + Math.sin(t) * d * long[1]))]; });
  const deep = [0, 0.4, 0.62, 0.86][hurt], teeth = Array.from({ length: 6 }, () => [(r() - 0.5) * 0.12, 0.62 + 0.38 * r()]);
  const rents = ({ rent }, layers) => layers.forEach(([k, P], j) => {
    const on = ring(k).filter(([, z]) => z > south - 1e-3).map(([x]) => x), [l, w] = [Math.min(...on), Math.max(...on) - Math.min(...on)];
    if (!a.front || on.length < 2 || w < 0.08) return;
    rent([[l, 0], ...teeth.map(([dx, s], i) => { const t = (i + 1) / 7 + dx; return [l + w * t, deep * Math.min(1, w * 2) * k ** 1.4 * s * Math.sqrt(1 - (2 * t - 1) ** 2)]; }), [l + w, 0]], P, 0.013 + 0.001 * j);
  });
  return { h, r, big, cx, cz, ring, rents, hurt };
}

/** The sign that it is supplied: here and there a tap from the cable to a very small lamp in the plate. */
function powered(m, a, s) {
  const { X, Y } = a;
  if (s === 7) strike(m, a);
  if (a.inner || a.look.hurt(X, Y) > 0) return;
  for (const [dx, dy] of SIDES) {
    if (!a.free(dx, dy) || !a.outer(a.side(dx, dy)) || !a.wall(dy, dx) || !a.wall(-dy, -dx) || a.look.seat(X, Y) || (dx ? Y % 4 !== 2 : X % 6 !== 0)) continue;
    // From the outer edge: the lamp, and the cable along the inner edge.
    const Q = (o) => (dx ? [X + (dx + 1) / 2 - dx * o, Y + 0.5] : [X + 0.5, Y + (dy + 1) / 2 - dy * o]), lampAt = dy > 0 ? 0.33 + 0.5 * FRONT : 0.33, cableAt = 0.885 - (dy < 0 ? FRONT : 0), L = cableAt - lampAt, [x, z] = Q(lampAt), [u, v] = Q((lampAt + cableAt) / 2);
    m.box(u, 0.99, v, dx ? L : 0.028, 0.03, dx ? 0.028 : L, CABLE, { bevel: 0.008 });
    m.cyl(x, 0.995, z, 0.085, 0.04, 14, tone(PAINTED, 0.8), { bevel: 0.016 });
    m.cyl(x, 1.012, z, 0.05, 0.03, 12, s === 6 ? DEAD : AMBER, { bevel: 0.01 });
  }
}
/** The discharge: from the plate to what has touched the wall. */
function strike(m, a) {
  const { X, Y } = a, r = rng(Math.floor(hash2(X, Y, 411) * 1e6));
  for (const [dx, dy] of SIDES) {
    if (!a.free(dx, dy) || !a.outer(a.side(dx, dy))) continue;
    for (const [len, w] of [[0.7, 0.03], [0.4, 0.016]]) {
      let side = 0; const pts = [];
      for (let i = 0; i <= 7; i++) { const o = (len * i) / 7; side += i ? (r() - 0.5) * 0.22 : 0; pts.push(dx ? [X + (dx + 1) / 2 + dx * o, 1.1 - 0.05 * i, Y + 0.5 + side, w * (1 - i / 9)] : [X + 0.5 + side, 1.1 - 0.05 * i, Y + (dy + 1) / 2 + dy * o, w * (1 - i / 9)]); }
      m.tube(pts, 4, STRIKE, { cap: false });
    }
  }
}

/** What lies under the skin of each step, from outside in: [how much of the hole is left, paint]. */
const LAYERS = {
  3: [[1, STEELEDGE], [0.86, RAW], [0.62, HOLLOW]],
  4: [[1, BLACKEDGE], [0.9, tone(BLACK, 0.5)], [0.72, STEEL[0]], [0.62, RAW], [0.44, HOLLOW]],
  5: [[1, PAINTEDGE], [0.88, tone(BLACK, 0.6)], [0.72, STEEL[0]], [0.62, RAW], [0.44, HOLLOW]],
};
/** Struck: the skin is torn open and bent up, and the layers under it show, one within the other. */
function hole(m, a, f, s) {
  const { X, Y, look } = a, { h, r, big, cx, cz, ring, hurt } = s, top = f === 5 ? 1.006 : 0.99;
  LAYERS[f].forEach(([k, P], i) => { const y = top + 0.006 * i; m.fan(ring(k).map(([x, z]) => [x, y, z]), tone(P, i === 0 ? 0.8 : 0.9)); });
  // Tongues of the skin, bent up and back.
  for (let i = 0; i < 3 + hurt; i++) {
    const t = r() * TAU, w = 0.16 + 0.1 * r(), P = (q, k) => [cx + Math.cos(q) * big * k, cz + Math.sin(q) * big * k], [p0, p1, p2] = [P(t - w * 1.6, 1), P(t + w * 1.6, 1), P(t + 0.2 * (r() - 0.5), 1.35)];
    if ([p0, p1, p2].some(([x, z]) => x < X || x > X + 1 || z < Y || z > Y + 1)) continue;
    m.tri([p0[0], 1.0, p0[1]], [p2[0], 1.12, p2[1]], [p1[0], 1.0, p1[1]], tone(LAYERS[f][0][1], 1.1)); m.tri([p0[0], 1.0, p0[1]], [p1[0], 1.0, p1[1]], [p2[0], 1.12, p2[1]], tone(LAYERS[f][0][1], 1.1));
  }
  m.at(0, 0.21, 0, 0, () => wound(m, X, Y, { ...h, x: cx + h.dx * 0.08, z: cz + h.dy * 0.08, r: big * 0.8 }, look.at, () => 0));
}

/** Broken through: every layer that was there lies in it. */
function ruin(X, Y, look, f) {
  const wall = (x, y) => look.at(x, y) === 'wall', r = rng(Math.floor(hash2(X, Y, 341) * 1e6) + 9);
  if (f < 2) {
    const m = granite(X, Y, look);
    if (f === 1) { for (let i = 0; i < m.c.length; i++) m.c[i] *= 0.74; for (const [a, b, t] of [[0.3, 0.3, 0.6], [0.68, 0.7, -0.35]]) m.at(X + a, 0.22, Y + b, t, () => m.box(0, 0, 0, 0.66, 0.05, 0.09, tone(BAND, 1.4), { bevel: 0.015 }), 0.1, 0.16); }
    return m;
  }
  const m = breach(new Mesher(), X, Y, wall);
  if (f === 2) return m;
  const skin = { 3: STEEL[0], 4: BLACK, 5: PAINTED }[f], rim = { 3: STEELEDGE, 4: BLACKEDGE, 5: PAINTEDGE }[f];
  // Great torn pieces of the skin.
  for (const [a, b, t, w] of [[0.3, 0.34, 0.5, 0.27], [0.7, 0.3, -0.9, 0.22], [0.62, 0.74, 2.2, 0.28], [0.22, 0.78, 1.4, 0.18]]) {
    const n = 7, poly = Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU, k = w * (0.72 + 0.5 * r()); return [Math.cos(q) * k * 1.25, Math.sin(q) * k * 0.85]; });
    m.at(X + a, 0.2 + 0.08 * r(), Y + b, t, () => m.prism(poly, 0, 0.055, skin, { bevel: 0.014, top: tone(skin, 1.25), side: tone(skin, 0.6), rim }), (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }
  return m;
}
