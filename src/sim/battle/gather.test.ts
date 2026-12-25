/** An idea on trial, off in the game: monsters gather across from the generator (docs/OPEN_QUESTIONS.md, B3-D17). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { bench, CORNERS, type Bench } from './testHelpers';

const B = battleConfig.battle;
const SIZE = B.deck.size;
const NORTH = 3;

/** Two modules in a row; the generator stands in the eastern one. */
const long = (strength: number, seed = 1): Bench =>
  bench(seed, { start: { ...CORNERS, modules: [{ x: -SIZE, y: 0, closed: true }] }, gather: { ...B.gather, strength } });

/** The columns, counted from the first module, at which the first monsters of raids from the north strike. */
function columns(strength: number): number[] {
  const out: number[] = [];
  for (let seed = 1; seed <= 6; seed++) {
    const t = long(strength, seed);
    t.b.sides = [NORTH, 0, 1, 2];
    t.step({ type: 'debug.raid', count: 12 });
    t.until(() => t.b.places.length >= 2, t.seconds(60));
    out.push(...t.b.places.map((p) => (p.wall % t.world.state.map.width) - t.b.deck.x));
  }
  return out;
}

describe('what draws monsters', () => {
  it('is off in the game', () => {
    expect(B.gather.strength).toBe(0);
  });

  it('is the wall across from the generator, on the side they come from', () => {
    const middle = Math.floor(SIZE / 2);
    const off = (all: number[]): number => all.reduce((n, x) => n + Math.abs(x - middle), 0) / all.length;
    expect(off(columns(1))).toBeLessThan(4);
    expect(off(columns(0))).toBeGreaterThan(2 * off(columns(1)));
  });

  it('goes on the same in a game loaded on the way there', () => {
    const t = long(1);
    t.step({ type: 'debug.raid', count: 20 });
    t.run(t.seconds(25));
    const loaded = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(20); i++) {
      t.step();
      t.sim.step(loaded);
    }
    expect(t.b.places.length).toBeGreaterThan(0);
    expect(hashWorld(loaded)).toBe(hashWorld(t.world));
  });
});
