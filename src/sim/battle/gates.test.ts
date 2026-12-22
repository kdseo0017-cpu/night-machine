/**
 * The long gate of build 2: seven days without any input, raids and the dark era off. The bench checks every invariant
 * in every tick, "nobody is stuck" and "nobody goes to and fro" among them. A file of its own: it takes a while.
 */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { readBattle } from './battle';
import { deviceStatus } from './devices';
import { bench, eventsOf, objectOf, store } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };

describe('seven days without a word from the player', () => {
  it.each([0, B.start.goods.shale ?? 0])('everybody eats, sleeps and stays on its feet, and work goes on; %i shale at the start', (shale) => {
    const t = bench(shale === 0 ? 1 : 2, { ...LIGHT, start: { ...B.start, goods: { ...B.start.goods, shale } } });
    const drill = objectOf(t, 'drill');
    const status = (): string => deviceStatus(readBattle(t.sim, t.world)!, drill);
    for (let hour = 0; hour < 7 * 24; hour++) {
      expect(eventsOf(t.run(HOUR), 'otter.down')).toEqual([]);
      const clock = (B.start.hour + hour + 1) % 24;
      if (clock > B.time.workFrom && clock < B.time.workTo) expect(['working', 'noRoom', 'noOtter']).toContain(status());
    }
    expect(t.world.over).toBe(null);
    expect(store(t)).toBeGreaterThan(B.fuel.capacity * B.fuel.refillBelow);
    expect(status()).toBe('noRoom');
    expect(t.b.otters.every((o) => !o.haul && o.job < 0 && o.exhaustion === 0 && o.malnutrition < D.malnutrition.steps[0]!.from)).toBe(true);
  }, 240_000);
});
