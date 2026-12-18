/**
 * Game state, commands and events.
 *
 * Rules for this file:
 * - The state is plain data (JSON-serializable: no classes, Maps, functions, undefined or NaN).
 *   Saves, hashes and replays depend on it.
 * - Add the smallest state a rule needs, when the rule is added. Do not pre-build big entities.
 *
 * FOUNDATION STATE (2026-12-18): a demo journey and the combat flag that drives the clock freeze.
 */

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
}

// ---------------------------------------------------------------------------------------------
// Commands: everything a player (or a bot) can do. The UI and the bots use the same commands.
// ---------------------------------------------------------------------------------------------

export type GameCommand =
  | { type: 'drive'; mode: DriveMode }
  /** Debug only: force the combat flag (used by tests and the dev panel until real raids exist). */
  | { type: 'debug.combat'; on: boolean };

export type CommandType = GameCommand['type'];
export type CommandOf<T extends CommandType> = Extract<GameCommand, { type: T }>;

// ---------------------------------------------------------------------------------------------
// Events: what happened this tick. The UI, the log, the metrics and the tests read them.
// ---------------------------------------------------------------------------------------------

export type GameEventBody =
  | { type: 'command.rejected'; command: CommandType; reason: string }
  | { type: 'journey.zone'; zone: number }
  | { type: 'combat.changed'; on: boolean }
  | { type: 'run.over'; result: 'win' | 'lose'; reason: string };

export type GameEvent = GameEventBody & { tick: number };
