/** What a growing base meets: walls that are taken down, and the research room (docs/DECISIONS.md, 2026-12-24, addenda 24, 25 and 30). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../../config';
import { readBattle, type Board } from './battle';
import { roomAt } from './derive';
import { demolishGives } from './jobs';
import { BARE, bench, have, HOUSE, NO_RACKS, objectOf, putBuilding, putObject, setAll, setCrop, type Bench } from './testHelpers';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

describe('taking walls and doors down', () => {
  it('gives all steel and no stone, and what is no wall or door gives half, pinned here and nowhere else', () => {
    for (const s of B.walls.steps) for (const def of [s.wall, s.door]) expect(B.structures[def]!.back).toEqual({ stone: 0, steel: 1 });
    const t = bench(1, NO_RACKS);
    putBuilding(t, 'wall', 2, 6);
    putBuilding(t, 'door', 3, 6);
    const rack = putObject(t, 'materialRack', 5, 6);
    expect(rack).toBeGreaterThan(0);
    const g = board(t);
    expect(demolishGives(g, t.at(2, 6))).toEqual({});
    expect(demolishGives(g, t.at(3, 6))).toEqual({ steel: B.structures.door!.cost.steel });
    const half = Object.fromEntries(Object.entries(B.objects.materialRack!.cost).map(([item, n]) => [item, Math.floor(n * B.work.demolishRefund)]).filter(([, n]) => (n as number) > 0));
    expect(demolishGives(g, t.at(5, 6))).toEqual(half);
  });

  it('of a wreck gives no stone, and a quarter of the steel, rounded down', () => {
    const t = bench(1, NO_RACKS);
    putBuilding(t, 'wall', 2, 6);
    putBuilding(t, 'door', 3, 6);
    t.step({ type: 'debug.wreck', tile: t.at(2, 6) }, { type: 'debug.wreck', tile: t.at(3, 6) });
    const g = board(t);
    expect(demolishGives(g, t.at(2, 6))).toEqual({});
    const steel = Math.floor((B.structures.door!.cost.steel ?? 0) * B.work.rubbleRefund);
    expect(demolishGives(g, t.at(3, 6))).toEqual(steel > 0 ? { steel } : {});
  });

  it('puts down what was said, and nothing more', () => {
    const t = bench(1, NO_RACKS);
    putBuilding(t, 'wall', 2, 6);
    putBuilding(t, 'door', 3, 6);
    const before = { steel: have(t, 'steel'), stone: have(t, 'stone') };
    t.step({ type: 'demolish.order', tile: t.at(2, 6) }, { type: 'demolish.order', tile: t.at(3, 6), more: true });
    t.until(() => t.b.jobs.length === 0, 8 * HOUR);
    expect(have(t, 'steel') - before.steel).toBe(B.structures.door!.cost.steel);
    expect(have(t, 'stone')).toBe(before.stone);
  });

  it('several in one stroke are undone together', () => {
    const t = bench(1, NO_RACKS);
    for (const x of [1, 2, 3]) putBuilding(t, 'wall', x, 6);
    t.step({ type: 'demolish.order', tile: t.at(1, 6) });
    t.step({ type: 'demolish.order', tile: t.at(2, 6), more: true });
    t.step({ type: 'demolish.order', tile: t.at(3, 6), more: true });
    expect(t.b.jobs.length).toBe(3);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
  });
});

describe('the research room', () => {
  /** The lower left corner of the house behind walls and a door, with a bench in it. */
  function walled(closed = true): Bench {
    const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, crops: [], hour: B.time.workFrom, goods: {}, research: [], objects: HOUSE.objects.filter((o) => ['heart', 'bed', 'rig', 'fuelTank'].includes(o.def)) } });
    setAll(t, { hunger: 100, rest: 100 });
    t.b.otters.forEach((o, i) => { for (const c of COLUMNS) o.marks[c] = c === 'research' && i === 0 ? 'first' : 'never'; });
    if (closed) for (const [def, x, y] of [['door', 1, 5], ['wall', 2, 5], ['wall', 3, 6], ['wall', 3, 7]] as const) putBuilding(t, def, x, y);
    putObject(t, 'researchBench', 1, 7);
    t.step({ type: 'research.choose', project: 'generator2' });
    return t;
  }
  const use = (t: Bench): string | undefined => roomAt(board(t).d, t.at(1, 7))?.use;
  /** Work done in an hour by one that sits there already. */
  const pace = (t: Bench): number => {
    t.until(() => (t.b.research.progress.generator2 ?? 0) > 0, 2 * HOUR);
    const from = t.b.research.progress.generator2!;
    t.run(HOUR);
    return t.b.research.progress.generator2! - from;
  };

  it('makes research faster by its share, at every bench in it', () => {
    const { workFactor } = B.day.rooms.research!;
    expect(workFactor).toBe(1.25);
    const [plain, inside] = [walled(false), walled()];
    expect([use(plain), use(inside)]).not.toEqual(['research', 'research']);
    expect(use(inside)).toBe('research');
    expect(pace(inside) / pace(plain)).toBeCloseTo(workFactor, 1);
  });

  it('gives the share to a second bench in it as well', () => {
    const { workFactor } = B.day.rooms.research!;
    const both = [false, true].map((closed) => {
      // Around the corner of the generator: a bench at each end, and a way to both from the door.
      const t = walled(false);
      t.b.objects = t.b.objects.filter((o) => o.def !== 'researchBench');
      t.b.objectsRev++;
      if (closed) for (const [def, x, y] of [['wall', 1, 5], ['door', 2, 5], ['wall', 3, 6], ['wall', 4, 6], ['wall', 5, 6], ['wall', 6, 5], ['wall', 7, 5]] as const) putBuilding(t, def, x, y);
      t.b.objects.find((o) => o.def === 'fuelTank')!.tile = t.at(6, 3);
      putObject(t, 'researchBench', 1, 6, true, true);
      putObject(t, 'researchBench', 7, 6, true);
      t.sim.dropDerived(t.world);
      t.b.otters[1]!.marks.research = 'first';
      expect(use(t) === 'research').toBe(closed);
      const seats = (): number => new Set(t.b.otters.map((o) => o.device).filter((id) => id >= 0)).size;
      t.until(() => seats() === 2, 2 * HOUR);
      return pace(t);
    });
    expect(both[1]! / both[0]!).toBeCloseTo(workFactor, 1);
  });

  it('racks do not spoil it, anything else does', () => {
    const t = walled();
    putObject(t, 'materialRack', 2, 6);
    t.sim.dropDerived(t.world);
    expect(use(t)).toBe('research');
    const stove = walled();
    putObject(stove, 'stove', 1, 6, true);
    stove.sim.dropDerived(stove.world);
    expect(use(stove)).toBe('');
    const b = walled();
    b.b.objects = b.b.objects.filter((o) => o.def !== 'researchBench');
    b.b.objectsRev++;
    putObject(b, 'bed', 1, 7);
    b.sim.dropDerived(b.world);
    expect(use(b)).toBe('bedroom');
    const c = walled();
    setCrop(c, c.at(2, 6), 'mushroom');
    c.step();
    expect(use(c)).toBe('');
  });

  it('is none any more from the moment a wall falls', () => {
    const t = walled();
    t.until(() => (t.b.research.progress.generator2 ?? 0) > 0, 2 * HOUR);
    const step = (): number => {
      const from = t.b.research.progress.generator2!;
      t.step();
      return t.b.research.progress.generator2! - from;
    };
    const inside = step();
    t.step({ type: 'debug.wreck', tile: t.at(3, 6) });
    expect(use(t)).not.toBe('research');
    expect(step()).toBeCloseTo(inside / B.day.rooms.research!.workFactor);
    expect(objectOf(t, 'researchBench')).toBeDefined();
  });
});
