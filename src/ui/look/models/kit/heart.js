// A steam turbine set laid into one square block, all on one shaft that runs from left to right: the boiler with its
// one eye to the fire, the turbine, the generator. The upper half of the generator's casing is off, as it is on the real
// machine when somebody works on it, so its winding lies open to the sky: turns of thick copper laid like a saddle round
// a pole of iron. The boiler reaches over the middle of the block. Four clamps hold the two by their flanges. A bunker
// lies along the front and one along the back; its floor falls towards the fire, so it empties from the right to the left
// and the bare plate shows what is gone.
import { addFaces, blot, clamp01, lerp, Mesher, mixPaint, Rig, rng, shardFaces, slots, TAU, tone } from './kit.js';

const RAD = Math.PI / 180;
export const EYE_AT = -0.5; // the eye, in the middle of the boiler (x)
const BOILER = EYE_AT, HEAD = 0.84; // the middle of the boiler (x) and the radius of its flange
const AXIS = 0.4; // height of the shaft
const COIL = 0.92, DRUM = 0.6; // the middle of the generator (x) and the radius of its iron
const EYE = 0.8, LID = 0.262; // the ball of the two eyelids: height of its middle, radius
const GONE = [0.38, 0.6]; // the piece of the winding that burns out when it is damaged, as parts of the way round
const STEPS = 16; // steps of shale, by turns behind and in front, the first ones at the fire
const NEAR = -0.83, FAR = 0.85; // where the first and the last lie (x)

/** The floor of the bunkers. */
const plateAt = (x) => lerp(0.14, 0.36, (x + 0.98) / 1.96);

/** A curved sheet: f(u, v) gives [x, y, z, nx, ny, nz] for u, v = 0..1. It turns its facets to where the normals point. */
function sheet(m, nu, nv, f, P) {
  const at = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) at.push(m.v(...f(i / nu, j / nv), P));
  const facing = (a, b, c) => {
    const [p, q, r] = [a, b, c].map((k) => m.p.slice(k * 3, k * 3 + 3)), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]);
    return (u[1] * w[2] - u[2] * w[1]) * m.n[a * 3] + (u[2] * w[0] - u[0] * w[2]) * m.n[a * 3 + 1] + (u[0] * w[1] - u[1] * w[0]) * m.n[a * 3 + 2];
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const [a, b, c, d] = [i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1].map((k) => at[k]);
    if (facing(a, b, c) + facing(a, c, d) > 0) m.q(a, b, c, d);
    else m.q(d, c, b, a);
  }
}
/** A point of the lying machine: x along the shaft, r away from it, a = angle from straight up towards the front. */
const on = (x, r, a) => [x, AXIS + Math.cos(a) * r, Math.sin(a) * r];
/** The upper part of a turned shape round the lying shaft: section = [[x, r], ...]; steps shorter than 0.05 are bevels. */
function arch(m, section, P, { half = 100, n = 24, paints = null } = {}) {
  const steps = section.slice(1).map(([x, r], i) => {
    const [dx, dr] = [x - section[i][0], r - section[i][1]], l = Math.hypot(dx, dr);
    return { nx: -dr / l, nr: dx / l, bevel: l < 0.05 };
  });
  steps.forEach((s, i) => {
    const n0 = s.bevel ? steps[i - 1] ?? s : s, n1 = s.bevel ? steps[i + 1] ?? s : s;
    sheet(m, n, 1, (u, v) => {
      const a = (u * 2 - 1) * half * RAD, k = v ? n1 : n0, at = section[i + v];
      return [...on(at[0], at[1], a), k.nx, k.nr * Math.cos(a), k.nr * Math.sin(a)];
    }, paints ? paints[i] : P);
  });
}
/** A bent bar along points = [[x, y, z, radius], ...]. Its cross-section is carried along without a twist. */
function bar(m, points, sides, P) {
  const n = points.length - 1, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1));
  let u = null;
  const rings = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    u ??= Math.abs(d[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
    const k = dot(u, d);
    u = unit(u.map((v, q) => v - d[q] * k));
    return { p, u, w: [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]] };
  });
  sheet(m, n, sides, (a, b) => {
    const { p, u: e, w } = rings[Math.round(a * n)], c = Math.cos(b * TAU), f = Math.sin(b * TAU), out = [0, 1, 2].map((q) => e[q] * c + w[q] * f);
    return [...out.map((v, q) => p[q] + v * p[3]), ...out];
  }, P);
}
/** How high the boiler's head is at this distance from its middle. */
const DOME = [[0.75, 0.58], [0.745, 0.67], [0.68, 0.8], [0.54, 0.91], [0.36, 0.96], [0.3, 0.97]];
const domeAt = (r) => {
  const i = DOME.findIndex((p, k) => k > 0 && p[0] <= r);
  return i < 0 ? 0.97 : lerp(DOME[i][1], DOME[i - 1][1], (r - DOME[i][0]) / (DOME[i - 1][0] - DOME[i][0]));
};
/**
 * One turn of the winding: a rectangle with round corners, `long` along the shaft and `wide` round the iron (both halves),
 * laid on the drum. from, to = 0..1 of the way round, which starts in the middle of the back and passes the right end first.
 */
function turn(m, long, wide, P, { from = 0, to = 1, up = 0, lift = 0, thick = 0.086 } = {}) {
  const c = 0.13, path = [[0, -wide]];
  for (const [x, w, a0] of [[long - c, c - wide, -90], [long - c, wide - c, 0], [c - long, wide - c, 90], [c - long, c - wide, 180]]) {
    const n = path[path.length - 1];
    // The way round the drum needs points of its own, or it would cut through the iron.
    const first = [x + Math.cos(a0 * RAD) * c, w + Math.sin(a0 * RAD) * c];
    for (let k = 1; k < 7; k++) if (Math.abs(first[1] - n[1]) > 0.1) path.push([first[0], lerp(n[1], first[1], k / 7)]);
    for (let k = 0; k <= 4; k++) path.push([x + Math.cos((a0 + k * 22.5) * RAD) * c, w + Math.sin((a0 + k * 22.5) * RAD) * c]);
  }
  path.push([0, -wide]);
  const n = path.length - 1, some = path.slice(Math.round(from * n), Math.round(to * n) + 1), r = DRUM + 0.04;
  bar(m, some.map(([x, w], i) => [...on(COIL + x, r + up + lift * (i / (some.length - 1)), w / r), thick]), 8, P);
}
const nut = (m, x, y, z, r, h, P, top) => m.cyl(x, y + h / 2, z, r, h, 6, P, { top, bevel: r * 0.22 });

export function build({ cap = 1 } = {}) {
  const C = slots('heart');
  const m = new Mesher();
  const chance = rng(31);
  // Varnished, as windings are: brown and dull, so that the fire stays the one bright thing.
  const copper = { ...mixPaint(tone(C.copper, 0.5), C.dark, 0.2), r: 0.45, m: 0.45 };

  // ---- the block
  const cut = 1.0;
  m.prism([[-1.46, -cut], [-cut, -1.46], [cut, -1.46], [1.46, -cut], [1.46, cut], [cut, 1.46], [-cut, 1.46], [-1.46, cut]], 0, 0.1, C.dark, { bevel: 0.03 });
  for (const s of [-1, 1]) {
    // The bunker: one worn, bright plate that falls towards the fire, and a low wall to tip the baskets over.
    // The plate is shaded as if it lay flat, so that a lamp on one side does not make the two look different.
    sheet(m, 1, 1, (u, v) => { const x = lerp(-0.98, 0.98, u); return [x, plateAt(x), s * (v ? 0.9 : 1.41), 0, 1, 0]; }, tone(C.light, 0.9));
    m.box(0, 0.28, s * 1.425, 1.96, 0.48, 0.07, C.metal, { top: C.light, bevel: 0.02 });
  }

  // ---- the shale: dark and oily
  const shale = { ...tone(C.shale, 0.5), r: 0.65 };
  for (let i = 0; i < STEPS; i++) {
    const s = i % 2 ? 1 : -1, x = lerp(NEAR, FAR, Math.floor(i / 2) / (STEPS / 2 - 1)), y = plateAt(x);
    m.part(`shale${i}`, 0, 0, 0, () => {
      m.box(x, y + 0.04, s * 1.12, 0.25, 0.14, 0.46, tone(shale, 0.5), { bevel: 0.04 });
      const lumps = i % 4 < 2 ? [[-0.04, 1.0, 0.14], [0.03, 1.23, 0.155]] : [[0.02, 1.24, 0.13], [-0.03, 1.03, 0.16]];
      // Beside the boiler the heap reaches in under its flange.
      if (x < 0.05) lumps.push([0.02, Math.abs(x - BOILER) < 0.3 ? 0.9 : 0.8, 0.13]);
      for (const [dx, z, k] of lumps) {
        const f = shardFaces(chance, k, 0.1, k, 7, { depth: [0.62, 0.92] });
        m.at(x + dx, y + 0.13, s * z, chance() * TAU, () => addFaces(m, f, tone(shale, 0.75 + 0.5 * chance())), (chance() - 0.5) * 0.3, (chance() - 0.5) * 0.3);
      }
    });
  }

  // ---- the boiler
  m.at(BOILER, 0, 0, 0, () => {
    m.cyl(0, 0.28, 0, 0.74, 0.4, 32, C.dark, { cap: false });
    m.lathe(0, 0, 0, [[0.74, 0.44], [HEAD, 0.45, 1], [HEAD, 0.57], [HEAD - 0.03, 0.6, 1], [0.7, 0.6]], 40, C.frame);
    m.lathe(0, 0, 0, DOME, 40, C.body, { paintFn: (i) => tone(C.body, 1 + i * 0.04) });
    // The eye: a thick ring, and deep in it lumps of shale that smoulder; the fire itself shows only between them.
    m.lathe(0, 0, 0, [[0.35, 0.95], [0.35, 1.0], [0.33, 1.03, 1], [0.29, 1.03], [0.275, 1.0, 1], [0.275, 0.68]], 28, C.frame, { paintFn: (i) => (i < 4 ? C.frame : C.dark) });
    m.cyl(0, 0.77, 0, 0.25, 0.02, 20, tone(C.fire, 0.75), { bevel: 0 });
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = 0.075 * Math.sqrt(i);
      m.at(Math.cos(a) * d, 0.79, Math.sin(a) * d, chance() * TAU, () => addFaces(m, shardFaces(chance, 0.068, 0.03, 0.06, 6, { depth: [0.8, 1.05] }), tone(C.fire, 0.07 + 0.09 * (i % 3))));
    }
  });
  // Two eyelids on one hinge: the damper. They turn down into the ring.
  for (const s of [-1, 1]) m.part(s < 0 ? 'lidB' : 'lidF', BOILER, EYE, 0, () => {
    const at = (r, long, down) => [BOILER + Math.sin(long) * r, EYE + Math.cos(long) * Math.cos(down) * r, s * Math.cos(long) * Math.sin(down) * r];
    sheet(m, 16, 6, (u, v) => {
      const [a, b] = [(u * 2 - 1) * 88 * RAD, v * 95 * RAD], p = at(LID, a, b);
      return [...p, p[0] - BOILER, p[1] - EYE, p[2]];
    }, tone(C.frame, 1.15));
    const edge = [];
    for (let k = 0; k <= 12; k++) edge.push([...at(LID - 0.005, ((k / 12) * 2 - 1) * 84 * RAD, 4 * RAD), 0.02]);
    bar(m, edge, 5, C.metal);
  });

  // ---- the turbine: a short drum between the two
  arch(m, [[0.1, 0.5], [0.38, 0.5], [0.41, 0.47], [0.41, 0.2]], C.frame, { paints: [C.frame, tone(C.frame, 1.2), C.dark] });

  // ---- the generator: a flange like the boiler's, the iron on it, and the winding round its pole
  m.box(COIL, 0.29, 0, 1.0, 0.42, 1.76, C.dark, { top: C.frame, bevel: 0.04 });
  arch(m, [[COIL - 0.47, 0.3], [COIL - 0.47, DRUM - 0.03], [COIL - 0.44, DRUM], [COIL + 0.44, DRUM], [COIL + 0.47, DRUM - 0.03], [COIL + 0.47, 0.3]], C.dark, { half: 90, paints: [C.dark, C.dark, tone(C.dark, 0.8), C.dark, C.dark] });
  const [A, B] = [[0.385, 0.76], [0.215, 0.59]]; // the two turns
  const POLE = 0.12;
  arch(m, [[COIL - POLE, DRUM - 0.02], [COIL - POLE, DRUM + 0.04], [COIL - POLE + 0.03, DRUM + 0.07], [COIL + POLE - 0.03, DRUM + 0.07], [COIL + POLE, DRUM + 0.04], [COIL + POLE, DRUM - 0.02]], C.frame, { half: 43 });
  for (const [long, wide] of [A, B]) {
    m.part('base', 0, 0, 0, () => { turn(m, long, wide, copper, { to: GONE[0] }); turn(m, long, wide, copper, { from: GONE[1] }); });
    m.part('whole', 0, 0, 0, () => turn(m, long, wide, copper, { from: GONE[0], to: GONE[1] }));
  }

  // ---- four clamps in the corners, two on the flange of the boiler and two on that of the generator
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? -1 : 1, [x, z] = [sx * 1.16, sz * 1.16];
    m.prism([[0.95, 0.95], [1.46, 0.95], [1.46, 1.3], [1.3, 1.46], [0.95, 1.46]].map(([a, b]) => [a * sx, b * sz]), 0, 0.72, C.dark, { top: tone(C.frame, 0.9) });
    const to = Math.atan2(z, (sx < 0 ? BOILER : 1.0) - x); // the way from the post to what it holds
    const long = sx < 0 ? 0.62 : 0.44;
    m.part(`claw${i}`, x, 0.75, z, () => m.at(x, 0.72, z, to, () => {
      const back = [100, 130, 160, 200, 230, 260].map((d) => [Math.cos(d * RAD) * 0.2, Math.sin(d * RAD) * 0.2]);
      m.prism([[long, -0.1], [long, 0.1], ...back], 0, 0.22, C.dark, { top: tone(C.frame, 1.15), bevel: 0.045 });
      nut(m, 0, 0.2, 0, 0.115, 0.09, C.frame, C.metal);
    }, 0, -0.14));
  }

  // ---- damaged: the front right corner of the winding has burnt out, and its clamp has let go
  m.part('hurt', 0, 0, 0, () => {
    const soot = tone(C.dark, 0.5), [a, b] = GONE;
    for (const [long, wide] of [A, B]) {
      turn(m, long, wide, soot, { from: a, to: a + 0.07, lift: 0.12, thick: 0.07 });
      turn(m, long, wide, soot, { from: b - 0.06, to: b, thick: 0.07 });
    }
    blot(m, COIL + 0.2, 0.505, 0.68, 0.3, 0.08, 4, soot);
  });

  // ---- the upgrade: a third turn of copper on top of the two and a taller pole; a second ring of iron on the boiler
  m.part('two', 0, 0, 0, () => {
    turn(m, 0.3, 0.675, copper, { up: 0.07 });
    arch(m, [[COIL - 0.09, DRUM], [COIL - 0.09, DRUM + 0.11], [COIL - 0.06, DRUM + 0.14], [COIL + 0.06, DRUM + 0.14], [COIL + 0.09, DRUM + 0.11], [COIL + 0.09, DRUM]], C.metal, { half: 36 });
    m.lathe(BOILER, 0, 0, [[0.46, 0.9], [0.46, 1.0], [0.43, 1.04, 1], [0.34, 1.04]], 36, C.frame);
    for (let i = 0; i < 4; i++) {
      const a = TAU / 8 + (i * TAU) / 4;
      bar(m, [0.42, 0.52, 0.64, 0.73, 0.76].map((r, k) => [BOILER + Math.cos(a) * r, k < 4 ? domeAt(r) : 0.58, Math.sin(a) * r, 0.075]), 8, C.frame);
    }
  });
  return new Rig('heart', m, { cap, glows: 2 });
}

/** `without` = parts that have been taken off. */
export function pose(o, s, t) {
  const r = o.put(s), fuel = clamp01(s.fuel ?? 1), burn = s.burn ?? 0.7, two = (s.tier ?? 1) >= 2;
  for (let i = 0; i < STEPS; i++) {
    const there = clamp01(fuel * STEPS - i);
    r.show(`shale${i}`, there > 0.01).move(`shale${i}`, 0, -0.12 * (1 - there), 0);
  }
  // At home a slit, in battle wide open; without fire the lids are shut.
  const open = burn <= 0 ? 0 : (26 + 52 * clamp01((burn - 0.7) / 0.3)) * RAD;
  r.turn('lidB', -open).turn('lidF', open);
  r.glow(2, burn * (s.light ?? 1) * (0.9 + 0.1 * Math.sin(t * 5.3 + 2 * Math.sin(t * 2.1))));
  if (s.hurt) r.turn('claw3', 0, 0.75, 0).move('claw3', 0.02, 0.02, 0.03);
  for (const part of s.without ?? []) r.hide(part);
  r.show('whole', !s.hurt).show('hurt', !!s.hurt).show('two', two).done();
}
