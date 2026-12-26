import { describe, expect, it } from 'vitest';
import { BOW, bowAt, bowMeets, bowPushes, type Way } from './bow';

const way: Way = { x: 10, y: 5, angle: 0.3, long: 20 };

describe('the bow wave of the railgun', () => {
  it('is a V: widest at the mouth, a tip at the slug, nothing ahead of it', () => {
    const age = 12 / BOW.slug;
    const list = bowPushes(way, age);
    expect(list.length).toBeGreaterThan(3);
    for (let i = 1; i < list.length; i++) expect(list[i]!.wide).toBeLessThan(list[i - 1]!.wide);
    for (const p of list) expect(Math.hypot(p.x - way.x, p.y - way.y)).toBeLessThanOrEqual(12);
  });
  it('comes no further than its reach, and the pushes lie on the way', () => {
    for (const p of bowPushes(way, 5)) {
      expect(p.wide).toBeLessThanOrEqual(BOW.reach);
      expect(Math.atan2(p.y - way.y, p.x - way.x)).toBeCloseTo(way.angle, 6);
    }
    expect(bowMeets(3, BOW.reach)).toBe(Infinity);
  });
  it('meets a place exactly when its front is there', () => {
    for (const [along, beside] of [[0, 1], [7, -2], [15, 2.8]] as const) expect(bowAt(bowMeets(along, beside) - along / BOW.slug)).toBeCloseTo(Math.abs(beside), 6);
  });
});
