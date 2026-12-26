/** Racks for crops take the place of each other, and a crop that is not ripe is worth something [director 2026-12-26]. */
import { describe, expect, it } from 'vitest';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import { battleConfig, COLUMNS, type Column, type StartDef } from '../../config';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { cropGives, newCrop } from './crops';
import { checkBattle } from './invariants';
import { demolishGives, jobWaits } from './jobs';
import { cropProblem } from './placement';
import { bench, BARE, eventsOf, give, giving, have, HOUSE, setAll, setCrop, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const CROPS = Object.entries(D.crops);
const MUSHROOM = D.crops.mushroom!;
const POTATO = D.crops.potato!;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** A house in the light era with room on the floor, whose crew does only this. */
function house(columns: Column[], goods: Record<string, number> = {}): Bench {
  const start: StartDef = { ...HOUSE, hour: B.time.workFrom, crops: [], goods, targets: {}, research: ['growLights'], objects: HOUSE.objects.filter((o) => !['freezerRack', 'stove', 'firingStep'].includes(o.def)) };
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, growth: giving(B.growth.tiers[0]!.output), start });
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = columns.includes(c) ? 'first' : 'never';
  return t;
}
const crop = (t: Bench, tile: number) => t.b.crops[String(tile)]!;
const grow = (t: Bench, tile: number, def: string, hours: number): void => {
  setCrop(t, tile, def);
  Object.assign(crop(t, tile), { sown: true, grown: hours, peak: hours });
};
const mark = (tile: number, def: string): GameCommand => ({ type: 'crop.mark', tiles: [tile], def });
const harvest = (tiles: number[], on = true): GameCommand => ({ type: 'crop.harvest', tiles, on });
const after = (def: string, grown: number): number => cropGives(B, { ...newCrop(def), sown: true, grown });
/** The first whole hour at which a crop gives so many pieces. */
const hourOf = (def: string, pieces: number): number => Array.from({ length: D.crops[def]!.hours + 1 }, (_, h) => h).find((h) => after(def, h) >= pieces)!;

describe('what a crop gives', () => {
  it('half of what is grown before it is ripe, in whole pieces, pinned here and nowhere else', () => {
    expect(D.unripeShare).toBe(0.5);
    expect([after('mushroom', 23), hourOf('mushroom', 1), hourOf('mushroom', 2), after('mushroom', 71.99), after('mushroom', 72)]).toEqual([0, 24, 48, 2, 6]);
    expect([after('potato', 38), hourOf('potato', 1), hourOf('potato', 2), after('potato', 95.99), after('potato', 96)]).toEqual([0, 39, 77, 2, 5]);
  });

  it.each(CROPS)('a %s that is harvested early never yields more an hour than one that is left to ripen', (def, { hours, yield: all }) => {
    for (let tenth = 1; tenth <= hours * 10; tenth++) {
      const h = tenth / 10;
      expect([h, after(def, h) / h <= all / hours + 1e-9]).toEqual([h, true]);
    }
  });

  it('a withered one by what is left of it, and one that is not sown nothing', () => {
    expect(cropGives(B, { ...newCrop('potato'), sown: true, grown: hourOf('potato', 1), peak: POTATO.hours })).toBe(1);
    expect(cropGives(B, newCrop('potato'))).toBe(0);
  });
});

describe('a rack for another crop', () => {
  const at = (t: Bench): number => t.at(1, 5);

  it('takes the place of the old one without another order: that is taken down, gives its share and what grew on it', () => {
    const t = house(['construction', 'hauling'], { stone: 40, steel: 40 });
    const hours = hourOf('mushroom', 2);
    grow(t, at(t), 'mushroom', hours);
    expect(cropProblem(board(t), 'potato', at(t))).toBeNull();
    expect(t.reason(mark(at(t), 'mushroom'))).toBe('unchanged');
    const gives = demolishGives(board(t), at(t));
    expect(gives).toEqual({ stone: Math.floor(MUSHROOM.cost.stone! * B.work.demolishRefund), mushroom: 2 });
    const made = t.b.made.mushroom ?? 0;
    t.step(mark(at(t), 'potato'));
    expect(t.b.jobs.map((j) => [j.kind, j.def, j.cost])).toEqual([['build', 'potato', POTATO.cost]]);
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    expect(crop(t, at(t))).toMatchObject({ def: 'potato', sown: false, grown: 0 });
    expect([have(t, 'stone'), have(t, 'steel'), have(t, 'mushroom')]).toEqual([40 - POTATO.cost.stone! + gives.stone!, 40 - POTATO.cost.steel!, 2]);
    expect((t.b.made.mushroom ?? 0) - made).toBe(2);
    expect(t.b.stock[String(at(t))]).toBeUndefined();
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  it('the old one grows, and is sown and harvested, until everything is aboard', () => {
    const t = house(['construction', 'hauling', 'growing'], { stone: 40 });
    grow(t, at(t), 'mushroom', MUSHROOM.hours - 1);
    t.step(mark(at(t), 'potato'));
    t.until(() => have(t, 'mushroom') === MUSHROOM.yield && crop(t, at(t)).sown, 4 * HOUR);
    expect(crop(t, at(t)).def).toBe('mushroom');
    const [job] = t.b.jobs;
    expect([job!.done, jobWaits(board(t), job!, t.world.clock)]).toEqual([0, 'noGoods']);
    give(t, { tile: t.at(6, 6) }, 'steel', POTATO.cost.steel!);
    t.until(() => crop(t, at(t)).def === 'potato', 3 * HOUR);
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  it('nothing is given up in a raid', () => {
    const t = house(['construction', 'hauling'], { stone: 40, steel: 40 });
    grow(t, at(t), 'mushroom', 30);
    t.step(mark(at(t), 'potato'));
    stageRaid(t, [[60, 60]], 1e6);
    t.run(HOUR);
    expect(t.b.raid).not.toBeNull();
    expect([crop(t, at(t)).def, t.b.jobs[0]!.done, jobWaits(board(t), t.b.jobs[0]!, t.world.clock)]).toEqual(['mushroom', 0, 'raid']);
  });

  it('called off, or ordered back to the crop that stands, costs and gives nothing', () => {
    const t = house([], { stone: 40, steel: 40 });
    grow(t, at(t), 'mushroom', 50);
    t.step(mark(at(t), 'potato'));
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    t.step(mark(at(t), 'potato'));
    t.step(mark(at(t), 'mushroom'));
    expect(t.b.jobs).toEqual([]);
    expect(crop(t, at(t))).toMatchObject({ def: 'mushroom', sown: true });
    expect([have(t, 'stone'), have(t, 'steel'), have(t, 'mushroom')]).toEqual([40, 40, 0]);
    // Undo brings the plan back.
    t.step({ type: 'order.undo' });
    expect(t.b.jobs.map((j) => j.def)).toEqual(['potato']);
  });

  it('only racks for crops do so: anything else is refused by name', () => {
    const t = house([]);
    setCrop(t, at(t), 'mushroom');
    expect(t.reason({ type: 'build.place', def: 'bed', tile: at(t), turned: false })).toBe('stands:mushroom');
    const bed = t.b.objects.find((o) => o.def === 'bed')!;
    expect(t.reason(mark(bed.tile, 'potato'))).toBe('stands:bed');
  });

  it('one that is ordered down already is waited for as before', () => {
    const t = house(['construction', 'hauling'], { stone: 40, steel: 40 });
    grow(t, at(t), 'mushroom', MUSHROOM.hours);
    t.step({ type: 'demolish.order', tile: at(t) });
    t.step(mark(at(t), 'potato'));
    expect(t.b.jobs.map((j) => j.kind)).toEqual(['demolish', 'build']);
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    expect([crop(t, at(t)).def, have(t, 'mushroom')]).toEqual(['potato', MUSHROOM.yield]);
  });
});

describe('taking a rack down', () => {
  it.each([['ripe', MUSHROOM.hours, MUSHROOM.yield], ['half grown', hourOf('mushroom', 1), 1], ['just sown', 1, 0]] as const)('gives what has grown on it: %s', (_, hours, pieces) => {
    const t = house(['construction']);
    grow(t, t.at(1, 5), 'mushroom', hours);
    t.step({ type: 'demolish.order', tile: t.at(1, 5) });
    t.until(() => t.b.jobs.length === 0, HOUR);
    expect([crop(t, t.at(1, 5)), have(t, 'mushroom')]).toEqual([undefined, pieces]);
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });
});

describe('harvesting by force', () => {
  const at = (t: Bench): number => t.at(1, 5);

  it('takes the time of a harvest, gives what there is, and the rack is sown again', () => {
    const t = house(['growing']);
    grow(t, at(t), 'mushroom', hourOf('mushroom', 2));
    t.run(10);
    expect(t.b.otters.every((o) => o.plot < 0)).toBe(true);
    t.step(harvest([at(t)]));
    t.until(() => crop(t, at(t)).work > 0, HOUR);
    const from = t.world.clock.tick;
    const events = t.until(() => have(t, 'mushroom') > 0, HOUR);
    expect(t.world.clock.tick - from).toBeLessThanOrEqual(MUSHROOM.harvestSeconds * battleConfig.tickRate * 2);
    expect([have(t, 'mushroom'), eventsOf(events, 'crop.done').map((e) => e.harvested), crop(t, at(t)).now]).toEqual([2, [true], undefined]);
    t.until(() => crop(t, at(t)).sown, HOUR);
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  /** A crew that has other work marked higher and is at it: stone to be carried into a rack, tile after tile. */
  const busy = (): Bench => {
    const t = house(['hauling', 'mining', 'crafting', 'construction'], { stone: 200, steel: 40 });
    for (const o of t.b.otters) o.marks.growing = 'helping';
    for (let x = 2; x < 6; x++) t.step({ type: 'build.place', def: 'materialRack', tile: t.at(x, 6), turned: false });
    grow(t, at(t), 'mushroom', hourOf('mushroom', 2));
    t.until(() => t.b.otters.every((o) => o.job >= 0 || o.haul !== null), HOUR);
    return t;
  };

  it('goes before other work, also of one that is at it already', () => {
    const t = busy();
    t.step(harvest([at(t)]));
    // As soon as the load in its paws is down; the other two go on.
    t.until(() => t.b.otters.some((o) => o.plot === at(t)), HOUR / 4);
    expect(t.b.otters.filter((o) => o.plot >= 0)).toHaveLength(1);
    t.until(() => have(t, 'mushroom') === 2, HOUR);
    expect([t.b.jobs.length > 0, crop(t, at(t)).now]).toEqual([true, undefined]);
    // Sowing it again is ordinary work, and waits for its turn.
    expect(t.b.otters.every((o) => o.plot < 0)).toBe(true);
  });

  it('never goes before needs, a fight or an order by hand, and only to those who grow', () => {
    const idle = (set: (t: Bench) => void): boolean => {
      const t = busy();
      set(t);
      t.step(harvest([at(t)]));
      let came = false;
      for (let i = 0; i < HOUR / 4; i++) {
        t.step();
        came ||= t.b.otters.some((o) => o.plot >= 0);
      }
      return !came;
    };
    expect(idle(() => undefined)).toBe(false);
    expect(idle((t) => t.b.otters.forEach((o) => (o.marks.growing = 'never')))).toBe(true);
    expect(idle((t) => t.b.otters.forEach((o) => Object.assign(o, { rest: 0 })))).toBe(true);
    expect(idle((t) => t.step({ type: 'debug.raid', count: 3 }, { type: 'lever.set', down: true }))).toBe(true);
    expect(idle((t) => t.b.otters.forEach((o, i) => t.step({ type: 'otter.do', otter: o.id, tile: t.at(2 + i, 6) })))).toBe(true);
  });

  it('is taken back, and whoever is at it stops', () => {
    const t = house(['growing']);
    grow(t, at(t), 'mushroom', hourOf('mushroom', 2));
    t.step(harvest([at(t)]));
    t.until(() => crop(t, at(t)).work > 0, HOUR);
    t.step(harvest([at(t)], false));
    expect(crop(t, at(t))).toMatchObject({ work: 0, sown: true });
    expect([t.b.otters.every((o) => o.plot < 0), have(t, 'mushroom')]).toEqual([true, 0]);
    expect(t.reason(harvest([at(t)], false))).toBe('unchanged');
  });

  it('also takes a ripe one that waits because there is enough', () => {
    const t = house(['growing']);
    t.step({ type: 'crop.limit', def: 'mushroom', amount: 0 });
    grow(t, at(t), 'mushroom', MUSHROOM.hours);
    t.run(HOUR / 2);
    expect(have(t, 'mushroom')).toBe(0);
    t.step(harvest([at(t)]));
    t.until(() => have(t, 'mushroom') === MUSHROOM.yield, HOUR);
  });

  it('several at once: all that give something', () => {
    const t = house([]);
    const [a, b, c] = [t.at(1, 5), t.at(2, 5), t.at(2, 4)];
    grow(t, a, 'mushroom', 1);
    grow(t, b, 'mushroom', MUSHROOM.hours - 1);
    setCrop(t, c, 'mushroom');
    expect([t.reason(harvest([a, c])), t.reason(harvest([b, t.at(6, 6)]))]).toEqual(['tooSoon', 'empty']);
    t.step(harvest([a, b, c]));
    expect([a, b, c].map((x) => crop(t, x).now)).toEqual([undefined, true, undefined]);
    t.step({ type: 'demolish.order', tile: b });
    t.step(harvest([b], false));
    expect(t.reason(harvest([b]))).toBe('jobHere');
  });

  it('is over when a crop withers until there is nothing left to take', () => {
    const t = house([]);
    grow(t, at(t), 'potato', hourOf('potato', 1));
    t.step({ type: 'crop.power', tiles: [at(t)], on: false });
    t.step(harvest([at(t)]));
    t.run(3 * HOUR);
    expect(crop(t, at(t)).now).toBeUndefined();
    expect(checkBattle(t.world, t.config)).toEqual([]);
  });

  it('goes on the same after a save', () => {
    const t = house(['growing', 'construction', 'hauling'], { stone: 40, steel: 40 });
    grow(t, at(t), 'mushroom', 60);
    grow(t, t.at(2, 5), 'mushroom', 50);
    t.step(harvest([at(t)]), mark(t.at(2, 5), 'potato'));
    t.run(20);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    expect((copy.state as typeof t.world.state).battle!.crops[String(at(t))]!.now).toBe(true);
    for (let i = 0; i < 2 * HOUR; i++) {
      t.sim.step(t.world, []);
      t.sim.step(copy as typeof t.world, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
    expect([have(t, 'mushroom') > 0, crop(t, t.at(2, 5)).def]).toEqual([true, 'potato']);
  });
});
