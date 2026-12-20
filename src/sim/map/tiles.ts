/**
 * Pure per-tile queries on the base grid. They read only the map and the building records (properties,
 * never ids) and never change anything. See ./types for the rules, the director's answers and Claude's readings.
 */
import type { BuildingDef, GameConfig } from '../../config';
import type { Building, MapState, PathMode, TileIndex } from './types';

/** Number of tiles: width * height. */
export function tileCount(map: MapState): number {
  return map.width * map.height;
}

/** Row-major index `y * width + x`. No bounds check. */
export function toIndex(map: MapState, x: number, y: number): TileIndex {
  return y * map.width + x;
}

/** True iff `tile` is an integer in [0, width * height). */
export function inBounds(map: MapState, tile: TileIndex): boolean {
  return Number.isInteger(tile) && tile >= 0 && tile < map.width * map.height;
}

/** True iff the tile is in bounds and buildable (`map.buildable[tile] === 1`). */
export function isBuildable(map: MapState, tile: TileIndex): boolean {
  return inBounds(map, tile) && map.buildable[tile] === 1;
}

/** Calls `visit` for each intact building on the tile (base, then mount) with a known record; stops on true. */
function someIntact(
  map: MapState,
  config: GameConfig,
  tile: TileIndex,
  visit: (b: Building, def: BuildingDef) => boolean,
): boolean {
  const key = String(tile);
  const base = map.base[key];
  if (base !== undefined && !base.wrecked) {
    const def = config.buildings[base.def];
    if (def !== undefined && visit(base, def)) return true;
  }
  const mount = map.mount[key];
  if (mount !== undefined && !mount.wrecked) {
    const def = config.buildings[mount.def];
    if (def !== undefined && visit(mount, def)) return true;
  }
  return false;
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
  if (!inBounds(map, tile)) return true;
  if (map.buildable[tile] !== 1) return true;
  return someIntact(
    map,
    config,
    tile,
    (b, def) => def.blocksMove || (mode === 'auto' && b.door !== null && b.door.locked),
  );
}

/**
 * Does the tile block sight? True iff it is in bounds and an intact building on it has `blocksSight` and is
 * not an open door. Out-of-bounds and unbuilt tiles: false. Wrecked buildings never block.
 */
export function blocksSight(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inBounds(map, tile)) return false;
  return someIntact(map, config, tile, (b, def) => def.blocksSight && !(b.door !== null && b.door.open));
}

/** True iff the tile is in bounds and holds an intact building whose def has `roomBoundary`. */
export function isRoomBoundary(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inBounds(map, tile)) return false;
  return someIntact(map, config, tile, (_b, def) => def.roomBoundary);
}

/**
 * True iff the tile is in bounds, not a room boundary, and either not buildable or on the frame border
 * (x = 0, y = 0, x = width - 1 or y = height - 1). Rooms are what these tiles cannot reach.
 */
export function isOutsideSeed(map: MapState, config: GameConfig, tile: TileIndex): boolean {
  if (!inBounds(map, tile) || isRoomBoundary(map, config, tile)) return false;
  if (map.buildable[tile] !== 1) return true;
  const x = tile % map.width;
  const y = (tile - x) / map.width;
  return x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
}
