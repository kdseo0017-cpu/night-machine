// Placement preview for a basic turret: range tiles, hidden tiles, and the green/red footprint.
import { lin } from './prim.js';
import { WALL_H } from './base.js';
import { turret } from './actors.js';
import { GROUND_Y } from './ground.js';

/** Can a turret in tile (tx,ty) see tile (x,y)? Walls and closed doors block; its own tile never does. */
function sees(map, tx, ty, x, y) {
  const blocks = (ix, iy) => !(ix === tx && iy === ty) && (map.isWall(ix, iy) || map.isDoor(ix, iy));
  if (blocks(x, y)) return false;
  // "A turret sees out from anywhere in its own tile": try several start points inside the tile.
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

export function placementPreview(ctx, map, [tx, ty], range, ground) {
  const canBuild = map.isWall(tx, ty);
  const inRange = (x, y) => Math.hypot(x - tx, y - ty) <= range;
  const vis = new Set(), hid = [];
  const R = Math.ceil(range);
  for (let y = ty - R; y <= ty + R; y++) for (let x = tx - R; x <= tx + R; x++) {
    if (!inRange(x, y) || (x === tx && y === ty)) continue;
    if (map.isWall(x, y)) continue;
    if (sees(map, tx, ty, x, y)) vis.add(`${x},${y}`);
    else hid.push([x, y]);
  }
  const isVis = (x, y) => vis.has(`${x},${y}`);
  // Distance of each visible tile from the edge of the painted area, for the inward fade.
  const depth = new Map();
  let frontier = [];
  for (const k of vis) {
    const [x, y] = k.split(',').map(Number);
    if (!isVis(x + 1, y) || !isVis(x - 1, y) || !isVis(x, y + 1) || !isVis(x, y - 1)) { depth.set(k, 0); frontier.push([x, y]); }
  }
  while (frontier.length) {
    const next = [];
    for (const [x, y] of frontier) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${x + dx},${y + dy}`;
      if (vis.has(k) && !depth.has(k)) { depth.set(k, depth.get(`${x},${y}`) + 1); next.push([x + dx, y + dy]); }
    }
    frontier = next;
  }
  const inside = (x, y) => map.at(x, y) !== ' ';
  const onTrack = (x, y) => map.tracks.some((t) => x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1);
  const yOf = (x, y) => (inside(x, y) ? 0.06 : onTrack(x, y) ? 0.36 : Math.max(ground.height(x + 0.5, y + 0.5), GROUND_Y) + 0.2);
  const white = lin('#ffffff');
  for (const k of vis) {
    const [x, y] = k.split(',').map(Number);
    const d = depth.get(k) ?? 3;
    const a = [0.11, 0.055, 0.025, 0.008][Math.min(d, 3)];
    const Y = yOf(x, y);
    ctx.quad('overlay', [...white, a], 1, 1, x + 0.5, Y, y + 0.5, 0);
    // crisp white line on every side that is the edge of the painted area
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (isVis(x + dx, y + dy)) continue;
      ctx.quad('overlay', [...white, 0.42], dx ? 0.06 : 1.06, dy ? 0.06 : 1.06, x + 0.5 + dx * 0.5, Y + 0.01, y + 0.5 + dy * 0.5, 0);
    }
  }
  for (const [x, y] of hid) ctx.quad('hatch', [...white, 0.085], 1, 1, x + 0.5, yOf(x, y), y + 0.5, 0);
  // Footprint under the turret: green = can build, red = cannot.
  const col = canBuild ? lin('#35e36a', 1.6) : lin('#ff3528', 1.6);
  const fy = canBuild ? WALL_H + 0.03 : 0.07;
  ctx.quad('overlay', [...col, 0.6], 1.0, 1.0, tx + 0.5, fy, ty + 0.5, 0);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.quad('overlay', [...col, 1], dx ? 0.08 : 1.08, dy ? 0.08 : 1.08, tx + 0.5 + dx * 0.5, fy + 0.01, ty + 0.5 + dy * 0.5, 0);
  // The turret being carried: drawn on its wall, or hovering over the floor tile it cannot take.
  if (canBuild) turret(ctx, tx, ty, Math.PI / 2, false);
  else {
    ctx.place(0, -WALL_H + 0.1, 0, 0, () => turret(ctx, tx, ty, Math.PI / 2, false));
  }
}
