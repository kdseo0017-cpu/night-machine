// The letters of the tile maps. Shared by the stage (which writes maps) and the view (which draws them).
//
//   ' ' outside        '#' wall            'T' basic turret on a wall   'M' mortar on a wall
//   'D' door           '.' floor           's' firing step              'G' generator (3x3)
//   'L' lever          'R' gun rack (1x4)  'b' bed   't' table   'k' stove   'w' workbench
//   'f' planter        'm' medical bed     'r' research desk     'x' shelf / crate
//   '%' wall knocked down to rubble (a breach)

const WALLISH = new Set(['#', 'T', 'M']);

export const tileAt = (rows, x, y) => (y < 0 || y >= rows.length || x < 0 || x >= rows[y].length ? ' ' : rows[y][x]);
export const isWallChar = (c) => WALLISH.has(c);
export const isWall = (rows, x, y) => WALLISH.has(tileAt(rows, x, y));
export const isDoor = (rows, x, y) => tileAt(rows, x, y) === 'D';
export const isDeck = (rows, x, y) => tileAt(rows, x, y) !== ' ';
/** Walkable inside tile (floor, step, furniture tile, door, rubble). */
export const isInside = (rows, x, y) => {
  const c = tileAt(rows, x, y);
  return c !== ' ' && !WALLISH.has(c);
};
