// Every number of the look in one place: per light tier (day / night / dark era) and the shared colours.
// Nothing here is a game rule; these are the values to tune when the picture has to change.
import * as THREE from 'three';

/** sRGB hex -> linear colour, scaled (values above 1 are emitters that bloom). */
export const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export const TIER = {
  // "thin sun": overcast, but a weak sun from one side lifts the bevels and lays soft shadows
  day: {
    exposure: 0.95,
    floor: [0, 0, 0],
    hemiSky: C('#c3ceda', 1.75), hemiGround: C('#8d867c', 0.75),
    sun: C('#fff0d8', 2.5), sunDir: [-0.58, 0.6, -0.55], // from the upper left of the screen, about 37 degrees up
    skyIn: 0.62, // rooms are open boxes: this share of the sky reaches their floor
    spill: 0.4, // under the sun the rooms' light hardly shows outside the hull
    bloom: 0.5, ao: 0.62, vignette: 0.1,
    eyes: 1.4, lamp: 1.0, cone: 0, beam: 0, mote: 0,
  },
  // clean pitch black: only real lights show anything outside
  night: {
    exposure: 1.0,
    floor: [1 / 255, 2 / 255, 4 / 255], // the black of the night starts here (#010204), with no noise on it
    hemiSky: C('#5a7fb5', 0.03), hemiGround: C('#20242c', 0.012),
    sun: null, sunDir: [0, 1, 0],
    skyIn: 1,
    spill: 1,
    bloom: 0.85, ao: 0.6, vignette: 0.22,
    eyes: 2.6, lamp: 1.0, cone: 1, beam: 1, mote: 1,
  },
  // the dark era: matte graphite grey outside, never black; no monsters, only the gaze
  dark: {
    exposure: 1.0,
    floor: [0, 0, 0],
    hemiSky: C('#98aed6', 1.0), hemiGround: C('#545d6e', 0.24), // little light from below: rocks and steps keep dark flanks, so they show as they pass
    sun: null, sunDir: [0, 1, 0],
    skyIn: 0.3,
    spill: 1,
    bloom: 0.8, ao: 0.6, vignette: 0.1,
    eyes: 0, lamp: 1.0, cone: 1, beam: 1, mote: 1,
  },
};

export const ROOM = {
  warm: C('#ffb869'), // home light, full power
  deep: C('#ff7f2e'), // the same strips starved of power: deeper amber
  emergency: C('#86a4cc'), // combat: cold blue-grey emergency light (draws no power)
  warmLamp: 3.7, warmFill: 0.95,
  // emergency light is dim (round 5): narrow blue-grey pools along the walls, the middle of a room stays dark
  emergencyLamp: 5.4, emergencyFill: 0.085, emergencyNarrow: 1.5, emergencySpill: 0.3,
  stripWarm: 1.7, stripEmergency: 0.42, // how bright the strip itself glows (emergency: dim, so the orange power lines lead)
  dimFloor: 0.64, // strip level left at home power 0 %; measured on the picture the rooms then keep about 37 % of their brightness
  dimNarrow: 0.3, // how much the light tightens toward the walls when starved (exponent 1 -> 1.55)
  // per room accent: the colour of its strips when warm (so farm, lab and kitchen read apart)
  accent: { field: C('#f3ffb0'), med: C('#b8f2ff'), supply: C('#ffd9a0') },
};

export const GEN = {
  color: C('#ff8b3a'),
  run: 4.2, combat: 4.2, // light the heart throws on the hall: running / all output to defence
  glowRun: 1.0, glowCombat: 1.5,
};

export const LAMPS = {
  // round 5: a soft cone (the edge fades over the whole half angle), a little wider and gentler
  search: { color: C('#ffeccc'), intensity: 34, angle: 0.21, penumbra: 1, range: 16, focus: 1.4 },
  // headlights: at night they reach far; in the dark era the grey eats them after 3-4 tiles
  headNight: { color: C('#ffe6b8'), intensity: 26, angle: 0.4, penumbra: 0.9, range: 14 },
  headDark: { color: C('#ffdfae'), intensity: 11, angle: 0.44, penumbra: 0.9, range: 4.7 },
  decay: 1.4,
};

export const FLASH = {
  muzzle: C('#ffd7a0'), blast: C('#ff9440'), ember: C('#ff5a1e'), shell7: C('#ffb272'), shell: C('#ffb060'), tail: C('#ff3a1e'), power: C('#ff8a3c'), spark: C('#cfe2ff'),
};

/**
 * [proposal, round 6] The colour order of weapon light. Light is looks only, but its colour says what kind of
 * weapon speaks: the lighter the weapon the paler its amber, the heavier the deeper its orange, and the decisive
 * weapons leave the orange family altogether (platinum white, and the railgun's blue-white, which is the director's).
 */
export const ARMS = {
  rifle: C('#ffd7a0'), // otter guns and the basic turret: pale amber
  rotary: C('#ffc070'), rotaryHot: C('#fff0c0'), // rotary cannon: amber running to yellow-white
  mortar: C('#ff9440'), // mortar: deep orange
  rocket: C('#ff6a2a'), rocketCore: C('#ffe2a0'), // rocket artillery: orange fire around a yellow-white core
  rocketLight: C('#ffb87c'), // what rockets throw on the brown ground: paler than their fire, or the ground would flash red (round 7)
  thermo: C('#ff7a26'), thermoCore: C('#fff4e2'), // thermobaric: orange dome; the white core option is platinum
  beam: C('#fff3e0'), // white beam: platinum, a little warm
  rail: C('#bcd4ff'), railCore: C('#eef4ff'), // railgun: blue-white, clearly bluer and far brighter than the grey-blue emergency strips (#86a4cc)
};

/** Ground-projected signs (ART_DIRECTION section 4): the tone of light thrown on the ground, never paint. */
export const SIGN = {
  range: C('#dff3ff', 0.9), hidden: C('#9fc4e0', 0.34), ok: C('#6dff9a', 0.8), blocked: C('#ff5a48', 0.85),
  arc: C('#ffb168', 0.9), hover: C('#fff1c8', 0.95),
};

export const GAZE = { color: C('#9db4cf'), strength: 0.2 };

/** Background events (round 6): how the numbers of events.js become light. */
export const SKY_EVENT = {
  glow: C('#8ea3cc', 1.0), // the cold light an event adds to a night sky, at level 1
  farWhite: C('#f4f7ff'), farWarm: C('#ffa35a'), farAmber: C('#ffbd7d'), farAmber7: C('#ffd2a6'), // the far flash, and the fireball that glows on after it
  farNight: 7.5, farDark: 6, farDay: 4.5, // intensity of the far light at level 1
  shade: 0.9, // how much of the sky's light the vast shadow takes
  mote: 5, // how much of the sky's light the hanging dust shows when the air is still
  dust: [0.3, 0.27, 0.235], // the dust a shock front lifts
};
