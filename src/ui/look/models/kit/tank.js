// The fuel tank, 2 x 1, its long side along x [director 2026-12-24]: a cylinder of plain steel that lies in two cradles,
// and along its back one long, broad window. Empty it is a black hollow; the fuel in it is dark amber, thick, deeper
// towards the rims, and rises from the end with the outlet [director 2026-12-26: colour where there is fuel, black where there is
// none]. No scale, no hand: how full it is one sees by how much of the window has colour.
//   state: { x, z, yaw, fill: 0..1, hurt }
import { addFaces, blot, clamp01, Mesher, mixPaint, own, Rig, rng, shardFaces, TAU, tone } from './kit.js';
import { glowPaint } from './geo.js';

const R = 0.42, Y = 0.45, TOP = Y + R, FLAT = { bevel: 0 };
/** The window: half its length, and its width. A turned tank has the end at -x below, so that the level rises up the picture. */
const GLASS = { long: 0.72, wide: 0.27 };
const STEEL = own('#64655f', 0.75, 0.08), DARK = own('#33363a', 0.75, 0.1), CRADLE = own('#3b3f43', 0.75, 0.1), FRAME = own('#1d1f21', 0.8), EMPTY = own('#08090a', 0.9), SHEEN = own('#2b3034', 0.8), BLACK = own('#1c1d1e', 0.9);
/**
 * The fuel, deep at the rims and clearer towards the middle, the gleam of the glass over it, and the edge where it ends.
 * All of it has a trace of light of its own, far below that of a lamp: at night, on a deck without a light, it is still
 * amber and not black, and by day it keeps its depth. It is dull, not smooth as lamps are: a tank stands under the lamp of
 * its room, which a smooth face would mirror, and then the fuel is white.
 */
const thick = (hex) => ({ ...glowPaint(hex, 1, 1), r: 0.95 });
const FUEL = thick('#e09a10'), DEEP = thick('#5c3605'), GLEAM = thick('#eab04a'), EDGE = thick('#f2bd58'), DIM = 0.155;
/** What ran out: the same, spread thin over the floor and dirty. */
const GRAIN = own('#3d3019', 0.85);

export function build({ cap = 1 } = {}) {
  const m = new Mesher(), { long, wide } = GLASS;
  for (const x of [-0.5, 0.5]) m.box(x, 0.15, 0, 0.17, 0.3, 0.88, CRADLE, { bevel: 0.02 });
  m.part('tank', 0, 0, 0, () => {
    m.cyl(0, Y, 0, R, 1.6, 20, STEEL, { axis: 'x', bevel: 0.06, capStart: true });
    for (const s of [-1, 1]) m.cyl(s * 0.82, Y, 0, R * 0.8, 0.1, 16, STEEL, { axis: 'x', bevel: 0.04 });
    for (const x of [-0.5, 0.5]) m.cyl(x, Y, 0, R + 0.014, 0.075, 20, DARK, { axis: 'x', bevel: 0.006 });
    m.box(0, TOP - 0.02, 0, 2 * long + 0.075, 0.08, wide + 0.075, FRAME, { bevel: 0.012 });
    m.plane(0, TOP + 0.022, 0, 2 * long, wide, EMPTY);
    // One faint gleam along it, so that it is glass and no hole.
    m.plane(0, TOP + 0.024, -0.3 * wide, 2 * long, 0.022, SHEEN);
    // The outlet, where the cans are filled.
    m.cyl(-0.91, Y - 0.12, 0, 0.055, 0.12, 9, DARK, { axis: 'x', bevel: 0.01 });
    m.box(-0.92, Y - 0.02, 0, 0.05, 0.05, 0.26, DARK, { bevel: 0.012 });
  });
  m.part('level', -long, TOP + 0.026, 0, () => {
    // One skin whose colour changes only across the window. Nothing runs along it, or it would be wood.
    const nz = 10, at = [-long, long].map((x) => [...Array(nz + 1).keys()].map((j) => m.v(x, TOP + 0.026, (0.5 - j / nz) * wide, 0, 1, 0, mixPaint(DEEP, FUEL, Math.sin((Math.PI * j) / nz)))));
    for (let j = 0; j < nz; j++) m.q(at[0][j], at[1][j], at[1][j + 1], at[0][j + 1]);
    // The gleam of the glass runs on over it.
    m.plane(0, TOP + 0.028, -0.3 * wide, 2 * long, 0.022, GLEAM);
  }, 'tank');
  m.part('edge', -long, TOP + 0.032, 0, () => m.plane(-long, TOP + 0.032, 0, 0.034, wide, EDGE), 'tank');
  // Burst: a hole torn into its back, plates bent out of it, and what ran out.
  m.part('hurt', 0, 0, 0, () => {
    blot(m, 0.2, TOP + 0.03, 0.02, 0.36, 0.3, 4, BLACK);
    for (const [x, z, a] of [[-0.12, 0.16, 0.4], [0.5, 0.12, 2], [0.2, -0.28, 1.2], [0.36, 0.28, 2.8]]) m.at(x, TOP + 0.03, z, a, () => m.box(0, 0, 0, 0.24, 0.025, 0.1, STEEL, { bevel: 0.01, bottom: true }), 0.2, 0.5);
  }, 'tank');
  m.part('spill', 0, 0, 0, () => {
    const r = rng(21);
    blot(m, 0.15, 0.012, 0.18, 0.75, 0.42, 21, GRAIN);
    for (let i = 0; i < 14; i++) { const x = (r() - 0.4) * 1.5, z = 0.1 + (r() - 0.4) * 0.8, s = 0.055 * (0.6 + 0.8 * r()); m.at(x, 0.02 + s * 0.2, z, r() * TAU, () => addFaces(m, shardFaces(r, s, s * 0.5, s * 0.8, 5), r() < 0.5 ? GRAIN : tone(GRAIN, 0.7)), 0.4 * (r() - 0.5), 0.4 * (r() - 0.5)); }
  });
  return new Rig('tank', m, { cap });
}

export function pose(o, s) {
  const r = o.put(s), full = clamp01(s.fill ?? 0), long = 2 * GLASS.long, k = s.hurt ? 0.62 : 1;
  r.size('level', Math.max(0.001, full), 1, 1).show('level', full > 0.004).move('edge', Math.min(full * long, long - 0.017) - 0.017).show('edge', !s.hurt && full > 0.025 && full < 0.985).show('hurt', !!s.hurt).show('spill', !!s.hurt && full > 0.004).glow(1, DIM).tint(0, k, k * 0.98, k * 0.95);
  // Sunk to one side.
  if (s.hurt) r.turn('tank', 0.1, 0.07, -0.09).size('tank', 0.98, 0.6, 0.96).move('tank', 0, 0.02, -0.03);
  r.done();
}
