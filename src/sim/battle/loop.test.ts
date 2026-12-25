/** Work that never got anywhere, found by the second review of build 2. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column } from '../../config';
import { StuckWatch } from './invariants';
import { bench, CORNERS, fell, free, give, have, objectOf, putBuilding, store, type Bench, MILL, RAW, RAW_GUNS } from './testHelpers';
import type { DeckObject, Otter } from './types';
import { footprint } from './derive';
import { deviceStatus, lotReady } from './devices';
import { readBattle, type Board } from './battle';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;

/** A machine at (6, 6) that gets its goods from the racks above it; the tile between the two will be walled up. */
function room(def: 'stove' | 'smelter', stone: number, plan = true): { t: Bench; worker: Otter } {
  const food = def === 'stove';
  const objects = [
    ...CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed', 'materialRack'].includes(o.def) && !(o.x === 7 && o.y === 2)),
    { def: food ? 'freezerRack' : 'materialRack', x: 7, y: 2, turned: false },
    { def, x: 6, y: 6, turned: !food },
  ];
  const t = bench(1, { era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: {}, objects } });
  const column: Column = food ? 'cooking' : 'crafting';
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
  const [worker, builder] = t.b.otters as [Otter, Otter];
  worker.marks[column] = 'normal';
  builder.marks.construction = 'normal';
  for (const o of t.b.otters) {
    free(t, o);
    o.hunger = 100;
  }
  give(t, { tile: t.at(7, 2) }, food ? 'mushroom' : 'ore', 24);
  if (stone > 0) give(t, { tile: t.at(6, 1) }, 'stone', stone);
  if (plan) t.step({ type: 'build.place', def: 'wall', tile: t.at(6, 5), turned: false });
  return { t, worker };
}

/** What it makes in four hours, and how often the worker took its place. */
function work({ t, worker }: ReturnType<typeof room>, def: string): { made: number; begun: number } {
  const machine = objectOf(t, def);
  let begun = 0;
  let was = false;
  for (let i = 0; i < 4 * HOUR; i++) {
    t.step();
    const at = worker.device === machine.id;
    if (at && !was) begun++;
    was = at;
  }
  return { made: ['fineMeal', 'simpleMeal', 'steel'].reduce((sum, item) => sum + have(t, item), 0), begun };
}

describe('a plan beside a machine', () => {
  for (const def of ['stove', 'smelter'] as const) {
    for (const stone of [0, 20]) {
      it(`keeps nobody from working at the ${def}, ${stone > 0 ? 'with' : 'without'} stone for it`, () => {
        const undisturbed = work(room(def, 0, false), def);
        const here = room(def, stone);
        const { t } = here;
        const { made, begun } = work(here, def);
        // The detour around the wall costs a little.
        expect(made).toBeGreaterThanOrEqual(undisturbed.made - 1);
        expect(made).toBeGreaterThan(2);
        expect(begun).toBeLessThanOrEqual(undisturbed.begun + 2);
        expect(t.b.jobs.length).toBe(stone > 0 ? 0 : 1);
      });
    }
  }
});

describe('the watch for work that gets nowhere', () => {
  /** The faults it reports when these otters take their places at the stove in turn; -1 = nobody. */
  const report = (turns: readonly number[], finish = false): string[] => {
    const { t } = room('stove', 0, false);
    const stove = objectOf(t, 'stove');
    const watch = new StuckWatch(t.config);
    const out: string[] = [];
    for (const who of turns) {
      for (const o of t.b.otters) o.device = -1;
      const cook = t.b.otters[who];
      if (cook) cook.device = stove.id;
      stove.progress = 10;
      t.world.clock.tick += 400;
      t.world.clock.colonyTick += 40;
      out.push(...watch.check(t.world));
      if (cook && finish) stove.progress = 0;
      if (finish) out.push(...watch.check(t.world));
    }
    return out.filter((x) => x.includes('took its place'));
  };
  const often = B.day.flutter.switches;

  it('reports one that sits down again and again and finishes nothing', () => {
    expect(report(Array.from({ length: often }, () => [0, -1]).flat())).toHaveLength(1);
    expect(report(Array.from({ length: often }, () => [0, -1]).flat(), true)).toEqual([]);
  });

  it('says nothing when one cook takes over from another', () => {
    expect(report([0, 1, 0, 1, 2, 1].slice(0, 2 * often - 2))).toEqual([]);
  });
});

describe('the lever', () => {
  it('stops one that feeds at once, in the middle of a step too', () => {
    const t = bench(1, { era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: { preservedMeal: 6 } } });
    const [helper, patient] = t.b.otters as [Otter, Otter];
    for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
    helper.marks.care = 'normal';
    fell(t, patient);
    Object.assign(patient, { bed: t.b.objects.find((o) => o.def === 'bed')!.id, hunger: 10 });
    t.until(() => helper.care?.kind === 'feed' && helper.cost > 0, HOUR);
    t.step({ type: 'debug.raid', count: 1 }, { type: 'lever.set', down: true });
    expect([helper.care, helper.meal]).toEqual([null, null]);
  });
});

describe('a nearly full rack', () => {
  it('gets no crumbs off a pile that a plan waits for: they would only be carried back out', () => {
    const objects = CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def) || (o.def === 'materialRack' && o.x === 6));
    const t = bench(1, { ...RAW_GUNS, era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: {}, objects } });
    const [o] = t.b.otters as [Otter];
    for (const x of t.b.otters) for (const c of COLUMNS) x.marks[c] = 'never';
    o.marks.hauling = 'first';
    o.marks.construction = 'normal';
    const rack = t.at(6, 1);
    give(t, { tile: rack }, 'stone', B.objects.materialRack!.rackVolume - 1);
    const pile = B.goods.floorVolume - 5;
    for (let k = 0; k * pile < RAW; k++) give(t, { tile: t.at(6, 5 + k) }, 'steel', pile);
    t.step({ type: 'build.place', def: 'turret', tile: t.at(4, 8), turned: false });
    const plan = t.b.jobs[0]!;
    const into: number[] = [];
    t.until(() => {
      if (o.haul?.to.at === 'tile') into.push(o.haul.amount);
      return plan.got.steel === plan.cost.steel;
    }, t.seconds(30));
    expect(into).toEqual([]);
  });

  it('does not keep goods from the next rack, which has room', () => {
    const objects = CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def) || (o.def === 'materialRack' && o.y === 1));
    const t = bench(1, { ...RAW_GUNS, era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: {}, objects } });
    for (const x of t.b.otters) for (const c of COLUMNS) x.marks[c] = c === 'hauling' ? 'normal' : 'never';
    const [near, next] = [t.at(6, 1), t.at(7, 1)];
    give(t, { tile: near }, 'stone', B.objects.materialRack!.rackVolume - 1);
    give(t, { tile: t.at(6, 5) }, 'steel', B.goods.floorVolume - 5);
    // A plan that nobody builds waits for steel.
    t.step({ type: 'build.place', def: 'turret', tile: t.at(4, 8), turned: false });
    t.until(() => (t.b.stock[String(next)]?.steel ?? 0) === B.goods.floorVolume - 5, t.seconds(60));
  });
});

describe('what a machine makes', () => {
  const { outVolume } = MILL.device!;
  const { lotVolume, floorVolume } = B.goods;
  /** The mill stands where all four tiles beside it are free. */
  const objects = CORNERS.objects.map((o) => (o.def === 'mill' ? { ...o, x: 2, y: 6 } : o));
  /** One miner that digs shale, and nobody who carries. */
  const digging = (): { t: Bench; mill: DeckObject; miner: Otter; beside: number[] } => {
    const t = bench(1, { era: { ...B.era, on: false }, start: { ...CORNERS, hour: 8, goods: {}, objects } });
    for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
    const miner = t.b.otters[0] as Otter;
    miner.marks.research = 'normal';
    miner.hunger = 100;
    const mill = objectOf(t, 'mill');
    const { width } = t.world.state.map;
    const own = footprint(MILL, mill.tile, mill.turned, width);
    return { t, mill, miner, beside: own.flatMap((x) => [x - 1, x + 1, x - width, x + width]).filter((x) => !own.includes(x)) };
  };
  const lying = (t: Bench): [number, number][] => Object.entries(t.b.stock).filter(([, x]) => x.shale).map(([tile, x]) => [Number(tile), x.shale!]);

  it('goes on the floor beside it in lots while it runs, and all of it when its otter leaves', () => {
    const { t, mill, miner, beside } = digging();
    t.until(() => lying(t).length > 0, 4 * HOUR);
    expect(lying(t).map(([, n]) => n)).toEqual([lotVolume]);
    expect(miner.device).toBe(mill.id);
    t.until(() => lying(t).length > 1, 4 * HOUR);
    for (const [tile, n] of lying(t)) expect([beside.includes(tile), n]).toEqual([true, lotVolume]);
    t.until(() => (mill.holds.shale ?? 0) > 3, HOUR);
    t.step({ type: 'otter.mark', otter: miner.id, column: 'research', mark: 'never' });
    t.run(2);
    expect(mill.holds.shale ?? 0).toBe(0);
    expect(lying(t).reduce((sum, [, n]) => sum + n, 0)).toBe(have(t, 'shale') - store(t));
  });

  it('is not carried off piece by piece while somebody is on the way for a whole lot', () => {
    const { t, mill } = digging();
    t.until(() => (mill.holds.shale ?? 0) >= 3, HOUR);
    // A lot of it waits in the tray, and somebody comes for that.
    const more = lotVolume - mill.holds.shale!;
    mill.holds.shale = lotVolume + 1;
    t.b.made.shale = (t.b.made.shale ?? 0) + more + 1;
    const g = (): Board => readBattle(t.sim, t.world)!;
    expect(lotReady(g(), mill, 'shale')).toBe(true);
    t.b.otters[1]!.haul = { item: 'shale', picks: [{ from: { at: 'object', id: mill.id }, amount: lotVolume }], to: { at: 'tile', id: t.at(6, 1) } } as Otter['haul'];
    expect(lotReady(g(), mill, 'shale')).toBe(false);
  });

  it('never lies where a plan is, in a doorway or on a bed, and stops the machine only when floor and tray are full', () => {
    const { t, mill } = digging();
    const plan = t.at(2, 5);
    t.step({ type: 'build.place', def: 'materialRack', tile: plan, turned: false });
    putBuilding(t, 'door', 1, 6);
    // The tile below it is the only way to the combat rack: one is left.
    const free = t.at(3, 6);
    const status = (): string => deviceStatus(readBattle(t.sim, t.world)!, mill);
    t.until(() => status() === 'noRoom', 24 * HOUR);
    expect(t.b.stock[String(plan)]).toBeUndefined();
    expect(t.b.stock[String(t.at(1, 6))]).toBeUndefined();
    expect([t.b.stock[String(t.at(2, 7))], t.b.stock[String(free)]?.shale, mill.holds.shale]).toEqual([undefined, floorVolume, outVolume]);
  });
});
