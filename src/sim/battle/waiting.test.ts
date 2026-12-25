/** Plans that wait for each other [director 2026-12-25]: docs/design/work-goods-building.md, 8.22. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { objectBusy } from './goods';
import { awaited } from './turns';
import { errandProblem } from './errands';
import { checkBattle } from './invariants';
import { jobTakes, jobWaits } from './jobs';
import { BARE, HOUSE, RAW, RAW_GUNS, bench, have, objectOf, putBuilding, putObject, raised, setCrop, stageRaid, supplies, type Bench } from './testHelpers';
import type { Job } from './types';
import { waitsFor } from './waiting';

const B = battleConfig.battle;
/** A closed module with a generator, a combat rack and plenty of floor. */
const EMPTY: StartDef = { ...HOUSE, crops: [], objects: HOUSE.objects.filter((o) => ['heart', 'gearRack'].includes(o.def)), goods: {} };
/** The same with nothing aboard. */
const poor = (): Bench => bench(1, { start: EMPTY, ...BARE, ...RAW_GUNS });
const start = (over: Partial<typeof B> = {}): Bench => {
  const t = bench(1, { start: EMPTY, ...BARE, ...RAW_GUNS, ...over });
  supplies(t);
  supplies(t);
  return t;
};
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const place = (def: string, tile: number, turned = false, more = false): GameCommand => ({ type: 'build.place', def, tile, turned, more });
const move = (object: number, tile: number, turned = false): GameCommand => ({ type: 'object.move', object, tile, turned });
const plan = (t: Bench, kind: Job['kind'], def: string): Job => t.b.jobs.find((j) => j.kind === kind && j.def === def)!;
const reasonOf = (t: Bench, j: Job): string | null => jobWaits(board(t), j, t.world.clock);
const base = (t: Bench, tile: number): { def: string; wrecked: boolean } | undefined => t.world.state.map.base[String(tile)];
const mount = (t: Bench, tile: number): { def: string; wrecked: boolean } | undefined => t.world.state.map.mount[String(tile)];
const done = (t: Bench): unknown => t.until(() => t.b.jobs.length === 0, t.seconds(400));
/** Nothing is ever brought to a plan before its turn. */
const watched = (t: Bench, end: () => boolean): void => {
  t.until(() => {
    for (const j of t.b.jobs) if (waitsFor(board(t), j).length > 0) expect([j.def, j.got, j.done, j.otter]).toEqual([j.def, {}, 0, -1]);
    return end();
  }, t.seconds(400));
};

describe('a turret on a wall that is still to come', () => {
  it('is planned with the wall in one breath, waits for it, and then goes up', () => {
    const t = start();
    const tile = t.at(5, 6);
    t.step(place('wall', tile), place('turret', tile));
    const [wall, turret] = [plan(t, 'build', 'wall'), plan(t, 'build', 'turret')];
    expect(waitsFor(board(t), turret)).toEqual([wall]);
    expect([waitsFor(board(t), wall), jobTakes(board(t), turret), reasonOf(t, turret)]).toEqual([[], false, 'baseWrecked']);
    watched(t, () => t.b.jobs.length === 0);
    expect([base(t, tile), mount(t, tile)]).toMatchObject([{ def: 'wall', wrecked: false }, { def: 'turret', wrecked: false }]);
  });

  it('has what it needs made meanwhile', () => {
    const t = start({ structures: B.structures });
    const [item] = Object.keys(B.structures.turret!.cost);
    t.step(place('wall', t.at(5, 6)), place('turret', t.at(5, 6)));
    expect(awaited(board(t), item!)).toBe(B.structures.turret!.cost[item!]);
  });

  it('may be planned on a wreck that is to be raised, and does not call that off', () => {
    const t = start();
    const tile = t.at(4, 0);
    t.step({ type: 'debug.wreck', tile });
    t.step();
    t.step(place('turret', tile));
    expect(t.b.jobs.map((j) => `${j.kind} ${j.layer}`).sort()).toEqual(['build mount', 'repair base']);
    done(t);
    expect([base(t, tile)?.wrecked, mount(t, tile)?.wrecked]).toEqual([false, false]);
    // On one that nobody is to raise it is refused as before.
    t.step({ type: 'rebuild.set', on: false }, { type: 'debug.wreck', tile: t.at(5, 0) });
    t.step();
    expect(t.reason(place('turret', t.at(5, 0)))).toBe('baseWrecked');
  });

  it('is not planned on a planned door, twice on one wall, or on a wall that is to go', () => {
    const t = start();
    putBuilding(t, 'wall', 2, 5);
    t.step(place('door', t.at(5, 6)), place('wall', t.at(6, 6)), place('turret', t.at(6, 6)), { type: 'demolish.order', tile: t.at(2, 5) });
    expect([t.at(5, 6), t.at(6, 6), t.at(2, 5), t.at(4, 6)].map((x) => t.reason(place('turret', x)))).toEqual(['noMountBase', 'unchanged', 'occupied', 'noMountBase']);
  });

  it('may be moved onto it, and stands where it stood until then', () => {
    const t = start();
    const tile = t.at(5, 6);
    const from = t.at(8, 0);
    t.step(place('wall', tile), { type: 'mount.move', from, to: tile });
    t.until(() => base(t, tile) !== undefined, t.seconds(200));
    expect(mount(t, from)).toBeDefined();
    done(t);
    expect([mount(t, from), mount(t, tile)?.def]).toEqual([undefined, 'turret']);
  });

  it('goes on waiting when the wall falls: that is raised first', () => {
    const t = start();
    const tile = t.at(4, 0);
    t.step(place('turret', tile), { type: 'debug.wreck', tile });
    t.step();
    const turret = plan(t, 'build', 'turret');
    expect(waitsFor(board(t), turret).map((j) => `${j.kind} ${j.layer}`)).toEqual(['repair base']);
    done(t);
    expect(mount(t, tile)).toMatchObject({ def: 'turret', wrecked: false });
    // With the lever down nobody has been told to raise it yet.
    const other = t.at(5, 0);
    stageRaid(t, [[4, -30]]);
    t.step({ type: 'lever.set', down: true }, place('turret', other), { type: 'debug.wreck', tile: other });
    t.run(t.seconds(1));
    expect(plan(t, 'build', 'turret')).toBeDefined();
  });

  it('goes when the wall is not raised again', () => {
    const t = start();
    t.step({ type: 'rebuild.set', on: false }, place('turret', t.at(4, 0)), { type: 'debug.wreck', tile: t.at(4, 0) });
    expect(t.b.jobs).toEqual([]);
    // Nor does it stay when the player calls the raising off, or all of it.
    for (const off of ['cancel', 'switch'] as const) {
      const u = start();
      u.step({ type: 'debug.wreck', tile: u.at(4, 0) });
      u.step();
      u.step(place('turret', u.at(4, 0)));
      u.step(off === 'cancel' ? { type: 'job.cancel', job: plan(u, 'repair', 'wall').id } : { type: 'rebuild.set', on: false });
      expect(u.b.jobs).toEqual([]);
    }
  });

  it('goes when a door is drawn there instead', () => {
    const t = start();
    const tile = t.at(4, 0);
    t.step({ type: 'debug.wreck', tile });
    t.step();
    t.step(place('turret', tile));
    t.step(place('door', tile));
    expect(t.b.jobs.map((j) => j.def)).toEqual(['door']);
  });
});

describe('something in the place of what is to go', () => {
  it('a bed where a device stands that is to be moved', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 2, 1);
    t.step(move(id, t.at(6, 6)), place('bed', t.at(2, 1)));
    const bed = plan(t, 'build', 'bed');
    expect(waitsFor(board(t), bed)).toEqual([plan(t, 'move', 'pebbleBoard')]);
    expect(reasonOf(t, bed)).toBe('place');
    watched(t, () => t.b.jobs.length === 0);
    expect([objectOf(t, 'bed').tile, objectOf(t, 'pebbleBoard').tile]).toEqual([t.at(2, 1), t.at(6, 6)]);
  });

  it('where furniture, a crop, an inner wall or a turret is to be taken down', () => {
    const t = start();
    putObject(t, 'pebbleBoard', 6, 6);
    setCrop(t, t.at(1, 5), 'mushroom');
    putBuilding(t, 'wall', 2, 5);
    const corner = t.at(8, 0);
    const spots = [t.at(6, 6), t.at(1, 5), t.at(2, 5), corner];
    t.step(...spots.map((tile): GameCommand => ({ type: 'demolish.order', tile })), place('materialRack', t.at(6, 6)), place('wall', t.at(1, 5)), place('materialRack', t.at(2, 5)), place('turret', corner));
    expect(t.b.jobs.filter((j) => j.kind === 'build').map((j) => waitsFor(board(t), j).map((x) => x.tile))).toEqual(spots.map((x) => [x]));
    watched(t, () => t.b.jobs.length === 0);
    expect(t.b.objects.filter((o) => o.def === 'materialRack').map((o) => o.tile).sort((p, q) => p - q)).toEqual([t.at(2, 5), t.at(6, 6)].sort((p, q) => p - q));
    expect([base(t, t.at(1, 5))?.def, base(t, t.at(2, 5)), mount(t, corner)?.def, Object.keys(t.b.crops)]).toEqual(['wall', undefined, 'turret', []]);
  });

  it('a crop as well', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 6, 6);
    t.step(move(id, t.at(2, 1)), { type: 'crop.mark', tiles: [t.at(6, 6)], def: 'mushroom' });
    done(t);
    expect(t.b.crops[String(t.at(6, 6))]?.def).toBe('mushroom');
  });

  it('may wait for two things at once', () => {
    const t = start();
    const [a, b] = [putObject(t, 'materialRack', 5, 1), putObject(t, 'pebbleBoard', 5, 2)];
    t.step(move(a, t.at(1, 2)), move(b, t.at(2, 2)), place('bed', t.at(5, 1)));
    expect(waitsFor(board(t), plan(t, 'build', 'bed'))).toHaveLength(2);
    done(t);
  });

  it('a chain: B goes to C, A goes where B stands, and a new one where A stands', () => {
    const t = start();
    const [a, b] = [putObject(t, 'pebbleBoard', 5, 1), putObject(t, 'materialRack', 6, 1)];
    t.step(move(b, t.at(7, 1)), move(a, t.at(6, 1)), place('firingStep', t.at(5, 1)));
    const at = (id: number): number => t.b.objects.find((o) => o.id === id)!.tile;
    watched(t, () => t.b.jobs.length === 0);
    expect([at(a), at(b), objectOf(t, 'firingStep').tile]).toEqual([t.at(6, 1), t.at(7, 1), t.at(5, 1)]);
  });

  it('where rubble is to be cleared: that is done once, not a second time by the plan', () => {
    const t = start();
    t.step({ type: 'rebuild.set', on: false });
    putBuilding(t, 'wall', 2, 5);
    const tile = t.at(2, 5);
    t.step({ type: 'debug.wreck', tile });
    t.step(place('materialRack', t.at(6, 6)), { type: 'demolish.order', tile }, place('materialRack', tile));
    const [free, late] = t.b.jobs.filter((j) => j.def === 'materialRack');
    expect(waitsFor(board(t), late!)).toEqual([plan(t, 'demolish', 'wall')]);
    expect(late!.needed).toBe(free!.needed);
    done(t);
    expect(base(t, tile)).toBeUndefined();
  });

  it('two that want each other\'s place are refused', () => {
    const t = start();
    const [a, b] = [putObject(t, 'pebbleBoard', 5, 1), putObject(t, 'materialRack', 6, 1)];
    expect([t.reason(move(a, t.at(6, 1))), t.reason(move(b, t.at(5, 1)))]).toEqual(['occupied', 'occupied']);
    // Nor by a way round.
    t.step(move(b, t.at(7, 1)), move(a, t.at(6, 1)));
    expect(t.reason(move(b, t.at(5, 1)))).toBe('jobHere');
  });

  it('only one plan gets the place: the last one takes it over, and undo gives it back', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 5, 1);
    const names = (): string[] => t.b.jobs.map((j) => `${j.kind} ${j.def} ${j.tile}`);
    t.step(move(id, t.at(6, 1)), place('materialRack', t.at(5, 1)));
    const before = names();
    t.step(place('freezerRack', t.at(5, 1)));
    expect(names()).toEqual([before[0], `build freezerRack ${t.at(5, 1)}`]);
    t.step({ type: 'order.undo' });
    expect(names()).toEqual(before);
    // Something else where the board was to go: it stays, so the rack that waited for its place goes along.
    t.step(place('freezerRack', t.at(6, 1)));
    expect(names()).toEqual([`build freezerRack ${t.at(6, 1)}`]);
    t.step({ type: 'order.undo' });
    expect(names()).toEqual(before);
    // Calling it off takes the rack along as well, and undo brings both back.
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    expect(names()).toEqual([]);
    t.step({ type: 'order.undo' });
    expect(names()).toEqual(before);
  });

  it('looks at the ways as they will be', () => {
    const t = start();
    // A corner with one way in, on which something stands that is walked over.
    putBuilding(t, 'wall', 7, 2);
    const id = putObject(t, 'materialRack', 6, 1);
    t.step(move(id, t.at(6, 6)));
    // What closes it for good is refused, though the tile will be free.
    expect(t.reason(place('wall', t.at(6, 1)))).toBe('sealsWay');
    expect(t.reason(place('bed', t.at(6, 1)))).toBe(null);
  });
});

describe('when what it waits for is called off', () => {
  const chain = (): Bench => {
    const t = start();
    const [a, b] = [putObject(t, 'pebbleBoard', 5, 1), putObject(t, 'materialRack', 6, 1)];
    t.step(move(b, t.at(7, 1)), move(a, t.at(6, 1)), place('firingStep', t.at(5, 1)));
    return t;
  };

  it('all that waits goes with it, down the chain, and nothing is lost', () => {
    const t = chain();
    const stone = have(t, 'stone');
    t.step({ type: 'job.cancel', job: plan(t, 'move', 'materialRack').id });
    expect([t.b.jobs, have(t, 'stone')]).toEqual([[], stone]);
  });

  it('what others wait for stays when only the last one goes', () => {
    const t = chain();
    t.step({ type: 'job.cancel', job: plan(t, 'build', 'firingStep').id });
    expect(t.b.jobs.map((j) => j.def)).toEqual(['materialRack', 'pebbleBoard']);
  });

  it('undo takes a stroke with its walls and its turrets', () => {
    const t = start();
    const row = [4, 5, 6].map((x) => t.at(x, 6));
    t.step(...row.map((x, i) => place('wall', x, false, i > 0)), ...row.map((x) => place('turret', x, false, true)));
    expect(t.b.jobs).toHaveLength(6);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
  });

  it('a plan that others need cannot be called off before them, those that wait for it aside', () => {
    const t = start();
    const id = putObject(t, 'fuelTank', 5, 1);
    t.step(move(id, t.at(5, 6)), place('fuelTank', t.at(5, 1)));
    expect(t.reason({ type: 'job.cancel', job: plan(t, 'move', 'fuelTank').id })).toBe(null);
    expect(t.b.jobs).toEqual([]);
  });
});

describe('waiting plans', () => {
  it('go on the same after a save', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 2, 1);
    t.step(move(id, t.at(6, 6)), place('bed', t.at(2, 1)), place('wall', t.at(5, 6)), place('turret', t.at(5, 6)));
    t.run(t.seconds(2));
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(60); i++) t.sim.step(copy, []);
    t.run(t.seconds(60));
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });

  it('always wait for a job that exists', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 2, 1);
    t.step(move(id, t.at(6, 6)), place('bed', t.at(2, 1)), place('wall', t.at(5, 6)), place('turret', t.at(5, 6)));
    expect(checkBattle(t.world, t.config)).toEqual([]);
    const { jobs } = t.b;
    t.b.jobs = jobs.filter((j) => j.kind !== 'move' && j.def !== 'wall');
    expect(checkBattle(t.world, t.config).filter((x) => x.includes('waits for'))).toHaveLength(2);
  });

  it('a turret plan costs what it costs', () => {
    const t = start();
    t.step(place('wall', t.at(5, 6)), place('turret', t.at(5, 6)));
    expect(plan(t, 'build', 'turret').cost).toEqual({ steel: RAW });
  });
});

describe('something new where something else stands', () => {
  const names = (t: Bench): string[] => t.b.jobs.map((j) => `${j.kind} ${j.def}`).sort();
  const crop = Object.keys(B.day.crops)[0]!;

  it('orders the old thing down and is built once its place is free', () => {
    const t = start();
    const id = putObject(t, 'pebbleBoard', 5, 1);
    expect(t.reason(place('bed', t.at(5, 1)))).toBeNull();
    const [bed, down] = [plan(t, 'build', 'bed'), plan(t, 'demolish', 'pebbleBoard')];
    expect([waitsFor(board(t), bed), names(t)]).toEqual([[down], ['build bed', 'demolish pebbleBoard']]);
    watched(t, () => t.b.jobs.length === 0);
    expect([t.b.objects.some((o) => o.id === id), objectOf(t, 'bed').tile]).toEqual([false, t.at(5, 1)]);
  });

  it('works for racks for a crop, inner walls and turrets, and for several things at once', () => {
    const t = start();
    setCrop(t, t.at(1, 5), crop);
    putBuilding(t, 'wall', 6, 5);
    putBuilding(t, 'turret', 4, 0);
    putObject(t, 'materialRack', 5, 1);
    setCrop(t, t.at(5, 2), crop);
    t.step(place('materialRack', t.at(1, 5)), place('materialRack', t.at(6, 5)), place('mortar', t.at(4, 0)), place('bed', t.at(5, 1)));
    expect(names(t)).toEqual(['build bed', 'build materialRack', 'build materialRack', 'build mortar', 'demolish materialRack', `demolish ${crop}`, `demolish ${crop}`, 'demolish turret', 'demolish wall'].sort());
    expect(checkBattle(t.world, t.config)).toEqual([]);
    // Undo calls off the last order, all of it.
    t.step({ type: 'order.undo' });
    expect(names(t)).toEqual(['build materialRack', 'build materialRack', 'build mortar', `demolish ${crop}`, 'demolish turret', 'demolish wall'].sort());
    // A rack for a crop takes the place of things in the same way.
    const u = start();
    putObject(u, 'materialRack', 5, 1);
    expect(u.reason({ type: 'crop.mark', tiles: [u.at(5, 1)], def: crop })).toBeNull();
    expect(names(u)).toEqual([`build ${crop}`, 'demolish materialRack'].sort());
  });

  it('leaves the old thing in use until what the new one needs is aboard', () => {
    const t = poor();
    const rack = putObject(t, 'materialRack', 5, 1);
    t.step(place('bed', t.at(5, 1)));
    const down = plan(t, 'demolish', 'materialRack');
    const old = t.b.objects.find((o) => o.id === rack)!;
    t.run(t.seconds(30));
    expect([down.otter, down.done, objectBusy(board(t), old), reasonOf(t, down), reasonOf(t, plan(t, 'build', 'bed'))]).toEqual([-1, 0, false, 'kept', 'noGoods']);
    t.step({ type: 'debug.goods', item: 'stone', amount: B.objects.bed!.cost.stone! });
    expect([objectBusy(board(t), old), reasonOf(t, plan(t, 'build', 'bed'))]).toEqual([true, 'place']);
    done(t);
    expect(objectOf(t, 'bed').tile).toBe(t.at(5, 1));
  });

  it('counts what earlier plans still need', () => {
    const t = poor();
    putObject(t, 'materialRack', 2, 1);
    putObject(t, 'materialRack', 5, 1);
    t.step(place('bed', t.at(2, 1)), place('bed', t.at(5, 1)));
    t.step({ type: 'debug.goods', item: 'stone', amount: B.objects.bed!.cost.stone! });
    const down = t.b.jobs.filter((j) => j.kind === 'demolish');
    expect(down.map((j) => reasonOf(t, j) === 'kept')).toEqual([false, true]);
  });

  it('calls both off together, and undo brings both back', () => {
    const t = start();
    putObject(t, 'pebbleBoard', 5, 1);
    t.step(place('bed', t.at(5, 1)));
    t.step({ type: 'job.cancel', job: plan(t, 'build', 'bed').id });
    expect([names(t), checkBattle(t.world, t.config)]).toEqual([[], []]);
    t.step({ type: 'order.undo' });
    expect(names(t)).toEqual(['build bed', 'demolish pebbleBoard']);
    // Calling off the order for the old thing takes the plan along.
    t.step({ type: 'job.cancel', job: plan(t, 'demolish', 'pebbleBoard').id });
    expect(names(t)).toEqual([]);
  });

  it('an order the player gave alone stays when the plan goes', () => {
    const t = start();
    putObject(t, 'pebbleBoard', 5, 1);
    t.step({ type: 'demolish.order', tile: t.at(5, 1) });
    t.step(place('bed', t.at(5, 1)));
    t.step({ type: 'job.cancel', job: plan(t, 'build', 'bed').id });
    expect(names(t)).toEqual(['demolish pebbleBoard']);
  });

  it('a third thing takes over the place of the plan, and the old thing in its own place keeps it', () => {
    const t = start();
    putObject(t, 'pebbleBoard', 5, 1);
    t.step(place('bed', t.at(5, 1)));
    t.step(place('materialRack', t.at(5, 1)));
    expect(names(t)).toEqual(['build materialRack', 'demolish pebbleBoard']);
    expect(t.reason(place('pebbleBoard', t.at(5, 1)))).toBeNull();
    expect(names(t)).toEqual([]);
    t.step({ type: 'order.undo' });
    expect(names(t)).toEqual(['build materialRack', 'demolish pebbleBoard']);
    t.step({ type: 'job.cancel', job: plan(t, 'build', 'materialRack').id });
    expect(t.reason(place('pebbleBoard', t.at(5, 1)))).toBe('unchanged');
  });

  it('two plans in the place of one thing: it goes for either', () => {
    const t = start();
    putObject(t, 'bed', 5, 1);
    t.step(place('materialRack', t.at(5, 1)));
    t.step(place('materialRack', t.at(5, 2)));
    expect(names(t)).toEqual(['build materialRack', 'build materialRack', 'demolish bed']);
    t.step({ type: 'order.undo' });
    expect(names(t)).toEqual(['build materialRack', 'demolish bed']);
    t.step({ type: 'job.cancel', job: plan(t, 'build', 'materialRack').id });
    expect(names(t)).toEqual([]);
  });

  it('waits until nobody lies in the bed', () => {
    const t = start();
    const id = putObject(t, 'bed', 5, 1);
    t.b.otters[0]!.bed = id;
    t.step(place('materialRack', t.at(5, 1)));
    expect(reasonOf(t, plan(t, 'demolish', 'bed'))).toBe('inUse');
  });

  it('is refused over what may not be taken down, and for a move', () => {
    const t = start();
    const heart = objectOf(t, 'heart');
    const rack = objectOf(t, 'gearRack');
    const id = putObject(t, 'pebbleBoard', 5, 1);
    putBuilding(t, 'wall', 2, 5);
    putBuilding(t, 'turret', 2, 5);
    expect([heart.tile, rack.tile, t.at(4, 0), t.at(2, 5)].map((x) => t.reason(place('materialRack', x)))).toEqual(['occupied', 'lastOne', 'occupied', 'occupied']);
    const other = putObject(t, 'materialRack', 6, 5);
    expect([t.reason(move(id, t.at(6, 5))), t.reason(move(other, t.at(5, 1))), names(t)]).toEqual(['occupied', 'occupied', []]);
  });

  it('goes on the same after a save, and belongs to a plan that is there', () => {
    const t = poor();
    putObject(t, 'pebbleBoard', 6, 5);
    putObject(t, 'materialRack', 2, 1);
    t.step(place('bed', t.at(6, 5)), place('wall', t.at(2, 1)));
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (const w of [t.world, copy]) {
      t.sim.step(w, [{ type: 'debug.goods', item: 'stone', amount: 60 }]);
      for (let i = 0; i < t.seconds(60); i++) t.sim.step(w, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
    const u = start();
    putObject(u, 'pebbleBoard', 5, 1);
    u.step(place('bed', u.at(5, 1)));
    u.b.jobs = u.b.jobs.filter((j) => j.kind === 'demolish');
    expect(checkBattle(u.world, u.config).filter((x) => x.includes('makes room'))).toHaveLength(1);
  });
});

describe('waiting plans at the edges', () => {
  it('an order on the wall between two closed modules can be called off, with what waits for it', () => {
    const t = raised(start());
    t.step({ type: 'module.place', tile: t.at(-9, 0) });
    const module = t.b.jobs[0]!;
    Object.assign(module, { got: {}, cost: {}, done: module.needed - 1 });
    t.until(() => t.b.jobs.length === 0, t.seconds(200));
    const wall = t.at(0, 4);
    const both: GameCommand[] = [{ type: 'demolish.order', tile: wall }, place('materialRack', wall, false, true)];
    for (const back of [(): GameCommand => ({ type: 'order.undo' }), (): GameCommand => ({ type: 'job.cancel', job: t.b.jobs[0]!.id })]) {
      t.step(...both);
      expect(t.b.jobs).toHaveLength(2);
      t.step(back());
      expect(t.b.jobs).toEqual([]);
    }
  });

  it.each([['door', 4, 0], ['materialRack', 6, 5], ['door', 6, 5]] as const)('a turret plan goes when a %s is planned on its fallen wall, before anybody was told to raise it', (def, x, y) => {
    const t = start();
    putBuilding(t, 'wall', 6, 5);
    const tile = t.at(x, y);
    stageRaid(t, [[4, -30]]);
    t.step({ type: 'lever.set', down: true });
    t.step(place('turret', tile), { type: 'debug.wreck', tile });
    t.step(place(def, tile));
    expect(t.b.jobs.map((j) => j.def)).toEqual([def]);
  });

  it('a machine works on, and otters can be sent to it, while a plan waits for its place', () => {
    const t = start();
    const id = putObject(t, 'smelter', 2, 1);
    const tile = t.at(2, 1);
    const [o] = t.b.otters;
    const reason = (): string | null => errandProblem(board(t), o!.id, tile);
    const before = reason();
    t.step(move(id, t.at(6, 5)), place('materialRack', tile));
    expect(before).not.toBe('place');
    expect(reason()).toBe(before);
  });

  it('calling off the clearing of a turret is refused when a wall counts on the move that waits for it', () => {
    const t = poor();
    for (const x of [2, 3, 4, 5, 6]) putBuilding(t, 'wall', x, 2);
    const to = t.at(6, 6);
    putBuilding(t, 'wall', 6, 6);
    putBuilding(t, 'turret', 6, 6);
    const thing = putObject(t, 'pebbleBoard', 1, 2);
    for (const o of t.b.otters) if (o.y - t.b.deck.y < 3) Object.assign(o, { x: t.b.deck.x + 6, toX: t.b.deck.x + 6, y: t.b.deck.y + 5, toY: t.b.deck.y + 5 });
    t.sim.dropDerived(t.world);
    t.step({ type: 'rebuild.set', on: false }, { type: 'debug.wreck', tile: to });
    t.step({ type: 'demolish.order', tile: to }, move(thing, to), place('wall', t.at(7, 2)));
    const ids = [t.b.jobs.find((j) => j.layer === 'mount')!.id, plan(t, 'move', 'pebbleBoard').id];
    expect(ids.map((job) => t.reason({ type: 'job.cancel', job }))).toEqual(['sealsWay', 'sealsWay']);
  });

  it('a rack over a wall that is to be raised takes the wall down instead, and undo raises it again', () => {
    const t = start();
    putBuilding(t, 'wall', 6, 5);
    const tile = t.at(6, 5);
    t.step(place('boundWall', tile));
    const [raise] = t.b.jobs;
    t.step(place('materialRack', tile));
    expect(t.b.jobs.map((j) => [j.kind, j.def]).sort()).toEqual([['build', 'materialRack'], ['demolish', 'wall']]);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toMatchObject([{ kind: 'build', layer: 'base', def: 'boundWall', cost: raise!.cost }]);
  });

  it('a turret does not wait while the wall under it is raised', () => {
    const t = start();
    const tile = t.at(4, 0);
    t.step(place('boundWall', tile), place('turret', tile));
    expect(t.b.jobs.map((j) => waitsFor(board(t), j).length)).toEqual([0, 0]);
  });

  it('whoever brings something to a turret plan stops when its wall falls', () => {
    const t = start();
    const tile = t.at(4, 0);
    t.step(place('turret', tile));
    const { id } = plan(t, 'build', 'turret');
    t.until(() => t.b.otters.some((o) => o.haul?.to.at === 'job' && o.haul.to.id === id), t.seconds(60));
    t.step({ type: 'debug.wreck', tile });
    expect([t.b.otters.some((o) => o.haul?.to.at === 'job' && o.haul.to.id === id), checkBattle(t.world, t.config)]).toEqual([false, []]);
  });
});
