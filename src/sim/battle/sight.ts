/**
 * Sight between two tiles (director 2026-12-22): lines run from five points of the shooter's tile, its centre
 * and its four corners, to the centre of the target's tile; one clear line is enough. Blocking tiles block
 * completely, and two that touch only at their corners leave no gap. The shooter's own tile never blocks it
 * (a turret stands on top of its wall), and whoever stands on a blocking tile looks out over the corner between its two
 * neighbours, so that a turret on a corner sees into the base as well (director 2026-12-25). There is no distance limit.
 * Whoever takes several tiles looks from the centre and the corners of all of them together.
 *
 * Exact whole-number arithmetic: coordinates are doubled, so tile centres are even and corners odd, and every
 * machine agrees on lines that only graze a corner.
 */

/** Does the tile (x, y) block sight? */
export type SightBlocks = (x: number, y: number) => boolean;

const CORNERS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

/** Slack for the float estimate of which rows a line crosses; every candidate is then tested exactly. */
const SLACK = 1e-6;

/** Is the line from (px, py) to (qx, qy), doubled coordinates, clear? (qx, qy) is a tile centre. */
function lineClear(blocks: SightBlocks, px: number, py: number, qx: number, qy: number): boolean {
  const dx = qx - px;
  const dy = qy - py;
  const minX = Math.min(px, qx);
  const maxX = Math.max(px, qx);
  const minY = Math.min(py, qy);
  const maxY = Math.max(py, qy);
  for (let cx = Math.ceil((minX - 1) / 2); cx <= Math.floor((maxX + 1) / 2); cx++) {
    // The rows the line crosses inside this column.
    let y0 = minY;
    let y1 = maxY;
    if (dx !== 0) {
      const ya = py + ((Math.max(minX, 2 * cx - 1) - px) * dy) / dx;
      const yb = py + ((Math.min(maxX, 2 * cx + 1) - px) * dy) / dx;
      y0 = Math.min(ya, yb);
      y1 = Math.max(ya, yb);
    }
    for (let cy = Math.ceil((y0 - 1) / 2 - SLACK); cy <= Math.floor((y1 + 1) / 2 + SLACK); cy++) {
      if (!blocks(cx, cy)) continue;
      const left = 2 * cx - 1;
      const top = 2 * cy - 1;
      let low = 0;
      let high = 0;
      for (const [sx, sy] of CORNERS) {
        const vx = 2 * cx + sx;
        const vy = 2 * cy + sy;
        const side = (vx - px) * dy - (vy - py) * dx;
        if (side < low) low = side;
        if (side > high) high = side;
        // Grazing this corner: the tile diagonally across it closes the gap.
        if (side === 0) {
          const along = (vx - px) * dx + (vy - py) * dy;
          if (along > 0 && along < dx * dx + dy * dy && blocks(cx + sx, cy + sy)) return false;
        }
      }
      if (low < 0 && high > 0 && maxX > left && minX < left + 2 && maxY > top && minY < top + 2) return false;
    }
  }
  return true;
}

/**
 * Does someone on tile (sx, sy) see the tile (tx, ty)? `w` and `h` = the tiles it takes from there to the right and down.
 * `onTop` = it stands on a wall and not on the floor.
 */
export function seesTile(blocksAnywhere: SightBlocks, sx: number, sy: number, tx: number, ty: number, w = 1, h = 1, onTop = blocksAnywhere(sx, sy)): boolean {
  const own: SightBlocks = (x, y) => x >= sx && y >= sy && x < sx + w && y < sy + h;
  if (own(tx, ty)) return true;
  const blocks: SightBlocks = (x, y) => !own(x, y) && blocksAnywhere(x, y);
  const qx = 2 * tx;
  const qy = 2 * ty;
  if (lineClear(blocks, 2 * sx + w - 1, 2 * sy + h - 1, qx, qy)) return true;
  for (const [cx, cy] of CORNERS) {
    // The outermost tile of its own at this corner.
    const ox = cx < 0 ? sx : sx + w - 1;
    const oy = cy < 0 ? sy : sy + h - 1;
    const px = 2 * ox + cx;
    const py = 2 * oy + cy;
    // Leaving the corner point straight into the diagonal tile, between two blocking tiles: no gap there either, for whoever stands on the floor.
    if (!onTop && (qx - px) * cx > 0 && (qy - py) * cy > 0 && blocks(ox + cx, oy) && blocks(ox, oy + cy)) continue;
    if (lineClear(blocks, px, py, qx, qy)) return true;
  }
  return false;
}
