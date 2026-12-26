/** Where a raid strikes: each monster draws its place at the wall (docs/OPEN_QUESTIONS.md, B3-D17). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { gathering } from '../../config/battle';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { strengthOf, ticketsOf } from './gate';
import { bench, CORNERS, type Bench } from './testHelpers';
import type { OuterPlace } from './derive';
import { readBattle, type Board } from './battle';

const B = battleConfig.battle;
const SIZE = B.deck.size;
const EAST = 0;
const NORTH = 3;
/** The rule switched on, whatever the game is set to. */
const ON = gathering;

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
  it('may lie anywhere on a side of two modules', () => {
    expect(ON.window).toBeGreaterThanOrEqual(2 * SIZE - 1);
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

  it('is only drawn on a side longer than one module: on a shorter one everybody takes the nearest', () => {
    const aims = (first: number, leastPlaces: number): number => {
      const t = long({ leastPlaces });
      t.b.sides = [first, ...[0, 1, 2, 3].filter((s) => s !== first)];
      t.step({ type: 'debug.raid', count: 12 });
      let most = 0;
      t.until(() => {
        most = Math.max(most, t.b.monsters.filter((m) => m.aim.length > 1).length);
        return t.b.places.length >= 2;
      }, t.seconds(60));
      return most;
    };
    expect(ON.leastPlaces).toBeGreaterThan(SIZE);
    expect(ON.leastPlaces).toBeLessThanOrEqual(2 * SIZE);
    expect(aims(NORTH, ON.leastPlaces)).toBeGreaterThan(0);
    expect(aims(EAST, ON.leastPlaces)).toBe(0);
    expect(aims(EAST, 1)).toBeGreaterThan(0);
  });

  it('gives way sooner when it is a door of the hull, though it has the health of its wall', () => {
    const strike = (def: string): number => {
      const t = long({ window: 0 }, 1, def === 'door' ? Array.from({ length: SIZE - 2 }, (_, i) => i + 1) : []);
      t.b.sides = [NORTH, 0, 1, 2];
      t.step({ type: 'debug.raid', count: 12 });
      const hits = t.until(() => t.b.places.some((p) => p.pushers.length === 0 && t.world.state.map.base[String(p.wall)]?.def === def && (t.b.damage[String(p.wall)] ?? 0) > 0), t.seconds(60));
      const hit = hits.find((e) => e.type === 'wall.struck' && e.crowd === 1 && t.world.state.map.base[String(e.tile)]?.def === def);
      return hit?.type === 'wall.struck' ? hit.damage : NaN;
    };
    expect(strike('door') / strike('wall')).toBeCloseTo(1 / ON.doorHealth);
  });

  it('shows a door of the hull with the health it really has, and one between two modules with that of its wall', () => {
    const t = bench(1, { start: { ...CORNERS, modules: [{ x: -SIZE, y: 0, closed: true }], doors: [{ def: 'door', x: -5, y: 0 }] }, gate: ON });
    const [hull, inner] = [t.at(-5, 0), t.at(0, 4)];
    t.world.state.map.base[String(inner)] = { def: 'door', wrecked: false, door: { open: false, locked: false } };
    const { hp } = B.structures.door as { hp: number };
    expect(strengthOf(board(t), hull)).toEqual({ left: Math.round(hp * ON.doorHealth), whole: Math.round(hp * ON.doorHealth) });
    expect(strengthOf(board(t), inner)).toEqual({ left: hp, whole: hp });
    t.b.damage[String(hull)] = hp / 2;
    expect(strengthOf(board(t), hull).left).toBe(Math.ceil((hp * ON.doorHealth) / 2));
    t.b.damage[String(hull)] = hp - 0.001;
    expect(strengthOf(board(t), hull).left).toBe(1);
  });

  it('is kept by a game loaded on the way there', () => {
    const t = long({});
    t.b.sides = [NORTH, 0, 1, 2];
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
