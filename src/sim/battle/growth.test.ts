/** How raids grow (docs/DECISIONS.md, 2026-12-24, addenda 30 and 32): walls do not count, and it never levels off soon. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type GameConfig } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { sideOf, signalGain } from './raid';
import { bench, eventsOf, NO_RACKS } from './testHelpers';

const B = battleConfig.battle;
const { signal } = B.raids;

describe('the size of raids', () => {
  it('two bases that differ only in their walls get the same raid', () => {
    const [plain, strong] = [bench(3, NO_RACKS), bench(3, NO_RACKS)];
    const { base } = strong.world.state.map;
    for (const key of Object.keys(base)) base[key]!.def = B.walls.steps.at(-1)!.wall;
    strong.world.state.map.rev++;
    expect(signalGain(battleConfig, strong.b)).toBe(signalGain(battleConfig, plain.b));
    for (const t of [plain, strong]) {
      t.run(300);
      expect(eventsOf(t.step({ type: 'debug.raid', count: 0 }), 'raid.alarm')).toHaveLength(1);
    }
    expect(strong.b.signal).toBe(plain.b.signal);
    expect(strong.b.monsters.map((m) => [m.def, m.x, m.y])).toEqual(plain.b.monsters.map((m) => [m.def, m.x, m.y]));
  });

  it('one number sets the pace of the whole gain', () => {
    const { b } = bench();
    const with_ = (pace: number): GameConfig => ({ ...battleConfig, battle: { ...B, raids: { ...B.raids, signal: { ...signal, pace } } } });
    expect(signalGain(with_(1), b) / signalGain(with_(0.5), b)).toBeCloseTo(2, 9);
  });

  it('a base that stays as it is still sees larger raids for the whole first month', () => {
    const { b } = bench();
    const gain = signalGain(battleConfig, b);
    let now = B.start.signal;
    for (let day = 0; day < 28; day++) {
      const next = now + gain - signal.fades * now;
      expect(next).toBeGreaterThan(now);
      now = next;
    }
    expect(now).toBeLessThan(gain / signal.fades);
  });

  /** The evenings of the first raids, and how many come with neither luck nor the hidden adjustment, those with a shell in brackets. */
  const DAYS = [2, 6, 11, 15, 19, 24, 28];
  const LIKE_AT_THE_START = [[14, 0], [21, 3], [33, 4], [41, 5], [47, 6], [53, 7], [58, 7]];
  // Tier 2 from day 12 on, a third module from day 14, a fourth from day 19.
  const GROWING = [[14, 0], [21, 3], [33, 4], [45, 6], [58, 7], [71, 9], [80, 10]];

  it.each([['stays as it is', false, LIKE_AT_THE_START], ['grows', true, GROWING]] as const)('comes close to the numbers aimed at for a base that %s [a few more: director 2026-12-26; how many: lab, for testing]', (_, grows, aims) => {
    const t = bench(1, { raids: { ...B.raids, on: false, chance: 0 } });
    t.b.signal = B.start.signal;
    let hour = B.start.hour;
    for (const [n, day] of DAYS.entries()) {
      for (; hour < (day - 1) * 24 + 20; hour++) {
        const today = Math.floor(hour / 24) + 1;
        t.b.tier = grows && today >= 12 ? 2 : 1;
        const more = grows ? Number(today >= 14) + Number(today >= 19) : 0;
        t.b.joined = Array.from({ length: more }, () => ({ x: t.b.deck.x, y: t.b.deck.y, closed: false }));
        t.b.signal += (signalGain(t.config, t.b) - signal.fades * t.b.signal) / 24;
      }
      const raid = bench(1, { raids: { ...B.raids, on: false, chance: 0 } });
      raid.step({ type: 'debug.raid', count: 1 });
      const [first] = raid.b.records;
      raid.b.monsters.length = 0;
      raid.run(2);
      raid.b.records = Array.from({ length: n }, () => first!);
      raid.b.adjust = 1;
      raid.b.signal = t.b.signal;
      raid.step({ type: 'debug.raid', count: 0 });
      const [all, shelled] = aims[n] as [number, number];
      expect(Math.abs(raid.b.monsters.length - all), `day ${day}: ${raid.b.monsters.length} for ${all}`).toBeLessThanOrEqual(1);
      expect(Math.abs(raid.b.monsters.filter((m) => m.def === B.raids.mix.monster).length - shelled)).toBeLessThanOrEqual(1);
    }
  });
});

describe('the side of a raid', () => {
  /** The sides of so many raids, one after the other. */
  const sidesOf = (seed: number, count: number): number[] => {
    const t = bench(seed);
    return Array.from({ length: count }, () => {
      t.step({ type: 'debug.raid', count: 1 });
      const side = sideOf(t.b.raid!);
      t.b.monsters.length = 0;
      t.step();
      return side;
    });
  };

  it('is every one of the four once within every four raids, in an order that is drawn anew each time', () => {
    let differ = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const sides = sidesOf(seed, 12);
      const rounds = [0, 4, 8].map((from) => sides.slice(from, from + 4));
      for (const round of rounds) expect([...round].sort()).toEqual([0, 1, 2, 3]);
      if (new Set(rounds.map(String)).size > 1) differ++;
    }
    expect(differ).toBeGreaterThan(8);
    expect(new Set(Array.from({ length: 12 }, (_, i) => sidesOf(i + 1, 4).join())).size).toBeGreaterThan(4);
  });

  it('comes at any angle within its side', () => {
    const angles = Array.from({ length: 40 }, (_, i) => {
      const t = bench(i + 1);
      t.step({ type: 'debug.raid', count: 1 });
      const { dirX, dirY } = t.b.raid!;
      return Math.min(Math.abs(dirX), Math.abs(dirY)) / Math.max(Math.abs(dirX), Math.abs(dirY));
    });
    expect(Math.min(...angles)).toBeLessThan(0.15);
    expect(Math.max(...angles)).toBeGreaterThan(0.85);
  });

  it('covers every angle with exactly one side', () => {
    const count = [0, 0, 0, 0];
    for (let dirX = -9; dirX <= 9; dirX++) for (let dirY = -9; dirY <= 9; dirY++) if (dirX !== 0 || dirY !== 0) count[sideOf({ dirX, dirY })]!++;
    expect(count).toEqual([90, 90, 90, 90]);
  });

  it('is saved with the game', () => {
    const t = bench(5);
    t.step({ type: 'debug.raid', count: 1 });
    expect(t.b.sides).toHaveLength(3);
    expect((loadWorld(saveWorld(t.world), t.config.version).state as typeof t.world.state).battle!.sides).toEqual(t.b.sides);
  });
});
