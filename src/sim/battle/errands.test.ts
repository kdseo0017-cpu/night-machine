/** An order by hand [director 2026-12-23]: this one job first, then the usual (docs/design/work-goods-building.md, 13.10). */
import { describe, expect, it } from 'vitest';
import { COLUMNS, battleConfig, type BattleConfig } from '../../config';
import { calendarTick, ownHour } from './calendar';
import { CORNERS, bench, disarm, fell, give, objectOf, setAll, setHour, stageRaid, supplies, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
const AT_WORK = 10;

/** Three otters that have nothing to do by themselves. */
function idle(over: Partial<BattleConfig> = {}): { t: Bench; a: Otter; b: Otter; c: Otter } {
  const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: AT_WORK }, ...over });
  for (const o of t.b.otters) for (const column of COLUMNS) o.marks[column] = 'never';
  const [a, b, c] = t.b.otters as [Otter, Otter, Otter];
  return { t, a, b, c };
}

describe('an order by hand', () => {
  it('a plan: this otter brings the goods and builds it, whatever its marks say, and then does as before', () => {
    const { t, a, b, c } = idle();
    supplies(t);
    const [far, near] = [t.at(1, 6), t.at(5, 6)];
    t.step({ type: 'build.place', def: 'wall', tile: far, turned: false }, { type: 'build.place', def: 'wall', tile: near, turned: false });
    t.run(t.seconds(5));
    expect(t.b.jobs.every((j) => j.otter < 0 && Object.keys(j.got).length === 0)).toBe(true);
    t.step({ type: 'otter.do', otter: a.id, tile: far });
    expect(a.errand).toEqual({ at: 'job', id: t.b.jobs[0]!.id });
    expect(t.reason({ type: 'otter.do', otter: a.id, tile: far })).toBe('unchanged');
    t.until(() => t.b.jobs.length === 1, 3 * HOUR);
    expect(t.world.state.map.base[String(far)]?.def).toBe('wall');
    expect([a.errand, b.job, c.job]).toEqual([null, -1, -1]);
    t.run(HOUR);
    expect([a.job, t.b.jobs[0]!.done]).toEqual([-1, 0]);
  });

  it('a cross in the column of the order ends it, also while the otter eats', () => {
    const { t, a } = idle();
    supplies(t);
    const tile = t.at(5, 6);
    t.step({ type: 'build.place', def: 'wall', tile, turned: false });
    a.marks.construction = 'normal';
    t.step({ type: 'otter.do', otter: a.id, tile });
    // As at a meal: it has its order, and nothing of it in hand.
    const errand = a.errand;
    t.until(() => a.job >= 0 || a.haul !== null, HOUR);
    Object.assign(a, { job: -1, haul: null, post: -1 });
    for (const j of t.b.jobs) j.otter = -1;
    expect(errand).not.toBeNull();
    t.step({ type: 'otter.mark', otter: a.id, column: 'cooking', mark: 'never' });
    expect(a.errand).toEqual(errand);
    Object.assign(a, { job: -1, haul: null, post: -1 });
    for (const j of t.b.jobs) j.otter = -1;
    t.step({ type: 'otter.mark', otter: a.id, column: 'construction', mark: 'never' });
    expect(a.errand).toBeNull();
  });

  it('it takes the place of whoever is at it, and of whoever was sent there before', () => {
    const { t, a, b } = idle();
    supplies(t);
    const tile = t.at(5, 6);
    t.step({ type: 'build.place', def: 'turret', tile: t.at(3, 0), turned: false }, { type: 'build.place', def: 'wall', tile, turned: false });
    const job = t.b.jobs.find((j) => j.tile === tile)!;
    t.step({ type: 'otter.do', otter: a.id, tile });
    t.until(() => job.otter === a.id, HOUR);
    t.step({ type: 'otter.do', otter: b.id, tile });
    expect(a.errand).toBeNull();
    t.until(() => job.otter === b.id, HOUR);
    expect(a.job).toBe(-1);
  });

  it('something damaged is put on order with it, also when the player had called that off', () => {
    const { t, a } = idle();
    disarm(t);
    supplies(t);
    const wall = t.at(4, 0);
    t.step({ type: 'rebuild.set', on: false }, { type: 'debug.wreck', tile: wall });
    t.step();
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'otter.do', otter: a.id, tile: wall });
    t.until(() => !t.world.state.map.base[String(wall)]!.wrecked, 2 * HOUR);
    expect([a.errand, t.b.jobs]).toEqual([null, []]);
  });

  it('a machine: one stint, also after hours, and the one that sat there makes room', () => {
    const { t, a, b } = idle();
    const mill = objectOf(t, 'mill');
    b.marks.research = 'normal';
    t.until(() => b.device === mill.id, HOUR);
    t.step({ type: 'otter.do', otter: a.id, tile: mill.tile });
    t.until(() => a.device === mill.id, HOUR);
    expect(b.device).toBe(-1);
    b.marks.research = 'never';
    setHour(t, B.time.workTo - 1);
    t.until(() => a.since >= 0, HOUR);
    const from = calendarTick(t.b, t.world.clock);
    t.until(() => a.errand === null, 4 * HOUR);
    expect((calendarTick(t.b, t.world.clock) - from) / HOUR).toBeCloseTo(B.otter.stintHours, 0);
    expect(ownHour(t.config, calendarTick(t.b, t.world.clock), a)).toBeGreaterThan(B.time.workTo);
    t.run(t.seconds(2));
    expect(a.device).toBe(-1);
  });

  it('ordinary hunger waits; dangerous hunger does not, and it comes back to the job', () => {
    const { t, a } = idle();
    supplies(t);
    give(t, { tile: t.at(3, 6) }, 'simpleMeal', 5);
    const tile = t.at(5, 6);
    t.step({ type: 'build.place', def: 'wall', tile, turned: false });
    const job = t.b.jobs[0]!;
    a.hunger = B.day.hunger.low + 1;
    t.step({ type: 'otter.do', otter: a.id, tile });
    t.until(() => job.otter === a.id, HOUR);
    expect(a.meal).toBeNull();
    a.hunger = B.day.hunger.low - 1;
    t.until(() => a.meal !== null, HOUR);
    expect(a.errand).toEqual({ at: 'job', id: job.id });
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    expect(a.hunger).toBeGreaterThan(B.day.hunger.low);
  });

  it('the evening and the hour for bed wait as well', () => {
    const { t, a, b } = idle({ start: { ...CORNERS, hour: B.time.bed } });
    setAll(t, { rest: 30 });
    supplies(t);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(5, 6), turned: false }, { type: 'otter.do', otter: a.id, tile: t.at(5, 6) });
    t.until(() => b.asleep, HOUR);
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    t.until(() => a.asleep, HOUR);
  });

  it('is off when the plan is called off, when it is called to fight, and when it goes down', () => {
    const { t, a, b, c } = idle();
    supplies(t);
    const tiles = [t.at(5, 6), t.at(3, 6), t.at(1, 6)];
    t.step(...tiles.map((tile) => ({ type: 'build.place', def: 'wall', tile, turned: false }) as const));
    t.step(...[a, b, c].map((o, i) => ({ type: 'otter.do', otter: o.id, tile: tiles[i]! }) as const));
    expect([a, b, c].every((o) => o.errand)).toBe(true);
    t.step({ type: 'job.cancel', job: a.errand!.id });
    expect(a.errand).toBeNull();
    t.step({ type: 'otter.arm', otter: b.id, on: true });
    expect(b.errand).toBeNull();
    fell(t, c);
    c.errand = null;
    expect(t.reason({ type: 'otter.do', otter: c.id, tile: tiles[2]! })).toBe('otterDown');
    expect(t.reason({ type: 'otter.do', otter: b.id, tile: tiles[2]! })).toBe('otterCalled');
  });

  it('says why it cannot be, and then changes nothing', () => {
    const { t, a } = idle({ start: { ...CORNERS, hour: AT_WORK, goods: {} } });
    const order = (tile: number, o = a): string | null => t.reason({ type: 'otter.do', otter: o.id, tile });
    const mill = objectOf(t, 'mill');
    expect(order(t.at(5, 6))).toBe('empty');
    expect(order(objectOf(t, 'heart').tile)).toBe('empty');
    t.step({ type: 'device.power', object: mill.id, on: false });
    expect(order(mill.tile)).toBe('standsStill');
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    t.step();
    expect(order(t.at(4, 0))).toBe('noGoods');
    t.step({ type: 'rebuild.set', on: false });
    expect(order(t.at(4, 0))).toBe('noGoods');
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'device.power', object: mill.id, on: true });
    a.asleep = true;
    expect(order(mill.tile)).toBe('otterRests');
    a.asleep = false;
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    expect(order(mill.tile)).toBe('otterCalled');
    expect(t.b.otters.map((o) => o.errand)).toEqual([null, null, null]);
  });
});
