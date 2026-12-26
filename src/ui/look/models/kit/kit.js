// All that a chosen shape takes from the game: the kit's shapes and the named colours. A file from `candidates/` on the
// branch where shapes are made imports the same names from its own kit.js there, so it moves in with one changed line.
// How one is installed stands in ../README.md.
import { floorOf, dyed, fromLab, scheme, toLab } from '../../scheme.ts';
import { P, setLamp } from './common.js';
import { glowPaint, lin, paint } from './geo.js';
import { BODY, BODY_ELSE, LIVING, MORE, SLOTS } from './palette.js';

// ---- shapes
export { BEVEL, bevelOf, glowPaint, Mesher, mixPaint, shardFaces, addFaces, tintPaint, tone } from './geo.js';
export { Rig, RigSet } from './rig.js';
export { blot, clamp01, crack, frac, lerp, shard, smooth, TAU } from './common.js';
export { rng } from '../core/rng.js';

// ---- colours

/** Burnt: the paint of damage. */
export const soot = P.soot;

/** What the scheme (../../scheme.ts) knows an object as, where its name is another one. */
const KIND = { 'combat-rack': 'combatRack', crate: 'rack', walkway: 'step', anchor: 'pod', mushroom: 'grow', potato: 'grow', fiberwood: 'grow', rig: 'drill', handdrill: 'drill', vein: 'ground', lode: 'ground' };

/** One colour (linear r, g, b) of a thing of this kind, as the scheme in use has it. */
function drawn(kind, c) {
  // The ground has the same colours in every scheme.
  if (scheme.rest === null || kind === 'ground') return c;
  if (kind !== 'grow') return dyed(kind, ...c);
  // The game leaves its crops alone, planter and all; here only what grows in them is left alone.
  const { tone: to, pull, light = 1 } = scheme.areas.grow ?? scheme.rest;
  const [L, u, v] = toLab(...c), [tl, tu, tv] = toLab(...lin(to)), k = L / tl;
  return fromLab([L * light, (u + (tu * k - u) * pull) * light, (v + (tv * k - v) * pull) * light]);
}

const GLOWS = { lens: ['#fff0cc', 5.5], screen: ['#2fd8c8', 0.55], cold: ['#6fd0ff', 1.9], fire: ['#ff8426', 3.3], fireHot: ['#ffd9a0', 6.2], sun: ['#ffe6b8', 2.6], growLight: ['#ff4fc4', 1.25] };

/**
 * The paints of an object in the scheme in use: `const C = slots('turret')`, then C.body, C.frame ... They are final:
 * its entry in ../../kit/things.ts says `painted`, so that the scheme does not dye it a second time.
 */
export function slots(object) {
  const kind = KIND[object] ?? object, out = {};
  const table = { body: BODY[object] ?? BODY_ELSE, ...SLOTS, ...MORE[object] };
  for (const [name, [hex, r, m]] of Object.entries(table)) out[name] = paint(drawn(name === 'accent' && Object.keys(scheme.marks).length > 0 ? 'hall' : kind, lin(hex)), r, m);
  for (const [name, [hex, r, m]] of Object.entries(LIVING)) out[name] = paint(hex, r, m);
  /** The status light: glow channel 1, coloured by `statusLight`. */
  out.status = { c: [1, 1, 1], r: 0.3, m: 0, g: 1, t: 1 };
  /** What shines by itself, all in glow channel 2. */
  const shine = scheme.light.shine[kind]?.light ?? 1;
  for (const [name, [hex, k]] of Object.entries(GLOWS)) out[name] = glowPaint(hex, k * shine, 2);
  [out.floor, out.floorDark] = floorOf('hall').map((hex) => paint(hex, 0.5, 0.15));
  return new Proxy(out, { get: (o, name) => o[name] ?? unknown(name) });
}
const unknown = (name) => {
  if (typeof name !== 'string') return undefined;
  throw new Error(`no colour slot "${name}": see palette.js`);
};
/** A colour of its own, the same in every scheme: for what lives (caps of mushrooms, leaves), never for what was built. */
export const own = (hex, roughness = 0.6, metalness = 0) => paint(hex, roughness, metalness);

// ---- the status light

/** Colours the status light (needs glows >= 1, tints >= 2), the same on everything. Call it in `pose`. */
export function statusLight(r, s, t) {
  if (s.wake === undefined && s.mode !== 'on') return setLamp(r, s, t);
  // A gun. Without power a steady red: a slow light would be lost among many that fire, a fast one is a strobe.
  if (s.mode === 'nopower') return r.tint(1, 1, 0.09, 0.05).glow(1, 1.26);
  // It shines while the gun has a target. One that only waits is dark, awake or not.
  const w = (s.wake ?? 1) * (s.lit ?? 1), quiet = scheme.light.gun;
  if (quiet) r.tint(1, quiet.color.r, quiet.color.g, quiet.color.b);
  else r.tint(1, 0.3 + 0.7 * (1 - w), 1 - 0.25 * (1 - w), 0.4);
  return r.glow(1, (0.1 + 1.75 * w) * (quiet ? quiet.glow : 1));
}
