// The thermite gun, on trial (tools/range/packs/thermite.ts), 2 x 2 tiles on a block of wall. Forward is +x.
// It throws what it is fed, no shell. High-grade fuel, a gel with metal in it, lies in two low tanks at its sides; copper pipes
// take a charge of it to the crucible in the middle, thick ceramic held by a steel frame, as in thermite welding: lit there, it
// is liquid iron a second later. Pressed gas throws it out of a broad rectangular throat, which leans up and forward and is shut
// by two leaves. Its mouth is cut so that whoever looks from above looks into the iron. No barrel, nothing round, nothing packed.
//   state: { x, y, z, yaw, aim: turn against yaw, load: 0..1, since: seconds since it threw or -1, cools: seconds since it last
//            threw, fuel: 0..1 in the tanks, slag: crusts on its lip, now: seconds, for the boiling }
import { clamp01, lerp, Mesher, own, Rig, RigSet, slots, smooth, tone } from './kit.js';

const DOWN = -1.0;
/** Half of the turntable from its middle to each flat side, and the height of its top. */
const TABLE = { half: 0.8, top: 0.3 };
/** The crucible: its middle, half its width and that of its wall and of its lid, the height of its rim. */
const POT = { x: -0.09, half: 0.375, in: 0.245, top: 1.04 };
/** The throat from the side: the rear and the front edge of its mouth; half its width inside and outside; how deep the iron stands in it. */
const MOUTH = { rear: [0.45, 1.2], front: [1.02, 0.97], in: 0.22, out: 0.305, deep: 0.1 };
const SLOPE = Math.atan2(MOUTH.rear[1] - MOUTH.front[1], MOUTH.front[0] - MOUTH.rear[0]), LONG = Math.hypot(MOUTH.rear[1] - MOUTH.front[1], MOUTH.front[0] - MOUTH.rear[0]);
/** A tank, on the right (z > 0): its ends along x, its sides, its top; the window in it. */
const TANK = { from: -0.62, to: 0.35, in: 0.475, out: 0.8, top: 0.64, window: { from: -0.38, to: 0.27, z: 0.637, half: 0.06, y: 0.56 } };
/** The leaves of the shutter, along the throat: they leave the lip bare. */
const LEAF = LONG * 0.8, CRUSTS = 6;
/** What the effects know, in tiles from the middle of the gun before it aims, ahead, up and aside: where the lump leaves, the lid of the crucible, the lip, where pressed gas gets out. */
export const PLAN = { mouth: [0.76, 1.08, 0], lid: [POT.x, POT.top, 0], lip: [1.0, 0.99, 0], vent: [-0.7, 0.42, 0.3], crusts: CRUSTS };
/** One shot, in shares of the loading: the level sinks and the pipes jerk, the charge is lit, the shutter opens; and in seconds after it: the shutter falls shut. */
export const SHOT = { sinks: [0.815, 0.85], lit: 0.865, opens: 0.993, shuts: [0.26, 0.36] };
/** Channels of light and colour: the seams of the lid, the iron in the throat and its walls, the lip. */
const SEAMS = 5, IRON = 6, WALLS = 7, LIP = 8, FUEL = 9;
const hot = (ch, k = 1) => ({ c: [k, k, k], r: 0.55, m: 0, g: ch, t: ch });

/** The colours in which iron cools, as on the ground (fx/iron.ts): 1 = white-hot, below 0.12 dark. */
export function iron(h) {
  const s = (a, b) => smooth(clamp01((h - a) / (b - a)));
  // Its last glow is a dull orange, never red: red belongs to the eyes of the monsters.
  const red = 3.35 * s(0.12, 0.62) * (0.3 + 0.7 * s(0.38, 0.85));
  return [red, Math.max(0.27 * red, 2.8 * s(0.24, 0.92) ** 1.85), 1.6 * s(0.4, 0.98) ** 1.9];
}

function colours() {
  const C = slots('thermobaric');
  return {
    bed: tone(C.frame, 0.85), bedTop: tone(C.metal, 0.4), hole: tone(C.dark, 0.05), shade: tone(C.dark, 0.3), ring: own('#2c3135', 0.6, 0.35),
    // Dark steel, of one family with the railgun.
    hull: own('#454d54', 0.72, 0.16), roof: own('#525b62', 0.68, 0.16), low: own('#343b41', 0.74, 0.16), worn: own('#929a9f', 0.48, 0.38), edge: own('#7a838a', 0.55, 0.3),
    frame: own('#2a2f34', 0.6, 0.35), frameTop: own('#474f56', 0.55, 0.35), fin: own('#565e64', 0.5, 0.4),
    // Fired clay, pale and worn; darker where the heat comes through.
    clay: own('#857c70', 0.93, 0), clayTop: own('#978d7f', 0.92, 0), stain: own('#6f665b', 0.94, 0), lid: own('#5f574d', 0.95, 0), lidTop: own('#81776a', 0.94, 0), burnt: own('#3b352f', 0.95, 0),
    copper: own('#6e4c39', 0.5, 0.5), copperDark: own('#4b382d', 0.6, 0.45), cap: own('#8d8677', 0.5, 0.4), slag: own('#1d1a18', 0.9, 0.05),
  };
}
const eight = (a, b, k, x = 0) => [[x + a, -b + k], [x + a, b - k], [x + a - k, b], [x - a + k, b], [x - a, b - k], [x - a, -b + k], [x - a + k, -b], [x + a - k, -b]];
const side = (s, line) => line.map(([x, z]) => [x, z * s]);
/** A body with sloping sides between two outlines of as many corners, [x, z] each; the edges between its plates are worn. `y1` = one height, or one for each upper corner. */
function hood(m, low, high, y0, y1, P, top, C, thick = 0.01) {
  const n = low.length, area = low.reduce((q, [x, z], i) => { const [u, v] = low[(i + 1) % n]; return q + x * v - u * z; }, 0), roof = high.map(([x, z], i) => [x, Array.isArray(y1) ? y1[i] : y1, z]);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, A = [low[i][0], y0, low[i][1]], B = [low[e][0], y0, low[e][1]], D = roof[i], E = roof[e];
    m.fan(area < 0 ? [A, B, E, D] : [B, A, D, E], P);
    if (C) m.tube([[...D, thick], [...E, thick]], 4, C, { cap: false });
  }
  if (top) m.fan(area > 0 ? roof.slice().reverse() : roof, top);
}
/** A flat face of four corners that looks along `n`, whichever way its corners run. */
function face(m, [a, b, c, d], n, P) {
  const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), way = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
  if (way > 0) m.quad(a, b, c, d, n, P); else m.quad(d, c, b, a, n, P);
}
/** A flat ring between two outlines at one height, facing up. */
function rim(m, out, inn, y, P) {
  for (let i = 0; i < out.length; i++) { const e = (i + 1) % out.length; face(m, [out[i], out[e], inn[e], inn[i]].map(([x, z]) => [x, y, z]), [0, 1, 0], P); }
}
/** The inner faces of a well, looking inward. */
function well(m, line, y0, y1, P) {
  const n = line.length, [cx, cz] = [line.reduce((q, p) => q + p[0], 0) / n, line.reduce((q, p) => q + p[1], 0) / n];
  for (let i = 0; i < n; i++) { const [a, b] = [line[i], line[(i + 1) % n]]; face(m, [[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], [cx - (a[0] + b[0]) / 2, 0.2, cz - (a[1] + b[1]) / 2], P); }
}
/** A plate that stands along x: an outline [x, y], from z0 to z1; `top` = the paint of what faces up. */
function slab(m, line, z0, z1, P, top = P) {
  const n = line.length, area = line.reduce((q, [x, y], i) => { const [u, v] = line[(i + 1) % n]; return q + x * v - u * y; }, 0), pts = area > 0 ? line : line.slice().reverse();
  m.fan(pts.map(([x, y]) => [x, y, z1]), P);
  m.fan(pts.map(([x, y]) => [x, y, z0]).reverse(), P);
  for (let i = 0; i < n; i++) { const [a, b] = [pts[i], pts[(i + 1) % n]], ny = a[0] - b[0]; m.fan([[a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1]], ny > 0.02 ? top : P); }
}

function tank(m, C, s, windows) {
  const { from, to, in: a, out: b, top, window: w } = TANK, line = side(s, [[from, a], [to, a], [to, b], [from + 0.17, b], [from, b - 0.17]]), mid = top - 0.1;
  // It stands on the table with a dark joint under it.
  m.prism(side(s, [[from - 0.02, a - 0.02], [to + 0.02, a - 0.02], [to + 0.02, b + 0.005], [from + 0.16, b + 0.005], [from - 0.02, b - 0.17]]), TABLE.top - 0.01, TABLE.top + 0.012, C.hole, { bevel: 0 });
  m.prism(line, TABLE.top, mid, C.low, { bevel: 0.02, top: C.hole });
  const { z, half, y } = w, inn = z - half, out = z + half, k = 0.035;
  const bar = (x0, x1, z0, z1) => hood(m, side(s, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]), side(s, [[x0 + (x0 === from ? k : 0), z0 + (z0 === a ? k : 0)], [x1 - (x1 === to ? k : 0), z0 + (z0 === a ? k : 0)], [x1 - (x1 === to ? k : 0), z1 - (z1 === b ? k : 0)], [x0 + (x0 === from ? k : 0), z1 - (z1 === b ? k : 0)]]), mid - 0.06, top, C.hull, C.roof, C.worn, 0.007);
  if (windows) {
    // The roof is a frame about a narrow sunk window: thick glass, and behind it the fuel.
    bar(w.from, w.to, a, inn);
    bar(w.from, w.to, out, b);
    bar(w.to, to, a, b);
    m.box((w.from + w.to) / 2, y - 0.014, z * s, w.to - w.from, 0.02, 2 * half, C.hole, { bevel: 0 });
    m.part(s < 0 ? 'fuel0' : 'fuel1', w.from, y, z * s, () => {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [lerp(w.from, w.to, i / n), lerp(w.from, w.to, (i + 1) / n)], u = 0.88 + 0.2 * Math.abs(Math.sin(i * 12.99 + s) * 43758.5 % 1), P = { c: [0.27 * u, 0.2 * u, 0.105 * u ** 1.3], r: 0.3, m: 0.12, g: 0, t: FUEL };
        face(m, [[x0, y, z * s + half - 0.012], [x1, y, z * s + half - 0.012], [x1, y, z * s - half + 0.012], [x0, y, z * s - half + 0.012]], [0, 1, 0], P);
      }
    }, 'table');
    // A bar holds the glass.
    m.box(lerp(w.from, w.to, 0.4), y + 0.022, z * s, 0.03, 0.03, 2 * half, C.frameTop, { bevel: 0.006 });
  } else {
    // The same tank with a plain lid: one long hatch in a groove.
    bar(w.from, to, a, b);
    m.box((w.from + to) / 2, top + 0.001, z * s, to - w.from - 0.12, 0.01, 0.2, C.hole, { bevel: 0 });
    m.box((w.from + to) / 2, top + 0.008, z * s, to - w.from - 0.15, 0.024, 0.17, C.hull, { bevel: 0.01, top: C.roof });
  }
  // The rear end, with the cap where an otter pours it in.
  hood(m, side(s, [[from, a], [w.from, a], [w.from, b], [from + 0.17, b], [from, b - 0.17]]), side(s, [[from + k, a + k], [w.from, a + k], [w.from, b - k], [from + 0.18, b - k], [from + k, b - 0.18]]), mid - 0.06, top, C.hull, C.roof, C.worn, 0.007);
  m.cyl(-0.505, top + 0.012, 0.6 * s, 0.083, 0.03, 8, C.hole, { bevel: 0.004, turn: 0.39 });
  m.cyl(-0.505, top + 0.035, 0.6 * s, 0.068, 0.05, 8, C.cap, { bevel: 0.014, turn: 0.39 });
  m.box(-0.505, top + 0.07, 0.6 * s, 0.105, 0.025, 0.03, C.frameTop, { bevel: 0.008 });
}
function crucible(m, C) {
  const { x, half, in: r, top } = POT, k = (h) => h * 0.586, line = (h) => eight(h, h, k(h), x), floor = TABLE.top;
  m.prism(line(half + 0.085), floor - 0.01, floor + 0.012, C.hole, { bevel: 0 });
  // The foot and the collar of the frame, dark steel; between them the clay wall, a little narrower toward the top.
  hood(m, line(half + 0.06), line(half + 0.035), floor, floor + 0.14, C.frame, C.frameTop, C.edge, 0.007);
  hood(m, line(half + 0.01), line(half - 0.015), floor + 0.14, top - 0.03, C.clay, null, null);
  const collar = [line(half + 0.045), line(half + 0.03), line(half - 0.035)];
  hood(m, line(half + 0.035), collar[0], top - 0.17, top - 0.05, C.frame, null, null);
  hood(m, collar[0], collar[1], top - 0.05, top - 0.02, C.frameTop, null, C.edge, 0.008);
  rim(m, collar[1], collar[2], top - 0.02, C.frameTop);
  // The clay stands out of the frame, thick; its inner edge is burnt.
  hood(m, collar[2], line(half - 0.055), top - 0.02, top + 0.02, C.clay, null, null);
  rim(m, line(half - 0.055), line(r + 0.03), top + 0.02, C.clayTop);
  rim(m, line(r + 0.03), line(r), top + 0.02, C.burnt);
  well(m, line(r), top - 0.08, top + 0.02, C.burnt);
  // Eight posts tie foot and collar together.
  for (const [px, pz] of line(half + 0.03)) { const a = Math.atan2(pz, px - x); m.at(px, 0, pz, -a, () => m.box(0, (floor + top) / 2 - 0.03, 0, 0.05, top - floor - 0.06, 0.055, C.frame, { bevel: 0.012, top: C.frameTop })); }
  // The lid: thick slabs of clay laid side by side, no two alike. What leaks between them and past them is the only sign of the fire inside.
  const gap = line(r - 0.002);
  for (let i = 0; i < 8; i++) { const e = (i + 1) % 8; m.tri([x, top - 0.062, 0], [gap[e][0], top - 0.062, gap[e][1]], [gap[i][0], top - 0.062, gap[i][1]], hot(1 + (i * 3) % SEAMS, 0.8)); }
  const g = 0.011, R = r - 0.018, c = R - k(R), w = (z) => Math.min(R, R - Math.abs(z) + c);
  const tile = (z0, z1, u0, u1, y) => {
    // Cut to the octagon where it reaches the wall of the crucible.
    const e = (z, u, s) => (Math.abs(u) > R - 0.001 ? s * w(z) : u), zs = [z0, ...[-c, c].filter((z) => z > z0 + 0.01 && z < z1 - 0.01), z1];
    m.prism([...zs.map((z) => [x + e(z, u1, 1), z]), ...zs.slice().reverse().map((z) => [x + e(z, u0, -1), z])], top - 0.075, top + y, C.lid, { bevel: 0.016, top: C.lidTop });
  };
  tile(-R, -0.075 - g, -R, -0.055 - g, -0.022);
  tile(-R, -0.075 - g, -0.055 + g, R, -0.01);
  tile(-0.075 + g, 0.085 - g, -R, R, -0.004);
  tile(0.085 + g, R, -R, R, -0.018);
  // A bar of the frame holds it down.
  m.box(x + 0.035, top + 0.012, 0, 0.05, 0.034, 2 * half - 0.02, C.frame, { bevel: 0.012, top: C.frameTop });
  for (const s of [-1, 1]) m.box(x + 0.035, top + 0.018, s * (half - 0.03), 0.1, 0.05, 0.07, C.frame, { bevel: 0.014, top: C.frameTop });
  // Fins at its back carry the heat off.
  for (let i = -2; i <= 2; i++) m.box(x - half - 0.1, 0.62, i * 0.075, 0.16, 0.5, 0.022, C.frame, { bevel: 0, top: C.fin });
}
function throat(m, C) {
  const { rear: [rx, ry], front: [fx, fy], in: a, out: b, deep } = MOUTH;
  const at = (u, d = 0) => [lerp(rx, fx, u) - d * Math.sin(SLOPE), lerp(ry, fy, u) - d * Math.cos(SLOPE)];
  for (const s of [-1, 1]) {
    const [z0, z1] = s < 0 ? [-b, -a] : [a, b];
    slab(m, [[0.24, 0.4], [0.98, 0.84], [fx + 0.02, fy - 0.03], [fx, fy], [rx, ry], [0.24, 1.06]], z0, z1, C.clay, C.clayTop);
    // Its cradle: a cheek of steel on each side, cut low enough to leave the clay in sight.
    slab(m, [[0.3, TABLE.top], [0.72, TABLE.top], [0.95, 0.79], [0.9, 0.92], [0.5, 1.07], [0.3, 0.98]], s < 0 ? -b - 0.045 : b, s < 0 ? -b : b + 0.045, C.frame, C.frameTop);
    // Inside, over the iron, the wall takes its heat.
    face(m, [at(0.02, deep), at(0.98, deep), at(0.98, 0.004), at(0.02, 0.004)].map(([x, y]) => [x, y, s * (a - 0.002)]), [0, 0, -s], hot(WALLS));
    // The hinge.
    m.at(rx, ry, 0, 0, () => { for (const u of [0.18, 0.62]) m.box(LONG * u, 0.005, s * (b - 0.02), 0.11, 0.05, 0.05, C.frame, { bevel: 0.012, top: C.frameTop }); }, 0, -SLOPE);
  }
  slab(m, [[0.24, 0.6], [rx + 0.02, 0.8], at(0.03, 0), [rx, ry], [0.24, 1.06]], -a, a, C.clay, C.clayTop);
  // Soot where the leaves meet the clay, and a clamp of steel that holds the throat to the crucible.
  const back = (u, lift) => [lerp(0.24, rx, u), lerp(1.06, ry, u) + lift];
  m.quad([...back(0.66, 0.002), a], [...back(1, 0.002), a], [...back(1, 0.002), -a], [...back(0.66, 0.002), -a], [-0.55, 0.83, 0], C.stain);
  slab(m, [back(0.18, -0.02), back(0.18, 0.026), back(0.56, 0.026), back(0.56, -0.02)], -b - 0.03, b + 0.03, C.frame, C.frameTop);
  for (const s of [-1, 1]) m.at(lerp(0.24, rx, 0.37), lerp(1.06, ry, 0.37) + 0.03, s * (b - 0.07), 0, () => m.cyl(0, 0.008, 0, 0.03, 0.025, 6, C.fin, { bevel: 0.006 }), 0, 0.59);
  slab(m, [[0.6, 0.55], [0.98, 0.84], [fx + 0.02, fy - 0.03], [fx, fy], at(0.94, 0), at(0.94, deep + 0.05)], -a, a, C.clay, C.clay);
  // The lip, burnt black by what runs over it; it glows for a while after each throw.
  slab(m, [at(0.8, 0.05), at(0.8, -0.004), at(0.84, -0.022), at(0.99, -0.018), [fx + 0.036, fy - 0.03], [fx + 0.014, fy - 0.085], at(0.97, 0.05)], -a - 0.045, a + 0.045, hot(LIP));
  // The iron, white, and uneven: brighter where it wells up, with no pattern in it.
  const n = 5, k = 4, jog = (i, j, q) => (Math.abs(Math.sin(i * 12.99 + j * 78.2 + q) * 43758.5) % 1) - 0.5;
  const spot = (i, j) => {
    const [x, y] = at(0.02 + (0.9 * (i + (i % n ? jog(i, j, 1) * 0.9 : 0))) / n, deep);
    return [x, y, -a + (2 * a * (j + (j % k ? jog(i, j, 2) * 0.9 : 0))) / k];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) face(m, [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)], [Math.sin(SLOPE), Math.cos(SLOPE), 0], hot(IRON, 0.85 + 0.5 * jog(i, j, 3)));
}

function gun(cap, windows) {
  const m = new Mesher(), C = colours();
  // The base on the wall, and between it and the turntable a dark gap.
  m.prism(eight(0.955, 0.955, 0.3), DOWN, 0.07, C.bed, { bevel: 0.05, top: C.bedTop });
  m.lathe(0, 0, 0, [[0.945, 0.065, 1], [0.945, 0.12, 1], [0.925, 0.14, 1], [0.875, 0.14, 1], [0.86, 0.12, 1], [0.86, 0.03, 1], [0.5, 0.03]], 48, C.ring, { paintFn: (i) => (i < 1 ? C.ring : i < 3 ? C.frameTop : i < 4 ? C.ring : C.hole) });
  m.part('table', 0, 0, 0, () => {
    const h = TABLE.half, cut = 0.35;
    m.prism(eight(h - 0.06, h - 0.06, cut), 0.05, 0.17, C.hole, { bevel: 0 });
    m.prism(eight(h, h, cut), 0.16, 0.24, C.low, { bevel: 0.02, top: C.hull });
    m.prism(eight(h - 0.035, h - 0.035, cut - 0.01), 0.23, TABLE.top, C.hole, { bevel: 0.02, top: C.low });
    // Two sloping shields at the front corners, each a heavy plate on a lower one, a deep groove between them.
    for (const s of [-1, 1]) {
      hood(m, side(s, [[0.4, 0.4], [0.76, 0.4], [0.78, 0.48], [0.47, 0.79], [0.4, 0.79]]), side(s, [[0.41, 0.4], [0.7, 0.4], [0.71, 0.45], [0.45, 0.71], [0.41, 0.71]]), 0.24, [0.62, 0.42, 0.42, 0.5, 0.5], C.low, C.hole, C.edge, 0.007);
      hood(m, side(s, [[0.42, 0.42], [0.66, 0.42], [0.66, 0.455], [0.45, 0.665], [0.42, 0.665]]), side(s, [[0.43, 0.43], [0.62, 0.43], [0.625, 0.445], [0.445, 0.63], [0.43, 0.63]]), 0.4, [0.74, 0.56, 0.555, 0.64, 0.65], C.hull, C.roof, C.worn, 0.009);
      tank(m, C, s, windows);
    }
    // The receiver of the pressed gas across the back, low, with the slots where it blows off.
    hood(m, [[-0.77, -0.4], [-0.62, -0.42], [-0.62, 0.42], [-0.77, 0.4]], [[-0.745, -0.36], [-0.64, -0.38], [-0.64, 0.38], [-0.745, 0.36]], 0.26, 0.5, C.low, C.hull, C.edge, 0.008);
    for (const s of [-1, 1]) for (const x of [-0.72, -0.685]) m.box(x, 0.502, s * 0.21, 0.014, 0.008, 0.22, C.hole, { bevel: 0 });
    m.box(-0.69, 0.51, 0, 0.09, 0.03, 0.09, C.frame, { bevel: 0.012, top: C.frameTop });
    crucible(m, C);
    throat(m, C);
    // Crusts of slag, frozen on the lip and on what lies under it: one more with each throw.
    const spots = [[1.0, 1.0, 0.14, 0.045], [0.955, 1.03, -0.18, 0.038], [1.045, 0.95, -0.04, 0.042], [0.86, 0.985, 0.335, 0.036], [0.64, 0.58, -0.47, 0.04], [0.57, 0.62, 0.5, 0.033]];
    spots.forEach(([x, y, z, r], i) => m.part(`crust${i}`, x, y, z, () => {
      m.ball(x, y, z, r * 1.25, r * 0.5, r, C.slag, { seg: 6, rings: 4 });
      m.ball(x + r * 0.9, y - r * 0.25, z + r * 0.7, r * 0.5, r * 0.32, r * 0.5, C.slag, { seg: 5, rings: 3 });
    }, 'table'));
  });
  // The pipes: straight from each tank into the wall of the crucible.
  m.part('pipes', 0, 0, 0, () => {
    for (const s of [-1, 1]) {
      const way = [[-0.36, 0.6, 0.53], [-0.36, 0.76, 0.52], [-0.36, 0.83, 0.48], [-0.33, 0.84, 0.4], [-0.27, 0.84, 0.25]];
      m.tube(way.map(([x, y, z]) => [x, y, z * s, 0.05]), 10, C.copper);
      m.cyl(-0.36, 0.655, 0.527 * s, 0.076, 0.035, 8, C.copperDark, { bevel: 0.01, turn: 0.39 });
      m.at(-0.335, 0.84, 0.41 * s, 0, () => m.cyl(0, 0, 0, 0.074, 0.035, 8, C.copperDark, { axis: 'z', bevel: 0.01, capStart: true, turn: 0.39 }), 0, 0);
    }
  }, 'table');
  // The shutter lies on the mouth. It is made level here; the pose lays it down.
  const [rx, ry] = MOUTH.rear;
  m.part('mouth', rx, ry, 0, () => {}, 'table');
  for (const s of [-1, 1]) m.part(s < 0 ? 'leaf0' : 'leaf1', rx, ry + 0.02, s * (MOUTH.out - 0.03), () => {
    const wide = MOUTH.out - 0.035, x = rx + LEAF / 2 - 0.015, z = s * (wide / 2 + 0.004);
    m.box(x, ry + 0.022, z, LEAF, 0.034, wide, C.low, { bevel: 0.01, bottom: true, top: C.hull });
    m.box(x, ry + 0.045, s * (wide / 2 + 0.012), LEAF - 0.1, 0.024, wide - 0.1, C.hull, { bevel: 0.012, top: C.roof });
    m.box(x, ry + 0.041, s * 0.016, LEAF, 0.012, 0.02, C.worn, { bevel: 0.004 });
    // Clay lines it on the inside.
    m.box(x, ry + 0.002, z, LEAF - 0.05, 0.012, wide - 0.06, hot(WALLS, 0.35), { bevel: 0, bottom: true });
  }, 'mouth');
  return new Rig('thermiteGun', m, { cap, glows: LIP, tints: FUEL + 1 });
}
/** The lump in the air: liquid iron of no even shape, with a skin that sets on it in patches: there it is orange, and dark in their middle. */
function lump(cap) {
  const m = new Mesher(), seg = 24, rings = 16, wob = (a, b) => 1 + 0.2 * Math.sin(b) * Math.sin(2 * a + 1.3 + 2 * b) + 0.13 * Math.sin(b) * Math.cos(3 * a - 4 * b), white = iron(1), rows = [];
  for (let j = 0; j <= rings; j++) {
    const b = (j / rings) * Math.PI;
    rows.push(Array.from({ length: seg + 1 }, (_, i) => {
      const a = (i / seg) * Math.PI * 2, r = 0.2 * wob(a, b), [x, y, z] = [Math.cos(b), Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a)];
      const n = Math.sin(5.1 * x + 3.7 * z + 0.6) * Math.sin(4.3 * y - 2.9 * x + 1.1) + 0.6 * Math.sin(9.7 * z + 5.3 * x) * Math.sin(8.1 * y + 6.7 * z + 2), h = 1 - 0.68 * smooth(clamp01((n + 0.05) / 0.55)), c = iron(h).map((v, k) => v / white[k]);
      return m.v(x * r * 1.3, y * r, z * r, x, y, z, { ...hot(1), c });
    }));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) m.q(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]);
  return new Rig('thermiteLump', m, { cap, glows: 1, tints: 2 });
}

/** `windows` = whether the tanks show what is in them. */
export function build({ cap = 4, windows = true } = {}) {
  const set = new RigSet('thermite', { gun: gun(cap, windows), lump: lump(cap * 2) });
  set.windows = windows;
  return set;
}

/** What the table takes of it: it is pushed back and down, swings once, and stands. */
const jarred = (since) => Math.exp(-since * 6.5) * Math.cos(since * 19);
/** Uneven, each seam in a time of its own. */
const boils = (i, t) => 0.5 + 0.28 * Math.sin(t * (7.1 + 1.7 * i) + i * 2.4) + 0.22 * Math.sin(t * (15.3 - 1.9 * i) + i * 4.1);
/** 0..1: how far the charge has burnt up: slowly at first, then all of it. */
export const burning = (load) => clamp01((load - SHOT.lit) / (1 - SHOT.lit));
export function pose(o, s) {
  const r = o.put('gun', s), { load, since, now = 0, cools = 99, fuel = 1, slag = 0 } = s, aim = s.aim || 0, gone = since >= 0;
  const j = gone ? jarred(since) : 0, lit = gone ? 0 : burning(load);
  // While it boils the whole machine trembles a little; then the blow.
  const shake = 0.0035 * lit ** 2;
  r.turn('table', 0, aim, 0.04 * j).move('table', -0.075 * j * Math.cos(aim) + shake * Math.sin(now * 83), -0.022 * Math.max(0, j), 0.075 * j * Math.sin(aim) + shake * Math.sin(now * 97 + 1));
  // One jerk as the charge runs through them.
  const [a, b] = SHOT.sinks, jerk = gone ? 0 : clamp01((load - a) / 0.006) * Math.exp(-Math.max(0, load - a) * 95) * Math.cos(Math.max(0, load - a) * 330);
  r.move('pipes', 0, 0.035 * jerk, 0);
  if (o.windows) for (const k of ['fuel0', 'fuel1']) r.size(k, Math.max(0.001, fuel), 1, 1);
  const open = gone ? 1 - smooth(clamp01((since - SHOT.shuts[0]) / (SHOT.shuts[1] - SHOT.shuts[0]))) : clamp01((load - SHOT.opens) / (1 - SHOT.opens)) ** 0.7;
  // The leaves fall shut and jump once.
  const after = since - SHOT.shuts[1], jump = after > 0 ? 0.09 * Math.exp(-after * 16) * Math.abs(Math.sin(after * 24)) : 0;
  r.turn('mouth', 0, 0, -SLOPE).turn('leaf0', -1.95 * open - jump).turn('leaf1', 1.95 * open + jump);
  for (let i = 0; i < CRUSTS; i++) r.show(`crust${i}`, i < slag);
  // Heat, each in the colours of cooling iron: what leaks from the lid, the iron, the walls of the throat, the lip.
  for (let i = 1; i <= SEAMS; i++) {
    const h = lit > 0 ? 0.24 + 0.76 * lit ** 0.8 * (0.72 + 0.28 * lit) - 0.3 * (1 - boils(i, now)) * (1 - 0.6 * lit) - 0.03 * i * (1 - lit) : 0;
    r.glow(i, 1).tint(i, ...iron(Math.max(h, 0.9 * Math.exp(-cools / 1.1))));
  }
  const full = gone ? Math.exp(-Math.max(0, since - 0.05) / 0.5) : lit;
  r.glow(IRON, 0.8).tint(IRON, ...iron(full)).glow(WALLS, 0.4).tint(WALLS, ...iron(Math.max(0.86 * full, 0.8 * Math.exp(-cools / 2))));
  r.glow(LIP, 0.95).tint(LIP, ...iron(Math.max(0.94 * Math.exp(-cools / 5.4), 0.3 * lit ** 3)));
  return r.done();
}
/** `heat` 0..1; `long` = how far it is drawn out along its way. */
export function poseLump(o, s) {
  const r = o.put('lump', s), { heat = 1, long = 1, spin = 0 } = s, w = 1 / Math.sqrt(long);
  return r.size('base', long, w * (1 + 0.1 * Math.sin(spin * 2.3)), w * (1 - 0.1 * Math.sin(spin * 2.3))).glow(1, 0.45).tint(1, ...iron(heat)).done();
}
