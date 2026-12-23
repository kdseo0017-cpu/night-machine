// The sister of the bed: pressed and painted sheet steel, the same mattress and blanket. Its head board is the medical unit
// itself, white, deep, hollow, as the bed-head units of a ward. On it a teal plus in the middle and, far from that, the
// status light at the right end. 1 x 2, head at -z. Broken, it lies in two halves (bedparts.js) and the unit is torn off.
//   state: { x, z, yaw, used: 0 | 1, mode: 'nopower' | any other, hurt }
import { charred, dragged, halfMattress, lie, lower, sooty, stuffing, upper } from './bedparts.js';
import { Mesher, mixPaint, Rig, RigSet, slots, smooth, statusLight, TAU, tone } from './kit.js';

/** The paint on the steel: pale metal grey, a little away from the cream of the linen. */
const paintOf = (C) => ({ ...tone(mixPaint(C.mark, C.light, 1.3), 0.86), r: 0.4, m: 0.2 });

/** An outline with round corners, drawn in by `d`; always the same number of points. */
function outline(w, z0, z1, r, d = 0) {
  const out = [], k = Math.max(r - d, 0.004), hx = w / 2 - d - k, a = z0 + d + k, b = z1 - d - k;
  for (const [x, z, from] of [[hx, b, 0], [-hx, b, 1], [-hx, a, 2], [hx, a, 3]]) for (let i = 0; i <= 3; i++) out.push([x + k * Math.cos(((from + i / 3) * TAU) / 4), z + k * Math.sin(((from + i / 3) * TAU) / 4)]);
  return out;
}
/** Sheet steel seen from above: a crisp folded edge, a flat rim and a field pressed in by `deep`. */
function pressed(m, w, z0, z1, y0, y1, P, { r = 0.035, rim = 0.032, deep = 0.018, field = P } = {}) {
  const e = 0.016, edge = tone(P, 1.28), ring = (d) => outline(w, z0, z1, r, d);
  const steps = [[ring(0), y0], [ring(0), y1 - e], [ring(e), y1], [ring(rim), y1], [ring(rim + 0.014), y1 - deep]];
  for (let s = 0; s + 1 < steps.length; s++) {
    const [A, ya] = steps[s], [B, yb] = steps[s + 1];
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length;
      m.fan([[A[j][0], ya, A[j][1]], [A[i][0], ya, A[i][1]], [B[i][0], yb, B[i][1]], [B[j][0], yb, B[j][1]]], s === 1 ? edge : P);
    }
  }
  m.fan(steps[4][0].map(([x, z]) => [x, y1 - deep, z]).reverse(), field);
}

/** A board at one end: one hollow sheet from edge to edge, a wide field pressed out of its outer face; two short feet. */
function board(m, z0, z1, top, P, C, rim, w = 0.94, feet = [0.05 - w / 2, w / 2 - 0.05]) {
  const h = top - 0.2, y = 0.1 + h / 2;
  for (const x of feet) m.box(x, 0.05, (z0 + z1) / 2, 0.06, 0.1, z1 - z0 - 0.03, C.dark, { bevel: 0 });
  pressed(m, w, z0, z1, 0.08, top, P, { rim, field: tone(P, 0.84) });
  m.at(0, y, z0 < 0 ? z0 : z1, z0 < 0 ? Math.PI : 0, () => m.prism(outline(w - 0.14, -h / 2, h / 2, 0.04), -0.01, 0.012, tone(P, 0.95), { bevel: 0.012 }), Math.PI / 2);
}

/** The pan in which the mattress lies, between two folded side rails. */
function pan(m, z0, z1, P, C) {
  const mid = (z0 + z1) / 2, l = z1 - z0;
  m.box(0, 0.15, mid, 0.82, 0.06, l, tone(C.dark, 0.9), { bevel: 0 });
  for (const x of [-0.42, 0.42]) m.box(x, 0.19, mid, 0.058, 0.2, l, tone(P, 0.8), { bevel: 0.012, top: P });
}

/** Cloth over a sleeper: high in the middle, flat where it is tucked in along the rails and behind the feet. */
function hill(x, z) {
  const u = Math.min(1, Math.abs(x) / (0.378 - 0.055 * smooth((z - 0.1) / 0.7)));
  return 0.3 + 0.025 * (1 - u ** 10) + (0.53 - 0.05 * smooth((z + 0.05) / 0.6)) * (1 - smooth((z - 0.42) / 0.42)) * (1 - u ** 3.2);
}
function drape(m, z0, z1, up, P, nx, nz) {
  const e = 0.01, rows = [];
  for (let j = 0; j <= nz; j++) {
    rows.push(Array.from({ length: nx + 1 }, (_, i) => {
      const z = z0 + ((z1 - z0) * j) / nz, x = -0.378 + (0.756 * i) / nx;
      return m.v(x, hill(x, z) + up, z, hill(x - e, z) - hill(x + e, z), 2 * e, hill(x, z - e) - hill(x, z + e), P);
    }));
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) m.q(rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1], rows[j][i]);
}

/** The blanket, flat and over a sleeper, its upper edge turned down. */
function blanket(m, P) {
  const turned = tone(P, 0.8);
  m.part('flat', 0, lie, 0.35, () => {
    m.box(0, 0.265, 0.38, 0.756, 0.09, 0.97, P, { bevel: 0.025 });
    m.box(0, 0.285, -0.09, 0.76, 0.1, 0.2, turned, { bevel: 0.025 });
  });
  m.part('over', 0, lie, 0.35, () => {
    drape(m, 0.02, 0.868, 0, P, 14, 12);
    drape(m, -0.045, 0.115, 0.03, turned, 14, 2);
  });
}

/** The head board of a hospital bed: the same hollow sheet, white and deep enough for what is in it. */
function unit(m, C) {
  const top = 0.53, mid = -0.83;
  board(m, -0.98, -0.68, top, C.body, C, 0.02);
  const y = top - 0.017;
  m.box(0, y, mid, 0.2, 0.012, 0.068, C.medic, { bevel: 0 });
  for (const z of [-0.067, 0.067]) m.box(0, y, mid + z, 0.068, 0.012, 0.066, C.medic, { bevel: 0 });
  m.cyl(0.362, y, mid, 0.062, 0.03, 12, C.dark, { bevel: 0.008 });
  m.ball(0.362, y + 0.014, mid, 0.043, 0.034, 0.043, C.status, { seg: 10, rings: 3, half: true });
}

/** Half the width of the lower half, its foot board bent narrower. */
const BENT = 0.37;

/** A folded rail that has torn: straight, and then a flap of bare sheet bent out of line. */
function rail(m, x, z0, z1, P, C, out, deep = 0.2) {
  m.box(x, 0.29 - deep / 2, (z0 + z1) / 2, 0.058, deep, Math.abs(z1 - z0), tone(P, 0.8), { bevel: 0.012, top: P });
  m.at(x, 0.27, z1, out, () => m.box(0, 0, Math.sign(z1 - z0) * 0.05, 0.075, 0.03, 0.12, C.light, { bevel: 0.006 }), Math.sign(z1 - z0) * 0.3);
}

/** The medical unit torn off the bed: askew, down on one side, its left end burst open, its lamp dead. */
function loose(m, C) {
  const top = 0.53, mid = -0.83, y = top - 0.017, black = sooty(C.dark, 0.7);
  board(m, -0.98, -0.68, top, C.body, C, 0.02);
  m.box(0, y, mid, 0.2, 0.012, 0.068, C.medic, { bevel: 0 });
  for (const z of [-0.067, 0.067]) m.box(0, y, mid + z, 0.068, 0.012, 0.066, C.medic, { bevel: 0 });
  // The lamp: black glass, no light in it.
  m.cyl(0.362, y, mid, 0.062, 0.03, 12, C.dark, { bevel: 0.008 });
  m.ball(0.362, y + 0.014, mid, 0.043, 0.034, 0.043, black, { seg: 10, rings: 3, half: true });
  // The burst end: a hole with a torn edge, and soot that fades into the white.
  const at = (k, P) => [[-0.454, -0.964], [-0.3, -0.964], [-0.24, -0.9], [-0.29, -0.83], [-0.21, -0.77], [-0.27, -0.696], [-0.454, -0.696]].map(([x, z]) => m.v(x > -0.4 ? x + k : x, top + 0.004 - k * 0.04, z, 0, 1, 0, P));
  const c = m.v(-0.38, top + 0.004, mid, 0, 1, 0, black), ring = at(0, black), near = at(0.012, sooty(C.body, 0.7)), far = at(0.1, C.body);
  for (let i = 0; i < ring.length; i++) m.t(c, ring[(i + 1) % ring.length], ring[i]);
  for (let i = 0; i + 1 < ring.length; i++) { m.q(ring[i], ring[i + 1], near[i + 1], near[i]); m.q(near[i], near[i + 1], far[i + 1], far[i]); }
}

function wreck(m, C, steel, wool) {
  const linen = tone(C.linen, 0.94);
  m.at(0, 0.03, -0.83, 0.13, () => m.at(0, 0, 0.86, 0, () => loose(m, C)), 0, -0.09);
  // What it hung on: two leads, still in it.
  for (const [x, dx, l] of [[-0.35, 0.12, 0.34], [-0.25, 0.08, 0.2]]) m.tube(Array.from({ length: 7 }, (_, i) => [x + dx * Math.sin((i / 6) * 2.6), 0.42 - 0.12 * smooth(i / 4), -0.72 + l * (i / 6), 0.022]), 6, C.rubber);
  upper(m, () => {
    m.box(0, 0.15, -0.36, 0.82, 0.06, 0.72, tone(C.dark, 0.9), { bevel: 0 });
    rail(m, -0.42, -0.66, -0.12, steel, C, 0.35);
    rail(m, 0.42, -0.66, -0.06, steel, C, -0.35);
    halfMattress(m, 0.744, -0.68, -0.05, lie, linen, 0);
  });
  lower(m, () => {
    board(m, 0.84, 0.94, 0.38, steel, C, undefined, 0.84, [-0.37]);
    m.box(0, 0.17, 0.5, 0.72, 0.06, 0.74, tone(C.dark, 0.9), { bevel: 0 });
    rail(m, -BENT, 0.84, 0.24, steel, C, -0.4, 0.14);
    rail(m, BENT, 0.84, 0.12, steel, C, 0.5, 0.14);
    halfMattress(m, 0.66, 0.83, 0.14, lie, linen, 1);
  });
  charred(m);
  stuffing(m, C.linen);
  m.at(0.08, 0.27, -0.42, 0.5, () => m.box(0, 0, 0, 0.5, 0.13, 0.25, C.linen, { bevel: 0.05 }), 0.12);
  lower(m, () => dragged(m, wool, BENT, 0.305));
}

export function build({ cap = 1 } = {}) {
  const C = slots('hospital'), steel = paintOf(C), wool = mixPaint(C.linen, C.blanket, 1.12), m = new Mesher(), broken = new Mesher();
  unit(m, C);
  m.part('foot', 0.43, 0.2, 0.93, () => board(m, 0.88, 0.98, 0.38, steel, C));
  pan(m, -0.86, 0.88, steel, C);
  m.box(0, 0.2, 0, 0.744, 0.14, 1.69, tone(C.linen, 0.94), { bevel: 0.035 });
  m.part('pillow', 0, lie, -0.545, () => m.box(0, 0.32, -0.545, 0.56, 0.13, 0.26, C.linen, { bevel: 0.05 }));
  // The one blanket colour, a shade further from the linen.
  blanket(m, wool);
  wreck(broken, C, steel, wool);
  return new RigSet('hospital', { whole: new Rig('hospital', m, { cap, glows: 1, tints: 2 }), wreck: new Rig('hospitalWreck', broken, { cap: 4 }) });
}

export function pose(o, s, t) {
  if (s.hurt) return void o.put('wreck', s).done();
  const r = o.put('whole', s), b = 0.5 + 0.5 * Math.sin(t * 1.9 + (s.x || 0) * 5.1 + (s.z || 0) * 1.7);
  r.show('flat', !s.used).show('over', !!s.used);
  if (s.used) r.size('over', 1, 1 + b * 0.04, 1).size('pillow', 1.06, 0.8, 1.05);
  statusLight(r, { ...s, mode: s.mode === 'nopower' ? 'nopower' : s.used ? 'work' : 'idle' }, t);
  r.done();
}
