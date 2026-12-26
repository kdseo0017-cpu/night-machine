// The thermite gun, on trial (tools/range/packs/thermite.ts), 2 x 2 tiles on a block of wall. Forward is +x.
// An open launcher: pressed gas drives a twin ram, and the ram throws one thick canister off an inclined rail, whose two beams
// reach out over the wall. No barrel and no mouth. On both sides, half under the armour, lies a slim pressure vessel with the
// launching gas; copper pipes take it to the ram. The thermite needs no gas and no second fuel: it is finished in its canister, and since it is hard to light, a clamp about the canister's
// foot heats it before it goes. The slit of that clamp is the only light. The next canister comes up through the rail's floor.
//   state: { x, y, z, yaw, load: 0..1, since: seconds since it fired, aim: turn against yaw }
import { clamp01, glowPaint, lerp, Mesher, own, Rig, RigSet, slots, smooth, TAU, tone } from './kit.js';

const DOWN = -1.0;
const CAN = { r: 0.32, long: 1.36 };
/** Tiles by which the ram pushes the canister until it flies by itself. */
const STROKE = 1.3;
/** The rail: where the foot of the canister lies on it (its axis), how steeply it stands, and how far up from there the middle of the canister is let go. */
export const TUBE = { at: [-0.4, 0.6, 0], lean: 0.6, mouth: CAN.long / 2 + STROKE };
/** Where the launch is seen, in tiles from the middle of the gun before it aims: ahead, up, aside. The slit on top of the clamp; the head of the ram, where its gas leaves; the rail's own ends. */
const place = (s, v, z) => [TUBE.at[0] + s * Math.cos(TUBE.lean) - v * Math.sin(TUBE.lean), TUBE.at[1] + s * Math.sin(TUBE.lean) + v * Math.cos(TUBE.lean), z];
export const LAUNCH = { slit: place(0.16, 0.39, 0), vent: place(-0.45, 0, 0.3), rail: [place(0, -0.1, 0), place(1.8, -0.1, 0)], drive: 0.012 };
/** Along the rail and across it, from the foot of the canister: the rail's beams and the end of its floor, the vessels, the ram's cylinders, the clamp. */
const RAIL = { from: -0.04, floor: 1.46, to: 2.08, half: 0.378, thick: 0.046, low: -0.38, high: -0.06 };
const VESSEL = { r: 0.106, from: -0.24, to: 1.0, up: -0.17, side: 0.545 };
const RAM = { r: 0.142, from: -0.5, to: -0.2, side: 0.162, up: 0, stages: 4 };
const CLAMP = { from: 0.05, slit: [0.15, 0.172], to: 0.27, in: 0.332, out: 0.392 };

function colours() {
  const C = slots('thermobaric');
  return {
    bed: tone(C.frame, 0.95), bedTop: tone(C.metal, 0.46), ring: tone(C.metal, 0.86), dark: tone(C.dark, 0.6), hole: tone(C.dark, 0.06),
    // The grey steel of the autocannon and the railgun, a step lighter, and bare where its edges are worn.
    skin: own('#757e86', 0.62, 0.2), roof: own('#808a93', 0.58, 0.22), low: own('#454b52', 0.7, 0.22), worn: own('#b6bcc0', 0.42, 0.45),
    rail: own('#43474b', 0.5, 0.45), lip: own('#82878a', 0.5, 0.5), floor: own('#2d3033', 0.6, 0.35),
    // Toward the rooms the plates take up their lamps.
    inner: own('#8b8a87', 0.54, 0.25),
    vessel: own('#747a80', 0.5, 0.35), rib: own('#7b8187', 0.5, 0.35), copper: own('#6e4c39', 0.55, 0.5), copperDark: own('#4b382d', 0.6, 0.45),
    ram: own('#53585d', 0.42, 0.5), rod: own('#b2b6b8', 0.27, 0.65), jaw: own('#33363a', 0.5, 0.45), clamp: own('#6b6f73', 0.44, 0.5),
    slit: glowPaint('#fff0c8', 2.2, 1),
    // Cast iron, dark and bare; rubbed bright where it has edges.
    can: own('#3f3d3b', 0.56, 0.45), canEnd: own('#4b4845', 0.5, 0.5), rubbed: own('#8d8a85', 0.4, 0.6), cap: own('#5d5a56', 0.42, 0.6), band: own('#e8dc98', 0.6, 0),
  };
}
const eight = (a, b, k) => [[a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k], [-a + k, -b], [a - k, -b]];
/** Something turned about the axis +x: a lathe stands up, laid on its side it points forward. */
const lying = (m, x, y, z, profile, seg, P, o) => m.at(x, y, z, 0, () => m.lathe(0, 0, 0, profile, seg, P, o), 0, -TAU / 4);

/** One canister lying along +x, its foot at the origin: a heavy casting with a blunt nose in two steps, a flat fuze cap, and the lug by which it is lifted. */
function canister(m, C) {
  const R = CAN.r, L = CAN.long, band = (x) => [[R + 0.005, x, 1], [R + 0.005, x + 0.062, 1], [R, x + 0.062, 1]];
  const parts = [
    [C.canEnd, [[0, 0, 1], [R * 0.6, 0, 1], [R * 0.64, 0.02, 1], [R * 0.93, 0.02, 1], [R, 0.05, 1]]],
    [C.can, [[R, 0.36, 1]]], [C.band, band(0.36)], [C.can, [[R, 0.95, 1]]], [C.band, band(0.95)],
    [C.can, [[R, L - 0.29, 1]]], [C.rubbed, [[R - 0.014, L - 0.272, 1]]], [C.canEnd, [[R * 0.76, L - 0.235, 1]]],
    [C.can, [[R * 0.74, L - 0.13, 1]]], [C.rubbed, [[R * 0.7, L - 0.114, 1]]], [C.canEnd, [[R * 0.42, L - 0.1, 1]]],
    [C.cap, [[R * 0.4, L - 0.02, 1], [R * 0.34, L, 1], [0, L, 1]]],
  ];
  const line = parts.flatMap(([, q]) => q), paints = parts.flatMap(([P, q]) => q.map(() => P));
  // The strip between two points has the paint of the upper one.
  lying(m, 0, 0, 0, line, 30, C.can, { paintFn: (i) => paints[i + 1] ?? C.can });
  // The lug: a foot, two cheeks and a bolt across.
  m.box(0.69, R - 0.002, 0, 0.24, 0.03, 0.15, C.canEnd, { bevel: 0.012 });
  for (const d of [-1, 1]) m.box(0.69, R + 0.035, d * 0.045, 0.14, 0.075, 0.028, C.cap, { bevel: 0.01 });
  m.cyl(0.69, R + 0.045, 0, 0.018, 0.13, 8, C.rubbed, { axis: 'z', bevel: 0.004, capStart: true });
}
/** A body with sloping sides between two outlines of as many corners, [x, z] each; `y1` = the height of each upper corner. The edges between its plates are worn. */
function hood(m, low, high, y0, y1, C) {
  const inner = (i, e) => (low[i][0] < -0.4 && low[e][0] < -0.4 ? C.inner : C.skin);
  const n = low.length, area = low.reduce((q, [x, z], i) => { const [u, v] = low[(i + 1) % n]; return q + x * v - u * z; }, 0), roof = high.map(([x, z], i) => [x, y1[i], z]);
  for (let i = 0; i < n; i++) {
    const e = (i + 1) % n, A = [low[i][0], y0, low[i][1]], B = [low[e][0], y0, low[e][1]], D = roof[i], E = roof[e];
    m.fan(area < 0 ? [A, B, E, D] : [B, A, D, E], inner(i, e));
    m.tube([[...D, 0.011], [...E, 0.011]], 4, C.worn, { cap: false });
  }
  m.fan(area > 0 ? roof.slice().reverse() : roof, C.roof);
}
/** Part of a ring about the axis +x, from angle a to b (0 = up, + = to the right). */
function arc(m, x0, x1, r0, r1, a, b, n, P, side = P) {
  const at = (x, r, t) => [x, Math.cos(t) * r, Math.sin(t) * r], row = (x) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n); return m.v(...at(x, r1, t), 0, Math.cos(t), Math.sin(t), P); }), [A, B] = [row(x0), row(x1)];
  for (let i = 0; i < n; i++) {
    m.q(A[i], A[i + 1], B[i + 1], B[i]);
    const [t, u] = [lerp(a, b, i / n), lerp(a, b, (i + 1) / n)];
    m.quad(at(x1, r0, t), at(x1, r1, t), at(x1, r1, u), at(x1, r0, u), [1, 0, 0], side);
    m.quad(at(x0, r0, u), at(x0, r1, u), at(x0, r1, t), at(x0, r0, t), [-1, 0, 0], side);
  }
  for (const [t, s] of [[a, -1], [b, 1]]) { const q = [at(x0, r0, t), at(x1, r0, t), at(x1, r1, t), at(x0, r1, t)]; m.quad(...(s > 0 ? q.reverse() : q), [0, -Math.sin(t) * s, Math.cos(t) * s], side); }
}

function gun(cap) {
  const m = new Mesher(), C = colours(), [fx, fy] = TUBE.at, tilt = [Math.cos(TUBE.lean), Math.sin(TUBE.lean)];
  /** Where a point of the rail (along, across, aside) is on the table. */
  const on = (s, v, z) => [fx + s * tilt[0] - v * tilt[1], fy + s * tilt[1] + v * tilt[0], z];
  m.prism(eight(0.955, 0.955, 0.3), DOWN, 0.1, C.bed, { bevel: 0.05, top: C.bedTop });
  // The ring it turns on.
  m.lathe(0, 0, 0, [[0.93, 0.09, 1], [0.93, 0.15, 1], [0.89, 0.18, 1], [0.8, 0.18, 1]], 40, C.ring);
  m.part('table', 0, 0, 0, () => {
    m.prism([[0.88, -0.38], [0.88, 0.38], [0.5, 0.82], [-0.5, 0.74], [-0.84, 0.4], [-0.84, -0.4], [-0.5, -0.74], [0.5, -0.82]], 0.15, 0.25, C.low, { bevel: 0.035, top: C.skin });
    // The armour on either side climbs with the rail. The vessel lies in a trough of it; its front half goes under a heavier plate.
    const axis = on(0, VESSEL.up, 0), y = (x, lift) => axis[1] + (x - axis[0]) * Math.tan(TUBE.lean) + lift;
    for (const s of [-1, 1]) {
      const side = (line) => line.map(([x, z]) => [x, z * s]);
      const low = [[0.92, 0.42], [0.86, 0.5], [0.42, 0.9], [-0.42, 0.9], [-0.74, 0.6], [-0.74, 0.42]], high = [[0.62, 0.43], [0.62, 0.66], [0.36, 0.78], [-0.4, 0.78], [-0.56, 0.62], [-0.56, 0.43]];
      hood(m, side(low), side(high), 0.2, high.map(([x]) => y(x, -0.02)), C);
      const under = [[0.8, 0.43], [0.76, 0.62], [0.42, 0.83], [0.02, 0.83], [0.02, 0.43]], over = [[0.64, 0.435], [0.62, 0.6], [0.36, 0.72], [0.08, 0.72], [0.08, 0.435]];
      hood(m, side(under), side(over), 0.3, over.map(([x]) => y(x, 0.15)), C);
      // The outer edge of the trough, low enough to leave the vessel in sight.
      const wall = [[0.04, 0.68], [0.04, 0.83], [-0.42, 0.83], [-0.54, 0.7], [-0.5, 0.68]], rim = [[0.04, 0.69], [0.04, 0.76], [-0.38, 0.76], [-0.47, 0.71], [-0.46, 0.69]];
      hood(m, side(wall), side(rim), 0.2, rim.map(([x]) => y(x, 0.09)), C);
    }
    // What carries the rail in front, under it.
    const side = [[-0.3, 0.2], [0.9, 0.2], on(1.4, RAIL.low, 0), on(0.2, RAIL.low, 0)];
    m.quad([side[1][0], side[1][1], 0.36], [side[1][0], side[1][1], -0.36], [side[2][0], side[2][1], -0.36], [side[2][0], side[2][1], 0.36], [0.98, -0.1, 0], C.low);
    // The block that takes the blow of the ram.
    m.box(on(RAM.from, 0, 0)[0] - 0.01, 0.3, 0, 0.13, 0.2, 0.68, C.low, { bevel: 0.03, top: C.inner });
  });
  // Everything that lies along the rail is made level here; the pose tilts it.
  const lane = (name, fn, parent = 'lane', x = 0, y = 0, z = 0) => m.part(name, fx + x, fy + y, z, () => m.at(fx, fy, 0, 0, fn), parent);
  lane('lane', () => {
    const { from, floor, to, half, thick: w, low, high } = RAIL;
    // The well under the floor, black: what comes up comes out of the dark.
    m.box((from + floor) / 2 - 0.05, low - 0.03, 0, floor - from - 0.06, 0.02, 2 * half, C.hole, { bevel: 0 });
    for (const s of [-1, 1]) {
      // A beam of the rail, cut off steeply in front, bright on top where the canisters have rubbed.
      const z = s * half, out = [[from, low - 0.04], [to - 0.2, low - 0.04], [to, high - 0.06], [to, high], [from, high]];
      for (const d of [-1, 1]) { const pts = out.map(([x, y]) => [x, y, z + d * w]); m.fan(d > 0 ? pts : pts.reverse(), C.rail); }
      m.quad([from, high, z + w], [to, high, z + w], [to, high, z - w], [from, high, z - w], [0, 1, 0], C.lip);
      m.quad([to - 0.2, low - 0.04, z + w], [to - 0.2, low - 0.04, z - w], [to, high - 0.06, z - w], [to, high - 0.06, z + w], [0.8, -0.6, 0], C.rail);
      m.quad([to, high - 0.06, z + w], [to, high - 0.06, z - w], [to, high, z - w], [to, high, z + w], [1, 0, 0], C.lip);
      // The vessel: a slim bottle with round ends, ribbed where it is seen, a collar and a valve at its foot.
      const { r, up, side } = VESSEL, long = VESSEL.to - VESSEL.from, round = [0, 1, 2, 3, 4].map((i) => (i / 4) * (TAU / 4));
      const line = [...round.map((a) => [r * Math.sin(a), r * (1 - Math.cos(a))]), [r, 0.28, 1]];
      for (let i = 0; i < 4; i++) { const x = 0.3 + i * 0.105; line.push([r, x, 1], [r + 0.012, x + 0.012, 1], [r + 0.012, x + 0.058, 1], [r, x + 0.07, 1]); }
      const ribs = line.length;
      line.push([r, long - r], ...round.slice(0, 4).reverse().map((a) => [r * Math.sin(a), long - r * (1 - Math.cos(a))]));
      lying(m, VESSEL.from, up, s * side, line, 22, C.vessel, { paintFn: (i) => (i > 5 && i < ribs && (i - 6) % 4 === 1 ? C.rib : C.vessel) });
      m.cyl(VESSEL.from + 0.13, up + r * 0.92, s * side, 0.055, 0.06, 10, C.copperDark, { bevel: 0.012 });
      // The ram's cylinder.
      m.cyl((RAM.from + RAM.to) / 2, RAM.up, s * RAM.side, RAM.r, RAM.to - RAM.from, 18, C.ram, { axis: 'x', bevel: 0.02, capStart: true });
      for (const x of [RAM.from + 0.05, RAM.to - 0.04]) m.cyl(x, RAM.up, s * RAM.side, RAM.r + 0.018, 0.07, 18, C.jaw, { axis: 'x', bevel: 0.014, capStart: true });
    }
    // What ties the two beams ahead of the floor: the canister passes over it.
    for (const [x, long] of [[floor - 0.02, 0.14], [1.72, 0.09], [1.88, 0.09]]) m.box(x, low - 0.03, 0, long, 0.07, 2 * half - 0.02, C.ram, { bevel: 0.016, bottom: true });
  }, 'table');
  // The pipes: out of the foot of each vessel, over its end and down into the head of its cylinder.
  lane('pipes', () => {
    for (const s of [-1, 1]) {
      const y = VESSEL.up + VESSEL.r, top = RAM.up + RAM.r, way = [[VESSEL.from + 0.13, y + 0.02, VESSEL.side], [VESSEL.from + 0.1, y + 0.1, 0.53], [VESSEL.from + 0.03, y + 0.16, 0.49], [VESSEL.from - 0.05, y + 0.2, 0.42], [VESSEL.from - 0.11, top + 0.05, 0.33], [RAM.from + 0.13, top + 0.07, 0.24], [RAM.from + 0.13, top + 0.05, 0.18], [RAM.from + 0.13, top - 0.04, RAM.side]];
      m.tube(way.map(([x, u, z]) => [x, u, z * s, 0.043]), 10, C.copper);
      m.cyl(RAM.from + 0.13, RAM.up + RAM.r + 0.01, s * RAM.side, 0.062, 0.05, 10, C.copperDark, { bevel: 0.012 });
    }
  });
  // The floor of the rail: two leaves that drop open into the well, each with the bearer on which the canister slides.
  for (const s of [-1, 1]) lane(s < 0 ? 'leaf0' : 'leaf1', () => {
    m.box(0.7, RAIL.low + 0.008, s * 0.168, 1.4, 0.02, 0.33, C.floor, { bevel: 0.006 });
    m.box(0.7, RAIL.low + 0.038, s * 0.2, 1.4, 0.05, 0.05, C.rail, { bevel: 0.012, top: C.ram });
  }, 'lane', 0, RAIL.low, s * 0.335);
  // The rods, one in the other, and the head that pushes.
  for (let k = 1; k <= RAM.stages; k++) lane(`rod${k}`, () => { for (const s of [-1, 1]) m.cyl((RAM.from - 0.05) / 2, RAM.up, s * RAM.side, RAM.r - 0.019 * k, -0.05 - RAM.from - 0.02 * k, 14, C.rod, { axis: 'x', bevel: 0.008 }); });
  lane('head', () => {
    m.box(-0.055, RAM.up, 0, 0.075, 0.26, 0.6, C.lip, { bevel: 0.022, bottom: true });
    m.box(-0.012, RAM.up, 0, 0.02, 0.18, 0.42, C.jaw, { bevel: 0.006, bottom: true });
  });
  // In the well there is no light: the canister gets its colours as it comes up (tint 1).
  lane('can', () => canister(m, Object.fromEntries(Object.entries(C).map(([name, p]) => [name, { ...p, t: 1 }]))));
  // The clamp: two jaws hinged on the walls. Between their two cheeks the heat shows.
  for (const s of [-1, 1]) lane(s < 0 ? 'jaw0' : 'jaw1', () => {
    const { from, to, slit } = CLAMP, a = s > 0 ? 0.05 : -1.72, b = s > 0 ? 1.72 : -0.05;
    arc(m, from, slit[0], CLAMP.in, CLAMP.out, a, b, 9, C.clamp);
    arc(m, slit[1], to, CLAMP.in, CLAMP.out, a, b, 9, C.clamp);
    arc(m, slit[0], slit[1], CLAMP.in, CLAMP.out - 0.018, a, b, 9, C.slit);
    m.box((from + to) / 2, -0.04, s * 0.405, to - from + 0.06, 0.1, 0.06, C.rail, { bevel: 0.018 });
  }, 'lane', 0.16, -0.06, s * 0.4);
  return new Rig('thermiteGun', m, { cap, tints: 2 });
}
function flying(cap) {
  const m = new Mesher(), C = colours();
  m.at(-CAN.long / 2, 0, 0, 0, () => canister(m, C));
  return new Rig('thermiteCan', m, { cap });
}
/** A torn piece of a canister's skin. */
function shard(cap) {
  const m = new Mesher(), C = colours(), n = 5, R = CAN.r, half = 0.16;
  for (let i = 0; i < n; i++) {
    const a = (i / n - 0.5) * 1.9, b = ((i + 1) / n - 0.5) * 1.9, e = (k) => half * (0.7 + 0.5 * Math.abs(Math.sin(k * 5.1)));
    const p = (t, x, r) => [x, Math.cos(t) * r - R * 0.7, Math.sin(t) * r];
    for (const [r, s] of [[R, 1], [R - 0.02, -1]]) {
      const q = [p(a, -e(a), r), p(b, -e(b), r), p(b, e(b + 2), r), p(a, e(a + 2), r)], t = (a + b) / 2;
      m.quad(...(s > 0 ? q : q.reverse()), [0, Math.cos(t) * s, Math.sin(t) * s], s > 0 ? C.can : C.hole);
    }
  }
  return new Rig('thermiteShard', m, { cap });
}

export function build({ cap = 4 } = {}) {
  return new RigSet('thermite', { gun: gun(cap), can: flying(cap * 2), shard: shard(cap * 8) });
}

/** The loading, in shares of it: the leaves open, the canister rises, the leaves shut, the clamp locks, the heat grows, and the ram drives. */
const LOADS = { opens: [0.29, 0.385], rises: [0.4, 0.61], shuts: [0.63, 0.71], locks: [0.735, 0.775], warms: [0.84, 0.99], swells: 0.95, drives: 1 - LAUNCH.drive };
/** The ram is at its end when the canister flies (since = 0); from then on in seconds: it stays there, and comes home. */
const HOME = [0.6, 1.9];
/** What the table takes of it: it is pressed down and back while the ram drives, swings once, and stands. */
const jarred = (since) => Math.exp(-since * 6) * Math.cos(since * 19);
export function pose(o, s) {
  const r = o.put('gun', s), { load, since } = s, aim = s.aim || 0, gone = since >= 0;
  const part = ([a, b]) => (gone ? 0 : smooth(clamp01((load - a) / (b - a))));
  // Driven harder and harder over the whole rail: what is quick at its end weighs.
  const drive = gone ? 1 : clamp01((load - LOADS.drives) / (1 - LOADS.drives)), far = STROKE * (gone ? 1 - smooth(clamp01((since - HOME[0]) / (HOME[1] - HOME[0]))) : drive * drive);
  const j = gone ? jarred(since) : drive;
  r.turn('table', 0, aim, 0.05 * j).move('table', -0.08 * j * Math.cos(aim), -0.03 * Math.max(0, j), 0.08 * j * Math.sin(aim));
  // The rail is set in it with a little play of its own, and gives a tremor when the clamp locks.
  const lock = load - LOADS.locks[1], click = !gone && lock > 0 ? Math.exp(-lock * 130) * Math.cos(lock * 420) : 0;
  r.turn('lane', 0, 0, TUBE.lean + 0.006 * click).move('lane', -0.04 * j * Math.cos(TUBE.lean), -0.04 * j * Math.sin(TUBE.lean) - 0.012 * click, 0);
  for (let k = 1; k <= RAM.stages; k++) r.move(`rod${k}`, (far * k) / RAM.stages);
  r.move('head', far);
  // Under pressure the pipes tremble, and jump as it goes.
  const swell = gone ? Math.exp(-since * 7) : clamp01((load - LOADS.swells) / 0.03), beat = gone ? since * 9 : load * 81;
  r.move('pipes', 0, swell * (0.012 * Math.sin(beat * 13) + 0.03 * (gone ? 1 : drive)), swell * 0.008 * Math.sin(beat * 17));
  const open = part(LOADS.opens) * (1 - part(LOADS.shuts)), down = 1 - part(LOADS.rises);
  r.turn('leaf0', 1.5 * open).turn('leaf1', -1.5 * open);
  // It rises a little forward, so that it clears the ram; until it does, it waits in the dark under the well.
  r.move('can', far - 0.36 * down, -0.74 * down).show('can', !gone && down < 0.995);
  const seen = clamp01((0.85 - down) / 0.6);
  r.tint(1, seen, seen, seen);
  const held = part(LOADS.locks) * (1 - clamp01(drive * 3)), wide = 0.62 * (1 - held);
  r.turn('jaw0', -wide).turn('jaw1', wide).move('jaw0', 0, 0, -0.05 * (1 - held)).move('jaw1', 0, 0, 0.05 * (1 - held));
  const warm = part(LOADS.warms);
  return r.glow(1, gone ? 2 * Math.exp(-since / 0.1) : 0.35 * part(LOADS.locks) + 0.65 * warm + 2 * warm ** 6).done();
}
export const poseFlying = (o, s) => o.put('can', s).done();
export const poseShard = (o, s) => o.put('shard', s).done();
