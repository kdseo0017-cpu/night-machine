// The basic turret, 1 x 1, on a wall top.
//   state: { x, z, y (default: the wall top), aim, wake: 0..1, mode: 'on' | 'nopower', since: seconds since its last shot
//            (< 0 = none), shot: number of that shot (its two barrels take turns), hurt: 0 | 1 | 'wreck',
//            heat: 0..1 how hot the barrels are, slack: 0..1 how far it hangs its head without power }
// beam (optional): where its searchlight looks, else it looks where the gun does. Turn it slowly and keep it lit from
// one target to the next: beams that jump with every new target flicker over the crowd (measured: 8 large flashes a second).
// aim is an angle on the map: 0 = +x (right), a quarter turn = +z (down the picture). wake 0 = asleep: head down, barrels
// pulled in, lamp dim; 1 = ready. mouth(state, out) is where the flame comes out, eye(state, out) where the searchlight sits.
import { Mesher, paint, tone, glowPaint } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P, blot, hurtAir, frac, smooth, shard, clamp01 } from './common.js';
import { WALL_H } from '../view/dims.js';

const BODY = paint('#e9ae22', 0.42, 0.08), BODY_L = tone(BODY, 1.12), STEEL = paint('#7c848e', 0.4, 0.4), DARK = paint('#363b42', 0.45, 0.4), LIGHT = paint('#b2b9c1', 0.32, 0.5);
const LAMP = { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 };
// steel that has fired for long: a dull red, below white even at its hottest
const HOT = { c: [1, 0.12, 0.015], r: 0.5, m: 0, g: 3, t: 0 };

/**
 * All that the motion, the flame, the tracer, the casings and the searchlight know of the body, in tiles: `ahead` = toward
 * where it aims, `side` = to its right, `up` = above the wall top. A new body keeps the names of the parts (head > gun >
 * left, right; lamp and hurt on the head), gives the steel that gets hot glow channel 3, and puts its own numbers here.
 */
export const PLAN = {
  head: { ahead: 0, up: 0.15 }, // the head turns and nods on this point,
  gun: { ahead: 0.12, up: 0.32 }, // the barrels tip up and down on this one
  barrel: { ahead: 0.3, side: 0.115, up: 0.33, mouth: 0.68 }, // the right one; the left one has the same `side` the other way
  port: { ahead: 0.16, side: 0.27, up: 0.36 }, // where the casings of the right barrel fall out
  lamp: { ahead: 0.02, side: -0.35, up: 0.4 }, // the searchlight turns on this point,
  lens: { ahead: 0.24, up: 0.38 }, // and shines from here
  shot: { recoil: 0.21, shove: 0.055, twist: 0.075, climb: 0.07 }, // the barrel back, the head back and round, the barrels up
  sleep: { tuck: 0.23, bow: 0.6, sink: 0.07, aside: 0.55 }, // the barrels in, tipped down, the head down and turned aside
  slack: { tuck: 0.06, bow: 0.74, sink: 0.03, lean: 0.07, nod: 0.09 }, // without power
};

function foot(m) {
  m.cyl(0, 0.05, 0, 0.47, 0.1, 8, STEEL, { turn: Math.PI / 8, smooth: false, top: tone(STEEL, 1.1) });
  m.cyl(0, 0.13, 0, 0.36, 0.07, 16, DARK);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; m.cyl(Math.cos(a) * 0.4, 0.115, Math.sin(a) * 0.4, 0.035, 0.035, 6, LIGHT); }
}
function whole() {
  const m = new Mesher();
  foot(m);
  m.part('head', PLAN.head.ahead, PLAN.head.up, 0, () => {
    m.box(-0.07, 0.32, 0, 0.56, 0.32, 0.54, BODY, { top: BODY_L });
    m.box(-0.33, 0.33, 0, 0.14, 0.22, 0.4, DARK, { top: tone(DARK, 1.4) }); // the block at the back
    m.box(-0.1, 0.487, 0.13, 0.26, 0.02, 0.12, DARK, { bevel: 0.008 }); // a hatch
    for (const z of [-0.2, 0.2]) m.box(-0.07, 0.489, z * 1.12, 0.4, 0.016, 0.05, tone(BODY, 0.7), { bevel: 0 });
    m.box(-0.33, 0.45, 0, 0.09, 0.05, 0.22, LAMP, { bevel: 0.02 }); // the status light
  });
  m.part('gun', PLAN.gun.ahead, PLAN.gun.up, 0, () => m.box(0.2, 0.32, 0, 0.2, 0.26, 0.46, DARK, { top: tone(DARK, 1.35) }), 'head');
  for (const [n, z] of [['left', -PLAN.barrel.side], ['right', PLAN.barrel.side]]) m.part(n, PLAN.barrel.ahead, PLAN.barrel.up, z, () => {
    m.cyl(0.38, 0.33, z, 0.062, 0.24, 9, STEEL, { axis: 'x' });
    m.cyl(0.522, 0.33, z, 0.06, 0.05, 9, HOT, { axis: 'x', bevel: 0 });
    m.cyl(0.6, 0.33, z, 0.085, 0.11, 9, DARK, { axis: 'x' });
    m.cyl(0.658, 0.33, z, 0.04, 0.006, 8, P.black, { axis: 'x', bevel: 0 });
  }, 'gun');
  // the searchlight on its shoulder: a round drum with a warm lens in front and a slit of light on top
  m.part('lamp', PLAN.lamp.ahead, PLAN.lamp.up, PLAN.lamp.side, () => {
    m.box(0.02, 0.38, -0.35, 0.28, 0.22, 0.2, DARK, { top: tone(DARK, 1.35) });
    m.box(0.165, 0.38, -0.35, 0.02, 0.16, 0.15, glowPaint('#fff0cc', 5.5, 2), { bevel: 0 });
    m.box(0.09, 0.494, -0.35, 0.1, 0.012, 0.13, glowPaint('#fff0cc', 3, 2), { bevel: 0 });
  }, 'head');
  m.part('hurt', 0, 0, 0, () => { blot(m, 0.02, 0.488, -0.08, 0.2, 0.16, 3); blot(m, -0.24, 0.49, 0.2, 0.1, 0.1, 5); m.at(-0.22, 0.53, -0.2, 0.6, () => m.box(0, 0, 0, 0.28, 0.035, 0.2, BODY_L, { bevel: 0.01, bottom: true }), 0.25, 0.45); }, 'head');
  return m;
}
function wreck() {
  const m = new Mesher(), SOOT = paint('#2a2826', 0.95), BURNT = paint('#8a6a24', 0.8);
  foot(m);
  blot(m, 0.05, 0.176, 0, 0.42, 0.38, 2);
  m.at(-0.1, 0.24, 0.05, 0.6, () => { m.box(0, 0, 0, 0.46, 0.26, 0.44, BURNT, { top: SOOT, bottom: true }); m.box(-0.12, 0.13, 0.05, 0.16, 0.05, 0.26, BURNT, { bevel: 0.01 }); }, 0.24, -0.3);
  m.at(0.28, 0.22, -0.16, -0.7, () => { m.cyl(0, 0, 0, 0.055, 0.4, 8, SOOT, { axis: 'x' }); m.cyl(0.2, 0, 0, 0.075, 0.1, 8, SOOT, { axis: 'x' }); }, 0, -0.2);
  m.at(0.2, 0.2, 0.32, 0.9, () => m.cyl(0, 0, 0, 0.055, 0.34, 8, DARK, { axis: 'x' }), 0, -0.12);
  shard(m, -0.32, 0.1, -0.3, 0.12, 4, BURNT); shard(m, 0.36, 0.08, 0.1, 0.09, 5, STEEL); shard(m, -0.36, 0.08, 0.3, 0.08, 6, SOOT);
  return m;
}
export function build({ cap = 12 } = {}) {
  return new RigSet('turret', { whole: new Rig('turret', whole(), { cap, glows: 3, tints: 2 }), wreck: new Rig('turretWreck', wreck(), { cap: 4 }) });
}
const q = {};
const place = (s) => { q.i = s.i; q.x = s.x; q.y = s.y ?? WALL_H; q.z = s.z; q.yaw = 0; q.scale = s.scale; return q; };
/** Rises past its goal by a tenth and settles on it, all within 0..1. */
const spring = (u) => { const k = clamp01(u) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
/** The kick of a shot, 1 = all the way back: it is thrown back at once, stands there for a blink and is pushed home. */
const kick = (a) => (a < 0 || a > 0.34 ? 0 : a < 0.045 ? 1 : 1 - smooth((a - 0.045) / 0.295));
export function pose(o, s, t) {
  if (s.hurt === 'wreck') { const p = place(s); p.yaw = -(s.aim || 0); o.put('wreck', p).done(); return; }
  const r = o.put('whole', place(s)), off = s.mode === 'nopower', w = clamp01(s.wake ?? 1), since = s.since ?? -1, seed = s.x * 1.7 + s.z;
  // waking: first the head comes up, a little too far, then the barrels shoot out; to sleep it goes the other way round
  const head = spring(w / 0.7), out = spring((w - 0.4) / 0.6), slack = clamp01(s.slack ?? (off ? 1 : 0));
  const { sleep, slack: hang, shot } = PLAN;
  r.turn('head', hang.lean * slack, -(s.aim || 0) + (1 - head) * sleep.aside * (Math.sin(seed * 5) > 0 ? 1 : -1), -hang.nod * slack).move('head', 0, -sleep.sink * (1 - head) - hang.sink * slack);
  r.turn('gun', 0, 0, -sleep.bow * (1 - head) - hang.bow * slack);
  const back = kick(since), odd = (s.shot || 0) % 2, side = odd ? 1 : -1;
  for (const [n, k] of [['left', odd ? 1 : 0], ['right', odd ? 0 : 1]]) r.move(n, -sleep.tuck * (1 - out) - hang.tuck * slack - shot.recoil * back * k);
  // the barrel that fires sits beside the middle: the blow throws the whole head back and round to that side
  if (back > 0) r.turn('head', 0, shot.twist * side * back).move('head', -Math.cos(s.aim || 0) * shot.shove * back, 0, -Math.sin(s.aim || 0) * shot.shove * back).turn('gun', 0, 0, shot.climb * back);
  if (s.hurt) r.turn('head', 0.05, 0, -0.05).turn('left', 0, 0.16);
  r.show('hurt', !!s.hurt);
  if (off) r.tint(1, 1, 0.09, 0.05).glow(1, 3); // steady: a slow light among many that fire would be lost, a fast one a strobe
  else if (s.hurt) r.tint(1, 1, 0.52, 0.07).glow(1, frac(t * 1.1 + seed) < 0.55 ? 3 : 0.3);
  else r.tint(1, 0.3 + 0.7 * (1 - w), 1 - 0.25 * (1 - w), 0.4).glow(1, 0.35 + 1.5 * w);
  r.glow(2, off ? 0 : 0.05 + 0.95 * w * w).glow(3, 0.4 * (s.heat || 0) ** 2);
  if (s.beam !== undefined) r.turn('lamp', 0, (s.aim || 0) - s.beam); // the searchlight turns on its own
  r.done();
}
const map = (s, fx, fz, out, y) => { const c = Math.cos(s.aim || 0), k = Math.sin(s.aim || 0); out[0] = s.x + c * fx - k * fz; out[1] = (s.y ?? WALL_H) + y; out[2] = s.z + k * fx + c * fz; return out; };
export const mouth = (s, out = [0, 0, 0]) => map(s, PLAN.barrel.mouth, (s.shot || 0) % 2 ? -PLAN.barrel.side : PLAN.barrel.side, out, PLAN.barrel.up);
export const eye = (s, out = [0, 0, 0]) => map(s, PLAN.lens.ahead, PLAN.lamp.side, out, PLAN.lens.up);
const _m = [0, 0, 0];
export function air(fx, s, t) {
  if (s.hurt) { hurtAir(fx, s.x, (s.y ?? WALL_H) + 0.45, s.z, t, Math.round(s.x * 3 + s.z), s.hurt === 'wreck' ? 1.1 : 0.9); if (s.hurt === 'wreck') return; }
  if ((s.since ?? -1) >= 0 && s.mode !== 'nopower') { mouth(s, _m); fx.gun(_m[0], _m[1], _m[2], s.aim || 0, s.since, 1.25, 20 + (s.shot || 0) % 97); }
}
export const states = [{ wake: 0, aim: -1.2 }, { wake: 0.5, aim: -1.2 }, { wake: 1, aim: -1.2 }, { wake: 1, aim: -0.6, since: 0.03, shot: 1 }, { mode: 'nopower', aim: -1.2 }, { wake: 1, hurt: 1, aim: -1.2 }, { hurt: 'wreck', aim: -1 }];
