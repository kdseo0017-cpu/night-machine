/** Goods that lie where something is to be built are carried away first [director 2026-12-26]: docs/design/work-goods-building.md, 8.24. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import type { GameCommand } from '../types';
import { readBattle, type Battle, type Board } from './battle';
import { littered } from './clearing';
import { newCrop } from './crops';
import { errandProblem } from './errands';
import { amountOf, change, room, putDown, tileVolume, volumeOf } from './goods';
import { checkBattle } from './invariants';
import { jobWaits } from './jobs';
import { fronts, jobTiles } from './placement';
import { BARE, HOUSE, bench, free, give, have, objectOf, putObject, setCrop, type Bench } from './testHelpers';
import type { Goods, Job } from './types';

const B = battleConfig.battle;
const FLOOR = B.goods.floorVolume;
const RACK = B.objects.materialRack!.rackVolume;
/** A closed module with a generator, a combat rack, a bed and plenty of floor, in the working day. */
const EMPTY: StartDef = { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, objects: HOUSE.objects.filter((o) => ['heart', 'gearRack', 'bed'].includes(o.def)) };
const start = (): Bench => bench(1, { ...BARE, start: EMPTY, era: { ...B.era, on: false } });
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const place = (def: string, tile: number, turned = false): GameCommand => (def in B.day.crops ? { type: 'crop.mark', tiles: [tile], def } : { type: 'build.place', def, tile, turned });
const plan = (t: Bench): Job => t.b.jobs[0]!;
const lies = (t: Bench, tile: number): Goods => t.b.stock[String(tile)] ?? {};
const reasonOf = (t: Bench): string | null => jobWaits(board(t), plan(t), t.world.clock);
const LONG = 400;
/** Plays until nothing is planned any more. Nobody works on a plan while something lies there, but for `stays`. */
const built = (t: Bench, stays = false): void => {
  t.until(() => {
    for (const j of t.b.jobs) if (!stays && j.done > 0) expect([j.def, littered(board(t), j)]).toEqual([j.def, []]);
    return t.b.jobs.length === 0;
  }, t.seconds(LONG));
};
/** What the thing costs lies in its own corner. */
const pay = (t: Bench, def: string): void => {
  const cost = B.objects[def]?.cost ?? B.structures[def]?.cost ?? B.day.crops[def]!.cost;
  let x = 1;
  for (const item of Object.keys(cost)) for (let n = cost[item]!; n > 0; n -= FLOOR) give(t, { tile: t.at(x++, 6) }, item, Math.min(n, FLOOR));
};
/** All that the plan takes is there already. */
const hand = (t: Bench): void => {
  Object.assign(plan(t).got, plan(t).cost);
  for (const item of Object.keys(plan(t).cost)) change(t.b.made, item, plan(t).cost[item]!);
};
/** The generator takes no more fuel. */
const fuel = (t: Bench): void => {
  const heart = objectOf(t, 'heart');
  const more = B.fuel.capacity - (heart.holds.shale ?? 0);
  change(heart.holds, 'shale', more);
  change(t.b.made, 'shale', more);
};
/** Every free tile of the floor is full of steel, but for these. */
const fill = (t: Bench, except: readonly number[] = []): void => {
  const g = board(t);
  for (let tile = 0; tile < g.d.deck.length; tile++) {
    if (except.includes(tile) || g.d.objectOn[tile] !== -1) continue;
    const n = room(g, { at: 'tile', id: tile }, 'steel');
    if (n > 0) give(t, { tile }, 'steel', n);
  }
};

describe('goods where something is to be built', () => {
  it('are carried away before the building begins, whatever is built, and nothing of them is lost', () => {
    for (const def of ['mushroom', 'firingStep', 'wall', 'door', 'materialRack', 'freezerRack', 'bed', 'workbench', 'fuelTank']) {
      const t = start();
      const tile = def === 'firingStep' ? t.at(4, 1) : t.at(5, 6);
      const item = def === 'fuelTank' ? 'component' : 'shale';
      pay(t, def);
      const before = have(t, item);
      give(t, { tile }, item, 7);
      t.step(place(def, tile));
      expect(plan(t).def).toBe(def);
      // They are seen as they are until somebody carries them.
      expect(lies(t, tile)[item]).toBe(7);
      const [cost, tiles] = [plan(t).cost[item] ?? 0, jobTiles(board(t), plan(t))];
      built(t);
      for (const x of tiles) expect([def, lies(t, x)]).toEqual([def, {}]);
      const burnt = item === B.fuel.item ? (t.b.used[item] ?? 0) : 0;
      expect([def, have(t, item) + burnt]).toEqual([def, before + 7 - cost]);
    }
  });

  it('go to a rack or a tank that has room, else to the nearest free floor: no plan, no front, no door', () => {
    const t = start();
    putObject(t, 'materialRack', 7, 1);
    putObject(t, 'fuelTank', 6, 7);
    fuel(t);
    const tile = t.at(3, 6);
    pay(t, 'wall');
    give(t, { tile }, 'component', 5);
    give(t, { tile }, 'shale', 9);
    t.step(place('wall', tile));
    built(t);
    expect(lies(t, t.at(7, 1)).component).toBe(5);
    expect(objectOf(t, 'fuelTank').holds.shale).toBe(9);

    const u = start();
    // Before the bench nothing is put down, though it is the nearest.
    putObject(u, 'workbench', 1, 4);
    const { width } = u.world.state.map;
    const [front] = fronts(board(u));
    const spot = front! + width;
    for (const [i, item] of ['stone', 'steel'].entries()) give(u, { tile: u.at(6 + i, 1) }, item, FLOOR);
    give(u, { tile: spot }, 'component', 5);
    u.step(place('wall', spot));
    built(u);
    expect(lies(u, front!)).toEqual({});
    const [to] = Object.keys(u.b.stock).filter((k) => amountOf(u.b.stock[k], 'component') > 0).map(Number);
    expect(Math.abs((to! % width) - (spot % width)) + Math.abs(Math.floor(to! / width) - Math.floor(spot / width))).toBeLessThanOrEqual(2);
  });

  it('several kinds under several tiles are carried away one after the other', () => {
    const t = start();
    pay(t, 'bed');
    t.step(place('bed', t.at(6, 5)));
    const tiles = jobTiles(board(t), plan(t));
    expect(tiles.length).toBe(2);
    give(t, { tile: tiles[0]! }, 'shale', 6);
    give(t, { tile: tiles[0]! }, 'component', 3);
    give(t, { tile: tiles[1]! }, 'preservedMeal', 2);
    built(t);
    for (const x of tiles) expect(lies(t, x)).toEqual({});
    expect([have(t, 'shale') >= 6, have(t, 'component'), have(t, 'preservedMeal')]).toEqual([true, 3, 2]);
  });

  it('with full racks they go to the floor', () => {
    const t = start();
    putObject(t, 'materialRack', 7, 1);
    give(t, { tile: t.at(7, 1) }, 'steel', RACK);
    pay(t, 'mushroom');
    give(t, { tile: t.at(4, 6) }, 'component', 8);
    t.step(place('mushroom', t.at(4, 6)));
    built(t);
    expect(volumeOf(B, lies(t, t.at(7, 1)))).toBe(RACK);
    expect(have(t, 'component')).toBe(8);
    expect(lies(t, t.at(4, 6))).toEqual({});
  });

  it('what the building takes itself is used from there and carried nowhere else', () => {
    const t = start();
    const cost = B.day.crops.mushroom!.cost.stone!;
    const tile = t.at(5, 6);
    give(t, { tile: t.at(6, 6) }, 'stone', cost);
    give(t, { tile }, 'stone', cost);
    t.step(place('mushroom', tile));
    const seen = new Set<string>();
    t.until(() => {
      for (const o of t.b.otters) if (o.haul) seen.add(o.haul.to.at);
      return t.b.jobs.length === 0;
    }, t.seconds(LONG));
    expect([...seen]).toEqual(['job']);
    expect([lies(t, t.at(6, 6)).stone, lies(t, tile)]).toEqual([cost, {}]);
  });

  it('with ✕ at hauling whoever builds carries them all the same, and ✕ at building stops that', () => {
    const t = start();
    for (const o of t.b.otters) Object.assign(o.marks, { hauling: 'never' });
    pay(t, 'wall');
    give(t, { tile: t.at(6, 5) }, 'component', 5);
    t.step(place('wall', t.at(6, 5)));
    t.until(() => t.b.otters.some((o) => o.haul?.clears === plan(t).id), t.seconds(LONG));
    const o = t.b.otters.find((x) => x.haul?.clears !== undefined)!;
    t.step({ type: 'otter.mark', otter: o.id, column: 'construction', mark: 'never' });
    expect(o.haul).toBeNull();
    built(t);
  });

  it('sent there by hand, one otter clears the place and builds', () => {
    const t = start();
    pay(t, 'bed');
    t.step(place('bed', t.at(6, 5)));
    give(t, { tile: t.at(6, 5) }, 'shale', 6);
    give(t, { tile: t.at(6, 5) }, 'component', 3);
    const o = t.b.otters[0]!;
    for (const x of t.b.otters) if (x !== o) Object.assign(x.marks, { construction: 'never', hauling: 'never' });
    t.step({ type: 'otter.do', otter: o.id, tile: t.at(6, 5) });
    t.until(() => {
      if (t.b.jobs.length > 0) expect(o.errand).toEqual({ at: 'job', id: plan(t).id });
      return t.b.jobs.length === 0;
    }, t.seconds(LONG));
  });
});

describe('when there is no place for them', () => {
  it('the plan waits and says so, and goes on as soon as there is room', () => {
    const t = start();
    const tile = t.at(6, 5);
    give(t, { tile }, 'component', FLOOR);
    t.step(place('mushroom', tile));
    hand(t);
    fill(t);
    t.run(t.seconds(20));
    expect([reasonOf(t), plan(t).done, lies(t, tile)]).toEqual(['noRoom', 0, { component: FLOOR }]);
    expect(errandProblem(board(t), t.b.otters[0]!.id, tile)).toBe('noRoom');
    putObject(t, 'materialRack', 7, 1);
    t.sim.dropDerived(t.world);
    built(t);
    expect(lies(t, tile)).toEqual({});
  });

  it('a rack that takes them is built all the same, and then they lie in it', () => {
    const t = start();
    const tile = t.at(6, 5);
    t.step(place('materialRack', tile));
    hand(t);
    give(t, { tile }, 'component', FLOOR);
    fill(t);
    built(t, true);
    expect(objectOf(t, 'materialRack').tile).toBe(tile);
    expect(lies(t, tile).component).toBe(FLOOR);
  });

  it('so is a tank on fuel, which is in it afterwards', () => {
    const t = start();
    const tile = t.at(6, 5);
    t.step(place('fuelTank', tile));
    const tiles = jobTiles(board(t), plan(t));
    hand(t);
    fuel(t);
    for (const x of tiles) give(t, { tile: x }, 'shale', FLOOR);
    fill(t);
    built(t, true);
    for (const x of tiles) expect(lies(t, x)).toEqual({});
    expect(objectOf(t, 'fuelTank').holds.shale).toBeGreaterThan(FLOOR);
  });

  it('a rack waits for what it does not take, and for what is too much for it', () => {
    for (const [item, amount] of [['shale', FLOOR], ['component', RACK + 1]] as const) {
      const t = start();
      const tile = t.at(6, 5);
      t.step(place('materialRack', tile));
      hand(t);
      fuel(t);
      give(t, { tile }, item, amount);
      fill(t);
      t.run(t.seconds(10));
      expect([item, reasonOf(t), plan(t).done]).toEqual([item, 'noRoom', 0]);
    }
  });

  it('a rack that is moved onto goods keeps its own and takes them in', () => {
    const t = start();
    const id = putObject(t, 'materialRack', 7, 1);
    give(t, { tile: t.at(7, 1) }, 'component', 10);
    give(t, { tile: t.at(6, 5) }, 'preservedMeal', 3);
    fill(t);
    t.step({ type: 'object.move', object: id, tile: t.at(6, 5), turned: false });
    // Its own room is no way out of the way: what fits there goes there first, and comes along.
    built(t, true);
    expect(lies(t, t.at(6, 5))).toMatchObject({ component: 10, preservedMeal: 3 });
  });
});

describe('halfway', () => {
  const half = (): Bench => {
    const t = start();
    fuel(t);
    pay(t, 'bed');
    t.step(place('bed', t.at(6, 5)));
    give(t, { tile: t.at(6, 5) }, 'shale', 6);
    give(t, { tile: t.at(6, 5) }, 'component', 3);
    t.until(() => t.b.otters.some((o) => o.haul?.clears !== undefined), t.seconds(LONG));
    return t;
  };

  it('a plan that is called off leaves the rest where it lies, and what is in the paws gets to its place', () => {
    for (const carried of [false, true]) {
      const t = half();
      if (carried) t.until(() => t.b.otters.some((o) => o.haul?.clears !== undefined && o.carry), t.seconds(LONG));
      const o = t.b.otters.find((x) => x.haul?.clears !== undefined)!;
      const [items, to] = [{ shale: have(t, 'shale'), component: have(t, 'component') }, o.haul!.to];
      t.step({ type: 'job.cancel', job: plan(t).id });
      expect(o.haul === null).toBe(!carried);
      if (carried) {
        const item = o.carry!.item;
        t.until(() => !o.carry, t.seconds(LONG));
        if (to.at === 'tile') expect(amountOf(lies(t, to.id), item)).toBeGreaterThan(0);
      } else expect(lies(t, t.at(6, 5))).toMatchObject({ shale: 6, component: 3 });
      expect(have(t, 'component')).toBe(items.component);
    }
  });

  it('a saved game goes on like the one it was made from', () => {
    const t = half();
    const other = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(60); i++) {
      t.step();
      t.sim.step(other, []);
    }
    expect(t.b.jobs).toEqual([]);
    expect(hashWorld(other)).toBe(hashWorld(t.world));
  });
});

describe('nothing is ever laid on what is built', () => {
  it('a harvest goes around its rack, not onto it', () => {
    const t = start();
    const tile = t.at(6, 5);
    setCrop(t, tile, 'mushroom');
    expect(tileVolume(board(t), tile)).toBe(0);
    Object.assign(t.b.crops[String(tile)]!, { sown: true, grown: B.day.crops.mushroom!.hours, peak: B.day.crops.mushroom!.hours });
    t.until(() => (t.b.made.mushroom ?? 0) > 0, t.seconds(LONG));
    expect(lies(t, tile)).toEqual({});
    expect(have(t, 'mushroom')).toBeGreaterThan(0);
  });

  it('the checks of every step say so when it happens', () => {
    const t = start();
    const tile = t.at(6, 5);
    give(t, { tile }, 'steel', 3);
    expect(checkBattle(t.world, t.config)).toEqual([]);
    t.b.crops[String(tile)] = newCrop('mushroom');
    expect(checkBattle(t.world, t.config).join()).toContain(`goods lie at ${tile}`);
  });

  it('also when the whole floor is built over: then it falls beside the machine', () => {
    const t = start();
    for (const o of t.b.otters) free(t, o);
    for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) if (board(t).d.objectOn[t.at(x, y)] === -1) setCrop(t, t.at(x, y), 'mushroom');
    const g = board(t) as Battle;
    putDown(g, t.at(6, 5), { steel: 30 });
    const [key] = Object.keys(t.b.stock).filter((k) => amountOf(t.b.stock[k], 'steel') > 0);
    expect([board(t).d.deck[Number(key)], t.b.stock[key!]]).toEqual([0, { steel: 30 }]);
  });
});
