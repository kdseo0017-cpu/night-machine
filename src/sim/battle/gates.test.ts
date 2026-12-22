/** The long gate of build 2: seven days without any input. A file of its own, so that it runs beside the others. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { bench, eventsOf } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };

describe('nobody at the controls', () => {
  it.each([1, 2])('seven days without any input: everybody eats, sleeps and stays on its feet (seed %i)', (seed) => {
    const t = bench(seed, { ...LIGHT, start: B.start });
    const events = t.run(7 * 24 * HOUR);
    expect(t.world.over).toBe(null);
    expect(eventsOf(events, 'otter.down')).toEqual([]);
    expect(t.b.otters.every((o) => o.malnutrition < D.malnutrition.steps[0]!.from && o.exhaustion === 0)).toBe(true);
  }, 90_000);
});
