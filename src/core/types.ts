import type { GameConfig } from '../config';
import type { CommandType, CommandOf, GameCommand, GameDerived, GameEvent, GameEventBody, GameState } from '../sim/types';
import type { Rng } from './rng';

/**
 * Two clocks (director decision 2026-12-18, "clock freeze"):
 * - `time` is real game time. It always advances. Combat, the machine's movement, power and
 *   bleeding run on it.
 * - `colonyTime` is the slow clock. It stops while `frozen` is true (during a fight). Hunger,
 *   crops, research and journey days run on it.
 */
export interface Clock {
  tick: number;
  /** Seconds of game time since the run started. */
  time: number;
  /** Ticks the colony clock has run (does not advance while frozen). */
  colonyTick: number;
  /** Seconds of colony time = colonyTick / tickRate. */
  colonyTime: number;
  /** True while the colony clock is stopped. Set from `state.combat` at the start of every step. */
  frozen: boolean;
}

export interface WorldMeta {
  /** Save format version: the config version the world was created with. */
  version: number;
  seed: number;
  /** Hash of the config the world was created with. A replay under another config is refused. */
  configHash: string;
}

export interface RunOver {
  result: 'win' | 'lose';
  reason: string;
}

/** Everything that defines a run at one instant. Plain data; `structuredClone` and JSON safe. */
export interface World {
  meta: WorldMeta;
  clock: Clock;
  /** State of every named random stream. See core/rng.ts. */
  rng: Record<string, number>;
  state: GameState;
  /** Set once; the engine stops stepping after that. */
  over: RunOver | null;
}

export type ClockKind = 'real' | 'colony';

export interface StepContext {
  readonly world: World;
  readonly state: GameState;
  readonly config: GameConfig;
  /** Seconds this tick on this system's clock (always 1 / tickRate; a frozen colony system does not run). */
  readonly dt: number;
  /** A named random stream. Use one stream per domain ("story", "combat", "crew", ...). */
  rng(stream: string): Rng;
  /**
   * Data computed from the world (path grids, room labels, ...). Never saved, never hashed, never part
   * of the world. Built from the world on first use for each world object, so a fresh, loaded or cloned
   * world gets its own copy. See `SimDefinition.derive`.
   */
  readonly derived: GameDerived;
  /** Record an event for this tick. */
  emit(event: GameEventBody): void;
  /** End the run. Later calls in the same tick are ignored. */
  end(result: RunOver['result'], reason: string): void;
}

export interface System {
  /** Unique, stable id. Also used in error messages and profiling. */
  id: string;
  /** Which clock drives it. 'colony' systems are skipped while the colony clock is frozen. */
  clock: ClockKind;
  update(ctx: StepContext): void;
}

export type CommandResult = { ok: true } | { ok: false; reason: string };

export type CommandHandler<T extends CommandType> = (ctx: StepContext, cmd: CommandOf<T>) => CommandResult;

/** One handler per command type. The compiler makes sure no command type is left unhandled. */
export type CommandHandlers = { [T in CommandType]: CommandHandler<T> };

export interface StepResult {
  events: GameEvent[];
  rejected: { command: GameCommand; reason: string }[];
}

export interface SimDefinition {
  config: GameConfig;
  /** Run in this order every tick. */
  systems: readonly System[];
  handlers: CommandHandlers;
  /** Builds the starting state. May draw from rng streams. */
  initialState(ctx: { seed: number; config: GameConfig; rng(stream: string): Rng }): GameState;
  /**
   * Builds the derived data of a world from scratch. The engine calls it on the first use of
   * `ctx.derived` / `Sim.derived` for each world object (a new, loaded or cloned world), and again after
   * `Sim.dropDerived`. It must only read the world and must not draw random numbers. The game keeps the
   * derived data up to date itself when it changes the world.
   */
  derive(world: World, config: GameConfig): GameDerived;
}

export interface Sim {
  readonly config: GameConfig;
  readonly configHash: string;
  createWorld(seed: number): World;
  /**
   * Advance one tick. Mutates `world` in place and returns what happened.
   * Commands are applied first, in order, then systems run in their fixed order.
   * Same world + same commands = same result, on every machine.
   */
  step(world: World, commands?: readonly GameCommand[]): StepResult;
  /**
   * Carries out commands of the coming tick at once, without its systems and without moving a clock: what the
   * player orders while the game is paused. The next `step` completes that tick, and
   * `order(a)`, `order(b)`, `step(c)` leave the same world as `step([...a, ...b, ...c])`.
   */
  order(world: World, commands: readonly GameCommand[]): StepResult;
  /**
   * The derived data of this world (built on first use, then kept outside the world). Tools, tests and
   * the UI read through it; it never changes the world.
   */
  derived(world: World): GameDerived;
  /** Forgets the derived data of this world; the next use builds it again from the world. */
  dropDerived(world: World): void;
}
