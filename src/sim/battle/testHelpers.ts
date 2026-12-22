/** Helpers for the battle tests. Not game code. */
import { battleConfig, type BattleConfig, type GameConfig } from '../../config';
import type { Sim, World } from '../../core/types';
import { createGameSim } from '..';
import type { GameCommand, GameEvent } from '../types';
import { checkBattle, checkBattleStep, checkPower, checkStrikes, markBattle, type BattleMark } from './invariants';
import { makeMonster } from './monsters';
import type { BattleState, Monster } from './types';

export interface Bench {
  sim: Sim;
  config: GameConfig;
  world: World;
  /** The battle state of `world`. */
  b: BattleState;
  /** Map tile of deck coordinates (0, 0 = the module's top-left tile; negative = outside). */
  at(x: number, y: number): number;
  /** One tick; throws on a rejected command or a broken invariant. */
  step(...commands: GameCommand[]): GameEvent[];
  /** Many ticks; returns all events. Stops when the run is over. */
  run(ticks: number): GameEvent[];
  /** Ticks until `done` says so (after each tick); throws after `limit`. */
  until(done: () => boolean, limit: number): GameEvent[];
  /** The rejection reason of a command, or null when it was accepted. */
  reason(command: GameCommand): string | null;
  seconds(s: number): number;
}

export function bench(seed = 1, over: Partial<BattleConfig> = {}): Bench {
  const config: GameConfig = { ...battleConfig, battle: { ...battleConfig.battle, ...over } };
  const sim = createGameSim(config);
  const world = sim.createWorld(seed);
  const b = world.state.battle;
  if (!b) throw new Error('no battle state');
  const guard = (mark: BattleMark, events: GameEvent[]): void => {
    const broken = [...checkBattle(world, config), ...checkBattleStep(mark, world, config), ...checkStrikes(events, config), ...checkPower(events, world, config)];
    if (broken.length > 0) throw new Error(`tick ${world.clock.tick}: ${broken.join('; ')}`);
  };
  const step = (...commands: GameCommand[]): GameEvent[] => {
    const mark = markBattle(b, world);
    const r = sim.step(world, commands);
    if (r.rejected.length > 0) throw new Error(`rejected: ${r.rejected.map((x) => `${x.command.type} ${x.reason}`).join(', ')}`);
    guard(mark, r.events);
    return r.events;
  };
  const until = (done: () => boolean, limit: number): GameEvent[] => {
    const out: GameEvent[] = [];
    for (let i = 0; i < limit; i++) {
      out.push(...step());
      if (done()) return out;
    }
    throw new Error(`not reached within ${limit} ticks`);
  };
  return {
    sim,
    config,
    world,
    b,
    at: (x, y) => (b.deck.y + y) * world.state.map.width + b.deck.x + x,
    step,
    run: (ticks) => {
      const out: GameEvent[] = [];
      for (let i = 0; i < ticks && !world.over; i++) out.push(...step());
      return out;
    },
    until,
    reason: (command) => {
      const mark = markBattle(b, world);
      const r = sim.step(world, [command]);
      guard(mark, r.events);
      return r.rejected[0]?.reason ?? null;
    },
    seconds: (s) => Math.round(s * config.tickRate),
  };
}

/** The start without its racks, for tests that build all over the floor. */
export const NO_RACKS: Partial<BattleConfig> = {
  start: {
    ...battleConfig.battle.start,
    objects: battleConfig.battle.start.objects.filter(({ def }) => {
      const o = battleConfig.battle.objects[def];
      return o?.blocksMove || o?.firingStep;
    }),
  },
};

/** Puts a raid on the table with exactly the given monsters (deck coordinates), all awake. */
export function stageRaid(t: Bench, spots: [number, number][], hp?: number): Monster[] {
  t.step({ type: 'raid.call' });
  t.b.monsters.length = 0;
  for (const [x, y] of spots) {
    const m = makeMonster(t.config, t.b.nextId++, t.config.battle.raids[0]!.monster, t.b.deck.x + x, t.b.deck.y + y);
    if (hp !== undefined) m.hp = hp;
    t.b.monsters.push(m);
  }
  t.b.records[0]!.count = spots.length;
  t.sim.dropDerived(t.world);
  return t.b.monsters.slice();
}

/** Takes every turret and otter out of the fight, so monsters can work undisturbed. */
export function disarm(t: Bench): void {
  for (const key of Object.keys(t.world.state.map.mount)) delete t.world.state.map.mount[key];
  t.world.state.map.rev++;
}

export function eventsOf<T extends GameEvent['type']>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}
