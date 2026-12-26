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
 * that is not an integer in [0, width * height) is `outOfBounds` (`inBounds` in ./tiles).
 */
import type { GameConfig } from '../../config';
import { inBounds, mountOn, spanOf } from './tiles';
import type { Building, BuildingLayer, DoorState, EditResult, MapDerived, MapState, TileIndex } from './types';

/** A 0 x 0 map with nothing on it and rev 0 (the starting state until a starting layout is decided). */
export function emptyMap(): MapState {
  return { width: 0, height: 0, buildable: [], base: {}, mount: {}, rev: 0 };
}

function fail(reason: string): EditResult {
  return { ok: false, reason };
}

/** Bookkeeping after a successful edit (see the file header). */
function markChanged(map: MapState, derived: MapDerived | null, tiles: readonly TileIndex[]): EditResult {
  const oldRev = map.rev;
  map.rev = oldRev + 1;
  if (derived !== null && derived.rev === oldRev) {
    for (const t of tiles) derived.pending.push(t);
    derived.rev = map.rev;
  }
  return { ok: true };
}

/**
 * Replace the map in place with an empty width x height grid whose buildable tiles are exactly `buildable`
 * (duplicates allowed). Clears every building. `rev += 1` (derived data is then rebuilt in full).
 * Rejects: `badSize` (width or height not a positive integer), `outOfBounds` (an entry of `buildable`).
 */
export function resetMap(map: MapState, width: number, height: number, buildable: readonly TileIndex[]): EditResult {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) return fail('badSize');
  const n = width * height;
  for (const t of buildable) {
    if (!Number.isInteger(t) || t < 0 || t >= n) return fail('outOfBounds');
  }
  const cells = new Array<number>(n).fill(0);
  for (const t of buildable) cells[t] = 1;
  map.width = width;
  map.height = height;
  map.buildable = cells;
  map.base = {};
  map.mount = {};
  map.rev += 1;
  return { ok: true };
}

/**
 * Set `buildable` to 1 (`on`) or 0 for every listed tile (duplicates allowed). All or nothing.
 * Rejects: `outOfBounds` (any tile), `occupied` (`on` is false and a listed tile holds a base building).
 */
export function setBuildable(map: MapState, derived: MapDerived | null, tiles: readonly TileIndex[], on: boolean): EditResult {
  for (const t of tiles) if (!inBounds(map, t)) return fail('outOfBounds');
  if (!on) {
    for (const t of tiles) if (map.base[String(t)] !== undefined) return fail('occupied');
  }
  const value = on ? 1 : 0;
  for (const t of tiles) map.buildable[t] = value;
  return markChanged(map, derived, tiles);
}

/**
 * Place an intact building of `def` on `tile`, in the layer its record names. A door starts closed and
 * unlocked (`door: { open: false, locked: false }`); any other building gets `door: null`.
 * Rejects: `outOfBounds`, `unknownDef` (no such record), `notBuildable`; then
 * - base: `occupied` (the tile already has a base building);
 * - mount, for every tile it takes (`tile` = its top-left one): `outOfBounds`, `notBuildable`, `noMountBase` (no base
 *   building, or its def is not `mountable`), `baseWrecked` (the base is wrecked), `occupied` (another mount is there).
 */
export function placeBuilding(
  map: MapState,
  config: GameConfig,
  derived: MapDerived | null,
  tile: TileIndex,
  def: string,
): EditResult {
  if (!inBounds(map, tile)) return fail('outOfBounds');
  const record = Object.prototype.hasOwnProperty.call(config.buildings, def) ? config.buildings[def] : undefined;
  if (record === undefined) return fail('unknownDef');
  if (map.buildable[tile] !== 1) return fail('notBuildable');
  const key = String(tile);
  const building: Building = { def, wrecked: false, door: record.door ? { open: false, locked: false } : null };
  if (record.layer === 'base') {
    if (map.base[key] !== undefined) return fail('occupied');
    map.base[key] = building;
  } else {
    const span = spanOf(map, config, def, tile);
    if (span.length === 0) return fail('outOfBounds');
    if (span.some((t) => map.buildable[t] !== 1)) return fail('notBuildable');
    const bases = span.map((t) => map.base[String(t)]);
    if (bases.some((base) => base === undefined || config.buildings[base.def]?.mountable !== true)) return fail('noMountBase');
    if (bases.some((base) => base?.wrecked)) return fail('baseWrecked');
    if (span.some((t) => mountOn(map, config, t) >= 0)) return fail('occupied');
    map.mount[key] = building;
  }
  return markChanged(map, derived, [tile]);
}

/**
 * Put another base building in the place of the intact one on `tile`: a mount on it stays as it is, and a door keeps
 * its state when a door follows it (a new one starts closed and unlocked).
 * Rejects: `outOfBounds`, `unknownDef` (no such base building), `empty` (no base building), `wrecked`,
 * `mountAttached` (a mount is on it and the new one is not `mountable`).
 */
export function swapBase(map: MapState, config: GameConfig, derived: MapDerived | null, tile: TileIndex, def: string): EditResult {
  if (!inBounds(map, tile)) return fail('outOfBounds');
  const record = Object.prototype.hasOwnProperty.call(config.buildings, def) ? config.buildings[def] : undefined;
  if (record?.layer !== 'base') return fail('unknownDef');
  const key = String(tile);
  const old = map.base[key];
  if (old === undefined) return fail('empty');
  if (old.wrecked) return fail('wrecked');
  if (!record.mountable && mountOn(map, config, tile) >= 0) return fail('mountAttached');
  map.base[key] = { def, wrecked: false, door: record.door ? (old.door ?? { open: false, locked: false }) : null };
  return markChanged(map, derived, [tile]);
}

/**
 * Remove the building in `layer` from `tile`; a mount goes by any tile that it takes.
 * Rejects: `outOfBounds`, `empty` (nothing in that layer), `mountAttached` (removing a base that still has
 * a mount: director decision 2026-12-19, a turret must be detached before its wall is demolished).
 */
export function removeBuilding(map: MapState, config: GameConfig, derived: MapDerived | null, tile: TileIndex, layer: BuildingLayer): EditResult {
  if (!inBounds(map, tile)) return fail('outOfBounds');
  const mount = mountOn(map, config, tile);
  if (layer === 'mount') {
    if (mount < 0) return fail('empty');
    delete map.mount[String(mount)];
    return markChanged(map, derived, [tile]);
  }
  if (map.base[String(tile)] === undefined) return fail('empty');
  if (mount >= 0) return fail('mountAttached');
  delete map.base[String(tile)];
  return markChanged(map, derived, [tile]);
}

/**
 * Wreck the base building of `tile`; a mount on it is wrecked too (director decision 2026-12-19: when a
 * wall falls, the turret on it drops and is wrecked in place), whichever of its tiles this is. Door state is kept as is.
 * Rejects: `outOfBounds`, `empty` (no base building), `alreadyWrecked` (the base is wrecked).
 */
export function wreckTile(map: MapState, config: GameConfig, derived: MapDerived | null, tile: TileIndex): EditResult {
  if (!inBounds(map, tile)) return fail('outOfBounds');
  const key = String(tile);
  const base = map.base[key];
  if (base === undefined) return fail('empty');
  if (base.wrecked) return fail('alreadyWrecked');
  base.wrecked = true;
  const mount = map.mount[String(mountOn(map, config, tile))];
  if (mount !== undefined) mount.wrecked = true;
  return markChanged(map, derived, [tile]);
}

/**
 * Repair one step on `tile`: the base if it is wrecked, otherwise the mount (director decision 2026-12-19:
 * repairing a turret queues the wall under it first). Door state comes back as it was.
 * Rejects: `outOfBounds`, `empty` (no base building), `notWrecked` (neither base nor mount is wrecked), `baseWrecked` (the
 * mount lies on another wall that is wrecked).
 */
export function repairTile(map: MapState, config: GameConfig, derived: MapDerived | null, tile: TileIndex): EditResult {
  if (!inBounds(map, tile)) return fail('outOfBounds');
  const key = String(tile);
  const base = map.base[key];
  if (base === undefined) return fail('empty');
  const from = mountOn(map, config, tile);
  const mount = map.mount[String(from)];
  if (base.wrecked) {
    base.wrecked = false;
  } else if (mount !== undefined && mount.wrecked) {
    if (spanOf(map, config, mount.def, from).some((t) => map.base[String(t)]?.wrecked !== false)) return fail('baseWrecked');
    mount.wrecked = false;
  } else {
    return fail('notWrecked');
  }
  return markChanged(map, derived, [tile]);
}

/** Finds the door on `tile` for a door edit, or the rejection reason. */
function doorAt(map: MapState, tile: TileIndex): DoorState | string {
  if (!inBounds(map, tile)) return 'outOfBounds';
  const base = map.base[String(tile)];
  if (base === undefined || base.door === null) return 'noDoor';
  if (base.wrecked) return 'wrecked';
  return base.door;
}

/**
 * Lock or unlock the door on `tile` (setting the current value again is a successful edit).
 * Rejects: `outOfBounds`, `noDoor` (no base building, or it has no door state), `wrecked` (the door is
 * wrecked and has no function).
 */
export function setDoorLocked(map: MapState, derived: MapDerived | null, tile: TileIndex, locked: boolean): EditResult {
  const door = doorAt(map, tile);
  if (typeof door === 'string') return fail(door);
  door.locked = locked;
  return markChanged(map, derived, [tile]);
}

/** Open or close the door on `tile`. Same rejections as setDoorLocked. */
export function setDoorOpen(map: MapState, derived: MapDerived | null, tile: TileIndex, open: boolean): EditResult {
  const door = doorAt(map, tile);
  if (typeof door === 'string') return fail(door);
  door.open = open;
  return markChanged(map, derived, [tile]);
}
