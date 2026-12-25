/** More than one rig: hanging, building and taking them down, and where they go when a module is joined (docs/DECISIONS.md, 2026-12-24, addendum 21). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { TileIndex } from '../map/types';
import { at, readBattle, type Board } from './battle';
import { modulesOf, onDeck } from './derive';
import { deviceStatus } from './devices';
import { shareOf, jobWaits } from './jobs';
import { buildProblem, demolishTarget, jobTiles, priceOf, siteTiles } from './placement';
import { hangsAt, hungBefore, hungOn, outward, overField } from './rig';
import { fieldsOnMap } from './terrain';
import { BARE, bench, disarm, eventsOf, give, giving, have, HOUSE, objectOf, putBuilding, putObject, stageRaid, type Bench } from './testHelpers';
import type { DeckObject, Job } from './types';

const B = battleConfig.battle;
const RIG = B.objects.rig!;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
type Spot = readonly [number, number];

/** Light all the time, bare ground, and modules that are quickly joined. */
const QUICK: Partial<BattleConfig> = { ...BARE, era: { ...B.era, on: false }, day: { ...B.day, module: { ...B.day.module, buildSeconds: 2, wallShare: 0 } } };
/** One module, or several that have stood from the start; the second tier carries more. */
function base(modules: readonly Spot[] = [], over: Partial<StartDef> = {}, more: Partial<BattleConfig> = {}): Bench {
  const t = bench(1, { ...QUICK, start: { ...HOUSE, hour: B.time.workFrom, crops: [], fuel: B.fuel.capacity, goods: { preservedMeal: 15 }, modules: modules.map(([x, y]) => ({ x, y, closed: true })), ...over }, ...more });
  t.b.tier = 2;
  return t;
}
const changed = (t: Bench): void => {
  t.b.objectsRev++;
  t.sim.dropDerived(t.world);
};
const without = (...defs: string[]): StartDef['objects'] => HOUSE.objects.filter((o) => !defs.includes(o.def));
const problem = (t: Bench, x: number, y: number): string | null => buildProblem(board(t), 'rig', t.at(x, y), false);
const place = (t: Bench, x: number, y: number) => ({ type: 'build.place', def: 'rig', tile: t.at(x, y), turned: false }) as const;
const plan = (t: Bench): Job => t.b.jobs.find((j) => j.def === 'rig')!;
const spot = (t: Bench, tile: TileIndex): Spot => [(tile % t.world.state.map.width) - t.b.deck.x, Math.floor(tile / t.world.state.map.width) - t.b.deck.y];

/** Everything a plan needs is there, and in the books. */
function fill(t: Bench, j: Job): void {
  for (const item of Object.keys(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + j.cost[item]! - (j.got[item] ?? 0);
  j.got = { ...j.cost };
}

function join(t: Bench, x: number, y: number): void {
  const { length } = t.b.joined;
  t.step({ type: 'module.place', tile: t.at(x, y) });
  fill(t, t.b.jobs.find((j) => j.layer === 'deck')!);
  t.until(() => t.b.joined.length > length, 2 * HOUR);
}

function hang(t: Bench, x: number, y: number): DeckObject {
  const id = putObject(t, 'rig', x, y);
  changed(t);
  return t.b.objects.find((o) => o.id === id)!;
}

function move(t: Bench, o: DeckObject, x: number, y: number): void {
  o.tile = t.at(x, y);
  changed(t);
}

describe('where a rig may hang', () => {
  it('not on inner floor, on the ground or on a corner; one for each module, hanging or planned', () => {
    const t = base([[-9, 0]]);
    for (const [x, y] of [[4, 6], [9, 4], [0, 4], [8, 0], [30, 30]] as const) expect(problem(t, x, y)).toBe('noOuterSide');
    // The door as well: the module comes first.
    for (const [x, y] of [[8, 2], [4, 0], [6, 8]] as const) expect(problem(t, x, y)).toBe('onePerModule');
    // A corner beside which the next module joins is none.
    expect(problem(t, -1, 0)).toBeNull();
    t.step(place(t, -5, 0));
    expect(problem(t, -9, 4)).toBe('onePerModule');
    expect(plan(t)).toMatchObject({ kind: 'build', layer: 'object', tile: t.at(-5, 0), cost: RIG.cost });
    expect([jobTiles(board(t), plan(t)), siteTiles(board(t), plan(t))]).toEqual([[t.at(-5, -1)], [t.at(-5, 0)]]);
  });

  it('not on a door, whether it stands, lies there or is planned, and no door behind a rig', () => {
    const t = base([], { objects: without('rig') });
    expect(problem(t, 6, 8)).toBe('occupied');
    t.step({ type: 'debug.wreck', tile: t.at(6, 8) }, { type: 'build.place', def: 'door', tile: t.at(3, 8), turned: false });
    expect([problem(t, 6, 8), problem(t, 3, 8), problem(t, 4, 8)]).toEqual(['occupied', 'occupied', null]);
    t.step(place(t, 4, 8));
    expect(t.reason({ type: 'build.place', def: 'door', tile: t.at(4, 8), turned: false })).toBe('occupied');
    t.step({ type: 'debug.wreck', tile: t.at(4, 8) });
    expect(t.reason({ type: 'build.place', def: 'door', tile: t.at(4, 8), turned: false })).toBe('occupied');
    const old = base();
    expect(old.reason({ type: 'build.place', def: 'door', tile: objectOf(old, 'rig').tile, turned: false })).toBe('occupied');
  });

  it('a wreck and its repair are nothing to it, a planned module neither; standing is needed last of all', () => {
    const t = base([], { objects: without('rig') });
    t.step({ type: 'debug.wreck', tile: t.at(0, 4) });
    t.step();
    expect(t.b.jobs.some((j) => j.kind === 'repair' && j.tile === t.at(0, 4))).toBe(true);
    t.step({ type: 'module.place', tile: t.at(-9, 0) });
    t.step(place(t, 0, 4));
    expect(t.b.jobs.filter((j) => j.tile === t.at(0, 4)).map((j) => j.kind).sort()).toEqual(['build', 'repair']);
    t.step({ type: 'job.cancel', job: plan(t).id }, { type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase !== 'anchored', t.seconds(30));
    expect([problem(t, 0, 4), problem(t, 6, 8), problem(t, 0, 0)]).toEqual(['notAnchored', 'occupied', 'noOuterSide']);
  });

  it('no two before the same ground in the inner corner of an L', () => {
    for (const planned of [false, true]) {
      const t = base([[9, 4]], { objects: without('rig') });
      if (planned) t.step(place(t, 8, 3));
      else hang(t, 8, 3);
      expect([problem(t, 9, 4), problem(t, 10, 4)]).toEqual(['occupied', null]);
    }
  });
});

describe('building and taking down', () => {
  it('costs no components while there is none', () => {
    const t = base([[-9, 0]]);
    expect(priceOf(board(t), 'rig')).toEqual(RIG.cost);
    t.b.objects = t.b.objects.filter((o) => o.def !== 'rig');
    changed(t);
    expect(priceOf(board(t), 'rig')).toEqual(RIG.firstCost);
    t.step(place(t, -9, 4));
    expect(plan(t).cost).toEqual(RIG.firstCost);
    expect(priceOf(board(t), 'rig')).toEqual(RIG.cost);
  });

  it('is built from inside, not in a raid; what lies on the ground there comes aboard', () => {
    const t = base([], { objects: without('rig'), goods: { stone: 80, steel: 60, preservedMeal: 15 } });
    const aboard = (): boolean => t.b.otters.every((o) => onDeck(t.b, t.world.state.map.width, at(board(t), o)));
    t.step(place(t, 0, 5));
    const j = plan(t);
    t.until(() => (expect(aboard()).toBe(true), j.done > 0), 12 * HOUR);
    expect(j.got).toEqual(j.cost);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.run(t.seconds(2));
    const { done } = j;
    expect(jobWaits(board(t), j, t.world.clock)).toBe('raid');
    t.run(t.seconds(5));
    expect([j.done, j.got]).toEqual([done, j.cost]);
    t.b.monsters.length = 0;
    t.until(() => t.b.raid === null, t.seconds(30));
    if (t.b.leverDown) t.step({ type: 'lever.set', down: false });
    t.until(() => j.done > j.needed - 10, 24 * HOUR);
    give(t, { tile: t.at(-1, 5) }, 'ore', 3);
    t.until(() => (expect(aboard()).toBe(true), !t.b.jobs.includes(j)), t.seconds(30));
    expect(hungBefore(board(t), t.at(-1, 5))).toBe(objectOf(t, 'rig'));
    expect([t.b.stock[String(t.at(-1, 5))], have(t, 'ore')]).toEqual([undefined, 3]);
  });

  it('rests while the machine drives, with its goods and what is done; a saved game goes on the same way', () => {
    const t = base([], { objects: without('rig') });
    t.step(place(t, 0, 5));
    const j = plan(t);
    fill(t, j);
    t.until(() => j.done > j.needed / 3, 2 * HOUR);
    const world = loadWorld(saveWorld(t.world), t.config.version);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(60));
    const { done } = j;
    expect(done).toBeLessThan(j.needed);
    expect(jobWaits(board(t), j, t.world.clock)).toBe('notAnchored');
    t.run(t.seconds(5));
    expect([j.done, j.got, j.otter]).toEqual([done, j.cost, -1]);
    t.step({ type: 'travel.set', moving: false });
    t.until(() => !t.b.jobs.includes(j), 4 * HOUR);
    expect(objectOf(t, 'rig').tile).toBe(t.at(0, 5));
    // The saved one, twice, never drove.
    const again = loadWorld(saveWorld(world), t.config.version);
    for (let i = 0; i < 2 * HOUR; i++) for (const w of [world, again]) t.sim.step(w, []);
    expect(saveWorld(again)).toBe(saveWorld(world));
    expect(world.state.battle!.objects.some((o) => o.def === 'rig')).toBe(true);
  });

  it('called off, its goods lie aboard', () => {
    const t = base([], { objects: without('rig') });
    t.step(place(t, 0, 5));
    fill(t, plan(t));
    t.step({ type: 'job.cancel', job: plan(t).id });
    for (const item of Object.keys(RIG.firstCost!)) expect(have(t, item)).toBe(RIG.firstCost![item]);
  });

  it('one of two can go, with half back and what it held; the last one stays', () => {
    const t = base([[-9, 0]], { objects: without('fuelTank') });
    const first = objectOf(t, 'rig');
    const second = hang(t, -9, 4);
    give(t, { object: second.id }, 'shale', 5);
    const [near, far] = [hangsAt(board(t), first), hangsAt(board(t), second)];
    expect(demolishTarget(board(t), second.tile)).toBe('outerWall');
    expect(t.reason({ type: 'demolish.order', tile: t.at(-10, 5) })).toBe('empty');
    // A module planned there does not keep it.
    t.step({ type: 'module.place', tile: t.at(-18, 0) }, { type: 'demolish.order', tile: far });
    t.step({ type: 'job.cancel', job: t.b.jobs.find((j) => j.layer === 'deck')!.id });
    expect(plan(t)).toMatchObject({ kind: 'demolish', layer: 'object', tile: second.tile });
    expect([t.reason({ type: 'demolish.order', tile: far }), t.reason({ type: 'demolish.order', tile: near })]).toEqual(['demolishOrdered', 'lastOne']);
    const held = second.holds.shale!;
    t.until(() => !t.b.objects.includes(second), 4 * HOUR);
    const raw = Object.fromEntries(Object.entries(RIG.cost).filter(([item]) => !B.items[item]!.piece));
    for (const [item, n] of Object.entries(shareOf(raw, B.work.demolishRefund, false))) expect(have(t, item)).toBe(n);
    expect(Object.values(t.b.stock).reduce((sum, x) => sum + (x.shale ?? 0), 0)).toBeGreaterThanOrEqual(held);
    expect(t.reason({ type: 'demolish.order', tile: near })).toBe('lastOne');
  });
});

describe('two rigs at work', () => {
  const { perHour, fieldPace, outVolume } = RIG.device!;
  const TWO: Partial<StartDef> = { objects: without('fuelTank') };

  it('only the one over a field is fast', () => {
    const t = base([[-9, 0]], TWO, { growth: giving(5000) });
    const rigs = [objectOf(t, 'rig'), hang(t, -9, 4)];
    const { width, height } = t.world.state.map;
    const g = board(t);
    const [f] = fieldsOnMap(B, 1, t.b, width, height);
    const mid = { x: Math.floor(f!.midX / 2) - t.b.travel.x - t.b.deck.x, y: Math.floor(f!.midY / 2) - t.b.travel.y - t.b.deck.y };
    const by = Array.from({ length: 60 }, (_, i) => mid.x - 30 + i).find((dx) => overField(g, rigs[0]!, dx, mid.y) && !overField(g, rigs[1]!, dx, mid.y))!;
    expect(by).toBeDefined();
    Object.assign(t.b.travel, { x: t.b.travel.x + by, y: t.b.travel.y + mid.y });
    t.sim.dropDerived(t.world);
    t.run(3 * HOUR);
    const [fast, slow] = rigs.map((o) => o.holds.shale ?? 0);
    expect(Math.abs(fast! - 3 * perHour * fieldPace)).toBeLessThanOrEqual(1);
    expect(Math.abs(slow! - 3 * perHour)).toBeLessThanOrEqual(1);
  });

  it('both stop when they are full, and both empty themselves into a new tank', () => {
    const t = base([[-9, 0]], TWO, { growth: giving(5000) });
    const rigs = [objectOf(t, 'rig'), hang(t, -9, 4)];
    const most = Math.floor(outVolume / B.items.shale!.volume);
    for (const o of rigs) give(t, { object: o.id }, 'shale', most - 1);
    t.run(Math.ceil(1.5 / perHour) * HOUR);
    expect(rigs.map((o) => [o.holds.shale, deviceStatus(board(t), o)])).toEqual([[most, 'noRoom'], [most, 'noRoom']]);
    putObject(t, 'fuelTank', 6, 4, true);
    t.run(2);
    expect(rigs.map((o) => o.holds)).toEqual([{}, {}]);
    expect(objectOf(t, 'fuelTank').holds.shale).toBe(2 * most);
  });
});

describe('a module joined where a rig hangs', () => {
  it('drives it straight on to the far side, in all four directions, with what it holds; its door stands beside it', () => {
    const WAYS: [Spot, Spot, Spot][] = [[[8, 4], [9, 0], [17, 4]], [[0, 4], [-9, 0], [-9, 4]], [[4, 0], [0, -9], [4, -9]], [[4, 8], [0, 9], [4, 17]]];
    for (const [from, module, to] of WAYS) {
      const t = base([], { objects: without('fuelTank') });
      const rig = objectOf(t, 'rig');
      move(t, rig, ...from);
      give(t, { object: rig.id }, 'shale', 5);
      const side = outward(board(t), rig.tile);
      join(t, ...module);
      expect(spot(t, rig.tile)).toEqual(to);
      expect(outward(board(t), rig.tile)).toEqual(side);
      expect(rig.holds.shale).toBeGreaterThanOrEqual(5);
      // To the south it takes the only way out: a door comes with it, not where the rig has gone.
      const doors = Object.keys(t.world.state.map.base).filter((key) => t.world.state.map.base[key]!.door).map((key) => spot(t, Number(key)));
      expect(doors).toEqual(module[1] === 9 ? [[6, 8], [5, 17]] : [[6, 8]]);
      // The old module has room for another.
      expect([problem(t, 4, module[1] === -9 ? 8 : 0), problem(t, to[0], to[1])]).toEqual([null, 'onePerModule']);
    }
  });

  it('takes the nearest free place of the new module when straight on is a corner', () => {
    const t = base();
    const rig = objectOf(t, 'rig');
    move(t, rig, 8, 6);
    join(t, 9, 6);
    // Two are as near to the corner at 17, 6: the one that looks east, as it did.
    expect(spot(t, rig.tile)).toEqual([17, 7]);
  });

  it('straight on in a third module: on its far side, or on the new one when that has a rig', () => {
    // The new module goes into the gap between the first and the third.
    const GAP: Spot[] = [[9, -5], [18, 0]];
    const free = base(GAP);
    join(free, 9, 4);
    expect(spot(free, objectOf(free, 'rig').tile)).toEqual([26, 6]);
    const taken = base(GAP);
    const [rig, other] = [objectOf(taken, 'rig'), hang(taken, 26, 3)];
    join(taken, 9, 4);
    expect([spot(taken, rig.tile), spot(taken, other.tile)]).toEqual([[17, 9], [26, 3]]);
    // Only planned there, that plan gives way.
    const planned = base(GAP);
    planned.step(place(planned, 26, 3));
    const { cost } = plan(planned);
    fill(planned, plan(planned));
    plan(planned).needed = 1e9;
    join(planned, 9, 4);
    expect([spot(planned, objectOf(planned, 'rig').tile), plan(planned)]).toEqual([[26, 6], undefined]);
    expect(have(planned, 'component')).toBe(cost.component);
  });

  it('two at once: one goes on, the other to the nearest place of a module that has none', () => {
    const t = base([[9, 0]]);
    const first = objectOf(t, 'rig');
    move(t, first, 5, 8);
    const second = hang(t, 11, 8);
    join(t, 4, 9);
    expect(spot(t, first.tile)).toEqual([5, 17]);
    expect(modulesOf(t.b).length).toBe(3);
    expect(spot(t, second.tile)[1]).toBeLessThan(9);
    expect(new Set(hungOn(board(t)).map(({ o }) => hangsAt(board(t), o))).size).toBe(2);
  });

  it('calls off the plan for one there, and takes the order to take one down along', () => {
    const t = base([[-9, 0]]);
    const rig = objectOf(t, 'rig');
    t.step(place(t, -5, 0));
    const { cost } = plan(t);
    fill(t, plan(t));
    plan(t).needed = 1e9;
    join(t, -9, -9);
    expect(plan(t)).toBeUndefined();
    expect(have(t, 'component')).toBe(cost.component);
    hang(t, -5, 8);
    move(t, rig, 8, 4);
    t.step({ type: 'demolish.order', tile: t.at(9, 4) });
    plan(t).needed = 1e9;
    join(t, 9, 0);
    expect(spot(t, rig.tile)).toEqual([17, 4]);
    expect(plan(t)).toMatchObject({ kind: 'demolish', tile: rig.tile });
    plan(t).needed = plan(t).done + 1;
    // A way into the new module.
    delete t.world.state.map.base[String(t.at(8, 5))];
    putBuilding(t, 'door', 8, 5);
    const events = t.until(() => !t.b.objects.includes(rig), 4 * HOUR);
    expect(eventsOf(events, 'job.done').at(-1)).toMatchObject({ kind: 'demolish', tile: t.at(17, 4) });
  });
});
