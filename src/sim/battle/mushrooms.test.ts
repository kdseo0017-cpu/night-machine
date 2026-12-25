/** Racks for mushrooms are built by an otter, paid for and taken down like the other racks [director 2026-12-25]. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle } from './battle';
import { checkBattle } from './invariants';
import { bench, BARE, have, HOUSE, type Bench } from './testHelpers';

const B = battleConfig.battle;
const CROP = B.day.crops.mushroom!;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const STONE = 60;
const base = (stone = STONE): Bench => bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: { stone, preservedMeal: 15 } } });
const board = (t: Bench) => readBattle(t.sim, t.world)!;

describe('mushroom racks', () => {
  it('cost 5 stone and 4 seconds', () => {
    expect([CROP.cost, CROP.buildSeconds]).toEqual([{ stone: 5 }, 4]);
  });

  it('are ordered for several tiles at once, brought and built by an otter, and sown only then', () => {
    const t = base();
    const tiles = [t.at(2, 4), t.at(1, 5), t.at(2, 5)];
    t.step({ type: 'crop.mark', tiles: [...tiles, t.at(0, 0)], def: 'mushroom' });
    expect(t.b.jobs.map((j) => [j.kind, j.layer, j.tile, j.cost])).toEqual(tiles.map((tile) => ['build', 'crop', tile, CROP.cost]));
    expect(t.b.crops).toEqual({});
    expect(t.reason({ type: 'crop.mark', tiles: [tiles[0]!], def: 'mushroom' })).toBe('unchanged');
    t.until(() => t.b.jobs.length === 0, 2 * HOUR);
    expect(Object.keys(t.b.crops).map(Number).sort((a, b) => a - b)).toEqual([...tiles].sort((a, b) => a - b));
    expect(have(t, 'stone')).toBe(STONE - tiles.length * CROP.cost.stone!);
    t.until(() => Object.values(t.b.crops).every((c) => c.sown), 2 * HOUR);
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  it('without stone they stay a plan', () => {
    const t = base(0);
    t.step({ type: 'crop.mark', tiles: [t.at(1, 5)], def: 'mushroom' });
    t.run(HOUR);
    expect([t.b.jobs.length, t.b.crops]).toEqual([1, {}]);
  });

  it('undo takes the whole stroke back, and the plan of one can be called off', () => {
    const t = base();
    t.step({ type: 'crop.mark', tiles: [t.at(2, 4)], def: 'mushroom' });
    t.step({ type: 'crop.mark', tiles: [t.at(1, 5)], def: 'mushroom', more: true });
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'crop.mark', tiles: [t.at(2, 4)], def: 'mushroom' });
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    expect(t.b.jobs).toEqual([]);
    expect(have(t, 'stone')).toBe(STONE);
  });

  it('taking one down is work too, and gives half of the stone back; nobody tends it meanwhile', () => {
    const t = base();
    t.step({ type: 'crop.mark', tiles: [t.at(1, 5)], def: 'mushroom' });
    t.until(() => Object.keys(t.b.crops).length === 1, 2 * HOUR);
    t.until(() => t.b.otters.some((o) => o.plot === t.at(1, 5)), HOUR);
    t.step({ type: 'demolish.order', tile: t.at(1, 5) });
    expect(t.b.otters.every((o) => o.plot < 0)).toBe(true);
    const before = have(t, 'stone');
    t.until(() => t.b.jobs.length === 0, HOUR);
    expect(t.b.crops).toEqual({});
    expect(have(t, 'stone')).toBe(before + Math.floor(CROP.cost.stone! * B.work.demolishRefund));
    expect(checkBattle(t.world, t.config)).toEqual([]);
    expect(board(t).b.objects.length).toBeGreaterThan(0);
  });
});
