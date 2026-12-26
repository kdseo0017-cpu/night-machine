import { describe, expect, it } from 'vitest';
import { CEILING, correction } from './ceiling';

describe('the soft ceiling', () => {
  const steps = Array.from({ length: 1601 }, (_, i) => i / 200 - 4);

  it('leaves alone what is quieter than its knee, to the last bit', () => {
    for (const x of steps.filter((v) => Math.abs(v) <= CEILING.knee)) expect(x + correction(x)).toBe(x);
  });

  it('lets nothing past its top, keeps louder louder, and bends both sides alike', () => {
    let before = -Infinity;
    for (const x of steps) {
      const y = x + correction(x);
      expect(Math.abs(y)).toBeLessThanOrEqual(CEILING.top + 1e-12);
      expect(y).toBeGreaterThanOrEqual(before - 1e-12);
      expect(-x + correction(-x)).toBeCloseTo(-y, 12);
      before = y;
    }
  });
});
