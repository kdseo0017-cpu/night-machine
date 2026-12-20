// Light effects that are drawn, not computed: muzzle flashes, tracers, beams, explosion, smoke, dust.
import { lin, rng } from './prim.js';
import { limb } from './base.js';

const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const ZERO = [0, 0, 0];

/** Star-shaped muzzle flash pointing along (dx,dz). */
export function flash(ctx, x, y, z, dx, dz, size, hex = '#ffd27a') {
  const c = lin(hex, 4.5);
  const px = -dz, pz = dx;
  const spike = (ax, az, len, wid) => {
    const tip = [x + ax * len, y, z + az * len];
    const ox = -az * wid, oz = ax * wid;
    ctx.tri('add', [x + ox, y, z + oz], c, [x - ox, y, z - oz], c, tip, ZERO);
  };
  spike(dx, dz, size, size * 0.16);
  spike(dx * 0.6 + px * 0.8, dz * 0.6 + pz * 0.8, size * 0.5, size * 0.1);
  spike(dx * 0.6 - px * 0.8, dz * 0.6 - pz * 0.8, size * 0.5, size * 0.1);
  spike(-dx, -dz, size * 0.2, size * 0.1);
  ctx.quad('addSoft', [...lin(hex, 1.2), 1], size * 1.3, size * 1.3, x + dx * size * 0.2, y + 0.01, z + dz * size * 0.2, 0);
}

/** Dashed bright streak from a to b ([x,y,z]). */
export function tracer(ctx, a, b, hex = '#ffe9a8', width = 0.05, dash = 0.7, gap = 0.5, seedOff = 0) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const c = lin(hex, 4.5);
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (let s = 0.5 + seedOff; s < len - 0.2; s += dash + gap) limb(ctx, 'glow', c, at(s / len), at(Math.min(s + dash, len) / len), width);
}

/** Faint searchlight beam: bright at the lamp, gone at the far end; sloped so standing monsters poke through it. */
export function beam(ctx, from, to, halfAngle, hex, strength) {
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const wid = Math.tan(halfAngle) * len;
  const c = lin(hex, strength);
  const l = [to[0] - uz * wid, to[1], to[2] + ux * wid], rr = [to[0] + uz * wid, to[1], to[2] - ux * wid];
  const steps = 6;
  const P = (t, side) => {
    const cx = from[0] + dx * t, cy = from[1] + (to[1] - from[1]) * t, cz = from[2] + dz * t;
    const w = wid * t * side;
    return [cx - uz * w, cy, cz + ux * w];
  };
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps, t1 = (i + 1) / steps;
    const k0 = (1 - t0) ** 1.6, k1 = (1 - t1) ** 1.6;
    for (const side of [-1, 1]) {
      // centre line bright, edge dark
      ctx.tri('add', P(t0, 0), mul(c, k0), P(t1, 0), mul(c, k1), P(t1, side), ZERO);
      ctx.tri('add', P(t0, 0), mul(c, k0), P(t1, side), ZERO, P(t0, side), ZERO);
    }
  }
  void l; void rr;
}

export function puff(ctx, x, y, z, size, rgb, alpha) {
  ctx.quad('smoke', [rgb[0], rgb[1], rgb[2], alpha], size, size, x, y, z, 0);
}

/** A column of soft puffs drifting from (x,z) by (dx,dz) per step. */
export function plume(ctx, x, y, z, dx, dz, n, size0, grow, rgb, alpha, seed) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const t = i / n;
    puff(ctx, x + dx * i + r.range(-0.12, 0.12) * (1 + i * 0.3), y + i * 0.03, z + dz * i + r.range(-0.1, 0.1), size0 + grow * i, rgb, alpha * (1 - t) ** 1.3);
  }
}

/** Mortar impact: flash, sparks, smoke ring, scorch. R is the blast radius in tiles. */
export function explosion(ctx, x, y, z, R, seed = 3) {
  const r = rng(seed);
  puff(ctx, x, y + 0.02, z, R * 3.0, [0.01, 0.008, 0.006], 0.75);
  for (let i = 0; i < 9; i++) {
    const a = r() * 6.28, d = R * (0.75 + r() * 0.5);
    puff(ctx, x + Math.cos(a) * d, y + 0.5 + r() * 0.3, z + Math.sin(a) * d, R * (0.7 + r() * 0.6), [0.09, 0.07, 0.055], 0.5);
  }
  ctx.quad('addSoft', [...lin('#ff6a1a', 0.9), 1], R * 4.6, R * 4.6, x, y + 0.9, z, 0);
  ctx.quad('addSoft', [...lin('#ffa33a', 2.0), 1], R * 2.4, R * 2.4, x, y + 0.92, z, 0);
  ctx.quad('addSoft', [...lin('#fff0c8', 5), 1], R * 1.0, R * 1.0, x, y + 0.94, z, 0);
  const c = lin('#ffc46a', 3.2);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 6.28 + r() * 0.4, len = R * (0.9 + r() * 1.3), wid = R * 0.09;
    const ux = Math.cos(a), uz = Math.sin(a);
    ctx.tri('add', [x - uz * wid, y + 0.95, z + ux * wid], c, [x + uz * wid, y + 0.95, z - ux * wid], c, [x + ux * len, y + 0.95, z + uz * len], ZERO);
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = R * (0.5 + r() * 2.0);
    const s = 0.035 + r() * 0.04;
    ctx.box('glow', lin(r() < 0.5 ? '#ffb040' : '#ff7a22', 4.5), s, s, s * (1 + r() * 2), x + Math.cos(a) * d, y + 0.9, z + Math.sin(a) * d, 0, -a + Math.PI / 2, 0);
  }
  for (let i = 0; i < 12; i++) {
    const a = r() * 6.28, d = R * (0.6 + r() * 1.5);
    const s = 0.05 + r() * 0.09;
    ctx.box('matte', [0.02, 0.018, 0.016], s, s, s * 1.6, x + Math.cos(a) * d, y + 0.3 + r() * 0.5, z + Math.sin(a) * d, r() * 3, r() * 3, r() * 3);
  }
}

/**
 * The shell's path. A true arc seen from straight above is a straight line, so the drawing lifts it
 * toward the top of the screen by its height (the usual top-down trick). Returns the end point.
 */
export function shellTrail(ctx, from, to, apex, seed = 9) {
  const r = rng(seed);
  const n = 46;
  const P = (t) => {
    const h = 4 * apex * t * (1 - t);
    return [from[0] + (to[0] - from[0]) * t, 2.2, from[2] + (to[2] - from[2]) * t - h];
  };
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const p = P(t);
    const age = 1 - t;
    puff(ctx, p[0] + r.range(-0.05, 0.05) * (1 + age * 3), p[1], p[2] + r.range(-0.05, 0.05) * (1 + age * 3), 0.22 + age * 0.5, [0.32, 0.3, 0.28], 0.32 * (0.25 + 0.75 * t));
  }
  for (let i = 0; i < 14; i++) {
    const t0 = 0.72 + (i / 14) * 0.28, t1 = t0 + 0.02;
    limb(ctx, 'glow', lin('#ffb85a', 1.5 + 4 * (i / 14)), P(t0), P(Math.min(t1, 1)), 0.05 + 0.03 * (i / 14));
  }
}

/** Dust and chips hanging over a fresh breach. */
export function breachDust(ctx, x, z, seed = 21) {
  const r = rng(seed);
  for (let i = 0; i < 12; i++) puff(ctx, x + r.range(-1.3, 1.5), 1.3 + r() * 0.2, z + r.range(-1.1, 1.1), 0.9 + r() * 1.2, [0.14, 0.125, 0.11], 0.3 + r() * 0.2);
  for (let i = 0; i < 16; i++) {
    const s = 0.04 + r() * 0.07;
    const v = 0.1 + r() * 0.08;
    ctx.box('matte', [v, v * 0.97, v * 0.92], s, s, s * 1.5, x + r.range(-1.7, 1.2), 0.08 + r() * 0.5, z + r.range(-1.2, 1.2), r() * 3, r() * 3, r() * 3);
  }
}
