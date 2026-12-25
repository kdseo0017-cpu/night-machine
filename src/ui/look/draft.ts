/**
 * The second drawing of the wall's steps, to be compared with the first: more light on the upright faces in a raid by
 * night, a warmer dressed stone, and a frame on the concrete door. `#walls=b` in the address of the page picks it. The
 * one that is not chosen goes, and this file with it. [Claude, for testing]
 */
export const SECOND = typeof location !== 'undefined' && /[#&]walls=b(?:&|$)/.test(location.hash);
/** Share of the night's light in a raid that the upright faces of walls and doors take on top. */
export const SIDES = SECOND ? 0.8 : 0;
