// The mortar, 1 x 1, on a wall top: the round one. State as the turret's; its tube is raised as it wakes, dark bore up.
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P, blot, hurtAir, frac, smooth, shard } from './common.js';
import { WALL_H } from '../view/dims.js';

const GREEN = paint('#5f9150', 0.48, 0.08), GREEN_L = tone(GREEN, 1.2), DARK = paint('#31363c', 0.5, 0.4), RIM = paint('#c9cfc0', 0.45, 0.35), BORE = paint([0.004, 0.004, 0.004], 1), LIGHT = paint('#b2b9c1', 0.32, 0.5);
const LAMP = { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 };
function foot(m) {
  m.cyl(0, 0.05, 0, 0.48, 0.1, 20, DARK, { top: tone(DARK, 1.35) });
  m.cyl(0, 0.106, 0, 0.44, 0.012, 24, glowPaint('#ff7a24', 2.2, 2), { bevel: 0 }); // the power ring
  m.cyl(0, 0.125, 0, 0.385, 0.08, 20, GREEN, { top: tone(GREEN, 0.8) });
}
function whole() {
  const m = new Mesher();
  foot(m);
  m.part('head', 0, 0.16, 0, () => {
    for (const s of [-1, 1]) { m.box(-0.02, 0.32, s * 0.27, 0.42, 0.34, 0.12, GREEN, { top: GREEN_L }); m.cyl(-0.02, 0.38, s * 0.34, 0.085, 0.05, 10, LIGHT, { axis: 'z' }); }
    m.box(-0.33, 0.25, 0, 0.14, 0.2, 0.42, DARK, { top: tone(DARK, 1.4) });
    m.box(-0.33, 0.365, 0, 0.08, 0.04, 0.2, LAMP, { bevel: 0.015 });
  });
  // the tube lies along +x and swings up about its trunnion
  m.part('tube', -0.02, 0.38, 0, () => {
    m.cyl(0.08, 0.38, 0, 0.165, 0.6, 14, GREEN, { axis: 'x', top: GREEN_L });
    m.cyl(0.36, 0.38, 0, 0.2, 0.12, 14, RIM, { axis: 'x' });
    m.cyl(0.424, 0.38, 0, 0.145, 0.01, 14, BORE, { axis: 'x', bevel: 0 });
    m.cyl(-0.02, 0.38, 0, 0.185, 0.1, 14, DARK, { axis: 'x' });
  }, 'head');
  m.part('hurt', 0, 0, 0, () => { blot(m, 0.12, 0.17, 0.0, 0.28, 0.24, 3); m.at(-0.1, 0.5, 0.28, 0.5, () => m.box(0, 0, 0, 0.32, 0.04, 0.2, GREEN_L, { bevel: 0.01, bottom: true }), 0.4, 0.3); blot(m, -0.02, 0.495, -0.27, 0.16, 0.06, 5); }, 'head');
  return m;
}
function wreck() {
  const m = new Mesher(), SOOT = paint('#2a2826', 0.95), BURNT = paint('#465a3a', 0.85);
  foot(m); blot(m, 0, 0.172, 0, 0.4, 0.38, 2);
  m.at(0.08, 0.28, 0.06, 0.5, () => { m.cyl(0, 0, 0, 0.165, 0.5, 12, BURNT, { axis: 'x' }); m.cyl(0.28, 0, 0, 0.19, 0.1, 12, SOOT, { axis: 'x' }); m.cyl(0.335, 0, 0, 0.13, 0.01, 12, BORE, { axis: 'x', bevel: 0 }); }, 0, -0.16);
  m.at(-0.22, 0.24, -0.22, 0.9, () => m.box(0, 0, 0, 0.4, 0.12, 0.3, BURNT, { bottom: true, top: SOOT }), 0.3, 0.2);
  shard(m, 0.3, 0.1, -0.3, 0.11, 4, BURNT); shard(m, -0.34, 0.1, 0.26, 0.1, 5, SOOT);
  return m;
}
export function build({ cap = 6 } = {}) {
  return new RigSet('mortar', { whole: new Rig('mortar', whole(), { cap, glows: 2, tints: 2 }), wreck: new Rig('mortarWreck', wreck(), { cap: 2, glows: 2 }) });
}
const UP = 1.02, q = {};
export function pose(o, s, t) {
  q.i = s.i; q.x = s.x; q.y = s.y ?? WALL_H; q.z = s.z;
  if (s.hurt === 'wreck') { q.yaw = -(s.aim || 0); o.put('wreck', q).done(); return; }
  q.yaw = 0;
  const r = o.put('whole', q), off = s.mode === 'nopower', w = off ? 0 : smooth(s.wake ?? 1), since = s.since ?? -1, seed = s.x + s.z * 1.3;
  r.turn('head', 0, -(s.aim || 0));
  r.turn('tube', 0, 0, off ? -0.16 : 0.06 + (UP - 0.06) * w + Math.sin(w * Math.PI) * 0.1);
  if (since >= 0 && since < 0.9) {
    // the blow drives the tube down into its mount, which gives way and spreads; it comes back slowly, a little too far
    const b = since - 0.05, k = b < 0 ? since / 0.05 : Math.exp(-b * 5) * Math.cos(b * 6.5);
    r.move('tube', -0.17 * k, -0.2 * k, 0).size('head', 1 + 0.1 * k, 1 - 0.16 * k, 1 + 0.1 * k);
  }
  if (s.hurt) r.turn('head', 0.06, 0, -0.06).turn('tube', 0, 0.2, -0.12);
  r.show('hurt', !!s.hurt);
  if (off) r.tint(1, 1, 0.09, 0.05).glow(1, 3);
  else if (s.hurt) r.tint(1, 1, 0.52, 0.07).glow(1, frac(t * 1.1 + seed) < 0.55 ? 3 : 0.3);
  else r.tint(1, 0.3 + 0.7 * (1 - w), 1 - 0.25 * (1 - w), 0.4).glow(1, 0.35 + 1.5 * w);
  r.glow(2, off ? 0 : 0.06 + 0.94 * w);
  r.done();
}
export const mouth = (s, out = [0, 0, 0]) => { const c = Math.cos(s.aim || 0), k = Math.sin(s.aim || 0), d = 0.24; out[0] = s.x + c * d; out[1] = (s.y ?? WALL_H) + 0.78; out[2] = s.z + k * d; return out; };
const _m = [0, 0, 0];
export function air(fx, s, t) {
  const y = s.y ?? WALL_H, a = s.since ?? -1;
  if (s.hurt) { hurtAir(fx, s.x, y + 0.4, s.z, t, Math.round(s.x * 5 + s.z), 1); if (s.hurt === 'wreck') return; }
  if (s.mode === 'nopower') return;
  if ((s.wake ?? 1) > 0.5) fx.flash(s.x, y + 1.25, s.z, 2.1, [1, 0.25, 0.045], 1.2 * (s.wake ?? 1));
  if (a < 0) return;
  // a thump of flame out of the tube and a ring of smoke rolling off the wall top
  mouth(s, _m);
  const ca = Math.cos(s.aim || 0), sa = Math.sin(s.aim || 0);
  if (a < 0.16) { const k = 1 - a / 0.16; fx.disc(_m[0], _m[1] + 0.2, _m[2], 1.5, 4.5 * k, 2.9 * k, 1.4 * k); fx.fire(_m[0] + ca * 0.2, _m[1] + 0.3, _m[2] + sa * 0.2, 0.65 + a * 3, 3.6 * k, 1.9 * k, 0.6 * k, 0.9 * k, a * 9, 3); fx.flash(_m[0], _m[1] + 0.4, _m[2], 6.5, [1, 0.67, 0.35], 24 * k, true); }
  if (a < 2.4) for (let i = 0; i < 7; i++) {
    const k = a / 2.4, r = i * 0.9 + s.x, d = 0.25 + k * (0.5 + ((i * 7) % 5) * 0.15);
    fx.smoke(_m[0] + Math.cos(r) * d, _m[1] + 0.1 + k * 0.9, _m[2] + Math.sin(r) * d, 0.5 + k * 1.2, [0.3, 0.29, 0.28], 1, 0.5 * Math.min(1, a / 0.05) * (1 - k) ** 1.5, r + k, i + 0.5, 1);
  }
}
export const states = [{ wake: 0, aim: -1.2 }, { wake: 0.5, aim: -1.2 }, { wake: 1, aim: -1.2 }, { wake: 1, aim: -0.6, since: 0.05 }, { mode: 'nopower', aim: -1.2 }, { wake: 1, hurt: 1, aim: -1.2 }, { hurt: 'wreck', aim: -1 }];
