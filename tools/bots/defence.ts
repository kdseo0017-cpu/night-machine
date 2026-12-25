/**
 * The bots of the defence (walls and the shockwave launcher). Each is a plan of ./battlebots.ts, so it digs, builds and
 * fights as the sensible one does, and gives a few orders of its own on top:
 * - banded: the whole outer ring is drawn over with the wall of step 2 as soon as the steel reaches, before anything else
 *   takes it; the sensible list goes on with what is left.
 * - concrete: the sensible one, but it has concrete researched first. Turrets come before the research bench on its list;
 *   once the project is done, the outer walls are raised to concrete, corners first, then outward along the sides.
 * - wallsOnly: it plans no turret. It bands the ring, has concrete researched and raises the ring to it.
 * - shocks: the sensible one with the refinery and then the shockwave researched. It keeps as many charges as the rules
 *   allow, and in a raid an otter on a firing step fires when six or more monsters that are not held already stand
 *   before a wall of its step. It never sends an otter back for a second charge.
 * - grows: the sensible one that has the next tier of the generator researched first, keeps the components for it, orders
 *   it, joins a third module and goes on with four turrets more: what raids do to a base that grows.
 *
 * This file takes no value from ./battlebots.ts while it is loaded: that one calls `defencePlans` while it is.
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { createGameSim } from '../../src/sim';
import { at, readBattle } from '../../src/sim/battle/battle';
import { isOuterTile } from '../../src/sim/battle/derive';
import { raisePrice, raisedTo } from '../../src/sim/battle/raise';
import { shockCatch, shockProblem, stepWalls } from '../../src/sim/battle/shock';
import type { BattleState } from '../../src/sim/battle/types';
import type { GameCommand } from '../../src/sim/types';
import { spare, type Buy, type Plan } from './battlebots';

export type DefenceBot = 'banded' | 'concrete' | 'wallsOnly' | 'shocks' | 'grows';

export function defencePlans(sensible: readonly Buy[]): Record<DefenceBot, Plan> {
  const base = { buys: sensible, shale: 500, roams: true };
  return {
    banded: base,
    concrete: { ...base, finds: ['concrete', 'refinery', 'mortar'] },
    wallsOnly: { ...base, buys: sensible.filter((x) => x !== 'turret' && x !== 'mortar'), finds: ['concrete', 'refinery'], guns: -1 },
    shocks: { ...base, finds: ['refinery', 'shockwave', 'mortar'] },
    grows: { ...base, buys: [...sensible, 'turret', 'turret', 'turret', 'turret'], finds: ['refinery', 'generator2', 'mortar'] },
  };
}

/** The steps of the config's list each bot draws over the outer walls, in this order: 1 = bound stone, 2 = concrete. */
const DRAWS: Record<DefenceBot, readonly number[]> = { banded: [1], concrete: [2], wallsOnly: [1, 2], shocks: [], grows: [] };
/** Seconds before it draws on the same tile again, when the order came to nothing. */
const AGAIN = 30;
/** Monsters before a wall that are worth a charge. */
const CROWD = 6;

/** The outer wall tiles of all closed parts: corners first, then by the way to the nearest corner. */
export function ringOf(b: BattleState, width: number): number[] {
  const parts = [b.deck, ...b.joined];
  const { size } = b.deck;
  const within = (x: number, y: number): boolean => parts.some((d) => x >= d.x && y >= d.y && x < d.x + size && y < d.y + size);
  const ring: number[] = [];
  const corners: [number, number][] = [];
  for (const part of parts) {
    for (let i = 0; i < size * size; i++) {
      const [x, y] = [part.x + (i % size), part.y + Math.floor(i / size)];
      const tile = y * width + x;
      if (!isOuterTile(b, width, tile)) continue;
      ring.push(tile);
      if ((!within(x - 1, y) || !within(x + 1, y)) && (!within(x, y - 1) || !within(x, y + 1))) corners.push([x, y]);
    }
  }
  const far = (tile: number): number => Math.min(...corners.map(([x, y]) => Math.abs((tile % width) - x) + Math.abs(Math.floor(tile / width) - y)));
  return ring.sort((p, q) => far(p) - far(q) || p - q);
}

/** The order that draws the wall of a step over the first outer wall that can get better and can be paid, or null. */
function draw(world: World, config: GameConfig, steps: readonly number[], asked: Map<number, number>): GameCommand | null {
  const b = world.state.battle;
  if (!b || b.raid) return null;
  const { battle } = config;
  const { width, base } = world.state.map;
  const ring = ringOf(b, width);
  for (const step of steps) {
    const wall = battle.walls.steps[step];
    if (!wall || (wall.needs !== '' && !b.research.done.includes(wall.needs))) continue;
    let waits = false;
    for (const tile of ring) {
      const stands = base[String(tile)];
      if (!stands || stands.wrecked || b.jobs.some((j) => j.tile === tile && j.layer === 'base')) continue;
      const to = raisedTo(battle, stands.def, wall.wall);
      if (to === '' || world.clock.tick - (asked.get(tile) ?? -Infinity) < AGAIN * config.tickRate) continue;
      const price = raisePrice(battle, stands.def, to);
      if (!Object.keys(price).every((item) => spare(b, config, item) >= (price[item] ?? 0))) {
        waits = true;
        continue;
      }
      asked.set(tile, world.clock.tick);
      return { type: 'build.place', def: wall.wall, tile, turned: false };
    }
    // The ring gets one step all around before the next one is begun.
    if (waits) return null;
  }
  return null;
}

/** The charge target, and in a raid the shot of an otter that has enough before one of its walls. */
function shocks(world: World, config: GameConfig, read: () => ReturnType<typeof readBattle>): GameCommand | null {
  const b = world.state.battle;
  if (!b) return null;
  const { charge, perGear } = config.battle.shock;
  if (!b.raid) {
    const target = b.targets[charge];
    const amount = perGear * b.otters.length;
    const needs = config.battle.objects.workbench?.device?.recipes?.[charge]?.needs ?? '';
    return world.clock.tick % 30 === 15 && target && target.amount !== amount && b.research.done.includes(needs) ? { type: 'target.set', item: charge, amount, noLimit: false } : null;
  }
  if (b.monsters.length < CROWD || !b.otters.some((o) => o.charge !== '')) return null;
  const g = read();
  if (!g) return null;
  for (const o of b.otters) {
    if (shockProblem(g, o)) continue;
    const [best] = stepWalls(g, o)
      .map((wall) => ({ wall, n: shockCatch(g, at(g, o), wall).filter((m) => m.stunnedUntil <= world.clock.tick).length }))
      .sort((p, q) => q.n - p.n || p.wall - q.wall);
    if (best && best.n >= CROWD) return { type: 'otter.shock', otter: o.id, wall: best.wall };
  }
  return null;
}

/** The components the next tier takes, and the order for it once all goods are there. */
function upgrade(world: World, config: GameConfig): GameCommand | null {
  const b = world.state.battle;
  const next = b && config.battle.growth.tiers[b.tier];
  if (!b || !next || !b.research.done.includes(next.needs) || b.jobs.some((j) => j.kind === 'upgrade')) return null;
  const short = Object.keys(next.cost).filter((item) => spare(b, config, item) < (next.cost[item] ?? 0));
  if (short.length === 0) return { type: 'generator.upgrade' };
  const item = short.find((x) => b.targets[x]?.noLimit === false && (b.targets[x]?.amount ?? 0) < (next.cost[x] ?? 0));
  return item ? { type: 'target.set', item, amount: next.cost[item] ?? 0, noLimit: false } : null;
}

/** The bot with its orders for the defence on top; any other bot comes back as it is. */
export function withDefence(name: string, config: GameConfig, inner: (world: World) => GameCommand[]): (world: World) => GameCommand[] {
  if (!Object.prototype.hasOwnProperty.call(DRAWS, name)) return inner;
  const steps = DRAWS[name as DefenceBot];
  const asked = new Map<number, number>();
  // For reading only: its own derived data of the world, which the game never sees.
  const sim = name === 'shocks' ? createGameSim(config) : null;
  return (world) => {
    const own = inner(world);
    // Halfway between two orders of the plan, so that the same goods are not promised twice.
    const more = sim ? shocks(world, config, () => readBattle(sim, world)) : world.clock.tick % 30 !== 15 ? null : name === 'grows' ? upgrade(world, config) : draw(world, config, steps, asked);
    return more ? [...own, more] : own;
  };
}
