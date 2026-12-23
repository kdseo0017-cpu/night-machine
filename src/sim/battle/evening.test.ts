/** The evening is free [director 2026-12-23] (docs/design/otters-day.md, 5). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { calendarTick, ownHour } from './calendar';
import { CORNERS, bench, supplies, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const { memory, hours } = D.leisure;

const at = (hour: number): Partial<BattleConfig> => ({ era: { ...B.era, on: false }, start: { ...CORNERS, hour } });
const has = (o: Otter): boolean => o.memories.some((m) => m.id === memory);

describe('the evening', () => {
  it('two hours of it are worth a small good memory, once, and it lasts to the next one', () => {
    const t = bench(1, at(B.time.workTo));
    t.run(Math.round(hours * HOUR) - 2);
    expect(t.b.otters.some(has)).toBe(false);
    t.until(() => t.b.otters.every(has), HOUR);
    expect(t.b.otters.map((o) => o.memories.filter((m) => m.id === memory).length)).toEqual([1, 1, 1]);
    const small = D.mood.memories[memory]!;
    expect(small.mood).toBeGreaterThan(0);
    expect(small.mood).toBeLessThan(Math.min(D.mood.memories.goodSleep!.mood, D.mood.memories.fineMeal!.mood));
    expect(small.hours).toBeGreaterThanOrEqual(B.time.hoursPerDay);
  });

  it('nobody takes a new job, but the hole in the outer wall is closed', () => {
    const t = bench(1, at(B.time.workTo));
    supplies(t);
    const [hole, inner] = [t.at(4, 0), t.at(5, 6)];
    t.step({ type: 'build.place', def: 'wall', tile: inner, turned: false }, { type: 'debug.wreck', tile: hole });
    t.until(() => !t.world.state.map.base[String(hole)]!.wrecked, 2 * HOUR);
    t.run(HOUR / 2);
    expect(t.b.jobs).toMatchObject([{ kind: 'build', tile: inner, done: 0, got: {} }]);
    expect(t.b.otters.every((o) => o.job < 0 && o.device < 0 && !o.haul)).toBe(true);
  });

  it('there is none on overwork, and none for one that works', () => {
    const t = bench(1, at(B.time.workTo));
    const [a] = t.b.otters as [Otter];
    t.step({ type: 'otter.activity', otter: a.id, activity: 'overwork' });
    t.run(3 * HOUR - 10);
    expect(t.b.otters.map(has)).toEqual([false, true, true]);
    expect(a.leisure).toBe(0);
  });

  it('the night shift has its own, the hours before its bedtime', () => {
    const { nightShift } = D;
    const t = bench(1, at((B.time.workTo + nightShift) % B.time.hoursPerDay));
    const [a, b] = t.b.otters as [Otter, Otter];
    a.shift = 'night';
    t.run(Math.round(hours * HOUR) + 60);
    expect(Math.floor(ownHour(t.config, calendarTick(t.b, t.world.clock), a))).toBeLessThan(B.time.bed);
    expect([has(a), has(b)]).toEqual([true, false]);
  });
});
