import { expect, it } from 'vitest';
import { output, stray, surges } from './output';

const SECONDS = Array.from({ length: 501 }, (_, i) => i / 100);

it('the beam never gets thinner than its base, and no two shots are alike', () => {
  for (let shot = 0; shot < 40; shot++) for (const t of SECONDS) expect(output(shot, t)).toBeGreaterThanOrEqual(1);
  const [a, b] = [0, 1].map((shot) => SECONDS.map((t) => output(shot, t)));
  expect(a).not.toEqual(b);
  expect(SECONDS.map((t) => output(0, t))).toEqual(a);
});

it('it surges once or twice, never in the first moment and never after the light has gone', () => {
  for (let shot = 0; shot < 200; shot++) {
    const lots = surges(shot);
    expect(lots.length === 1 || lots.length === 2).toBe(true);
    for (const { at } of lots) expect(at > 0.5 && at < 4.7).toBe(true);
  }
});

it('its foot stays inside the core and moves without a leap', () => {
  const [a, b] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  for (let shot = 0; shot < 40; shot++) for (const t of SECONDS) {
    stray(shot, t, a);
    stray(shot, t + 1 / 60, b);
    expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(0.3001);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.05);
  }
});
