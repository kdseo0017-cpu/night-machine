// What grows on deck: mushroom tile, potato tile, fiberwood tile, 1 x 1 each.
//   state: { x, z, grow: 0..1 (four stages: 0, 1/3, 2/3, 1), hurt } and for potatoes also { mode, wither: 0..1 }
// Mushroom and fiberwood tiles need no power; potatoes wither backwards without it.
import { Mesher, paint, tone, tintPaint, glowPaint } from './geo.js';
import { Rig } from './rig.js';
import { P, lampOn, setLamp, powered, blot, lerp, clamp01, shard, smooth } from './common.js';
import { rng } from '../core/rng.js';

const LOG = paint('#3f3128', 0.95), MOSS = paint('#3f4a2c', 0.95), CORAL = paint('#d2553a', 0.55), RIM = paint('#f3e3c4', 0.75), STEM = paint('#f7f0de', 0.8), THREAD = paint('#d8d0bd', 0.9);
const tray = (m, side, top, fill, h = 0.13) => {
  m.box(0, h / 2, 0, 0.92, h, 0.92, side, { top });
  m.box(0, h - 0.005, 0, 0.78, 0.03, 0.78, fill, { bevel: 0 });
};
const CAPS = [[-0.19, -0.2, 1.05], [0.2, -0.22, 0.86], [0.03, 0.03, 1.2], [-0.24, 0.17, 0.84], [0.24, 0.18, 1.02], [-0.02, 0.31, 0.7]];
/** Size of cap i at growth g: they come one after another. */
const capAt = (g, i) => { const k = clamp01((g - i * 0.035) / 0.8); return k <= 0 ? 0 : 0.16 + 0.84 * smooth(k); };
/** One mushroom: a round coral cap with a pale rim and pale dots, on a stout stem. Used by the tile and by the goods. */
export function toadstool(m, x, y, z, R, h, dots = 4, seg = 10) {
  m.cyl(x, y + h / 2, z, R * 0.36, h, 7, STEM, { bevel: 0 });
  m.cyl(x, y + h, z, R * 1.02, R * 0.2, seg, RIM, { bevel: R * 0.06 });
  m.ball(x, y + h + R * 0.06, z, R * 0.97, R * 0.68, R * 0.97, CORAL, { seg, rings: 4, half: true });
  for (let i = 0; i < dots; i++) { const a = i * 2.3 + x * 9 + 0.5, d = i ? 0.56 : 0.12, k = i ? 0.17 : 0.24; m.cyl(x + Math.cos(a) * R * d, y + h + R * (0.06 + 0.68 * Math.sqrt(1 - d * d)) - R * 0.02, z + Math.sin(a) * R * d, R * k, R * 0.1, 6, RIM, { bevel: R * 0.03 }); }
}
export const mushroom = {
  id: 'mushroom', size: [1, 1],
  build({ cap = 24 } = {}) {
    const m = new Mesher();
    tray(m, P.woodD, P.wood, LOG, 0.1);
    m.part('threads', 0, 0, 0, () => { for (const [x, z, s, i] of [[-0.18, -0.16, 0.13, 1], [0.2, 0.1, 0.15, 2], [-0.12, 0.22, 0.1, 3], [0.16, -0.22, 0.09, 4]]) blot(m, x, 0.114, z, s, s * 0.8, i, THREAD); });
    CAPS.forEach(([x, z, s], i) => m.part(`c${i}`, x, 0.1, z, () => toadstool(m, x, 0.1, z, 0.16 * s, 0.09 + 0.05 * s, 4)));
    m.part('hurt', 0, 0, 0, () => { blot(m, 0.12, 0.118, 0.12, 0.3, 0.26, 4); m.at(0.46, 0.08, 0.1, 0.12, () => m.box(0, 0, 0, 0.09, 0.09, 0.5, P.wood, { bevel: 0.02, bottom: true }), 0, 0.4); shard(m, 0.1, 0.1, 0.2, 0.08, 5, CORAL); shard(m, 0.24, 0.1, 0.05, 0.06, 6, RIM); });
    return new Rig('mushroom', m, { cap });
  },
  pose(o, s) {
    const r = o.put(s), g = s.grow ?? 1;
    CAPS.forEach((_, i) => { const k = s.hurt && (i === 2 || i === 4) ? 0 : capAt(g, i); r.size(`c${i}`, k, k, k).turn(`c${i}`, 0, i * 1.3); });
    r.show('threads', g < 0.5).show('hurt', !!s.hurt).done();
  },
  states: [{ grow: 0 }, { grow: 1 / 3 }, { grow: 2 / 3 }, { grow: 1 }, { grow: 1, hurt: 1 }],
};

const LEAF = tintPaint(2, 1, 0.65), LEAF_L = tintPaint(2, 1.35, 0.6), TUBER = paint('#d8a95c', 0.8), FLOWER = paint('#e9e2ff', 0.6), PLANTER = paint('#8c5a3c', 0.7);
const BUSH = [[-0.21, -0.12, 1], [0.21, -0.1, 0.94], [-0.19, 0.25, 0.92], [0.22, 0.26, 1]];
const GREEN = [0.075, 0.33, 0.045], YELLOW = [0.38, 0.31, 0.07], BROWN = [0.2, 0.12, 0.05];
export const potato = {
  id: 'potato', size: [1, 1],
  build({ cap = 8 } = {}) {
    const m = new Mesher(), r = rng(5);
    m.box(0, 0.14, 0, 0.94, 0.28, 0.94, PLANTER, { top: tone(PLANTER, 1.2) });
    m.box(0, 0.275, 0.03, 0.76, 0.03, 0.74, P.soil, { bevel: 0 });
    for (const z of [-0.12, 0.25]) m.box(0, 0.295, z, 0.7, 0.06, 0.22, tone(P.soil, 1.25), { bevel: 0.03 });
    BUSH.forEach(([x, z, s], i) => m.part(`b${i}`, x, 0.3, z, () => {
      for (let k = 0; k < 5; k++) {
        const a = k * 1.257 + i, l = 0.115 * s;
        m.at(x + Math.cos(a) * l, 0.38 + (k % 2) * 0.03, z + Math.sin(a) * l, -a, () => m.ball(0, 0, 0, 0.1 * s, 0.045, 0.062 * s, k % 2 ? LEAF : LEAF_L, { seg: 7, rings: 3 }), 0, 0.35);
      }
      m.ball(x, 0.44, z, 0.09 * s, 0.07, 0.09 * s, LEAF_L, { seg: 7, rings: 3 });
    }));
    m.part('ripe', 0, 0.3, 0, () => {
      for (const [x, z] of [[0.0, 0.08], [0.02, 0.4], [-0.38, 0.06], [0.39, 0.08]]) m.at(x, 0.32, z, r() * 3, () => m.ball(0, 0, 0, 0.085, 0.06, 0.065, TUBER, { seg: 8, rings: 4 }));
      BUSH.forEach(([x, z]) => m.ball(x + 0.03, 0.52, z - 0.02, 0.035, 0.025, 0.035, FLOWER, { seg: 6, rings: 3 }));
    });
    // the grow light along the back
    for (const s of [-1, 1]) m.box(s * 0.42, 0.42, -0.42, 0.07, 0.6, 0.08, P.steelD, { bevel: 0.02 });
    m.box(0, 0.74, -0.42, 0.92, 0.08, 0.13, P.steel, { bevel: 0.025 });
    m.box(-0.05, 0.785, -0.42, 0.68, 0.02, 0.07, glowPaint('#ff4fc4', 1.25, 2), { bevel: 0 });
    m.box(0, 0.69, -0.36, 0.74, 0.03, 0.05, glowPaint('#ff4fc4', 1.25, 2), { bevel: 0 });
    lampOn(m, 0.39, 0.78, -0.42, 0.045);
    m.part('hurt', 0, 0, 0, () => { blot(m, 0.15, 0.33, 0.1, 0.26, 0.24, 4, P.black); m.at(-0.3, 0.8, -0.38, 0.5, () => m.box(0, 0, 0, 0.3, 0.04, 0.12, P.steel, { bevel: 0.01, bottom: true }), 0.4, 0.3); });
    return new Rig('potato', m, { cap, glows: 2, tints: 3 });
  },
  pose(o, s, t) {
    const r = o.put(s), g = s.grow ?? 1, on = powered(s), w = s.wither ?? (on ? 0 : 0.8), c = [0, 1, 2].map((i) => (w < 0.5 ? lerp(GREEN[i], YELLOW[i], w * 2) : lerp(YELLOW[i], BROWN[i], w * 2 - 1)));
    r.tintA(2, c);
    BUSH.forEach((_, i) => { const k = (0.14 + 0.86 * smooth(g * 1.15 - i * 0.05)) * (1 - w * 0.16); r.size(`b${i}`, k, k * (1 - w * 0.55), k).turn(`b${i}`, Math.sin(t * 0.9 + i) * 0.03 + w * 0.25, 0, Math.cos(t * 0.8 + i * 2) * 0.03); });
    r.show('ripe', g > 0.92 && w < 0.4).glow(2, on ? (s.hurt ? 0.5 : 1) : 0).show('hurt', !!s.hurt);
    setLamp(r, { ...s, mode: on ? 'work' : 'nopower' }, t);
    r.done();
  },
  air(fx, s) { if (powered(s)) fx.flash(s.x, 0.95, s.z - 0.2, 1.5, [1, 0.3, 0.7], 0.55); },
  states: [{ grow: 0.05 }, { grow: 0.36 }, { grow: 0.68 }, { grow: 1 }, { grow: 1, mode: 'nopower' }, { grow: 1, hurt: 1 }],
};

const CANE = paint('#c3b265', 0.6), CANE_D = paint('#8d8a43', 0.65), CUT = paint('#f1e3b4', 0.7), BLADE = paint('#a5cf4e', 0.58), BLADE_D = paint('#7fae3c', 0.62), TUB = paint('#57707e', 0.6, 0.1);
const CANES = [[-0.22, -0.2, 1], [0.21, -0.22, 0.92], [0.0, 0.02, 1.12], [-0.22, 0.22, 0.95], [0.22, 0.2, 1.04]];
export const fiberwood = {
  id: 'fiberwood', size: [1, 1],
  build({ cap = 8 } = {}) {
    const m = new Mesher();
    tray(m, TUB, tone(TUB, 1.3), MOSS, 0.2);
    CANES.forEach(([x, z, s], i) => m.part(`k${i}`, x, 0.19, z, () => {
      // a stout ringed cane, cut flat at the top, with a collar of four broad round leaves under the cut
      const H = 0.62 * s, y0 = 0.19;
      for (let q = 0; q < 3; q++) m.cyl(x, y0 + ((q + 0.5) * H) / 3, z, 0.085 - q * 0.006, H / 3 - 0.012, 8, q % 2 ? CANE_D : CANE, { bevel: 0.016, top: CANE });
      m.cyl(x, y0 + H + 0.002, z, 0.055, 0.016, 8, CUT, { bevel: 0 });
      for (let b = 0; b < 4; b++) { const a = b * 1.571 + i * 0.7; m.at(x + Math.cos(a) * 0.145, y0 + H - 0.075 - (b % 2) * 0.05, z + Math.sin(a) * 0.145, -a, () => m.ball(0, 0, 0, 0.115 * s, 0.03, 0.066 * s, b % 2 ? BLADE_D : BLADE, { seg: 8, rings: 3 }), 0, -0.28); }
    }));
    m.part('hurt', 0, 0, 0, () => { blot(m, -0.05, 0.215, 0.1, 0.3, 0.26, 7); for (const [z, a] of [[0.05, 0.5], [0.24, -0.25]]) m.at(-0.02, 0.28, z, a, () => { m.cyl(0, 0, 0, 0.07, 0.56, 8, CANE_D, { axis: 'x' }); m.cyl(0.285, 0, 0, 0.05, 0.012, 8, CUT, { axis: 'x', bevel: 0 }); }); });
    return new Rig('fiberwood', m, { cap });
  },
  pose(o, s, t) {
    const r = o.put(s), g = s.grow ?? 1;
    CANES.forEach((_, i) => { const k = 0.2 + 0.8 * smooth(g * 1.2 - i * 0.04), w = 0.34 + 0.66 * k; r.size(`k${i}`, w, s.hurt && i > 1 ? 0.14 : k, w).turn(`k${i}`, Math.sin(t * 1.1 + i) * 0.04, 0, Math.cos(t * 0.9 + i * 1.7) * 0.04); });
    r.show('hurt', !!s.hurt).done();
  },
  states: [{ grow: 0 }, { grow: 1 / 3 }, { grow: 2 / 3 }, { grow: 1 }, { grow: 1, hurt: 1 }],
};
