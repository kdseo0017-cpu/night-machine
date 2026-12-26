/** Room for the fuel that the dark takes, and what a generator cannot burn. */
import { beforeAll, describe, expect, it } from 'vitest';
import { heartOf } from '../sim/battle/devices';
import { fuelRoom, useless } from './fuelRoom';
import { setLang } from './i18n';
import { Session } from './session';
import './testHouse';

beforeAll(() => setLang('en'));

/** A base with tanks that hold these goods, and no others. */
const base = (...tanks: Record<string, number>[]) => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const { b, cfg } = session.board();
  const some = b.objects[0]!;
  b.objects = b.objects.filter((o) => o.def !== 'fuelTank');
  tanks.forEach((holds, i) => b.objects.push({ ...some, id: 90_000 + i, def: 'fuelTank', holds }));
  heartOf(session.board())!.holds = {};
  return { board: session.board(), b, cfg, tank: cfg.objects.fuelTank!.tankVolume, store: cfg.fuel.capacity };
};

describe('room for fuel', () => {
  it('is the generator and the tanks, and what lacks is told in tanks', () => {
    const { board, tank, store } = base({ shale: 10 }, {});
    expect(fuelRoom(board, store, 10)).toEqual({ room: store + 2 * tank, tanks: 0 });
    expect(fuelRoom(board, store + 2 * tank, 10).tanks).toBe(0);
    expect(fuelRoom(board, store + 2 * tank + 1, 10).tanks).toBe(1);
    expect(fuelRoom(board, store + 4 * tank, 10).tanks).toBe(2);
  });

  it('what lies on the floor needs none', () => {
    const { board, tank, store } = base({});
    expect(fuelRoom(board, store + 2 * tank, tank).tanks).toBe(0);
  });

  it('what this generator cannot burn is only in the way', () => {
    const { board, b, cfg, tank, store } = base({ chemfuel: 50 });
    b.tier = 1;
    expect([useless(board, 'chemfuel'), useless(board, 'shale'), useless(board, 'steel')]).toEqual([true, false, false]);
    expect(fuelRoom(board, 0, 0).room).toBe(store + tank - 50);
    b.tier = 2;
    expect(useless(board, 'chemfuel')).toBe(false);
    expect(fuelRoom(board, 0, 0).room).toBe(store + tank - 50 + 50 * cfg.items.chemfuel!.fuel);
  });
});
