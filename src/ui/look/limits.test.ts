import { describe, expect, it } from 'vitest';
import { LIMITS, shaken } from './limits';

describe('shaking', () => {
  it('is the strongest and a quarter of the rest', () => {
    expect(shaken([])).toBe(0);
    expect(shaken([0.1])).toBe(0.1);
    expect(shaken([0.04, 0.1, 0.04])).toBeCloseTo(0.1 + 0.08 * LIMITS.shake.rest);
  });
});
