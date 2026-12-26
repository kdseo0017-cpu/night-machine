/** An otter with no free tile beside it: whoever has broken in breaks what stands round it. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { walls } from '../../config/walls';
import { BARE, bench, eventsOf, fell, free, HOLLOW, HOUSE, putBuilding, putObject, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;

/** The first otter in a corner of the core with these on its two open sides, everyone else down, and monsters that have broken in. */
function booth(across: string, below: string, monsters = 3): { t: Bench; otter: Bench['b']['otters'][number]; sides: number[] } {
  const t = bench(1, { ...BARE, start: { ...HOLLOW, gaps: [], wrecks: [], research: HOUSE.research } });
  const [otter, ...others] = t.b.otters;
  for (const o of others) fell(t, Object.assign(o, { x: t.b.deck.x + 6, y: t.b.deck.y + 6 }));
  const spots = Array.from({ length: monsters }, (_, i): [number, number] => [2 + i, 6]);
  const raid = stageRaid(t, spots, 1e6);
  t.step({ type: 'lever.set', down: true });
  putObject(t, 'firingStep', 1, 1);
  putBuilding(t, across, 2, 1);
  putBuilding(t, below, 1, 2);
  // From here on it has its post.
  free(t, Object.assign(otter!, { x: t.b.deck.x + 1, y: t.b.deck.y + 1, armed: true }));
  otter!.post = t.at(1, 1);
  for (const m of raid) Object.assign(m, { inside: true, wake: 0 });
  t.sim.dropDerived(t.world);
  return { t, otter: otter!, sides: [t.at(2, 1), t.at(1, 2)] };
}

describe('an otter that is walled in', () => {
  it('is got at through whatever is cheapest to break', () => {
    const [weak, strong] = [walls.steps[0]!.door, walls.steps.at(-1)!.wall];
    for (const at of [0, 1]) {
      const { t, otter, sides } = booth(at === 0 ? weak : strong, at === 1 ? weak : strong);
      const hp = otter.hp;
      const events = t.until(() => otter.hp < hp, t.seconds(B.raids.stuckSeconds * 3));
      const struck = new Set(eventsOf(events, 'wall.struck').map((e) => e.tile));
      expect(eventsOf(events, 'raid.stuck')).toEqual([]);
      expect([...struck]).toEqual([sides[at]]);
    }
  });

  it('is nobody\'s goal while a tile beside it is free: they walk there and strike no wall', () => {
    const { t, otter } = booth('wall', 'door');
    delete t.world.state.map.base[String(t.at(1, 2))];
    t.world.state.map.rev++;
    const hp = otter.hp;
    expect(eventsOf(t.until(() => otter.hp < hp, t.seconds(60)), 'wall.struck')).toEqual([]);
  });

  it('from the real start, three in booths at three corners: a raid of twelve gets to every one of them', () => {
    const t = bench(3, { ...BARE, start: { ...B.start, gaps: [], wrecks: [], turrets: [] } });
    const monsters = stageRaid(t, Array.from({ length: 12 }, (_, i): [number, number] => [12 + (i % 3), 1 + Math.floor(i / 3)]), 1e6);
    t.step({ type: 'lever.set', down: true });
    const booths = [[7, 1, 6, 1, 7, 2], [1, 7, 2, 7, 1, 6], [7, 7, 6, 7, 7, 6]] as const;
    booths.forEach(([x, y, wallX, wallY, doorX, doorY], i) => {
      putBuilding(t, 'wall', wallX, wallY);
      putBuilding(t, 'door', doorX, doorY);
      const o = t.b.otters[i]!;
      free(t, Object.assign(o, { x: t.b.deck.x + x, y: t.b.deck.y + y, armed: true }));
      o.post = t.at(x, y);
    });
    for (const m of monsters) m.wake = 0;
    t.sim.dropDerived(t.world);
    expect(eventsOf(t.run(t.seconds(600)), 'raid.stuck')).toEqual([]);
    expect(t.world.over?.reason).toBe('battle.lose.allDown');
  });
});
