import { describe, expect, it } from 'vitest';
import { arrowReach } from './overlay';

describe('the arrow of a raid', () => {
  it('stands outside the hull whichever way they come, however many modules there are', () => {
    for (const box of [{ w: 9, h: 9 }, { w: 18, h: 9 }, { w: 9, h: 27 }, { w: 27, h: 18 }]) {
      for (let i = 0; i < 64; i++) {
        const [dx, dy] = [Math.cos((i * Math.PI) / 32), Math.sin((i * Math.PI) / 32)];
        const far = arrowReach(box, dx, dy);
        expect([box, i, Math.max(Math.abs(dx * far) - box.w / 2, Math.abs(dy * far) - box.h / 2) > 1]).toEqual([box, i, true]);
      }
    }
    // One module: as far as it always was.
    expect(arrowReach({ w: 9, h: 9 }, 1, 0)).toBeCloseTo(9.2);
  });
});
