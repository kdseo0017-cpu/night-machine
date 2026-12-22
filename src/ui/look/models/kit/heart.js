// The heart generator, 3 x 3, tier 1 and tier 2. Its light on the hall comes from the light map (view/lightmap.js).
//   state: { x, z, tier: 1 | 2, burn: 0..1.3 how strongly it glows, fuel: 0..1, hurt }
// The fuel level shows twice: ten lights round the drum, and the shale in the four bunkers.
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P, blot, hurtAir, frac, clamp01, TAU } from './common.js';

const SHALE = paint('#465163', 0.7), SEG = 10;
const GEN = glowPaint('#ff8426', 3.3, 2), HOT = glowPaint('#ffd9a0', 6.2, 2), WHITE = glowPaint('#fff0d2', 7, 2);

function common(m, yellow = true) {
  m.box(0, 0.07, 0, 2.86, 0.14, 2.86, P.steelD);
  if (yellow) for (const s of [-1, 1]) { m.box(0, 0.143, s * 1.34, 2.6, 0.012, 0.07, P.yellow, { bevel: 0 }); m.box(s * 1.34, 0.143, 0, 0.07, 0.012, 2.6, P.yellow, { bevel: 0 }); }
  // four bunkers of shale between the corners
  for (let k = 0; k < 4; k++) m.at(0, 0, 0, (k * Math.PI) / 2, () => {
    m.box(0, 0.22, 1.2, 1.1, 0.2, 0.3, P.black, { bevel: 0.02 });
    for (const s of [-1, 1]) m.box(s * 0.56, 0.3, 1.2, 0.07, 0.34, 0.34, P.steel, { bevel: 0.02 });
    m.box(0, 0.3, 1.37, 1.18, 0.34, 0.06, P.steel, { bevel: 0.02 });
  });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    m.part(`fuel${k}`, 0, 0.3, 0, () => m.at(0, 0, 0, a, () => {
      for (let i = 0; i < 5; i++) m.at(-0.4 + i * 0.2, 0.3, 1.2 + (i % 2 ? 0.03 : -0.03), i * 1.3 + k, () => m.prism([[-0.13, -0.07], [0.01, -0.12], [0.13, -0.04], [0.1, 0.09], [-0.08, 0.1]], 0, 0.12 + (i % 2) * 0.05, tone(SHALE, 0.9 + ((i + k) % 3) * 0.22), { flat: true, bevel: 0.03, drop: 0.03 }));
    }));
  }
}
/** The ten lights of the gauge, on a collar of radius r at height y. They start at the top of the picture and run clockwise. */
function gauge(m, r, y) {
  for (let i = 0; i < SEG; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / SEG) * TAU;
    m.at(Math.cos(a) * r, y, Math.sin(a) * r, -a, () => m.box(0, 0, 0, 0.085, 0.03, r * 0.42, glowPaint('#ffffff', 1, 3 + i, 1), { bevel: 0.012 }));
  }
}
function tier1() {
  const m = new Mesher();
  common(m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.box(sx * 1.12, 0.52, sz * 1.12, 0.42, 0.94, 0.42, P.steel);
    m.box(sx * 1.12, 1.01, sz * 1.12, 0.26, 0.06, 0.26, P.yellow);
    m.at(sx * 0.86, 0.6, sz * 0.86, Math.atan2(-sz, sx), () => m.cyl(0, 0, 0, 0.09, 0.5, 8, P.copper, { axis: 'x', cap: false }));
  }
  m.cyl(0, 0.42, 0, 0.98, 0.74, 24, P.iron, { top: P.steelD });
  m.cyl(0, 0.81, 0, 1.03, 0.09, 24, P.steel, { bevel: 0.03, top: P.steelD });
  gauge(m, 0.93, 0.86);
  m.cyl(0, 0.85, 0, 0.76, 0.02, 24, GEN, { bevel: 0 });
  m.cyl(0, 0.857, 0, 0.34, 0.02, 16, HOT, { bevel: 0 });
  for (let i = -2; i <= 2; i++) { const z = i * 0.28, half = Math.sqrt(Math.max(0.01, 0.8 * 0.8 - z * z)); m.box(0, 0.9, z, half * 2, 0.07, 0.1, P.steelD); }
  m.box(0, 0.925, 0, 0.13, 0.07, 1.56, P.steelD);
  for (const y of [0.24, 0.52]) m.cyl(0, y, 0, 0.99, 0.05, 24, glowPaint('#ff8426', 2.2, 2), { cap: false });
  hurtPart(m, 0.93);
  return m;
}
function tier2() {
  const m = new Mesher();
  common(m);
  // four copper boilers at the corners instead of the posts, tied to the core by thick pipes
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.cyl(sx * 1.1, 0.55, sz * 1.1, 0.29, 0.96, 14, P.copper, { top: tone(P.copper, 1.2) });
    m.cyl(sx * 1.1, 0.78, sz * 1.1, 0.305, 0.08, 14, P.steelD, { cap: false });
    m.cyl(sx * 1.1, 1.06, sz * 1.1, 0.14, 0.06, 10, P.brass);
    m.at(sx * 0.82, 0.72, sz * 0.82, Math.atan2(-sz, sx), () => m.cyl(0, 0, 0, 0.12, 0.5, 9, P.steelL, { axis: 'x', cap: false }));
  }
  m.cyl(0, 0.45, 0, 1.02, 0.8, 28, P.iron, { top: P.steelD });
  m.cyl(0, 0.87, 0, 1.07, 0.1, 28, P.steelL, { bevel: 0.03, top: P.steel });
  gauge(m, 0.97, 0.925);
  // the core is open: a white heart inside, a turbine ring of six blades turning over the fire
  m.cyl(0, 0.915, 0, 0.84, 0.02, 28, GEN, { bevel: 0 });
  m.cyl(0, 0.921, 0, 0.56, 0.02, 24, HOT, { bevel: 0 });
  m.cyl(0, 0.99, 0, 0.36, 0.16, 20, P.steelL, { bevel: 0.04 });
  m.cyl(0, 1.072, 0, 0.27, 0.02, 18, WHITE, { bevel: 0 });
  for (const a of [0, Math.PI / 2]) m.at(0, 1.1, 0, a, () => m.box(0, 0, 0, 0.62, 0.05, 0.08, P.steelD, { bevel: 0.02 }));
  m.part('turbine', 0, 0.96, 0, () => { for (let i = 0; i < 6; i++) m.at(0, 0, 0, (i / 6) * TAU, () => m.at(0.6, 0.975, 0, 0.35, () => m.box(0, 0, 0, 0.46, 0.05, 0.15, P.steelD, { bevel: 0.02, top: P.steel, bottom: true }), 0.35)); });
  for (const y of [0.22, 0.45, 0.66]) m.cyl(0, y, 0, 1.03, 0.055, 28, glowPaint('#ffa04a', 2.6, 2), { cap: false });
  hurtPart(m, 0.98);
  return m;
}
function hurtPart(m, y) {
  m.part('hurt', 0, 0, 0, () => {
    blot(m, 0.55, y - 0.045, 0.62, 0.3, 0.24, 3); blot(m, -0.9, 0.152, 0.86, 0.3, 0.2, 5); blot(m, 1.12, 1.05, -1.1, 0.17, 0.15, 6);
    m.at(0.72, y + 0.06, 0.5, 0.8, () => m.box(0, 0, 0, 0.5, 0.05, 0.24, P.steel, { bevel: 0.015, bottom: true }), 0.3, 0.35);
    m.at(0.95, 0.2, 0.75, 0.4, () => m.box(0, 0, 0, 0.3, 0.05, 0.16, P.iron, { bevel: 0.015, bottom: true }), 0.1, 0.2);
  });
}
export function build({ tiers = [1, 2] } = {}) {
  const T = { cap: 1, glows: 2 + SEG, tints: 2 };
  return new RigSet('heart', Object.fromEntries(tiers.map((k) => [k, new Rig(`heart${k}`, k === 2 ? tier2() : tier1(), T)])));
}
export function pose(o, s, t) {
  const r = o.put(s.tier || 1, s), burn = s.burn ?? 1, fuel = clamp01(s.fuel ?? 1), breath = 1 + 0.035 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 5.3 + 1);
  r.glow(2, burn * breath * (s.hurt ? 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 5.1) : 1));
  const low = fuel < 0.18;
  for (let i = 0; i < SEG; i++) { const k = clamp01(fuel * SEG - i); r.glow(3 + i, k > 0 ? (low ? 2.6 * (0.6 + 0.4 * Math.sin(t * 3)) : 1.5) * (0.25 + 0.75 * k) : low && i === 0 ? 1 : 0); }
  if (low) r.tint(1, 1, 0.12, 0.05); else r.tint(1, 1, 0.68, 0.25);
  for (let k = 0; k < 4; k++) { const f = clamp01(fuel * 1.25 - (k % 2) * 0.12); r.size(`fuel${k}`, 1, 0.15 + f, 1).move(`fuel${k}`, 0, -0.1 * (1 - f), 0).show(`fuel${k}`, f > 0.05); }
  if ((s.tier || 1) === 2) r.turn('turbine', 0, -t * 1.6 * burn);
  r.show('hurt', !!s.hurt).done();
}
export function air(fx, s, t) {
  for (let i = 0; i < 4; i++) { const u = t / 4.5 + i / 4, k = frac(u), n = Math.floor(u) * 4 + i; fx.smoke(s.x + Math.sin(n * 2.7) * 0.45, 1.0 + k * 1.3, s.z + Math.cos(n * 1.9) * 0.45, 1.0 + k * 1.2, [0.3, 0.29, 0.28], 1.2, 0.1 * Math.sin(k * Math.PI) * (s.burn ?? 1), n, n, 1); }
  if (s.hurt) { hurtAir(fx, s.x + 0.6, 1, s.z + 0.55, t, 1, 1.2); hurtAir(fx, s.x + 1.1, 1.1, s.z - 1.1, t + 0.8, 2); }
}
export const size = [3, 3], gap = 3.4, deep = 3.4;
export const states = [{ tier: 1, fuel: 1 }, { tier: 1, fuel: 0.45 }, { tier: 1, fuel: 0.1, burn: 0.7 }, { tier: 1, fuel: 0.7, hurt: 1 }, { tier: 2, fuel: 1, burn: 1.25 }, { tier: 2, fuel: 0.4, burn: 1.25 }];
