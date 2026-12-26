import { describe, expect, it } from 'vitest';
import { besides, SHARING, Sharing, type Asked } from './sharing';

const light = (owner: number, k: number, x = 0): Asked => ({ x, y: 0, z: 0, reach: 10, r: k, g: k / 2, b: 0, score: k * 10, owner });

describe('weapons that share the light', () => {
  it('leaves one that is alone exactly as it is, with the game beside it', () => {
    const lights = [light(0, 40), light(2, 200), light(2, 90, 2)];
    const before = structuredClone(lights);
    const sharing = new Sharing();
    for (let i = 0; i < 30; i++) sharing.settle(lights, 3, 1 / 60, () => 'none');
    expect(lights).toEqual(before);
  });

  it('adds two at one place like the sides of a right angle, and those far apart not at all', () => {
    const near = [light(1, 30), light(2, 40)];
    new Sharing().settle(near, 2, 1 / 60, () => 'new');
    expect((near[0] as Asked).r + (near[1] as Asked).r).toBeCloseTo(50);
    const far = [light(1, 30), light(2, 40, 11)];
    new Sharing().settle(far, 2, 1 / 60, () => 'new');
    expect(far.map((c) => c.r)).toEqual([30, 40]);
    expect(besides(1, 0)).toBe(1);
  });

  it('holds a great flash down when the budget is spent, until it is over, and never puts it out', () => {
    const sharing = new Sharing();
    const at = (k: number): number => {
      const lights = [light(1, 1), light(2, k, 50)];
      sharing.settle(lights, 2, 1 / 60, () => 'none');
      return (lights[1] as Asked).r;
    };
    at(0.5);
    const { great, spent } = SHARING;
    for (const k of [200, 180, 120]) {
      const seen = at(k);
      expect(seen).toBeGreaterThan(great);
      expect(seen).toBeLessThan(200 * 0.5);
    }
    expect(at(200)).toBeGreaterThanOrEqual(great * spent - 1e-6);
    // Once it is dark again a new one asks anew.
    for (let i = 0; i < 60; i++) at(0.5);
    const lights = [light(1, 1), light(2, 200, 50)];
    sharing.settle(lights, 2, 1 / 60, () => 'new');
    expect((lights[1] as Asked).r).toBe(200);
  });

  it('holds nobody down who has the budget to itself', () => {
    const sharing = new Sharing();
    sharing.first = 2;
    const lights = [light(1, 200), light(2, 200, 50)];
    sharing.settle(lights, 2, 1 / 60, () => 'none');
    expect((lights[0] as Asked).r).toBeLessThan(100);
    expect((lights[1] as Asked).r).toBe(200);
  });
});
