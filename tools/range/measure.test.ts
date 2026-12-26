import { describe, expect, it } from 'vitest';
import { eyes, light, spread } from './measure.mjs';

const W = 40, H = 20;
/** A picture of one colour, with single pixels of another; x and y from the upper left. */
const picture = (all: readonly number[], ...dots: { x: number; y: number; as: readonly number[] }[]): Uint8Array => {
  const px = Uint8Array.from({ length: W * H * 4 }, (_, i) => (i % 4 === 3 ? 255 : (all[i % 4] as number)));
  for (const { x, y, as } of dots) px.set(as, ((H - 1 - y) * W + x) * 4);
  return px;
};

describe('what is counted in a picture', () => {
  it('brightness and white', () => {
    expect(light(picture([255, 255, 255]))).toMatchObject({ white: 1 });
    expect(light(picture([255, 255, 255])).bright).toBeCloseTo(1);
    expect(light(picture([0, 0, 0]))).toEqual({ bright: 0, white: 0 });
    // A bright orange fire is not white.
    expect(light(picture([255, 200, 90])).white).toBe(0);
    expect(light(picture([0, 0, 0], { x: 3, y: 4, as: [240, 240, 240] })).white).toBeCloseTo(1 / (W * H));
  });

  it('eyes count only where the picture differs because of them, and at their own place', () => {
    const night = [4, 5, 8];
    const eye = (x: number, y: number, r: number) => ({ x, y, as: [r, 10, 10] });
    const spots = [{ x: 5, y: 4 }, { x: 30, y: 15 }, { x: 90, y: 4 }];
    expect(eyes(picture(night, eye(6, 4, 200)), picture(night), W, H, spots, 3)).toEqual({ seen: 1, there: 2 });
    // Too faint.
    expect(eyes(picture(night, eye(6, 4, 20)), picture(night), W, H, spots, 3).seen).toBe(0);
    // Red fire in both pictures hides them.
    expect(eyes(picture([250, 60, 20]), picture([250, 60, 20]), W, H, spots, 3).seen).toBe(0);
  });

  it('middle and worst', () => {
    expect(spread([3, 1, 9])).toEqual({ middle: 3, worst: 9 });
    expect(spread([])).toEqual({ middle: 0, worst: 0 });
  });
});
