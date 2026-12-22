/**
 * The base grid: tiles, buildings on tiles, doors, and the data derived from them (path grids, rooms).
 *
 * Director decisions this layer follows (docs/DECISIONS.md, 2026-12-19):
 * - Turrets are built on top of walls. Doors and turrets cannot share a tile.
 * - Doors: an open door lets everything through and blocks no sight; a closed door blocks sight. A door
 *   has a lock toggle, and automatic movement (first aid, rescue, turret recovery, ...) never passes a
 *   locked door. (Opening by passing otters and the auto-close timer come with the units that move;
 *   they are not built here.)
 * - Every destroyed building becomes a wreck, not removed: passable rubble that blocks no sight, has no
 *   function and breaks room checks. Repair restores it. When a wall falls, the turret on it drops and is
 *   wrecked in place.
 * - How the machine expands is not decided. The grid takes only a general input instead: the list of
 *   tiles the crew may build on (`buildable`).
 *
 * Director answers 2026-12-20 (docs/DECISIONS.md, "2026-12-20 — base grid answers"):
 * - Tiles that are not buildable are off the machine: otters cannot enter them (the MVP has no outdoor
 *   activity), and for room checks they are outside. Monster movement is decided separately; until then
 *   the path grids block these tiles for every mode.
 * - A door is a room boundary whether it is open or closed (as in the old game).
 * - Movement the player orders directly may pass a locked door; only automatic movement may not.
 * - No roof system in the MVP: a room closed by intact walls and doors counts as roofed and indoors.
 * - Every passable tile costs the same to cross for now (`MOVE_COST`). Whether doors or rubble slow
 *   movers is decided with indoor-defense tuning.
 * - Lock and open are independent (a locked door can stand open); locking is instant and remote.
 * - Rooms connect through shared edges only: walls that touch only at corners still close a room. Movement is
 *   8-directional without corner cutting (changed later on 2026-12-20), so such walls close the way too.
 *
 * Claude's readings (not stated by the director; listed in docs/OPEN_QUESTIONS.md):
 * - The frame border counts as outside too (as in the old game), so a room must be closed by walls or
 *   doors on its own.
 * - A wrecked door has no function, so its lock does nothing until it is repaired. The lock and open
 *   state are kept through the wreck and come back with the repair.
 */
import type { TileIndex } from '../pathfinding/types';

export type { TileIndex };

/** Which slot of a tile a building takes. 'mount' sits on top of a 'base' building whose def is `mountable`. */
export type BuildingLayer = 'base' | 'mount';

/** Door state. Present (non-null) exactly on buildings whose def has `door: true`. */
export interface DoorState {
  /** An open door lets everything through and blocks no sight. */
  open: boolean;
  /** A locked door is never crossed by automatic movement. */
  locked: boolean;
}

/** One building on one tile. Its content record is `config.buildings[def]`. */
export interface Building {
  /** Content id: a key of `config.buildings`. */
  def: string;
  /** Wrecked: passable rubble, blocks no sight, no function, not a room boundary. Repair clears it. */
  wrecked: boolean;
  door: DoorState | null;
}

export interface MapState {
  width: number;
  height: number;
  /**
   * The general input that stands in for an expansion method: per tile (row-major, length
   * width * height), 1 = the crew may build here (part of the machine), 0 = not.
   */
  buildable: number[];
  /** Base buildings (walls, doors, ...) by tile index as a decimal string. At most one per tile. */
  base: Record<string, Building>;
  /** Buildings attached on top of a base building (turrets on walls), by tile index. */
  mount: Record<string, Building>;
  /**
   * +1 on every successful edit through src/sim/map/edit.ts. Derived data remembers the rev it matches and
   * applies queued tile changes on top. Change the map only through edit.ts: a change made any other way
   * is seen only if it also bumps `rev` (then the derived data is rebuilt in full); otherwise the derived
   * data goes stale. A loaded or cloned world is a new object and always gets a fresh build.
   */
  rev: number;
}

/**
 * Which movers a path is for.
 * - 'auto': automatic movement (jobs, first aid, rescue, turret recovery). Never crosses a locked door.
 * - 'ordered': movement the player orders directly. May cross a locked door (director 2026-12-20).
 */
export type PathMode = 'auto' | 'ordered';

/** `MapDerived.roomOf` value of a room-boundary tile (an intact wall or door). */
export const ROOM_BOUNDARY = -1;
/** `MapDerived.roomOf` value of a tile that is connected to the outside. */
export const ROOM_OUTSIDE = -2;
/** Cost factor of entering any passable tile (times the step's own cost): one cost for all for now (director 2026-12-20, DECISIONS "2026-12-20 — base grid answers"). */
export const MOVE_COST = 1;

/**
 * Data derived from `MapState`. Never saved or hashed (it lives in `ctx.derived.map`, outside the world).
 * Read it only through the functions in src/sim/map/derive.ts, which apply pending changes first.
 *
 * Definitions (the full rebuild computes exactly these; a partial update must give the same arrays):
 * - room boundary: a tile holding an intact building whose def has `roomBoundary`.
 * - outside seed: a tile that is not a room boundary and is either not buildable or on the frame border.
 * - `roomOf[t]` = ROOM_BOUNDARY for a boundary tile; ROOM_OUTSIDE for a non-boundary tile connected to an
 *   outside seed through 4-neighbour non-boundary tiles; otherwise the room key = the smallest tile index
 *   of its 4-connected non-boundary component. A tile is enclosed (indoors) iff `roomOf[t] >= 0`.
 * - `passableAuto[t]` / `passableOrdered[t]` = 1 iff `!blocksMove(map, config, t, mode)`.
 */
export interface MapDerived {
  /** The `MapState.rev` this data matches once `pending` is applied. */
  rev: number;
  /** Tiles changed by edits since the last refresh. Applied (partial update) on the next read. */
  pending: TileIndex[];
  width: number;
  height: number;
  /** Copy of `MapState.buildable` as of the last refresh (lets a partial update see a seed that went away). */
  buildable: Uint8Array;
  passableAuto: Uint8Array;
  passableOrdered: Uint8Array;
  /** MOVE_COST on every tile. */
  moveCost: Float32Array;
  roomOf: Int32Array;
}

/** Result of an edit: same shape as a command result, so handlers can return it as is. */
export type EditResult = { ok: true } | { ok: false; reason: string };
