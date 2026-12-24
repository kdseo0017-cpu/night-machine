/** Nobody is shut in, or out for good: closing a wall, raising one, joining a module (review of batch 8, 2026-12-23). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle, type Board } from './battle';
import { hourTicks } from './calendar';
import { onDeck } from './derive';
import { moduleProblem } from './modules';
import { isOutside, outsiders } from './outside';
import { BARE, HOUSE, bench, fell, free, give, putBuilding, putObject, type Bench, rolling } from './testHelpers';

const B = battleConfig.battle;
const HOUR = hourTicks(battleConfig);
const N = B.deck.size;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const width = (t: Bench): number => t.world.state.map.width;
const base = (t: Bench): Bench['world']['state']['map']['base'] => t.world.state.map.base;
const stand = (t: Bench, i: number, x: number, y: number): void => {
  const [tx, ty] = [t.b.deck.x + x, t.b.deck.y + y];
  Object.assign(t.b.otters[i]!, { x: tx, y: ty, toX: tx, toY: ty, cost: 0 });
};
const wreck = (t: Bench, x: number, y: number): void => t.step({ type: 'debug.wreck', tile: t.at(x, y) }) as unknown as void;
/** Can this otter walk to the generator now, over the deck or the ground? */
const home = (t: Bench, i: number): boolean => {
  const o = t.b.otters[i]!;
  return t.reason({ type: 'otter.arm', otter: o.id, on: true }) === null && t.reason({ type: 'otter.move', otter: o.id, tile: t.at(4, 2) }) === null;
};

describe('a hole between two parts of the machine', () => {
  /** Two closed modules without a door between them, only a hole; the stores are in the first, everybody is in the second. */
  const parted = (moving = false): Bench => {
    const t = bench(1, { start: { ...HOUSE, modules: [{ x: N, y: 0, closed: true }], objects: HOUSE.objects.filter((o) => o.def !== 'rig'), doors: [], crops: [] }, ...BARE });
    for (let y = 1; y < N - 1; y++) if (y !== 4) putBuilding(t, 'wall', N - 1, y);
    putBuilding(t, 'wall', N - 1, 4);
    wreck(t, N - 1, 4);
    if (moving) rolling(t);
    t.b.otters.forEach((_, i) => stand(t, i, N + 2, 2 + 2 * i));
    return t;
  };

  it('is not walled up while it is the only way to the stores, by auto rebuild or by order', () => {
    for (const moving of [false, true]) {
      const t = parted(moving);
      give(t, { tile: t.at(N + 1, 3) }, 'stone', 25);
      // Something that would be lost on the other side as well: an empty part that everybody has left may be closed.
      putObject(t, 'bed', N + 6, 6);
      t.until(() => t.b.jobs.some((j) => j.kind === 'repair' && j.done >= j.needed) || !base(t)[String(t.at(N - 1, 4))]!.wrecked, 4 * HOUR);
      t.run(2 * HOUR);
      expect(base(t)[String(t.at(N - 1, 4))]!.wrecked).toBe(true);
      // And nobody stands there waiting for it.
      expect(t.b.otters.every((o) => o.job < 0)).toBe(true);
    }
  });

  it('is walled up on the road when only the open deck lies behind it', () => {
    const t = bench(1, { start: { ...battleConfig.battle.start, wrecks: [] }, ...BARE });
    for (let y = 1; y < N - 1; y++) if (y !== 4) putBuilding(t, 'wall', 0, y);
    delete base(t)[String(t.at(0, 4))];
    putBuilding(t, 'wall', 0, 4);
    wreck(t, 0, 4);
    give(t, { tile: t.at(1, 6) }, 'stone', 25);
    rolling(t);
    t.until(() => !base(t)[String(t.at(0, 4))]!.wrecked, 2 * HOUR);
    t.b.otters.forEach((_, i) => expect(home(t, i)).toBe(true));
  });

  it('is walled up once there is another way', () => {
    const t = parted();
    give(t, { tile: t.at(N + 1, 3) }, 'stone', 25);
    delete base(t)[String(t.at(N - 1, 6))];
    putBuilding(t, 'door', N - 1, 6);
    t.until(() => !base(t)[String(t.at(N - 1, 4))]!.wrecked, 6 * HOUR);
    t.until(() => home(t, 0), HOUR);
  });
});

describe('the last way in', () => {
  it('is not walled up over one that lies outside', () => {
    const t = bench(1, { start: { ...HOUSE, doors: [] }, ...BARE });
    t.step({ type: 'otter.shift', otter: -1, shift: 'day' });
    wreck(t, 4, N - 1);
    give(t, { tile: t.at(6, 6) }, 'stone', 25);
    t.until(() => t.b.jobs.some((j) => j.kind === 'repair' && j.done >= j.needed - 3 * B.work.calmRepairFactor), 3 * HOUR);
    // Two ticks of work are left.
    stand(t, t.b.otters.findIndex((x) => x.job < 0), 4, N + 3);
    // The third is nearer to it, so the one at work goes on.
    const third = t.b.otters.findIndex((x) => x.job < 0 && !isOutside(board(t), x));
    free(t, t.b.otters[third]!);
    stand(t, third, 4, N - 1);
    const out = t.b.otters.find((x) => isOutside(board(t), x))!;
    fell(t, out);
    t.until(() => !isOutside(board(t), out), HOUR);
    t.until(() => !base(t)[String(t.at(4, N - 1))]!.wrecked, 2 * HOUR);
    expect(outsiders(board(t))).toEqual([]);
  });
});

describe('a module over the only door', () => {
  /** The plan of a module below, over the door of the base, with everything it costs. */
  const planned = (seed = 1): Bench => {
    const t = bench(seed, { start: HOUSE, ...BARE });
    expect(moduleProblem(board(t), t.at(0, N))).toBe(null);
    t.step({ type: 'module.place', tile: t.at(0, N) });
    return t;
  };
  const pay = (t: Bench): void => {
    const j = t.b.jobs.find((x) => x.layer === 'deck')!;
    for (const o of t.b.otters) free(t, o);
    j.got = { ...j.cost };
    for (const [item, n] of Object.entries(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + n;
  };
  const doorsOut = (t: Bench): number[] =>
    Object.keys(base(t)).map(Number).filter((k) => base(t)[String(k)]!.door && [1, -1, width(t), -width(t)].some((by) => !onDeck(t.b, width(t), k + by)));

  it('brings a door of its own, in the middle of its outer side', () => {
    const t = planned();
    pay(t);
    t.until(() => t.b.joined.length === 1, 12 * HOUR);
    expect(doorsOut(t)).toEqual([t.at(Math.floor(N / 2), 2 * N - 1)]);
  });

  it('brings none where another way out is left', () => {
    const t = bench(1, { start: { ...HOUSE, doors: [...HOUSE.doors, { def: 'door', x: 4, y: 0 }] }, ...BARE });
    t.step({ type: 'module.place', tile: t.at(0, N) });
    pay(t);
    t.until(() => t.b.joined.length === 1, 12 * HOUR);
    expect(doorsOut(t)).toEqual([t.at(4, 0)]);
  });

  it('lets one that is outside meanwhile come home, and the machine leave', () => {
    const t = planned();
    pay(t);
    t.until(() => t.b.jobs.some((j) => j.layer === 'deck' && j.otter >= 0 && j.done > 0.9 * j.needed), 12 * HOUR);
    const job = t.b.jobs.find((j) => j.layer === 'deck')!;
    const i = t.b.otters.findIndex((o) => o.id !== job.otter);
    free(t, t.b.otters[i]!);
    stand(t, i, 4, 2 * N + 4);
    job.done = job.needed - 1;
    t.until(() => t.b.joined.length === 1, HOUR);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', HOUR);
    expect(outsiders(board(t))).toEqual([]);
  });
});
