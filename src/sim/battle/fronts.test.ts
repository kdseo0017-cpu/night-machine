/** Machines have a front: one tile before them where an otter stands to work (docs/DECISIONS.md, addendum 34). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import type { StartDef } from '../../config';
import { readBattle } from './battle';
import { footprint, frontOf, objectDef } from './derive';
import { deviceStatus } from './devices';
import { errandProblem } from './errands';
import { servedFrom, swapSpots } from './placement';
import { BARE, HOUSE, bench, give, objectOf, putObject, type Bench } from './testHelpers';
import { waitsFor } from './waiting';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const MACHINES = ['workbench', 'researchBench', 'stove', 'smelter', 'refinery'];
const TURNS = [[false, false], [true, false], [false, true], [true, true]] as const;

/** Nothing aboard but the heart, the combat rack and a bed. */
const empty = (over: Partial<StartDef> = {}): Bench =>
  bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, objects: HOUSE.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def)), ...over } });
const place = (t: Bench, def: string, x: number, y: number, turned = false, flipped = false) => ({ type: 'build.place', def, tile: t.at(x, y), turned, flipped }) as const;
const supply = (t: Bench): void => (give(t, { tile: t.at(1, 6) }, 'stone', 40), give(t, { tile: t.at(2, 6) }, 'steel', 40));
const front = (t: Bench, id: number): number => {
  const o = t.b.objects.find((x) => x.id === id)!;
  return frontOf(objectDef(t.config.battle, o), o, t.world.state.map.width)!.tile;
};

describe('the front of a machine', () => {
  it('machines have one, and nothing else does; it lies beside them and turns with them through all four sides', () => {
    expect(Object.keys(B.objects).filter((id) => B.objects[id]!.front).sort()).toEqual([...MACHINES].sort());
    const width = 100;
    const tile = 50 * width + 50;
    for (const id of MACHINES) {
      const def = B.objects[id]!;
      const sides = TURNS.map(([turned, flipped]) => {
        const f = frontOf(def, { tile, turned, flipped }, width)!;
        const own = footprint(def, tile, turned, width);
        expect(own).not.toContain(f.tile);
        // One step back from it is the machine.
        expect(own).toContain(f.tile - f.dy * width - f.dx);
        return [f.dx, f.dy];
      });
      // Clockwise, a quarter each time.
      for (const [i, [dx, dy]] of sides.entries()) expect(sides[(i + 1) % 4]!.map((x) => x + 0)).toEqual([-dy! + 0, dx! + 0]);
    }
  });

  it('is where its otter stands, whatever other side is nearer', () => {
    for (const [turned, flipped] of TURNS) {
      const t = empty();
      const id = putObject(t, 'smelter', turned ? 5 : 6, turned ? 6 : 5, turned, flipped);
      give(t, { object: id }, 'ore', 20);
      t.until(() => t.b.otters.some((o) => o.device === id && o.since >= 0 && o.cost === 0), 2 * HOUR);
      const worker = t.b.otters.find((o) => o.device === id)!;
      expect(worker.y * t.world.state.map.width + worker.x).toBe(front(t, id));
      t.until(() => (t.b.made.steel ?? 0) > 0, 2 * HOUR);
    }
  });

  it('nothing is built, planned or moved on it, and a machine needs it free; two never share one', () => {
    const t = empty();
    const id = putObject(t, 'workbench', 5, 6);
    const [x, y] = [6, 7];
    expect(front(t, id)).toBe(t.at(x, y));
    for (const def of ['wall', 'door', 'materialRack', 'firingStep', 'fuelTank']) expect([def, t.reason(place(t, def, x, y))]).toEqual([def, 'front']);
    expect(t.reason({ type: 'crop.mark', tiles: [t.at(x, y)], def: 'mushroom', more: false })).toBe('front');
    // Before a wall of the hull, and before another thing.
    expect(t.reason(place(t, 'researchBench', 5, 1, false, true))).toBe('front');
    expect(t.reason(place(t, 'stove', 7, 5, false, true))).toBe('front');
    // Where the other machine has its own.
    expect(t.reason(place(t, 'stove', 7, 6, false, true))).toBe('front');
    // A plan holds its place as well, and is refused where another machine has its own.
    t.step(place(t, 'stove', 6, 1));
    expect(t.reason(place(t, 'materialRack', 7, 1))).toBe('front');
    // Goods may lie there, and otters walk over it.
    give(t, { tile: t.at(x, y) }, 'stone', 5);
    t.run(10);
  });

  it('turning a machine on its place is moving it, and what is planned before its old front waits until it has turned', () => {
    const t = empty();
    const id = putObject(t, 'stove', 6, 5);
    expect(front(t, id)).toBe(t.at(7, 5));
    t.step({ type: 'object.move', object: id, tile: t.at(6, 5), turned: false, flipped: true });
    expect(t.reason(place(t, 'materialRack', 5, 6))).toBe('front');
    t.step(place(t, 'materialRack', 7, 5));
    const [turn, rack] = t.b.jobs;
    expect(waitsFor(readBattle(t.sim, t.world)!, rack!)).toEqual([turn]);
    supply(t);
    t.until(() => t.b.jobs.length === 0, 6 * HOUR);
    expect([front(t, id), t.reason(place(t, 'materialRack', 5, 6))]).toEqual([t.at(5, 6), 'front']);
  });

  it('what stands on it is not built over; a machine is refused there until that is ordered away, and then waits for it', () => {
    const t = empty();
    const rack = putObject(t, 'materialRack', 7, 5);
    const stove = place(t, 'stove', 6, 5);
    expect(t.reason(stove)).toBe('front');
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'object.move', object: rack, tile: t.at(6, 1), turned: false });
    t.step(stove);
    const [away, plan] = t.b.jobs;
    expect(waitsFor(readBattle(t.sim, t.world)!, plan!)).toEqual([away]);
    // Without the first the second cannot be.
    t.step({ type: 'job.cancel', job: away!.id });
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'demolish.order', tile: t.at(7, 5) });
    t.step(stove);
    supply(t);
    t.until(() => t.b.jobs.length === 0, 6 * HOUR);
    expect(t.b.objects.filter((o) => ['stove', 'materialRack'].includes(o.def)).map((o) => [o.def, o.tile])).toEqual([['stove', t.at(6, 5)]]);
    // On its own tiles it does take the place of what stands there.
    const u = empty();
    putObject(u, 'materialRack', 7, 5);
    u.step(place(u, 'stove', 7, 5, false, true));
    expect(u.b.jobs.map((j) => [j.kind, j.def])).toEqual([['demolish', 'materialRack'], ['build', 'stove']]);
  });

  it('a machine whose front nobody gets to says that there is no way', () => {
    const t = empty();
    const id = putObject(t, 'smelter', 6, 5);
    give(t, { object: id }, 'ore', 20);
    const status = (): string => deviceStatus(readBattle(t.sim, t.world)!, objectOf(t, 'smelter'));
    for (const o of t.b.otters) o.marks.crafting = 'helping';
    expect(status()).toBe('noOtter');
    const lying = t.b.otters[0]!;
    Object.assign(lying, { x: front(t, id) % t.world.state.map.width, y: Math.floor(front(t, id) / t.world.state.map.width), hp: 0, down: true });
    expect(status()).toBe('noWay');
    Object.assign(lying, { down: false, hp: B.otter.hp });
    expect(errandProblem(readBattle(t.sim, t.world)!, t.b.otters[1]!.id, objectOf(t, 'smelter').tile)).toBe(null);
  });

  it('goods come and go from any side', () => {
    const t = empty();
    const id = putObject(t, 'smelter', 6, 5);
    for (const o of t.b.otters) o.marks.crafting = 'never';
    give(t, { object: id }, 'steel', 20);
    // Somebody lies before it, and the steel is fetched all the same.
    const lying = t.b.otters[2]!;
    const { width } = t.world.state.map;
    Object.assign(lying, { x: front(t, id) % width, y: Math.floor(front(t, id) / width), hp: 0, down: true });
    putObject(t, 'materialRack', 2, 5);
    t.until(() => (t.b.stock[String(t.at(2, 5))]?.steel ?? 0) > 0, 3 * HOUR);
  });

  it('the combat rack has none: all eight places along its long sides serve', () => {
    const t = empty();
    const rack = objectOf(t, 'gearRack');
    expect(B.objects.gearRack!.front).toBe(null);
    expect(servedFrom(readBattle(t.sim, t.world)!, rack)).toEqual(swapSpots(readBattle(t.sim, t.world)!, rack));
    expect(new Set(servedFrom(readBattle(t.sim, t.world)!, rack)).size).toBe(8);
    // Some of them may be built on.
    expect(t.reason(place(t, 'materialRack', 1, 6))).toBe(null);
  });
});
