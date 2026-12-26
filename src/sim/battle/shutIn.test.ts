/** Otters that a locked door shuts in, in a raid: they look for shelter in every tick, and most of the deck is out of reach. */
import { describe, expect, it, vi } from 'vitest';
import { battleConfig } from '../../config';
import * as pathfinding from '../pathfinding/pathfinding';
import { readBattle } from './battle';
import { otterFloor } from './placement';
import { BARE, bench, free, HOLLOW, HOUSE, putBuilding, stageRaid, type Bench } from './testHelpers';
import { firstInReach, route } from './ways';

const looks = vi.hoisted(() => ({ count: 0 }));
vi.mock('../pathfinding/pathfinding', async (load) => {
  const real = await load<typeof pathfinding>();
  return { ...real, findPathToAny: (...of: Parameters<typeof real.findPathToAny>) => (looks.count++, real.findPathToAny(...of)) };
});

const B = battleConfig.battle;

/** The first otter in a closet of one by two tiles along the outer wall, where no tile is a shelter, the others in the room, and a raid that stays far away. */
function closet(): Bench {
  const t = bench(1, { ...BARE, start: { ...HOLLOW, gaps: [], wrecks: [], research: HOUSE.research } });
  const raid = stageRaid(t, [[30, 4]], 1e6);
  for (const m of raid) m.wake = 1e9;
  for (const [x, y] of [[2, 1], [2, 2]] as const) putBuilding(t, 'wall', x, y);
  putBuilding(t, 'door', 1, 3);
  t.b.otters.forEach((o, i) => free(t, Object.assign(o, i === 0 ? { x: t.b.deck.x + 1, y: t.b.deck.y + 1 } : { x: t.b.deck.x + 6, y: t.b.deck.y + 5 + i })));
  t.step({ type: 'door.lock', tile: t.at(1, 3), locked: true }, { type: 'crew.stance', stance: 'inside' }, { type: 'lever.set', down: true });
  return t;
}

describe('an otter that is shut in while a raid is on', () => {
  it('does not look for a way to every tile of the deck', () => {
    const t = closet();
    const [shut] = t.b.otters;
    t.run(t.seconds(1));
    expect([shut!.outfit, shut!.x - t.b.deck.x < 2 && shut!.y - t.b.deck.y < 3]).toEqual(['work', true]);
    const ticks = t.seconds(1);
    looks.count = 0;
    t.run(ticks);
    // Far fewer than the floor has tiles, for all of them together.
    expect(looks.count / ticks).toBeLessThan(t.b.otters.length * 2);
  });

  it('finds the same tile as one look for each of them, from every floor tile and whatever comes first', () => {
    const t = closet();
    const g = readBattle(t.sim, t.world)!;
    const [o] = t.b.otters;
    const size = B.deck.size;
    const tiles = Array.from({ length: size * size }, (_, i) => t.at(i % size, Math.floor(i / size)));
    const answers = new Set<boolean>();
    for (const from of tiles.filter((x) => otterFloor(g, x, 'ordered'))) {
      Object.assign(o!, { x: from % g.d.width, y: Math.floor(from / g.d.width) });
      for (const list of [tiles, tiles.slice().reverse(), tiles.slice(size * 4), tiles.filter((x) => route(g, o!, [x], 'auto') === null)]) {
        const one = list.find((x) => route(g, o!, [x], 'auto') !== null) ?? -1;
        expect(firstInReach(g, o!, list)).toBe(one);
        answers.add(one >= 0);
      }
    }
    expect(answers.size).toBe(2);
  });
});
