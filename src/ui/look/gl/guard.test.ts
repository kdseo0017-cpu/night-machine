import { describe, expect, it } from 'vitest';
import { DOWN, follow } from './guard';

const at = (x: number, y: number, h = 24, t = 0) => ({ t, x, y, h });
const cell = 24 / DOWN;

describe('the maps of the guard go with the ground', () => {
  it('waits for less than half a cell and forgets none of it', () => {
    let seen = at(0, 0);
    let moved = 0;
    for (let i = 1; i <= 100; i++) {
      const { next, from } = follow(seen, at(i * cell * 0.13, 0));
      moved += from![1];
      seen = next;
    }
    expect(moved).toBe(13);
    expect(seen.x).toBeCloseTo(13 * cell);
  });
  it('tells what is left of a cell', () => {
    const { next, slip } = follow(at(0, 0), at(1.3 * cell, -0.4 * cell));
    expect(next.x).toBeCloseTo(cell);
    expect(slip[0]).toBeCloseTo(0.3);
    expect(slip[1]).toBeCloseTo(-0.4);
  });
  it('follows whole cells at once, to the right and up', () => {
    expect(follow(at(0, 0), at(3 * cell, -2 * cell)).from).toEqual([1, 3, -2]);
  });
  it('lays them anew for another zoom, about the middle of the picture', () => {
    const { next, from } = follow(at(0, 0), at(0, 0, 12));
    expect(from).toEqual([0.5, 0, 0]);
    expect(next.h).toBe(12);
    expect(follow(at(0, 0), at(0, 0, 24.1)).from).toEqual([1, 0, 0]);
  });
  it('gives up after a jump, and before the first picture', () => {
    expect(follow(at(0, 0), at(13, 0)).from).toBeNull();
    expect(follow(at(0, 0, 0), at(0, 0)).from).toBeNull();
  });
});
