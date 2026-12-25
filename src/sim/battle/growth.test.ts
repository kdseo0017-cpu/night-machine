/** How raids grow (docs/DECISIONS.md, 2026-12-24, addenda 30 and 32): walls do not count, and it never levels off soon. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type GameConfig } from '../../config';
import { signalGain } from './raid';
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
});
