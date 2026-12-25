import { describe, expect, it } from 'vitest';
import type { Quality } from '../painter';
import { FIRST, LADDER, PACE, RAID, Suit, TIMED } from './gl/suit';

/** Measures from high downward, as the game would, until a quality is kept. */
function settle(card: (q: Quality) => number | null, between: (q: Quality) => number): Quality {
  let quality: Quality = 'high';
  for (;;) {
    const suit = new Suit(quality);
    let told: Quality | null = null;
    while (told === null) told = suit.frame(between(quality), card(quality));
    if (told === quality) return quality;
    quality = told;
  }
}

describe('which quality suits a computer (prepared, not switched on)', () => {
  const smooth = 1 / 60;
  const room = 1000 / 60 / RAID;

  it('keeps the best picture that leaves room for a raid', () => {
    expect(settle(() => room * 0.9, () => smooth)).toBe('high');
    expect(settle((q) => (q === 'high' ? room * 1.1 : room * 0.9), () => smooth)).toBe('low');
    expect(settle((q) => (q === 'light' ? room * 0.9 : room * 1.1), () => smooth)).toBe('light');
  });

  it('ends at the lightest, however slow the computer is', () => {
    expect(settle(() => 1000, () => 1)).toBe(LADDER[LADDER.length - 1]);
  });

  it('goes by the pace where the browser does not tell the time of the card', () => {
    expect(settle(() => null, () => (PACE * 0.95) / 1000)).toBe('high');
    expect(settle(() => null, (q) => (PACE * (q === 'high' ? 1.5 : 0.95)) / 1000)).toBe('low');
  });

  it('is not misled by the first moments, nor by one long picture', () => {
    const suit = new Suit('high');
    let told: Quality | null = null;
    for (let at = 0; told === null; ) {
      const seconds = at < FIRST - 0.2 ? 0.2 : Math.abs(at - (FIRST + TIMED / 2)) < smooth ? 0.3 : smooth;
      told = suit.frame(seconds, null);
      at += seconds;
    }
    expect(told).toBe('high');
  });
});
