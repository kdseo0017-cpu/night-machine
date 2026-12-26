import { describe, expect, it } from 'vitest';
import { Flashes, LIMITS, Pool, shaken, type Particle } from './limits';

const { flash } = LIMITS;
/** Chance that is the same every time. */
const dice = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
/** The most bright moments in any second; what comes at once is one. */
const worst = (times: readonly number[]): number => {
  const sorted = [...times].sort((a, b) => a - b).filter((t, i, all) => i === 0 || t - (all[i - 1] as number) >= flash.together);
  return Math.max(0, ...sorted.map((from) => sorted.filter((t) => t >= from && t <= from + 1).length));
};

describe('great flashes', () => {
  for (const [calm, most] of [[false, flash.most], [true, flash.calm]] as const) {
    it(`are never more than ${most} in any second${calm ? ' with "reduce flashing"' : ''}, whatever asks and whenever`, () => {
      for (let seed = 1; seed <= 60; seed++) {
        const chance = dice(seed);
        const book = new Flashes();
        book.calm = calm;
        const lit: number[] = [];
        let asked = 0, answered = 0;
        for (let t = 0; t < 12; t += chance() * 0.2) {
          const a = book.ask(t, chance(), chance() < 0.5 ? 0 : chance() * 0.3);
          asked++;
          if (a.k > 0) answered++;
          expect(a.after).toBeLessThanOrEqual(0.3);
          if (a.k > flash.weak) lit.push(t + a.after);
        }
        expect(worst(lit)).toBeLessThanOrEqual(most);
        expect(lit.length).toBeGreaterThan(5);
        // Each hit is seen, if only weakly.
        expect(answered).toBe(asked);
      }
    });
  }

  it('one weapon alone keeps all its light at once', () => {
    const book = new Flashes();
    for (let t = 0; t < 10; t += 0.5) expect(book.ask(t)).toEqual({ k: 1, after: 0 });
  });

  it('what goes off in the same moment is one flash', () => {
    const book = new Flashes();
    for (let i = 0; i < 12; i++) expect(book.ask(5 + i * 0.004).k).toBe(1);
    expect(book.ask(5.2).k).toBe(1);
  });

  it('a lesser one leaves the last place to a great one', () => {
    const book = new Flashes();
    expect([0, 0.1, 0.2, 0.3].map((t) => book.ask(t, 0.2).k)).toEqual([1, 1, flash.weak, flash.weak]);
    expect(book.ask(0.4, 1).k).toBe(1);
  });

  it('one that may wait comes with the next, or as soon as there is room', () => {
    const book = new Flashes();
    for (const t of [0, 0.2, 0.4]) book.ask(t);
    const late = book.ask(0.95, 1, 0.2);
    expect(late.k).toBe(1);
    expect(late.after).toBeCloseTo(flash.window - 0.95);
    // It is still to come, and the next one joins it.
    expect(book.ask(1, 1, 0.2).after).toBeCloseTo(flash.window - 1);
  });

  it('a clock that is set back begins anew', () => {
    const book = new Flashes();
    for (const t of [90, 90.2, 90.4]) book.ask(t);
    expect(book.ask(1).k).toBe(1);
  });
});

describe('shaking', () => {
  it('is the strongest and a quarter of the rest, under a ceiling', () => {
    expect(shaken([])).toBe(0);
    expect(shaken([0.1])).toBe(0.1);
    expect(shaken([0.04, 0.1, 0.04])).toBeCloseTo(0.1 + 0.08 * LIMITS.shake.rest);
    expect(shaken(Array.from({ length: 40 }, () => 0.2))).toBe(LIMITS.shake.most);
  });
});

describe('a pool of particles', () => {
  const bit = (age: number, size: number): Particle => ({ age, life: 10, size });
  it('lets the oldest and smallest go first, and softly', () => {
    const pool = new Pool<Particle>(3);
    const [old, small, great, fresh] = [bit(8, 0.1), bit(1, 0.1), bit(8, 1), bit(0, 0.5)];
    for (const p of [old, small, great, fresh]) pool.add(p);
    expect(pool.all.filter((p) => p.going !== undefined)).toEqual([old]);
    pool.update(LIMITS.fade / 2);
    expect(Pool.left(old)).toBeCloseTo(0.5);
    expect([small, great, fresh].map(Pool.left)).toEqual([1, 1, 1]);
    pool.update(LIMITS.fade);
    expect(pool.all).toEqual([small, great, fresh]);
  });

  it('never holds more than it has room for, however many come at once', () => {
    const pool = new Pool<Particle>(40);
    for (let i = 0; i < 400; i++) {
      pool.add(bit(0, 1 + (i % 7)));
      expect(pool.all.length).toBeLessThanOrEqual(50);
      expect(pool.all.filter((p) => p.going === undefined).length).toBeLessThanOrEqual(40);
    }
    pool.update(LIMITS.fade * 1.01);
    expect(pool.all.length).toBe(40);
  });
});
