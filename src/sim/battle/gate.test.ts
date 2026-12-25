/** An idea on trial, off in the game: each monster draws its place at the wall (docs/OPEN_QUESTIONS.md, B3-D17). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { ticketsOf } from './gate';
import { bench, CORNERS, type Bench } from './testHelpers';
import type { OuterPlace } from './derive';
import { readBattle, type Board } from './battle';

const B = battleConfig.battle;
const SIZE = B.deck.size;
const NORTH = 3;
const ON = { ...B.gate, window: 2 * SIZE - 1, axis: 6, door: 5, lower: 3 };

/** Two modules in a row; the generator stands in the eastern one. Doors in the north side at the columns `doors`. */
const long = (gate: Partial<typeof ON>, seed = 1, doors: readonly number[] = []): Bench =>
  bench(seed, { start: { ...CORNERS, modules: [{ x: -SIZE, y: 0, closed: true }], doors: doors.map((x) => ({ def: 'door', x, y: 0 })) }, gate: { ...ON, ...gate } });

const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** The places along the north side, from west to east, and their columns counted from the first module. */
function north(t: Bench): { places: OuterPlace[]; columns: number[] } {
  const { width } = t.world.state.map;
  const places = board(t).d.outerPlaces.filter((p) => p.wall - p.tile === width).sort((a, b) => a.wall - b.wall);
  return { places, columns: places.map((p) => (p.wall % width) - t.b.deck.x) };
}

const shares = (t: Bench): number[] => {
  const { places } = north(t);
  const all = ticketsOf(board(t), places, places);
  const sum = all.reduce((n, x) => n + x, 0);
  return all.map((x) => x / sum);
};

describe('the place a monster draws', () => {
  it('is off in the game', () => {
    expect(B.gate.window).toBe(0);
  });

  it('is most often across from the generator, and nowhere on the side out of the question', () => {
    const t = long({});
    const { columns } = north(t);
    const all = shares(t);
    const middle = (SIZE - 1) / 2;
    expect(columns).toHaveLength(2 * SIZE);
    expect(columns[all.indexOf(Math.max(...all))]).toBe(middle);
    expect(Math.min(...all)).toBeGreaterThan(0);
    const near = all.reduce((n, x, i) => (Math.abs((columns[i] as number) - middle) <= 3 ? n + x : n), 0);
    expect(near).toBeGreaterThan(0.6);
  });

  it('is rather a door than a wall beside it, whatever health it has left', () => {
    const door = -5;
    const t = long({}, 1, [door]);
    const { places, columns } = north(t);
    const i = columns.indexOf(door);
    const all = shares(t);
    expect((all[i] as number) / (all[i - 1] as number)).toBeCloseTo(1 + ON.door);
    t.b.damage[String((places[i] as OuterPlace).wall)] = 100;
    expect(shares(t)).toEqual(all);
  });

  it('is never one place with more than its capped share', () => {
    const all = shares(long({ door: 500 }, 1, [-5]));
    expect(Math.max(...all)).toBeCloseTo(ON.cap);
    expect(all.reduce((n, x) => n + x, 0)).toBeCloseTo(1);
  });

  it('gathers them there', () => {
    const middle = (SIZE - 1) / 2;
    const off = (window: number): number => {
      const out: number[] = [];
      for (let seed = 1; seed <= 8; seed++) {
        const t = long({ window }, seed);
        t.b.sides = [NORTH, 0, 1, 2];
        t.step({ type: 'debug.raid', count: 16 });
        t.until(() => t.b.places.length >= 2, t.seconds(60));
        out.push(...t.b.places.map((p) => Math.abs((p.wall % t.world.state.map.width) - t.b.deck.x - middle)));
      }
      return out.reduce((n, x) => n + x, 0) / out.length;
    };
    expect(off(ON.window)).toBeLessThan(off(0));
  });

  it('is kept by a game loaded on the way there', () => {
    const t = long({});
    t.step({ type: 'debug.raid', count: 20 });
    t.until(() => t.b.monsters.some((m) => m.aim.length > 1), t.seconds(60));
    const loaded = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(20); i++) {
      t.step();
      t.sim.step(loaded);
    }
    expect(t.b.places.length).toBeGreaterThan(0);
    expect(hashWorld(loaded)).toBe(hashWorld(t.world));
  });
});
