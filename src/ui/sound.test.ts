import { describe, expect, it } from 'vitest';
import { loadOptions } from './options';
import { slide } from './sound';

describe('the volume sliders', () => {
  it('are silent at nothing, rise all the way, and never let more through than they say', () => {
    expect(slide(0)).toBe(0);
    for (let x = 0.01; x <= 1; x += 0.01) {
      expect(slide(x)).toBeGreaterThan(slide(x - 0.01));
      expect(slide(x)).toBeLessThanOrEqual(x + 1e-9);
    }
  });

  it('turned up all the way the music does not blare: at most four decibels over the default', () => {
    const { volume, music } = loadOptions();
    expect(20 * Math.log10(slide(1) ** 2 / (slide(volume) * slide(music)))).toBeLessThan(4);
  });
});
