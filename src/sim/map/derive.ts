/**
 * Derived data of the base grid: path grids per mode and room labels (see `MapDerived` in ./types for the
 * exact definitions). Never saved or hashed. Every read goes through `refreshMapDerived` first.
 *
 * Full rebuild (`buildMapDerived`), deterministic and O(width * height):
 * 1. `buildable` = copy of map.buildable; `moveCost` = MOVE_COST everywhere;
 *    `passableAuto[t]` / `passableOrdered[t]` = blocksMove(t, mode) ? 0 : 1.
 * 2. Rooms: mark boundary tiles (isRoomBoundary) ROOM_BOUNDARY; flood ROOM_OUTSIDE from every outside seed
 *    (isOutsideSeed) through 4-neighbour non-boundary tiles; then scan tiles in ascending index order and
 *    flood each unlabelled non-boundary tile's component with its own index (the first tile met in
 *    ascending order is the component's smallest index, which is the room key).
 *
 * Partial update (inside `refreshMapDerived` when `derived.rev === map.rev` and the size is unchanged),
 * for the set C of pending tiles. Must give exactly the arrays a full rebuild would give.
 * a. Path grids: recompute `passableAuto` / `passableOrdered` for every tile in C.
 * b. Rooms: let C' = the tiles of C whose room-boundary status or outside-seed status changed (old boundary
 *    = `roomOf[t] === ROOM_BOUNDARY`; old seed = not old boundary and (`derived.buildable[t] === 0` or on the
 *    frame border); new statuses from isRoomBoundary / isOutsideSeed). If C' is empty, rooms are unchanged.
 * c. Gather the work set W: every tile of C', every non-boundary 4-neighbour of a tile of C' that is labelled
 *    ROOM_OUTSIDE, and every tile of each old room (key >= 0) found on a tile of C' or on a 4-neighbour of
 *    one (collect a room by flooding over tiles that carry its key).
 * d. "Trusted outside": old ROOM_OUTSIDE labels outside W can be trusted only if no tile of C' became a
 *    boundary and no tile of C' stopped being a seed (those are the only changes that can cut a region off
 *    from the outside).
 * e. Clear the labels of W; label tiles of C' that are now boundaries ROOM_BOUNDARY.
 * f. For each tile of W, in ascending order, that is still unlabelled: flood its component over non-boundary
 *    tiles. The component is outside if the flood meets an outside seed, a tile labelled ROOM_OUTSIDE during
 *    this update, or (only when trusted) an old ROOM_OUTSIDE tile outside W. When untrusted, the flood walks
 *    through old ROOM_OUTSIDE tiles outside W like any other tile. An outside component is labelled
 *    ROOM_OUTSIDE (the flood may stop early once it knows: unvisited tiles of W are found again later and
 *    meet the tiles just labelled). A component whose flood ends without reaching the outside is a room: every
 *    tile it visited (including old ROOM_OUTSIDE tiles of a new pocket) gets key = its smallest tile index.
 * g. Copy the new buildable values of the tiles of C into `derived.buildable`.
 */
import type { GameConfig } from '../../config';
import type { PathGrid } from '../pathfinding/types';
import type { MapDerived, MapState, PathMode, TileIndex } from './types';

/** Builds the derived data from scratch. `rev` = map.rev, `pending` = []. Reads only the map. */
export function buildMapDerived(map: MapState, config: GameConfig): MapDerived {
  void map;
  void config;
  throw new Error('not implemented');
}

/**
 * Brings `derived` up to date with `map`, in place (the object stays the same; its fields may be replaced):
 * - if `derived.rev !== map.rev` or the size differs: full rebuild into it;
 * - otherwise, if `pending` is not empty: partial update for those tiles (see the file header);
 * then `pending` is empty and `derived.rev === map.rev`.
 */
export function refreshMapDerived(map: MapState, config: GameConfig, derived: MapDerived): void {
  void map;
  void config;
  void derived;
  throw new Error('not implemented');
}

/**
 * Refreshes, then returns a path grid for `mode`: `passable` = passableAuto or passableOrdered, `moveCost`,
 * and `minMoveCost` = MOVE_COST. The arrays are the derived arrays themselves: do not change them, and do
 * not keep the grid across edits.
 */
export function navGrid(map: MapState, config: GameConfig, derived: MapDerived, mode: PathMode): PathGrid {
  void map;
  void config;
  void derived;
  void mode;
  throw new Error('not implemented');
}

/** Refreshes, then returns `derived.roomOf` (read only). */
export function roomLabels(map: MapState, config: GameConfig, derived: MapDerived): Int32Array {
  void map;
  void config;
  void derived;
  throw new Error('not implemented');
}

/** Refreshes, then: is the tile enclosed (indoors), i.e. `roomOf[tile] >= 0`? Out of bounds: false. */
export function isEnclosed(map: MapState, config: GameConfig, derived: MapDerived, tile: TileIndex): boolean {
  void map;
  void config;
  void derived;
  void tile;
  throw new Error('not implemented');
}
