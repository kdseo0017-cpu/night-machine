/** Components and better fuel (docs/DECISIONS.md, 2026-12-22 and 2026-12-24): workbench, refinery, mixed fuel, prices. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { deviceStatus, full, fuelRate, heldFuel, pieceTicks, readFuel, standingRate } from './devices';
import { fuelWorth, room } from './goods';
import { BARE, bench, eventsOf, give, have, HOLLOW, HOUSE, objectOf, putBuilding, putObject, raised, rolling, setAll, setHour, type Bench } from './testHelpers';
import type { DeckObject } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const SHALE = B.fuel.item;
const CHEM = 'chemfuel';
const PART = 'component';
const WORTH = B.items[CHEM]!.fuel;
const benchDef = B.objects.workbench!;
/** One component for one otter, with a little for the ways. */
const EACH = Math.round(benchDef.device!.recipes![PART]!.seconds * battleConfig.tickRate * 1.4);
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const byId = (t: Bench, id: number): DeckObject => t.b.objects.find((o) => o.id === id)!;
/** All fuel hours the reading knows of. */
const hours = (t: Bench): number => {
  const { store, elsewhere } = readFuel(board(t));
  return store + elsewhere;
};

/** A house in the morning without racks and stove, where the otters do only what is in `columns`. */
function house(columns: readonly Column[], start: Partial<StartDef> = {}): Bench {
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'rig'].includes(o.def)), ...start } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = columns.includes(c) ? 'first' : 'never';
  return t;
}

describe('the numbers', () => {
  it('are what was decided, pinned here and nowhere else', () => {
    expect(benchDef.device!.recipes![PART]).toMatchObject({ takes: { steel: 3 } });
    expect(B.objects.refinery!.device!.recipes![CHEM]).toMatchObject({ takes: { [SHALE]: 2 } });
    expect([B.items[SHALE]!.fuel, WORTH]).toEqual([1, 3]);
    expect([benchDef.device!.draw, B.objects.refinery!.device!.draw]).toEqual([5, 10]);
    expect(B.objects.refinery!.needs).toBe('refinery');
    expect(B.objects.freezerRack!.cost).toEqual({ steel: 10, component: 1 });
    // What makes components never costs any.
    expect(benchDef.cost[PART]).toBeUndefined();
  });

  it('make refining a gain', () => {
    const { takes } = B.objects.refinery!.device!.recipes![CHEM]!;
    expect(WORTH).toBeGreaterThan(takes[SHALE]! * B.items[SHALE]!.fuel);
  });
});

describe('the workbench', () => {
  it('makes components out of steel up to the target, and rests', () => {
    const t = house(['crafting']);
    const id = putObject(t, 'workbench', 6, 1);
    give(t, { tile: t.at(6, 6) }, 'steel', 60);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 4 });
    t.until(() => have(t, PART) === 4, 4 * EACH);
    t.run(HOUR);
    expect([have(t, PART), have(t, 'steel')]).toEqual([4, 60 - 4 * 3]);
    expect(deviceStatus(board(t), byId(t, id))).toBe('enough');
  });

  it('fetches no more steel than it needs for what is wanted', () => {
    const t = house(['crafting']);
    const id = putObject(t, 'workbench', 6, 1);
    give(t, { tile: t.at(6, 6) }, 'steel', 60);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 2 });
    t.until(() => (byId(t, id).holds.steel ?? 0) > 0, HOUR);
    expect(byId(t, id).holds.steel).toBe(2 * 3);
  });

  it('never passes the target together with others', () => {
    const t = house(['crafting']);
    for (const [x, y] of [[6, 1], [6, 6], [1, 6]] as const) putObject(t, 'workbench', x, y);
    give(t, { tile: t.at(3, 6) }, 'steel', 60);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 5 });
    t.run(5 * EACH);
    expect(have(t, PART)).toBe(5);
  });

  it('leaves the steel that plans still lack alone', () => {
    const t = house(['crafting']);
    const id = putObject(t, 'workbench', 6, 1);
    const { stone, steel } = B.objects.stove!.cost as { stone: number; steel: number };
    give(t, { tile: t.at(6, 6) }, 'stone', stone);
    give(t, { tile: t.at(6, 6) }, 'steel', steel);
    // Nobody builds here, so that the plan goes on lacking its steel.
    t.step({ type: 'build.place', def: 'stove', tile: t.at(1, 5), turned: false });
    t.run(HOUR);
    expect([have(t, 'steel'), have(t, PART)]).toEqual([steel, 0]);
    expect(deviceStatus(board(t), byId(t, id))).toBe('plansFirst');
    give(t, { tile: t.at(6, 6) }, 'steel', 6);
    t.until(() => have(t, PART) === 2, 2 * EACH);
    t.run(HOUR);
    expect([have(t, 'steel'), have(t, PART)]).toEqual([steel, 2]);
  });

  it('makes what a plan waits for all the same', () => {
    const t = house(['crafting']);
    putObject(t, 'workbench', 6, 1);
    const { steel, component } = benchDef.device!.recipes!.mortar!.takes as { steel: number; component: number };
    give(t, { tile: t.at(6, 6) }, 'steel', 60);
    t.step({ type: 'build.place', def: 'mortar', tile: t.at(4, 0), turned: false });
    expect(steel).toBeGreaterThan(60);
    t.until(() => have(t, PART) === component, component * EACH);
    t.run(HOUR);
    expect(have(t, PART)).toBe(component);
  });

  it('makes what a plan waits for whatever the target is, and nothing beyond it', () => {
    const { steel, component } = benchDef.device!.recipes!.mortar!.takes as { steel: number; component: number };
    for (const amount of [0, component - 2]) {
      const t = house(['crafting', 'construction']);
      const id = putObject(t, 'workbench', 6, 1);
      t.step({ type: 'target.set', item: PART, way: 'stock', amount });
      give(t, { tile: t.at(6, 6) }, 'steel', steel + 3 * (component + amount) + 30);
      t.run(HOUR + amount * EACH);
      expect(have(t, PART)).toBe(amount);
      expect(deviceStatus(board(t), byId(t, id))).toBe('enough');
      t.step({ type: 'build.place', def: 'mortar', tile: t.at(4, 0), turned: false });
      t.until(() => t.b.jobs.length === 0, 2 * 24 * HOUR);
      t.until(() => have(t, PART) === amount, 24 * HOUR);
      t.run(2 * HOUR);
      expect(have(t, PART)).toBe(amount);
      expect(deviceStatus(board(t), byId(t, id))).toBe('enough');
    }
  });

  it('is not held up by a piece begun in another bench that is switched off, when a plan waits', () => {
    const t = house(['crafting', 'construction']);
    const { steel, component } = B.objects.freezerRack!.cost as { steel: number; component: number };
    expect(component).toBe(1);
    const off = putObject(t, 'workbench', 6, 1);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 1 });
    give(t, { tile: t.at(6, 6) }, 'steel', 3);
    t.until(() => byId(t, off).progress > 0, HOUR);
    t.step({ type: 'device.power', object: off, on: false });
    const other = putObject(t, 'workbench', 5, 6);
    give(t, { tile: t.at(6, 6) }, 'steel', steel + 30);
    t.run(HOUR);
    expect([byId(t, off).progress > 0, byId(t, other).progress, have(t, PART)]).toEqual([true, 0, 0]);
    t.step({ type: 'build.place', def: 'freezerRack', tile: t.at(1, 6), turned: false });
    t.until(() => t.b.objects.some((o) => o.def === 'freezerRack'), 3 * HOUR);
    expect(byId(t, off).progress).toBeGreaterThan(0);
  });

  it('hands over what lies in its tray when a plan comes to need it, but for what is in the piece that is begun', () => {
    const t = house([]);
    const id = putObject(t, 'workbench', 6, 1);
    t.b.otters[0]!.marks.crafting = 'first';
    t.b.otters[1]!.marks.construction = 'first';
    const { stone, steel } = B.objects.stove!.cost as { stone: number; steel: number };
    give(t, { tile: t.at(6, 6) }, 'stone', stone);
    give(t, { tile: t.at(6, 6) }, 'steel', steel + 3);
    t.until(() => byId(t, id).progress > 0, HOUR);
    expect(byId(t, id).holds.steel).toBeGreaterThan(3);
    t.step({ type: 'build.place', def: 'stove', tile: t.at(1, 5), turned: false });
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    t.until(() => have(t, PART) === 1, HOUR);
    expect(have(t, 'steel')).toBe(0);
  });

  it('has its turn beside a smelter that never runs out of ore, also without end', () => {
    for (const endless of [false, true]) {
      const t = house([]);
      t.b.otters[0]!.marks.crafting = 'first';
      const smelter = putObject(t, 'smelter', 7, 1);
      putObject(t, 'workbench', 5, 6);
      give(t, { tile: t.at(6, 6) }, 'steel', 20);
      give(t, { object: smelter }, 'ore', 40);
      if (endless) t.step({ type: 'target.set', item: PART, way: 'endless', amount: 0 });
      t.until(() => have(t, PART) > 0, 4 * HOUR);
      expect(have(t, 'ore')).toBeGreaterThan(0);
    }
  });

  it('comes before the smelter while a plan waits for something it makes, also with a component begun that is as good as enough', () => {
    const t = house(['construction']);
    t.b.otters[0]!.marks.crafting = 'first';
    const smelter = putObject(t, 'smelter', 7, 1);
    const id = putObject(t, 'workbench', 5, 6);
    const { takes } = benchDef.device!.recipes!.turret!;
    for (const [item, amount] of Object.entries(takes)) give(t, { tile: t.at(6, 6) }, item, amount);
    give(t, { object: smelter }, 'ore', 40);
    give(t, { tile: t.at(5, 7) }, 'ore', 40);
    // The component on the bench is all that its target asks for, and there is little steel for the target of the smelter.
    const each = benchDef.device!.recipes![PART]!.takes.steel!;
    give(t, { object: id }, 'steel', each);
    Object.assign(byId(t, id), { makes: PART, progress: 1000 });
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 1 }, { type: 'build.place', def: 'turret', tile: t.at(4, 0), turned: false });
    expect(t.b.jobs.length).toBe(1);
    t.until(() => t.b.jobs.length === 0, 5 * HOUR);
    // The smelter had work all the time.
    expect(have(t, 'ore')).toBeGreaterThan(0);
  });

  it('finishes what is begun when the target is lowered, and begins no more', () => {
    const t = house(['crafting']);
    const id = putObject(t, 'workbench', 6, 1);
    give(t, { tile: t.at(6, 6) }, 'steel', 60);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 4 });
    t.until(() => have(t, PART) === 2 && byId(t, id).progress > 0, 4 * EACH);
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 1 });
    t.run(3 * HOUR);
    expect(have(t, PART)).toBe(3);
  });

  it('gives its steel back to plans when nobody is at it, and loses nothing when it is taken down', () => {
    const t = house(['construction']);
    const id = putObject(t, 'workbench', 6, 1);
    const { stone, steel } = B.objects.stove!.cost as { stone: number; steel: number };
    // Half of what the plan takes lies free, the rest is in the bench.
    const [held, free] = [steel, Math.floor(steel / 2)];
    give(t, { object: id }, 'steel', held);
    give(t, { tile: t.at(6, 6) }, 'stone', stone);
    give(t, { tile: t.at(6, 6) }, 'steel', free);
    t.step({ type: 'build.place', def: 'stove', tile: t.at(1, 5), turned: false });
    t.until(() => eventsOf(t.step(), 'job.done').length > 0 || t.b.jobs.length === 0, 3 * HOUR);
    const left = held + free - steel;
    expect(have(t, 'steel')).toBe(left);
    t.step({ type: 'demolish.order', tile: byId(t, id).tile });
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
    expect(have(t, 'steel')).toBe(left + Math.floor((benchDef.cost.steel ?? 0) * B.work.demolishRefund));
  });
});

describe('the refinery', () => {
  it('makes better fuel out of shale from the tanks, and it goes into the tanks', () => {
    const t = house(['crafting', 'hauling'], { fuel: B.fuel.capacity });
    const id = putObject(t, 'refinery', 7, 1);
    const tank = objectOf(t, 'fuelTank');
    give(t, { object: tank.id }, SHALE, 100);
    t.step({ type: 'target.set', item: CHEM, way: 'stock', amount: 30 });
    raised(t);
    t.step({ type: 'fuel.choose', choice: 'refinedFirst' });
    const before = hours(t);
    const from = t.world.clock.tick;
    t.until(() => have(t, CHEM) === 30, 6 * HOUR);
    t.until(() => (tank.holds[CHEM] ?? 0) === 30, 3 * HOUR);
    const burnt = ((t.world.clock.tick - from) * standingRate(board(t))) / HOUR;
    expect(Math.abs(have(t, SHALE) - (B.fuel.capacity + 100 - 60 - burnt))).toBeLessThanOrEqual(1);
    expect(byId(t, id).holds).toEqual({});
    // Two pieces of shale became one that is worth three.
    expect(hours(t) - before).toBeCloseTo((30 * (WORTH - 2) - burnt) / fuelRate(board(t)), 6);
  });

  it('lets its shale go to a generator that needs it at once, and nobody runs for nothing', () => {
    for (const left of [5, 40]) {
      const t = house([], { fuel: B.fuel.capacity });
      const id = putObject(t, 'refinery', 7, 1);
      t.b.otters[0]!.marks.crafting = 'first';
      t.b.otters[1]!.marks.hauling = 'first';
      const tray = B.objects.refinery!.device!.takes!.room;
      give(t, { object: id }, SHALE, tray);
      t.until(() => byId(t, id).progress > 0, HOUR);
      const { holds } = objectOf(t, 'heart');
      t.b.used[SHALE] = (t.b.used[SHALE] ?? 0) + holds[SHALE]! - left;
      holds[SHALE] = left;
      // It is not refused: there is fuel to fetch.
      t.step({ type: 'fuel.fill', on: true });
      rolling(t);
      const picks: { item: string; amount: number }[] = [];
      const events = t.until(() => (byId(t, id).holds[SHALE] ?? 0) < 2, 2 * HOUR);
      for (const e of eventsOf(events, 'goods.moved')) if (!e.put) picks.push(e);
      // One goes for nearly all of it in one go.
      expect(Math.max(...picks.filter((p) => p.item === SHALE).map((p) => p.amount))).toBeGreaterThan(tray / 2);
      expect(picks.length).toBeLessThan(6);
    }
  });

  it('passes over a heap that is less than a load, in a tank or on the floor, when a full load lies further away', () => {
    for (const small of ['tank', 'floor'] as const) {
      const t = house(['crafting'], { fuel: B.fuel.capacity, otters: [{ ...HOUSE.otters[0]!, x: 2, y: 6 }] });
      const big = objectOf(t, 'fuelTank').id;
      putObject(t, 'refinery', 7, 1);
      const few = Math.floor(B.goods.lotVolume / B.items[SHALE]!.volume / 3);
      // The one otter stands beside it, and the full load is too far off to be gathered on the same way.
      const near = small === 'tank' ? { object: putObject(t, 'fuelTank', 1, 5) } : { tile: t.at(2, 5) };
      give(t, near, SHALE, few);
      give(t, { object: big }, SHALE, 100);
      t.step({ type: 'target.set', item: CHEM, way: 'stock', amount: 30 });
      // At once: on a stroll it would come by the full load in the end.
      t.step();
      expect(t.b.otters[0]!.haul).toMatchObject({ item: SHALE, picks: [{ from: { at: 'object', id: big } }] });
      t.until(() => have(t, CHEM) > 0, 2 * HOUR);
    }
  });

  it('fetches small heaps that make a load together, one after the other', () => {
    const t = house(['crafting'], { fuel: B.fuel.capacity });
    putObject(t, 'refinery', 7, 1);
    const { per } = B.objects.refinery!.device!.takes!;
    const few = Math.ceil(B.goods.lotVolume / B.items[SHALE]!.volume / per / 2) * per;
    // Too far from each other to be gathered on one way.
    give(t, { object: objectOf(t, 'fuelTank').id }, SHALE, few);
    give(t, { object: putObject(t, 'fuelTank', 1, 5) }, SHALE, few);
    t.step({ type: 'target.set', item: CHEM, way: 'stock', amount: 3 * B.goods.lotVolume });
    t.until(() => have(t, CHEM) >= few / per, 3 * HOUR);
  });

  it('fetches less than a load when that is all there is and no rig brings more', () => {
    const t = house(['crafting'], { fuel: B.fuel.capacity, objects: HOUSE.objects.filter((o) => !['rig', 'freezerRack', 'materialRack', 'stove'].includes(o.def)) });
    putObject(t, 'refinery', 7, 1);
    const { per } = B.objects.refinery!.device!.takes!;
    const pieces = Math.floor(B.goods.lotVolume / B.items[SHALE]!.volume / per / 3);
    give(t, { object: objectOf(t, 'fuelTank').id }, SHALE, pieces * per);
    t.step({ type: 'target.set', item: CHEM, way: 'stock', amount: 3 * B.goods.lotVolume });
    t.until(() => have(t, CHEM) === pieces, 3 * HOUR);
  });

  it('fetches less than a load for a plan that needs no more, whatever is ordered besides', () => {
    // The rig pumps, so that a load comes together in the end, but not in this time.
    const t = house(['crafting', 'construction'], { fuel: B.fuel.capacity, research: Object.keys(B.research) });
    putObject(t, 'refinery', 7, 1);
    const bench = putObject(t, 'workbench', 5, 6);
    const { per } = B.objects.refinery!.device!.takes!;
    const pieces = Math.floor(B.goods.lotVolume / B.items[SHALE]!.volume / per / 3);
    // Everything for a flame turret but the last pieces of fuel.
    for (const [item, amount] of Object.entries(benchDef.device!.recipes!.flame!.takes)) give(t, { tile: t.at(item === 'steel' ? 6 : 4, 7) }, item, amount - (item === CHEM ? pieces : 0));
    give(t, { object: objectOf(t, 'fuelTank').id }, SHALE, pieces * per);
    t.step({ type: 'target.set', item: CHEM, way: 'stock', amount: 10 * B.goods.lotVolume }, { type: 'build.place', def: 'flame', tile: t.at(4, 0), turned: false });
    expect(t.b.jobs.length).toBe(1);
    t.until(() => byId(t, bench).makes === 'flame' && byId(t, bench).progress > 0, HOUR);
  });

  it('is not run to for every piece the rig pumps up', () => {
    const t = house(['crafting', 'hauling'], { fuel: B.fuel.capacity, objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove'].includes(o.def)) });
    putObject(t, 'refinery', 7, 1);
    const events = t.run(6 * HOUR);
    for (const e of eventsOf(events, 'goods.moved')) if (!e.put && e.item === SHALE) expect(e.amount).toBeGreaterThanOrEqual(B.goods.lotVolume);
  });

  it('gets no shale on the day before the dark where it would be out of reach on the road', () => {
    for (const late of [false, true]) {
      const t = bench(1, { ...BARE, start: { ...HOLLOW, research: Object.keys(B.research) } });
      const { base } = t.world.state.map;
      for (let y = 0; y < B.deck.size; y++) {
        delete base[String(t.at(0, y))];
        putBuilding(t, 'wall', 0, y);
      }
      const id = putObject(t, 'refinery', -5, 3);
      give(t, { object: putObject(t, 'fuelTank', 5, 1) }, SHALE, 200);
      setHour(t, B.era.lightDays * B.time.hoursPerDay - (late ? B.era.noticeHours - 8 : 4 * B.time.hoursPerDay));
      setAll(t, { hunger: 100, rest: 100 });
      for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === 'crafting' ? 'first' : 'never';
      let most = 0;
      for (let i = 0; i < 2 * HOUR; i++) {
        t.step();
        most = Math.max(most, byId(t, id).holds[SHALE] ?? 0);
      }
      expect([late, most > 0]).toEqual([late, !late]);
    }
  });

  it('works at the pace of its recipe', () => {
    const t = house(['crafting']);
    const id = putObject(t, 'refinery', 7, 1);
    const device = B.objects.refinery!.device!;
    expect(pieceTicks(board(t), device, CHEM)).toBe(Math.round(device.recipes![CHEM]!.seconds * battleConfig.tickRate));
    give(t, { object: id }, SHALE, 40);
    t.until(() => byId(t, id).progress > 0, HOUR);
    const start = t.world.clock.tick;
    t.until(() => have(t, CHEM) === 10, HOUR);
    expect(t.world.clock.tick - start).toBeLessThanOrEqual(10 * pieceTicks(board(t), device, CHEM) + 1);
  });

  it('keeps no shale from the generator once nobody is at it', () => {
    const t = house(['hauling'], { fuel: 0 });
    const id = putObject(t, 'refinery', 7, 1);
    give(t, { object: id }, SHALE, 50);
    expect(readFuel(board(t)).elsewhere).toBeCloseTo(50 / fuelRate(board(t)), 6);
    t.step({ type: 'fuel.fill', on: true });
    t.until(() => heldFuel(board(t)) === 50, 2 * HOUR);
  });
});

describe('mixed fuel', () => {
  it('fills the store by worth and never beyond it', () => {
    const t = raised(house([], { fuel: 0 }));
    t.step({ type: 'fuel.choose', choice: 'refinedFirst' });
    const heart = objectOf(t, 'heart');
    const free = (item: string): number => room(board(t), { at: 'object', id: heart.id }, item);
    expect([free(SHALE), free(CHEM), free('steel')]).toEqual([B.fuel.capacity, B.fuel.capacity / WORTH, 0]);
    give(t, { object: heart.id }, SHALE, B.fuel.capacity - WORTH - 1);
    expect([free(SHALE), free(CHEM), full(board(t))]).toEqual([WORTH + 1, 1, false]);
    give(t, { object: heart.id }, CHEM, 1);
    expect([free(SHALE), free(CHEM), full(board(t))]).toEqual([1, 0, true]);
  });

  it('burns for exactly as long as it is worth, whatever the mixture', () => {
    const t = raised(house([], { fuel: 0 }));
    const heart = objectOf(t, 'heart');
    give(t, { object: heart.id }, SHALE, 2);
    give(t, { object: heart.id }, CHEM, 3);
    const worth = fuelWorth(B, heart.holds);
    expect(worth).toBe(2 + 3 * WORTH);
    // Standing at the anchor only the generator burns.
    const { burns } = B.growth.tiers.at(-1)!;
    t.b.fuel.running = true;
    const left = (): number => readFuel(board(t)).store * fuelRate(board(t));
    let last = left();
    let ticks = 0;
    while (t.b.fuel.running) {
      t.step();
      ticks++;
      const held = left();
      // It goes down evenly, also from one kind to the next.
      expect(last - held).toBeCloseTo(burns / HOUR, 6); // no rest at the end: the hour divides by what burns
      last = held;
    }
    expect(ticks).toBe(Math.ceil((worth * HOUR) / burns));
    expect(last).toBeCloseTo(0, 9);
  });

  it('is brought to a generator that takes both, refined fuel first if the player says so', () => {
    const t = house(['hauling'], { fuel: 0 });
    raised(t);
    t.step({ type: 'fuel.choose', choice: 'refinedFirst' });
    give(t, { tile: t.at(6, 6) }, SHALE, 50);
    give(t, { tile: t.at(3, 6) }, CHEM, 50);
    t.step({ type: 'fuel.fill', on: true });
    const heart = objectOf(t, 'heart');
    t.until(() => (heart.holds[CHEM] ?? 0) === 50, HOUR);
    expect(heart.holds[SHALE] ?? 0).toBe(0);
    t.until(() => (heart.holds[SHALE] ?? 0) === 50, HOUR);
    expect(heldFuel(board(t))).toBe(50 + 50 * WORTH);
  });

  it('drives the machine, is saved half burnt and goes on the same way', () => {
    const t = raised(house(['hauling'], { fuel: 0 }));
    const heart = objectOf(t, 'heart');
    give(t, { object: heart.id }, CHEM, 20);
    t.step({ type: 'generator.start' });
    rolling(t);
    t.until(() => t.b.fuel.fire > HOUR, HOUR);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    const before = hours(t);
    t.run(HOUR);
    for (let i = 0; i < HOUR; i++) t.sim.step(copy, []);
    expect(before - hours(t)).toBeCloseTo(1, 2);
    expect(copy.state.battle!.fuel).toEqual(t.b.fuel);
  });
});
