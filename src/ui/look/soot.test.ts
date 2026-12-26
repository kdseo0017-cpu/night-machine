import { describe, expect, it } from 'vitest';
import type { Board } from '../../sim/battle/battle';
import { Soot } from './fx/soot';

describe('soot on the walls', () => {
  const damage: Record<string, number> = {};
  const base: Record<string, { def: string; wrecked?: boolean }> = { 25: { def: 'wall' }, 85: { def: 'wall' } };
  const board = { b: { damage }, d: { width: 10, height: 10 }, map: { base }, cfg: { structures: { wall: { hp: 100 } } } } as unknown as Board;
  const blow = { x: 5.5, y: 1, wide: 1.5, deep: 1, seed: 1 };

  it('lies on walls near a blow, never gets darker than black, and goes with the repair, a little at a time', () => {
    const soot = new Soot();
    damage[25] = 80;
    soot.update(board, [blow], 0);
    const first = soot.at(25);
    expect([first > 0.2, soot.at(85), soot.at(26)]).toEqual([true, 0, 0]);
    soot.update(board, Array.from({ length: 50 }, () => blow), 0);
    const most = soot.at(25);
    expect(most).toBeLessThanOrEqual(1);
    damage[25] = 100;
    soot.update(board, [], 0);
    expect(soot.at(25)).toBe(most);
    damage[25] = 50;
    soot.update(board, [], 0);
    expect(soot.at(25)).toBeCloseTo(most / 2, 6);
    delete damage[25];
    soot.update(board, [], 0);
    expect(soot.at(25)).toBe(0);
    soot.dispose();
  });

  it('is blown off a whole wall within a day, and stays on a damaged one', () => {
    const soot = new Soot();
    damage[85] = 10;
    soot.update(board, [blow, { ...blow, y: 9 }], 5);
    const [whole, damaged] = [soot.at(25), soot.at(85)];
    soot.update(board, [], 17);
    expect(soot.at(25)).toBeCloseTo(whole / 2, 2);
    soot.update(board, [], 30);
    expect([soot.at(25), soot.at(85)]).toEqual([0, damaged]);
    expect(damaged).toBeGreaterThan(0.2);
    soot.dispose();
  });
});
