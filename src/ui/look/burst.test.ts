import { describe, expect, it } from 'vitest';
import { burstLight } from './fx';

describe('the light of a shell that lands', () => {
  it('is weaker above 3x, where one burst would count as several flashes, and full up to there', () => {
    expect([1, 3].map((rush) => burstLight('new', rush))).toEqual([1, 1]);
    for (const rush of [6, 12]) expect(burstLight('new', rush)).toBeLessThan(0.5);
    // One that is no flash of its own is never brighter than one that is.
    for (const rush of [1, 6]) for (const flash of ['same', 'none'] as const) expect(burstLight(flash, rush)).toBeLessThan(burstLight('new', rush));
  });
});
