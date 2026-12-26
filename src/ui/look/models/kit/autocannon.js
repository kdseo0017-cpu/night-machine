// The autocannon, on trial (tools/range/packs/autocannon.ts): the second step of the basic turret, 1 x 1 on a wall top.
// Five bodies to choose from, each after another kind of real gun. Forward is +x. What they share makes them one family with
// the basic turret: the iron ring in which they turn, dark cast iron for what carries, machined steel for what slides, one
// searchlight that leans back beside the gun, one status light. Brass is seen only where the rounds go in. Nothing glows.
//   naval     an open mount: one long barrel in a thick sleeve, the recoil cylinder beside it, two raked shield plates; the
//             rounds lie side by side in a tray on its left and step into the breech
//   twin      two guns outside of a narrow block, on one axle; they fire by turns; the rounds lie in the open bin of the block
//   casemate  a low closed casting of flat slopes with one slim barrel; its open box of rounds sits at its right side
//   revolver  an open cradle, in it a fluted drum of six chambers behind one thick barrel; the belt comes up on the left
//   flanked   two tall armoured housings of flat slopes, the gun hung between them: six barrels that turn on by one with each
//             shot, and behind them the big drum out of which the rounds run over the top into the breech
//   state: { x, y, z, aim, wake: 0 asleep .. 1 ready, beam: where its searchlight looks, lit: 0..1 the lamp,
//            since: [seconds since the last shot of each barrel], fed: rounds fed so far (moves on during a shot) }
import { clamp01, Mesher, own, Rig, RigSet, slots, smooth, statusLight, TAU, tone } from './kit.js';

function colours() {
  const C = slots('turret');
  return {
    // The same iron as the dome of the basic turret, its worn edges, and what lies in shade.
    skin: tone(C.frame, 1.95), edge: tone(C.metal, 1.15), low: tone(C.frame, 1.05), metal: C.metal, dark: C.dark, hole: tone(C.dark, 0.25), plate: tone(C.frame, 0.72),
    steel: tone(C.metal, 1.3), pale: C.light, rod: own('#b4b8b8', 0.22, 0.75), sooty: own('#2c2b29', 0.7, 0.3),
    brass: own('#96713a', 0.38, 0.55), tip: own('#5c5f60', 0.35, 0.6), lens: C.lens, status: C.status,
  };
}

// ---- shapes

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** A flat facet of four corners that faces away from `from`, whichever way round they are given. */
function flat(m, [a, b, c, d], from, p) {
  const n = unit(cross(sub(b, a), sub(d, a))), mid = a.map((v, i) => (v + b[i] + c[i] + d[i]) / 4), k = sub(mid, from);
  if (n[0] * k[0] + n[1] * k[1] + n[2] * k[2] >= 0) m.quad(a, b, c, d, n, p);
  else m.quad(d, c, b, a, n.map((v) => -v), p);
}
/** A plate of armour: its front face (four corners, the first two at the foot), so thick to the back; its rims are worn bright. */
function armour(m, C, face, back, p = C.skin) {
  const rear = face.map((v) => v.map((x, i) => x + back[i])), all = [...face, ...rear], mid = [0, 1, 2].map((i) => all.reduce((s, v) => s + v[i], 0) / 8);
  flat(m, face, mid, p);
  flat(m, rear, mid, C.low);
  for (let i = 0; i < 4; i++) flat(m, [face[i], face[(i + 1) % 4], rear[(i + 1) % 4], rear[i]], mid, i === 0 ? C.low : C.edge);
}
/** A casting of flat slopes over a convex outline: rings = [[outline, height], ...] from the foot up; the ridges between the slopes are worn. */
function casting(m, C, rings, roof) {
  const n = rings[0][0].length, mid = [0, 0, 0];
  for (const [x, z] of rings[0][0]) { mid[0] += x / n; mid[2] += z / n; }
  mid[1] = rings[0][1];
  const at = (r, i) => { const [x, z] = rings[r][0][i % n]; return [x, rings[r][1], z]; };
  for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) {
    flat(m, [at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)], mid, rings[r][2] ?? C.skin);
    // The ridge, as a narrow facet that looks out between its two slopes.
    const a = at(r, i), b = at(r + 1, i), along = (p, q, k) => { const d = sub(q, p), l = Math.hypot(...d); return p.map((v, j) => v + (d[j] / l) * k); }, w = 0.011, o = 0.002;
    const lift = (p) => p.map((v, j) => v + (j === 1 ? 0 : (v - mid[j]) * 0.006) + (j === 1 ? o : 0));
    if (!rings[r][2]) flat(m, [along(a, at(r, i + n - 1), w), along(a, at(r, i + 1), w), along(b, at(r + 1, i + 1), w), along(b, at(r + 1, i + n - 1), w)].map(lift), mid, C.edge);
  }
  const top = rings.length - 1, c = m.v(mid[0], rings[top][1], mid[2], 0, 1, 0, roof), rim = rings[top][0].map(([x, z]) => m.v(x, rings[top][1], z, 0, 1, 0, roof));
  let area = 0;
  for (let i = 0; i < n; i++) { const p = rings[top][0][i], q = rings[top][0][(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < n; i++) if (area > 0) m.t(c, rim[(i + 1) % n], rim[i]); else m.t(c, rim[i], rim[(i + 1) % n]);
}
/** An outline drawn in by k on every side. */
const drawn = (poly, k) => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cz = poly.reduce((s, p) => s + p[1], 0) / poly.length; return poly.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz); return [cx + ((x - cx) * (l - k)) / l, cz + ((z - cz) * (l - k)) / l]; }); };
const pipe = (m, x0, x1, y, z, r, p, o = {}) => m.cyl((x0 + x1) / 2, y, z, r, x1 - x0, o.seg ?? 14, p, { axis: 'x', bevel: 0, cap: false, ...o });
/** The iron ring in which it turns, as the basic turret has it, but as wide as the wall allows. It stands still. */
const ring = (m, C) => m.lathe(0, 0, 0, [[0.47, 0], [0.47, 0.09, 1], [0.44, 0.13, 1], [0.41, 0.13, 1], [0.395, 0.09, 1], [0, 0.09]], 28, C.metal, { paintFn: (i) => (i > 2 ? C.dark : C.metal) });
const table = (m, C, r = 0.385) => m.cyl(0, 0.125, 0, r, 0.07, 26, C.low, { bevel: 0.02, top: C.plate });
/** One round, its tip toward +x: the middle of its case, and how large. */
function round(m, C, x, y, z, r = 0.03, long = 0.2) {
  pipe(m, x - long / 2, x + long / 2, y, z, r, C.brass, { seg: 8, capStart: true });
  pipe(m, x + long / 2, x + long / 2 + long * 0.55, y, z, r * 0.8, C.tip, { seg: 8, r2: r * 0.22 });
}
/** The searchlight about its own middle: a shallow dark bowl, all glass in front, leaning back so that its glass is seen from above. */
const LEAN = 0.95;
const lamp = (m, C, k) => m.at(0, 0, 0, 0, () => {
  m.cyl(0, 0, 0, 0.07 * k, 0.1 * k, 14, C.dark, { axis: 'x', r2: 0.125 * k, bevel: 0.01, top: C.dark, capStart: true });
  m.ball(0.045 * k, 0, 0, 0.03 * k, 0.098 * k, 0.098 * k, C.lens, { seg: 14, rings: 5 });
}, 0, LEAN);
const status = (m, C, x, y, z) => m.box(x, y, z, 0.075, 0.03, 0.05, C.status, { bevel: 0.012 });

// ---- the four bodies. Each says where its mouths, its lamp and its port are, for the fire, the light and the empty cases.

const naval = {
  axis: 0.52, mouths: [{ ahead: 1.36, side: 0 }], up: 0.52, lamp: [-0.03, 0.55, 0.29], port: { ahead: -0.42, side: 0.02, up: 0.42 }, recoil: 0.19, home: 0.2, bow: 0.1, tuck: 0.34, pitch: 0.074, brake: 0,
  make(m, C) {
    const Y = this.axis;
    m.part('head', 0, 0, 0, () => {
      table(m, C);
      for (const s of [-1, 1]) {
        m.box(-0.03, 0.34, s * 0.135, 0.3, 0.4, 0.055, C.low, { bevel: 0.02, top: C.edge });
        // The shield: raked back, and swept back to the sides.
        armour(m, C, [[0.33, 0.13, s * 0.105], [0.17, 0.13, s * 0.465], [0.0, 0.62, s * 0.4], [0.15, 0.68, s * 0.105]], [-0.055, 0, 0]);
      }
    });
    m.part('gun', 0, Y, 0, () => {
      m.cyl(0, Y, 0, 0.065, 0.36, 12, C.metal, { axis: 'z', bevel: 0.012, capStart: true });
      // The breech: a long casing, stepped down to the rear.
      m.box(-0.1, Y, 0, 0.5, 0.19, 0.2, C.skin, { bevel: 0.028, bottom: true });
      m.box(-0.4, Y - 0.015, 0, 0.16, 0.12, 0.12, C.metal, { bevel: 0.022, bottom: true });
      pipe(m, 0.14, 0.56, Y, 0, 0.1, C.skin, { seg: 16 });
      pipe(m, 0.53, 0.6, Y, 0, 0.114, C.metal, { seg: 16, cap: true, capStart: true });
      // The recoil cylinder, beside the sleeve where it is seen from above.
      pipe(m, -0.02, 0.46, Y + 0.02, 0.152, 0.042, C.metal, { seg: 10, cap: true, capStart: true });
      // The tray: a floor, two rims, and a hood at the outer end from under which the rounds come.
      m.box(-0.13, Y - 0.02, -0.27, 0.38, 0.03, 0.37, C.plate, { bevel: 0.006, bottom: true });
      for (const x of [-0.325, 0.065]) m.box(x, Y + 0.01, -0.27, 0.03, 0.06, 0.37, C.edge, { bevel: 0.01 });
      m.box(-0.13, Y + 0.015, -0.445, 0.4, 0.09, 0.07, C.skin, { bevel: 0.02 });
      status(m, C, -0.27, Y + 0.095, 0);
    }, 'head');
    m.part('feed', 0, Y, 0, () => { for (let i = 0; i < 5; i++) round(m, C, -0.18, Y + 0.022, -0.44 + i * this.pitch, 0.031, 0.21); }, 'gun');
    m.part('barrel0', 0, Y, 0, () => {
      pipe(m, 0.3, 0.88, Y, 0, 0.074, C.steel);
      pipe(m, 0.88, 1.2, Y, 0, 0.066, C.steel, { r2: 0.056 });
      m.box(0.64, Y + 0.012, 0.085, 0.06, 0.06, 0.16, C.metal, { bevel: 0.014, bottom: true });
      pipe(m, 0.3, 0.64, Y + 0.02, 0.152, 0.02, C.rod, { seg: 8 });
      // The flared bell at the muzzle.
      pipe(m, 1.18, 1.36, Y, 0, 0.06, C.sooty, { r2: 0.108, cap: true, top: C.hole, seg: 16 });
      pipe(m, 1.33, 1.362, Y, 0, 0.112, C.metal, { seg: 16 });
    }, 'gun');
  },
};

const twin = {
  axis: 0.43, mouths: [{ ahead: 1.2, side: -0.31 }, { ahead: 1.2, side: 0.31 }], up: 0.43, lamp: [0.27, 0.45, 0], port: { ahead: -0.34, side: 0.31, up: 0.32 }, recoil: 0.2, home: 0.4, bow: 0.12, tuck: 0.3, pitch: 0.068, brake: 1,
  make(m, C) {
    const Y = this.axis;
    m.part('head', 0, 0, 0, () => {
      table(m, C);
      // The narrow block between them, its bin open to the sky.
      m.prism([[-0.4, -0.12], [-0.4, 0.12], [0.1, 0.14], [0.24, 0.09], [0.24, -0.09], [0.1, -0.14]], 0.14, 0.5, C.skin, { bevel: 0.03 });
      m.box(-0.155, 0.505, 0, 0.4, 0.03, 0.225, C.edge, { bevel: 0.01 });
      m.plane(-0.155, 0.5215, 0, 0.35, 0.18, C.hole);
      m.cyl(-0.02, Y, 0, 0.082, 0.46, 14, C.metal, { axis: 'z', bevel: 0, cap: false });
      status(m, C, -0.385, 0.515, 0);
    });
    // Each round shows over the rim of the bin; they step toward the feed.
    m.part('feed', 0, 0.5, 0, () => { for (let i = 0; i < 5; i++) m.at(-0.31 + i * this.pitch, 0.525, 0.028, TAU / 4, () => round(m, C, 0, 0, 0, 0.028, 0.115)); }, 'head');
    m.part('lid', 0, 0.5, 0, () => m.box(0.035, 0.545, 0, 0.075, 0.05, 0.24, C.skin, { bevel: 0.016 }), 'head');
    m.part('gun', -0.02, Y, 0, () => {
      for (const s of [-1, 1]) {
        const z = s * 0.31;
        m.box(-0.12, Y, z, 0.5, 0.18, 0.175, C.skin, { bevel: 0.028, bottom: true });
        m.box(-0.13, Y + 0.09, z, 0.22, 0.035, 0.095, C.metal, { bevel: 0.012 });
        pipe(m, 0.13, 0.42, Y, z, 0.078, C.low, { seg: 14 });
        pipe(m, 0.4, 0.455, Y, z, 0.088, C.metal, { seg: 14, cap: true, capStart: true });
        // The chute that leads the rounds over from the bin.
        m.box(0.03, Y + 0.075, s * 0.19, 0.12, 0.06, 0.12, C.metal, { bevel: 0.016 });
      }
    }, 'head');
    for (const [i, s] of [-1, 1].entries()) m.part(`barrel${i}`, 0, Y, s * 0.31, () => {
      const z = s * 0.31;
      pipe(m, 0.2, 0.75, Y, z, 0.061, C.steel);
      pipe(m, 0.75, 1.06, Y, z, 0.056, C.steel, { r2: 0.05 });
      // The muzzle brake: two baffles on the tube, open between them.
      pipe(m, 1.04, 1.2, Y, z, 0.05, C.sooty, { cap: true, top: C.hole });
      for (const x of [1.06, 1.18]) pipe(m, x - 0.022, x + 0.022, Y, z, 0.082, C.metal, { cap: true, capStart: true, top: C.sooty, seg: 14 });
    }, 'gun');
  },
};

const SIDE = -0.09;
const casemate = {
  axis: 0.3, mouths: [{ ahead: 1.3, side: SIDE }], up: 0.3, lamp: [0.17, 0.35, -0.315], port: { ahead: -0.42, side: 0.1, up: 0.3 }, recoil: 0.18, home: 0.2, bow: 0.05, tuck: 0.3, pitch: 0.066, brake: 1,
  make(m, C) {
    const Y = this.axis;
    m.part('head', 0, 0, 0, () => {
      const foot = [[0.4, SIDE - 0.13], [0.4, SIDE + 0.13], [0.1, 0.25], [-0.34, 0.25], [-0.46, 0.12], [-0.46, -0.3], [-0.34, -0.45], [0.1, -0.45]];
      const roof = [[0.1, SIDE - 0.08], [0.1, SIDE + 0.08], [0.0, 0.12], [-0.26, 0.12], [-0.34, 0.04], [-0.34, -0.22], [-0.26, -0.31], [0.0, -0.31]];
      casting(m, C, [[drawn(foot, 0.03), 0.09, C.low], [foot, 0.17], [roof, 0.44], [drawn(roof, 0.016), 0.452, C.edge]], C.skin);
      // The roof is a lid of its own, with the bolts that hold it.
      m.prism(drawn(roof, 0.075), 0.45, 0.472, C.metal, { bevel: 0.008, top: tone(C.skin, 0.82) });
      status(m, C, -0.29, 0.475, SIDE);
      // The box at its side: a rim, black inside, and the armoured neck through which the rounds go in.
      m.box(-0.14, 0.22, 0.37, 0.52, 0.26, 0.2, C.low, { bevel: 0.022, top: C.edge });
      m.plane(-0.16, 0.352, 0.37, 0.42, 0.15, C.hole);
      m.box(0.085, 0.36, 0.3, 0.12, 0.08, 0.32, C.skin, { bevel: 0.022 });
    });
    m.part('feed', 0, 0.36, 0, () => { for (let i = 0; i < 7; i++) m.at(-0.35 + i * this.pitch, 0.358, 0.395, TAU / 4, () => round(m, C, 0, 0, 0, 0.027, 0.09)); }, 'head');
    m.part('gun', 0.1, Y, SIDE, () => {
      m.cyl(0.2, Y, SIDE, 0.125, 0.2, 14, C.metal, { axis: 'z', bevel: 0.016, capStart: true });
      m.box(0.31, Y, SIDE, 0.2, 0.16, 0.17, C.metal, { bevel: 0.03, bottom: true });
      pipe(m, 0.4, 0.62, Y, SIDE, 0.086, C.low, { cap: true, seg: 14, top: C.dark });
    }, 'head');
    m.part('barrel0', 0, Y, SIDE, () => {
      pipe(m, 0.45, 0.85, Y, SIDE, 0.064, C.steel);
      pipe(m, 0.85, 1.16, Y, SIDE, 0.058, C.steel, { r2: 0.052 });
      pipe(m, 1.14, 1.3, Y, SIDE, 0.056, C.sooty, { cap: true, top: C.hole });
      // Two flat baffles, as on the guns of tanks: a broad head seen from above.
      m.box(1.165, Y, SIDE, 0.055, 0.12, 0.235, C.metal, { bevel: 0.012, bottom: true });
      m.box(1.275, Y, SIDE, 0.055, 0.12, 0.2, C.metal, { bevel: 0.012, bottom: true });
    }, 'gun');
  },
};

const DRUM = { y: 0.38, r: 0.205, at: 0.122, from: -0.23, to: 0.13, n: 6 };
const revolver = {
  axis: DRUM.y + DRUM.at, mouths: [{ ahead: 1.18, side: 0 }], up: DRUM.y + DRUM.at, lamp: [0.13, 0.5, 0.36], port: { ahead: -0.4, side: 0.12, up: 0.35 }, recoil: 0.15, home: 0.2, bow: 0.08, tuck: 0.16, pitch: 0.082, brake: 0,
  make(m, C) {
    const { y, r, at, from, to, n } = DRUM, Y = this.axis;
    m.part('head', 0, 0, 0, () => {
      table(m, C);
      for (const s of [-1, 1]) m.box(-0.03, 0.27, s * 0.265, 0.36, 0.26, 0.07, C.low, { bevel: 0.022, top: C.edge });
      // The guide of the belt: two rails that rise out of the ring on the left.
      for (const x of [-0.2, 0.09]) for (const [a, b] of [[[-0.47, 0.2], [-0.38, 0.42]], [[-0.38, 0.42], [-0.17, 0.5]]]) flat(m, [[x - 0.018, a[1], a[0]], [x + 0.018, a[1], a[0]], [x + 0.018, b[1], b[0]], [x - 0.018, b[1], b[0]]], [x, 0, 0], C.edge);
    });
    m.part('gun', 0, y, 0, () => {
      // The cradle: a yoke in front that holds the barrel, a heavy breech block behind the drum, two rails between them.
      m.box(0.23, y + 0.02, 0, 0.12, 0.3, 0.44, C.skin, { bevel: 0.035, bottom: true });
      pipe(m, 0.16, 0.36, Y, 0, 0.115, C.skin, { cap: true, seg: 16, top: C.metal });
      m.box(-0.345, y + 0.03, 0, 0.15, 0.32, 0.38, C.skin, { bevel: 0.035, bottom: true });
      for (const s of [-1, 1]) pipe(m, -0.3, 0.2, y + 0.02, s * 0.235, 0.026, C.rod, { seg: 8 });
      status(m, C, -0.345, y + 0.2, 0);
    }, 'head');
    // The fluted drum: a chamber in each lobe, a groove between two.
    m.part('drum', 0, y, 0, () => {
      const N = 48, edge = (i) => { const a = (i / N) * TAU, f = Math.max(0, Math.cos(a * n + Math.PI)) ** 1.6; return [Math.cos(a) * (r - 0.062 * f), Math.sin(a) * (r - 0.062 * f), f]; };
      for (let i = 0; i < N; i++) {
        const [ay, az, f] = edge(i), [by, bz, g] = edge(i + 1), k = (f + g) / 2, out = unit([0, bz - az, -(by - ay)]), p = k > 0.55 ? C.plate : k > 0.12 ? C.metal : C.steel;
        const o = out[1] * (ay + by) + out[2] * (az + bz) > 0 ? out : out.map((v) => -v), corner = (x, a, b) => [x, y + a, b];
        flat(m, [corner(from, ay, az), corner(from, by, bz), corner(to, by, bz), corner(to, ay, az)], [0, y, 0], { ...p, c: p.c.map((v) => v * (0.9 + 0.1 * o[1])) });
        for (const [x, s] of [[from, -1], [to, 1]]) m.quad(corner(x, 0, 0), s > 0 ? corner(x, ay, az) : corner(x, by, bz), s > 0 ? corner(x, by, bz) : corner(x, ay, az), corner(x, 0, 0), [s, 0, 0], C.metal);
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, cy = y + Math.cos(a) * at, cz = Math.sin(a) * at;
        pipe(m, to, to + 0.004, cy, cz, 0.045, C.hole, { cap: true, seg: 10 });
        pipe(m, from - 0.012, from, cy, cz, 0.042, C.brass, { capStart: true, seg: 10 });
      }
    }, 'gun');
    m.part('barrel0', 0, Y, 0, () => {
      pipe(m, 0.15, 0.72, Y, 0, 0.076, C.steel, { seg: 16 });
      pipe(m, 0.72, 1.04, Y, 0, 0.068, C.steel, { r2: 0.06, seg: 16 });
      // The muzzle is thicker, as on the basic turret.
      pipe(m, 1.0, 1.18, Y, 0, 0.09, C.metal, { cap: true, top: C.hole, bevel: 0.02, capStart: true, seg: 16 });
    }, 'gun');
    // The belt, in four steps of its way up and over; it moves on by one round with each shot.
    m.part('feed', 0, 0.3, 0, () => {}, 'head');
    for (let i = 0; i < 5; i++) m.part(`round${i}`, -0.08, 0, 0, () => round(m, C, -0.1, 0, 0, 0.033, 0.22), 'head');
  },
};
const flanked = {
  axis: 0.42, mouths: [{ ahead: 1.26, side: 0 }], up: 0.42, lamp: [0.2, 0.52, -0.325], port: { ahead: -0.46, side: 0.1, up: 0.3 }, recoil: 0.075, home: 0.16, bow: 0.08, tuck: 0.2, pitch: 0.066, brake: 0, barrels: 6,
  make(m, C) {
    const Y = this.axis;
    m.part('head', 0, 0, 0, () => {
      table(m, C);
      for (const s of [-1, 1]) {
        const foot = [[0.27, 0.205], [0.27, 0.33], [0.1, 0.46], [-0.26, 0.46], [-0.4, 0.35], [-0.4, 0.205]].map(([x, z]) => [x, z * s]);
        const roof = [[0.06, 0.205], [0.06, 0.3], [0.0, 0.37], [-0.2, 0.37], [-0.28, 0.31], [-0.28, 0.205]].map(([x, z]) => [x, z * s]);
        casting(m, C, [[drawn(foot, 0.025), 0.12, C.low], [foot, 0.19], [roof, 0.6]], C.skin);
        // The door through which a housing is served, let into its roof.
        m.box(-0.11, 0.603, s * 0.285, 0.24, 0.014, 0.1, C.metal, { bevel: 0.005, top: tone(C.skin, 0.8) });
      }
      m.cyl(0, Y, 0, 0.07, 0.44, 12, C.metal, { axis: 'z', bevel: 0, cap: false });
    });
    m.part('gun', 0, Y, 0, () => {
      // The drum lies along the gun: a wide smooth casing between two worn rims, open on top where the rounds leave it.
      pipe(m, -0.47, -0.14, Y, 0, 0.17, C.skin, { seg: 20, cap: true, capStart: true, top: C.dark });
      for (const x of [-0.46, -0.16]) pipe(m, x - 0.018, x + 0.018, Y, 0, 0.18, C.edge, { seg: 20, cap: true, capStart: true });
      // The breech and the cradle, drawn in toward the barrels.
      m.box(-0.02, Y - 0.02, 0, 0.26, 0.24, 0.27, C.low, { bevel: 0.02, bottom: true });
      m.prism([[0.1, -0.15], [0.1, 0.15], [0.44, 0.105], [0.44, -0.105]], Y - 0.12, Y + 0.13, C.skin, { bevel: 0.03 });
      pipe(m, 0.42, 0.5, Y, 0, 0.115, C.metal, { seg: 16, cap: true, top: C.dark });
      // The way of the rounds: a trough between two rims, from the drum to the hood of the breech.
      m.plane(-0.14, Y + 0.176, 0, 0.36, 0.2, C.hole);
      for (const s of [-1, 1]) m.box(-0.14, Y + 0.18, s * 0.11, 0.38, 0.035, 0.025, C.edge, { bevel: 0.008 });
      m.box(0.075, Y + 0.17, 0, 0.1, 0.09, 0.25, C.skin, { bevel: 0.022 });
      status(m, C, -0.4, Y + 0.185, 0);
    }, 'head');
    m.part('feed', 0, Y, 0, () => { for (let i = 0; i < 5; i++) m.at(-0.3 + i * this.pitch, Y + 0.19, 0.035, TAU / 4, () => round(m, C, 0, 0, 0, 0.027, 0.115)); }, 'gun');
    m.part('barrel0', 0, Y, 0, () => {}, 'gun');
    m.part('spin', 0, Y, 0, () => {
      for (let i = 0; i < this.barrels; i++) {
        const a = ((i + 0.5) / this.barrels) * TAU, y = Y + Math.cos(a) * 0.066, z = Math.sin(a) * 0.066;
        pipe(m, 0.4, 1.24, y, z, 0.029, C.steel, { seg: 8, cap: true, top: C.hole });
      }
      pipe(m, 0.4, 1.2, Y, 0, 0.03, C.dark, { seg: 8, cap: true });
      // Two clamps hold them together: a narrow one half way, a sooty sleeve at the muzzle.
      pipe(m, 0.78, 0.82, Y, 0, 0.102, C.metal, { seg: 16, cap: true, capStart: true, top: C.dark });
      pipe(m, 1.09, 1.2, Y, 0, 0.106, C.sooty, { seg: 16, cap: true, capStart: true, top: C.dark });
    }, 'barrel0');
  },
};
export const BODIES = { naval, twin, casemate, revolver, flanked };
/** Where the belt of the revolver runs: height and side, by how many rounds it is from its lower end. */
const BELT = [[0.2, -0.47], [0.3, -0.445], [0.41, -0.395], [0.475, -0.315], [0.505, -0.235], [0.5, -0.15]];

export function build({ cap = 8, form = 'naval' } = {}) {
  const m = new Mesher(), C = colours(), body = BODIES[form];
  ring(m, C);
  body.make(m, C);
  m.part('lamp', ...body.lamp, () => m.at(...body.lamp, 0, () => lamp(m, C, 0.8)), 'head');
  return new RigSet('autocannon', { [form]: new Rig('autocannon', m, { cap, glows: 2, tints: 2 }) });
}

/** The kick of a shot, 1 = all the way back: thrown back at once, pushed home within `home` seconds. */
const kick = (a, home) => (a < 0 || a > home ? 0 : a < 0.028 ? a / 0.028 : 1 - smooth((a - 0.028) / (home - 0.028)));
export function pose(o, form, s, t) {
  const b = BODIES[form], r = o.put(form, { x: s.x, y: s.y, z: s.z, yaw: 0 }), aim = s.aim, w = clamp01(s.wake), asleep = 1 - smooth(w);
  const kicks = b.mouths.map((_, i) => kick(s.since[i] ?? -1, b.home)), all = Math.max(...kicks), twist = kicks.length > 1 ? 0.035 * (kicks[0] - kicks[1]) : 0;
  r.turn('head', 0, -aim + twist).move('head', -Math.cos(aim) * 0.035 * all, 0, -Math.sin(aim) * 0.035 * all);
  r.turn('gun', 0, 0, 0.03 * all - b.bow * asleep);
  kicks.forEach((k, i) => r.move(`barrel${i}`, -b.recoil * k - b.tuck * asleep));
  // The rounds step on in the first tenth of a second after a shot.
  const step = s.fed % 1;
  if (b.barrels) r.turn('spin', (s.fed * TAU) / b.barrels);
  if (form === 'naval') r.move('feed', 0, 0, b.pitch * step);
  else if (form !== 'revolver') r.move('feed', b.pitch * step);
  else {
    r.turn('drum', (s.fed * TAU) / DRUM.n);
    for (let i = 0; i < 5; i++) {
      const [p, q] = [BELT[i], BELT[i + 1]];
      r.move(`round${i}`, 0, p[0] + (q[0] - p[0]) * step, p[1] + (q[1] - p[1]) * step);
    }
  }
  r.turn('lamp', 0, s.beam === undefined ? 0 : aim - s.beam, 0);
  statusLight(r, { wake: w, lit: s.lit, mode: 'on' }, t);
  return r.glow(2, 0.03 + 0.97 * s.lit).done();
}
