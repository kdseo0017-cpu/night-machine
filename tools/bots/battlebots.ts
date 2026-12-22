/**
 * Bots that play build 1 through the player's commands. A bot is a plain function of the world plus a little memory of
 * its own; it draws no random numbers and never looks at what the screen would not show (the hidden adjustment, the
 * time of the next raid).
 *
 * All of them pull the lever at the alarm, raise it afterwards, have everything repaired, leave a little before the
 * dark if there is fuel, and anchor again in the light. They differ in what they dig and build:
 * - sensible: a smelter, then turrets, racks and a mortar, but no more turrets than the generator can make use of; ore
 *   early, shale in time for the dark.
 * - twoDrills: the same with a second drill early on (for reference).
 * - noShale: the same, but it never digs shale.
 * - turrets: a smelter, and every other piece of steel goes into turrets; it turns to shale on the last day and a half.
 * - digger: digs shale all the time and builds nothing.
 * - idle: gives no order but the lever, repairs and the departure (for reference).
 */
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import type { BattleState } from '../../src/sim/battle/types';
import { calendarTick, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { total } from '../../src/sim/battle/goods';
import type { GameCommand } from '../../src/sim/types';

export type BotName = 'sensible' | 'twoDrills' | 'noShale' | 'turrets' | 'digger' | 'idle';

type Buy = 'smelter' | 'drill' | 'materialRack' | 'turret' | 'mortar';

interface Plan {
  /** Bought in this order. */
  buys: readonly Buy[];
  /** Goes on buying the last one for good. */
  more?: boolean;
  /** Pieces of shale to have aboard when the dark begins, and drilling days kept in hand for them. 0 = never digs any. */
  shale: number;
  spareDays: number;
}

const SENSIBLE: readonly Buy[] = ['smelter', 'turret', 'turret', 'materialRack', 'materialRack', 'turret', 'turret', 'mortar', 'materialRack', 'turret', 'turret'];

const PLANS: Record<BotName, Plan | null> = {
  sensible: { buys: SENSIBLE, shale: 500, spareDays: 1 },
  twoDrills: { buys: ['smelter', 'turret', 'drill', ...SENSIBLE.slice(2)], shale: 500, spareDays: 1 },
  noShale: { buys: SENSIBLE, shale: 0, spareDays: 0 },
  turrets: { buys: ['smelter', 'turret'], more: true, shale: 500, spareDays: -2 },
  digger: { buys: [], shale: Number.POSITIVE_INFINITY, spareDays: 0 },
  idle: null,
};
export const BOTS = Object.keys(PLANS) as readonly BotName[];

type Spot = readonly [x: number, y: number, turned?: boolean];

/** Wall tiles for new turrets, in the order they are filled (deck coordinates): corners, middles, then around. */
const WALLS: readonly Spot[] = [
  [0, 0],
  [8, 8],
  [4, 0],
  [8, 4],
  [4, 8],
  [0, 4],
  [2, 0],
  [8, 2],
  [0, 6],
  [6, 0],
  [8, 6],
  [2, 8],
  [0, 2],
];

/** Floor for what stands on it. */
const FLOORS: Record<string, readonly Spot[]> = {
  smelter: [[6, 2]],
  drill: [[1, 5]],
  materialRack: [
    [7, 3],
    [6, 7],
    [1, 3],
    [2, 3],
  ],
};

/** Seconds a person takes to react to the alarm and to the end of a raid. */
const REACT = 2;
/** Seconds before the dark at which it leaves: folding takes five of them. */
const LEAVE = 20;
/** Hours an otter gets through at the drill in a day, walking and carrying left out. */
const DIG_HOURS = 10;

export function battleBot(name: BotName, config: GameConfig): (world: World) => GameCommand[] {
  const plan = PLANS[name];
  const { battle } = config;
  let bought = 0;
  let since = 0;
  let phase = '';
  let repaired = false;
  let dig = 'ore';
  let planned = 0;
  return (world) => {
    const b = world.state.battle;
    if (!b) return [];
    const now = `${b.raid ? 'raid' : 'calm'} ${b.leverDown ? 'down' : 'up'}`;
    if (now !== phase) {
      phase = now;
      since = world.clock.tick;
      repaired = false;
    }
    const waited = (world.clock.tick - since) / config.tickRate;
    if (b.raid) return !b.leverDown && waited >= REACT ? [{ type: 'lever.set', down: true }] : [];
    if (b.leverDown) return waited >= REACT ? [{ type: 'lever.set', down: false }] : [];
    if (!repaired) {
      repaired = true;
      const { base, mount } = world.state.map;
      const broken = Object.keys(b.damage).length > 0 || [...Object.values(base), ...Object.values(mount)].some((x) => x.wrecked);
      if (broken) return [{ type: 'repair.all' }];
    }

    const sky = skyAt(config, calendarTick(b, world.clock));
    const { phase: drive } = b.travel;
    if (drive === 'anchored' && (sky.dark || sky.toDark <= LEAVE * config.tickRate) && total(b, battle.fuel.item) > 0) return [{ type: 'travel.set', moving: true }];
    if (drive === 'moving' && !sky.dark && sky.toDark > 24 * hourTicks(config)) return [{ type: 'travel.set', moving: false }];
    if (!plan || world.clock.tick % 30 !== 0 || sky.dark) return [];

    const drills = b.objects.filter((o) => battle.objects[o.def]?.device?.crewed);
    // Decided once a day, when work begins; back to ore as soon as there is enough.
    if (plan.shale <= total(b, battle.fuel.item)) dig = 'ore';
    else if (planned !== sky.day && sky.hour >= battle.time.workFrom) {
      planned = sky.day;
      dig = whatToDig(b, plan, drills.length, sky.toDark / hourTicks(config) / 24, battle.fuel.item, battle.objects.drill?.device?.perHour ?? 0);
    }
    const wrong = drills.find((o) => o.makes !== dig);
    if (wrong) return [{ type: 'device.make', object: wrong.id, item: dig }];

    const buy = plan.buys[plan.more ? Math.min(bought, plan.buys.length - 1) : bought];
    const command = buy && purchase(world, config, buy);
    if (!command) return [];
    bought++;
    return [command];
  };
}

/** Ore for as long as the shale can still be dug in time. */
function whatToDig(b: BattleState, plan: Plan, drills: number, daysLeft: number, fuel: string, perHour: number): string {
  const lacking = plan.shale - total(b, fuel);
  if (plan.shale === 0 || lacking <= 0) return 'ore';
  return lacking / (drills * DIG_HOURS * perHour) + plan.spareDays >= daysLeft ? fuel : 'ore';
}

/** Steel nobody has plans for yet. */
function spare(b: BattleState, item: string): number {
  return total(b, item) - b.jobs.reduce((sum, j) => sum + (j.cost[item] ?? 0), 0);
}

/** The order that builds it now, or null while the goods do not reach or there is no place left. */
function purchase(world: World, config: GameConfig, buy: Buy): GameCommand | null {
  const b = world.state.battle;
  if (!b) return null;
  const { structures, objects } = config.battle;
  const cost = structures[buy]?.cost ?? objects[buy]?.cost ?? {};
  if (Object.keys(cost).some((item) => spare(b, item) < (cost[item] ?? 0))) return null;
  const { map } = world.state;
  for (const [x, y, turned] of FLOORS[buy] ?? WALLS) {
    const tile = (b.deck.y + y) * map.width + b.deck.x + x;
    if (b.jobs.some((j) => j.tile === tile)) continue;
    const taken = FLOORS[buy] ? b.objects.some((o) => o.tile === tile) : map.mount[String(tile)] !== undefined || map.base[String(tile)]?.wrecked !== false;
    if (!taken) return { type: 'build.place', def: buy, tile, turned: turned ?? false };
  }
  return null;
}
