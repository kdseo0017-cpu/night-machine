import { describe, expect, it } from 'vitest';
import { Session } from '../session';
import { Show } from '../show';
import { SPENT, Spent, step } from './spent';

const HOUR = 100;
const open = () => {
  const session = new Session({ seed: 8, start: 'bigRaid' });
  const show = new Show(() => {}, () => {});
  show.settle(session);
  const board = session.board();
  const spent = new Spent();
  const mounts = (def: string): number[] => Object.keys(board.map.mount).filter((k) => board.map.mount[k]?.def === def).map(Number);
  const fires = (tile: number, shots: number, tick = 0): void => {
    show.mountView(tile).shots += shots;
    spent.update(board, show, tick);
  };
  spent.update(board, show, 0);
  return { board, show, spent, mounts, fires };
};

describe('empty cases that pile up', () => {
  it('there are none before a gun has fired, and a gun without cases leaves none', () => {
    const { board, spent, mounts, fires } = open();
    expect(spent.lying(board, 0, HOUR)).toEqual([]);
    fires(mounts('mortar')[0]!, 500);
    expect(spent.lying(board, 0, HOUR)).toEqual([]);
  });

  it('they lie on the wall and on the floor behind it, never outside and never on another wall', () => {
    const { board, spent, mounts, fires } = open();
    const { d, map } = board;
    for (const tile of mounts('turret')) fires(tile, 700);
    const all = spent.lying(board, 0, HOUR);
    expect(all.filter((l) => !l.wall).length).toBeGreaterThan(0);
    for (const l of all) {
      expect(d.deck[l.tile]).toBe(1);
      expect(l.wall).toBe(map.base[String(l.tile)] !== undefined);
      if (l.wall) expect(mounts('turret')).toContain(l.tile);
      expect(l.amount).toBeLessThanOrEqual(l.wall ? SPENT.wallMost : (d.objectOn[l.tile] ?? -1) >= 0 ? SPENT.under : 3);
    }
  });

  it('they hide no crack of a wall', () => {
    const { board, spent, mounts, fires } = open();
    const tile = mounts('turret')[0]!;
    fires(tile, 700);
    expect(spent.lying(board, 0, HOUR).some((l) => l.tile === tile)).toBe(true);
    board.b.damage[String(tile)] = 1;
    expect(spent.lying(board, 0, HOUR).some((l) => l.tile === tile)).toBe(false);
  });

  it('they fade after a day, and a new shot keeps them', () => {
    const { board, spent, mounts, fires } = open();
    const tile = mounts('turret')[0]!;
    fires(tile, 700);
    const amount = (hours: number): number => Math.max(0, ...spent.lying(board, hours * HOUR, HOUR).map((l) => l.amount));
    expect(amount(SPENT.hours)).toBe(amount(0));
    fires(tile, 1, SPENT.hours * HOUR);
    expect(amount(SPENT.hours * 2)).toBeGreaterThanOrEqual(amount(0));
    expect(amount(SPENT.hours * 2 + SPENT.fades + 1)).toBe(0);
  });

  it('grows in three steps', () => {
    expect([0, ...SPENT.steps].map(step)).toEqual([0, 1, 2, 3]);
    expect(step(1e6)).toBe(3);
  });
});
