/**
 * Game state, commands and events.
 *
 * Rules for this file:
 * - The state is plain data (JSON-serializable: no classes, Maps, functions, undefined or NaN).
 *   Saves, hashes and replays depend on it.
 * - Add the smallest state a rule needs, when the rule is added. Do not pre-build big entities.
 *
 * FOUNDATION STATE (2026-12-18): a demo journey and the combat flag that drives the clock freeze.
 * 2026-12-19: the base grid (src/sim/map): tiles, walls, doors, turrets, wrecks; path grids and rooms
 * are derived data.
 */
import type { BuildingLayer, MapDerived, MapState, TileIndex } from './map/types';

export type DriveMode = 'stop' | 'cruise' | 'flank';

export interface GameState {
  journey: {
    drive: DriveMode;
    /** Tiles travelled. */
    distance: number;
    /** 0-based zone index. */
    zone: number;
  };
  /**
   * True while a fight is on. While true, the colony clock is frozen: systems on the 'colony' clock
   * (hunger, crops, research, journey days...) do not run. Systems on the 'real' clock (combat,
   * movement, power, bleeding) keep running. Director decision 2026-12-18.
   */
  combat: boolean;
  /** The base grid. Empty (0 x 0) until a map is made; the starting layout is not decided yet. */
  map: MapState;
}

/**
 * Data derived from the state and kept outside the world (never saved or hashed). The engine builds it
 * on first use for each world object (`SimDefinition.derive`); the game keeps it up to date.
 */
export interface GameDerived {
  map: MapDerived;
}

// ---------------------------------------------------------------------------------------------
// Commands: everything a player (or a bot) can do. The UI and the bots use the same commands.
// ---------------------------------------------------------------------------------------------
// Every handler first checks its payload's shape and JSON types (booleans, numbers, arrays of numbers,
// known strings) and rejects a malformed command with `badPayload`, changing nothing (src/sim/commands.ts).
// The reasons listed below come after that check.

export type GameCommand =
  | { type: 'drive'; mode: DriveMode }
  /**
   * Lock or unlock a door (director decision 2026-12-19: a lock toggle is required; the UI toggles by
   * sending the opposite of the current state). Rejects: outOfBounds, noDoor, wrecked.
   */
  | { type: 'door.lock'; tile: TileIndex; locked: boolean }
  /** Debug only: force the combat flag (used by tests and the dev panel until real raids exist). */
  | { type: 'debug.combat'; on: boolean }
  /**
   * Debug only: replace the map with an empty width x height grid whose buildable tiles are `buildable`
   * (the general input that stands in for an expansion method). Rejects: badSize (also width or height
   * above `config.map.maxSide`), outOfBounds.
   */
  | { type: 'debug.map'; width: number; height: number; buildable: TileIndex[] }
  /** Debug only: make tiles buildable or not. Rejects (whole command): outOfBounds, occupied (off on a built tile). */
  | { type: 'debug.buildable'; tiles: TileIndex[]; on: boolean }
  /**
   * Debug only: place a building instantly (real construction comes later).
   * Rejects: outOfBounds, unknownDef, notBuildable, then for a base: occupied; for a mount: noMountBase,
   * baseWrecked, occupied.
   */
  | { type: 'debug.build'; tile: TileIndex; def: string }
  /** Debug only: remove a building instantly. Rejects: outOfBounds, empty, mountAttached (base under a mount). */
  | { type: 'debug.remove'; tile: TileIndex; layer: BuildingLayer }
  /** Debug only: wreck the base building of a tile (its mount is wrecked with it). Rejects: outOfBounds, empty, alreadyWrecked. */
  | { type: 'debug.wreck'; tile: TileIndex }
  /** Debug only: repair one step, the base first, then the mount. Rejects: outOfBounds, empty, notWrecked. */
  | { type: 'debug.repair'; tile: TileIndex }
  /** Debug only: open or close a door (until otters exist to open doors by passing). Rejects: outOfBounds, noDoor, wrecked. */
  | { type: 'debug.door'; tile: TileIndex; open: boolean };

export type CommandType = GameCommand['type'];
export type CommandOf<T extends CommandType> = Extract<GameCommand, { type: T }>;

// ---------------------------------------------------------------------------------------------
// Events: what happened this tick. The UI, the log, the metrics and the tests read them.
// ---------------------------------------------------------------------------------------------

export type GameEventBody =
  /**
   * `command` is the rejected command's type: a `CommandType` when a handler rejected it, or, for an
   * unknown command, its `type` field written as a string (e.g. 'nope', 'undefined', '3').
   */
  | { type: 'command.rejected'; command: string; reason: string }
  | { type: 'journey.zone'; zone: number }
  | { type: 'combat.changed'; on: boolean }
  | { type: 'run.over'; result: 'win' | 'lose'; reason: string };

export type GameEvent = GameEventBody & { tick: number };
