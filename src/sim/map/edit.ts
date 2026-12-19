/**
 * The only way to change `MapState`. Each function validates first and changes nothing when it rejects.
 *
 * Bookkeeping on every successful edit (`markChanged`):
 * - `map.rev += 1`.
 * - If `derived` is given and `derived.rev` equalled the old `map.rev`, push the changed tile(s) onto
 *   `derived.pending` and set `derived.rev = map.rev` (the next read applies a partial update). Otherwise
 *   leave `derived` as is: its rev no longer matches, so the next read rebuilds it in full.
 *
 * Rejection reasons are checked in the order listed; the first that applies is returned. A tile argument
 * that is not an integer in [0, width * height) is `outOfBounds`.
 */
import type { GameConfig } from '../../config';
import type { BuildingLayer, EditResult, MapDerived, MapState, TileIndex } from './types';

/** A 0 x 0 map with nothing on it and rev 0 (the starting state until a starting layout is decided). */
export function emptyMap(): MapState {
  return { width: 0, height: 0, buildable: [], base: {}, mount: {}, rev: 0 };
}

/**
 * Replace the map in place with an empty width x height grid whose buildable tiles are exactly `buildable`
 * (duplicates allowed). Clears every building. `rev += 1` (derived data is then rebuilt in full).
 * Rejects: `badSize` (width or height not a positive integer), `outOfBounds` (an entry of `buildable`).
 */
export function resetMap(map: MapState, width: number, height: number, buildable: readonly TileIndex[]): EditResult {
  void map;
  void width;
  void height;
  void buildable;
  throw new Error('not implemented');
}

/**
 * Set `buildable` to 1 (`on`) or 0 for every listed tile (duplicates allowed). All or nothing.
 * Rejects: `outOfBounds` (any tile), `occupied` (`on` is false and a listed tile holds a base building).
 */
export function setBuildable(map: MapState, derived: MapDerived | null, tiles: readonly TileIndex[], on: boolean): EditResult {
  void map;
  void derived;
  void tiles;
  void on;
  throw new Error('not implemented');
}

/**
 * Place an intact building of `def` on `tile`, in the layer its record names. A door starts closed and
 * unlocked (`door: { open: false, locked: false }`); any other building gets `door: null`.
 * Rejects: `outOfBounds`, `unknownDef` (no such record), `notBuildable`; then
 * - base: `occupied` (the tile already has a base building);
 * - mount: `noMountBase` (no base building, or its def is not `mountable`), `baseWrecked` (the base is
 *   wrecked), `occupied` (the tile already has a mount).
 */
export function placeBuilding(
  map: MapState,
  config: GameConfig,
  derived: MapDerived | null,
  tile: TileIndex,
  def: string,
): EditResult {
  void map;
  void config;
  void derived;
  void tile;
  void def;
  throw new Error('not implemented');
}

/**
 * Remove the building in `layer` from `tile`.
 * Rejects: `outOfBounds`, `empty` (nothing in that layer), `mountAttached` (removing a base that still has
 * a mount: director decision 2026-12-19, a turret must be detached before its wall is demolished).
 */
export function removeBuilding(map: MapState, derived: MapDerived | null, tile: TileIndex, layer: BuildingLayer): EditResult {
  void map;
  void derived;
  void tile;
  void layer;
  throw new Error('not implemented');
}

/**
 * Wreck the base building of `tile`; a mount on it is wrecked too (director decision 2026-12-19: when a
 * wall falls, the turret on it drops and is wrecked in place). Door state is kept as is.
 * Rejects: `outOfBounds`, `empty` (no base building), `alreadyWrecked` (the base is wrecked).
 */
export function wreckTile(map: MapState, derived: MapDerived | null, tile: TileIndex): EditResult {
  void map;
  void derived;
  void tile;
  throw new Error('not implemented');
}

/**
 * Repair one step on `tile`: the base if it is wrecked, otherwise the mount (director decision 2026-12-19:
 * repairing a turret queues the wall under it first). Door state comes back as it was.
 * Rejects: `outOfBounds`, `empty` (no base building), `notWrecked` (neither base nor mount is wrecked).
 */
export function repairTile(map: MapState, derived: MapDerived | null, tile: TileIndex): EditResult {
  void map;
  void derived;
  void tile;
  throw new Error('not implemented');
}

/**
 * Lock or unlock the door on `tile` (setting the current value again is a successful edit).
 * Rejects: `outOfBounds`, `noDoor` (no base building, or it has no door state), `wrecked` (the door is
 * wrecked and has no function).
 */
export function setDoorLocked(map: MapState, derived: MapDerived | null, tile: TileIndex, locked: boolean): EditResult {
  void map;
  void derived;
  void tile;
  void locked;
  throw new Error('not implemented');
}

/** Open or close the door on `tile`. Same rejections as setDoorLocked. */
export function setDoorOpen(map: MapState, derived: MapDerived | null, tile: TileIndex, open: boolean): EditResult {
  void map;
  void derived;
  void tile;
  void open;
  throw new Error('not implemented');
}
