/** What every battle rule works with in one tick: the state, its derived data and the numbers. */
import type { BattleConfig, Column, GameConfig, MonsterDef } from '../../config';
import type { Clock, Sim, StepContext, World } from '../../core/types';
import type { MapState, TileIndex } from '../map/types';
import { STRAIGHT_STEP } from '../pathfinding/types';
import { indexMonsters, refresh, type BattleDerived } from './derive';
import type { BattleState, Monster, Otter, RaidRecord, Stride } from './types';

export interface Battle extends Board {
  ctx: StepContext;
  tick: number;
}

/** The readable part: enough for checks and previews, which the UI also uses. */
export interface Board {
  config: GameConfig;
  cfg: BattleConfig;
  map: MapState;
  b: BattleState;
  d: BattleDerived;
  clock: Clock;
}

/** The battle of a world for reading only (previews, bots). Null when there is none. */
export function readBattle(sim: Sim, world: World): Board | null {
  const b = world.state.battle;
  const d = sim.derived(world).battle;
  if (!b || !d) return null;
  refresh(d, world.state.map, b, sim.config);
  indexMonsters(d, b);
  return { config: sim.config, cfg: sim.config.battle, map: world.state.map, b, d, clock: world.clock };
}

/** Opens the battle for reading and changing, with its derived data up to date. Null outside a battle. */
export function openBattle(ctx: StepContext): Battle | null {
  const b = ctx.state.battle;
  const d = ctx.derived.battle;
  if (!b || !d) return null;
  refresh(d, ctx.state.map, b, ctx.config);
  indexMonsters(d, b);
  d.counts = null;
  return { ctx, config: ctx.config, cfg: ctx.config.battle, map: ctx.state.map, b, d, clock: ctx.world.clock, tick: ctx.world.clock.tick };
}

/**
 * Runs something that only looks at the battle, so that whatever is `counted` meanwhile is counted once. What does change
 * something in between has to say so with `changed`.
 */
export function counting<T>(g: Board, look: () => T): T {
  if (g.d.counts) return look();
  g.d.counts = new Map();
  try {
    return look();
  } finally {
    g.d.counts = null;
  }
}

/** Counts something: once while nobody changes anything (`counting`), else every time. What it gives is only to be read. */
export function counted<T>(g: Board, key: string, count: () => T): T {
  const { counts } = g.d;
  if (!counts) return count();
  const known = counts.get(key);
  if (known !== undefined) return known as T;
  const value = count();
  counts.set(key, value);
  return value;
}

/** Something is not as it was: nothing that was counted before holds any more. */
export function changed(g: Board): void {
  g.d.counts?.clear();
}

/** Call after every edit of the map or the deck objects. */
export function edited(g: Battle): void {
  refresh(g.d, g.map, g.b, g.config);
}

/** Whole ticks of a time in seconds. */
export function ticks(config: GameConfig, seconds: number): number {
  return Math.round(seconds * config.tickRate);
}

/** Thousandths of a walking-cost unit covered per tick at `tilesPerSecond`. */
export function paceOf(config: GameConfig, tilesPerSecond: number): number {
  return Math.round((tilesPerSecond * STRAIGHT_STEP * 1000) / config.tickRate);
}

export function at(g: Board, who: Stride): TileIndex {
  return who.y * g.d.width + who.x;
}

export function monsterDef(config: BattleConfig, m: Monster): MonsterDef {
  return config.monsters[m.def] as MonsterDef;
}

export function record(g: Battle): RaidRecord | undefined {
  return g.b.raid ? g.b.records[g.b.raid.index] : undefined;
}

/** Puts a mover on its way to a neighbouring tile. */
export function stride(who: Stride, dx: number, dy: number, cost: number): void {
  who.toX = who.x + dx;
  who.toY = who.y + dy;
  who.cost = cost;
}

/** Stops a mover where it stands. */
export function halt(who: Stride): void {
  who.toX = who.x;
  who.toY = who.y;
  who.cost = 0;
  who.progress = 0;
}

/**
 * Advances a step in progress by `pace`. True when the mover stands on a tile and may choose what to do next;
 * what is left of the tick's walking carries over into its next step.
 */
export function advance(who: Stride, pace: number): boolean {
  if (who.cost === 0) return true;
  who.progress += pace;
  if (who.progress < who.cost * 1000) return false;
  who.progress -= who.cost * 1000;
  who.x = who.toX;
  who.y = who.toY;
  who.cost = 0;
  return true;
}

/** Is a mover on the tile or stepping onto it? */
export function touches(g: Board, who: Stride, tile: TileIndex): boolean {
  return at(g, who) === tile || (who.cost > 0 && who.toY * g.d.width + who.toX === tile);
}

/** The otters still on their feet. */
export function standingOtters(b: BattleState): Otter[] {
  return b.otters.filter((o) => !o.down);
}

/** Has every otter on its feet this column marked ✕ (docs/design/work-goods-building.md, 1.10)? */
export function nobodyMay(g: Board, column: Column): boolean {
  return g.b.otters.every((o) => o.down || o.marks[column] === 'never');
}
