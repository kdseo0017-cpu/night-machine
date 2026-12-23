import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { bench, stageRaid } from '../sim/battle/testHelpers';
import { readBattle } from '../sim/battle/battle';
import { guideLines } from './guide';
import { TEXTS } from './i18n';

describe('the first steps', () => {
  it('begin with walls, beds and what the first raid needs; shale comes only after it', () => {
    const t = bench(1, { start: battleConfig.battle.start });
    const read = (): ReturnType<typeof guideLines> => guideLines(readBattle(t.sim, t.world)!, false);
    expect(read().lines.map((x) => x.text)).toEqual(['guide.walls', 'guide.beds', 'guide.gear', 'guide.turret', 'guide.food', 'guide.rack', 'guide.ore', 'guide.smelter']);
    expect([read().lines.some((x) => x.done), read().more]).toEqual([false, true]);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    expect(read().more).toBe(true);
    t.b.monsters.length = 0;
    t.until(() => t.b.raid === null, t.seconds(30));
    expect(read().lines.slice(-2).map((x) => x.text)).toEqual(['guide.shale', 'guide.leave']);
    for (const { text } of read().lines) expect([text in TEXTS.en, text in TEXTS.ko]).toEqual([true, true]);
  });
});
