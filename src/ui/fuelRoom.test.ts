/** Room for the fuel that the dark takes, and what a generator cannot burn. */
import { beforeAll, describe, expect, it } from 'vitest';
import { heartOf } from '../sim/battle/devices';
import { placeBuilding } from '../sim/map/edit';
import { fuelRoom, useless } from './fuelRoom';
import { setLang } from './i18n';
import { Session } from './session';
import './testHouse';

beforeAll(() => setLang('en'));

const SESSIONS = new Map<object, Session>();

/** A base with tanks that hold these goods, and no others. */
const base = (...tanks: Record<string, number>[]) => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const { b, cfg } = session.board();
  const some = b.objects[0]!;
  b.objects = b.objects.filter((o) => o.def !== 'fuelTank');
  tanks.forEach((holds, i) => b.objects.push({ ...some, id: 90_000 + i, def: 'fuelTank', holds }));
  heartOf(session.board())!.holds = {};
  SESSIONS.set(b, session);
  return { board: session.board(), b, cfg, tank: cfg.objects.fuelTank!.tankVolume, store: cfg.fuel.capacity };
};

describe('room for fuel', () => {
  it('is the generator and the tanks, and what lacks is told in tanks', () => {
    const { board, tank, store } = base({ shale: 10 }, {});
    expect(fuelRoom(board, store, 10)).toEqual({ room: store + 2 * tank, tanks: 0, planned: 0 });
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

  it('tanks that are planned are told apart, and never more of them than lack', () => {
    const { board, b, tank, store } = base({});
    const plan = (id: number) => ({ id, kind: 'build', layer: 'object', tile: b.objects[0]!.tile, def: 'fuelTank', turned: false }) as unknown as (typeof b.jobs)[number];
    b.jobs = [plan(1), plan(2)];
    expect(fuelRoom(board, store + 4 * tank, 0)).toMatchObject({ tanks: 3, planned: 2 });
    expect(fuelRoom(board, store + 2 * tank, 0)).toMatchObject({ tanks: 1, planned: 1 });
    b.jobs[0]!.kind = 'repair';
    expect(fuelRoom(board, store + 4 * tank, 0)).toMatchObject({ tanks: 3, planned: 1 });
  });

  it('a tank that nobody reaches on the road is no room, planned or not', () => {
    const { board, b, tank, store } = base({ shale: 20 });
    const { map, d, cfg } = board;
    const size = cfg.deck.size;
    const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
    b.objects.find((o) => o.def === 'fuelTank')!.tile = at(-4, 4);
    const session = SESSIONS.get(b)!;
    const room = (): number => fuelRoom(session.board(), 0, 0).room;
    expect(room()).toBe(store + tank);
    b.jobs = [{ id: 1, kind: 'build', layer: 'object', tile: at(-4, 2), def: 'fuelTank', turned: false } as unknown as (typeof b.jobs)[number]];
    expect(fuelRoom(session.board(), store + 5 * tank, 0).planned).toBe(1);
    for (let y = 0; y < size; y++) {
      delete map.base[String(at(0, y))];
      expect(placeBuilding(map, session.sim.config, null, at(0, y), 'wall').ok).toBe(true);
    }
    session.sim.dropDerived(session.world);
    expect(room()).toBe(store);
    expect(fuelRoom(session.board(), store + 5 * tank, 0)).toMatchObject({ tanks: 5, planned: 0 });
  });
});
