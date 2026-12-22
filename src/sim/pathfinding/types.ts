/**
 * 8-direction pathfinding contract (headless).
 *
 * Ported from the old Pocket Rim repository (`src/sim/pathfinding/`, rules PTH-01~05 and PTH-07 of its
 * `docs/spec/map.md` §11; health grade A, "port as is" in docs/heritage/EXTRACTION_MAP.md §4-3).
 * Diagonal steps were added on 2026-12-22 with monster movement (director decision 2026-12-20, "walking
 * directions, otter gun ammo, darkness"). Not ported: one-way moves (PTH-09), strongly connected regions and
 * the region graph (PTH-10/11). Monsters use their own flow field (src/sim/battle/field.ts).
 *
 * The grid is a minimal derived snapshot: it knows nothing about walls, doors, otters or monsters. Each
 * kind of mover gets its own grid (see src/sim/map). All functions are pure and deterministic and never
 * change the grid.
 *
 * Rules (old ids kept for traceability):
 * - PTH-01 neighbour order: up (y-1), left (x-1), right (x+1), down (y+1), then up-left, up-right, down-left,
 *   down-right. A diagonal step needs both side tiles passable.
 * - PTH-02 cost: entering tile t costs `moveCost[t]` (> 0) x STRAIGHT_STEP, or x DIAGONAL_STEP diagonally.
 *   The start tile is not charged and may be impassable. An impassable tile is never entered.
 * - PTH-03 optimal A* with fixed ties: h = (open-ground walking cost to the nearest valid goal) x (cheapest
 *   moveCost over passable tiles). The open list pops by f ascending, then h ascending, then tile index
 *   ascending. A discovered tile's parent changes only when its g strictly decreases. When the grid
 *   carries `minMoveCost`, that value is the heuristic scale and the grid is not rescanned.
 * - PTH-04 path format: the tiles after the start up to and including the goal. [] when start === goal,
 *   when the goal is out of range or impassable, or when it cannot be reached.
 * - PTH-05 several goals: the cheapest reachable goal (ties by the PTH-03 pop order). Out-of-range and
 *   impassable goals are ignored. [] when the start is one of the goals or no goal is reachable.
 * - PTH-07 pure: the grid is never changed; same input, same output; plain arrays and typed arrays give
 *   the same results.
 */

/** Row-major tile index: `y * width + x`. */
export type TileIndex = number;

/** Walking cost of one straight step (director 2026-12-20: whole numbers, so replays stay exact). */
export const STRAIGHT_STEP = 10;
/** Walking cost of one diagonal step. */
export const DIAGONAL_STEP = 14;

export interface PathGrid {
  readonly width: number;
  readonly height: number;
  /** Truthy (true / 1) = passable, falsy = never entered (the start tile may be impassable). */
  readonly passable: ArrayLike<boolean | number>;
  /** Cost factor of ENTERING tile i (> 0), times the step's own cost. Ignored for impassable tiles. */
  readonly moveCost: ArrayLike<number>;
  /**
   * The cheapest moveCost over passable tiles, precomputed by the grid's owner. When present it must equal
   * `min(moveCost[i] for passable i)` exactly, so paths never change; the search then skips the full-grid
   * scan. Absent => computed per call.
   */
  readonly minMoveCost?: number;
}
