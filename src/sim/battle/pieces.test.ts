/** Turrets come from the workbench (docs/DECISIONS.md, 2026-12-24, addendum 30): plans that wait for a finished part, the bench that makes it, taking off, wrecks, the start. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { outerNeighbours } from './derive';
import { deviceStatus } from './devices';
import { owed } from './food';
import { amountOf, fuelWorth, room as fitsAt, trayRoom } from './goods';
import { jobWaits, shortGoods } from './jobs';
import { BARE, arm, bench, eventsOf, give, have, HOUSE, putBuilding, putObject, setAll, stageRaid, type Bench } from './testHelpers';
import type { DeckObject } from './types';
import type { GameEvent } from '../types';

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
/** More than the bench has room for of anything else it makes. */
const LARGE = 'autocannon';
const LARGE_TAKES = recipes![LARGE]!.takes as { steel: number; component: number };
const LARGE_STEEL = LARGE_TAKES.steel + LARGE_TAKES.component * recipes![PART]!.takes.steel!;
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
    expect(LARGE_TAKES).toEqual({ steel: 160, component: 12 });
    // A working day at the bench and twenty minutes on the walls.
    expect([recipes![LARGE]!.seconds, B.structures[LARGE]!.buildSeconds]).toEqual([8 * B.time.hourSeconds, B.time.hourSeconds / 3]);
    // Off, unless the player wants some in stock.
    expect([B.day.targets[GUN]!.amount, B.day.targets[TUBE]!.amount]).toEqual([0, 0]);
  });

  it('fit together: what bears the name of a building is all it costs, and the bench holds what one takes', () => {
    for (const [id, item] of Object.entries(B.items)) {
      if (!item.piece) continue;
      expect([id, B.structures[id]!.cost]).toEqual([id, { [id]: 1 }]);
      for (const [x, n] of Object.entries(recipes![id]!.takes)) expect(trayRoom(B.objects.workbench!.device, x, (y) => y === id)).toBeGreaterThanOrEqual(n);
    }
    const room = (item: string, piece: string): number => trayRoom(B.objects.workbench!.device, item, (x) => x === piece);
    // A piece that takes more than the bench usually has room for has room for all of it; the others get no more than before.
    expect([room('steel', LARGE), room('steel', GUN)]).toEqual([LARGE_TAKES.steel, takes!.room]);
    expect([room(PART, LARGE), room(PART, TUBE)]).toEqual([LARGE_TAKES.component, parts[PART]]);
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
    t.step({ type: 'target.set', item: PART, way: 'stock', amount: 5 });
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

describe('a gun that takes more than the bench has room for otherwise', () => {
  const { w, h } = battleConfig.buildings[LARGE]!;
  /** The block of walls stands, and so many piles of steel lie about, which are worth `steel` together. */
  const ready = (steel: number, start: Parameters<typeof house>[1] = {}, columns: readonly Column[] = ['crafting', 'construction', 'hauling']): Bench & { shop: number } => {
    // Nothing where the block stands or before the machines.
    const objects = HOUSE.objects.filter((o) => o.def === 'heart' || (o.def === 'bed' && o.x === 1));
    const t = house(columns, { research: Object.keys(B.research), objects, ...start });
    for (let i = 0; i < w * h; i++) putBuilding(t, 'wall', 2 + (i % w), 1 + Math.floor(i / w));
    const pile = B.goods.floorVolume;
    for (let i = 0; i * pile < steel; i++) give(t, { tile: t.at(1 + (i % 7), 5 + Math.floor(i / 7)) }, 'steel', Math.min(pile, steel - i * pile));
    // It takes days: nobody goes hungry meanwhile, and the generator runs on.
    const { step } = t;
    const cared = (): GameEvent[] => {
      if (t.world.clock.tick % HOUR === 0) {
        setAll(t, { hunger: 100, rest: 100 });
        const heart = t.b.objects.find((o) => o.def === 'heart')!;
        give(t, { object: heart.id }, B.fuel.item, Math.floor((B.fuel.capacity - fuelWorth(B, heart.holds)) / B.items[B.fuel.item]!.fuel));
      }
      return step();
    };
    t.until = (done, limit) => {
      const out: GameEvent[] = [];
      for (let i = 0; i < limit; i++) {
        out.push(...cared());
        if (done()) return out;
      }
      throw new Error(`not reached within ${limit} ticks: ${JSON.stringify([byId(t, t.shop), t.b.stock, t.b.otters.map((o) => [o.x, o.y, o.haul, o.carry, o.device])])}`);
    };
    t.run = (n) => Array.from({ length: n }, cared).flat();
    return t;
  };
  const order = (t: Bench): void => plan(t, LARGE, 2, 1);
  const stands = (t: Bench): boolean => Object.values(t.world.state.map.mount).some((m) => m.def === LARGE && !m.wrecked);

  it('is made from exactly the steel that it and its components take, by the same bench', () => {
    const t = ready(LARGE_STEEL);
    order(t);
    expect(t.b.jobs.map((j) => j.cost)).toEqual([{ [LARGE]: 1 }]);
    const made = eventsOf(t.until(() => stands(t), 48 * HOUR), 'device.made').map((e) => e.item);
    expect([made.filter((x) => x === PART).length, made.filter((x) => x === LARGE).length, made.length]).toEqual([LARGE_TAKES.component, 1, LARGE_TAKES.component + 1]);
    expect(['steel', PART, LARGE].map((x) => books(t, x))).toEqual([0, 0, 0]);
  });

  it('and with two benches, which do not take it from each other', () => {
    const t = ready(LARGE_STEEL);
    // Along the wall, or it would cut the house in two together with the block.
    putObject(t, 'workbench', 2, 7);
    order(t);
    t.until(() => stands(t), 48 * HOUR);
    expect(['steel', PART, LARGE].map((x) => books(t, x))).toEqual([0, 0, 0]);
  });

  it('comes to be with steel that trickles in, and hardly a free tile on the floor', () => {
    const t = ready(0);
    // Every free tile full of stone, but the way in to the bench and two beside it.
    const free = [t.at(6, 3), t.at(7, 3)];
    for (let y = 1; y < B.deck.size - 1; y++) for (let x = 1; x < B.deck.size - 1; x++) {
      const tile = t.at(x, y);
      const g = board(t);
      if (!free.includes(tile) && g.map.base[String(tile)] === undefined && g.d.objectOn[tile] === -1) give(t, { tile }, 'stone', B.goods.floorVolume);
    }
    order(t);
    let brought = 0;
    for (let i = 0; i < 72 * HOUR && !stands(t); i++) {
      const amount = Math.min(10, LARGE_STEEL - brought);
      const tile = i % 100 === 0 && amount > 0 ? free.find((x) => fitsAt(board(t), { at: 'tile', id: x }, 'steel') >= amount) : undefined;
      if (tile !== undefined) {
        give(t, { tile }, 'steel', amount);
        brought += amount;
      }
      t.run(1);
    }
    expect([stands(t), ...['steel', PART, LARGE].map((x) => books(t, x))]).toEqual([true, 0, 0, 0]);
  });

  /** A smelter whose tiles are all full of stone but one, and steel that it makes one by one. */
  const smelts = (t: Bench): (() => void) => {
    const smelter = putObject(t, 'smelter', 6, 6);
    for (const [x, y] of [[5, 7], [6, 5], [7, 5]] as const) give(t, { tile: t.at(x, y) }, 'stone', B.goods.floorVolume);
    let brought = 0;
    return () => {
      if (t.world.clock.tick % 100 !== 0 || brought >= LARGE_STEEL || amountOf(byId(t, smelter).holds, 'steel') >= B.objects.smelter!.device!.outVolume) return;
      give(t, { object: smelter }, 'steel', 1);
      brought++;
    };
  };
  const made = (t: Bench, smelt: () => void, done: () => boolean): void => {
    for (let i = 0; i < 72 * HOUR && !done(); i++) {
      smelt();
      t.run(1);
    }
    expect([done(), ...['steel', PART].map((x) => books(t, x))]).toEqual([true, 0, 0]);
  };

  it('comes to be from a smelter that stands still once the tiles beside it are full, however much floor is free elsewhere', () => {
    const t = ready(0);
    const smelt = smelts(t);
    order(t);
    made(t, smelt, () => stands(t));
  });

  it('and when it is ordered at the bench, without a plan', () => {
    const t = ready(0);
    const smelt = smelts(t);
    // Components for an order are ordered as well: only for plans they are made unasked.
    t.step({ type: 'target.set', item: PART, way: 'count', amount: LARGE_TAKES.component }, { type: 'target.set', item: LARGE, way: 'count', amount: 1 });
    made(t, smelt, () => have(t, LARGE) === 1);
  });

  it('and with a bench before the other that nobody gets to', () => {
    const t = ready(0);
    // A room of its own around the first bench, with a locked door.
    for (const [x, y] of [[5, 1], [5, 2], [7, 3]] as const) putBuilding(t, 'wall', x, y);
    putBuilding(t, 'door', 6, 3);
    t.step({ type: 'door.lock', tile: t.at(6, 3), locked: true });
    const smelt = smelts(t);
    putObject(t, 'workbench', 1, 7);
    order(t);
    made(t, smelt, () => stands(t));
    expect(byId(t, t.shop).holds).toEqual({});
  });

  it('is made at a bench whose tray is full of steel for something else', () => {
    const t = ready(LARGE_TAKES.steel);
    byId(t, t.shop).makes = TUBE;
    give(t, { object: t.shop }, 'steel', takes!.room);
    give(t, { object: t.shop }, PART, parts[PART]!);
    give(t, { tile: t.at(6, 6) }, PART, LARGE_TAKES.component);
    t.step({ type: 'target.set', item: LARGE, way: 'count', amount: 1 });
    t.until(() => have(t, LARGE) === 1, 30 * HOUR);
  });

  it('leaves its steel on the racks until all of it is there, as long as they have room', () => {
    const t = ready(0);
    for (const x of [6, 7]) putObject(t, 'materialRack', x, 7);
    give(t, { tile: t.at(6, 7) }, 'steel', 60);
    give(t, { tile: t.at(6, 6) }, PART, LARGE_TAKES.component);
    order(t);
    t.run(12 * HOUR);
    expect([byId(t, t.shop).holds, have(t, 'steel')]).toEqual([{}, 60]);
  });

  it('refined fuel for a flame turret stays in its tank until there is enough', () => {
    const t = ready(50);
    const tank = putObject(t, 'fuelTank', 6, 6);
    const some = Math.floor(recipes![FLAME]!.takes.chemfuel! / 2);
    give(t, { object: tank }, 'chemfuel', some);
    plan(t, FLAME, 5, 0);
    t.run(12 * HOUR);
    expect(amountOf(byId(t, tank).holds, 'chemfuel')).toBe(some);
  });

  it('comes to be beside racks that are nearly full, and nobody carries its components to and fro (`StuckWatch` looks on)', () => {
    const t = ready(LARGE_STEEL - 60);
    for (const x of [6, 7]) {
      const rack = putObject(t, 'materialRack', x, 7);
      give(t, { tile: byId(t, rack).tile }, 'stone', B.objects.materialRack!.rackVolume - LARGE_TAKES.component / 3);
    }
    order(t);
    // Nobody is at the bench when some of them are done: they go onto a rack, and stay there.
    t.until(() => have(t, PART) === LARGE_TAKES.component / 3, 24 * HOUR);
    for (const o of t.b.otters) o.marks.crafting = 'never';
    t.run(3 * HOUR);
    expect(amountOf(byId(t, t.shop).holds, PART)).toBe(0);
    for (const o of t.b.otters) o.marks.crafting = 'first';
    t.run(30 * HOUR);
    expect([have(t, PART), stands(t)]).toEqual([LARGE_TAKES.component, false]);
    give(t, { tile: t.at(6, 6) }, 'steel', 25);
    give(t, { tile: t.at(7, 6) }, 'steel', 25);
    give(t, { tile: t.at(6, 5) }, 'steel', 10);
    t.until(() => stands(t), 48 * HOUR);
    expect(['steel', PART, LARGE].map((x) => books(t, x))).toEqual([0, 0, 0]);
  });

  it('called off half way gives all of it back, wherever it lies by then, and the bench goes on with something else', () => {
    /** When it is called off: with the tray half full, with some of its components made, with all but the last of its steel there. */
    const moments: ((t: Bench & { shop: number }) => boolean)[] = [
      (t) => amountOf(byId(t, t.shop).holds, 'steel') > takes!.room && byId(t, t.shop).progress === 0,
      (t) => have(t, PART) === Math.floor(LARGE_TAKES.component / 2),
      (t) => t.b.otters.some((o) => o.haul?.to.at === 'object' && o.haul.to.id === t.shop && o.carry?.item === 'steel' && byId(t, t.shop).makes === LARGE),
    ];
    for (const [n, moment] of moments.entries()) {
      const t = ready(LARGE_STEEL);
      order(t);
      t.until(() => moment(t), 48 * HOUR);
      t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
      t.run(3 * HOUR);
      const worth = (): number => books(t, 'steel') + books(t, PART) * recipes![PART]!.takes.steel!;
      expect([n, worth(), books(t, LARGE)]).toEqual([n, LARGE_STEEL, 0]);
      // Whatever still lies in the tray stands in nobody's way.
      plan(t, GUN, 5, 0);
      t.until(() => Object.values(t.world.state.map.mount).some((m) => m.def === GUN), 12 * HOUR);
      order(t);
      give(t, { tile: t.at(7, 7) }, 'steel', STEEL);
      t.until(() => stands(t), 48 * HOUR);
    }
  });

  describe('while its steel gathers in the tray', () => {
    const DOOR = 'door';
    const price = B.structures[DOOR]!.cost.steel!;
    const some = Math.floor(LARGE_TAKES.steel * 0.7);
    const inTray = (t: Bench & { shop: number }): number => amountOf(byId(t, t.shop)?.holds ?? {}, 'steel');
    /** All the steel there is lies in the tray, more than fits otherwise, and more is needed. */
    const gathering = (ask: (t: Bench) => void): Bench & { shop: number } => {
      const t = ready(some);
      give(t, { tile: t.at(6, 6) }, PART, LARGE_TAKES.component);
      ask(t);
      t.until(() => inTray(t) === some, 24 * HOUR);
      expect(some).toBeGreaterThan(takes!.room);
      return t;
    };
    const atBench = (t: Bench, amount: number): void => void t.step({ type: 'target.set', item: LARGE, way: 'count', amount });
    const doors = (t: Bench): number => Object.values(t.world.state.map.base).filter((x) => x.def === DOOR && !x.wrecked).length;

    it('none of it is lost when the bench is taken down', () => {
      const t = gathering(order);
      t.step({ type: 'demolish.order', tile: byId(t, t.shop).tile });
      t.until(() => byId(t, t.shop) === undefined, 24 * HOUR);
      expect([have(t, 'steel') >= some, have(t, PART)]).toEqual([true, LARGE_TAKES.component]);
      const lies = Object.values(t.b.stock).reduce((n, x) => n + amountOf(x, 'steel'), 0) + t.b.otters.reduce((n, o) => n + (o.carry?.item === 'steel' ? o.carry.amount : 0), 0);
      expect(lies).toBeGreaterThanOrEqual(some);
    });

    it('a door is built of it once the gun is called off, planned or ordered at the bench', () => {
      for (const [ask, stop] of [[order, (t: Bench) => void t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id })], [(t: Bench) => atBench(t, 1), (t: Bench) => atBench(t, 0)]] as const) {
        const t = gathering(ask);
        const before = doors(t);
        stop(t);
        give(t, { tile: t.at(6, 6) }, 'stone', B.structures[DOOR]!.cost.stone!);
        plan(t, DOOR, 6, 4);
        t.until(() => doors(t) === before + 1, 12 * HOUR);
        expect(have(t, 'steel')).toBe(some - price);
      }
    });

    it('a door that fell is raised with it first, and one that was planned before the gun is built first', () => {
      const t = gathering(order);
      const standing = doors(t);
      const [tile, door] = Object.entries(t.world.state.map.base).find(([, x]) => x.def === DOOR) ?? [];
      expect(door).toBeDefined();
      door!.wrecked = true;
      give(t, { tile: t.at(6, 6) }, 'stone', 25);
      t.step({ type: 'repair.order', tile: Number(tile) });
      t.until(() => doors(t) === standing, 24 * HOUR);
      expect(stands(t)).toBe(false);

      const u = ready(price);
      const before = doors(u);
      plan(u, DOOR, 6, 4);
      order(u);
      u.run(6 * HOUR);
      expect(inTray(u)).toBe(0);
      give(u, { tile: u.at(6, 6) }, 'stone', B.structures[DOOR]!.cost.stone!);
      u.until(() => doors(u) === before + 1, 12 * HOUR);
    });

    it('the bench makes a small turret of it that is planned, when the large one is only ordered', () => {
      const t = gathering((x) => atBench(x, 1));
      plan(t, GUN, 5, 0);
      t.until(() => mounted(t) === 1, 24 * HOUR);
      expect(have(t, 'steel')).toBe(some - STEEL);
      give(t, { tile: t.at(7, 7) }, 'steel', 25);
      give(t, { tile: t.at(7, 6) }, 'steel', 25);
      give(t, { tile: t.at(7, 5) }, 'steel', 25);
      give(t, { tile: t.at(6, 7) }, 'steel', 25);
      t.until(() => have(t, LARGE) === 1, 24 * HOUR);
    });

    it('a small turret planned after it waits its turn, and the bench says that it lacks steel', () => {
      const t = gathering(order);
      plan(t, GUN, 5, 0);
      t.run(6 * HOUR);
      expect([mounted(t), inTray(t), deviceStatus(board(t), byId(t, t.shop))]).toEqual([0, some, 'noInput']);
    });
  });

  it('waits for the rest of its steel without keeping it from a small plan that was there first', () => {
    const t = ready(LARGE_STEEL - 1);
    plan(t, GUN, 5, 0);
    order(t);
    t.until(() => mounted(t) === 1, 24 * HOUR);
    t.run(12 * HOUR);
    expect(stands(t)).toBe(false);
    give(t, { tile: t.at(7, 7) }, 'steel', STEEL + 1);
    t.until(() => stands(t), 48 * HOUR);
    expect(['steel', PART].map((x) => books(t, x))).toEqual([0, 0]);
  });

  it('is saved and loaded with a full tray', () => {
    const t = ready(LARGE_STEEL);
    order(t);
    t.until(() => amountOf(byId(t, t.shop).holds, 'steel') > takes!.room, 48 * HOUR);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 6 * HOUR; i++) {
      t.sim.step(t.world, []);
      t.sim.step(copy, []);
    }
    expect(saveWorld(copy)).toBe(saveWorld(t.world));
  });

  it('is found out after the second tier of the generator', () => {
    const t = house([], { research: [] });
    putObject(t, 'researchBench', 6, 6);
    expect(t.reason({ type: 'research.choose', project: LARGE })).toBe('needsProject');
    expect(t.reason({ type: 'build.place', def: LARGE, tile: t.at(2, 1), turned: false })).toBe('needsResearch');
    expect(t.reason({ type: 'target.set', item: LARGE, way: 'count', amount: 1 })).toBe('needsResearch');
    t.b.research.done.push('generator2');
    t.step({ type: 'research.choose', project: LARGE });
    expect(t.b.research.line[0]).toBe(LARGE);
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
    expect(t.reason({ type: 'target.set', item: TUBE, way: 'stock', amount: 1 })).toBe('needsResearch');
    t.run(HOUR);
    expect(deviceStatus(board(t), byId(t, t.shop))).toBe('enough');
  });

  it('makes turrets for the stock when the player wants some', () => {
    const t = house(['crafting']);
    give(t, { tile: t.at(6, 6) }, 'steel', 75);
    give(t, { tile: t.at(5, 6) }, 'steel', 75);
    t.step({ type: 'target.set', item: GUN, way: 'stock', amount: 2 });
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
      arm(t);
      t.step({ type: 'repair.order', tile: t.at(4, 0) });
      const job = t.b.jobs.find((j) => j.kind === 'repair')!;
      expect(job.cost).toEqual(Object.fromEntries(Object.entries(whole).map(([item, n]) => [item, Math.ceil(n * B.work.wreckRepairShare)])));

      const gone = house(['construction', 'hauling'], { shop: false, turrets: [{ def, x: 4, y: 0 }] });
      gone.b.rebuild = false;
      const { mount } = gone.world.state.map;
      mount[String(gone.at(4, 0))]!.wrecked = true;
      arm(gone);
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
