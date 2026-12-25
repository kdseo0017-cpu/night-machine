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
export const DAY: Tier = {
  exposure: 0.95, floor: [0, 0, 0],
  hemiSky: C('#c3ceda', 1.75), hemiGround: C('#8d867c', 0.75), sun: C('#fff0d8', 2.5),
  skyIn: 0.62, spill: 0.4, bloom: 0.5, ao: 0.62, vignette: 0.1, eyes: 1.4, beam: 0,
};
/** Clean pitch black: only real lights show anything outside. */
export const NIGHT: Tier = {
  exposure: 1, floor: [1 / 255, 2 / 255, 4 / 255],
  hemiSky: C('#5a7fb5', 0.03), hemiGround: C('#20242c', 0.012), sun: C('#000000'),
  skyIn: 1, spill: 1, bloom: 0.85, ao: 0.6, vignette: 0.22, eyes: 2.6, beam: 1,
};
/** The dark era: matte graphite outside, never black; no monsters, only a sheen that passes. */
export const DARK: Tier = {
  exposure: 1, floor: [0, 0, 0],
  hemiSky: C('#98aed6', 1), hemiGround: C('#545d6e', 0.24), sun: C('#000000'),
  skyIn: 0.3, spill: 1, bloom: 0.8, ao: 0.6, vignette: 0, eyes: 0, beam: 1,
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
export function tierAt(daylight: number, gloom: number, { night, day, dark }: { night: Tier; day: Tier; dark: Tier } = { night: NIGHT, day: DAY, dark: DARK }): Tier {
  return blend(now, blend(half, night, day, daylight), dark, gloom);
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
 * By day a sun over the open roofs would hide that the rooms have lost their light: while the lever is down the hull and
 * what is on it take only this share of sun and sky. The ground outside keeps its thin sun. [Claude, for testing]
 */
export const FIGHT_SHADE = 0.2;
/** That share while the lever scene runs: `combat` 0-1. */
export const shadeAt = (combat: number): number => lerp(1, FIGHT_SHADE, combat);

/** The faint light on the edges of the guns by night. [Claude, for testing] */
export const GUN_EDGE = { color: C('#a9bfdc'), light: 0.3 };

/**
 * Monsters: their stone gives back less light than the ground they stand on, so that they stay dark shards in a
 * searchlight. On the hull their edges catch a thin cold light, by night and by day. [Claude, for testing]
 */
export const SHARD = { night: 0.12, day: 0.7, edge: C('#a9c4e6'), edgeNight: 0.14, edgeDay: 0.95 };

export const HEART = { color: C('#ff8b3a'), light: 4.2, height: 2.1, glowRun: 1, glowCombat: 1.5 };

export interface LampDef {
  color: THREE.Color;
  intensity: number;
  angle: number;
  penumbra: number;
  range: number;
  /** How far behind its target the light ends, as a share of the way. */
  focus?: number;
  /** How much of it the dust in the air throws back: a searchlight is strong, but must not hide its target in a haze. */
  air: number;
  /** A low lamp like that of a car: a long wedge of light on the ground, without a shadow, instead of a beam and its pool. */
  low?: boolean;
}
export const LAMPS = {
  search: { color: C('#ffeccc'), intensity: 78, angle: 0.175, penumbra: 1, range: 16, focus: 1.4, air: 0.0055 } as LampDef,
  headNight: { color: C('#ffe6b8'), intensity: 26, angle: 0.4, penumbra: 0.9, range: 14, air: 0.085 } as LampDef,
  /** In the dark era the grey eats the headlights after three to four tiles. */
  headDark: { color: C('#ffdfae'), intensity: 11, angle: 0.44, penumbra: 0.9, range: 4.7, air: 0.085 } as LampDef,
  decay: 1.4,
};

/** How a searchlight follows its gun (`out`: how far before the gun its light starts at most, in tiles): turn in radians a second (faster with the game, up to `fast` times), the rest eases (`power`: when the lamp gets or loses its power); nearest aim (so that the crowd
 * behind the first ones at the wall is lit, too) and aim at rest in tiles. [Claude, for testing] */
export const SWING = { turn: 0.5, fast: 4, ease: 2.5, power: 4, near: 3.2, idle: 7, aboard: 0.3, day: 0.3, out: 1.3 };

export const FLASH = {
  muzzle: C('#ffd7a0'), /** Paler than the flame: the lit smoke around it sends its light on, too. */
  blast: C('#ffd3a0'), ember: C('#ffb272'), shell: C('#ffb060'), tail: C('#ff3a1e'), power: C('#ff8a3c'), off: C('#ff2418'), spark: C('#cfe2ff'), work: C('#ffd08a'),
};

/** Signs thrown on the ground: the tone of light, never paint. */
export const SIGN = {
  range: C('#dff3ff', 0.9), hidden: C('#9fc4e0', 0.34), ok: C('#6dff9a', 0.8), blocked: C('#ff5a48', 0.85), arc: C('#ffb168', 0.9), hover: C('#fff1c8', 0.95),
  plan: C('#6fc4ff', 0.6), repair: C('#ffd23e', 0.7), room: C('#c8e1ff', 0.5),
  field: C('#ff9a2e', 0.5), well: C('#ff8a1e', 1.1), bare: C('#aeb4bc', 0.75), uses: C('#ffd9a0', 0.55),
};

/** The tone curve of the finish (gl/post.ts), backwards: the light that comes out on the screen as this colour. */
function onScreen(hex: string): THREE.Color {
  const into = new THREE.Matrix3(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert();
  const out = new THREE.Matrix3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();
  const c = C(hex);
  const v = new THREE.Vector3(c.r, c.g, c.b).applyMatrix3(out);
  const back = (y: number): number => {
    const p = 0.0245786 - 0.432951 * y;
    const q = 0.000090537 + 0.238081 * y;
    const k = 1 - 0.983729 * y;
    return (Math.sqrt(p * p + 4 * k * q) - p) / (2 * k);
  };
  v.set(back(v.x), back(v.y), back(v.z)).applyMatrix3(into).multiplyScalar(0.6);
  return new THREE.Color(v.x, v.y, v.z);
}
/** The matte graphite of the dark era as the screen shows it, from its deepest to where the ground catches a hint of light. */
export const GRAPHITE = { deep: onScreen('#0d0f13'), pale: onScreen('#14171c') };

/** The sheen that passes over it. Seconds between two, and tiles from the hull. [Claude, for testing; the rhythm is ART_DIRECTION's] */
export const GAZE = {
  color: C('#9db4cf'), strength: 0.2,
  every: { full: [20, 40], slow: [6, 10], stands: 6, last: 1.6 },
  near: { full: 8, slow: 5.5, stands: 4.5, last: 1 },
} as const;
