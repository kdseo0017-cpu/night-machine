/** The three ways to order what a machine makes [director 2026-12-25]: so many, until there are so many, without end. Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type Column, type MakeWay } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { CROP_LIMIT, cropGoal } from './crops';
import { deviceStatus, nextPiece } from './devices';
import { plainOnly, stockOf } from './food';
import { BARE, bench, CORNERS, eventsOf, give, have, HOUSE, putObject, setAll, type Bench } from './testHelpers';
import type { GameCommand, GameEvent } from '../types';
import type { DeckObject } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const DAY = B.time.hoursPerDay * HOUR;
const LIGHT: Partial<BattleConfig> = { ...BARE, era: { ...B.era, on: false } };
const { recipes } = B.objects.workbench!.device!;
const [PART, GUN, TUBE] = ['component', 'turret', 'mortar'] as const;
const steelOf = (item: string): number => recipes![item]!.takes.steel!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const thing = (t: Bench, id: number): DeckObject => t.b.objects.find((o) => o.id === id)!;
const order = (item: string, way: MakeWay, amount = 0): GameCommand => ({ type: 'target.set', item, way, amount });
const left = (t: Bench, item: string): number => t.b.targets[item]!.count;
const made = (events: GameEvent[]): string[] => eventsOf(events, 'device.made').map((e) => e.item);

/** In the morning, with everybody at the crafting and nothing on order. */
function crafting(def: string, goods: Record<string, number>, places: readonly (readonly [number, number])[] = [[6, 1]]): { t: Bench; shops: DeckObject[] } {
  const t = bench(1, { ...LIGHT, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, turrets: [], objects: HOUSE.objects.filter((o) => ['heart', 'bed'].includes(o.def)), research: ['mortar', 'refinery'] } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = (['crafting', 'construction', 'hauling'] as Column[]).includes(c) ? 'normal' : 'never';
  for (const target of Object.values(t.b.targets)) Object.assign(target, { way: 'count', amount: 0 });
  const shops = places.map(([x, y]) => putObject(t, def, x, y)).map((id) => thing(t, id));
  const spots = [[6, 6], [6, 5], [6, 4], [2, 6], [2, 5], [1, 7]] as const;
  let i = 0;
  for (const [item, amount] of Object.entries(goods)) {
    for (let rest = amount; rest > 0; i++) {
      const n = Math.min(rest, Math.floor(B.goods.floorVolume / B.items[item]!.volume));
      const [x, y] = spots[i]!;
      give(t, { tile: t.at(x, y) }, item, n);
      rest -= n;
    }
  }
  return { t, shops };
}

describe('so many', () => {
  it('that many more are made whatever lies aboard, the number goes down with each, and then the machine rests', () => {
    const { t, shops: [smelter] } = crafting('smelter', { ore: 20, steel: 9 });
    t.step(order('steel', 'count', 3));
    for (const n of [2, 1, 0]) {
      t.until(() => left(t, 'steel') === n, HOUR);
      expect(t.b.made.steel! - 9).toBe(3 - n);
    }
    t.run(HOUR);
    expect([have(t, 'steel'), left(t, 'steel'), deviceStatus(board(t), smelter!)]).toEqual([12, 0, 'enough']);
    // What is used up is not made again. The same order can be given once more.
    t.step(order('steel', 'count', 1));
    t.until(() => left(t, 'steel') === 0, HOUR);
    t.run(HOUR);
    expect(have(t, 'steel')).toBe(13);
  });

  it('two machines never make one too many between them', () => {
    const { t } = crafting('smelter', { ore: 40 }, [[6, 1], [1, 5]]);
    t.step(order('steel', 'count', 5));
    t.until(() => left(t, 'steel') === 0, DAY);
    t.run(HOUR);
    expect(t.b.made.steel).toBe(5);
  });

  it('what a plan waits for is made beside it and does not count', () => {
    const { t } = crafting('workbench', { steel: 3 * steelOf(GUN) });
    t.step(order(GUN, 'count', 2), { type: 'build.place', def: GUN, tile: t.at(0, 3), turned: false });
    const mounted = (): boolean => Object.keys(t.world.state.map.mount).length === 1;
    t.until(() => (t.b.made[GUN] ?? 0) === 1, DAY);
    expect(left(t, GUN)).toBe(2);
    t.until(() => mounted() && left(t, GUN) === 0, DAY);
    t.run(HOUR);
    expect([t.b.made[GUN], have(t, GUN)]).toEqual([3, 2]);
  });

  it('a piece that is begun is finished whatever is ordered meanwhile, and the number never falls below none', () => {
    const { t, shops: [shop] } = crafting('workbench', { steel: 2 * steelOf(GUN) });
    t.step(order(GUN, 'count', 2));
    t.until(() => shop!.progress > 0, HOUR);
    t.step(order(GUN, 'count', 0));
    t.until(() => t.b.made[GUN] === 1, DAY);
    t.run(HOUR);
    expect([t.b.made[GUN], left(t, GUN)]).toEqual([1, 0]);
  });
});

describe('the ways', () => {
  it('each keeps its number, and only what changes something is taken', () => {
    const { t } = crafting('smelter', {});
    t.step(order('steel', 'stock', 7), order('steel', 'count', 4), order('steel', 'endless'));
    expect(t.b.targets.steel).toMatchObject({ way: 'endless', amount: 7, count: 4 });
    expect(t.reason(order('steel', 'endless', 5))).toBe('unchanged');
    expect(t.reason(order('steel', 'count', 4))).toBeNull();
    expect(t.reason(order('steel', 'count', 4))).toBe('unchanged');
    expect(t.reason(order('steel', 'count', D.targets.steel!.most + 1))).toBe('badPayload');
    expect(t.reason({ ...order('steel', 'count', 1), way: 'often' } as unknown as GameCommand)).toBe('badPayload');
    expect(t.reason(order('shale', 'count', 1))).toBe('unknownItem');
  });

  it('one that is laid aside asks for nothing in any way, keeps its numbers and place, and holds up none behind it', () => {
    const { t } = crafting('workbench', { steel: 2 * steelOf(GUN) });
    t.step(order(TUBE, 'count', 1), order(GUN, 'count', 2), { type: 'target.pause', item: TUBE, on: true });
    // The mortar lacks components: while its order runs, the steel is kept for it.
    t.until(() => left(t, GUN) === 1, DAY);
    for (const [way, amount] of [['stock', 1], ['endless', 0]] as const) {
      t.step(order(TUBE, way, amount));
      t.run(HOUR);
      expect([t.b.made[TUBE] ?? 0, t.b.targets[TUBE]!.paused]).toEqual([0, true]);
    }
    t.until(() => left(t, GUN) === 0, DAY);
    expect(t.b.targets[TUBE]).toMatchObject({ way: 'endless', amount: 1, count: 1 });
  });

  it('a stock is filled up again, so many is not, and without end nothing is ever enough', () => {
    const { t, shops: [smelter] } = crafting('smelter', { ore: 60 });
    const spend = (): void => {
      for (const goods of [...Object.values(t.b.stock), smelter!.holds]) {
        t.b.used.steel = (t.b.used.steel ?? 0) + (goods.steel ?? 0);
        delete goods.steel;
      }
    };
    const idle = (): boolean => t.b.otters.every((o) => !o.carry && !o.haul);
    for (const [way, again] of [['count', 0], ['stock', 3]] as const) {
      const before = t.b.made.steel ?? 0;
      t.step(order('steel', way, 3));
      t.until(() => (t.b.made.steel ?? 0) === before + 3 && idle(), DAY);
      spend();
      t.run(2 * HOUR);
      expect(t.b.made.steel! - before - 3, way).toBe(again);
      t.until(idle, HOUR);
      spend();
    }
    t.step(order('steel', 'endless'));
    t.run(3 * HOUR);
    expect(stockOf(board(t), 'steel')).toBeGreaterThan(6);
    expect(t.b.targets.steel!.resting).toBe(false);
  });

  it('pieces that an otter carries from one place to another are aboard: none is begun in their place', () => {
    // Found by random orders: with a stock of six ordered and all six in an otter's hands the bench began a seventh for a plan.
    const { t, shops: [shop] } = crafting('workbench', { steel: 2 * steelOf(PART) });
    const [o] = t.b.otters;
    t.step(order(PART, 'stock', 6), { type: 'debug.goods', item: PART, amount: 6 }, { type: 'build.place', def: 'flame', tile: t.at(0, 3), turned: false });
    for (const goods of Object.values(t.b.stock)) delete goods[PART];
    expect(nextPiece(board(t), shop!).item).toBe(PART);
    Object.assign(o!, { carry: { item: PART, amount: 6, fresh: 1 }, haul: { item: PART, amount: 6, picks: [], to: { at: 'tile', id: t.at(6, 2) } } });
    expect(nextPiece(board(t), shop!).item).toBe('');
  });

  it('a new game asks for a stock of what is used up, and for so many of what is set up', () => {
    const ways = (way: MakeWay): string[] => Object.keys(D.targets).filter((item) => D.targets[item]!.way === way);
    expect(ways('count')).toEqual([PART, GUN, TUBE, 'flame', 'autocannon']);
    expect(ways('endless')).toEqual([]);
    const t = bench(1, LIGHT);
    for (const [item, { way, amount }] of Object.entries(D.targets)) if (HOUSE.targets[item] === undefined) expect(t.b.targets[item], item).toMatchObject({ way, amount, count: 0 });
  });

  it('a crop can be harvested without end', () => {
    const t = bench(1, LIGHT);
    const own = cropGoal(board(t), 'mushroom');
    t.step({ type: 'crop.limit', def: 'mushroom', amount: CROP_LIMIT.endless });
    expect(cropGoal(board(t), 'mushroom')).toBe(Infinity);
    expect(t.reason({ type: 'crop.limit', def: 'mushroom', amount: CROP_LIMIT.endless })).toBe('unchanged');
    expect(t.reason({ type: 'crop.limit', def: 'mushroom', amount: CROP_LIMIT.endless - 1 })).toBe('badPayload');
    t.step({ type: 'crop.limit', def: 'mushroom', amount: CROP_LIMIT.crew });
    expect(cropGoal(board(t), 'mushroom')).toBe(own);
  });

  it('a save keeps the orders, and goes on in the same way', () => {
    const { t } = crafting('workbench', { steel: steelOf(GUN) + 2 * steelOf(PART) });
    t.step(order(PART, 'count', 2), order(GUN, 'count', 1));
    t.run(HOUR);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < HOUR; i++) t.sim.step(copy as typeof t.world, []);
    t.run(HOUR);
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

// Not decided by the director: Claude's readings, for testing.
describe('several orders at one bench', () => {
  it('the one that was given first is finished first; one that is only changed keeps its place', () => {
    for (const [first, second] of [[PART, GUN], [GUN, PART]] as const) {
      const { t } = crafting('workbench', { steel: 2 * steelOf(first) + steelOf(second) });
      t.step(order(first, 'count', 1), order(second, 'count', 1), order(first, 'count', 2));
      const events = t.until(() => left(t, first) + left(t, second) === 0, DAY);
      expect(made(events)).toEqual([first, first, second]);
    }
  });

  it('one that was taken back and is given again stands at the end', () => {
    const { t } = crafting('workbench', { steel: steelOf(PART) + steelOf(GUN) });
    t.step(order(GUN, 'count', 1), order(PART, 'count', 1), order(GUN, 'count', 0), order(GUN, 'count', 1));
    expect(made(t.until(() => left(t, PART) + left(t, GUN) === 0, DAY))).toEqual([PART, GUN]);
  });

  it('a later one takes nothing that one before it lacks', () => {
    // Enough for components, and too little for the turret that was ordered first.
    const { t, shops: [shop] } = crafting('workbench', { steel: steelOf(GUN) - 1 });
    expect(steelOf(PART)).toBeLessThan(steelOf(GUN));
    t.step(order(GUN, 'count', 1), order(PART, 'count', 1));
    t.run(HOUR);
    expect([t.b.made[PART] ?? 0, deviceStatus(board(t), shop!), nextPiece(board(t), shop!).for]).toEqual([0, 'noInput', GUN]);
    give(t, { tile: t.at(1, 1) }, 'steel', 1 + steelOf(PART));
    expect(made(t.until(() => left(t, PART) === 0, DAY))).toEqual([GUN, PART]);
  });

  it('but what the one before it is made of is made', () => {
    const parts = recipes![TUBE]!.takes[PART]!;
    const { t } = crafting('workbench', { steel: 2 * steelOf(PART), [PART]: parts - 2 });
    t.step(order(TUBE, 'count', 1), order(PART, 'count', 2));
    t.until(() => left(t, PART) === 0, DAY);
    give(t, { tile: t.at(1, 1) }, 'steel', steelOf(TUBE));
    t.until(() => left(t, TUBE) === 0, DAY);
  });

  it('those without an end come after all others, first what there is least of', () => {
    const { t } = crafting('workbench', { steel: steelOf(GUN) + 3 * steelOf(PART), [PART]: 1 });
    t.step(order(PART, 'endless'), order(GUN, 'endless'), order(PART, 'count', 1));
    t.until(() => left(t, PART) === 0, DAY);
    t.step(order(PART, 'endless'));
    // Two components are aboard, and no turret.
    expect(made(t.until(() => t.b.made[GUN] === 1, DAY))).toEqual([GUN]);
  });
});

describe('dishes', () => {
  it('while food is short plain ones are cooked in place of so many better ones, and count for them', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: B.time.workFrom, crops: [], goods: { mushroom: 20 }, targets: {} } });
    putObject(t, 'stove', 6, 5);
    setAll(t, { hunger: 100, rest: 100 });
    for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === 'cooking' ? 'normal' : 'never';
    t.step(order('fineMeal', 'count', 2));
    expect(plainOnly(board(t))).toBe(true);
    const events = t.until(() => left(t, 'fineMeal') === 0, DAY);
    expect(made(events)).toEqual([D.food.plain, D.food.plain]);
  });
});
