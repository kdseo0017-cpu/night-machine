/**
 * Pure per-tile queries on the base grid. They read only the map and the building records (properties,
 * never ids) and never change anything. See ./types for the rules and Claude's readings.
 */
import type { GameConfig } from '../../config';
import type { MapState, PathMode, TileIndex } from './types';

/** Number of tiles: width * height. */
export function tileCount(map: MapState): number {
  void map;
  throw new Error('not implemented');
}

/** Row-major index `y * width + x`. No bounds check. */
export function toIndex(map: MapState, x: number, y: number): TileIndex {
  void map;
  void x;
  void y;
  throw new Error('not implemented');
}

/** True iff `tile` is an integer in [0, width * height). */
export function inBounds(map: MapState, tile: TileIndex): boolean {
  void map;
  void tile;
  throw new Error('not implemented');
}

/** True iff the tile is in bounds and buildable (`map.buildable[tile] === 1`). */
export function isBuildable(map: MapState, tile: TileIndex): boolean {
  void map;
  void tile;
  throw new Error('not implemented');
}

/**
 * Can a mover of this mode NOT enter the tile? True when, in this order:
 * 1. the tile is out of bounds;
 * 2. the tile is not buildable (off the machine);
 * 3. an intact building on it (base or mount) has `blocksMove`;
 * 4. mode is 'auto' and an intact building on it is a door that is locked (open or closed).
 * Otherwise false. Wrecked buildings never block.
 */
export function blocksMove(map: MapState, config: GameConfig, tile: TileIndex, mode: PathMode): boolean {
  void map;
  void config;
  void tile;
  void mode;
  throw new Error('not implemented');
}

/**
 * Does the tile block sight? True iff it is in bounds and an intact building on it has `blocksSight` and is
 * not an open door. Out-of-bounds and unbuilt tiles: false. Wrecked buildings never block.
 */
export function blocksSight(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  void map;
  void config;
  void tile;
  throw new Error('not implemented');
}

/** True iff the tile is in bounds and holds an intact building whose def has `roomBoundary`. */
export function isRoomBoundary(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  void map;
  void config;
  void tile;
  throw new Error('not implemented');
}

/**
 * True iff the tile is in bounds, not a room boundary, and either not buildable or on the frame border
 * (x = 0, y = 0, x = width - 1 or y = height - 1). Rooms are what these tiles cannot reach.
 */
export function isOutsideSeed(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  void map;
  void config;
  void tile;
  throw new Error('not implemented');
}
