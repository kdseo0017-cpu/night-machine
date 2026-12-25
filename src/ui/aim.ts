/**
 * Aiming the shockwave launcher (docs/design/raids-screen.md, 3.4): which wall the mouse means, and whom the shock would
 * catch. The clock stands while the player aims; main.ts gives speed and pause back afterwards.
 */
import type { Board } from '../sim/battle/battle';
import { shockCatch, shockTiles, stepWalls } from '../sim/battle/shock';

export interface Aim {
  otter: number;
  /** The outer walls it can fire over from its step. */
  walls: readonly number[];
  /** The one the mouse means, or -1; the ground the shock would sweep, and the ids of the monsters on it. */
  wall: number;
  tiles: readonly number[];
  caught: readonly number[];
  /** Which way it is held. */
  angle: number;
}

/** The mouse means a wall when it is on it, or on the ground before it that its shock sweeps. */
export function aimOf(board: Board, otter: number, hover: number): Aim | null {
  const o = board.b.otters.find((x) => x.id === otter);
  if (!o) return null;
  const { width } = board.d;
  const from = o.y * width + o.x;
  const walls = stepWalls(board, o);
  // Before a corner two of them overlap: there the nearer wall counts.
  const far = (wall: number): number => Math.hypot((wall % width) - (hover % width), Math.floor(wall / width) - Math.floor(hover / width));
  const wall = walls.length === 0 || hover < 0 ? -1 : (walls.filter((w) => w === hover || shockTiles(board, from, w).includes(hover)).sort((p, q) => far(p) - far(q) || p - q)[0] ?? -1);
  const to = wall >= 0 ? wall : (walls[0] ?? from);
  return {
    otter,
    walls,
    wall,
    tiles: wall < 0 ? [] : shockTiles(board, from, wall),
    caught: wall < 0 ? [] : shockCatch(board, from, wall).map((m) => m.id),
    angle: Math.atan2(Math.floor(to / width) - o.y, (to % width) - o.x),
  };
}
