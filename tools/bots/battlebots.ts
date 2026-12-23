/**
 * Bots that play the game through the player's commands. A bot is a plain function of the world plus a little memory of
 * its own; it draws no random numbers and never looks at what the screen would not show (the hidden adjustment, the
 * time of the next raid).
 *
 * All of them pull the lever at the alarm, raise it afterwards, have everything repaired, leave a little before the
 * dark if there is fuel, and anchor again in the light. They differ in what they dig and build, and in how they treat
 * their otters:
 * - sensible: a smelter, then turrets, racks and a mortar, but no more turrets than the generator can make use of; ore
 *   early, shale in time for the dark. When all of it stands and it has seen a dark era through, it joins a second module, closes it with walls and a door,
 *   and puts turrets on them. It leaves the drill off while there is ore and shale enough, so that ore nobody needs
 *   never takes the room for the shale of the next dark era.
 * - noCook: the same, but its stock targets for both meals are 0 from the start.
 * - noShale: the same, but it never digs shale.
 * - overwork: the same, with every otter on overwork all the time.
 * - oneModule: the same, but it never buys the second module; everything else on its list follows at once.
 * - twoDrills: the sensible one with a second drill early on (for reference).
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

export type BotName = 'sensible' | 'noCook' | 'noShale' | 'overwork' | 'oneModule' | 'twoDrills' | 'turrets' | 'digger' | 'idle';

type Buy = 'smelter' | 'drill' | 'materialRack' | 'turret' | 'mortar' | 'module';

interface Plan {
  /** Bought in this order. */
  buys: readonly Buy[];
  /** Goes on buying the last one for good. */
  more?: boolean;
  /** Pieces of shale to have aboard when the dark begins, and drilling days kept in hand for them. 0 = never digs any. */
  shale: number;
  spareDays: number;
  /** Its stock targets for meals are 0. */
  noMeals?: boolean;
  overwork?: boolean;
}

const SENSIBLE: readonly Buy[] = ['smelter', 'turret', 'turret', 'materialRack', 'materialRack', 'turret', 'turret', 'mortar', 'materialRack', 'turret', 'turret', 'module', 'turret', 'turret', 'turret', 'turret'];

const PLANS: Record<BotName, Plan | null> = {
  sensible: { buys: SENSIBLE, shale: 500, spareDays: 1 },
  noCook: { buys: SENSIBLE, shale: 500, spareDays: 1, noMeals: true },
  overwork: { buys: SENSIBLE, shale: 500, spareDays: 1, overwork: true },
  oneModule: { buys: SENSIBLE.filter((x) => x !== 'module'), shale: 500, spareDays: 1 },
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
  smelter: [[5, 6, true]],
  drill: [[2, 7, true]],
  materialRack: [
    [7, 3],
    [6, 7],
    [7, 6],
    [3, 6],
  ],
};

/** How far along a face the second module may be pushed, in the order in which it is tried. */
const SHIFTS = [0, 1, -1, 2, -2, 3, -3] as const;
const SIDES = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

/** Seconds a person takes to react to the alarm and to the end of a raid. */
const REACT = 2;
/** Seconds before the dark at which it leaves: folding takes five of them. */
const LEAVE = 20;
/** Stone to have aboard for a second module: walls, a door, and some for repairs. */
const MODULE_STONE = 330;
/** Ore aboard that is enough: the smelter keeps up with the drill, so there is more only when steel is at its target. */
const MUCH_ORE = 60;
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
  let tried = 0;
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
    if (plan?.noMeals) {
      const item = Object.keys(battle.day.targets).find((x) => battle.day.items[x] && b.targets[x]?.amount !== 0);
      if (item) return [{ type: 'target.set', item, amount: 0, noLimit: false }];
    }
    if (plan?.overwork) {
      const fresh = b.otters.find((o) => !o.down && o.activity !== 'overwork');
      if (fresh) return [{ type: 'otter.activity', otter: fresh.id, activity: 'overwork' }];
    }
    if (!plan || world.clock.tick % 30 !== 0) return [];
    // Stone only comes in while the machine runs: the walls of the new part are gathered in the dark before it.
    const collector = b.objects.find((o) => (battle.objects[o.def]?.device?.stockLimit ?? null) !== null);
    const usual = battle.objects[collector?.def ?? '']?.device?.stockLimit ?? 0;
    const stone = plan.buys.includes('module') && !b.joined.some((m) => m.closed) ? Math.max(MODULE_STONE, usual) : usual;
    if (collector && drive === 'moving' && collector.limit !== stone) return [{ type: 'device.limit', object: collector.id, amount: stone }];
    if (sky.dark) return [];
    const wall = closeModule(world, config);
    if (wall) return [wall];

    const drills = b.objects.filter((o) => battle.objects[o.def]?.device?.column === 'mining');
    // Decided once a day, when work begins; back to ore as soon as there is enough.
    const fuelled = plan.shale * (1 + b.joined.length / 2) <= total(b, battle.fuel.item);
    if (fuelled) dig = 'ore';
    else if (planned !== sky.day && sky.hour >= battle.time.workFrom) {
      planned = sky.day;
      dig = whatToDig(b, plan, drills.length, sky.toDark / hourTicks(config) / 24, battle.fuel.item, battle.objects.drill?.device?.perHour ?? 0);
    }
    const much = plan.shale > 0 && total(b, 'ore') >= MUCH_ORE;
    if (much && !fuelled) dig = battle.fuel.item;
    const idle = much && fuelled;
    const other = drills.find((o) => o.on === idle);
    if (other) return [{ type: 'device.power', object: other.id, on: !idle }];
    const wrong = drills.find((o) => o.makes !== dig);
    if (wrong) return [{ type: 'device.make', object: wrong.id, item: dig }];

    const buy = plan.buys[plan.more ? Math.min(bought, plan.buys.length - 1) : bought];
    if (buy === 'module') {
      if (b.joined.length > 0) bought++;
      else if (drive === 'anchored' && !b.jobs.some((j) => j.layer === 'deck') && spare(b, 'steel') >= (battle.day.module.cost.steel ?? 0) && b.era.survived > 0 && sky.toDark > 3 * 24 * hourTicks(config)) {
        // Red under the pointer (a rock) means the next place.
        const [dx, dy] = SIDES[Math.floor(tried / SHIFTS.length) % SIDES.length] as readonly [number, number];
        const shift = SHIFTS[tried % SHIFTS.length] as number;
        tried++;
        return [{ type: 'module.place', tile: (b.deck.y + dy * b.deck.size + shift * dx * dx) * world.state.map.width + b.deck.x + dx * b.deck.size + shift * dy * dy }];
      }
      return [];
    }
    const command = buy && purchase(world, config, buy);
    if (!command) return [];
    bought++;
    return [command];
  };
}

/** Ore for as long as the shale can still be dug in time. */
function whatToDig(b: BattleState, plan: Plan, drills: number, daysLeft: number, fuel: string, perHour: number): string {
  // With a second module the same drive takes half as much again.
  const lacking = plan.shale * (1 + b.joined.length / 2) - total(b, fuel);
  if (plan.shale === 0 || lacking <= 0) return 'ore';
  return lacking / (drills * DIG_HOURS * perHour) + plan.spareDays >= daysLeft ? fuel : 'ore';
}

/** Walls around the second module, one after the other as there is stone, and a door through the old hull. */
function closeModule(world: World, config: GameConfig): GameCommand | null {
  const b = world.state.battle;
  const m = b?.joined.find((x) => !x.closed);
  if (!b || !m || b.travel.phase !== 'anchored') return null;
  const { width, base } = world.state.map;
  const { size } = b.deck;
  const inside = (x: number, y: number): boolean => [b.deck, ...b.joined].some((d) => x >= d.x && y >= d.y && x < d.x + size && y < d.y + size);
  const { structures } = config.battle;
  const buy = (def: 'wall' | 'door', tile: number): GameCommand | null => (spare(b, 'stone') >= (structures[def]?.cost.stone ?? 0) ? { type: 'build.place', def, tile, turned: false } : null);
  const planned = (tile: number): boolean => b.jobs.some((j) => j.tile === tile);
  // The way in: where the inner tiles of both parts face each other, nearest to the middle.
  const dx = Math.sign(Math.abs(m.x - b.deck.x) >= size ? m.x - b.deck.x : 0);
  const dy = dx === 0 ? Math.sign(m.y - b.deck.y) : 0;
  const { mount } = world.state.map;
  const joint: number[] = [];
  for (let i = 1; i < size - 1; i++) {
    const x = dx > 0 ? b.deck.x + size - 1 : dx < 0 ? b.deck.x : b.deck.x + i;
    const y = dy > 0 ? b.deck.y + size - 1 : dy < 0 ? b.deck.y : b.deck.y + i;
    if (inside(x + 2 * dx, y + 2 * dy) && inside(x + 2 * dx + dy, y + 2 * dy + dx) && inside(x + 2 * dx - dy, y + 2 * dy - dx)) joint.push(y * width + x);
  }
  const far = (t: number): number => Math.abs(2 * joint.indexOf(t) - joint.length + 1);
  // A wall that carries a turret stays one.
  const open = joint.some((t) => base[String(t)]?.door || planned(t));
  const gate = joint.filter((t) => !mount[String(t)]).sort((p, q) => far(p) - far(q) || p - q)[0];
  if (!open && gate !== undefined) return buy('door', gate);
  if (b.jobs.length > 15) return null;
  for (let i = 0; i < size * size; i++) {
    const [tx, ty] = [m.x + (i % size), m.y + Math.floor(i / size)];
    const tile = ty * width + tx;
    if (base[String(tile)] || planned(tile)) continue;
    if (SIDES.some(([ax, ay]) => !inside(tx + ax, ty + ay))) return buy('wall', tile);
  }
  return null;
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
  const spots = [b.deck, ...b.joined].flatMap((part) => (FLOORS[buy] ?? WALLS).map(([x, y, turned]) => ({ tile: (part.y + y) * map.width + part.x + x, turned })));
  for (const { tile, turned } of spots) {
    if (b.jobs.some((j) => j.tile === tile)) continue;
    const taken = FLOORS[buy] ? b.objects.some((o) => o.tile === tile) : map.mount[String(tile)] !== undefined || map.base[String(tile)]?.wrecked !== false;
    if (!taken) return { type: 'build.place', def: buy, tile, turned: turned ?? false };
  }
  return null;
}
