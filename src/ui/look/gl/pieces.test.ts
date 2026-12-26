import { describe, expect, it } from 'vitest';
import { most, pieces, WAY } from './pieces';

type Box = { x: number; y: number; z: number; w: number };
const grown = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, z: b.z + by, w: b.w + by });
const cut = (on: Box[], around: Box[], back: { x: number; y: number }) => {
  const out: { x0: number; y0: number; x1: number; y1: number; way: number }[] = [];
  pieces(on, around, back, (x0, y0, x1, y1, way) => out.push({ x0, y0, x1, y1, way }));
  return out;
};
const at = (all: ReturnType<typeof cut>, x: number, y: number): number[] => all.filter((p) => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1).map((p) => p.way);

/** A base like an L: its inner corner lies at the lower left. */
const L: Box[] = [{ x: 0.3, y: 0.5, z: 0.7, w: 0.7 }, { x: 0.5, y: 0.3, z: 0.7, w: 0.6 }];
const AROUND = L.map((b) => grown(b, 0.03));

describe('by what the last picture is laid while the machine drives', () => {
  it('without a machine in the picture the ground is all of it', () => {
    expect(cut([], [], { x: 0, y: 0 })).toEqual([{ x0: 0, y0: 0, x1: 1, y1: 1, way: WAY.ground }]);
  });

  it('the machine goes by itself, the ground by the ground, and none is laid close to it and where it just was', () => {
    // The machine went to the right by a tenth: the ground at a place was a tenth further right beside it.
    const all = cut(L, AROUND, { x: 0.1, y: 0 });
    expect(at(all, 0.4, 0.62)).toEqual([WAY.machine]);
    expect(at(all, 0.6, 0.4)).toEqual([WAY.machine]);
    expect(at(all, 0.72, 0.4)).toEqual([WAY.none]);
    expect(at(all, 0.23, 0.62)).toEqual([WAY.none]);
    expect(at(all, 0.8, 0.62)).toEqual([WAY.ground]);
    // The inner corner is ground, but for the strip that the lower part has just left.
    expect(at(all, 0.33, 0.38)).toEqual([WAY.ground]);
    expect(at(all, 0.42, 0.38)).toEqual([WAY.none]);
  });

  it('covers the whole picture once, whatever hangs over its edge', () => {
    const over = [{ x: -0.4, y: 0.8, z: 0.2, w: 1.7 }, { x: 0.1, y: 0.85, z: 1.3, w: 1.2 }, { x: 0.4, y: 0.2, z: 0.5, w: 0.9 }, { x: 2, y: 2, z: 3, w: 3 }];
    for (const on of [L, over]) {
      const around = on.map((b) => grown(b, 0.05));
      for (const back of [{ x: 0, y: 0 }, { x: 0.013, y: -0.2 }, { x: -3, y: 0.7 }]) {
        const all = cut(on, around, back);
        expect(all.length).toBeLessThanOrEqual(most(on.length));
        expect(all.reduce((sum, p) => sum + (p.x1 - p.x0) * (p.y1 - p.y0), 0)).toBeCloseTo(1, 9);
        for (const p of all) expect(p.x1 > p.x0 && p.y1 > p.y0 && p.x0 >= 0 && p.y0 >= 0 && p.x1 <= 1 && p.y1 <= 1).toBe(true);
      }
    }
  });
});
