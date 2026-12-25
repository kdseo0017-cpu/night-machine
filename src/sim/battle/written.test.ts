/** Rules of the design that build 2 had left out or got differently, found by going through the documents once more. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type Column, type Mark, type StartDef } from '../../config';
import { readBattle } from './battle';
import { workHour } from './calendar';
import { careLacks, recovery } from './care';
import { deviceStatus, fuelNobody } from './devices';
import { room } from './goods';
import { jobWaits } from './jobs';
import { bench, CORNERS, eventsOf, fell, free, give, have, objectOf, putBuilding, setAll, setHour, supplies, type Bench, rolling } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
const withStart = (over: Partial<StartDef>): Partial<BattleConfig> => ({ ...LIGHT, start: { ...CORNERS, ...over } });
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const bare = [...CORNERS.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def)), { def: 'materialRack', x: 1, y: 1, turned: false }];
/** Everybody does only this, at this mark. */
const only = (t: Bench, marks: Partial<Record<Column, Mark>>, who: readonly Otter[] = t.b.otters): void => {
  for (const o of who) for (const c of COLUMNS) o.marks[c] = marks[c] ?? 'never';
};
const put = (t: Bench, o: Otter, x: number, y: number): void => {
  free(t, o);
  const tile = t.at(x, y);
  const { width } = t.world.state.map;
  Object.assign(o, { x: tile % width, y: Math.floor(tile / width), toX: tile % width, toY: Math.floor(tile / width) });
};

describe('one that is down', () => {
  it('does not keep the door open it lies in', () => {
    const t = bench(1, withStart({ objects: bare, goods: {} }));
    putBuilding(t, 'door', 6, 4);
    const [a] = t.b.otters as [Otter];
    only(t, {});
    put(t, a, 6, 4);
    fell(t, a);
    for (const o of t.b.otters.slice(1)) put(t, o, 2, 6);
    t.run(t.seconds(1));
    if (a.x === t.at(6, 4) % t.world.state.map.width) expect(t.world.state.map.base[String(t.at(6, 4))]!.door!.open).toBe(false);
  });

  it('gives its combat gear back where it lies once nobody calls it', () => {
    const t = bench(1, LIGHT);
    const [a] = t.b.otters as [Otter];
    a.outfit = 'gear';
    fell(t, a);
    t.step();
    expect(a.outfit).toBe('work');
  });

  it('is carried to bed before another one is fed', () => {
    const t = bench(1, withStart({ objects: bare, goods: { preservedMeal: 15 } }));
    const [hungry, hurt, helper] = t.b.otters as [Otter, Otter, Otter];
    const beds = t.b.objects.filter((o) => o.def === 'bed');
    only(t, { care: 'first' }, [helper]);
    for (const o of t.b.otters.slice(3)) fell(t, o);
    // All but one lie in beds; the first in the list is hungry, the second lies on the floor.
    fell(t, hungry);
    put(t, hungry, 2, 2);
    Object.assign(hungry, { hp: 0, down: true, bed: beds[0]!.id, hunger: 0 });
    fell(t, hurt);
    Object.assign(hurt, { hunger: 90 });
    for (const o of t.b.otters.slice(3)) Object.assign(o, { hunger: 90, bed: beds[1]!.id, x: t.at(4, 2) % t.world.state.map.width, y: Math.floor(t.at(4, 2) / t.world.state.map.width) });
    t.step();
    expect(helper.care).toMatchObject({ kind: 'carry', patient: hurt.id });
  });

  it('is told what it waits for, and how far it is', () => {
    const t = bench(1, withStart({ objects: bare, goods: {} }));
    const [a, ...rest] = t.b.otters as [Otter, ...Otter[]];
    fell(t, a);
    a.hunger = 20;
    only(t, {});
    t.b.leverDown = true;
    expect(careLacks(board(t), a)).toContain('gear');
    t.b.leverDown = false;
    for (const o of rest) fell(t, o);
    expect(careLacks(board(t), a)).toEqual(['alone']);
    expect(recovery(board(t), a)).toBeGreaterThanOrEqual(0);
    expect(recovery(board(t), a)).toBeLessThan(1);
  });

  it('is reached through a locked door when the player orders it', () => {
    const t = bench(1, withStart({ objects: bare, goods: {} }));
    const [a, b, ...rest] = t.b.otters as [Otter, Otter, ...Otter[]];
    only(t, {});
    // A cell in the corner of the machine.
    for (const [x, y] of [[6, 1], [7, 3]] as const) putBuilding(t, 'wall', x, y);
    putBuilding(t, 'door', 6, 2);
    t.world.state.map.base[String(t.at(6, 2))]!.door!.locked = true;
    t.world.state.map.rev++;
    put(t, a, 7, 1);
    fell(t, a);
    a.hunger = 90;
    put(t, b, 4, 6);
    rest.forEach((o, i) => put(t, o, 2 + i, 7));
    t.sim.dropDerived(t.world);
    t.run(t.seconds(3));
    expect(b.care).toBeNull();
    t.step({ type: 'otter.help', otter: b.id, patient: a.id });
    t.until(() => a.bed >= 0 && b.care === null, 2 * HOUR);
  });
});

describe('meals, sleep and switches', () => {
  it('one that sleeps because it is worn out goes back to bed after its meal, by day too', () => {
    const t = bench(1, withStart({ hour: 9, goods: { preservedMeal: 15 } }));
    const [a] = t.b.otters as [Otter];
    setAll(t, { hunger: 95, rest: 95 });
    only(t, {});
    a.rest = 0;
    t.until(() => a.asleep, HOUR);
    expect(a.forced).toBe(true);
    a.rest = 40;
    a.hunger = 0;
    t.until(() => a.meal !== null, HOUR);
    t.until(() => a.meal === null && !a.asleep, HOUR);
    t.until(() => a.asleep, HOUR);
  });

  it('switching overwork on for one that is spent already is told at once', () => {
    const t = bench(1, LIGHT);
    const [a] = t.b.otters as [Otter];
    a.exhaustion = D.exhaustion.noticeFrom + 0.1;
    a.told = ['overwork'];
    const events = t.step({ type: 'otter.activity', otter: a.id, activity: 'overwork' });
    expect([...events, ...t.step()].some((e) => e.type === 'otter.notice' && e.about === 'overwork')).toBe(true);
  });

  it('the cook takes the food that spoils first, not the nearest', () => {
    const t = bench(1, withStart({ hour: 8, objects: [...bare, { def: 'stove', x: 5, y: 6, turned: true }], goods: { preservedMeal: 15 } }));
    only(t, { cooking: 'normal' }, [t.b.otters[0]!]);
    only(t, {}, t.b.otters.slice(1));
    setAll(t, { hunger: 95, rest: 95 });
    give(t, { tile: t.at(6, 5) }, 'mushroom', 10);
    give(t, { tile: t.at(6, 2) }, 'mushroom', 10);
    t.b.fresh[String(t.at(6, 2))] = { mushroom: 0.4 };
    t.until(() => t.b.otters[0]!.carry?.item === 'mushroom', HOUR);
    expect(t.b.stock[String(t.at(6, 5))]!.mushroom).toBe(10);
    expect(t.b.stock[String(t.at(6, 2))]!.mushroom).toBeLessThan(10);
  });

  it('food that will not last is told quietly the day before and once more in the dark', () => {
    const t = bench(1, { ...withStart({ goods: {} }), era: { ...B.era, on: true } });
    const start = B.era.lightDays * B.time.hoursPerDay;
    setHour(t, start - 2);
    const before = eventsOf(t.run(HOUR), 'food.short');
    expect(before.map((e) => e.dark)).toEqual([false]);
    expect(t.b.foodTold.short).toBe('soon');
    const after = eventsOf(t.run(2 * HOUR), 'food.short');
    expect(after.map((e) => e.dark)).toEqual([true]);
  });
});

describe('work', () => {
  it('the last thing placed can be taken back, all of its tiles at once, until it is begun', () => {
    const t = bench(1, withStart({ objects: bare, goods: {} }));
    only(t, {});
    expect(t.reason({ type: 'order.undo' })).toBe('nothingToUndo');
    t.step({ type: 'build.place', def: 'wall', tile: t.at(6, 5), turned: false });
    t.step({ type: 'crop.mark', def: 'mushroom', tiles: [t.at(6, 2), t.at(6, 3)] });
    t.step({ type: 'order.undo' });
    expect(Object.keys(t.b.crops)).toEqual([]);
    expect(t.b.jobs.length).toBe(1);
    expect(t.reason({ type: 'order.undo' })).toBe('nothingToUndo');
  });

  it('a plan says when work starts, and that nobody may do it', () => {
    const t = bench(1, withStart({ hour: 2, objects: bare, goods: {} }));
    supplies(t);
    setAll(t, { shift: 'day', rest: 50 });
    t.step({ type: 'build.place', def: 'wall', tile: t.at(6, 5), turned: false });
    const [job] = t.b.jobs;
    const { clock } = t.world;
    expect(jobWaits(board(t), job!, clock)).toBe('hours');
    expect(workHour(t.config, t.b.startTick + clock.colonyTick, t.b.otters)).toBe(7);
    only(t, {});
    expect(jobWaits(board(t), job!, clock)).toBe('nobody');
  });

  it('a machine nobody may work at says so', () => {
    const t = bench(1, withStart({ hour: 9 }));
    const mill = objectOf(t, 'mill');
    only(t, {});
    t.step();
    expect(deviceStatus(board(t), mill)).toBe('nobody');
  });

  it('nobody can refuel when all wear combat gear and the store runs low', () => {
    const t = bench(1, LIGHT);
    rolling(t);
    expect(fuelNobody(board(t))).toBe(false);
    const heart = objectOf(t, 'heart');
    const gone = heart.holds.shale ?? 0;
    heart.holds.shale = 0;
    t.b.used.shale = (t.b.used.shale ?? 0) + gone;
    t.b.leverDown = true;
    expect(fuelNobody(board(t))).toBe(true);
  });

  it('of two plans of one stroke the nearer one is built first, wherever the goods lie; of others the one that was placed first', () => {
    for (const more of [true, false]) {
      const t = bench(1, withStart({ hour: 9, objects: bare, goods: {} }));
      const [a] = t.b.otters as [Otter];
      only(t, { construction: 'normal' }, [a]);
      only(t, {}, t.b.otters.slice(1));
      setAll(t, { hunger: 95, rest: 95 });
      put(t, a, 6, 6);
      give(t, { tile: t.at(1, 1) }, 'stone', 30);
      give(t, { tile: t.at(1, 1) }, 'steel', 30);
      t.step({ type: 'build.place', def: 'wall', tile: t.at(2, 1), turned: false }, { type: 'build.place', def: 'wall', tile: t.at(6, 5), turned: false, more });
      const near = t.b.jobs.find((j) => j.tile === t.at(6, 5))!;
      t.until(() => t.b.jobs.length === 1, 2 * HOUR);
      expect(t.b.jobs.some((j) => j.id === near.id)).toBe(!more);
    }
  });

  it('a stove cooks on until its move is done, and the cook looks for it again', () => {
    const t = bench(1, withStart({ hour: 9, objects: [...bare, { def: 'stove', x: 5, y: 6, turned: true }], goods: { mushroom: 10 } }));
    only(t, { cooking: 'normal' });
    setAll(t, { hunger: 95, rest: 95 });
    const stove = objectOf(t, 'stove');
    t.until(() => stove.progress > 0, 2 * HOUR);
    const was = stove.progress;
    t.step({ type: 'object.move', object: stove.id, tile: t.at(6, 1), turned: true });
    t.run(20);
    expect(stove.progress).toBeGreaterThan(was);
    const [mover] = t.b.otters.filter((o) => o.device !== stove.id) as [Otter];
    mover.marks.construction = 'first';
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
    const then = stove.progress;
    t.until(() => stove.progress > then || stove.progress < was, 2 * HOUR);
  });

  it('a stove stops when there is no room left for a dish', () => {
    const t = bench(1, withStart({ hour: 9, objects: [...bare, { def: 'stove', x: 5, y: 6, turned: true }], goods: { preservedMeal: 15 } }));
    const stove = objectOf(t, 'stove');
    give(t, { object: stove.id }, 'mushroom', 2);
    only(t, {});
    expect(deviceStatus(board(t), stove)).not.toBe('noRoom');
    for (let y = 1; y < 8; y++) {
      for (let x = 1; x < 8; x++) {
        const tile = t.at(x, y);
        const left = room(board(t), { at: 'tile', id: tile }, 'stone');
        if (left > 0) give(t, { tile }, 'stone', left);
      }
    }
    expect(deviceStatus(board(t), stove)).toBe('noRoom');
  });

  it('a fallen wall of the hull can be planned as a door', () => {
    const t = bench(1, LIGHT);
    const tile = t.at(3, 0);
    t.world.state.map.base[String(tile)]!.wrecked = true;
    t.world.state.map.rev++;
    t.sim.dropDerived(t.world);
    expect(t.reason({ type: 'build.place', def: 'door', tile, turned: false })).toBeNull();
  });

  it('two that have nothing to do do not stand inside each other', () => {
    const t = bench(1, withStart({ hour: 9, objects: bare, goods: {} }));
    only(t, {});
    setAll(t, { hunger: 95, rest: 95 });
    for (const o of t.b.otters) put(t, o, 6, 6);
    t.run(t.seconds(6));
    expect(new Set(t.b.otters.map((o) => `${o.x},${o.y}`)).size).toBe(t.b.otters.length);
  });

  it('what a machine needs is promised to its worker the moment it chooses the work', () => {
    const t = bench(1, withStart({ hour: 9, objects: [...bare, { def: 'smelter', x: 5, y: 6, turned: false }], goods: { ore: 20 } }));
    only(t, { crafting: 'normal' }, [t.b.otters[0]!]);
    only(t, {}, t.b.otters.slice(1));
    setAll(t, { hunger: 95, rest: 95 });
    const [a] = t.b.otters as [Otter];
    t.until(() => a.device >= 0, HOUR);
    expect(a.haul?.item).toBe('ore');
  });
});
