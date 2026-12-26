/** The crowd before a wall closes up when somebody in front dies (seen by the director while playing). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import { readBattle } from './battle';
import { costAt } from './field';
import { bench, NO_RACKS, stageRaid, type Bench, BARE, HOUSE } from './testHelpers';
import { HOLE_SECONDS } from './invariants';
import type { Monster, StrikePlace } from './types';

const B = battleConfig.battle;
const { closeUpSeconds, rows } = B.push;
const { windupSeconds } = B.monsters[B.raids.monster]!;
const FULL = 1 + rows.reduce((sum, n) => sum + n, 0);

/** A full crowd before the north wall that nothing kills but the test, with `more` monsters waiting behind it. */
function crowded(more = 0): { t: Bench; place: StrikePlace; row: (m: Monster) => number; pushers: () => Monster[] } {
  const t = bench(5, { ...BARE });
  for (const key of Object.keys(t.world.state.map.mount)) delete t.world.state.map.mount[key];
  const spots: [number, number][] = [[4, -1], [3, -2], [4, -2], [5, -2], [2, -3], [3, -3], [4, -3], [5, -3], [6, -3]];
  for (let k = 0; k < more; k++) spots.push([4, -6 - k]);
  stageRaid(t, spots, 1e6);
  t.until(() => t.b.places.some((p) => p.pushers.length === FULL - 1 && t.b.monsters.every((m) => !p.pushers.includes(m.id) || m.role === 'push')), t.seconds(4));
  // The wall holds for as long as the test needs.
  const place = t.b.places.find((p) => p.pushers.length === FULL - 1)!;
  return { t, place, row: (m) => t.b.deck.y - 1 - m.y, pushers: () => place.pushers.map((id) => t.b.monsters.find((m) => m.id === id)!) };
}

/** Monsters that stand still with nobody right in front of them on the way to the wall. */
function holes(t: Bench, row: (m: Monster) => number): number[] {
  const taken = new Set(t.b.monsters.map((m) => `${m.x},${m.y}`));
  return t.b.monsters.filter((m) => m.role === 'push' && m.y < t.b.deck.y && row(m) > 0 && !taken.has(`${m.x},${m.y + 1}`)).map((m) => m.id);
}

/** Shells that only the given monsters do not survive. */
function kill(t: Bench, who: Monster[]): void {
  for (const m of who) {
    m.hp = 1e-3;
    t.b.shells.push({ weapon: 'mortar', land: t.world.clock.tick, x: m.x, y: m.y, ground: false });
  }
}

describe('a crowd closes up', () => {
  it('the second row fills the holes of the first, one after the other, and nobody ever goes back', () => {
    const { t, row, pushers } = crowded();
    const front = pushers().filter((m) => row(m) === 1);
    expect(front).toHaveLength(rows[0]!);
    kill(t, front);
    const was = new Map(t.b.monsters.map((m) => [m.id, row(m)]));
    const moving: number[] = [];
    for (let i = 0; i < t.seconds(closeUpSeconds + 1); i++) {
      t.step();
      for (const m of t.b.monsters) {
        expect(row(m)).toBeLessThanOrEqual(was.get(m.id)!);
        was.set(m.id, row(m));
      }
      moving.push(t.b.monsters.filter((m) => m.role === 'toCrowd' || m.role === 'stepUp').length);
    }
    expect(holes(t, row)).toEqual([]);
    expect(t.b.monsters.filter((m) => row(m) === 1).length).toBeGreaterThan(0);
    // Not all of them set off in the same tick.
    expect(Math.max(...moving.map((n, i) => n - (moving[i - 1] ?? 0)))).toBeLessThan(rows[0]!);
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
    const { length } = t.b.monsters;
    kill(t, pushers().filter((m) => row(m) === 1));
    t.run(t.seconds(closeUpSeconds * 2 + 4));
    expect(t.b.monsters).toHaveLength(length - rows[0]!);
    expect(holes(t, row)).toEqual([]);
    expect(t.b.monsters.every((m) => row(m) <= rows.length)).toBe(true);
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

  it('one on its way to a wall that falls finishes its step, and nobody jumps back', () => {
    const { t, place, row, pushers } = crowded();
    kill(t, pushers().filter((m) => row(m) === 1));
    const going = (): Monster[] => t.b.monsters.filter((m) => m.cost > 0 && m.progress > 0);
    t.until(() => going().some((m) => m.role === 'toCrowd'), t.seconds(closeUpSeconds + 0.2));
    const before = going().map((m) => [m.id, m.x, m.y, m.toX, m.toY, m.cost, m.progress]);
    // Without a tick, as in a pause.
    t.sim.order(t.world, [{ type: 'debug.wreck', tile: place.wall }]);
    expect(t.b.places).not.toContain(place);
    expect(going().map((m) => [m.id, m.x, m.y, m.toX, m.toY, m.cost, m.progress])).toEqual(before);
    t.run(t.seconds(HOLE_SECONDS));
    expect(t.b.monsters.some((m) => m.inside)).toBe(true);
  });

  it('whoever pushes behind a free place at the wall steps up to it, though it pushes at another wall', () => {
    const { t, place } = crowded();
    const { width } = t.world.state.map;
    t.run(t.seconds(HOLE_SECONDS));
    // The crowd has spread along the wall: nobody pushes with a free place at the wall within one step.
    const strikers = t.b.places.map((p) => p.tile);
    expect(strikers.length).toBeGreaterThan(1);
    expect(strikers).toContain(place.tile);
    // One at the end of the row dies: its place is filled again.
    const end = t.b.monsters.filter((m) => m.role === 'strike').sort((p, q) => p.x - q.x)[1]!;
    const gap = end.y * width + end.x;
    kill(t, [end]);
    t.step();
    t.until(() => t.b.monsters.some((m) => m.role === 'strike' && m.y * width + m.x === gap), t.seconds(HOLE_SECONDS));
  });

  it('with a wall already down no gap stays open either: one that wants in but pushes outside steps up as well', () => {
    for (const seed of [31, 62, 93, 124]) {
      const t = bench(seed, { start: HOUSE });
      t.step({ type: 'debug.wreck', tile: t.at(4, 0) }, { type: 'debug.raid', count: 30 }, { type: 'lever.set', down: true });
      // The watch of the bench complains about every place that stays free for too long.
      t.run(t.seconds(60));
      expect(t.b.records.at(-1)!.count).toBe(30);
    }
  });

  it('the first strike from such a place comes after the walk and the wind-up', () => {
    const { t, place } = crowded();
    const known = new Set([place.id]);
    t.until(() => t.b.places.some((p) => !known.has(p.id)), t.seconds(HOLE_SECONDS));
    const next = t.b.places.find((p) => !known.has(p.id))!;
    const from = t.world.clock.tick;
    const events = t.run(t.seconds(2)).flatMap((e) => (e.type === 'wall.struck' && e.from === next.tile ? [e] : []));
    expect(events[0]!.tick - from).toBeGreaterThanOrEqual(t.seconds(windupSeconds));
  });

  it('inside it closes up as well, and the same way in a game that was just loaded', () => {
    const t = bench(5, { ...NO_RACKS, ...BARE });
    // A striker at the south wall from inside, and one that pushes two rows behind it.
    const [striker, pusher] = stageRaid(t, [[7, 7], [7, 5]], 1e6) as [Monster, Monster];
    const id = `${t.at(7, 7)}:${t.at(7, 8)}`;
    t.b.places.push({ id, tile: t.at(7, 7), wall: t.at(7, 8), striker: striker.id, pushers: [pusher.id], due: t.world.clock.tick + 1 });
    for (const m of [striker, pusher]) Object.assign(m, { inside: true, place: id, wake: 0 });
    striker.role = 'strike';
    Object.assign(pusher, { role: 'push', slot: rows[0] });
    t.sim.dropDerived(t.world);
    const twin = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(closeUpSeconds + 1); i++) {
      t.sim.step(t.world, []);
      t.sim.step(twin, []);
      expect(hashWorld(twin)).toBe(hashWorld(t.world));
    }
    expect(pusher.y).toBe(t.b.deck.y + 6);
  });

  it('inside nobody takes the tile that another is stepping up to', () => {
    const t = bench(5, { ...NO_RACKS, ...BARE });
    const tile = t.at(7, 7);
    const south = t.at(7, 8);
    // The other one has an otter within reach from that very tile.
    const [up, late] = stageRaid(t, [[7, 6], [7, 7]], 1e6) as [Monster, Monster];
    const id = `${tile}:${south}`;
    t.b.places.push({ id, tile, wall: south, striker: up.id, pushers: [], due: t.world.clock.tick + t.seconds(2) });
    for (const m of [up, late]) Object.assign(m, { inside: true, wake: 0 });
    Object.assign(up, { role: 'stepUp', place: id });
    const o = t.b.otters[0]!;
    Object.assign(o, { x: t.b.deck.x + 6, y: t.b.deck.y + 7, toX: t.b.deck.x + 6, toY: t.b.deck.y + 7, cost: 0 });
    t.sim.dropDerived(t.world);
    // The bench looks at every invariant after every step.
    t.run(t.seconds(1));
    expect(up.role).toBe('strike');
  });

  it('in a corner of two walls, whoever has stepped up takes the place at both: a game that was just loaded goes on the same', () => {
    const t = bench(5, { ...NO_RACKS, ...BARE });
    for (const key of Object.keys(t.world.state.map.mount)) delete t.world.state.map.mount[key];
    const { map } = t.world.state;
    const { size } = t.b.deck;
    // An open module at the east side, with a wall on it that makes a corner with the hull.
    t.b.joined.push({ x: t.b.deck.x + size, y: t.b.deck.y, closed: false });
    const [corner, hull, wall] = [t.at(size, 4), t.at(size - 1, 4), t.at(size, 5)];
    map.base[String(wall)] = structuredClone(map.base[String(hull)]!);
    map.rev++;
    const [up] = stageRaid(t, [[size, 3], [size + 4, 3], [size + 5, 3]], 1e6) as [Monster, Monster, Monster];
    const id = `${corner}:${hull}`;
    t.b.places.push({ id, tile: corner, wall: hull, striker: up.id, pushers: [], due: t.world.clock.tick + t.seconds(30) });
    for (const m of t.b.monsters) m.wake = 0;
    Object.assign(up, { role: 'stepUp', place: id });
    t.sim.dropDerived(t.world);
    t.until(() => up.role === 'strike', t.seconds(5));
    const twin = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(3); i++) {
      t.sim.step(t.world, []);
      t.sim.step(twin, []);
      expect(hashWorld(twin), `${i} ticks later`).toBe(hashWorld(t.world));
      const { d } = readBattle(t.sim, t.world)!;
      if (!d.outStale && t.b.monsters.some((m) => m.role === 'walk')) expect(costAt(d.outField, corner)).not.toBe(0);
    }
  });
});
