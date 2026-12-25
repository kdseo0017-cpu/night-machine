/** Who works at what, stock targets, food, rooms, care and the second module (docs/design, build 2). Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import type { Column, Mark } from '../../config/day';
import { readBattle } from './battle';
import { roomAt } from './derive';
import { deviceStatus, homePower, readFuel } from './devices';
import { foodDays, plainOnly, restartAt, stockOf } from './food';
import { checkBattle } from './invariants';
import { jobWaits } from './jobs';
import { bench, CORNERS, disarm, eventsOf, fell, free, give, have, NO_RACKS, objectOf, putBuilding, putObject, setAll, setCrop, stageRaid, store, type Bench, BARE, HOUSE, MILL, giving } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
const statusOf = (t: Bench, id: number) => deviceStatus(board(t), t.b.objects.find((o) => o.id === id)!);
/** Everybody never does anything but this. */
function only(t: Bench, marks: Partial<Record<Column, Mark>>, crew: readonly Otter[] = t.b.otters): void {
  for (const o of crew) for (const c of Object.keys(o.marks) as Column[]) o.marks[c] = marks[c] ?? 'never';
}
const withStart = (over: Partial<StartDef>, more: Partial<BattleConfig> = {}): Partial<BattleConfig> => ({ ...LIGHT, start: { ...CORNERS, ...over }, ...more });

describe('the work table', () => {
  it('the best mark goes first; equal marks go by the order of the columns', () => {
    const t = bench(1, withStart({ goods: { ore: 40 } }));
    const smelter = putObject(t, 'smelter', 5, 6, true);
    const [a, b, c] = t.b.otters as [Otter, Otter, Otter];
    only(t, {});
    only(t, { research: 'normal', crafting: 'first' }, [a]);
    only(t, { research: 'normal', crafting: 'normal' }, [b]);
    t.run(20);
    expect([a.device, b.device, c.device]).toEqual([smelter, objectOf(t, 'mill').id, -1]);
  });

  it('a helper gives its place to one with a better mark, and goes on to something else', () => {
    const t = bench(1, LIGHT);
    const mill = objectOf(t, 'mill');
    const [a, b] = t.b.otters as [Otter, Otter];
    only(t, {});
    only(t, { research: 'helping' }, [a]);
    t.until(() => a.device === mill.id && a.cost === 0, t.seconds(10));
    t.step({ type: 'otter.mark', otter: b.id, column: 'research', mark: 'first' });
    t.until(() => b.device === mill.id, t.seconds(3));
    expect(a.device).toBe(-1);
    // An equal does not push it away.
    t.step({ type: 'otter.mark', otter: a.id, column: 'research', mark: 'first' });
    t.run(t.seconds(10));
    expect(b.device).toBe(mill.id);
  });

  it('never means now; what was dug lies where it can be fetched', () => {
    const t = bench(1, LIGHT);
    const mill = objectOf(t, 'mill');
    const [a] = t.b.otters as [Otter];
    only(t, { hauling: 'normal' });
    t.step({ type: 'otter.mark', otter: a.id, column: 'research', mark: 'first' });
    t.until(() => (mill.holds.shale ?? 0) >= 3, HOUR);
    t.step({ type: 'otter.mark', otter: a.id, column: 'research', mark: 'never' });
    expect(a.device).toBe(-1);
    t.until(() => mill.holds.shale === undefined, t.seconds(20));
  });

  it('nobody hauls: floor and tray fill and the mill stops, but urgent fuel is still carried', () => {
    const t = bench(1, withStart({ hour: 7, fuel: B.fuel.capacity, goods: { shale: 150 } }));
    // The floor beside the mill is taken.
    const mill = objectOf(t, 'mill');
    for (const [x, y] of [[6, 3], [6, 5]] as const) give(t, { tile: t.at(x, y) }, 'shale', B.goods.floorVolume);
    for (const o of t.b.otters) t.step({ type: 'otter.mark', otter: o.id, column: 'hauling', mark: 'never' });
    t.until(() => statusOf(t, objectOf(t, 'mill').id) === 'noRoom', 24 * HOUR);
    objectOf(t, 'heart').holds.shale = B.fuel.urgentHours * B.fuel.perHour - 5;
    t.b.used.shale = (t.b.made.shale ?? 0) - have(t, 'shale');
    t.step({ type: 'travel.set', moving: true });
    t.until(() => store(t) > B.fuel.urgentHours * B.fuel.perHour, t.seconds(40));
  });

  it('ore that has no place in a rack neither stops the mill from digging shale nor calls for every piece of it', () => {
    const t = bench(1, withStart({ hour: 7, fuel: 60, goods: {} }));
    const mill = objectOf(t, 'mill');
    for (const o of t.b.objects) if (t.config.battle.objects[o.def]!.rackVolume > 0) t.step({ type: 'rack.accept', tile: o.tile, item: 'ore', on: false });
    give(t, { object: mill.id }, 'ore', Math.floor(MILL.device!.outVolume / B.items.ore!.volume));
    t.until(() => t.b.otters.some((o) => o.device === mill.id), t.seconds(20));
    const events = t.run(3 * HOUR);
    const trips = eventsOf(events, 'goods.moved').filter((e) => e.item === 'shale' && !e.put);
    expect(have(t, 'shale')).toBeGreaterThan(B.goods.lotVolume);
    for (const e of trips) expect(e.amount).toBeGreaterThanOrEqual(B.goods.lotVolume / 2);
  });

  it('no new work after nineteen; what was dug until then is fetched in the morning', () => {
    const t = bench(1, withStart({ hour: 18.9 }));
    t.until(() => t.b.otters.some((o) => o.device >= 0 && o.cost === 0), t.seconds(10));
    t.run(HOUR);
    expect(t.b.otters.every((o) => o.device < 0 && !o.haul)).toBe(true);
    const lies = have(t, 'shale');
    t.run(12 * HOUR);
    expect(have(t, 'shale')).toBeGreaterThanOrEqual(lies);
  });
});

describe('stock targets', () => {
  const smelting = (two = false): { t: Bench; smelter: number } => {
    // The second one takes the place of the mill.
    const t = bench(1, withStart({ hour: 7, goods: {}, ...(two ? { objects: CORNERS.objects.filter((o) => o.def !== 'mill') } : {}) }));
    const smelter = putObject(t, 'smelter', 5, 6, true);
    if (two) putObject(t, 'smelter', 6, 3);
    only(t, { crafting: 'first', hauling: 'normal' });
    t.step({ type: 'debug.goods', item: 'ore', amount: 100 });
    return { t, smelter };
  };

  it('work stops at the target, says why, and starts again below the share of it', () => {
    const { t, smelter } = smelting();
    t.step({ type: 'target.set', item: 'steel', way: 'stock', amount: 10 });
    t.until(() => statusOf(t, smelter) === 'enough', 3 * HOUR);
    expect(stockOf(board(t), 'steel')).toBe(10);
    expect(t.b.otters.every((o) => o.device !== smelter)).toBe(true);
    const take = (n: number): void => {
      const tile = Object.keys(t.b.stock).find((k) => (t.b.stock[k]!.steel ?? 0) >= n)!;
      t.b.stock[tile]!.steel! -= n;
      if (t.b.stock[tile]!.steel === 0) delete t.b.stock[tile]!.steel;
      t.b.used.steel = (t.b.used.steel ?? 0) + n;
    };
    t.until(() => t.b.otters.every((o) => !o.haul), t.seconds(20));
    take(10 - restartAt(board(t), 10));
    t.run(t.seconds(5));
    expect(statusOf(t, smelter)).toBe('enough');
    take(1);
    t.until(() => t.b.otters.some((o) => o.device === smelter), t.seconds(5));
    t.until(() => t.b.targets.steel!.resting, HOUR);
    expect(stockOf(board(t), 'steel')).toBe(10);
  });

  it('raising it starts work at once, although the stock is above the restart line; no limit never stops', () => {
    const { t, smelter } = smelting();
    t.step({ type: 'target.set', item: 'steel', way: 'stock', amount: 10 });
    t.until(() => t.b.targets.steel!.resting, 3 * HOUR);
    t.step({ type: 'target.set', item: 'steel', way: 'stock', amount: 11 });
    t.until(() => t.b.otters.some((o) => o.device === smelter), t.seconds(5));
    t.until(() => t.b.targets.steel!.resting, HOUR);
    t.step({ type: 'target.set', item: 'steel', way: 'endless', amount: 0 });
    t.run(HOUR);
    expect(have(t, 'steel')).toBeGreaterThan(12);
  });

  it('two machines and two otters never make more than the target', () => {
    const { t } = smelting(true);
    t.step({ type: 'debug.goods', item: 'ore', amount: 60 }, { type: 'target.set', item: 'steel', way: 'stock', amount: 7 });
    t.until(() => t.b.targets.steel!.resting, 3 * HOUR);
    t.run(HOUR);
    expect(have(t, 'steel')).toBe(7);
  });

  it('an order laid aside makes nothing and keeps its number; taken up again it goes on', () => {
    const { t, smelter } = smelting();
    t.step({ type: 'target.set', item: 'steel', way: 'endless', amount: 0 }, { type: 'target.pause', item: 'steel', on: true });
    t.run(HOUR);
    expect([statusOf(t, smelter), have(t, 'steel')]).toEqual(['enough', 0]);
    expect(t.b.targets.steel).toMatchObject({ way: 'endless', paused: true });
    expect(t.reason({ type: 'target.pause', item: 'steel', on: true })).toBe('unchanged');
    t.step({ type: 'target.pause', item: 'steel', on: false });
    expect('paused' in t.b.targets.steel!).toBe(false);
    t.until(() => have(t, 'steel') > 0, HOUR);
  });

  it('refuses what it does not know', () => {
    const t = bench(1, LIGHT);
    expect(t.reason({ type: 'target.pause', item: 'shale', on: true })).toBe('unknownItem');
    expect(t.reason({ type: 'target.set', item: 'shale', way: 'stock', amount: 10 })).toBe('unknownItem');
    expect(t.reason({ type: 'target.set', item: 'steel', way: 'stock', amount: D.targets.steel!.amount })).toBe('unchanged');
    expect(t.reason({ type: 'target.set', item: 'steel', way: 'stock', amount: D.targets.steel!.most + 1 })).toBe('badPayload');
  });
});

const kitchen = (goods: Record<string, number>, over: Partial<StartDef> = {}): Bench =>
  bench(1, withStart({ hour: 7, goods, objects: [...CORNERS.objects.filter((o) => o.def !== 'mill'), { def: 'stove', x: 6, y: 5, turned: false }, { def: 'freezerRack', x: 6, y: 2, turned: false }], ...over }));

describe('food', () => {
  /** A stove, a freezer rack and tiles for mushrooms. */

  it('grows by itself: sown, ripe after its hours, harvested while more is wanted', () => {
    const t = kitchen({}, { hour: 7, crops: [{ def: 'mushroom', x: 2, y: 5 }] });
    const key = String(t.at(2, 5));
    t.until(() => t.b.crops[key]!.sown, t.seconds(30));
    t.b.crops[key]!.grown = D.crops.mushroom!.hours - 2;
    t.step({ type: 'crop.limit', def: 'mushroom', amount: 0 });
    t.run(4 * HOUR);
    // Nobody wants any: it waits on its tile.
    expect(have(t, 'mushroom')).toBe(0);
    t.step({ type: 'crop.limit', def: 'mushroom', amount: -1 });
    const events = t.until(() => have(t, 'mushroom') > 0, t.seconds(40));
    expect(have(t, 'mushroom')).toBe(D.crops.mushroom!.yield);
    expect(eventsOf(events, 'crop.done').some((e) => e.harvested)).toBe(true);
    t.until(() => t.b.crops[key]!.sown, t.seconds(40));
  });

  it('cooks the fine dish first, up to the target, and the dishes go to the cold rack', () => {
    const t = kitchen({ mushroom: 16, preservedMeal: 15 });
    expect(plainOnly(board(t))).toBe(false);
    t.step({ type: 'target.set', item: 'fineMeal', way: 'stock', amount: 2 }, { type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 1 });
    const events = t.until(() => have(t, 'fineMeal') + have(t, 'simpleMeal') === 3, 2 * HOUR);
    expect(eventsOf(events, 'device.made').map((e) => e.item)).toEqual(['fineMeal', 'fineMeal', 'simpleMeal']);
    expect(have(t, 'mushroom')).toBe(16 - 5);
    t.run(HOUR);
    expect(have(t, 'fineMeal') + have(t, 'simpleMeal')).toBe(3);
    const cold = t.b.stock[String(objectOf(t, 'freezerRack').tile)]!;
    expect([cold.fineMeal, cold.simpleMeal]).toEqual([2, 1]);
    expect(statusOf(t, objectOf(t, 'stove').id)).toBe('enough');
  });

  it('only the simple dish while food is short', () => {
    const t = kitchen({ mushroom: 12 });
    expect(foodDays(board(t))).toBeLessThan(D.food.shortDays);
    const events = t.until(() => have(t, 'simpleMeal') >= 3, 2 * HOUR);
    expect(eventsOf(events, 'device.made').every((e) => e.item === D.food.plain)).toBe(true);
  });

  it('nobody eats raw food while the cook is at it; it finishes the dish before its own ordinary meal', () => {
    const t = kitchen({ mushroom: 12 });
    const stove = objectOf(t, 'stove');
    t.until(() => stove.progress > 0, t.seconds(30));
    const cook = t.b.otters.find((o) => o.device === stove.id)!;
    setAll(t, { hunger: D.diets.normal.startAt });
    const events = t.until(() => eventsOf(t.step(), 'otter.ate').length > 0, t.seconds(60));
    expect(eventsOf(events, 'device.made').length).toBeGreaterThan(0);
    expect(have(t, 'mushroom')).toBeGreaterThan(0);
    expect(cook.memories.some((m) => m.id === 'rawFood')).toBe(false);
  });

  it('spoils outside the cold; the rack stays cold some hours without power', () => {
    const t = kitchen({}, { otters: CORNERS.otters.slice(0, 1) });
    const rack = objectOf(t, 'freezerRack');
    const warm = t.b.objects.find((o) => o.def === 'materialRack')!;
    t.run((D.freezer.coldHours + 0.1) * HOUR);
    expect(rack.cold).toBe(1);
    give(t, { tile: rack.tile }, 'fineMeal', 2);
    give(t, { tile: warm.tile }, 'mushroom', 2);
    only(t, { hauling: 'normal' });
    warm.accepts = ['mushroom'];
    rack.accepts = ['fineMeal'];
    t.run(10 * HOUR);
    expect(t.b.fresh[String(rack.tile)]!.fineMeal).toBe(1);
    expect(t.b.fresh[String(warm.tile)]!.mushroom).toBeCloseTo(1 - 10 / D.items.mushroom!.keeps!, 6);
    // The lever stays down after a raid: no power at home.
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6);
    t.step({ type: 'lever.set', down: true });
    t.b.monsters.length = 0;
    t.run((D.freezer.warmHours - 1) * HOUR);
    expect(t.b.fresh[String(rack.tile)]!.fineMeal).toBe(1);
    t.run(3 * HOUR);
    expect(rack.cold).toBe(0);
    expect(t.b.fresh[String(rack.tile)]!.fineMeal).toBeLessThan(1);
    t.b.fresh[String(rack.tile)]!.fineMeal = 1 / D.items.fineMeal!.keeps!;
    const events = t.run(HOUR);
    expect(eventsOf(events, 'food.spoiled')).toMatchObject([{ item: 'fineMeal', amount: 2 }]);
  });

  it('a dish that is cut off waits in the stove, and any otter goes on with it', () => {
    const t = kitchen({ mushroom: 12, preservedMeal: 15 });
    const stove = objectOf(t, 'stove');
    t.until(() => stove.progress > 0.4, t.seconds(60));
    const cook = t.b.otters.find((o) => o.device === stove.id)!;
    const { progress } = stove;
    cook.hunger = 0;
    t.step({ type: 'otter.mark', otter: cook.id, column: 'cooking', mark: 'never' });
    expect(cook.device).toBe(-1);
    expect(stove.progress).toBeGreaterThanOrEqual(progress);
    expect(stove.makes).toBe('simpleMeal');
    t.until(() => have(t, 'simpleMeal') === 1, t.seconds(40));
  });
});

describe('cooking', () => {
  const { recipes, takes } = B.objects.stove!.device!;
  const plain = recipes!.simpleMeal!.takes.mushroom!;
  /** Mushrooms each trip brought to the stove. */
  const trips = (target: number, mushroom: number, most = Infinity): number[] => {
    const t = kitchen({ mushroom, preservedMeal: 15 });
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: target });
    const stove = objectOf(t, 'stove');
    const out: number[] = [];
    let held = 0;
    t.until(() => {
      const now = stove.holds.mushroom ?? 0;
      if (now > held) out.push(now - held);
      held = now;
      return out.length >= most || (have(t, 'simpleMeal') === target && held === 0);
    }, 6 * HOUR);
    return out;
  };

  it('fetches for all the dishes that are wanted in one go, and no more', () => {
    expect(trips(5, 25)).toEqual([5 * plain]);
  });

  it('takes no more than it can carry and the stove holds', () => {
    const most = Math.min(takes!.room, Math.floor(B.goods.carryVolume / B.items.mushroom!.volume));
    expect(trips(most / plain + 3, 25, 1)[0]).toBe(most);
  });

  it('without a limit fetches for one stint of work, not all it can carry', () => {
    const t = kitchen({ mushroom: 25, preservedMeal: 15 });
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'endless', amount: 0 });
    const stove = objectOf(t, 'stove');
    t.until(() => (stove.holds.mushroom ?? 0) > 0, HOUR);
    const stint = Math.ceil((B.otter.stintHours * B.time.hourSeconds) / recipes!.simpleMeal!.seconds) * plain;
    expect(stove.holds.mushroom).toBe(Math.min(stint, takes!.room));
  });

  it('what lies in the stove counts as food all the while', () => {
    const t = kitchen({ mushroom: 18, preservedMeal: 3 });
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 18 });
    const stove = objectOf(t, 'stove');
    const before = foodDays(board(t));
    t.until(() => (stove.holds.mushroom ?? 0) > 0, HOUR);
    expect(foodDays(board(t))).toBeCloseTo(before, 6);
  });

  it('switched off, the stove gives back what lies in it: into a rack, or on the floor where it can be eaten', () => {
    for (const racks of [true, false]) {
      const t = kitchen({ preservedMeal: 0 });
      const stove = objectOf(t, 'stove');
      if (!racks) for (const o of t.b.objects) o.accepts = [];
      only(t, { hauling: 'normal' });
      give(t, { object: stove.id }, 'mushroom', takes!.room);
      t.run(HOUR);
      expect(stove.holds.mushroom).toBe(takes!.room);
      t.step({ type: 'device.power', object: stove.id, on: false });
      t.until(() => (stove.holds.mushroom ?? 0) === 0 && t.b.otters.every((o) => !o.carry), HOUR);
      expect(have(t, 'mushroom')).toBe(takes!.room);
      const [key] = Object.keys(t.b.stock).filter((k) => (t.b.stock[k]!.mushroom ?? 0) > 0);
      expect(t.b.objects.some((o) => o.tile === Number(key) && B.objects[o.def]!.rackVolume > 0)).toBe(racks);
      const [o] = t.b.otters as [Otter];
      o.hunger = 5;
      t.until(() => o.hunger > 5 + D.items.mushroom!.nutrition / 2, HOUR);
    }
  });

  it('switched off in the middle of a dish, the stove keeps only what that dish needs, and the dish is finished later', () => {
    const t = kitchen({ mushroom: takes!.room, preservedMeal: 15 });
    t.step({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: takes!.room });
    const stove = objectOf(t, 'stove');
    t.until(() => stove.progress > 0.3, HOUR);
    const all = have(t, 'mushroom');
    expect(stove.holds.mushroom).toBeGreaterThan(plain);
    t.step({ type: 'device.power', object: stove.id, on: false });
    t.until(() => stove.holds.mushroom === plain && t.b.otters.every((o) => !o.carry), HOUR);
    t.run(HOUR);
    expect([stove.holds.mushroom, stove.progress > 0, have(t, 'mushroom')]).toEqual([plain, true, all]);
    const made = have(t, 'simpleMeal');
    t.step({ type: 'device.power', object: stove.id, on: true });
    t.until(() => have(t, 'simpleMeal') > made, HOUR);
  });

  it('nothing that a stove or a bench makes is wanted from the start, but what smelter and refinery make is [director 2026-12-25]', () => {
    const many = Object.values(B.objects).flatMap((o) => (o.device?.picks ? o.device.makes : []));
    expect(Object.entries(D.targets).filter(([, x]) => x.amount === 0).map(([item]) => item).sort()).toEqual([...new Set(many)].sort());
    expect([D.targets.steel!.amount, D.targets.chemfuel!.amount]).toEqual([150, 100]);
  });
});

describe('power at home', () => {
  it('feeds the engine, then the cold, then what works; short of a share the last begun stops first', () => {
    const draw = MILL.device!.draw;
    const cool = B.objects.freezerRack!.coolDraw;
    const t = bench(1, withStart({ hour: 7 }, { growth: giving(cool + draw * 0.3) }));
    const rack = putObject(t, 'freezerRack', 6, 2);
    const mill = objectOf(t, 'mill');
    t.until(() => t.b.otters.some((o) => o.device === mill.id && o.cost === 0), t.seconds(20));
    expect(homePower(board(t))).toMatchObject({ cooling: cool, demand: draw });
    expect(homePower(board(t)).share).toBeCloseTo(0.3, 6);
    expect([...homePower(board(t)).cooled]).toEqual([rack]);
    const second = putObject(t, 'mill', 1, 5);
    t.step();
    t.run(t.seconds(20));
    const working = [mill.id, second].filter((id) => statusOf(t, id) === 'working');
    expect(working).toEqual([mill.id]);
    expect(homePower(board(t)).share).toBeCloseTo(0.3, 6);
  });
});

describe('rooms', () => {
  it('one bed behind walls and a door is a bedroom; a wreck opens it', () => {
    const t = bench(1, { ...NO_RACKS });
    // The bed at 2,3 in the west; walls above and below it, a door in one of them.
    for (const [def, x, y] of [['wall', 1, 2], ['door', 1, 6], ['wall', 2, 6]] as const) putBuilding(t, def, x, y);
    t.b.objects = t.b.objects.filter((o) => !(t.config.battle.objects[o.def]!.bed && o.tile === t.at(2, 2)));
    t.b.objectsRev++;
    putBuilding(t, 'wall', 2, 2);
    t.step();
    const use = (): string | undefined => roomAt(board(t).d, t.at(2, 3))?.use;
    expect(use()).toBe('bedroom');
    setCrop(t, t.at(1, 5), 'mushroom');
    t.step();
    expect(use()).toBe('');
    setCrop(t, t.at(1, 5), null);
    t.step();
    expect(use()).toBe('bedroom');
    t.step({ type: 'debug.wreck', tile: t.at(0, 4) });
    expect(use()).not.toBe('bedroom');
  });
});

describe('care', () => {
  const beaten = (over: Partial<BattleConfig> = {}): { t: Bench; patient: Otter } => {
    const t = bench(1, { ...LIGHT, ...over });
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    const patient = t.b.otters[2]!;
    fell(t, patient);
    return { t, patient };
  };

  it('one that is beaten is carried to a bed after the raid and heals there', () => {
    const { t, patient } = beaten();
    t.b.monsters.length = 0;
    t.until(() => t.b.otters.some((o) => o.care?.holding), t.seconds(15));
    expect(t.b.otters.filter((o) => o.care)).toHaveLength(1);
    t.until(() => patient.down && patient.bed >= 0 && t.b.otters.every((o) => !o.care), t.seconds(20));
    const bed = t.b.objects.find((o) => o.id === patient.bed)!;
    expect(t.config.battle.objects[bed.def]!.bed).toBe(true);
    const [from, was] = [t.world.clock.tick, patient.hp];
    t.until(() => !patient.down, 20 * HOUR);
    expect((t.world.clock.tick - from) / HOUR).toBeCloseTo((B.wounds.upFrom - was) / B.objects.bed!.healPerHour, 1);
  });

  it('without a bed it heals on the floor, more slowly', () => {
    const { t, patient } = beaten({ start: { ...CORNERS, objects: CORNERS.objects.filter((o) => !B.objects[o.def]?.bed) } });
    t.b.monsters.length = 0;
    const from = t.world.clock.tick;
    patient.hp = B.wounds.upFrom - 4;
    t.until(() => !patient.down, 20 * HOUR);
    expect((t.world.clock.tick - from) / HOUR).toBeCloseTo(4 / B.wounds.floorPerHour, 1);
  });

  it('a hungry patient is carried first, then fed, whatever its switch said about the hours', () => {
    const t = bench(1, withStart({ hour: 8, goods: { simpleMeal: 5 } }));
    const patient = t.b.otters[2]!;
    free(t, patient);
    Object.assign(patient, { exhaustion: 1, rest: 0, hunger: D.hunger.feedBelow - 1, lastMeal: 0, diet: 'sparing' });
    const events = t.until(() => patient.hunger > D.hunger.feedBelow, t.seconds(60));
    expect(patient.bed).toBeGreaterThanOrEqual(0);
    expect(eventsOf(events, 'otter.ate')).toMatchObject([{ otter: patient.id, item: 'simpleMeal' }]);
  });

  it('at night the patient waits until somebody is awake; the night shift comes at once', () => {
    for (const shift of ['day', 'night'] as const) {
      const t = bench(1, withStart({ hour: 23, goods: { simpleMeal: 5 } }));
      const [helper, , patient] = t.b.otters as [Otter, Otter, Otter];
      setAll(t, { rest: 50 });
      t.step({ type: 'otter.shift', otter: helper.id, shift });
      t.until(() => t.b.otters.every((o) => o.asleep || o === helper), t.seconds(20));
      free(t, patient);
      Object.assign(patient, { exhaustion: 1, rest: 0 });
      t.run(HOUR);
      expect(t.b.otters.filter((o) => o.asleep && !o.down)).toHaveLength(shift === 'day' ? 2 : 1);
      expect(patient.bed >= 0).toBe(shift === 'night');
    }
  });

  it('a piece in the paws of a helper is not lost when the patient gets up or the helper is called away', () => {
    for (const how of ['up', 'order'] as const) {
      const t = bench(1, withStart({ hour: 8, goods: { simpleMeal: 5 } }));
      const [helper, other, patient] = t.b.otters as [Otter, Otter, Otter];
      free(t, patient);
      Object.assign(patient, { exhaustion: 1, rest: 0, hunger: D.hunger.feedBelow - 1, lastMeal: 0 });
      t.until(() => t.b.otters.some((o) => o.care?.kind === 'feed' && (o.meal?.from ?? 0) < 0), t.seconds(60));
      const feeder = [helper, other].find((o) => o.care)!;
      if (how === 'up') patient.exhaustion = 0;
      else {
        const next = feeder === helper ? other : helper;
        free(t, next);
        Object.assign(next, { exhaustion: 1, rest: 0 });
        t.step();
        t.step({ type: 'otter.help', otter: feeder.id, patient: next.id });
      }
      t.until(() => feeder.meal === null || feeder.meal.from >= 0, t.seconds(5));
      expect(checkBattle(t.world, t.config)).toEqual([]);
    }
  });

  it('the player can send one to help, once', () => {
    const { t, patient } = beaten();
    const [helper] = t.b.otters as [Otter];
    t.step({ type: 'lever.set', down: true });
    t.step({ type: 'otter.help', otter: helper.id, patient: patient.id });
    expect(helper.care).toMatchObject({ kind: 'carry', patient: patient.id });
    t.until(() => patient.bed >= 0 && !helper.care, t.seconds(30));
    expect(t.reason({ type: 'otter.help', otter: helper.id, patient: helper.id })).not.toBeNull();
  });
});

describe('help by hand without a free bed', () => {
  it('brings one that lies outside behind the hull; one that lies inside stays where it is', () => {
    const t = bench(1, { start: { ...HOUSE, hour: 8, objects: HOUSE.objects.filter((o) => !B.objects[o.def]!.bed) }, ...BARE });
    const [helper, patient] = t.b.otters as [Otter, Otter];
    const [x, y] = [t.b.deck.x + 4, t.b.deck.y + B.deck.size + 3];
    for (const o of t.b.otters) o.marks.care = 'never';
    fell(t, patient);
    expect(t.reason({ type: 'otter.help', otter: helper.id, patient: patient.id })).toBe('noBed');
    Object.assign(patient, { x, y, toX: x, toY: y });
    // Before anybody goes by itself.
    for (const o of t.b.otters) o.care = null;
    t.step({ type: 'otter.help', otter: helper.id, patient: patient.id });
    expect(helper.care).toMatchObject({ kind: 'carry', patient: patient.id, ordered: true });
    t.until(() => helper.care === null, HOUR);
    expect(readBattle(t.sim, t.world)!.d.inside[patient.y * t.world.state.map.width + patient.x]).toBe(1);
  });
});

describe('the second module', () => {
  const NORTH = [0, -9] as const;
  /** One without walls of its own: it lies open. */
  const joined = (): Bench => {
    const t = bench(1, withStart({ goods: { steel: 75, stone: 75 }, hour: 7, fuel: 200 }, { ...BARE, day: { ...D, module: { ...D.module, wall: '', buildSeconds: 2 } } }));
    t.step({ type: 'module.place', tile: t.at(...NORTH) });
    t.until(() => t.b.joined.length === 1, HOUR);
    return t;
  };

  /** All its outer tiles, by hand. */
  const rim = (t: Bench, [x, y]: readonly [number, number]): number[] => {
    const { size } = t.b.deck;
    const on = (tx: number, ty: number): boolean => (tx >= 0 && ty >= 0 && tx < size && ty < size) || (tx >= x && ty >= y && tx < x + size && ty < y + size);
    const tiles = Array.from({ length: size * size }, (_, i) => [x + (i % size), y + Math.floor(i / size)] as const);
    return tiles.filter(([tx, ty]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !on(tx + dx!, ty + dy!))).map(([tx, ty]) => t.at(tx, ty));
  };
  const stands = (t: Bench, tile: number): boolean => t.world.state.map.base[String(tile)]?.wrecked === false;

  it('comes with its outer walls, for steel and the price of the walls, and burns more fuel', () => {
    const t = bench(1, withStart({ goods: { steel: 60 }, hour: 7, fuel: 200 }, { ...BARE }));
    const before = readFuel(board(t)).store;
    const walls = rim(t, NORTH);
    const stone = walls.length * B.structures.wall!.cost.stone!;
    expect(walls.length).toBe(25);
    const joint = Array.from({ length: t.b.deck.size }, (_, x) => t.at(x, 0));
    t.step({ type: 'module.place', tile: t.at(...NORTH) });
    const plan = t.b.jobs[0]!;
    expect(plan.cost).toEqual({ ...D.module.cost, stone });
    // There is never room for all of it at once: it is brought bit by bit.
    let had = 0;
    for (let left = stone; left > 0; left -= 50) {
      t.step({ type: 'debug.goods', item: 'stone', amount: Math.min(50, left) });
      t.until(() => (plan.got.stone ?? 0) >= stone - left + Math.min(50, left), 12 * HOUR);
      expect(plan.got.stone).toBeGreaterThan(had);
      had = plan.got.stone!;
    }
    const events = t.until(() => t.b.joined.length === 1, 48 * HOUR);
    expect([have(t, 'steel'), have(t, 'stone')]).toEqual([60 - D.module.cost.steel!, 0]);
    expect(eventsOf(events, 'module.joined')).toEqual([expect.objectContaining({ before: expect.any(Number), after: expect.any(Number) })]);
    const { before: was, after } = eventsOf(events, 'module.joined')[0]!;
    expect(was).toBeLessThanOrEqual(before);
    expect(after / was).toBeCloseTo(B.fuel.perHour / (B.fuel.perHour + B.fuel.perModule));
    // Closed at once; the walls of the old part stand until the player opens them.
    expect(t.b.joined[0]!.closed).toBe(true);
    expect(walls.every((x) => stands(t, x))).toBe(true);
    expect(joint.every((x) => stands(t, x))).toBe(true);
    expect(eventsOf(events, 'module.closed')).toEqual([]);
    expect(t.reason({ type: 'module.place', tile: t.at(-9, 0) })).toBe('tier');
    expect(t.reason({ type: 'demolish.order', tile: t.at(3, 0) })).toBeNull();
  });

  it('pushed along the side it has walls wherever nothing joins it, and costs as much more', () => {
    const at = [3, -9] as const;
    const t = bench(1, withStart({ goods: { steel: 75, stone: 75 }, hour: 7, fuel: 200 }, { ...BARE, day: { ...D, module: { ...D.module, buildSeconds: 2, wallShare: 0 } } }));
    const walls = rim(t, at);
    // Two more than flush: the third tile past the corner belongs to the side anyway.
    expect(walls.length).toBe(25 + 2);
    t.step({ type: 'module.place', tile: t.at(...at) });
    expect(t.b.jobs[0]!.cost.stone).toBe(walls.length * B.structures.wall!.cost.stone!);
    for (let brought = 75; brought < t.b.jobs[0]!.cost.stone!; brought += 75) {
      t.step({ type: 'debug.goods', item: 'stone', amount: 75 });
      t.run(4 * HOUR);
    }
    t.until(() => t.b.joined.length === 1, 24 * HOUR);
    expect([t.b.joined[0]!.closed, walls.every((x) => stands(t, x))]).toEqual([true, true]);
  });

  it('given up, all that was brought to it lies on the machine again', () => {
    const t = bench(1, withStart({ goods: { steel: 75, stone: 75 }, hour: 7, fuel: 200 }, { ...BARE }));
    t.step({ type: 'module.place', tile: t.at(...NORTH) });
    const plan = t.b.jobs[0]!;
    t.until(() => plan.got.stone === 75 && plan.got.steel === 60, 6 * HOUR);
    t.step({ type: 'job.cancel', job: plan.id });
    t.until(() => t.b.otters.every((o) => !o.carry), HOUR);
    const lying = (item: string): number => Object.values(t.b.stock).reduce((sum, x) => sum + (x[item] ?? 0), 0);
    expect([lying('stone'), lying('steel')]).toEqual([75, 75]);
  });

  it('leaves no hole when a raid comes in the middle of the work', () => {
    const t = bench(1, withStart({ goods: { steel: 75, stone: 75 }, hour: 7, fuel: 200 }, { ...BARE }));
    t.step({ type: 'module.place', tile: t.at(...NORTH) });
    const plan = t.b.jobs[0]!;
    t.run(HOUR);
    Object.assign(plan.got, plan.cost);
    t.b.made.stone = (t.b.made.stone ?? 0) + have(t, 'stone') - 75;
    t.b.made.steel = (t.b.made.steel ?? 0) + have(t, 'steel') - 75;
    t.until(() => plan.done > 0, t.seconds(60));
    // It is as good as finished when they come: a monster stands where it goes.
    plan.done = plan.needed - 1;
    disarm(t);
    const [m] = stageRaid(t, [[4, -4]], 1e6);
    m!.wake = 1e9;
    t.run(t.seconds(20));
    expect([t.b.joined.length, jobWaits(board(t), plan, t.world.clock)]).toEqual([0, 'raid']);
    expect(rim(t, NORTH).some((x) => stands(t, x))).toBe(false);
    for (let i = 0; i < t.b.deck.size; i++) expect(stands(t, t.at(i, 0))).toBe(true);
    // With them gone it goes on where it was, and stands whole.
    t.b.monsters.length = 0;
    t.until(() => t.b.raid === null, t.seconds(30));
    if (t.b.leverDown) t.step({ type: 'lever.set', down: false });
    t.until(() => t.b.joined.length === 1, 24 * HOUR);
    expect([t.b.joined[0]!.closed, rim(t, NORTH).every((x) => stands(t, x))]).toEqual([true, true]);
  });

  it('with a wall of the old part fallen it stays outside until that one stands again', () => {
    const t = bench(1, withStart({ goods: { steel: 75, stone: 75 }, hour: 7, fuel: 200 }, { ...BARE, day: { ...D, module: { cost: { steel: 60 }, wall: 'wall', door: 'door', wallShare: 0, buildSeconds: 2, noticeTiles: 2 } }, structures: { ...B.structures, wall: { ...B.structures.wall!, cost: { stone: 1 } } } }));
    t.step({ type: 'module.place', tile: t.at(...NORTH) }, { type: 'debug.wreck', tile: t.at(4, 8) }, { type: 'rebuild.set', on: false });
    t.until(() => t.b.joined.length === 1, 24 * HOUR);
    expect(t.b.joined[0]!.closed).toBe(false);
    t.step({ type: 'repair.order', tile: t.at(4, 8) });
    const events = t.until(() => t.b.joined[0]!.closed, 24 * HOUR);
    expect(eventsOf(events, 'module.closed')).toHaveLength(1);
  });

  it('says what is in the way', () => {
    const t = bench(1, withStart({ goods: {} }, { ...BARE }));
    expect(t.reason({ type: 'module.place', tile: t.at(0, -10) })).toBe('noJoint');
    expect(t.reason({ type: 'module.place', tile: t.at(2, -3) })).toBe('overlap');
    // Any stretch of the side will do.
    expect(t.reason({ type: 'module.place', tile: t.at(7, -9) })).toBeNull();
    // One at a time; a place that touches the old one takes its place, and undo gives that back.
    expect(t.reason({ type: 'module.place', tile: t.at(0, 9) })).toBe('occupied');
    expect(t.reason({ type: 'module.place', tile: t.at(7, -9) })).toBe('unchanged');
    expect(t.reason({ type: 'module.place', tile: t.at(0, -9) })).toBeNull();
    expect(t.b.jobs.map((j) => [j.layer, j.tile])).toEqual([['deck', t.at(0, -9)]]);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs.map((j) => [j.layer, j.tile])).toEqual([['deck', t.at(7, -9)]]);
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id }, { type: 'travel.set', moving: true });
    expect(t.reason({ type: 'module.place', tile: t.at(0, -9) })).toBe('notAnchored');
  });

  it('that lies open is closed by its walls; then those at the joint may go', () => {
    const t = joined();
    const { size } = t.b.deck;
    const joint = t.at(4, 0);
    expect(t.reason({ type: 'demolish.order', tile: joint })).toBe('outerWall');
    // A door in the joint, so that stone can go out; the rest by hand of the test.
    t.step({ type: 'debug.goods', item: 'stone', amount: 75 }, { type: 'build.place', def: 'door', tile: joint, turned: false });
    t.until(() => t.world.state.map.base[String(joint)]?.door !== undefined, t.seconds(120));
    for (let i = 0; i < size; i++) {
      for (const [x, y] of [[i, -size], [0, i - size], [size - 1, i - size]] as const) {
        if (!t.world.state.map.base[String(t.at(x, y))]) putBuilding(t, 'wall', x, y);
      }
    }
    t.step();
    expect(t.b.joined[0]!.closed).toBe(true);
    t.step({ type: 'demolish.order', tile: t.at(3, 0) });
    // What falls later does not open it again.
    t.step({ type: 'debug.wreck', tile: t.at(4, -size) });
    expect(t.b.joined[0]!.closed).toBe(true);
  });

  it('in a raid nobody works out on the open part, and otters on it come in', () => {
    const t = joined();
    t.step({ type: 'build.place', def: 'door', tile: t.at(4, 0), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(120));
    t.step({ type: 'build.place', def: 'wall', tile: t.at(4, -9), turned: false }, { type: 'build.place', def: 'wall', tile: t.at(5, -9), turned: false });
    t.until(() => t.b.otters.some((o) => o.y < t.b.deck.y), t.seconds(60));
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.run(t.seconds(15));
    expect(t.b.otters.every((o) => o.y >= t.b.deck.y)).toBe(true);
    expect(jobWaits(board(t), t.b.jobs[0]!, t.world.clock)).toBe('raid');
  });
});
