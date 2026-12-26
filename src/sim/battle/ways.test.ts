/** What a way over the deck costs to look for: the panels ask for the way home of everybody, many times a second. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle } from './battle';
import { wayBack } from './outside';
import { BARE, HOUSE, bench, free, putBuilding, stageRaid, type Bench } from './testHelpers';
import type { Otter } from './types';
import { isCutOff, route } from './ways';

const searches = vi.hoisted(() => ({ made: 0 }));
vi.mock('../pathfinding/pathfinding', async (load) => {
  const real = await load<typeof import('../pathfinding/pathfinding')>();
  return { ...real, findPathToAny: (...a: Parameters<typeof real.findPathToAny>) => (searches.made++, real.findPathToAny(...a)) };
});

const N = battleConfig.battle.deck.size;
/** Two closed modules with a wall between them and a door to the ground each; the generator is in the first, the otter in the second. */
function parted(): { t: Bench; o: Otter } {
  const doors = [{ def: 'door', x: 4, y: N - 1 }, { def: 'door', x: N + 4, y: N - 1 }];
  const t = bench(1, { start: { ...HOUSE, modules: [{ x: N, y: 0, closed: true }], objects: HOUSE.objects.filter((o) => o.def !== 'rig'), doors, crops: [] }, ...BARE });
  for (let y = 1; y < N - 1; y++) if (!t.world.state.map.base[String(t.at(N - 1, y))]) putBuilding(t, 'wall', N - 1, y);
  const o = t.b.otters[0]!;
  free(t, o);
  const [x, y] = [t.b.deck.x + N + 3, t.b.deck.y + 4];
  Object.assign(o, { x, y, toX: x, toY: y });
  return { t, o };
}

describe('one that is cut off from the generator', () => {
  beforeEach(() => void (searches.made = 0));

  it('looks for the way over the ground at once, not first over the deck, where there is none', () => {
    const { t, o } = parted();
    const g = readBattle(t.sim, t.world)!;
    expect(isCutOff(g, o.y * g.d.width + o.x)).toBe(true);
    expect(wayBack(g, o)).toBeGreaterThanOrEqual(0);
    expect(searches.made).toBe(1);
  });

  it('still finds the way to what lies in its own part, whatever else is asked for', () => {
    const { t, o } = parted();
    // In a raid nobody goes round over the ground.
    stageRaid(t, [[4, -6]], 1e6);
    const g = readBattle(t.sim, t.world)!;
    const here = o.y * g.d.width + o.x;
    const there = t.at(2, 1);
    expect(isCutOff(g, there)).toBe(false);
    expect(route(g, o, [there, here + 1], 'auto')?.at(-1)).toBe(here + 1);
  });

  it('knows in a raid without a search that there is none', () => {
    const { t, o } = parted();
    stageRaid(t, [[4, -6]], 1e6);
    const g = readBattle(t.sim, t.world)!;
    searches.made = 0;
    expect(isCutOff(g, o.y * g.d.width + o.x)).toBe(true);
    expect(wayBack(g, o)).toBe(-1);
    expect(searches.made).toBe(0);
  });
});
