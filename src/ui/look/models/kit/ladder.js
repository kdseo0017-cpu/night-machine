// The steps of the wall [director 2026-12-24]: all of them are the same plain straight wall. What changes is the surface: how
// rough it is, how it takes the light, how it is joined and how it wears; its colour shifts a little. No devices.
//   0 granite (wall.js)  1 squared, smoothly dressed stone, held by flat iron along its edges  2 reinforced concrete (concrete.js)
// The joints of the squared stone come from the shader (gl/rock.ts), tone on tone; from afar they melt into the surface.
import { around, FRONT, lay, SIDES } from './body.js';
import { Mesher, paint, tone } from './geo.js';
import { hitOf, layTile as granite, lump } from './wall.js';
import { breach, layTile as concrete } from './concrete.js';
import { Rig } from './rig.js';
import { hash2, rng, vnoise } from '../core/rng.js';
import { SECOND } from '../../draft.ts';

const TAU = Math.PI * 2;
/** Roughness is the mark by which the shader knows a surface. Two numbers for stone: its slabs run along x, or along z. */
const MARK = { stone: [0.83, 0.84], block: 0.85, band: 0.46 };
const BAND = paint('#27282a', MARK.band, 0.2);
const STONE = MARK.stone.map((r) => paint(SECOND ? '#736962' : '#696661', r, 0)), BROKE = paint(SECOND ? '#958b82' : '#8e887e', 1), RUBBLE = paint(SECOND ? '#918880' : '#8a857d', 1);

/** See body.js. */
const BOUND = { out: [[0, 0.945, BAND], [0.012, 0.992, BAND], [0.08, 0.992, BAND], [0.086, 0.98, STONE], [0.5, 0.98, null]] };
/** The skin of the door that goes with it, for door.js. */
export const SKIN = { top: paint(SECOND ? '#7d736b' : '#726f6a', MARK.block), rim: paint(SECOND ? '#958a81' : '#8a857d', MARK.block), iron: BAND };

const broad = (x, z, P) => tone(P, 0.92 + 0.16 * vnoise(x * 0.9 + 3, z * 0.9, 401));
const paintOf = (P, x, z, along) => broad(x, z, Array.isArray(P) ? P[along] : P);

export function layStep(X, Y, look) {
  const step = look.step(X, Y);
  if (look.at(X, Y) === 'wreck') return ruin(X, Y, look, step);
  if (step === 0) return granite(X, Y, look);
  if (step === 1) return banded(around(X, Y, look, (x, y) => look.step(x, y) === 1));
  return concrete(X, Y, { ...look, strong: (x, y) => look.step(x, y) === 2 });
}

/** Struck, a piece breaks out of the squared stone and of the iron before it: pale broken faces, a dark ground, and rubble. */
function banded(a) {
  const { X, Y, look } = a, m = new Mesher();
  // A tile is laid in one direction, also where walls meet, or slabs would end in the middle of nowhere.
  const down = a.side(1, 0).at === null && a.side(-1, 0).at === null ? 1 : 0, hit = look.hurt(X, Y) > 0 ? struck(a, 13) : null;
  const cuts = [[1, 1], [0.7, 0.52], [0.4, 0.2]], facet = (i, j) => 0.78 + 0.44 * hash2(i, j + X * 7, 407);
  lay(m, a, BOUND, { paintOf: (P, x, z) => paintOf(P, x, z, down), face: STONE[0], front: (q) => {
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
/**
 * Where a tile has been struck: ring(k, jag) = its outline on the top, k = how much of it. Where it reaches the edge over the
 * front it ends there in a straight line, and goes on down the front: rents() draws that, one piece within the other.
 */
function struck(a, n) {
  const { X, Y, look } = a, hurt = look.hurt(X, Y), h = hitOf(X, Y, hurt, look.at), r = rng(h.seed + 9), big = Math.min(0.46, h.r * 0.74), long = h.dx ? [0.85, 1.3] : [1.3, 0.85];
  const lo = (dx, dy) => (a.free(dx, dy) ? 0 : 0.03), south = Y + 1 - (a.front ? FRONT - 0.014 : lo(0, 1));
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

/** Broken through: what was there lies in it. */
function ruin(X, Y, look, step) {
  if (step === 2) return breach(new Mesher(), X, Y, (x, y) => look.at(x, y) === 'wall');
  const m = granite(X, Y, look);
  if (step === 1) {
    for (let i = 0; i < m.c.length; i++) m.c[i] *= 0.74;
    for (const [a, b, t] of [[0.3, 0.3, 0.6], [0.68, 0.7, -0.35]]) m.at(X + a, 0.22, Y + b, t, () => m.box(0, 0, 0, 0.66, 0.05, 0.09, tone(BAND, 1.4), { bevel: 0.015 }), 0.1, 0.16);
  }
  return m;
}

/** The iron of the squared stone, on its way (../../pour.ts): the halves that come from the left and the right along x, then those along z. */
export function bands(X, Y, look) {
  const a = around(X, Y, look, () => true), out = [0, 1, 2, 3].map(() => new Mesher());
  for (const [dx, dy] of SIDES) {
    if (!a.free(dx, dy)) continue;
    for (const k of [0, 1]) {
      const m = out[(dx ? 2 : 0) + k], along = 0.25 + 0.5 * k, across = dx ? 0.5 + dx * 0.46 : dy > 0 ? 0.96 - FRONT : 0.04;
      m.box(X + (dx ? across : along), 0.975, Y + (dx ? along : across), dx ? 0.085 : 0.5, 0.05, dx ? 0.5 : 0.085, tone(BAND, 1.3), { bevel: 0.01 });
    }
  }
  return out;
}

/** One block by itself, for the picture on its button. */
export const blocks = [1, 2].map((step) => ({
  build({ cap = 1 } = {}) {
    const m = layStep(0, 0, { at: (x, y) => (x === 0 && y === 0 ? 'wall' : null), hurt: () => 0, seat: () => false, step: () => step, out: () => true });
    for (let i = 0; i < m.p.length; i += 3) { m.p[i] -= 0.5; m.p[i + 2] -= 0.5; }
    return new Rig(`wall${step}`, m, { cap });
  },
  pose: (o, s) => void o.put(s).done(),
}));
