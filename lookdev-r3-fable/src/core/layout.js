// Heights of the world, shared by the stage (where things stand) and the view (what gets built).
// One tile = 1 unit; the deck floor is at height 0.
import { tileAt } from './tiles.js';

export const WALL_H = 1.0;
export const GROUND_Y = -0.32; // the waste lies below the deck
export const TRACK_TOP = -0.06; // top of the track treads (monsters stand on them to reach the wall)
export const STEP_H = 0.42; // firing step: lifts an otter's gun over the wall
export const DOOR_H = 0.82;
export const RUBBLE_H = 0.16;

/** Height of the surface something stands on at tile position (x, y). */
export function standHeight(map, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y);
  const c = tileAt(map.rows, tx, ty);
  if (c === 's') return STEP_H;
  if (c === '%') return RUBBLE_H;
  if (c !== ' ') return 0;
  for (const t of map.tracks) if (x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1) return TRACK_TOP;
  return GROUND_Y;
}
