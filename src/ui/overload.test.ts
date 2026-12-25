import { describe, expect, it } from 'vitest';
import { NO_LOAD, OVERLOAD, weigh } from './overload';

/** Plays frames of one kind for so many stretches and counts the steps of speed they cost. */
function steps(stretches: number, frame: number, ticks: number): number {
  let load = NO_LOAD;
  let over = 0;
  for (let at = 0; at < stretches * OVERLOAD.ms; at += frame) {
    const next = weigh(load, frame, ticks);
    load = next.load;
    if (next.over) over++;
  }
  return over;
}

describe('the speed falls back only for the ticks', () => {
  it('slow pictures with light ticks cost nothing', () => {
    // Ten pictures a second at 6x: 18 ticks in each, half a millisecond apiece.
    expect(steps(20, 100, 18 * 0.5)).toBe(0);
    expect(steps(20, 1000, 180 * 0.5)).toBe(0);
  });

  it('ticks that fill the time cost one step for each full stretch, however fast the pictures come', () => {
    for (const frame of [10, 20, 100]) {
      expect(steps(1, frame, frame * (OVERLOAD.share + 0.1))).toBe(1);
      expect(steps(3, frame, frame * (OVERLOAD.share + 0.1))).toBe(3);
      expect(steps(3, frame, frame * (OVERLOAD.share - 0.1))).toBe(0);
    }
  });

  it('a few heavy ticks among light ones cost nothing', () => {
    let load = NO_LOAD;
    for (let i = 0; i < 200; i++) {
      const next = weigh(load, 20, i % 25 === 0 ? 50 : 1);
      expect(next.over).toBe(false);
      load = next.load;
    }
  });

  it('time away from the page is not load', () => {
    expect(weigh({ passed: 900, ticks: 700 }, 60_000, 60).over).toBe(false);
  });
});
