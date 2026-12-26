/**
 * The long gate of build 2: seven days without any input, raids and the dark era off. The bench checks every invariant
 * in every tick, "nobody is stuck" and "nobody goes to and fro" among them. A file of its own: it takes a while.
 */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { readBattle } from './battle';
import { deviceStatus } from './devices';
import { bench, eventsOf, objectOf, store, HOUSE } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };

describe('seven days without a word from the player', () => {
  it.each([0, HOUSE.goods.shale ?? 0])('everybody eats, sleeps and stays on its feet, and work goes on; %i shale at the start', (shale) => {
    const t = bench(shale === 0 ? 1 : 2, { ...LIGHT, start: { ...HOUSE, fuel: B.fuel.capacity, goods: { ...HOUSE.goods, shale } } });
    const rig = objectOf(t, 'rig');
    const status = (): string => deviceStatus(readBattle(t.sim, t.world)!, rig);
    for (let hour = 0; hour < 7 * 24; hour++) {
      expect(eventsOf(t.run(HOUR), 'otter.down')).toEqual([]);
      const clock = (HOUSE.hour + hour + 1) % 24;
      if (clock > B.time.workFrom && clock < B.time.workTo) expect(['working', 'noRoom']).toContain(status());
    }
    expect(t.world.over).toBe(null);
    // On plain ground the rig brings up less than the generator burns: a full store carries it through the week.
    expect([t.b.fuel.running, store(t) > 0]).toEqual([true, true]);
    // Its shale is carried away all the time: it pumps without a stop until the racks are full.
    if (status() !== 'noRoom') expect(t.b.made.shale ?? 0).toBeGreaterThan(0.95 * 7 * 24 * B.objects.rig!.device!.perHour);
    // Nothing else is left to do.
    expect(t.b.otters.every((o) => (!o.haul || o.haul.item === B.fuel.item) && o.job < 0 && o.exhaustion === 0 && o.malnutrition < D.malnutrition.steps[0]!.from)).toBe(true);
  }, 600_000);
});
