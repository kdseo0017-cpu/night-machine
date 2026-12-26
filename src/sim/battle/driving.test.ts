/** Seven days on the road with raids (docs/design/raids-screen.md, 2.6.4). A file of its own: it takes a while. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { bench, disarm, eventsOf, have, stageRaid, HOUSE } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };

describe('always on the move', () => {
  it('seven days of raids with the lever up and the machine moving: nobody goes down from hunger while there is food', () => {
    const t = bench(4, { ...LIGHT, start: { ...HOUSE, goods: { ...HOUSE.goods, preservedMeal: 15, shale: 60 } } });
    let starved = 0;
    for (let hour = 0; hour < 7 * 24 && !t.world.over; hour++) {
      if (t.b.travel.phase === 'anchored' && !t.b.raid) t.step({ type: 'travel.set', moving: true });
      // Fuel and food never run out: this is about who finds the time to eat.
      if (have(t, 'shale') < 250) t.step({ type: 'debug.goods', item: 'shale', amount: 50 });
      if (have(t, 'preservedMeal') < 8) t.step({ type: 'debug.goods', item: 'preservedMeal', amount: 8 });
      if (hour % 24 === 12) {
        disarm(t);
        stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
      }
      const events = t.run(HOUR);
      starved += eventsOf(events, 'otter.down').filter((e) => e.cause !== 'hurt').length;
      if (hour % 24 === 18 && t.b.raid) {
        t.b.monsters.length = 0;
        t.sim.dropDerived(t.world);
      }
    }
    expect(starved).toBe(0);
    expect(t.b.otters.every((o) => o.hunger > 0 && o.malnutrition < D.malnutrition.steps[0]!.from)).toBe(true);
  }, 600_000);
});
