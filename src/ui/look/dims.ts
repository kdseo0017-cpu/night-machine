/** Heights and sizes of the look, in tiles. The deck's floor is at height 0. */
export const WALL_H = 1.0;
/** The waste lies below the deck. */
export const GROUND_Y = -0.32;
/** A firing step lifts an otter's gun over the wall. */
export const STEP_H = 0.42;
export const DOOR_H = 0.82;
export const RUBBLE_H = 0.16;
/** The camera's angle over the ground, in degrees (docs/ART_DIRECTION.md). */
export const TILT = 80;
/** The middle of a monster's body over the ground it stands on: that is where the mouse means it. */
export const MONSTER_MIDDLE = 0.28;
/** How high a mortar shell climbs. */
export const SHELL_PEAK = 5.5;
/**
 * Corner track pods: `len` along the way the machine drives, `wid` across it; `side` and `end` = how much shows past
 * the hull's side and past its front or back edge; `top` = the top of the plates, just under the deck.
 */
export const POD = { len: 3.4, wid: 1.5, side: 0.5, end: 0.4, top: -0.03 };
