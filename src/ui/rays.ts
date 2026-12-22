/** Light rays over the tile grid. For the picture only: the rules use src/sim/battle/sight.ts. */

export interface Grid {
  width: number;
  height: number;
  /** 1 = the tile stops light. */
  blocks: Uint8Array;
}

/** How far a ray from (x, y) lights, in tiles: to the far side of the first tile that stops it. `free` is a tile that never stops it (the lamp's own).
 * `depth`: how far it also runs along a row of blocking tiles, so that a lamp lights the wall it hangs on evenly. */
export function castRay(grid: Grid, x: number, y: number, dx: number, dy: number, max: number, free = -1, depth = 0): number {
  let tx = Math.floor(x);
  let ty = Math.floor(y);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const perX = dx === 0 ? Infinity : Math.abs(1 / dx);
  const perY = dy === 0 ? Infinity : Math.abs(1 / dy);
  let nextX = dx === 0 ? Infinity : (dx > 0 ? tx + 1 - x : x - tx) * perX;
  let nextY = dy === 0 ? Infinity : (dy > 0 ? ty + 1 - y : y - ty) * perY;
  let struck = -1;
  for (;;) {
    let at: number;
    if (nextX < nextY) {
      at = nextX;
      nextX += perX;
      tx += stepX;
    } else {
      at = nextY;
      nextY += perY;
      ty += stepY;
    }
    if (at >= max) return max;
    if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) return at;
    const tile = ty * grid.width + tx;
    // The light covers the tile it strikes, so that a wall or a rock shows itself, and ends behind it.
    if (tile !== free && grid.blocks[tile] === 1) {
      if (struck < 0) struck = at;
      if (depth === 0) return Math.min(max, nextX, nextY);
      if (Math.min(nextX, nextY) - struck >= depth) return Math.min(max, struck + depth);
    } else if (struck >= 0) return at;
  }
}

/** The outline a lamp at (x, y) lights: x, y pairs, the lamp first. Angles in radians. */
export function lightFan(grid: Grid, x: number, y: number, from: number, to: number, max: number, rays: number, free = -1, depth = 0): Float32Array {
  const out = new Float32Array(2 * (rays + 2));
  out[0] = x;
  out[1] = y;
  for (let i = 0; i <= rays; i++) {
    const a = from + ((to - from) * i) / rays;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const far = castRay(grid, x, y, dx, dy, max, free, depth);
    out[2 * i + 2] = x + dx * far;
    out[2 * i + 3] = y + dy * far;
  }
  return out;
}

/** The outline of a lamp that shines all around. */
export function lightRound(grid: Grid, x: number, y: number, max: number, rays: number, free = -1, depth = 0): Float32Array {
  return lightFan(grid, x, y, 0, 2 * Math.PI, max, rays, free, depth);
}
