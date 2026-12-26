import { describe, expect, it } from 'vitest';
import { lineOf, type Run } from './result';

const run: Run = { quality: 'q', battle: 'b', plain: false, frames: [], scripts: [5, 5, 5, 9], card: null, monsters: [462, 430], ticks: 360, wanted: 360 };

describe('the line of the speed check', () => {
  it('tells the usual picture, the slow ones, the longest and how many missed their beat', () => {
    const frames = [...Array<number>(97).fill(16.7), 33.4, 33.4, 50];
    const line = lineOf({ ...run, frames }, 16.7);
    expect(line).toContain('16.7 / 16.7 / 50.0 / 50.0');
    expect(line).toContain('3.0%');
    expect(line).toContain('462→430');
    expect(line).not.toContain('100%');
  });

  it('says so when the game could not keep its pace or the look did not come up', () => {
    const line = lineOf({ ...run, frames: [100, 100], ticks: 180, plain: true }, 16.7);
    expect(line).toContain('50%');
    expect(line).toContain('단순한 화면');
  });
});
