import type { GameConfig } from '../config';
import type { CommandType, GameCommand, GameDerived, GameEvent, GameEventBody } from '../sim/types';
import { bindRng, hashString } from './rng';
import { canonicalJson } from './serialize';
import type { CommandHandler, RunOver, Sim, SimDefinition, StepContext, StepResult, World } from './types';

/**
 * A rejected command's `type` field as a string, for the event. `String()` throws on an object without a
 * prototype (`Object.create(null)`; JSON cannot make one, but code can), so objects use
 * `Object.prototype.toString` instead.
 */
function typeName(type: unknown): string {
  return typeof type === 'object' && type !== null ? Object.prototype.toString.call(type) : String(type);
}

export function configHash(config: GameConfig): string {
  return hashString(canonicalJson(config)).toString(16).padStart(8, '0');
}

/**
 * Builds a simulation from a definition (config + ordered systems + command handlers).
 *
 * The engine owns three guarantees:
 * 1. Determinism: the only inputs to a tick are the world and the commands. No wall clock, no
 *    Math.random, no frame rate.
 * 2. Fixed order: commands (in the order given), then systems (in the order defined).
 * 3. Clock freeze: 'colony' systems do not run while the colony clock is frozen.
 * `order` runs commands of the coming tick ahead of the rest of it, so guarantee 2 holds for them as well.
 */
export function createSim(def: SimDefinition): Sim {
  const { config } = def;
  const hash = configHash(config);
  const dt = 1 / config.tickRate;
  // Derived data lives outside the world, per sim and per world object (never saved or hashed).
  const cache = new WeakMap<World, GameDerived>();
  const ids = new Set<string>();
  for (const s of def.systems) {
    if (ids.has(s.id)) throw new Error(`Duplicate system id: ${s.id}`);
    ids.add(s.id);
  }

  function createWorld(seed: number): World {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      throw new Error(`Seed must be an integer in [0, 2^32): ${seed}`);
    }
    const rng: Record<string, number> = {};
    const state = def.initialState({ seed, config, rng: (stream) => bindRng(rng, seed, stream) });
    return {
      meta: { version: config.version, seed, configHash: hash },
      clock: { tick: 0, time: 0, colonyTick: 0, colonyTime: 0, frozen: state.combat },
      rng,
      state,
      over: null,
    };
  }

  /** Opens the coming tick of a world: what it will report, and what handlers and systems work with. */
  function open(world: World): { result: StepResult; ctx: StepContext } {
    if (world.meta.configHash !== hash) {
      throw new Error(`World was created with config ${world.meta.configHash}, this sim uses ${hash}`);
    }
    const result: StepResult = { events: [], rejected: [] };
    const { tick } = world.clock;
    const emit = (event: GameEventBody): void => {
      result.events.push({ ...event, tick } as GameEvent);
    };
    const end = (res: RunOver['result'], reason: string): void => {
      if (world.over) return;
      world.over = { result: res, reason };
      emit({ type: 'run.over', result: res, reason });
    };
    const ctx: StepContext = {
      world,
      state: world.state,
      config,
      dt,
      rng: (stream) => bindRng(world.rng, world.meta.seed, stream),
      get derived(): GameDerived {
        return derived(world);
      },
      emit,
      end,
    };
    return { result, ctx };
  }

  /** Runs the handlers of the commands, in the order given. */
  function obey({ result, ctx }: ReturnType<typeof open>, commands: readonly GameCommand[]): void {
    for (const cmd of commands) {
      if (ctx.world.over) break;
      // Commands may arrive as arbitrary JSON (bots, replayed logs): only a plain object whose `type` is
      // an own key of the handler table reaches a handler (never an inherited one like 'toString').
      const type: unknown = typeof cmd === 'object' && cmd !== null ? (cmd as { type?: unknown }).type : undefined;
      const handler =
        typeof type === 'string' && Object.prototype.hasOwnProperty.call(def.handlers, type)
          ? (def.handlers[type as CommandType] as CommandHandler<CommandType>)
          : undefined;
      if (!handler) {
        result.rejected.push({ command: cmd, reason: 'unknown command' });
        ctx.emit({ type: 'command.rejected', command: typeName(type), reason: 'unknown command' });
        continue;
      }
      const r = handler(ctx, cmd as never);
      if (!r.ok) {
        result.rejected.push({ command: cmd, reason: r.reason });
        ctx.emit({ type: 'command.rejected', command: cmd.type, reason: r.reason });
      }
    }
  }

  function order(world: World, commands: readonly GameCommand[]): StepResult {
    if (world.over) return { events: [], rejected: [] };
    const opened = open(world);
    obey(opened, commands);
    return opened.result;
  }

  function step(world: World, commands: readonly GameCommand[] = []): StepResult {
    if (world.over) return { events: [], rejected: [] };
    const opened = open(world);
    const { result, ctx } = opened;
    const { tick } = world.clock;

    // 1. Commands, in order.
    obey(opened, commands);

    // 2. Systems, in fixed order. The freeze is read once per tick, after commands, so every
    //    system in a tick agrees on it.
    world.clock.frozen = world.state.combat;
    const frozen = world.clock.frozen;
    for (const system of def.systems) {
      if (world.over) break;
      if (system.clock === 'colony' && frozen) continue;
      system.update(ctx);
    }

    // 3. Clocks.
    world.clock.tick = tick + 1;
    world.clock.time = world.clock.tick * dt;
    if (!frozen) world.clock.colonyTick += 1;
    world.clock.colonyTime = world.clock.colonyTick * dt;
    return result;
  }

  function derived(world: World): GameDerived {
    let d = cache.get(world);
    if (d === undefined) {
      d = def.derive(world, config);
      cache.set(world, d);
    }
    return d;
  }

  function dropDerived(world: World): void {
    cache.delete(world);
  }

  return { config, configHash: hash, createWorld, order, step, derived, dropDerived };
}
