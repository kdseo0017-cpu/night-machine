// Heights of the world, shared by the stage (where things stand) and the view (what gets built).
// One tile = 1 unit; the deck floor is at height 0.
import { tileAt } from './tiles.js';

export const WALL_H = 1.0;
export const GROUND_Y = -0.32; // the waste lies below the deck
// Corner track pods (round 5) [test values]: one chunky track unit under every convex corner of the hull's outline.
// len: along the travel direction; wid: across it; side / end: how much shows past the hull's side and past its
// front or back edge; top: the top of the plates (just under the deck, so nothing of a pod stands on the deck).
export const POD = { len: 3.4, wid: 1.5, side: 0.5, end: 0.4, top: -0.03 };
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
  // the part of a pod that shows past the hull: monsters climb on it to reach the wall
  for (const p of map.pods) if (Math.abs(x - p.cx) < POD.wid / 2 + 0.3 && Math.abs(y - p.cy) < POD.len / 2 + 0.2) return POD.top;
  return GROUND_Y;
}

/**
 * A pod for the convex corner (x, y) of the outline; (sx, sy) points away from the hull. (cx, cy) is the pod's
 * centre: the point it swivels about. With the machine driving "up" the pod lies along y.
 */
export const podAt = (x, y, sx, sy) => ({ x, y, sx, sy, cx: x + sx * (POD.side - POD.wid / 2), cy: y + sy * (POD.end - POD.len / 2) });
