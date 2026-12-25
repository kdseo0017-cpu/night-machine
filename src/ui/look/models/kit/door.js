// The door: a thick leaf of rough stone, a little paler than the wall, that hangs in one stout iron pin; across its middle
// runs a dark iron plate with three rivets, so that one believes it as strong as the wall [director 2026-12-24]. No rail,
// no frame, no lamp. The way through runs along z (turn it with yaw for the other way).
// `steps` = the door of each step of the wall. In squared stone it is a dressed slab with the same flat iron across it. In
// reinforced concrete the leaf is a plain block of the same clean concrete, straight and
// with the same chamfer, a hand lower than the wall, on a steel pin. Nothing lies on it but the bar of a locked one.
//   state: { x, z, yaw, open: 0..1, lock: 0..1, hurt: 0..3 | 'wreck' }
// Open: it folds back into the wall beside it. Locked: a heavy black bar lies over it and rests on the wall on both sides.
import { addFaces, Mesher, mixPaint, paint, shardFaces, tone } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { clamp01, smooth } from './common.js';
import { cast, CHAMFER } from './concrete.js';
import { SKIN } from './ladder.js';
import { hash2, rng, vnoise } from '../core/rng.js';
import { DOOR_H, WALL_H } from '../view/dims.js';
import { SECOND } from '../../draft.ts';

const TAU = Math.PI * 2, FLAT = { bevel: 0 };
const STONE = paint('#827d76', 1), COLD = paint('#777470', 1), FRESH = paint('#a39e95', 1), SILL = paint('#5d5b58', 1);
const CEMENT = paint('#868a8c', 1);
const PLATE = paint('#3b3633', 0.85, 0.05), BAR = paint('#171615', 0.8, 0.05);
/** The leaf: x from side to side, z over its thickness; the pin it turns about, at a corner; the plate across its middle. */
const LEAF = [-0.485, -0.29, 0.485, 0.25], PIN = [-0.4, -0.2], ACROSS = { z: 0.01, wide: 0.19 };
/** The bar: how far it reaches to each side; it lies on the wall. */
const REST = { half: 0.68, wide: 0.17, y: WALL_H + 0.02 };

const speck = (x, z, seed) => {
  const big = vnoise(x * 2.1 + seed, z * 2.1, 5);
  return tone(mixPaint(STONE, COLD, big), 0.93 + 0.16 * big);
};
/**
 * A slab from (x0, z0) to (x1, z1), rough on top and uneven round its rim. bites = [[x, z, radius, part], ...]: places
 * that break off; what is under them is modelled too, and shows when the part of that name is hidden.
 */
function slab(m, x0, z0, x1, z1, top, seed, bites, skin = speck, crisp = false) {
  const nx = Math.round((x1 - x0) / 0.075), nz = Math.round((z1 - z0) / 0.075), at = [];
  const y = (x, z) => crisp ? top : top + 0.045 * (vnoise(x * 3 + seed, z * 3, 7) - 0.5) + 0.02 * (vnoise(x * 8 + seed, z * 8, 8) - 0.5);
  const spread = (i, n) => (i === 1 ? 0.35 / n : i === n - 1 ? 1 - 0.35 / n : i / n);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const ex = i === 0 ? 1 : i === nx ? -1 : 0, ez = j === 0 ? 1 : j === nz ? -1 : 0;
    let x = x0 + (x1 - x0) * spread(i, nx), z = z0 + (z1 - z0) * spread(j, nz);
    const w = crisp ? 0 : 0.028 * vnoise(x * 4 + seed, z * 4 + 3, 9), stir = crisp && (i < 2 || j < 2 || i > nx - 2 || j > nz - 2) ? 0 : 0.06;
    x += ex * w + (ex || ez ? 0 : (hash2(i, j, seed) - 0.5) * stir); z += ez * w + (ex || ez ? 0 : (hash2(i, j, seed + 1) - 0.5) * stir);
    at.push({ x, z, ex, ez, y: y(x, z) - (ex || ez ? 0.035 : 0) });
  }
  const P = (i, j) => at[j * (nx + 1) + i];
  const inBite = (x, z) => bites.find(([bx, bz, r]) => Math.hypot(x - bx, z - bz) < r * (0.75 + 0.5 * vnoise(x * 6, z * 6, seed + 2)));
  const cells = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells.push({ i, j, bite: inBite((P(i, j).x + P(i + 1, j + 1).x) / 2, (P(i, j).z + P(i + 1, j + 1).z) / 2) });
  const cover = (list) => {
    const ids = new Map(), V = (i, j) => {
      const key = j * (nx + 1) + i;
      if (!ids.has(key)) {
        const p = at[key], e = 0.03;
        ids.set(key, m.v(p.x, p.y, p.z, (y(p.x - e, p.z) - y(p.x + e, p.z)) / (2 * e) - p.ex * 0.7, 1, (y(p.x, p.z - e) - y(p.x, p.z + e)) / (2 * e) - p.ez * 0.7, skin(p.x, p.z, seed, p.ex !== 0 || p.ez !== 0)));
      }
      return ids.get(key);
    };
    const side = (a, b, nX, nZ) => m.quad([a.x, 0, a.z], [b.x, 0, b.z], [b.x, b.y, b.z], [a.x, a.y, a.z], [nX, 0.2, nZ], tone(skin(a.x, a.z, seed), 0.9));
    for (const { i, j } of list) {
      m.q(V(i, j + 1), V(i + 1, j + 1), V(i + 1, j), V(i, j));
      if (j === nz - 1) side(P(i, nz), P(i + 1, nz), 0, 1);
      if (j === 0) side(P(i + 1, 0), P(i, 0), 0, -1);
      if (i === 0) side(P(0, j), P(0, j + 1), -1, 0);
      if (i === nx - 1) side(P(nx, j + 1), P(nx, j), 1, 0);
    }
  };
  cover(cells.filter((c) => !c.bite));
  for (const bite of bites) {
    const mine = cells.filter((c) => c.bite === bite);
    m.part(bite[3], 0, 0, 0, () => cover(mine), 'leaf');
    // What is under it: broken rock.
    const low = (p) => { const back = crisp ? 0.02 : 0, d = Math.min(1, Math.hypot(p.x - bite[0], p.z - bite[1]) / bite[2]); return [p.x + back * p.ex, p.y - 0.05 - (1 - d) * 0.26 - 0.07 * hash2(Math.round(p.x * 50), Math.round(p.z * 50), 12), p.z + back * p.ez]; };
    for (const { i, j } of mine) {
      const [a, b, c, d] = [low(P(i, j + 1)), low(P(i + 1, j + 1)), low(P(i + 1, j)), low(P(i, j))], q = (k) => tone(mixPaint(COLD, FRESH, hash2(i, j, k)), 0.62 + 0.3 * hash2(i, j, k + 1));
      m.tri(a, b, c, q(20)); m.tri(a, c, d, q(22));
      if (j === nz - 1) m.quad([a[0], 0, a[2]], [b[0], 0, b[2]], b, a, [0, 0.2, 1], tone(COLD, 0.6));
      if (i === nx - 1) m.quad([b[0], 0, b[2]], [c[0], 0, c[2]], c, b, [1, 0.2, 0], tone(COLD, 0.6));
    }
  }
}
/** Worn flat stones under foot: the same rock as the wall, darker. */
function sill(m) {
  m.box(0, 0.005, 0, 1, 0.01, 1, tone(SILL, 0.55), FLAT);
  [[-0.5, -0.5, 0.08, 0.5], [0.08, -0.5, 0.5, 0.5]].forEach(([a, b, c, d], k) => m.box((a + c) / 2, 0.012, (b + d) / 2, c - a - 0.012, 0.016, d - b, tone(SILL, 1 - 0.07 * k), { bevel: 0.004 }));
}
/** Iron as it comes from the hammer, along x: never quite straight, its edges beaten round. */
function forged(m, x0, x1, z, y, wide, thick, seed, P, n = 7) {
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, w = (wide / 2) * (0.94 + 0.12 * hash2(i, seed, 31)), off = (hash2(i, seed, 32) - 0.5) * 0.012, up = (hash2(i, seed, 34) - 0.5) * 0.008, S = tone(P, 0.88 + 0.28 * hash2(i, seed, 33));
    rows.push([[1, 0, 0.3], [1, 0.75, 0.5], [0.8, 1, 1], [-0.8, 1, 1], [-1, 0.75, 0.5], [-1, 0, 0.3]].map(([s, h, u]) => m.v(x, y + thick * h + up, z + off + w * s, 0, u, Math.sign(s) * (h === 1 ? 0.12 : 1), S)));
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) m.q(rows[i][k], rows[i + 1][k], rows[i + 1][k + 1], rows[i][k + 1]);
  for (const [r, s] of [[rows[0], -1], [rows[n], 1]]) {
    const p = r.map((i) => [m.p[i * 3], m.p[i * 3 + 1], m.p[i * 3 + 2]]);
    if (m.stack.length === 0) m.fan(s < 0 ? p.reverse() : p, P);
  }
}
const crumbs = (m, part, places, seed) => m.part(part, 0, 0, 0, () => { const r = rng(seed); for (const [x, z, s] of places) m.at(x, 0.02 + s * 0.2, z, r() * TAU, () => addFaces(m, shardFaces(r, s, s * 0.6, s * 0.8, 6), tone(FRESH, 0.8 + 0.2 * r())), r() * 0.4, r() * 0.4); });

/** The plate from one end of the leaf to the other, bent down over both, with its rivets. */
function plate(m, x0, x1, T) {
  const { z, wide } = ACROSS;
  forged(m, x0 - 0.01, x1 + 0.01, z, T - 0.012, wide, 0.05, 5, PLATE, 9);
  for (const s of [-1, 1]) m.box(s < 0 ? x0 - 0.006 : x1 + 0.006, T * 0.72, z, 0.025, T * 0.52, wide * 0.94, PLATE, FLAT);
  for (const k of [0.17, 0.5, 0.83]) m.ball(x0 + (x1 - x0) * k, T + 0.034, z, 0.042, 0.024, 0.042, tone(PLATE, 1.35), { seg: 8, rings: 2, half: true });
}
/** The field of the concrete door lies in the shade of its frame. */
const poured = (x, z, seed, rim) => (SECOND ? tone(cast(x + 7.3, z + 2.1), rim ? 0.9 : 0.66) : cast(x + 7.3, z + 2.1, rim ? CHAMFER : undefined));
/** Its frame: a plain pale lip of the same concrete all round. What lies over a place that breaks off goes with it. */
function lip(m, x0, z0, x1, z1, T) {
  const w = 0.085, P = cast(1, 2, CHAMFER), piece = (part, a, b, c, d) => m.part(part, 0, 0, 0, () => m.box((a + c) / 2, T + 0.012, (b + d) / 2, c - a, 0.05, d - b, P, { bevel: 0.004 }), 'leaf');
  piece('lip', x0, z0, x0 + w, z1);
  piece('lip', x0 + w, z0, 0.08, z0 + w);
  piece('gap2', 0.08, z0, x1, z0 + w);
  piece('lip', x0 + w, z1 - w, -0.28, z1);
  piece('gap', -0.28, z1 - w, 0.2, z1);
  piece('chip', 0.2, z1 - w, x1, z1);
  piece('lip', x1 - w, z0 + w, x1, z1 - w);
}
/** The paint of the leaf in each step of the wall. */
const skinOf = (step) => [speck, (x, z, seed, rim) => SKIN[rim ? 'rim' : 'top'], poured][step];
function whole(step) {
  const strong = step >= 1;
  const m = new Mesher(), T = strong ? 0.84 : DOOR_H, [x0, z0, x1, z1] = LEAF;
  sill(m);
  m.part('leaf', PIN[0], 0, PIN[1], () => {
    slab(m, x0, z0, x1, z1, T, 11, [[0.43, 0.24, 0.2, 'chip'], [-0.06, 0.27, 0.22, 'gap'], [0.27, -0.27, 0.19, 'gap2']], skinOf(step), strong);
    if (step === 2 && SECOND) lip(m, x0, z0, x1, z1, T);
    m.cyl(PIN[0], (T + 0.06) / 2, PIN[1], 0.062, T + 0.06, 9, PLATE, { bevel: 0.018 });
  });
  m.part('plate', x0, T, ACROSS.z, () => {
    if (!strong) plate(m, x0, x1, T);
    // The same flat iron as along the edges of its wall.
    if (step === 1) m.box((x0 + x1) / 2, T + 0.004, ACROSS.z, x1 - x0 + 0.02, 0.024, 0.1, SKIN.iron, { bevel: 0.006 });
  }, 'leaf');
  crumbs(m, 'bits1', [[0.36, 0.36, 0.05], [0.26, 0.42, 0.035]], 3);
  crumbs(m, 'bits2', [[-0.05, 0.4, 0.07], [0.08, 0.44, 0.05], [-0.2, 0.42, 0.045], [0.3, -0.42, 0.05]], 4);
  m.part('bar', 0, 0, 0, () => forged(m, -REST.half, REST.half, ACROSS.z, REST.y, REST.wide, 0.1, 3, BAR));
  return m;
}
/** Broken down: the sill, the leaf in a few large pieces across it, and its plate, bent. */
function down(step) {
  const strong = step >= 1;
  const m = new Mesher(), r = rng(65);
  sill(m);
  for (const [x, z, s, up] of [[-0.24, 0.14, 0.27, 0], [0.2, -0.16, 0.29, 0], [0.24, 0.26, 0.19, 0.03], [-0.22, -0.26, 0.2, 0.04], [0.0, 0.02, 0.2, 0.12]])
    m.at(x, 0.07 + up, z, r() * TAU, () => addFaces(m, shardFaces(r, s, 0.1, s * 0.75, 7), step === 1 && r() < 0.65 ? tone(SKIN.top, 0.9 + 0.3 * r()) : tone(mixPaint(strong ? CEMENT : STONE, FRESH, 0.5 * r()), 0.78 + 0.15 * r())), (r() - 0.5) * 0.35, (r() - 0.5) * 0.35);
  for (let i = 0; i < 16; i++) { const s = 0.025 + 0.04 * r(); m.at((r() - 0.5) * 1.1, 0.03, (r() - 0.5) * 1.1, r() * TAU, () => addFaces(m, shardFaces(r, s, s * 0.6, s * 0.8, 6), tone(STONE, 0.75 + 0.35 * r())), r() * 0.4, r() * 0.4); }
  if (step >= 2) return m;
  m.at(-0.16, 0.2, 0.2, 0.42, () => forged(m, -0.24, 0.24, 0, 0, ACROSS.wide, 0.05, 5, PLATE, 5), 0.1, -0.12);
  m.at(0.24, 0.23, 0.02, 0.1, () => forged(m, -0.2, 0.22, 0, 0, ACROSS.wide, 0.05, 6, PLATE, 5), -0.1, 0.2);
  return m;
}

export function build({ cap = 16, step = 0 } = {}) {
  const name = step ? `door${step}` : 'door';
  return new RigSet(name, { whole: new Rig(name, whole(step), { cap }), wreck: new Rig(`${name}Wreck`, down(step), { cap: 2 }) });
}
export function pose(o, s) {
  if (s.hurt === 'wreck') return void o.put('wreck', s).done();
  const r = o.put('whole', s), open = smooth(clamp01(s.open || 0)), lock = clamp01(s.lock || 0), h = s.hurt || 0;
  // Half of the open leaf stands in the wall beside it, which is higher: a strip of it is left in the way through, and
  // its end does not stand out behind the wall. About to break, it hangs crooked.
  const hang = h >= 3 ? 1 : 0;
  r.turn('leaf', 0.02 * hang, 0.09 * hang * (1 - open) - 1.54 * open, -0.05 * hang).move('leaf', -0.07 * open, -0.05 * hang, -0.2 * open);
  if (hang) r.turn('plate', 0, -0.13, 0.04).move('plate', 0, 0.02, 0);
  // The bar comes down from over the wall on one side.
  r.move('bar', 0.5 * (1 - lock), 0.3 * (1 - lock), 0).show('bar', lock > 0.02);
  r.show('chip', h < 1).show('bits1', h >= 1).show('gap', h < 2).show('gap2', h < 3).show('bits2', h >= 2);
  r.done();
}
export const states = [{ open: 0 }, { open: 1 }, { lock: 1 }, { hurt: 1 }, { hurt: 2 }, { hurt: 3 }, { hurt: 'wreck' }];
const inStep = (step) => ({ build: (options) => build({ ...options, step }), pose, states });
/** The door of each step of the wall. */
export const steps = [0, 1, 2].map(inStep);
