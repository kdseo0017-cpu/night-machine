/**
 * Derived data of the base grid: path grids per mode and room labels (see `MapDerived` in ./types for the
 * exact definitions). Never saved or hashed. Every read goes through `refreshMapDerived` first.
 *
 * Full rebuild (`buildMapDerived`), deterministic and O(width * height):
 * 1. `buildable` = copy of map.buildable; `moveCost` = MOVE_COST everywhere;
 *    `passableAuto[t]` / `passableOrdered[t]` = blocksMove(t, mode) ? 0 : 1. Only tiles that something stands on are
 *    asked; of the others `buildable` says it all. The same goes for the boundaries below.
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
import { blocksMove, inBounds, isOutsideSeed, isRoomBoundary } from './tiles';
import type { MapDerived, MapState, PathMode, TileIndex } from './types';
import { MOVE_COST, ROOM_BOUNDARY, ROOM_OUTSIDE } from './types';

// Temporary roomOf values used only inside one call (never left behind).
/** Not labelled yet (cleared work-set tile, or a fresh array in the full rebuild). */
const UNSET = -3;
/** Queued by the flood in progress. */
const QUEUED = -4;
/** Labelled outside during this partial update (rewritten to ROOM_OUTSIDE at the end). */
const NEW_OUTSIDE = -5;

function onFrame(width: number, height: number, t: number): boolean {
  const x = t % width;
  const y = (t - x) / width;
  return x === 0 || y === 0 || x === width - 1 || y === height - 1;
}

/** Every tile with something on it, a wreck too; one with a turret comes twice. */
function builtTiles(map: MapState): TileIndex[] {
  return [map.base, map.mount].flatMap((layer) => Object.keys(layer).map(Number)).filter((t) => inBounds(map, t));
}

/** Room labels from scratch (step 2 of the full rebuild). `built` = `builtTiles`. */
function buildRooms(map: MapState, config: GameConfig, built: readonly TileIndex[]): Int32Array {
  const { width, height } = map;
  const n = width * height;
  const roomOf = new Int32Array(n).fill(UNSET);
  const queue = new Int32Array(n);
  let tail = 0;
  for (const t of built) if (isRoomBoundary(map, config, t)) roomOf[t] = ROOM_BOUNDARY;
  for (let t = 0; t < n; t++) {
    // A tile that is no boundary is a seed iff it is off the machine or on the frame.
    if (roomOf[t] === UNSET && (map.buildable[t] !== 1 || onFrame(width, height, t))) {
      roomOf[t] = ROOM_OUTSIDE;
      queue[tail++] = t;
    }
  }
  const flood = (label: number, head: number): void => {
    while (head < tail) {
      const t = queue[head++] as number;
      const x = t % width;
      if (t >= width && roomOf[t - width] === UNSET) {
        roomOf[t - width] = label;
        queue[tail++] = t - width;
      }
      if (x > 0 && roomOf[t - 1] === UNSET) {
        roomOf[t - 1] = label;
        queue[tail++] = t - 1;
      }
      if (x < width - 1 && roomOf[t + 1] === UNSET) {
        roomOf[t + 1] = label;
        queue[tail++] = t + 1;
      }
      if (t + width < n && roomOf[t + width] === UNSET) {
        roomOf[t + width] = label;
        queue[tail++] = t + width;
      }
    }
  };
  flood(ROOM_OUTSIDE, 0);
  for (let t = 0; t < n; t++) {
    if (roomOf[t] !== UNSET) continue;
    // Every tile is queued at most once over the whole rebuild, so the queue never overflows.
    const head = tail;
    roomOf[t] = t;
    queue[tail++] = t;
    flood(t, head);
  }
  return roomOf;
}

/** Builds the derived data from scratch. `rev` = map.rev, `pending` = []. Reads only the map. */
export function buildMapDerived(map: MapState, config: GameConfig): MapDerived {
  const n = map.width * map.height;
  const buildable = new Uint8Array(n);
  const passableAuto = new Uint8Array(n);
  const passableOrdered = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const on = map.buildable[t] === 1 ? 1 : 0;
    buildable[t] = on;
    passableAuto[t] = on;
    passableOrdered[t] = on;
  }
  const built = builtTiles(map);
  for (const t of built) {
    passableAuto[t] = blocksMove(map, config, t, 'auto') ? 0 : 1;
    passableOrdered[t] = blocksMove(map, config, t, 'ordered') ? 0 : 1;
  }
  return {
    rev: map.rev,
    pending: [],
    width: map.width,
    height: map.height,
    buildable,
    passableAuto,
    passableOrdered,
    moveCost: new Float32Array(n).fill(MOVE_COST),
    roomOf: buildRooms(map, config, built),
  };
}

/** Calls `visit` on each in-grid 4-neighbour of `t`. */
function forNeighbours(width: number, n: number, t: number, visit: (m: number) => void): void {
  const x = t % width;
  if (t >= width) visit(t - width);
  if (x > 0) visit(t - 1);
  if (x < width - 1) visit(t + 1);
  if (t + width < n) visit(t + width);
}

/** Partial update for the pending tiles (steps a-g of the file header). */
function partialUpdate(map: MapState, config: GameConfig, derived: MapDerived): void {
  const { width, height } = map;
  const n = width * height;
  const roomOf = derived.roomOf;

  // Unique pending tiles, ascending.
  const changed = Int32Array.from(derived.pending).sort();
  const tiles: number[] = [];
  for (let i = 0; i < changed.length; i++) {
    const t = changed[i] as number;
    if (i === 0 || t !== changed[i - 1]) tiles.push(t);
  }

  // a. Path grids.
  for (const t of tiles) {
    derived.passableAuto[t] = blocksMove(map, config, t, 'auto') ? 0 : 1;
    derived.passableOrdered[t] = blocksMove(map, config, t, 'ordered') ? 0 : 1;
  }

  // b. Tiles whose boundary or seed status changed.
  const cPrime: number[] = [];
  const nowBoundary: boolean[] = [];
  let trusted = true;
  for (const t of tiles) {
    const oldBoundary = roomOf[t] === ROOM_BOUNDARY;
    const oldSeed = !oldBoundary && (derived.buildable[t] === 0 || onFrame(width, height, t));
    const newBoundary = isRoomBoundary(map, config, t);
    const newSeed = isOutsideSeed(map, config, t);
    if (oldBoundary === newBoundary && oldSeed === newSeed) continue;
    cPrime.push(t);
    nowBoundary.push(newBoundary);
    // d. Only a new boundary or a lost seed can cut a region off from the outside.
    if ((newBoundary && !oldBoundary) || (oldSeed && !newSeed)) trusted = false;
  }

  if (cPrime.length > 0) {
    // c + e (clearing). Gather the work set W, clearing each tile to UNSET as it is gathered (which also
    // marks it as gathered). Old labels are read before they are cleared.
    const work: number[] = [];
    const roomStack: number[] = [];
    const gatherRoom = (start: number, key: number): void => {
      roomOf[start] = UNSET;
      work.push(start);
      roomStack.length = 0;
      roomStack.push(start);
      while (roomStack.length > 0) {
        const t = roomStack.pop() as number;
        forNeighbours(width, n, t, (m) => {
          if (roomOf[m] !== key) return;
          roomOf[m] = UNSET;
          work.push(m);
          roomStack.push(m);
        });
      }
    };
    const gather = (t: number): void => {
      const label = roomOf[t] as number;
      if (label === UNSET) return;
      if (label >= 0) {
        gatherRoom(t, label);
      } else {
        roomOf[t] = UNSET;
        work.push(t);
      }
    };
    for (const t of cPrime) gather(t);
    for (const t of cPrime) {
      forNeighbours(width, n, t, (m) => {
        const label = roomOf[m] as number;
        if (label === ROOM_OUTSIDE || label >= 0) gather(m);
      });
    }

    // e. Tiles of C' that are now boundaries.
    cPrime.forEach((t, i) => {
      if (nowBoundary[i]) roomOf[t] = ROOM_BOUNDARY;
    });

    // f. Flood each still-unlabelled tile of W, in ascending order.
    work.sort((p, q) => p - q);
    const newOutside: number[] = [];
    const queue: number[] = [];
    for (const s of work) {
      if (roomOf[s] !== UNSET) continue;
      queue.length = 0;
      queue.push(s);
      roomOf[s] = QUEUED;
      let outside = false;
      for (let head = 0; head < queue.length && !outside; head++) {
        const t = queue[head] as number;
        // A non-boundary tile is a seed iff it is off the machine or on the frame.
        if (map.buildable[t] !== 1 || onFrame(width, height, t)) {
          outside = true;
          break;
        }
        forNeighbours(width, n, t, (m) => {
          if (outside) return;
          const label = roomOf[m] as number;
          if (label === UNSET) {
            roomOf[m] = QUEUED;
            queue.push(m);
          } else if (label === NEW_OUTSIDE) {
            outside = true;
          } else if (label === ROOM_OUTSIDE) {
            if (trusted) {
              outside = true;
            } else {
              roomOf[m] = QUEUED;
              queue.push(m);
            }
          }
          // ROOM_BOUNDARY and QUEUED are skipped; old rooms outside W cannot be reached (they are closed
          // by boundaries that did not change).
        });
      }
      if (outside) {
        for (const t of queue) {
          roomOf[t] = NEW_OUTSIDE;
          newOutside.push(t);
        }
      } else {
        let key = s;
        for (const t of queue) if (t < key) key = t;
        for (const t of queue) roomOf[t] = key;
      }
    }
    for (const t of newOutside) roomOf[t] = ROOM_OUTSIDE;
  }

  // g. Remember the new buildable values.
  for (const t of tiles) derived.buildable[t] = map.buildable[t] === 1 ? 1 : 0;
}

/**
 * Brings `derived` up to date with `map`, in place (the object stays the same; its fields may be replaced):
 * - if `derived.rev !== map.rev` or the size differs: full rebuild into it;
 * - otherwise, if `pending` is not empty: partial update for those tiles (see the file header);
 * then `pending` is empty and `derived.rev === map.rev`.
 */
export function refreshMapDerived(map: MapState, config: GameConfig, derived: MapDerived): void {
  if (derived.rev !== map.rev || derived.width !== map.width || derived.height !== map.height) {
    Object.assign(derived, buildMapDerived(map, config));
    return;
  }
  if (derived.pending.length > 0) {
    partialUpdate(map, config, derived);
    derived.pending = [];
  }
}

/**
 * Refreshes, then returns a path grid for `mode`: `passable` = passableAuto or passableOrdered, `moveCost`,
 * and `minMoveCost` = MOVE_COST. The arrays are the derived arrays themselves: do not change them, and do
 * not keep the grid across edits.
 */
export function navGrid(map: MapState, config: GameConfig, derived: MapDerived, mode: PathMode): PathGrid {
  refreshMapDerived(map, config, derived);
  return {
    width: derived.width,
    height: derived.height,
    passable: mode === 'auto' ? derived.passableAuto : derived.passableOrdered,
    moveCost: derived.moveCost,
    minMoveCost: MOVE_COST,
  };
}

/** Refreshes, then returns `derived.roomOf` (read only). */
export function roomLabels(map: MapState, config: GameConfig, derived: MapDerived): Int32Array {
  refreshMapDerived(map, config, derived);
  return derived.roomOf;
}

/** Refreshes, then: is the tile enclosed (indoors), i.e. `roomOf[tile] >= 0`? Out of bounds: false. */
export function isEnclosed(map: MapState, config: GameConfig, derived: MapDerived, tile: TileIndex): boolean {
  refreshMapDerived(map, config, derived);
  if (!Number.isInteger(tile) || tile < 0 || tile >= derived.width * derived.height) return false;
  return (derived.roomOf[tile] as number) >= 0;
}
