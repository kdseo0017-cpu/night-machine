// What the four designs for the generator's second tier share (heart-2a.js to heart-2d.js): the block with its bunkers,
// the shale in them, the eye with its two lids, the clamps, and the ways to draw cast iron and wound copper. None of it is
// used by the game yet. The words of its state are those of heart.js: `fuel`, `burn`, `light`.
import { addFaces, clamp01, lerp, mixPaint, rng, shardFaces, TAU, tone } from './kit.js';

export const RAD = Math.PI / 180;
const STEPS = 16; // steps of shale, by turns behind and in front, the first ones at the left
const [LEFT, RIGHT] = [-0.98, 0.98]; // the ends of the bunkers
const WALL = 1.425; // the low wall over which the baskets are tipped

/** The few materials: rough cast iron, black iron, worked steel, pale steel, varnished copper. */
export function materials(C) {
  return {
    cast: { ...tone(C.frame, 0.86), r: 0.68, m: 0.25 },
    castLight: { ...tone(C.frame, 1.12), r: 0.6, m: 0.3 },
    black: { ...C.dark, r: 0.75, m: 0.15 },
    steel: { ...tone(C.metal, 0.92), r: 0.38, m: 0.55 },
    pale: { ...C.light, r: 0.32, m: 0.55 },
    copper: { ...mixPaint(tone(C.copper, 0.62), C.dark, 0.14), r: 0.42, m: 0.5 },
  };
}

// ---- shapes

/** A curved sheet: f(u, v) gives [x, y, z, nx, ny, nz] for u, v = 0..1. It turns its facets to where the normals point. */
export function sheet(m, nu, nv, f, P) {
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
/** A point of a machine that lies along x with its shaft at height `axis`: r away from it, a = angle from straight up towards the front. */
export const lying = (axis) => (x, r, a) => [x, axis + Math.cos(a) * r, Math.sin(a) * r];
/** The upper part of a turned shape round a lying shaft: section = [[x, r], ...]; steps shorter than 0.06 are bevels. */
export function arch(m, axis, section, P, { half = 96, n = 24, paints = null } = {}) {
  const on = lying(axis);
  const steps = section.slice(1).map(([x, r], i) => {
    const [dx, dr] = [x - section[i][0], r - section[i][1]], l = Math.hypot(dx, dr);
    return { nx: -dr / l, nr: dx / l, bevel: l < 0.06 };
  });
  steps.forEach((s, i) => {
    const n0 = s.bevel ? steps[i - 1] ?? s : s, n1 = s.bevel ? steps[i + 1] ?? s : s;
    sheet(m, n, 1, (u, v) => {
      const a = (u * 2 - 1) * half * RAD, k = v ? n1 : n0, at = section[i + v];
      return [...on(at[0], at[1], a), k.nx, k.nr * Math.cos(a), k.nr * Math.sin(a)];
    }, paints ? paints[i] : P);
  });
}
/** A drum on that shaft from x0 to x1, its two rims bevelled. */
export function drum(m, axis, x0, x1, r, P, { bevel = 0.04, face = P, ...o } = {}) {
  arch(m, axis, [[x0, 0.1], [x0, r - bevel], [x0 + bevel, r], [x1 - bevel, r], [x1, r - bevel], [x1, 0.1]], P, { ...o, paints: [face, P, P, P, face] });
}
/** A bent bar along points = [[x, y, z, radius], ...]. Its cross-section is carried along without a twist. `closed`: the last point is the first one. */
export function bar(m, points, sides, P, { closed = false } = {}) {
  const n = points.length - 1, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1));
  let u = null;
  const rings = points.map((p, i) => {
    const a = points[i === 0 ? (closed ? n - 1 : 0) : i - 1], b = points[i === n ? (closed ? 1 : n) : i + 1], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    u ??= Math.abs(d[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0];
    const k = dot(u, d);
    u = unit(u.map((v, q) => v - d[q] * k));
    return { p, u, w: [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]] };
  });
  sheet(m, n, sides, (a, b) => {
    const { p, u: e, w } = rings[Math.round(a * n)], c = Math.cos(b * TAU), f = Math.sin(b * TAU), out = [0, 1, 2].map((q) => e[q] * c + w[q] * f);
    return [...out.map((v, q) => p[q] + v * p[3]), ...out];
  }, P);
}
/** A flat rounded rectangle as points [[a, b], ...], once round: half as long as `long`, half as wide as `wide`, corner c. `most` = the longest step on its straight sides. */
export function oblong(long, wide, c, most = 0.14, corner = 5) {
  const path = [];
  for (const [x, w, a0] of [[long - c, c - wide, -90], [long - c, wide - c, 0], [c - long, wide - c, 90], [c - long, c - wide, 180]]) {
    for (let k = 0; k <= corner; k++) {
      const p = [x + Math.cos((a0 + (k * 90) / corner) * RAD) * c, w + Math.sin((a0 + (k * 90) / corner) * RAD) * c], q = path[path.length - 1];
      if (k === 0 && q) for (let i = 1, n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / most); i < n; i++) path.push([lerp(q[0], p[0], i / n), lerp(q[1], p[1], i / n)]);
      path.push(p);
    }
  }
  const [p, q] = [path[0], path[path.length - 1]];
  for (let i = 1, n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / most); i < n; i++) path.push([lerp(q[0], p[0], i / n), lerp(q[1], p[1], i / n)]);
  path.push(p);
  return path;
}
/** A ring of round bar, lying flat. */
export function hoop(m, x, y, z, R, r, P, { n = 48, sides = 8, from = 0, to = 360 } = {}) {
  const points = [];
  for (let i = 0; i <= n; i++) { const a = lerp(from, to, i / n) * RAD; points.push([x + Math.cos(a) * R, y, z + Math.sin(a) * R, r]); }
  bar(m, points, sides, P, { closed: to - from >= 360 });
}
export const nut = (m, x, y, z, r, h, P, top = P) => m.cyl(x, y + h / 2, z, r, h, 6, P, { top, bevel: r * 0.22 });

// ---- the block

/** The base plate, the two bunkers and the shale in them. inner(x) = where a bunker ends towards the machine (z). */
export function block(m, C, M, inner, seed = 31) {
  const cut = 1.0;
  m.prism([[-1.46, -cut], [-cut, -1.46], [cut, -1.46], [1.46, -cut], [1.46, cut], [cut, 1.46], [-cut, 1.46], [-1.46, cut]], 0, 0.1, C.dark, { bevel: 0.03 });
  const plateAt = (x) => lerp(0.14, 0.34, (x - LEFT) / (RIGHT - LEFT));
  for (const s of [-1, 1]) {
    // Shaded as if the plate lay flat, so that a lamp on one side does not make the two look different.
    sheet(m, 12, 1, (u, v) => { const x = lerp(LEFT, RIGHT, u); return [x, plateAt(x), s * (v ? inner(x) + 0.06 : WALL - 0.015), 0, 1, 0]; }, tone(C.light, 0.9));
    m.box(0, 0.28, s * WALL, RIGHT - LEFT, 0.48, 0.07, C.metal, { top: C.light, bevel: 0.02 });
  }
  const chance = rng(seed), shale = { ...tone(C.shale, 0.5), r: 0.65 };
  for (let i = 0; i < STEPS; i++) {
    const s = i % 2 ? 1 : -1, x = lerp(LEFT + 0.12, RIGHT - 0.12, Math.floor(i / 2) / (STEPS / 2 - 1)), y = plateAt(x);
    const near = Math.min(inner(x), WALL - 0.2), deep = WALL - 0.04 - near;
    m.part(`shale${i}`, 0, 0, 0, () => {
      m.box(x, y + 0.04, s * (near + deep / 2), 0.25, 0.14, deep, tone(shale, 0.5), { bevel: 0.04 });
      const rows = Math.max(1, Math.round(deep / 0.24));
      for (let k = 0; k < rows; k++) {
        const size = Math.min(0.17, 0.09 + deep / rows / 5) * (0.92 + 0.16 * chance()), f = shardFaces(chance, size, 0.1, size, 7, { depth: [0.62, 0.92] });
        m.at(x + ((k + i) % 2 ? 0.03 : -0.03), y + 0.13, s * (near + (deep * (k + 0.5)) / rows), chance() * TAU, () => addFaces(m, f, tone(shale, 0.75 + 0.5 * chance())), (chance() - 0.5) * 0.3, (chance() - 0.5) * 0.3);
      }
    });
  }
}

// ---- the eye

/** The fire: a bed that glows, and on it lumps of shale that let it through only between them. */
export function embers(m, C, x, y, r, { lumps = 9, seed = 5, bright = 0.75 } = {}) {
  const chance = rng(seed), step = (r * 0.8) / Math.sqrt(lumps - 1), size = step * 0.92;
  m.cyl(x, y, 0, r, 0.02, 28, tone(C.fire, bright), { bevel: 0 });
  for (let i = 0; i < lumps; i++) {
    const a = i * 2.4, d = step * Math.sqrt(i);
    m.at(x + Math.cos(a) * d, y + 0.02, Math.sin(a) * d, chance() * TAU, () => addFaces(m, shardFaces(chance, size, 0.035, size * 0.9, 6, { depth: [0.8, 1.05] }), tone(C.fire, 0.07 + 0.09 * (i % 3))));
  }
}
/** Two eyelids on one hinge, radius r round the point (x, y): the damper. They turn down into the ring. */
export function lids(m, M, x, y, r, { edge = 0.075, n = 20 } = {}) {
  for (const s of [-1, 1]) m.part(s < 0 ? 'lidB' : 'lidF', x, y, 0, () => {
    const at = (q, long, down) => [x + Math.sin(long) * q, y + Math.cos(long) * Math.cos(down) * q, s * Math.cos(long) * Math.sin(down) * q];
    sheet(m, n, 7, (u, v) => {
      const [a, b] = [(u * 2 - 1) * 88 * RAD, v * 95 * RAD], p = at(r, a, b);
      return [...p, p[0] - x, p[1] - y, p[2]];
    }, M.castLight);
    const rim = [];
    for (let k = 0; k <= 14; k++) rim.push([...at(r - 0.005, ((k / 14) * 2 - 1) * 84 * RAD, 4 * RAD), r * edge]);
    bar(m, rim, 6, M.steel);
  });
}

// ---- the clamps

/** A post in every corner; an arm on it reaches towards (tx, tz) and is `long`; its tip is `wide`. to(sx, sz) gives { x, z, long, y }. */
export function clamps(m, C, M, to, { wide = 0.12, thick = 0.24, big = 0.13 } = {}) {
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? -1 : 1, [x, z] = [sx * 1.16, sz * 1.16];
    const { x: tx, z: tz = 0, long, y = 0.72, tilt = -0.1 } = to(sx, sz);
    m.prism([[0.95, 0.95], [1.46, 0.95], [1.46, 1.3], [1.3, 1.46], [0.95, 1.46]].map(([a, b]) => [a * sx, b * sz]), 0, y, M.black, { top: M.cast });
    m.part(`claw${i}`, x, y, z, () => m.at(x, y, z, Math.atan2(z - tz, tx - x), () => {
      const back = [100, 130, 160, 200, 230, 260].map((d) => [Math.cos(d * RAD) * 0.21, Math.sin(d * RAD) * 0.21]);
      m.prism([[long, -wide], [long, wide], ...back], 0, thick, M.black, { top: M.castLight, bevel: 0.05 });
      nut(m, 0, thick - 0.02, 0, big, 0.1, M.cast, M.steel);
    }, 0, tilt));
  }
}

// ---- how it stands

/** The same words as today's generator, answered in the same way. */
export function poseHeart(o, s, t) {
  const r = o.put(s), fuel = clamp01(s.fuel ?? 1), burn = s.burn ?? 0.7;
  for (let i = 0; i < STEPS; i++) {
    const there = clamp01(fuel * STEPS - i);
    r.show(`shale${i}`, there > 0.01).move(`shale${i}`, 0, -0.12 * (1 - there), 0);
  }
  // At home a slit, in battle wide open; without fire the lids are shut.
  const open = burn <= 0 ? 0 : (26 + 52 * clamp01((burn - 0.7) / 0.3)) * RAD;
  r.turn('lidB', -open).turn('lidF', open);
  r.glow(2, burn * (s.light ?? 1) * (0.9 + 0.1 * Math.sin(t * 5.3 + 2 * Math.sin(t * 2.1))));
  r.done();
}
