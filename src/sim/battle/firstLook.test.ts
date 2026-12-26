import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle } from './battle';
import { BARE, bench, HOLLOW, stageRaid } from './testHelpers';

const B = battleConfig.battle;

describe('the first tick of a raid', () => {
  it('asks nobody who is seen while no turret reaches that far, a mortar included', () => {
    const { range } = B.weapons.mortar!;
    /** Tiles whose view somebody has asked for, with one monster this far east of the mortar. */
    const asked = (away: number): number => {
      const t = bench(1, { ...BARE, start: { ...HOLLOW, gaps: [], wrecks: [], turrets: [{ def: 'mortar', x: 8, y: 2 }], research: ['mortar'] } });
      const [m] = stageRaid(t, [[8 + away, 2]], 1e6);
      m!.wake = 1e9;
      t.step();
      return readBattle(t.sim, t.world)!.d.views.size;
    };
    expect(asked(range + 1)).toBe(0);
    expect(asked(range - 1)).toBeGreaterThan(0);
  });
});
