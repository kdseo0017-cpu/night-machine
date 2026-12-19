import type { PathGrid, TileIndex } from './types';

/** Least-cost 4-direction path to the cheapest of `goals` (PTH-01~05, see ./types). */
export function findPathToAny(grid: PathGrid, start: TileIndex, goals: readonly TileIndex[]): readonly TileIndex[] {
  void grid;
  void start;
  void goals;
  throw new Error('not implemented');
}

/** Least-cost 4-direction path to a single goal (PTH-01~04). Same result as findPathToAny with one goal. */
export function findPath(grid: PathGrid, start: TileIndex, goal: TileIndex): readonly TileIndex[] {
  return findPathToAny(grid, start, [goal]);
}
