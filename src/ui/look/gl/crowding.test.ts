import { describe, expect, it } from 'vitest';
import { Crowding, CROWDING } from './crowding';

const ROOM = 1000;
/** One picture: things that grow in weight; what is left of each. */
const picture = (pool: Crowding, n: number): number[] => {
  pool.begin(1 / 60);
  return Array.from({ length: n }, (_, i) => pool.share(((i + 1) / 100) ** 2));
};

describe('a pool that gets tight', () => {
  it('touches nothing while there is room', () => {
    const pool = new Crowding(ROOM);
    for (let i = 0; i < 30; i++) expect(picture(pool, ROOM * CROWDING.from).every((k) => k === 1)).toBe(true);
  });

  it('lets the least go first, softly, and has room for all that is left', () => {
    const pool = new Crowding(ROOM);
    let last: number[] = [];
    for (let i = 0; i < 60; i++) last = picture(pool, ROOM * 2);
    expect(last.filter((k) => k > 0).length).toBeLessThanOrEqual(ROOM);
    expect(last[0]).toBe(0);
    expect(last[last.length - 1]).toBe(1);
    expect(last.some((k) => k > 0.2 && k < 0.8)).toBe(true);
    for (let i = 1; i < last.length; i++) expect(last[i]).toBeGreaterThanOrEqual(last[i - 1] as number);
  });

  it('gives all of it back when the others are gone', () => {
    const pool = new Crowding(ROOM);
    for (let i = 0; i < 60; i++) picture(pool, ROOM * 2);
    for (let i = 0; i < 180; i++) picture(pool, 100);
    expect(picture(pool, 100).every((k) => k === 1)).toBe(true);
  });
});
