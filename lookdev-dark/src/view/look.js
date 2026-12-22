// Every number of the look in one place: the sky over the land that is still free, the dark, and the shared colours.
// Nothing here is a game rule; these are the values to tune when the picture has to change.
import * as THREE from 'three';

/** sRGB hex -> linear colour, scaled (values above 1 are emitters that bloom). */
export const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export const SKY = {
  // the last light before the dark: a low, weak sun from the right, warm against a cold sky; it sinks while the edge comes
  dusk: {
    exposure: 1.0, floor: [0, 0, 0],
    hemiSky: C('#8fa3c4', 0.72), hemiGround: C('#6f665c', 0.26), sun: C('#ffc98e', 3.0), sunDir: [0.86, 0.36, -0.3], // from the right of the screen, about 21 degrees up
    late: { sky: 0.7, sun: 0.62 }, // what is left of both when the edge stands over the base
    skyIn: 0.5, spill: 0.75, bloom: 0.65, ao: 0.62, vignette: 0.14, eyes: 1.9, beam: 0.35, mote: 0.25,
  },
  // the first thin sun: overcast, pale, very low, from the upper left, where the light comes back from
  dawn: {
    exposure: 1.0, floor: [0, 0, 0],
    hemiSky: C('#aebccd', 1.0), hemiGround: C('#7d766d', 0.42), sun: C('#ffe9c9', 3.1), sunDir: [-0.84, 0.27, -0.47], // about 16 degrees up: a wall throws a shadow of nearly five tiles
    late: { sky: 1.35, sun: 1.2 }, // it grows a little while the scene runs
    skyIn: 0.6, spill: 0.55, bloom: 0.55, ao: 0.62, vignette: 0.1, eyes: 0, beam: 0.2, mote: 0.2,
  },
  // the dark era: matte graphite outside, never grey fog, never a black hole
  dark: {
    exposure: 1.0, floor: [0, 0, 0],
    hemiSky: C('#98aed6', 0.2), hemiGround: C('#545d6e', 0.06), sun: null, sunDir: [0, 1, 0], late: { sky: 1, sun: 1 },
    skyIn: 0.55, spill: 1, bloom: 0.8, ao: 0.6, vignette: 0.12, eyes: 0, beam: 1, mote: 1,
  },
};

/** The sheet: its own grey, how much of the home's light its folds take, the light of the heart while the lid closes, the trace that shows its bends. */
export const SHEET = { albedo: 1.0, home: 2.6, heart: 1.5, trace: 5.0, eye: C('#cfe0f5', 2.6) };

export const ROOM = {
  warm: C('#ffb869'), // home light, full power
  deep: C('#ff7f2e'), // the same strips starved of power: deeper amber
  warmLamp: 3.7, warmFill: 0.95, stripWarm: 1.7,
  dimFloor: 0.64, // strip level left at home power 0 %
  dimNarrow: 0.3, // how much the light tightens toward the walls when starved
  // per room accent: the colour of its strips (so farm, lab and kitchen read apart)
  accent: { field: C('#f3ffb0'), med: C('#b8f2ff'), supply: C('#ffd9a0') },
};
export const GEN = { color: C('#ff8b3a'), run: 4.2, glow: 1.0 };
export const LAMPS = {
  // headlights: under a sky they reach far; the dark eats them after 3-4 tiles
  headFar: { intensity: 26, angle: 0.4, range: 14 }, headNear: { intensity: 13, angle: 0.44, range: 5.2 },
  color: C('#ffe2b2'), penumbra: 0.9, decay: 1.4,
};
export const FLASH = { tail: C('#ff3a1e') };
export const GAZE = { color: C('#9db4cf'), strength: 0.2 };
