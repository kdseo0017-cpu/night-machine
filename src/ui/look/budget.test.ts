import { describe, expect, it } from 'vitest';
import { PixelBudget } from './gl/budget';

/** Plays `seconds` of pictures that take so long each, and says how often the size changed. */
const play = (b: PixelBudget, seconds: number, each: number, script = 0.004): number => {
  let changes = 0;
  for (let t = 0; t < seconds; t += each) if (b.frame(each, script)) changes++;
  return changes;
};

describe('the size of the picture on a slow computer', () => {
  it('stays as it is while pictures come in time', () => {
    const b = new PixelBudget();
    expect(play(b, 60, 1 / 60)).toBe(0);
    expect(b.share).toBe(1);
  });

  it('goes down within about two seconds, step by step, and stops at the floor', () => {
    const b = new PixelBudget();
    expect(play(b, 2.2, 1 / 25)).toBe(1);
    expect(b.share).toBeLessThan(1);
    play(b, 60, 1 / 25);
    const floor = b.share;
    expect(floor).toBeGreaterThanOrEqual(0.5);
    play(b, 60, 1 / 10);
    expect(b.share).toBe(floor);
  });

  it('does not mind one long picture, nor a page that was hidden', () => {
    const b = new PixelBudget();
    play(b, 3, 1 / 60);
    expect(b.frame(600, 0.004)).toBe(false);
    play(b, 3, 1 / 60);
    expect(b.share).toBe(1);
  });

  it('leaves the size alone when the script is what takes the time', () => {
    const b = new PixelBudget();
    expect(play(b, 20, 1 / 20, 0.045)).toBe(0);
  });

  it('comes back only after a long good time, and waits longer each time it was too much', () => {
    const b = new PixelBudget();
    play(b, 2.2, 1 / 25);
    const small = b.share;
    play(b, 15, 1 / 60);
    expect(b.share).toBe(small);
    play(b, 10, 1 / 60);
    expect(b.share).toBeGreaterThan(small);
    // Too much again: the next try comes later than the first.
    play(b, 2.2, 1 / 25);
    expect(b.share).toBe(small);
    play(b, 30, 1 / 60);
    expect(b.share).toBe(small);
    play(b, 15, 1 / 60);
    expect(b.share).toBeGreaterThan(small);
  });
});
