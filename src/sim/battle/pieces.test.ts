/** Turrets come from the workbench (docs/DECISIONS.md, 2026-12-24, addendum 30): plans that wait for a finished part, the bench that makes it, taking off, wrecks, the start. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { outerNeighbours } from './derive';
import { deviceStatus } from './devices';
import { owed } from './food';
import { jobWaits, shortGoods } from './jobs';
import { BARE, bench, eventsOf, give, have, HOUSE, putObject, setAll, stageRaid, type Bench } from './testHelpers';
import type { DeckObject } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const GUN = 'turret';
const TUBE = 'mortar';
const FLAME = 'flame';
const PART = 'component';
const { recipes, takes, parts } = B.objects.workbench!.device!;
const STEEL = recipes![GUN]!.takes.steel!;
const TUBE_TAKES = recipes![TUBE]!.takes as { steel: number; component: number };
/** All the steel in a mortar, that of its components as well. */
const TUBE_STEEL = TUBE_TAKES.steel + TUBE_TAKES.component * recipes![PART]!.takes.steel!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const byId = (t: Bench, id: number): DeckObject => t.b.objects.find((o) => o.id === id)!;
const mounted = (t: Bench): number => Object.values(t.world.state.map.mount).filter((x) => !x.wrecked).length;
const waits = (t: Bench): string | null => jobWaits(board(t), t.b.jobs[0]!, t.world.clock);
const books = (t: Bench, item: string): number => (t.b.made[item] ?? 0) - (t.b.used[item] ?? 0);

/** A house in the morning with a workbench or without, where the otters do only what is in `columns`. */
function house(columns: readonly Column[], { shop = true, ...start }: Partial<StartDef> & { shop?: boolean } = {}): Bench & { shop: number } {
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, turrets: [], objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'rig'].includes(o.def)), research: ['mortar'], ...start } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = columns.includes(c) ? 'first' : 'never';
  t.b.targets[PART]!.amount = 0;
  return Object.assign(t, { shop: shop ? putObject(t, 'workbench', 6, 1) : -1 });
}
const plan = (t: Bench, def: string, x: number, y: number): void => void t.step({ type: 'build.place', def, tile: t.at(x, y), turned: false });

describe('the numbers', () => {
  it('are what was decided, pinned here and nowhere else', () => {
    expect(recipes![GUN]!.takes).toEqual({ steel: 40 });
    expect(TUBE_TAKES).toEqual({ steel: 80, component: 6 });
    // Off, unless the player wants some in stock.
    expect([B.day.targets[GUN]!.amount, B.day.targets[TUBE]!.amount]).toEqual([0, 0]);
  });

  it('fit together: what bears the name of a building is all it costs, and the bench holds what one takes', () => {
    for (const [id, item] of Object.entries(B.items)) {
      if (!item.piece) continue;
      expect([id, B.structures[id]!.cost]).toEqual([id, { [id]: 1 }]);
      for (const [x, n] of Object.entries(recipes![id]!.takes)) expect(x === takes!.item ? takes!.room : parts[x]).toBeGreaterThanOrEqual(n);
    }
  });
});

describe('a plan for a turret', () => {
  it('waits for a piece, which the bench makes and an otter carries there', () => {
    const t = house(['crafting', 'construction', 'hauling']);
    give(t, { tile: t.at(6, 6) }, 'steel', STEEL + 20);
    plan(t, GUN, 4, 0);
    expect(t.b.jobs[0]!.cost).toEqual({ [GUN]: 1 });
    const events = t.until(() => mounted(t) === 1, 6 * HOUR);
    expect(eventsOf(events, 'device.made').map((e) => e.item)).toEqual([GUN]);
    t.run(3 * HOUR);
    // One was made, no other is begun, and what is left of the steel is still there.
    expect([books(t, GUN), have(t, 'steel'), byId(t, t.shop).progress]).toEqual([0, 20, 0]);
  });

  it('is served within three hours at the bench for one otter', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', STEEL);
    plan(t, GUN, 4, 0);
    const from = t.world.clock.tick;
    t.until(() => have(t, GUN) === 1, 6 * HOUR);
    expect((t.world.clock.tick - from) / HOUR).toBeLessThan(3.2);
    expect((t.world.clock.tick - from) / HOUR).toBeGreaterThan(1.8);
  });

  it('says what it waits for', () => {
    const t = house([], { shop: false });
    for (const o of t.b.otters) o.marks.construction = 'first';
    plan(t, GUN, 4, 0);
    expect(waits(t)).toBe('noBench');
    putObject(t, 'workbench', 6, 1);
    t.step();
    expect([waits(t), shortGoods(board(t), t.b.jobs[0]!)]).toEqual(['noGoods', ['steel']]);
    give(t, { tile: t.at(6, 6) }, 'steel', STEEL);
    expect(waits(t)).toBe('bench');
  });

  it('comes before stock targets, and a piece in stock is used first', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', STEEL + 30);
    t.step({ type: 'target.set', item: PART, amount: 5, noLimit: false });
    plan(t, GUN, 4, 0);
    const events = t.until(() => have(t, PART) === 2, 8 * HOUR);
    expect(eventsOf(events, 'device.made').map((e) => e.item)).toEqual([GUN, PART, PART]);
    // The next plan takes the piece that lies there: none is owed for the first alone, one for the second.
    expect(owed(board(t), GUN)).toBe(0);
    plan(t, GUN, 2, 0);
    expect(owed(board(t), GUN)).toBe(1);
  });

  it('gets a mortar with its components from the same bench', () => {
    const t = house(['crafting', 'construction', 'hauling']);
    give(t, { tile: t.at(6, 6) }, 'steel', 75);
    give(t, { tile: t.at(5, 6) }, 'steel', TUBE_STEEL - 75);
    plan(t, TUBE, 4, 0);
    expect(waits(t)).not.toBe('noGoods');
    const events = t.until(() => mounted(t) === 1, 24 * HOUR);
    const made = eventsOf(events, 'device.made').map((e) => e.item);
    expect([made.filter((x) => x === PART).length, made.filter((x) => x === TUBE).length, made.length]).toEqual([TUBE_TAKES.component, 1, TUBE_TAKES.component + 1]);
    expect(['steel', PART, TUBE].map((x) => books(t, x))).toEqual([0, 0, 0]);
  });

  it('gets a flame turret with its components and its refined fuel, which nobody burns meanwhile', () => {
    const { steel = 0, component = 0, chemfuel = 0 } = recipes![FLAME]!.takes;
    const per = B.objects.refinery!.device!.recipes!.chemfuel!.takes.shale!;
    // From shale, and from fuel that is there already while the generator is nearly empty and asks for it.
    for (const there of [0, chemfuel]) {
      const t = house(['crafting', 'construction', 'hauling'], { research: ['refinery'], fuel: there > 0 ? 100 : 300 });
      t.b.targets.chemfuel!.amount = 0;
      putObject(t, 'refinery', 1, 6, true);
      give(t, { tile: t.at(6, 6) }, 'steel', 75);
      if (there > 0) give(t, { tile: t.at(5, 6) }, 'chemfuel', there);
      else give(t, { tile: t.at(5, 6) }, 'shale', chemfuel * per + 60);
      plan(t, FLAME, 4, 0);
      const events = t.until(() => mounted(t) === 1, 48 * HOUR);
      const made = eventsOf(events, 'device.made').map((e) => e.item);
      expect([made.filter((x) => x === PART).length, made.filter((x) => x === FLAME).length]).toEqual([component, 1]);
      expect([books(t, 'steel'), books(t, PART), books(t, FLAME)]).toEqual([75 - steel - component * recipes![PART]!.takes.steel!, 0, 0]);
      if (there > 0) expect(books(t, 'chemfuel')).toBe(0);
      expect(Object.values(t.world.state.map.mount)[0]!.def).toBe(FLAME);
    }
  });

  it('what an otter carries from one rack to another is aboard: nothing is made in its place', () => {
    const t = house([], { research: ['refinery'] });
    const need = recipes![FLAME]!.takes[PART]!;
    t.step({ type: 'debug.goods', item: PART, amount: need }, { type: 'build.place', def: FLAME, tile: t.at(4, 0), turned: false });
    expect(owed(board(t), PART)).toBe(0);
    for (const goods of Object.values(t.b.stock)) delete goods[PART];
    expect(owed(board(t), PART)).toBe(need);
    Object.assign(t.b.otters[0]!, { carry: { item: PART, amount: need, fresh: 1 }, haul: { item: PART, amount: need, picks: [], to: { at: 'tile', id: t.at(6, 6) } } });
    expect(owed(board(t), PART)).toBe(0);
  });

  it('for a flame turret needs the refinery researched', () => {
    const t = house([], { research: [] });
    expect(t.reason({ type: 'build.place', def: FLAME, tile: t.at(4, 0), turned: false })).toBe('needsResearch');
  });

  it('makes no more than plans wait for, with several benches', () => {
    const t = house(['crafting']);
    putObject(t, 'workbench', 6, 6);
    putObject(t, 'workbench', 1, 6);
    for (const x of [3, 4, 5]) give(t, { tile: t.at(x, 6) }, 'steel', 60);
    plan(t, GUN, 4, 0);
    plan(t, GUN, 2, 0);
    t.run(8 * HOUR);
    expect(books(t, GUN)).toBe(2);
  });

  it('that is cancelled leaves the piece in stock, and one that is begun is finished once more', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', 2 * STEEL);
    plan(t, GUN, 4, 0);
    t.until(() => byId(t, t.shop).progress > 0, 3 * HOUR);
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    t.run(4 * HOUR);
    expect([have(t, GUN), have(t, 'steel'), byId(t, t.shop).progress]).toEqual([1, STEEL, 0]);
    plan(t, GUN, 2, 0);
    t.run(3 * HOUR);
    expect(books(t, GUN)).toBe(1);
  });
});

describe('in the middle of a piece', () => {
  const begun = (): Bench & { shop: number } => {
    const t = house(['crafting', 'hauling']);
    give(t, { tile: t.at(6, 6) }, 'steel', STEEL);
    plan(t, GUN, 4, 0);
    t.until(() => byId(t, t.shop).progress > 0, 3 * HOUR);
    t.run(20);
    return t;
  };

  it('a switch keeps the work and the steel', () => {
    const t = begun();
    const { progress } = byId(t, t.shop);
    t.step({ type: 'device.power', object: t.shop, on: false });
    t.run(2 * HOUR);
    expect([byId(t, t.shop).progress >= progress, books(t, 'steel'), books(t, GUN)]).toEqual([true, STEEL, 0]);
    t.step({ type: 'device.power', object: t.shop, on: true });
    t.until(() => have(t, GUN) === 1, 4 * HOUR);
    expect(books(t, 'steel')).toBe(0);
  });

  it('nothing else gets the components of a mortar, or the bench could neither finish it nor make new ones', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', 75);
    give(t, { tile: t.at(5, 6) }, 'steel', TUBE_STEEL - 75);
    plan(t, TUBE, 4, 0);
    t.until(() => byId(t, t.shop).makes === TUBE && byId(t, t.shop).progress > 0, 24 * HOUR);
    for (const o of t.b.otters) Object.assign(o.marks, { crafting: 'never', construction: 'first', hauling: 'first' });
    plan(t, 'freezerRack', 1, 6);
    give(t, { tile: t.at(4, 6) }, 'steel', 60);
    t.run(3 * HOUR);
    expect(byId(t, t.shop).holds[PART]).toBe(TUBE_TAKES.component);
    for (const o of t.b.otters) o.marks.crafting = 'normal';
    t.until(() => mounted(t) === 1 && t.b.objects.some((o) => o.def === 'freezerRack'), 24 * HOUR);
  });

  it('a raid keeps them as well', () => {
    const t = begun();
    const [m] = stageRaid(t, [[4, -30]], 1e6);
    t.step({ type: 'lever.set', down: true });
    t.run(20 * battleConfig.tickRate);
    expect([books(t, 'steel'), books(t, GUN)]).toEqual([STEEL, 0]);
    m!.hp = 0;
    t.b.monsters.length = 0;
    t.until(() => !t.b.raid, HOUR);
    if (t.b.leverDown) t.step({ type: 'lever.set', down: false });
    t.until(() => have(t, GUN) === 1, 4 * HOUR);
  });

  it('taking the bench down gives the steel back, and the plan says that it needs one', () => {
    const t = begun();
    for (const o of t.b.otters) o.marks.construction = 'first';
    t.step({ type: 'demolish.order', tile: byId(t, t.shop).tile });
    t.until(() => !byId(t, t.shop), 3 * HOUR);
    expect(books(t, GUN)).toBe(0);
    expect(have(t, 'steel')).toBeGreaterThanOrEqual(STEEL);
    expect(waits(t)).toBe('noBench');
  });

  it('saving and loading changes nothing', () => {
    const t = begun();
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 3 * HOUR; i++) {
      t.sim.step(t.world, []);
      t.sim.step(copy, []);
    }
    expect(saveWorld(copy)).toBe(saveWorld(t.world));
    expect(books(t, GUN)).toBe(1);
  });
});

describe('the bench', () => {
  it('chooses by itself, and makes no mortar before it is researched', () => {
    const t = house(['crafting'], { research: [] });
    give(t, { tile: t.at(6, 6) }, 'steel', 75);
    expect(t.reason({ type: 'device.make', object: t.shop, item: PART })).toBe('choosesItself');
    expect(t.reason({ type: 'target.set', item: TUBE, amount: 1, noLimit: false })).toBe('needsResearch');
    t.run(HOUR);
    expect(deviceStatus(board(t), byId(t, t.shop))).toBe('enough');
  });

  it('makes turrets for the stock when the player wants some', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', 75);
    give(t, { tile: t.at(5, 6) }, 'steel', 75);
    t.step({ type: 'target.set', item: GUN, amount: 2, noLimit: false });
    t.run(9 * HOUR);
    expect(have(t, GUN)).toBe(2);
  });
});

describe('a turret that stands', () => {
  it('comes off whole and goes on again somewhere else, without any steel', () => {
    const t = house(['construction', 'hauling'], { shop: false, turrets: [{ def: GUN, x: 4, y: 0 }] });
    t.step({ type: 'demolish.order', tile: t.at(4, 0) });
    t.until(() => mounted(t) === 0, 2 * HOUR);
    expect([have(t, GUN), have(t, 'steel')]).toEqual([1, 0]);
    plan(t, GUN, 2, 0);
    t.until(() => mounted(t) === 1, 2 * HOUR);
    expect(books(t, GUN)).toBe(0);
  });

  it('is repaired from a wreck with a share of its material, and cleared away gives a share of that', () => {
    for (const [def, whole] of [[GUN, recipes![GUN]!.takes], [TUBE, recipes![TUBE]!.takes]] as const) {
      const t = house(['construction', 'hauling'], { shop: false, turrets: [{ def, x: 4, y: 0 }] });
      t.world.state.map.mount[String(t.at(4, 0))]!.wrecked = true;
      t.step({ type: 'repair.order', tile: t.at(4, 0) });
      const job = t.b.jobs.find((j) => j.kind === 'repair')!;
      expect(job.cost).toEqual(Object.fromEntries(Object.entries(whole).map(([item, n]) => [item, Math.ceil(n * B.work.wreckRepairShare)])));

      const gone = house(['construction', 'hauling'], { shop: false, turrets: [{ def, x: 4, y: 0 }] });
      gone.b.rebuild = false;
      const { mount } = gone.world.state.map;
      mount[String(gone.at(4, 0))]!.wrecked = true;
      gone.step({ type: 'demolish.order', tile: gone.at(4, 0) });
      gone.until(() => mount[String(gone.at(4, 0))] === undefined, 2 * HOUR);
      expect([have(gone, def), ...Object.keys(whole).map((item) => have(gone, item))]).toEqual([0, ...Object.values(whole).map((n) => Math.floor(n * B.work.rubbleRefund))]);
    }
  });
});

describe('the start', () => {
  const { start } = B;

  it('has the basic guns, a step in every inner corner and one turret, on a corner away from the cut', () => {
    const t = bench(1, B);
    const defs = start.objects.map((o) => o.def);
    expect([defs.filter((d) => d === 'gearRack').length, start.turrets.length]).toEqual([1, 1]);
    const last = B.deck.size - 1;
    const corners = [[1, 1], [last - 1, 1], [1, last - 1], [last - 1, last - 1]];
    expect(start.objects.filter((o) => o.def === 'firingStep').map((o) => [o.x, o.y])).toEqual(corners);
    for (const [x, y] of corners) expect(outerNeighbours(board(t).d, t.at(x!, y!)).length).toBeGreaterThan(0);
    const [gun] = start.turrets;
    expect(gun!.def).toBe(GUN);
    expect([0, last]).toContain(gun!.y);
    expect(gun!.x).toBe(last);
  });
});
