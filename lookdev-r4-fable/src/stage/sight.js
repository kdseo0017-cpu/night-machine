// What a turret would see from a tile: the stage's stand-in for the game's sight rule.
import { isWall, isDoor } from '../core/tiles.js';

/** Can a turret in tile (tx, ty) see tile (x, y)? Walls and closed doors block; its own tile never does. */
export function sees(rows, tx, ty, x, y) {
  const blocks = (ix, iy) => !(ix === tx && iy === ty) && (isWall(rows, ix, iy) || isDoor(rows, ix, iy));
  if (blocks(x, y)) return false;
  // "a turret sees out from anywhere in its own tile": try several start points inside the tile
  const starts = [[0.5, 0.5], [0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]];
  for (const [ox, oy] of starts) {
    const ax = tx + ox, ay = ty + oy, bx = x + 0.5, by = y + 0.5;
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 8);
    let ok = true;
    for (let i = 1; i < n && ok; i++) {
      const px = ax + ((bx - ax) * i) / n, py = ay + ((by - ay) * i) / n;
      if (blocks(Math.floor(px), Math.floor(py))) ok = false;
    }
    if (ok) return true;
  }
  return false;
}

/** Placement preview for a basic turret at (tx, ty): which tiles in range it sees and which are hidden. */
export function placementPreview(map, tx, ty, range) {
  const visible = [], hidden = [];
  const R = Math.ceil(range);
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
    if (Math.hypot(x - tx, y - ty) > range || (x === tx && y === ty)) continue;
    if (isWall(map.rows, x, y)) continue;
    if (sees(map.rows, tx, ty, x, y)) visible.push([x, y]);
    else hidden.push([x, y]);
  }
  // turrets go on wall tiles only
  return { x: tx, y: ty, ok: isWall(map.rows, tx, ty), visible, hidden };
}
