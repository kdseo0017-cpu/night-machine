/** What stays within reach on the road, and who: the deck parted by walls without a door (review of the new start, 2026-12-23). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { hourTicks, skyAt, calendarTick } from './calendar';
import { beyond, fuelRate, readFuel } from './devices';
import { fuelPlan } from './era';
import { foodDays, foodGap } from './food';
import { jobWaits } from './jobs';
import { isOutside } from './outside';
import { DRIVING, BARE, HOLLOW, HOUSE, bench, free, give, have, objectOf, putBuilding, putObject, raised, rolling, setAll, setHour, supplies, type Bench } from './testHelpers';
import type { Job, Otter } from './types';
import { FAR, isCutOff, reachOf } from './ways';

const B = battleConfig.battle;
const S = HOLLOW;
const N = B.deck.size;
const HOUR = hourTicks(battleConfig);
const DARK = B.era.lightDays * B.time.hoursPerDay;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const tileOf = (t: Bench, o: Otter): number => o.y * t.world.state.map.width + o.x;
const cut = (t: Bench, o: Otter): boolean => isCutOff(board(t), tileOf(t, o));
const stand = (t: Bench, i: number, x: number, y: number): void => {
  const o = t.b.otters[i]!;
  free(t, o);
  const [tx, ty] = [t.b.deck.x + x, t.b.deck.y + y];
  Object.assign(o, { x: tx, y: ty, toX: tx, toY: ty });
};

/** The start with the cut closed, by walls alone or with the door in the middle. */
const closed = (door: boolean): Bench => {
  const t = bench(1, { start: S, ...BARE });
  const { base } = t.world.state.map;
  for (let y = 0; y < N; y++) {
    delete base[String(t.at(0, y))];
    putBuilding(t, door && y === 4 ? 'door' : 'wall', 0, y);
  }
  return t;
};

/** Two closed modules, each with a door to the ground and none between them; the generator is in the first. */
const halves = (): Bench => bench(1, { start: { ...HOUSE, modules: [{ x: N, y: 0, closed: true }], objects: HOUSE.objects.filter((o) => o.def !== 'rig'), doors: [{ def: 'door', x: 4, y: N - 1 }, { def: 'door', x: N + 4, y: N - 1 }], crops: [] }, ...BARE });
const parted = (): Bench => {
  const t = halves();
  for (let y = 1; y < N - 1; y++) if (!t.world.state.map.base[String(t.at(N - 1, y))]) putBuilding(t, 'wall', N - 1, y);
  return t;
};

const swap = (t: Bench, def: string, x: number, y: number): void => {
  delete t.world.state.map.base[String(t.at(x, y))];
  putBuilding(t, def, x, y);
};

describe('fuel and food behind a wall', () => {
  it('do not count for the road; with a door in the wall they do', () => {
    for (const door of [false, true]) {
      const t = closed(door);
      give(t, { tile: t.at(-4, 6) }, 'shale', 120);
      const g = board(t);
      const { store, elsewhere } = readFuel(g);
      expect(elsewhere).toBeCloseTo(door ? 120 / fuelRate(g) : 0);
      expect(beyond(g, 'shale')).toEqual(door ? { amount: 0, tile: -1 } : { amount: 120, tile: t.at(-4, 6) });
      // The figure at the top and the call to leave go by it.
      setHour(t, DARK - 3);
      expect(fuelPlan(board(t), skyAt(t.config, calendarTick(t.b, t.world.clock))).have).toBeCloseTo(store + elsewhere);
      // All the meals of the start lie out there.
      expect(foodDays(board(t), true) > 0).toBe(door);
      expect(foodDays(board(t))).toBeGreaterThan(0);
      const { days, missing } = foodGap(board(t), skyAt(t.config, calendarTick(t.b, t.world.clock)));
      if (door) expect(missing).toBeLessThan(days);
      else expect(missing).toBeCloseTo(days);
    }
  });

  it('are asked for the last day and the dark, never for the weeks before it', () => {
    const t = closed(true);
    const asked = (hour: number): number => {
      setHour(t, hour);
      return foodGap(board(t), skyAt(t.config, calendarTick(t.b, t.world.clock))).days;
    };
    const most = B.era.darkDays + B.era.noticeHours / B.time.hoursPerDay;
    expect(asked(B.time.workFrom)).toBeCloseTo(most);
    expect(asked(DARK - B.era.noticeHours)).toBeCloseTo(most, 1);
    expect(asked(DARK - 6)).toBeCloseTo(B.era.darkDays + 6 / B.time.hoursPerDay, 1);
  });

  it('do not count behind a locked door either, and the notice names them; unlocked they do', () => {
    const t = closed(true);
    give(t, { tile: t.at(-4, 6) }, 'shale', 120);
    const seen = (): unknown[] => [beyond(board(t), 'shale').amount, Math.round(readFuel(board(t)).elsewhere * fuelRate(board(t))), foodDays(board(t), true) > 0];
    expect(seen()).toEqual([0, 120, true]);
    t.step({ type: 'door.lock', tile: t.at(0, 4), locked: true });
    expect(seen()).toEqual([120, 0, false]);
    // Whoever is in there is still at home: the machine waits for nobody.
    stand(t, 0, -4, 4);
    expect(cut(t, t.b.otters[0]!)).toBe(false);
    t.step({ type: 'door.lock', tile: t.at(0, 4), locked: false });
    expect(seen()).toEqual([0, 120, true]);
  });

  it('is not where the rig puts what it brings up, as long as a tank within reach has room', () => {
    const t = closed(false);
    const [far, near] = [putObject(t, 'fuelTank', -3, 6), putObject(t, 'fuelTank', 5, 1)];
    const holds = (id: number): number => t.b.objects.find((o) => o.id === id)!.holds.shale ?? 0;
    const full = B.objects.fuelTank!.tankVolume / B.items.shale!.volume;
    give(t, { object: near }, 'shale', full - 2);
    give(t, { object: objectOf(t, 'rig').id }, 'shale', 5);
    t.step();
    expect([holds(near), holds(far)]).toEqual([full, 3]);
  });

  it('are brought over from the day before the dark on, as far as there is room, and not before', () => {
    const t = closed(false);
    give(t, { object: putObject(t, 'fuelTank', -3, 6) }, 'shale', B.objects.fuelTank!.tankVolume);
    give(t, { tile: t.at(-1, 5) }, 'shale', B.goods.floorVolume);
    const all = have(t, 'shale');
    setHour(t, DARK - B.era.noticeHours - 1.1);
    t.run(HOUR);
    expect(beyond(board(t), 'shale').amount).toBeGreaterThan(250);
    const left = (item: string): number => beyond(board(t), item).amount * B.items[item]!.volume;
    t.until(() => t.world.clock.tick % 30 === 0 && ['shale', 'preservedMeal'].every((item) => left(item) < B.day.racks.least), 6 * HOUR);
    const g = board(t);
    // All but what the generator burnt.
    expect(have(t, 'shale') + (t.b.used.shale ?? 0)).toBeGreaterThanOrEqual(all);
    // It drives through the dark on it, as the reading says.
    expect(readFuel(g).store + readFuel(g).elsewhere).toBeGreaterThan(500 / DRIVING);
  });
});

describe('two halves without a door between them', () => {
  it('the machine waits until whoever is in the wrong one has walked round, by day and shortly before the dark', () => {
    for (const hour of [10, DARK - 1]) {
      const t = parted();
      setHour(t, hour);
      setAll(t, { hunger: 100, rest: 100 });
      stand(t, 0, N + 3, 3);
      stand(t, 1, N + 5, 5);
      expect(t.b.otters.map((o) => cut(t, o))).toEqual([true, true, false]);
      t.step({ type: 'travel.set', moving: true });
      expect(t.b.travel).toMatchObject({ phase: 'anchored', leaving: true });
      t.until(() => t.b.travel.phase === 'folding', HOUR);
      expect(t.b.otters.map((o) => cut(t, o) || isOutside(board(t), o))).toEqual([false, false, false]);
    }
  });
});

describe('three parts: one walled off that only the ground leads to, one half built and joined by a door', () => {
  /** West the one walled off, with a stove, a board, beds and things to build; north the open one. */
  const parts = (seed: number): Bench => {
    const t = bench(seed, { start: { ...S, hour: 7, modules: [{ x: -N, y: 0, closed: true }, { x: 0, y: -N, closed: false }], gaps: [], wrecks: [], doors: [], piles: [] }, ...BARE });
    raised(t);
    const { base } = t.world.state.map;
    for (let i = 1; i < N - 1; i++) {
      for (const [x, y] of [[-1, i], [0, i], [i, -1], [i, 0]] as const) delete base[String(t.at(x, y))];
      putBuilding(t, 'wall', -1, i);
      putBuilding(t, i === 4 ? 'door' : 'wall', i, -1);
    }
    for (const [x, y] of [[4, -N], [-5, 0]] as const) delete base[String(t.at(x, y))];
    t.sim.dropDerived(t.world);
    putObject(t, 'stove', -6, 2);
    putObject(t, 'pebbleBoard', -4, 5);
    for (const x of [-7, -5, -3]) putObject(t, 'bed', x, 6);
    give(t, { tile: t.at(-6, 4) }, 'mushroom', 20);
    give(t, { tile: t.at(-2, 2) }, 'steel', 60);
    return t;
  };

  it('whoever has come aboard stays there for work, a meal, a bed or a game, and the machine leaves as soon as the last one is home', () => {
    for (const [hour, hunger, rest] of [[10, 100, 100], [10, 20, 100], [20, 100, 100], [22, 100, 40]] as const) {
      for (const seed of [1, 2, 3]) {
        const t = parts(seed);
        give(t, { tile: t.at(-3, 1) }, 'preservedMeal', 20);
        setHour(t, hour);
        setAll(t, { hunger, rest });
        stand(t, 0, -5, 4);
        stand(t, 1, 4, -5);
        stand(t, 2, 5, -5);
        t.step({ type: 'build.place', def: 'materialRack', tile: t.at(-7, 4), turned: false });
        t.run(seed * 40);
        // (The watch over the runs, `StuckWatch`, sees to it that none of them goes off again.)
        t.step({ type: 'travel.set', moving: true });
        t.until(() => t.b.travel.phase === 'folding', t.seconds(30));
        expect(t.b.otters.map((o) => cut(t, o) || isOutside(board(t), o))).toEqual([false, false, false]);
      }
    }
  });
});

describe('one that is down in a bed beyond a wall', () => {
  /** Two halves with a bed in the far one, where the first otter lies too tired to get up. */
  const bedridden = (near: boolean): { t: Bench; o: Otter } => {
    const t = parted();
    for (const x of t.b.objects.filter((x) => B.objects[x.def]!.bed)) t.b.objects.splice(t.b.objects.indexOf(x), 1);
    if (near) putObject(t, 'bed', 1, 1);
    const bed = putObject(t, 'bed', N + 4, 2);
    setHour(t, 9);
    setAll(t, { hunger: 100, rest: 100 });
    const o = t.b.otters[0]!;
    stand(t, 0, N + 4, 2);
    Object.assign(o, { down: true, exhaustion: 1, rest: 0, bed });
    return { t, o };
  };

  it('is fetched before the machine leaves, into a bed that comes along or beside the generator', () => {
    for (const near of [true, false]) {
      for (const later of [0, 2, 8]) {
        const { t, o } = bedridden(near);
        // As long as the machine stays, so does the patient.
        for (let h = 0; h < later; h++) {
          t.run(HOUR);
          o.exhaustion = 1;
        }
        expect([o.down, o.bed >= 0, cut(t, o)]).toEqual([true, true, true]);
        t.step({ type: 'travel.set', moving: true });
        expect(t.b.travel).toMatchObject({ phase: 'anchored', leaving: true });
        t.until(() => t.b.travel.phase === 'folding', HOUR);
        t.until(() => !t.b.otters.some((x) => x.care?.patient === o.id), HOUR);
        expect([o.down, o.bed >= 0, cut(t, o), isOutside(board(t), o)]).toEqual([true, near, false, false]);
      }
    }
  });

  it('is fetched at night as well, by one that has to get up for it', () => {
    const { t, o } = bedridden(true);
    setHour(t, 26);
    for (const x of t.b.otters.slice(1)) Object.assign(x, { rest: 20 });
    t.until(() => t.b.otters.slice(1).every((x) => x.asleep), 2 * HOUR);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'folding', HOUR);
    expect(cut(t, o)).toBe(false);
  });

  it('is brought to the generator when the machine is to leave while it is being carried', () => {
    const { t, o } = bedridden(false);
    o.bed = -1;
    stand(t, 0, N + 1, 6);
    o.down = true;
    t.until(() => t.b.otters.some((x) => x.care?.patient === o.id && x.care.holding), HOUR);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'folding', HOUR);
    expect([o.bed, cut(t, o)]).toEqual([-1, false]);
  });
});

describe('a machine before the only door', () => {
  const blocking = (t: Bench): GameCommand => ({ type: 'build.place', def: 'workbench', tile: t.at(6, 6), turned: true, flipped: true });
  it('is refused when it is planned or moved there, and allowed with another way out', () => {
    const t = bench(1, { start: HOUSE, ...BARE });
    expect(t.reason(blocking(t))).toBe('sealsWay');
    const { id } = objectOf(t, 'fuelTank');
    expect(t.reason({ type: 'object.move', object: id, tile: t.at(6, 7), turned: false })).toBe('sealsWay');
    swap(t, 'door', 4, N - 1);
    expect(t.reason(blocking(t))).toBe(null);
  });

  it('that has become so since waits open, holds nobody up and says why; with another way it is finished', () => {
    const t = parted();
    swap(t, 'wall', 4, N - 1);
    swap(t, 'door', 6, N - 1);
    swap(t, 'door', N - 1, 3);
    supplies(t);
    // Something in the other half that nobody could get to.
    putObject(t, 'bed', N + 6, 1);
    t.step(blocking(t));
    const j = t.b.jobs.find((x) => x.def === 'workbench')!;
    swap(t, 'wall', N - 1, 3);
    stand(t, 0, N + 3, 3);
    // Most of the work is done already.
    setHour(t, 9);
    setAll(t, { hunger: 100, rest: 100 });
    for (const [item, n] of Object.entries(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + n;
    j.got = { ...j.cost };
    j.done = j.needed - 2;
    t.until(() => j.done >= j.needed, 2 * HOUR);
    t.run(10);
    let stood = 0;
    for (let i = 0; i < 2 * HOUR; i++) {
      t.step();
      stood += t.b.otters.some((o) => o.job === j.id) ? 1 : 0;
    }
    expect([t.b.jobs.includes(j), stood, jobWaits(board(t), j, t.world.clock)]).toEqual([true, 0, 'sealsWay']);
    swap(t, 'door', N - 1, 3);
    t.until(() => !t.b.jobs.includes(j), 2 * HOUR);
    expect(t.b.objects.some((o) => o.def === 'workbench')).toBe(true);
  });
});

describe('a hole that is the only way into a part of the deck', () => {
  /** The right half without a door, with a hole in its outer wall that is as good as closed. */
  const holed = (): { t: Bench; j: Job } => {
    const t = parted();
    swap(t, 'wall', N + 4, N - 1);
    supplies(t);
    setHour(t, 9);
    setAll(t, { hunger: 100, rest: 100 });
    t.step({ type: 'debug.wreck', tile: t.at(2 * N - 1, 4) });
    const j = t.b.jobs.find((x) => x.kind === 'repair' && x.layer === 'base')!;
    for (const [item, n] of Object.entries(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + n;
    j.got = { ...j.cost };
    j.done = j.needed;
    return { t, j };
  };

  it('is left alone by whoever is in there and by whoever would have to go in, and says why; with a door it is closed', () => {
    for (const inside of [true, false]) {
      const { t, j } = holed();
      stand(t, 0, inside ? N + 3 : 2, 6);
      let stood = 0;
      for (let i = 0; i < 2 * HOUR; i++) {
        t.step();
        stood += t.b.otters.some((o) => o.job === j.id) ? 1 : 0;
        if (i % 30 === 0) expect(jobWaits(board(t), j, t.world.clock)).toBe('sealsWay');
      }
      expect([t.b.jobs.includes(j), stood]).toEqual([true, 0]);
      swap(t, 'door', N - 1, 3);
      t.until(() => !t.b.jobs.includes(j), 2 * HOUR);
    }
  });

  it('draws nobody to and fro on the road: a post or a pastime beyond it is none, and the last step is not taken up again and again', () => {
    for (const y of [4, 6]) {
      const t = bench(3, { start: { ...S, modules: [{ x: -N, y: 0, closed: true }], gaps: [], wrecks: [], doors: [{ def: 'door', x: 4, y: N - 1 }], piles: [] }, ...BARE });
      const { base } = t.world.state.map;
      for (let i = 1; i < N - 1; i++) {
        delete base[String(t.at(0, i))];
        delete base[String(t.at(-1, i))];
        putBuilding(t, 'wall', -1, i);
      }
      putObject(t, 'bed', -7, 6);
      setHour(t, 10);
      setAll(t, { hunger: 95, rest: 95 });
      t.step({ type: 'debug.wreck', tile: t.at(-1, y) });
      const j = t.b.jobs.find((x) => x.kind === 'repair')!;
      for (const [item, n] of Object.entries(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + n;
      j.got = { ...j.cost };
      j.done = j.needed;
      rolling(t);
      let [taken, before] = [0, -1];
      for (let i = 0; i < 2 * HOUR && t.b.jobs.includes(j); i++) {
        t.step();
        if (j.otter >= 0 && before < 0) taken++;
        before = j.otter;
        for (const o of t.b.otters) if (o.idle) expect(o.idle.spot % t.world.state.map.width).toBeGreaterThanOrEqual(t.b.deck.x);
      }
      expect(taken).toBeLessThanOrEqual(1);
    }
  });

  it('is no place to go to when the machine is about to leave: nobody sets out for it and is called back again and again', () => {
    const { t } = holed();
    t.b.otters.forEach((_, i) => stand(t, i, 2 + i, 6));
    t.b.travel.leaving = true;
    t.b.travel.way = { x: 0, y: 0, dx: 5, dy: 0, made: 0, on: false };
    const far = (): boolean[] => t.b.otters.map((o) => reachOf(board(t), o).of(t.at(N + 4, 4)) === FAR);
    expect(far()).toEqual(t.b.otters.map(() => true));
    t.b.travel.leaving = false;
    t.b.travel.way = null;
    expect(far()).toEqual(t.b.otters.map(() => false));
  });
});

describe('an order to one in gear', () => {
  const armed = (t: Bench, x: number, y: number): Otter => {
    putObject(t, 'gearRack', 1, 7);
    const o = t.b.otters[0]!;
    stand(t, 0, x, y);
    o.outfit = 'gear';
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    return o;
  };

  it('to stay on the open deck ends when the machine is to leave, and is refused from then on', () => {
    const t = closed(false);
    const o = armed(t, -4, 4);
    const move = { type: 'otter.move', otter: o.id, tile: t.at(-6, 5) } as const;
    expect(t.reason(move)).toBe(null);
    t.until(() => tileOf(t, o) === move.tile, HOUR);
    t.step({ type: 'travel.set', moving: true });
    expect(t.reason(move)).toBe('unreachable');
    t.until(() => t.b.travel.phase === 'folding', HOUR);
    expect([cut(t, o), o.order]).toEqual([false, -1]);
  });

  it('that leads over the ground is refused, but for the way in; one that has become so is dropped', () => {
    const t = closed(false);
    const o = armed(t, 3, 6);
    expect(t.reason({ type: 'otter.move', otter: o.id, tile: t.at(-4, 4) })).toBe('unreachable');
    o.order = t.at(-4, 4);
    for (let i = 0; i < HOUR; i++) {
      t.step();
      expect(isOutside(board(t), o)).toBe(false);
    }
    expect(o.order).toBe(-1);
    stand(t, 0, -4, 4);
    const home = t.at(6, 6);
    expect(t.reason({ type: 'otter.move', otter: o.id, tile: home })).toBe(null);
    t.until(() => tileOf(t, o) === home, HOUR);
  });
});
