/**
 * Every number of the light in one place: day, night and the dark era, and the shared colours. Nothing here is a rule.
 * The values are those of look-dev round 7, which the director approved; the ones marked [Claude, for testing] are new.
 */
import * as THREE from 'three';
import { lerp } from './noise';

/** sRGB hex to a linear colour, scaled: values above 1 bloom. */
export const C = (hex: string, k = 1): THREE.Color => new THREE.Color(hex).multiplyScalar(k);

export interface Tier {
  exposure: number;
  floor: [number, number, number];
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  sun: THREE.Color;
  /** Share of the sky that reaches a room's floor. */
  skyIn: number;
  /** How much of the rooms' light shows outside the hull. */
  spill: number;
  bloom: number;
  ao: number;
  vignette: number;
  eyes: number;
  /** How strongly searchlights and headlights, the air in them and its motes show. */
  beam: number;
}

/** "Thin sun": overcast, but a weak sun from one side lifts the bevels and lays soft shadows. */
const DAY: Tier = {
  exposure: 0.95, floor: [0, 0, 0],
  hemiSky: C('#c3ceda', 1.75), hemiGround: C('#8d867c', 0.75), sun: C('#fff0d8', 2.5),
  skyIn: 0.62, spill: 0.4, bloom: 0.5, ao: 0.62, vignette: 0.1, eyes: 1.4, beam: 0,
};
/** Clean pitch black: only real lights show anything outside. */
const NIGHT: Tier = {
  exposure: 1, floor: [1 / 255, 2 / 255, 4 / 255],
  hemiSky: C('#5a7fb5', 0.03), hemiGround: C('#20242c', 0.012), sun: C('#000000'),
  skyIn: 1, spill: 1, bloom: 0.85, ao: 0.6, vignette: 0.22, eyes: 2.6, beam: 1,
};
/** The dark era: matte graphite outside, never black; no monsters, only a sheen that passes. */
const DARK: Tier = {
  exposure: 1, floor: [0, 0, 0],
  hemiSky: C('#98aed6', 1), hemiGround: C('#545d6e', 0.24), sun: C('#000000'),
  skyIn: 0.3, spill: 1, bloom: 0.8, ao: 0.6, vignette: 0.1, eyes: 0, beam: 1,
};
/** From the upper left of the screen, about 37 degrees up. */
export const SUN_DIR = new THREE.Vector3(-0.58, 0.6, -0.55).normalize();

function blend(out: Tier, a: Tier, b: Tier, k: number): Tier {
  for (const key of ['exposure', 'skyIn', 'spill', 'bloom', 'ao', 'vignette', 'eyes', 'beam'] as const) out[key] = lerp(a[key], b[key], k);
  for (const i of [0, 1, 2] as const) out.floor[i] = lerp(a.floor[i], b.floor[i], k);
  for (const key of ['hemiSky', 'hemiGround', 'sun'] as const) out[key].copy(a[key]).lerp(b[key], k);
  return out;
}

const copyOf = (t: Tier): Tier => ({ ...t, floor: [...t.floor], hemiSky: t.hemiSky.clone(), hemiGround: t.hemiGround.clone(), sun: t.sun.clone() });
const half = copyOf(NIGHT);
const now = copyOf(NIGHT);

/** The light outside, 0-1 day and 0-1 dark era. One object is filled again and again. */
export function tierAt(daylight: number, gloom: number): Tier {
  return blend(now, blend(half, NIGHT, DAY, daylight), DARK, gloom);
}

export const ROOM = {
  /** Home light at full power, and starved of it: deeper amber. */
  warm: C('#ffb869'), deep: C('#ff7f2e'),
  /** Combat: cold blue-grey emergency light. */
  emergency: C('#86a4cc'),
  warmLamp: 3.7, warmFill: 0.95,
  // emergency light is dim: narrow pools along the walls, the middle of a room stays dark
  emergencyLamp: 5.4, emergencyFill: 0.085, emergencyNarrow: 1.5, emergencySpill: 0.3,
  /** How bright the strip itself glows. */
  stripWarm: 1.7, stripEmergency: 0.42,
  /** Strip level left when home has no power at all; the rooms then keep about 37 % of their brightness. */
  dimFloor: 0.64, dimNarrow: 0.3,
};

/**
 * While the lever is down a low cold light lies on the hull itself: on the tops of the walls, their damage and the guns,
 * hardly on the floors, never on the ground outside. ART_DIRECTION: a room on emergency light must still show its walls.
 * [Claude, for testing]
 */
export const KEEP = { color: C('#8fb0dc'), light: 0.72, floor: 0.12, dir: new THREE.Vector3(-0.62, 0.5, -0.6).normalize() };

/**
 * Monsters: their stone gives back less light than the ground they stand on, so that they stay dark shards in a
 * searchlight. On the hull their edges catch a thin cold light, by night and by day. [Claude, for testing]
 */
export const SHARD = { night: 0.12, day: 0.7, edge: C('#a9c4e6'), edgeNight: 0.14, edgeDay: 0.55 };

export const HEART = { color: C('#ff8b3a'), light: 4.2, height: 2.1, glowRun: 1, glowCombat: 1.5 };

export interface LampDef {
  color: THREE.Color;
  intensity: number;
  angle: number;
  penumbra: number;
  range: number;
  /** How far behind its target the light ends, as a share of the way. */
  focus?: number;
}
export const LAMPS = {
  search: { color: C('#ffeccc'), intensity: 125, angle: 0.21, penumbra: 1, range: 16, focus: 1.4 } as LampDef,
  headNight: { color: C('#ffe6b8'), intensity: 26, angle: 0.4, penumbra: 0.9, range: 14 } as LampDef,
  /** In the dark era the grey eats the headlights after three to four tiles. */
  headDark: { color: C('#ffdfae'), intensity: 11, angle: 0.44, penumbra: 0.9, range: 4.7 } as LampDef,
  decay: 1.4,
};

/** How a searchlight follows its gun: turn in radians a second, the rest eases; nearest aim (so that the crowd
 * behind the first ones at the wall is lit, too) and aim at rest in tiles. [Claude, for testing] */
export const SWING = { turn: 0.5, ease: 2.5, near: 3.2, idle: 7, dim: 0.42 };

export const FLASH = {
  muzzle: C('#ffd7a0'), /** Paler than the flame: the lit smoke around it sends its light on, too. */
  blast: C('#ffd3a0'), ember: C('#ffb272'), shell: C('#ffb060'), tail: C('#ff3a1e'), power: C('#ff8a3c'), off: C('#ff2418'), spark: C('#cfe2ff'), work: C('#ffd08a'),
};

/** Signs thrown on the ground: the tone of light, never paint. */
export const SIGN = {
  range: C('#dff3ff', 0.9), hidden: C('#9fc4e0', 0.34), ok: C('#6dff9a', 0.8), blocked: C('#ff5a48', 0.85), arc: C('#ffb168', 0.9), hover: C('#fff1c8', 0.95),
  plan: C('#6fc4ff', 0.6), repair: C('#ffd23e', 0.7),
};

/** The matte graphite of the dark era (#0d0f13 to #14171c), and the colour of the sheen. */
export const GRAPHITE = C('#14171c', 1);
export const GAZE = { color: C('#9db4cf'), strength: 0.2 };
