/** The crowd before a wall closes up when somebody in front dies (seen by the director while playing). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { bench, stageRaid, type Bench } from './testHelpers';
import type { Monster, StrikePlace } from './types';

const B = battleConfig.battle;
const { closeUpSeconds, rows } = B.push;
const FULL = 1 + rows.reduce((sum, n) => sum + n, 0);

/** A full crowd before the north wall that nothing kills but the test, with `more` monsters waiting behind it. */
function crowded(more = 0): { t: Bench; place: StrikePlace; row: (m: Monster) => number; pushers: () => Monster[] } {
  const t = bench(5, { rocks: { ...B.rocks, chance: 0 } });
  for (const key of Object.keys(t.world.state.map.mount)) delete t.world.state.map.mount[key];
  const spots: [number, number][] = [[4, -1], [3, -2], [4, -2], [5, -2], [2, -3], [3, -3], [4, -3], [5, -3], [6, -3]];
  for (let k = 0; k < more; k++) spots.push([4, -6 - k]);
  stageRaid(t, spots, 1e6);
  t.until(() => t.b.places.some((p) => p.pushers.length === FULL - 1 && t.b.monsters.every((m) => !p.pushers.includes(m.id) || m.role === 'push')), t.seconds(4));
  // The wall holds for as long as the test needs.
  const place = t.b.places.find((p) => p.pushers.length === FULL - 1)!;
  return { t, place, row: (m) => t.b.deck.y - 1 - m.y, pushers: () => place.pushers.map((id) => t.b.monsters.find((m) => m.id === id)!) };
}

/** Shells that only the given monsters do not survive. */
function kill(t: Bench, who: Monster[]): void {
  for (const m of who) {
    m.hp = 1e-3;
    t.b.shells.push({ weapon: 'mortar', land: t.world.clock.tick, x: m.x, y: m.y });
  }
}

describe('a crowd closes up', () => {
  it('the second row fills the holes of the first, one after the other, and nobody ever goes back', () => {
    const { t, row, pushers } = crowded();
    const front = pushers().filter((m) => row(m) === 1);
    expect(front).toHaveLength(rows[0]!);
    kill(t, front);
    const was = new Map(pushers().map((m) => [m.id, row(m)]));
    const left: number[] = [];
    for (let i = 0; i < t.seconds(closeUpSeconds + 1); i++) {
      t.step();
      for (const m of pushers()) {
        expect(row(m)).toBeLessThanOrEqual(was.get(m.id)!);
        was.set(m.id, row(m));
      }
      left.push(pushers().filter((m) => m.role === 'toCrowd').length);
    }
    expect(pushers().filter((m) => m.role === 'push' && row(m) === 1)).toHaveLength(rows[0]!);
    // Not all of them set off in the same tick.
    expect(Math.max(...left.map((n, i) => n - (left[i - 1] ?? 0)))).toBeLessThan(rows[0]!);
  });

  it('when the striker dies, the place of the one that steps up is filled as well', () => {
    const { t, place, row, pushers } = crowded();
    kill(t, [t.b.monsters.find((m) => m.id === place.striker)!]);
    t.run(t.seconds(closeUpSeconds + 1.5));
    expect(pushers().filter((m) => row(m) === 1)).toHaveLength(rows[0]!);
    expect(t.b.monsters.find((m) => m.id === place.striker)!.role).toBe('strike');
  });

  it('newcomers take what falls free at the back', () => {
    const { t, row, pushers } = crowded(3);
    kill(t, pushers().filter((m) => row(m) === 1));
    t.run(t.seconds(closeUpSeconds * 2 + 4));
    expect(pushers().filter((m) => row(m) === 1)).toHaveLength(rows[0]!);
    const tiles = t.b.monsters.map((m) => `${m.x},${m.y}`);
    expect(new Set(tiles).size).toBe(tiles.length);
  });

  it('one on its way counts for the push again only when it stands', () => {
    const { t, place, row, pushers } = crowded();
    kill(t, pushers().filter((m) => row(m) === 1));
    t.until(() => pushers().some((m) => m.role === 'toCrowd'), t.seconds(closeUpSeconds + 0.2));
    place.due = t.world.clock.tick;
    const standing = pushers().filter((m) => m.role === 'push').length;
    const strikes = t.step().flatMap((e) => (e.type === 'wall.struck' ? [e] : []));
    expect(strikes.map((s) => s.crowd)).toEqual([1 + standing]);
    expect(standing).toBeLessThan(pushers().length);
  });
});
