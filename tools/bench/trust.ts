/**
 * Can the arena be trusted? Bots play the whole game. In the tick before each alarm the world is copied, and the raid is
 * played out of copies of it several times, each with other dice: once in the whole game, and once in the arena, which gets
 * nothing but the layout (`layoutOf`), the same monsters, the same side and the same dice. On average both must come to the
 * same. The raids are also called larger than they were, because most of the real ones are held anyway and tell little.
 */
import { START_CONFIGS } from '../../src/config';
import { loadWorld, saveWorld, streamSeed } from '../../src/core';
import type { World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import { calendarTick, dayTicks, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { hasWork } from '../../src/sim/battle/mind';
import { battleBot, type BotName } from '../bots/battlebots';
import { blocking, furnished, layoutOf, onSteps, raidSide, stage, stepsOf, type Counts } from './layout';
import { nearest } from './near';
import { playRaid, type RaidResult } from './raid';

/** Playing the bot games, once: the worlds just before their alarms. */
export interface BankJob {
  bot: BotName;
  seed: number;
  days: number;
}

/** A world in the tick before an alarm. */
export interface Moment {
  bot: BotName;
  seed: number;
  world: string;
}

export interface TrustJob {
  moment: Moment;
  /** Times the raid is played, and how many times as many monsters come. */
  times: number;
  size: number;
  /** What the arena is given beside the plain layout, to find out where a difference comes from (`WITH`). */
  ways: readonly Way[];
}

/**
 * `typical` = with the furniture the arena gives a base; `furniture` = everything on the deck stands where it stood, `blocking` = only those things that nobody walks over; `places` = the otters are where they were, in the clothes they wore; `ground` = the ground of the game around the machine.
 */
export const WAYS = ['plain', 'typical', 'blocking', 'furniture', 'places', 'ground', 'all'] as const;
export type Way = (typeof WAYS)[number];

export interface Pair {
  bot: BotName;
  seed: number;
  day: number;
  raid: number;
  size: number;
  k: number;
  monsters: Counts;
  turrets: Counts;
  steps: number[];
  modules: number;
  closed: number;
  tier: number;
  otters: { shooting: number; mood: number; hp: number; down: boolean }[];
  furniture: number;
  game: RaidResult;
  arena: Partial<Record<Way, RaidResult>>;
}

/** Seconds the bots of tools/bots take to the lever. */
const REACT = 2;

export function harvest(job: BankJob): Moment[] {
  const config = START_CONFIGS.beginning;
  const sim = createGameSim(config);
  const world = sim.createWorld(job.seed);
  const act = battleBot(job.bot, config);
  const found: Moment[] = [];
  let seen = 0;
  while (!world.over) {
    const b = world.state.battle;
    if (!b) break;
    const now = calendarTick(b, world.clock);
    if (now >= job.days * dayTicks(config)) break;
    // The step to come sounds the alarm.
    if (!b.raid && seen === b.records.length && now >= b.nextRaid && !skyAt(config, now).quiet && b.travel.phase === 'anchored' && !b.leverDown) {
      seen++;
      found.push({ bot: job.bot, seed: job.seed, world: saveWorld(world) });
    }
    sim.step(world, act(world));
    if (b.raid) seen = b.records.length;
  }
  return found;
}

export function trust({ moment, times, size, ways }: TrustJob): Pair[] {
  const config = START_CONFIGS.beginning;
  const sim = createGameSim(config);
  const { seed } = moment;
  const { signal } = config.battle.raids;
  return Array.from({ length: times }, (_, k) => {
    const world = loadWorld(moment.world, config.version);
    const b = world.state.battle!;
    const dice = (w: World): void => {
      for (const stream of ['spawn', 'combat', 'crowd']) w.rng[stream] = streamSeed(seed * 1000 + Math.round(size * 100) * times + k, stream);
    };
    dice(world);
    const layout = layoutOf(world);
    const full = layoutOf(world, true);
    const { day } = skyAt(config, calendarTick(b, world.clock));
    const ground = structuredClone({ land: b.land, travel: b.travel });
    const raid = b.records.length;
    let monsters: Counts = {};
    let side = raidSide(world);
    const count = Math.max(1, Math.round((size * b.signal * b.adjust) / signal.perMonster));
    const game = playRaid(sim, world, REACT, [{ type: 'debug.raid', count }], (w, events) => {
      if (events.some((e) => e.type === 'raid.alarm')) {
        side = raidSide(w);
        monsters = {};
        for (const m of b.monsters) monsters[m.def] = (monsters[m.def] ?? 0) + 1;
      }
      return !b.leverDown && w.clock.tick - (b.records.at(-1)?.alarmTick ?? 0) >= REACT * config.tickRate ? [{ type: 'lever.set', down: true }] : [];
    });
    const arena: Pair['arena'] = {};
    for (const way of ways) {
      const has = (what: Way): boolean => way === what || way === 'all';
      const with_ = has('furniture') ? full : way === 'blocking' ? blocking(full) : way === 'typical' ? furnished(layout) : layout;
      const shot = stage(has('places') ? with_ : onSteps(with_), monsters, side, seed);
      if (has('ground')) Object.assign(shot.world.state.battle!, structuredClone(ground));
      dice(shot.world);
      arena[way] = playRaid(shot.sim, shot.world, REACT, [{ type: 'debug.raid', count: 1 }]);
    }
    const turrets: Counts = {};
    for (const m of layout.mount) if (!m.wrecked) turrets[m.def] = (turrets[m.def] ?? 0) + 1;
    return {
      bot: moment.bot, seed, day, raid, size, k, monsters, turrets, steps: stepsOf(layout), modules: 1 + layout.joined.length, closed: 1 + layout.joined.filter((m) => m.closed).length, tier: layout.tier,
      otters: layout.otters.map(({ shooting, mood, hp, down }) => ({ shooting, mood, hp, down })), furniture: full.objects.length - layout.objects.length, game, arena,
    };
  });
}

/**
 * What waiting with the lever is worth, and what it costs: the raids of the bank, in the whole game, with the lever pulled
 * when the nearest monster is so many tiles from the machine. The otters work on until then.
 */
export interface LeverJob {
  moment: Moment;
  times: number;
  /** Tiles; Infinity cannot be written down, so -1 = at the alarm. */
  near: number;
}

export interface Pull {
  near: number;
  /** Seconds from the alarm to the lever, and hours of work of all otters together in them. */
  wait: number;
  work: number;
  raid: RaidResult;
}

export function pulls({ moment, times, near: at }: LeverJob): Pull[] {
  const config = START_CONFIGS.beginning;
  const sim = createGameSim(config);
  return Array.from({ length: times }, (_, k) => {
    const world = loadWorld(moment.world, config.version);
    const b = world.state.battle!;
    // The same dice for every distance.
    for (const stream of ['spawn', 'combat', 'crowd']) world.rng[stream] = streamSeed(moment.seed * 1000 + k, stream);
    let work = 0;
    const count = Math.max(1, Math.round((b.signal * b.adjust) / config.battle.raids.signal.perMonster));
    const raid = playRaid(sim, world, 0, [{ type: 'debug.raid', count }], () => {
      if (b.leverDown) return [];
      if (at < 0 || nearest(world, config).near <= at) return [{ type: 'lever.set', down: true }];
      work += b.otters.filter((o) => !o.down && hasWork(o)).length / hourTicks(config);
      return [];
    });
    return { near: at, wait: raid.lever, work, raid };
  });
}
