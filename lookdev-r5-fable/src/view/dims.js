// Sizes used by the view. Heights come from the shared layout, so the stage and the view agree.
import { WALL_H, GROUND_Y } from '../core/layout.js';

export { WALL_H, GROUND_Y, POD, STEP_H, DOOR_H, RUBBLE_H } from '../core/layout.js';

/** The picture is composed for a frame of 53.33 x 30 tiles: 36 pixels per tile on a 1920 x 1080 screen. */
export const FRAME_W = 1920 / 36, FRAME_H = 1080 / 36;

/** How high the mortar shell climbs. */
export const SHELL_PEAK = 5.5;
/**
 * Where the shell is at share u (0..1) of its flight. A straight-down camera cannot show height, so the DRAWN
 * shell and arc are also shifted up the screen by `lift` tiles per tile of height (0 = the true position).
 */
export function shellPos(out, sh, u, lift) {
  const h0 = WALL_H + 0.75, arc = 4 * SHELL_PEAK * u * (1 - u);
  out[0] = sh.x0 + (sh.x1 - sh.x0) * u;
  out[1] = h0 + (GROUND_Y - h0) * u + arc;
  out[2] = sh.y0 + (sh.y1 - sh.y0) * u - arc * lift; // only the arc is shifted, so the path starts at the muzzle
  return out;
}

/**
 * The cut light strip at a breach spits sparks now and then. Fills out = [age of the running burst, which broken wall
 * end (-1 / +1), strength 0.6..1] and returns false between bursts. Shared by the sparks (fx) and their light (lights).
 */
export const SPARK_TIME = 0.5;
export function breachSpark(out, time, e) {
  const period = 1.4, u = time / period + 0.5 + e * 0.37, n = Math.floor(u), age = (u - n) * period;
  if (age >= SPARK_TIME) return false;
  const h = Math.abs(Math.sin(n * 12.9898 + e * 78.233) * 43758.5453) % 1;
  out[0] = age; out[1] = h < 0.5 ? -1 : 1; out[2] = 0.6 + 0.4 * ((h * 7) % 1);
  return true;
}
