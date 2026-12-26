import { describe, expect, it } from 'vitest';
import { BLUR, Flow } from './flow';

/** Over how many tiles a machine is blurred that crosses the view at this many tiles a second, seen in pictures of this length. */
const over = (speed: number, real = 1 / 60, calm = false): number => new Flow().blur({ x: speed * real, y: 0 }, real, calm).x;

describe('the blur of a machine that crosses a view at rest', () => {
  it('begins only at a speed, and grows with it from nothing', () => {
    expect(over(BLUR.from * 0.9)).toBe(0);
    expect(over(BLUR.from + 0.001)).toBeLessThan(0.01);
    expect(over(BLUR.from + 10)).toBeCloseTo(10 * BLUR.each, 6);
  });

  it('is the same however long the pictures take, and lies along the way', () => {
    expect(over(18, 1 / 15)).toBeCloseTo(over(18, 1 / 60), 6);
    const { x, y } = new Flow().blur({ x: -0.3, y: 0.4 }, 1 / 60, false);
    expect(x / y).toBeCloseTo(-0.3 / 0.4, 6);
  });

  it('is longer with fewer flashes wanted, and nothing when the view goes along or no time passes', () => {
    expect(over(18, 1 / 60, true)).toBeGreaterThan(over(18));
    expect(new Flow().blur({ x: 0, y: 0 }, 1 / 60, false)).toEqual({ x: 0, y: 0 });
    expect(new Flow().blur({ x: 1, y: 0 }, 0, false)).toEqual({ x: 0, y: 0 });
  });
});

describe('by what the last picture is laid', () => {
  /** What the ground has gone by, for the second of two pictures. `along` = the view goes with the machine. */
  const went = (along: boolean, raid: boolean) => {
    const flow = new Flow();
    const passed = { x: 0.3, y: 0, gone: 0 };
    const slid = along ? { x: 0, y: 0 } : { x: -0.3, y: 0 };
    flow.rests({ ground: { x: 5, y: 0, gone: 0 }, passed, slid }, raid);
    const rest = flow.rests({ ground: { x: 5.3, y: 0, gone: 0 }, passed, slid }, raid);
    return { rest: rest.x, went: flow.went.x };
  };

  it('knows the way of the ground, whatever the view does', () => {
    for (const along of [false, true]) expect(went(along, false).went).toBeCloseTo(-0.3, 6);
    expect(went(false, false).rest).toBeCloseTo(-0.3, 6);
    expect(went(true, false).rest).toBe(0);
  });

  it('is laid by the machine alone while a raid runs along with it in the view', () => {
    expect(went(true, true).went).toBe(0);
    // One who looks elsewhere has the ground at rest, also in a raid.
    expect(went(false, true).went).toBeCloseTo(-0.3, 6);
  });
});
