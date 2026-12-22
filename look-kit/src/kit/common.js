// What the things of the kit share: the paints of the settler camp, the status lamp, marks of damage, small helpers.
import { paint, tone, shardFaces, addFaces } from './geo.js';
import { rng } from '../core/rng.js';

export const P = {
  hull: paint('#3b4048', 0.5, 0.3), steelD: paint('#454b55', 0.45, 0.35), steel: paint('#747c87', 0.4, 0.4), steelL: paint('#aab1ba', 0.34, 0.45),
  iron: paint('#3b3a3c', 0.5, 0.4), black: paint('#1a1b1e', 0.75), rubber: paint('#222428', 0.85), dark: paint('#26292e', 0.9),
  yellow: paint('#e6aa1f', 0.5), red: paint('#d24a34', 0.45), orange: paint('#e37b29', 0.5), green: paint('#4da55b', 0.5),
  blue: paint('#3d78c4', 0.48), teal: paint('#2fa9a1', 0.5), cyan: paint('#3ac6d6', 0.4), olive: paint('#6c7b4c', 0.6),
  wood: paint('#a9723f', 0.7), woodD: paint('#7a4f2c', 0.72), woodL: paint('#cb955a', 0.68),
  cream: paint('#e3d7bc', 0.8), paper: paint('#ece6d5', 0.85), white: paint('#dfe4e6', 0.5),
  soil: paint('#4a3424', 0.95), leaf: paint('#3ea53a', 0.6), leafL: paint('#93d640', 0.58),
  canvas: paint('#b9a77d', 0.9), copper: paint('#c8752f', 0.36, 0.6), copperD: paint('#7c4a24', 0.42, 0.5), brass: paint('#d9a93a', 0.35, 0.55),
  brick: paint('#b0603f', 0.8), glass: paint('#3a444c', 0.25), soot: paint('#141313', 1), fresh: paint('#c2beb4', 0.85),
};

export const TAU = Math.PI * 2;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const frac = (v) => v - Math.floor(v);

/**
 * The status lamp every device carries: glow channel 1, colour in tint 1. It says the same thing on every device:
 *   green steady = working, warm dim = idle, red slow pulse = no power, amber blink = damaged
 */
export function lampOn(m, x, y, z, r = 0.085) {
  m.cyl(x, y + 0.012, z, r + 0.03, 0.03, 10, P.black);
  m.ball(x, y + 0.026, z, r, r * 0.8, r, { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 }, { seg: 10, rings: 3, half: true });
}
export function setLamp(r, s, t) {
  const mode = s.mode || 'idle', id = (s.x || 0) * 0.37 + (s.z || 0) * 0.61;
  if (mode === 'nopower') { const k = 0.55 + 0.45 * Math.sin(t * 3 + id); r.tint(1, 1, 0.025, 0.015).glow(1, 1.9 * k); }
  else if (s.hurt) r.tint(1, 1, 0.36, 0.015).glow(1, frac(t * 1.1 + id) < 0.55 ? 1.7 : 0.1);
  else if (mode === 'work') r.tint(1, 0.04, 1, 0.16).glow(1, 0.85);
  else r.tint(1, 1, 0.68, 0.32).glow(1, 0.3);
}
/** How alive a device is: 1 working, 0 standing. */
export const running = (s) => ((s.mode || 'idle') === 'work' ? 1 : 0);
export const powered = (s) => ((s.mode || 'idle') === 'nopower' ? 0 : 1);

/** A flat dark blot on a surface at height y: soot, oil. Few corners, no noise. */
export function blot(m, x, y, z, rx, rz, seed, p = P.soot) {
  const r = rng(seed), n = 9, c = m.v(x, y, z, 0, 1, 0, p), ring = [];
  for (let i = 0; i < n; i++) { const a = -(i / n) * TAU, k = 0.7 + r() * 0.45; ring.push(m.v(x + Math.cos(a) * rx * k, y, z + Math.sin(a) * rz * k, 0, 1, 0, p)); }
  for (let i = 0; i < n; i++) m.t(c, ring[i], ring[(i + 1) % n]);
}
/** A crack: a bent dark line on a surface. pts = [[x, z], ...] */
export function crack(m, pts, w, y, p = P.dark) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * 0.5, nz = ((bx - ax) / l) * 0.5;
    const w0 = w * (1 - i / pts.length), w1 = w * (1 - (i + 1) / pts.length);
    m.quad([ax + nx * w0, y, az + nz * w0], [bx + nx * w1, y, bz + nz * w1], [bx - nx * w1, y, bz - nz * w1], [ax - nx * w0, y, az - nz * w0], [0, 1, 0], p);
  }
}
/** A broken piece lying about: flat facets, not rounded. */
export function shard(m, x, y, z, s, seed, p, flat = 0.6) {
  const r = rng(seed), f = shardFaces(r, s, s * flat, s * (0.7 + r() * 0.4), 5, { depth: [0.45, 0.9] });
  m.at(x, y + s * flat * 0.55, z, r() * TAU, () => addFaces(m, f, tone(p, 0.8 + r() * 0.4)), (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
}

/** Smoke and sparks of a damaged thing: x, y, z = where it comes out. */
export function hurtAir(fx, x, y, z, t, seed = 0, k = 1) {
  for (let i = 0; i < 5; i++) {
    const life = 2.2, u = t / life + i / 5 + seed * 0.37, age = frac(u) * life, a = age / life, n = Math.floor(u) + i * 7;
    fx.smoke(x + Math.sin(n * 2.1) * 0.12 + a * 0.25, y + a * 1.1, z + Math.cos(n * 1.7) * 0.12 - a * 0.1, (0.22 + a * 0.75) * k, [0.1, 0.098, 0.095], 1, 0.62 * Math.min(1, age / 0.2) * (1 - a) ** 1.3, n, n, 0.6);
  }
  const p = 1.7, u = t / p + seed * 0.61, age = frac(u) * p;
  if (age < 0.5) fx.sparks(x, y + 0.05, z, Math.floor(u) * 13 + seed * 7, age, 6, undefined, k);
}
