/** The line of the plans [director 2026-12-25]: whoever was ordered first gets its goods first, kind by kind, and is worked on first. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Column } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { amountOf, lacking } from './goods';
import { jobWaits } from './jobs';
import { buildProblem } from './placement';
import { BARE, bench, eventsOf, give, have, HOUSE, putObject, setAll, type Bench } from './testHelpers';
import { turnsOf } from './turns';
import type { GameCommand, GameEvent } from '../types';
import type { DeckObject, Job } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const PART = 'component';
const { recipes } = B.objects.workbench!.device!;
const TUBE = recipes!.mortar!.takes as { steel: number; component: number };
const REFINERY = B.objects.refinery!.cost as { steel: number; component: number };
const PER = recipes![PART]!.takes.steel!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const shopOf = (t: Bench): DeckObject => t.b.objects.find((o) => o.def === 'workbench')!;
const job = (t: Bench, def: string): Job => t.b.jobs.find((j) => j.def === def)!;
const mortars = (t: Bench): number => Object.values(t.world.state.map.mount).filter((x) => x.def === 'mortar').length;
const refineries = (t: Bench): number => t.b.objects.filter((o) => o.def === 'refinery').length;
const PLACES: Record<string, [number, number]> = { mortar: [3, 0], refinery: [1, 5], smelter: [3, 6], workbench: [6, 1], flame: [3, 8], fuelTank: [6, 2], researchBench: [5, 6], turret: [0, 3], freezerRack: [5, 2], stove: [4, 1], wall: [1, 3] };

/** A house in the morning with a workbench and these goods, where everybody does everything and nothing is made for stock. */
function house(goods: Record<string, number>, columns: readonly Column[] = COLUMNS, seed = 1, shop = true): Bench {
  const t = bench(seed, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, turrets: [], objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'rig'].includes(o.def)), research: ['mortar', 'refinery'] } });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = columns.includes(c) ? 'normal' : 'never';
  for (const target of Object.values(t.b.targets)) Object.assign(target, { amount: 0, noLimit: false });
  if (shop) putObject(t, 'workbench', 6, 1);
  lay(t, goods);
  return t;
}
/** Each kind on tiles of its own, no more on one than fits. */
function lay(t: Bench, goods: Record<string, number>): void {
  const free = [[6, 6], [6, 5], [6, 4], [6, 3], [5, 5], [2, 6], [1, 1], [2, 5]] as const;
  let i = 0;
  for (const item of Object.keys(goods)) {
    for (let left = goods[item]!; left > 0; i++) {
      const n = Math.min(left, Math.floor(B.goods.floorVolume / B.items[item]!.volume));
      const [x, y] = free[i % free.length]!;
      give(t, { tile: t.at(x, y) }, item, n);
      left -= n;
    }
  }
}
const place = (def: string): { type: 'build.place'; def: string; tile: number; turned: boolean } => ({ type: 'build.place', def, tile: 0, turned: false });
const plan = (t: Bench, ...defs: string[]): void => void t.step(...defs.map((def) => ({ ...place(def), tile: t.at(...PLACES[def]!) })));

describe('two plans, and goods for one of them', () => {
  // Enough for each alone, and too little for both.
  const steel = TUBE.steel + REFINERY.steel - 5;

  it('the one that was placed first is finished, whether a bench has to make it or not, and the other waits', () => {
    for (const [first, second] of [['mortar', 'refinery'], ['refinery', 'mortar']] as const) {
      const t = house({ steel, [PART]: TUBE.component });
      plan(t, first, second);
      t.until(() => job(t, first) === undefined, 8 * HOUR);
      expect(job(t, second), first).toBeDefined();
      expect([mortars(t), refineries(t)]).toEqual(first === 'mortar' ? [1, 0] : [0, 1]);
      t.run(HOUR);
      expect([jobWaits(board(t), job(t, second), t.world.clock), lacking(board(t), job(t, second)).length > 0]).toEqual(['noGoods', true]);
      // The rest comes, and it is finished as well.
      lay(t, { steel: 5 + REFINERY.component * PER + 30 });
      t.until(() => t.b.jobs.length === 0, 8 * HOUR);
    }
  });

  it('what an otter is told to do first comes first', () => {
    const t = house({ steel, [PART]: TUBE.component });
    plan(t, 'mortar', 'refinery');
    t.step({ type: 'otter.do', otter: t.b.otters[2]!.id, tile: job(t, 'refinery').tile });
    t.until(() => refineries(t) === 1, 3 * HOUR);
    expect(mortars(t)).toBe(0);
  });

  it('a piece that is begun keeps what it is made of while its otter is away, and is finished', () => {
    // The day of the record: the mortar was half made when the refinery was ordered, and the smith went to eat.
    const t = house({ steel: TUBE.steel, [PART]: TUBE.component });
    plan(t, 'mortar');
    const shop = shopOf(t);
    t.until(() => shop.progress > 0, 3 * HOUR);
    const smith = t.b.otters.find((o) => o.device === shop.id)!;
    plan(t, 'refinery');
    smith.marks.crafting = 'never';
    for (const o of t.b.otters) o.marks.crafting = 'never';
    lay(t, { steel: REFINERY.steel - 3 });
    for (let i = 0; i < HOUR; i++) {
      t.step();
      expect(shop.holds).toMatchObject(TUBE);
    }
    expect(refineries(t)).toBe(0);
    for (const o of t.b.otters) o.marks.crafting = 'normal';
    t.until(() => mortars(t) === 1, 4 * HOUR);
  });

  it('goods that were shared out between them before come together again', () => {
    const t = house({});
    plan(t, 'mortar', 'refinery');
    const shop = shopOf(t);
    const other = job(t, 'refinery');
    // As the save of that day had it: 40 of 80 steel in a half made mortar, 40 in the refinery, 37 in the rack.
    give(t, { object: shop.id }, 'steel', TUBE.steel / 2);
    give(t, { object: shop.id }, PART, TUBE.component);
    Object.assign(shop, { makes: 'mortar', progress: 1000 });
    other.got.steel = REFINERY.steel;
    t.b.made.steel = (t.b.made.steel ?? 0) + REFINERY.steel;
    lay(t, { steel: TUBE.steel / 2 - 3 });
    const again = loadWorld(saveWorld(t.world), t.config.version);
    expect(again.state.battle?.jobs).toHaveLength(2);
    t.until(() => mortars(t) === 1, 5 * HOUR);
    expect(t.b.jobs).toEqual([other]);
    expect(have(t, 'steel')).toBe(TUBE.steel + REFINERY.steel - 3 - TUBE.steel);
  });

  it('a half made piece out of which something was taken is given up for a plan that can be finished', () => {
    const t = house({});
    const shop = shopOf(t);
    give(t, { object: shop.id }, PART, TUBE.component);
    Object.assign(shop, { makes: 'mortar', progress: 1000 });
    lay(t, { steel: REFINERY.steel });
    plan(t, 'refinery');
    t.until(() => refineries(t) === 1, 4 * HOUR);
  });
});

describe('a piece for stock whose parts the same bench makes', () => {
  it('is made: what its otter brings together there is not carried away again', () => {
    const t = house({ steel: TUBE.steel + TUBE.component * PER });
    t.b.targets[PART]!.amount = TUBE.component;
    t.until(() => have(t, PART) === TUBE.component, 12 * HOUR);
    t.b.targets.mortar!.amount = 1;
    t.until(() => have(t, 'mortar') === 1, 12 * HOUR);
    expect([have(t, PART), have(t, 'steel')]).toEqual([0, 0]);
  });

  it('and so it is when both are asked for from the start', () => {
    const t = house({ steel: TUBE.steel + 2 * TUBE.component * PER });
    t.b.targets[PART]!.amount = TUBE.component;
    t.b.targets.mortar!.amount = 1;
    t.until(() => have(t, 'mortar') === 1, 24 * HOUR);
  });
});

describe('the line', () => {
  const SMALL = recipes!.turret!.takes.steel!;

  it('gives a big plan that was placed first all the steel, though there is enough for the small one behind it', () => {
    for (const big of ['refinery', 'mortar'] as const) {
      const need = big === 'mortar' ? TUBE : REFINERY;
      const t = house({ steel: need.steel - 1, [PART]: need.component });
      expect(need.steel - 1).toBeGreaterThanOrEqual(big === 'mortar' ? SMALL : SMALL - 1);
      plan(t, big, 'freezerRack', 'turret');
      const later = ['freezerRack', 'turret'].map((def) => job(t, def));
      for (let i = 0; i < 5 * HOUR; i++) {
        t.step();
        expect(t.b.jobs, big).toEqual(expect.arrayContaining(later));
        expect([later.map((j) => j.got.steel ?? 0), shopOf(t).makes === 'turret' && shopOf(t).progress > 0]).toEqual([[0, 0], false]);
      }
      if (big === 'refinery') expect(job(t, big).got.steel).toBe(need.steel - 1);
      // What comes in goes to it as well, and then to the others in the order of their placing.
      lay(t, { steel: 1 });
      t.until(() => job(t, big) === undefined, 8 * HOUR);
      expect(later.map((j) => j.got.steel ?? 0)).toEqual([0, 0]);
      const done: number[] = [];
      lay(t, { steel: SMALL + B.objects.freezerRack!.cost.steel!, [PART]: 1 });
      for (let i = 0; i < 12 * HOUR && t.b.jobs.length > 0; i++) for (const e of eventsOf(t.step(), 'job.done')) done.push(e.tile);
      expect(done).toEqual(['freezerRack', 'turret'].map((def) => t.at(...PLACES[def]!)));
    }
  });

  it('goes kind by kind: what needs none of the steel is built while a plan before it waits for some', () => {
    const t = house({ steel: 5, stone: B.structures.wall!.cost.stone! });
    plan(t, 'refinery', 'wall');
    t.until(() => job(t, 'wall') === undefined, 2 * HOUR);
    expect(job(t, 'refinery')).toBeDefined();
  });

  describe('with a plan at its head that cannot be worked on where the machine is', () => {
    const STONE = B.day.module.cost.stone ?? 0;
    const BED = B.objects.bed!.cost.stone!;
    const module = (t: Bench): Job => t.b.jobs.find((j) => j.layer === 'deck')!;
    const gets = (t: Bench, j: Job): number => amountOf(turnsOf(board(t)).gets.get(j.id), 'stone');
    const order = (t: Bench, x: number): GameCommand => ({ type: 'build.place', def: 'bed', tile: t.at(x, 1), turned: false });
    const stands = (t: Bench, x: number): boolean => t.b.objects.some((o) => o.tile === t.at(x, 1));
    /** A module ordered first and a bed behind it, with two stones more than the module takes. */
    function both(): { t: Bench; takes: number } {
      const t = house({ shale: 100 }, COLUMNS, 1, false);
      t.step({ type: 'module.place', tile: t.at(0, -9) }, order(t, 6));
      const takes = module(t).cost.stone!;
      expect(takes).toBeGreaterThan(STONE);
      lay(t, { stone: takes + 2 });
      return { t, takes };
    }

    it('lends its goods while the machine drives, and has its old place again at anchor', () => {
      const { t, takes } = both();
      expect([gets(t, module(t)), gets(t, job(t, 'bed'))]).toEqual([takes, 2]);
      t.step({ type: 'travel.set', moving: true });
      t.until(() => stands(t, 6), 4 * HOUR);
      expect([t.b.travel.phase, jobWaits(board(t), module(t), t.world.clock)]).toEqual(['moving', 'notAnchored']);
      t.step({ type: 'travel.set', moving: false });
      t.until(() => t.b.travel.phase === 'anchored', HOUR);
      t.step(order(t, 7));
      expect([gets(t, module(t)), gets(t, job(t, 'bed'))]).toEqual([takes + 2 - BED, 0]);
    });

    it('keeps what was brought to its place before, and has nothing made for it meanwhile', () => {
      const { t } = both();
      const had = 100;
      module(t).got.stone = had;
      t.b.made.stone = (t.b.made.stone ?? 0) + had;
      t.step({ type: 'travel.set', moving: true });
      t.until(() => stands(t, 6), 4 * HOUR);
      expect(module(t).got.stone).toBe(had);
      expect(turnsOf(board(t))).toMatchObject({ toMake: {}, products: [] });
    });

    it('lends them as well while a rock stands where it is to be, until that is cleared', () => {
      const { t, takes } = both();
      const { d } = board(t);
      const rock = t.at(4, -5);
      d.land[rock] = 1 + Object.keys(B.terrain).findIndex((id) => B.terrain[id]!.blocksMove);
      expect(jobWaits(board(t), module(t), t.world.clock)).toBe('rock');
      expect(gets(t, job(t, 'bed'))).toBe(BED);
      d.land[rock] = 0;
      expect([gets(t, module(t)), gets(t, job(t, 'bed'))]).toEqual([takes, 2]);
    });
  });

  it('hands the goods on at once when the first plan is called off', () => {
    const t = house({ steel: REFINERY.steel - 1 });
    plan(t, 'refinery', 'fuelTank');
    t.until(() => job(t, 'refinery').got.steel === REFINERY.steel - 1, 2 * HOUR);
    expect(job(t, 'fuelTank').got).toEqual({});
    t.step({ type: 'job.cancel', job: job(t, 'refinery').id });
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
  });

  it('has a plan further back hand on what it had got before', () => {
    const t = house({});
    plan(t, 'refinery', 'fuelTank');
    const later = job(t, 'fuelTank');
    later.got.steel = later.cost.steel! - 1;
    t.b.made.steel = later.got.steel;
    lay(t, { steel: REFINERY.steel - later.got.steel, [PART]: REFINERY.component });
    t.until(() => refineries(t) === 1, 3 * HOUR);
    expect(t.b.jobs).toEqual([later]);
    expect(later.got).toEqual({});
  });

  it('takes nothing from a plan that has all it needs', () => {
    const t = house({}, ['hauling', 'construction']);
    plan(t, 'refinery', 'fuelTank');
    const later = job(t, 'fuelTank');
    later.got.steel = later.cost.steel!;
    t.b.made.steel = later.got.steel;
    t.until(() => !t.b.jobs.includes(later), 2 * HOUR);
    expect(job(t, 'refinery').got).toEqual({});
  });

  it('has one stroke of the mouse built from the nearest on, and two strokes one after the other', () => {
    const t = house({ stone: 200 });
    const [a] = t.b.otters;
    for (const o of t.b.otters) if (o !== a) for (const c of COLUMNS) o.marks[c] = 'never';
    const wall = (x: number, y: number, more: boolean): GameCommand => ({ type: 'build.place', def: 'wall', tile: t.at(x, y), turned: false, more });
    t.step(wall(4, 2, false), wall(5, 2, true), wall(4, 6, false), wall(5, 6, true));
    const { place: spots } = turnsOf(board(t));
    const at = (x: number, y: number): number => spots.get(t.b.jobs.find((j) => j.tile === t.at(x, y))!.id)!;
    expect([at(4, 2), at(5, 2), at(4, 6), at(5, 6)]).toEqual([1, 1, 2, 2]);
    const order: number[] = [];
    for (let i = 0; i < 8 * HOUR && t.b.jobs.length > 0; i++) for (const e of eventsOf(t.step(), 'job.done')) order.push(e.tile);
    expect(new Set(order.slice(0, 2))).toEqual(new Set([t.at(4, 2), t.at(5, 2)]));
    expect(order).toHaveLength(4);
  });
});

describe('a machine without which a plan could never be finished goes right before it', () => {
  const cost = (def: string): Record<string, number> => B.objects[def]!.cost;

  it('the workbench for the components, though the plan has first claim to all the steel', () => {
    const t = house({ steel: cost('workbench').steel! + REFINERY.steel + REFINERY.component * PER, stone: cost('workbench').stone! }, COLUMNS, 1, false);
    plan(t, 'refinery', 'fuelTank', 'workbench');
    const { place: spots } = turnsOf(board(t));
    expect(['workbench', 'refinery', 'fuelTank'].map((def) => spots.get(job(t, def).id))).toEqual([1, 2, 3]);
    t.until(() => refineries(t) === 1, 8 * HOUR);
    expect(job(t, 'fuelTank').got).toEqual({});
  });

  it('the refinery for the refined fuel, and the workbench before that', () => {
    const takes = recipes!.flame!.takes;
    const { shale } = B.objects.refinery!.device!.recipes!.chemfuel!.takes;
    const t = house({ steel: cost('workbench').steel! + REFINERY.steel + (REFINERY.component + takes.component!) * PER + takes.steel!, stone: cost('workbench').stone!, shale: B.fuel.capacity + takes.chemfuel! * shale! }, COLUMNS, 1, false);
    plan(t, 'flame', 'refinery', 'workbench');
    const { place: spots } = turnsOf(board(t));
    expect(['workbench', 'refinery', 'flame'].map((def) => spots.get(job(t, def).id))).toEqual([1, 2, 3]);
    t.until(() => t.b.jobs.length === 0, 20 * HOUR);
  });

  it('the smelter for the steel', () => {
    const { takes } = B.objects.smelter!.device!;
    const t = house({ stone: cost('smelter').stone!, ore: cost('smelter').ore! + recipes!.turret!.takes.steel! * takes!.per });
    plan(t, 'turret');
    t.step({ ...place('smelter'), tile: t.at(1, 5) });
    t.until(() => t.b.jobs.length === 0, 20 * HOUR);
  });

  it('the wall that a turret waits for, though it was planned later', () => {
    const steel = recipes!.turret!.takes.steel!;
    const { steel: own, stone } = B.structures.boundWall!.cost as { steel: number; stone: number };
    const t = house({ steel: steel + own - 1, stone });
    const tile = t.at(1, 3);
    t.step({ ...place('wall'), tile });
    t.step({ ...place('turret'), tile });
    t.step({ ...place('boundWall'), tile });
    expect(t.b.jobs.map((j) => j.def)).toEqual(['turret', 'boundWall']);
    const { place: spots } = turnsOf(board(t));
    expect(spots.get(job(t, 'boundWall').id)).toBeLessThan(spots.get(job(t, 'turret').id)!);
    t.until(() => t.world.state.map.base[String(tile)]?.def === 'boundWall', 12 * HOUR);
    lay(t, { steel: 1 });
    t.until(() => t.b.jobs.length === 0, 24 * HOUR);
    expect(t.world.state.map.mount[String(tile)]?.def).toBe('turret');
  });

  it('but none when there is one already', () => {
    const t = house({ steel: 5 });
    plan(t, 'refinery', 'fuelTank');
    t.step({ ...place('workbench'), tile: t.at(5, 6) });
    const { place: spots } = turnsOf(board(t));
    expect(['refinery', 'fuelTank', 'workbench'].map((def) => spots.get(job(t, def).id))).toEqual([1, 2, 3]);
  });
});

it('a piece that lacks something new after all, in a save from when it took less, does not stop the others', () => {
  const { steel, component } = recipes!.flame!.takes;
  const t = house({ steel: component! * PER + recipes!.turret!.takes.steel!, chemfuel: recipes!.flame!.takes.chemfuel! });
  plan(t, 'turret', 'flame');
  Object.assign(shopOf(t), { makes: 'flame', progress: 1000, holds: { steel } });
  t.b.made.steel = (t.b.made.steel ?? 0) + steel!;
  t.until(() => t.b.jobs.length === 0, 20 * HOUR);
});

describe('the work it takes', () => {
  it('the line is gone through a few times a tick at most, however many plans there are', () => {
    const t = house({ steel: 200, stone: 60, ore: 40 });
    putObject(t, 'smelter', 6, 6);
    plan(t, 'refinery', 'mortar', 'turret');
    // One stroke of turrets, wherever they fit.
    let more = false;
    for (let tile = 0; tile < t.world.state.map.width * t.world.state.map.height && t.b.jobs.length < 60; tile++) {
      if (board(t).d.deck[tile] !== 1 || buildProblem(board(t), 'turret', tile, false) !== null) continue;
      t.step({ type: 'build.place', def: 'turret', tile, turned: false, more });
      more = true;
    }
    expect(t.b.jobs.length).toBeGreaterThan(20);
    // Whoever goes through the line looks once at the stroke that each plan belongs to.
    let looks = 0;
    let most = 0;
    let sum = 0;
    const TICKS = 2 * HOUR;
    for (let i = 0; i < TICKS; i++) {
      const j = t.b.jobs[0]!;
      const { stroke } = j;
      Object.defineProperty(j, 'stroke', { configurable: true, enumerable: stroke !== undefined, get: () => (looks++, stroke) });
      looks = 0;
      t.sim.step(t.world, []);
      most = Math.max(most, looks);
      sum += looks;
      delete j.stroke;
      if (stroke !== undefined) j.stroke = stroke;
    }
    // Once for the machines, again when something has changed, and for whoever works at one or looks for work.
    expect(most).toBeLessThanOrEqual(4 + 2 * t.b.otters.length);
    expect(sum / TICKS).toBeLessThan(1.5 + t.b.otters.length);
  });
});

describe('several plans at once', () => {
  it('as long as one of them can be finished one is, whatever goods there are (`IdleWatch` looks on)', () => {
    let finished = 0;
    for (let seed = 1; seed <= 10; seed++) {
      // A small fixed series of numbers for each round.
      let n = seed * 7919;
      const pick = (most: number): number => ((n = (n * 48271) % 2147483647), n % most);
      const t = house({ steel: 20 + pick(140), [PART]: pick(9), stone: pick(60), ore: pick(30) }, COLUMNS, seed);
      const all = Object.keys(PLACES);
      const defs = Array.from({ length: 3 + pick(2) }, () => all.splice(pick(all.length), 1)[0]!);
      const events: GameEvent[] = [];
      for (const def of defs) {
        // Some do not fit beside each other: then it is one plan less.
        if (buildProblem(board(t), def, t.at(...PLACES[def]!), false) === null) plan(t, def);
        events.push(...t.run(pick(600)));
      }
      for (let i = 0; i < 8 * HOUR && t.b.jobs.length > 0; i++) events.push(...t.step());
      expect([...turnsOf(board(t)).lacks.values()].every((lack) => Object.keys(lack).length > 0), `${seed}: ${defs.join(', ')}`).toBe(true);
      finished += eventsOf(events, 'job.done').length;
    }
    expect(finished).toBeGreaterThan(10);
  });
});
