// The outer and inner wall, one tile a piece. Stages: 0 whole, 1 chipped, 2 split, 3 nearly gone, 'wreck' rubble.
//   state: { x, z, hurt: 0..3 | 'wreck', inner: true for a wall between rooms, shade: 0.93..1.07, long: true = one
//            block two tiles long toward +x (turn with yaw), turn: 0..3 quarter turns of the damage }
// layout(cells) works out the blocks of a whole wall from its tiles, as round 7 laid them.
import { Mesher, lin, tone } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P, crack, shard } from './common.js';
import { rng, hash2 } from '../core/rng.js';
import { WALL_H } from '../view/dims.js';

const E = 0.465, CH = 0.11, DROP = 0.085; // half a block (the rest is the dark joint), the broad flat rim
const stone = (k, r = 0.74) => ({ c: [k, k, k], r, m: 0, g: 0, t: 1 });
const TOP = stone(1), RIM = stone(1.12), SIDE = stone(0.72, 0.78), FOOT = stone(0.36, 0.8);
export const WALL_OUT = lin('#9ba1a8'), WALL_IN = lin('#aaa7a0');
const REBAR = tone(P.orange, 0.8), CORE = P.dark;

const piece = (m, poly, h, y0 = 0, side = SIDE) => m.prism(poly, y0, h, TOP, { flat: true, bevel: CH, drop: DROP, rim: RIM, side, foot: FOOT });
const sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

function whole(long) {
  const m = new Mesher();
  m.box(long ? 0.5 : 0, (WALL_H - 0.22) / 2, 0, long ? 2 : 1, WALL_H - 0.22, 1, CORE, { bevel: 0 });
  piece(m, sq(-E, -E, E + (long ? 1 : 0), E), WALL_H);
  return m;
}
/** The broken face under a piece that came off: pale, angular. */
function ledge(m, poly, h, seed) {
  const r = rng(seed);
  m.prism(poly, 0, h, P.fresh, { flat: true, bevel: 0.05, drop: 0.09, side: tone(P.fresh, 0.7), foot: tone(P.fresh, 0.45), rim: tone(P.fresh, 0.85 + r() * 0.2) });
}
function chipped() {
  const m = new Mesher();
  m.box(0, 0.33, 0, 0.98, 0.66, 0.98, CORE, { bevel: 0 });
  piece(m, [[-E, -E], [0.02, -E], [0.3, -0.24], [E, 0.1], [E, E], [-E, E]], WALL_H);
  ledge(m, [[0.05, -E], [E, -E], [E, 0.08], [0.28, -0.22]], 0.74, 3);
  crack(m, [[0.1, -0.02], [-0.06, 0.1], [-0.1, 0.24], [-0.24, 0.33]], 0.055, WALL_H + 0.003);
  shard(m, 0.33, 0.74, -0.3, 0.1, 5, stone(0.95));
  return m;
}
function split() {
  const m = new Mesher();
  m.box(0, 0.3, 0, 0.98, 0.6, 0.98, CORE, { bevel: 0 });
  piece(m, [[-E, -0.26], [-0.2, -E], [0.06, -E], [-0.02, -0.06], [-0.16, 0.18], [-0.1, E], [-E, E]], WALL_H - 0.02);
  m.at(0.05, 0, 0.02, -0.09, () => piece(m, [[0.16, -0.32], [E - 0.05, -0.16], [E - 0.04, 0.3], [0.2, E - 0.04], [0.02, E - 0.05], [-0.02, 0.2], [0.1, -0.04]], WALL_H - 0.13), 0.05, -0.06);
  ledge(m, [[0.14, -E], [E, -E], [E, -0.2], [0.18, -0.36]], 0.52, 9);
  for (const [x, z, a] of [[0.05, -0.2, 0.4], [-0.02, 0.32, -0.3]]) m.at(x, 0.78, z, a, () => m.box(0, 0, 0, 0.3, 0.045, 0.045, REBAR, { bevel: 0.012, bottom: true }), 0, 0.2);
  shard(m, 0.32, 0.52, -0.33, 0.12, 15, stone(0.95));
  shard(m, 0.12, 0.45, -0.42, 0.07, 16, P.fresh);
  crack(m, [[-0.2, 0.1], [-0.34, 0.02], [-0.38, -0.12]], 0.05, WALL_H - 0.017);
  return m;
}
function nearlyGone() {
  const m = new Mesher();
  m.box(0, 0.2, 0, 0.98, 0.4, 0.98, CORE, { bevel: 0 });
  m.at(-0.02, 0, 0, 0.05, () => piece(m, [[-E, 0.02], [-0.3, -0.1], [-0.08, 0.06], [-0.12, E - 0.03], [-E, E]], 0.86), 0.05, 0.04);
  m.at(0.03, 0, 0.03, -0.12, () => piece(m, [[0.08, 0.08], [0.36, -0.02], [E - 0.03, 0.18], [0.36, E - 0.05], [0.06, E - 0.08]], 0.66), 0.08, -0.1);
  m.at(0, 0, 0, 0.1, () => piece(m, [[-0.4, -0.42], [-0.12, -0.44], [-0.06, -0.2], [-0.3, -0.16]], 0.6), -0.1, 0.12);
  ledge(m, [[0.02, -E], [E, -E], [E, -0.12], [0.1, -0.08]], 0.36, 21);
  for (const [x, y, z, a, l, tilt] of [[-0.02, 0.62, -0.1, 0.5, 0.44, 0.5], [0.14, 0.5, -0.24, 1.7, 0.36, 0.35], [0.02, 0.66, 0.26, -0.4, 0.4, 0.15], [0.3, 0.46, -0.1, 2.4, 0.3, 0.6]]) m.at(x, y, z, a, () => m.box(0, 0, 0, l, 0.045, 0.045, REBAR, { bevel: 0.012, bottom: true }), 0, tilt);
  for (const [x, z, s, i] of [[0.3, -0.3, 0.15, 31], [0.1, -0.36, 0.09, 32], [-0.2, -0.3, 0.1, 33], [0.42, 0.44, 0.08, 35]]) shard(m, x, 0.36, z, s, i, i % 2 ? stone(0.9) : P.fresh);
  return m;
}
export function rubble(m, seed, extra = null) {
  // a breached tile: low, sharp, broken pieces, low enough to climb; stumps of the block at both ends, bent bars
  const r = rng(seed);
  for (let i = 0; i < 18; i++) {
    const near = i < 10, s = near ? 0.14 + r() * 0.15 : 0.06 + r() * 0.08, x = (r() - 0.5) * (near ? 0.8 : 1.5), z = (r() - 0.5) * (near ? 0.8 : 1.5), u = r();
    shard(m, x, 0, z, s, seed * 7 + i, u < 0.15 ? CORE : u < 0.5 ? P.fresh : stone(0.85), 0.55);
  }
  for (const [x, z, a, h] of [[-0.42, 0.05, 0, 0.3], [0.42, -0.08, 0.1, 0.22]]) m.at(x, 0, z, a, () => m.prism([[-0.07, -0.4], [0.05, -0.36], [0.07, 0.3], [-0.06, 0.4]], 0, h, stone(0.85), { flat: true, bevel: 0.05, side: tone(P.fresh, 0.7), foot: FOOT }));
  for (let i = 0; i < 3; i++) m.at(-0.2 + i * 0.2, 0.16, (r() - 0.5) * 0.6, r() * 3, () => m.box(0, 0, 0, 0.42, 0.045, 0.045, REBAR, { bevel: 0.012, bottom: true }), 0, 0.4 + r() * 0.3);
  if (extra) extra(m, r);
  return m;
}

export function build({ cap = 64 } = {}) {
  const T = { glows: 1, tints: 2 };
  return new RigSet('wall', {
    0: new Rig('wall0', whole(false), { ...T, cap }), long: new Rig('wallLong', whole(true), { ...T, cap: 24 }),
    1: new Rig('wall1', chipped(), { ...T, cap: 8 }), 2: new Rig('wall2', split(), { ...T, cap: 8 }), 3: new Rig('wall3', nearlyGone(), { ...T, cap: 8 }),
    wreck: new Rig('wallWreck', rubble(new Mesher(), 7), { ...T, cap: 4 }),
  });
}

const st = {};
export function pose(o, s) {
  const h = s.hurt || 0, key = h === 'wreck' ? 'wreck' : h ? h : s.long ? 'long' : 0;
  Object.assign(st, { i: s.i, x: s.x, y: s.y, z: s.z, yaw: (s.yaw || 0) + (h ? (s.turn || 0) * (Math.PI / 2) : 0) });
  const c = s.inner ? WALL_IN : WALL_OUT, k = s.shade ?? 1;
  o.put(key, st).tint(1, c[0] * k, c[1] * k, c[2] * k).done();
}

/**
 * The blocks of a wall: isWall(x, y), isOuter(x, y), hurtAt(x, y) -> 0..3 | 'wreck'. Two whole neighbours are often one
 * long block, as in round 7; damaged tiles always stand alone. Returns states for pose().
 */
export function layout(w, h, isWall, isOuter, hurtAt = () => 0) {
  const taken = new Set(), out = [], ok = (x, y) => x < w && y < h && isWall(x, y) && !hurtAt(x, y) && !taken.has(y * w + x);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isWall(x, y) || taken.has(y * w + x)) continue;
    const hurt = hurtAt(x, y), s = { x: x + 0.5, z: y + 0.5, hurt, inner: !isOuter(x, y), shade: 0.93 + hash2(x, y, 3) * 0.14, turn: Math.floor(hash2(x, y, 8) * 4), yaw: 0, long: false };
    if (!hurt && hash2(x, y, 4) < 0.45) {
      if (hash2(x, y, 9) < 0.5 && ok(x + 1, y)) { s.long = true; taken.add(y * w + x + 1); }
      else if (ok(x, y + 1)) { s.long = true; s.yaw = -Math.PI / 2; taken.add((y + 1) * w + x); }
      else if (ok(x + 1, y)) { s.long = true; taken.add(y * w + x + 1); }
    }
    out.push(s);
  }
  return out;
}
export const states = [{ hurt: 0 }, { hurt: 1 }, { hurt: 2 }, { hurt: 3 }, { hurt: 'wreck' }];
