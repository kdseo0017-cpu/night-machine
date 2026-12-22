// Sizes shared by the kit and its stage. One tile = 1 unit; the deck floor is at height 0.
export const WALL_H = 1.0;
export const GROUND_Y = -0.32; // the waste lies below the deck
/** Corner track pods: length along the travel direction, width, how much shows past the hull's side and end, height of the plates. */
export const POD = { len: 3.4, wid: 1.5, side: 0.5, end: 0.4, top: -0.03 };
export const STEP_H = 0.42; // firing step: lifts an otter's gun over the wall
export const DOOR_H = 0.82;
export const RUBBLE_H = 0.16;

/** The picture is composed for a frame of 53.33 x 30 tiles: 36 pixels per tile on a 1920 x 1080 screen. */
export const FRAME_W = 1920 / 36, FRAME_H = 1080 / 36;
