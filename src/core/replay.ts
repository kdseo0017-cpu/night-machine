import type { GameCommand, GameEvent } from '../sim/types';
import type { Sim, World } from './types';

/**
 * A run is fully described by (config, seed, command log). Recording the log lets anyone replay a
 * human or bot run tick by tick: for bug reports, for "checkpoint" balance tests, and for the AI
 * judge to re-watch a moment.
 */
export interface CommandLog {
  format: 'night-machine-log';
  version: number;
  configHash: string;
  seed: number;
  /** Only ticks that had commands, in increasing tick order. */
  entries: { tick: number; commands: GameCommand[] }[];
  /** Tick count of the recorded run (replay stops here). */
  endTick: number;
}

/** Wraps sim.step and records every command with its tick. */
export class Recorder {
  readonly log: CommandLog;

  /** `log` = the record of the same run so far, when the world comes from a save. */
  constructor(
    private readonly sim: Sim,
    private readonly world: World,
    log?: CommandLog,
  ) {
    if (log && (log.endTick !== world.clock.tick || log.seed !== world.meta.seed || log.configHash !== world.meta.configHash)) {
      throw new Error('This log is not the record of this world');
    }
    this.log = log ? structuredClone(log) : {
      format: 'night-machine-log',
      version: world.meta.version,
      configHash: world.meta.configHash,
      seed: world.meta.seed,
      entries: [],
      endTick: world.clock.tick,
    };
    if (!log && world.clock.tick !== 0) throw new Error('Recorder must start on a fresh world (tick 0)');
  }

  step(commands: readonly GameCommand[] = []): GameEvent[] {
    if (commands.length > 0) {
      this.log.entries.push({ tick: this.world.clock.tick, commands: structuredClone([...commands]) });
    }
    const { events } = this.sim.step(this.world, commands);
    this.log.endTick = this.world.clock.tick;
    return events;
  }
}

/**
 * Rebuilds a run from its log. Returns the world at `untilTick` (default: the end of the log).
 * Refuses a log recorded under another config or version.
 */
export function replay(sim: Sim, log: CommandLog, untilTick: number = log.endTick): World {
  if (log.format !== 'night-machine-log') throw new Error('Not a Night Machine command log');
  if (log.configHash !== sim.configHash) {
    throw new Error(`Log was recorded with config ${log.configHash}, this sim uses ${sim.configHash}`);
  }
  if (log.version !== sim.config.version) {
    throw new Error(`Log version ${log.version} does not match game version ${sim.config.version}`);
  }
  const world = sim.createWorld(log.seed);
  let i = 0;
  while (world.clock.tick < untilTick && !world.over) {
    const entry = log.entries[i];
    let commands: GameCommand[] = [];
    if (entry && entry.tick === world.clock.tick) {
      commands = entry.commands;
      i++;
    }
    sim.step(world, commands);
  }
  return world;
}
