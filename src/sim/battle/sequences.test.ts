/**
 * The awkward sequences of the design, followed to the end (docs/design/otters-day.md, "Awkward sequences";
 * work-goods-building.md, 18; body-rooms-care.md, 20; raids-screen.md, 2.6). The bench checks every
 * invariant in every tick, "nobody goes to and fro" and "nobody is stuck" among them.
 */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { readBattle } from './battle';
import { pieceTicks } from './devices';
import { roomAt } from './derive';
import { moodReasons } from './needs';
import { bench, CORNERS, disarm, eventsOf, fell, give, have, objectOf, putBuilding, setAll, setHour, stageRaid, store, type Bench } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
/** The test base with a stove, set as given. */
const withStart = (over: Partial<StartDef>): Partial<BattleConfig> => ({ ...LIGHT, start: { ...CORNERS, ...over } });
const STOVE = [...CORNERS.objects, { def: 'stove', x: 5, y: 6, turned: true }];
const URGENT = B.fuel.urgentHours * B.fuel.perHour;
const kinds = (t: Bench, id: number): string[] => moodReasons(board(t), t.b.otters[id]!).map((r) => r.id);
/** Sets what is in the generator, and keeps the books right. */
const fuel = (t: Bench, amount: number): void => {
  const holds = objectOf(t, 'heart').holds;
  const was = holds.shale ?? 0;
  holds.shale = amount;
  if (amount > was) t.b.made.shale = (t.b.made.shale ?? 0) + amount - was;
  else t.b.used.shale = (t.b.used.shale ?? 0) + was - amount;
};
/** Three monsters far away that never come: a raid that lasts as long as the test wants. */
const farRaid = (t: Bench): void => {
  disarm(t);
  stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
};

/** Ends the raid as if its last monster had been shot. */
const endRaid = (t: Bench): void => {
  t.b.monsters.length = 0;
  t.sim.dropDerived(t.world);
  t.until(() => !t.b.raid, t.seconds(5));
};

describe('needs in a raid and after it', () => {
  it('an alarm at two with the lever left up: everybody is up, nobody lies down until it is over', () => {
    const t = bench(1, withStart({ hour: 0, goods: { preservedMeal: 15 } }));
    setAll(t, { rest: 60, hunger: 90 });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(30));
    farRaid(t);
    t.run(t.seconds(10));
    for (let i = 0; i < 3 * HOUR; i++) {
      t.step();
      if (t.b.otters.some((o) => o.asleep)) throw new Error('somebody lies down in a raid');
    }
    endRaid(t);
    // It is about five, and they were cut short.
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(30));
  });

  it('released at rest 0 in combat gear: the gear comes off on the spot, then the otter sleeps', () => {
    const t = bench(1, withStart({ hour: 12, goods: { preservedMeal: 15 } }));
    farRaid(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear' && o.swapping === 0), t.seconds(30));
    t.run(t.seconds(10));
    setAll(t, { rest: 0, hunger: 90 });
    endRaid(t);
    const spots = t.b.otters.map((o) => [o.x, o.y]);
    t.step({ type: 'lever.set', down: false });
    const off = new Map<number, number[]>();
    t.until(() => {
      for (const o of t.b.otters) if (o.outfit === 'work' && !off.has(o.id)) off.set(o.id, [o.x, o.y]);
      return off.size === 3;
    }, t.seconds(B.otter.swapSeconds + 2));
    expect([...t.b.otters.map((o) => off.get(o.id))]).toEqual(spots);
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
  });

  it('released hungry: the warning meal is eaten in gear, then the gear goes back', () => {
    const t = bench(1, withStart({ hour: 9, goods: { preservedMeal: 15 } }));
    farRaid(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear' && o.swapping === 0), t.seconds(30));
    setAll(t, { hunger: 10, rest: 90 });
    endRaid(t);
    t.step({ type: 'lever.set', down: false });
    const events = t.until(() => t.b.otters.every((o) => o.hunger > D.hunger.low), t.seconds(60));
    expect(eventsOf(events, 'otter.ate').length).toBe(3);
    t.until(() => t.b.otters.every((o) => o.outfit === 'work'), t.seconds(40));
  });

  it('all released at rest 0 while a running machine needs fuel: one carries, the others sleep', () => {
    const t = bench(1, withStart({ hour: 12, fuel: 200, goods: { preservedMeal: 15, shale: 200 } }));
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(20));
    for (const o of t.b.otters) t.step({ type: 'otter.arm', otter: o.id, on: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear' && o.swapping === 0), t.seconds(40));
    setAll(t, { rest: 0, hunger: 90 });
    fuel(t, URGENT - 5);
    t.step(...t.b.otters.map((o) => ({ type: 'otter.arm' as const, otter: o.id, on: false })));
    t.until(() => t.b.otters.filter((o) => o.asleep).length === 2, t.seconds(30));
    t.until(() => store(t) > URGENT, t.seconds(40));
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(40));
  });
});

describe('fuel by night', () => {
  it('wakes the best rested only, for one trip, and it goes back to bed', () => {
    const t = bench(1, withStart({ hour: 23, fuel: B.fuel.capacity, goods: { preservedMeal: 15, shale: 200 } }));
    setAll(t, { rest: 40, hunger: 95 });
    t.b.otters[1]!.rest = 55;
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.otters.every((o) => o.asleep) && t.b.travel.phase === 'moving', t.seconds(40));
    fuel(t, URGENT - 1);
    const up = new Set<number>();
    for (let i = 0; i < HOUR; i++) {
      t.step();
      for (const o of t.b.otters) if (!o.asleep) up.add(o.id);
    }
    expect([...up]).toEqual([t.b.otters[1]!.id]);
    expect(store(t)).toBeGreaterThan(URGENT);
    expect(t.b.otters.every((o) => o.asleep)).toBe(true);
  });

  it('the hull struck at two places and fuel short in a chase, the lever up: one fetches fuel, the others mend', () => {
    const t = bench(1, withStart({ hour: 12, fuel: 200, goods: { preservedMeal: 10, shale: 120, stone: 60 } }));
    setAll(t, { hunger: 90, rest: 90 });
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(20));
    farRaid(t);
    t.step({ type: 'debug.wreck', tile: t.at(0, 4) }, { type: 'debug.wreck', tile: t.at(4, 0) });
    fuel(t, URGENT - 5);
    for (const [x, y] of [[0, 4], [4, 0]] as const) if (!t.b.jobs.some((j) => j.tile === t.at(x, y))) t.step({ type: 'repair.order', tile: t.at(x, y) });
    t.until(() => store(t) > URGENT, t.seconds(40));
    t.until(() => t.b.jobs.length === 0, t.seconds(120));
    expect(t.b.otters.every((o) => !o.asleep)).toBe(true);
  });
});

describe('the stove', () => {
  const cooking = (over: Partial<StartDef> = {}): Bench => {
    const t = bench(1, withStart({ hour: 8, objects: STOVE, goods: { mushroom: 10, preservedMeal: 15 }, ...over }));
    t.until(() => objectOf(t, 'stove').progress > 0, t.seconds(60));
    return t;
  };

  it('a cook that gets hungry finishes the dish first; one that starves leaves it as it is', () => {
    const t = cooking();
    const stove = objectOf(t, 'stove');
    const cook = t.b.otters.find((o) => o.device === stove.id)!;
    cook.hunger = D.diets.normal.startAt - 1;
    const made = eventsOf(t.until(() => cook.meal !== null, HOUR), 'device.made').filter((e) => e.object === stove.id);
    expect(made.length).toBe(1);
    // The next dish: this time the hunger is worse.
    t.until(() => t.b.otters.some((o) => o.device === stove.id) && stove.progress > 0, 2 * HOUR);
    const next = t.b.otters.find((o) => o.device === stove.id)!;
    // There is a dish it may eat; without one it would go on cooking its own.
    give(t, { tile: t.at(6, 1) }, 'fineMeal', 1);
    next.hunger = 0;
    t.until(() => next.meal !== null, t.seconds(5));
    expect(stove.progress).toBeGreaterThan(0);
  });

  it('a stove that is moved takes the half-done dish along', () => {
    const t = cooking();
    const stove = objectOf(t, 'stove');
    const full = pieceTicks(board(t), B.objects.stove!.device!, stove.makes) * 1000;
    t.until(() => stove.progress > 0.3 * full, HOUR);
    const holds = { ...stove.holds };
    // Nobody may cook, so that what is done stays to be seen.
    for (const o of t.b.otters) t.step({ type: 'otter.mark', otter: o.id, column: 'cooking', mark: 'never' });
    t.until(() => t.b.otters.every((o) => o.device !== stove.id), t.seconds(20));
    const done = stove.progress;
    t.step({ type: 'object.move', object: stove.id, tile: t.at(1, 5), turned: true });
    t.until(() => stove.tile === t.at(1, 5), t.seconds(90));
    expect([stove.progress, stove.holds]).toEqual([done, holds]);
    for (const o of t.b.otters) t.step({ type: 'otter.mark', otter: o.id, column: 'cooking', mark: 'normal' });
    t.until(() => have(t, 'fineMeal') + have(t, 'simpleMeal') > 0, HOUR);
  });

  it('in a kitchen the same dish takes less time', () => {
    const t = cooking();
    const device = B.objects.stove!.device!;
    const outside = pieceTicks(board(t), device, 'fineMeal');
    const { kitchen } = D.rooms;
    const start: Partial<StartDef> = { hour: 8, goods: { mushroom: 10, preservedMeal: 15 }, objects: [...CORNERS.objects.filter((o) => o.def !== 'materialRack' && o.def !== 'collector' && !(o.def === 'bed' && o.x === 4)), { def: 'stove', x: 6, y: 1, turned: true }, { def: 'materialRack', x: 5, y: 6, turned: false }, { def: 'materialRack', x: 6, y: 6, turned: false }] };
    const k = bench(1, withStart(start));
    for (const [def, x, y] of [['wall', 5, 1], ['wall', 5, 2], ['door', 7, 3], ['wall', 6, 3]] as const) putBuilding(k, def, x, y);
    k.step();
    expect(roomAt(board(k).d, k.at(6, 1))?.use).toBe('kitchen');
    // The room does not change the dish, only the pace of the cook.
    expect(pieceTicks(board(k), device, 'fineMeal')).toBe(outside);
    const pace = (x: Bench): number => {
      const stove = objectOf(x, 'stove');
      x.until(() => stove.progress > 0, 2 * HOUR);
      x.run(5);
      const from = stove.progress;
      x.run(30);
      return stove.progress - from;
    };
    expect(pace(k) / pace(bench(1, withStart({ hour: 8, objects: STOVE, goods: { mushroom: 10, preservedMeal: 15 } })))).toBeCloseTo(kitchen!.workFactor, 2);
  });
});

describe('rooms at night', () => {
  it('a bedroom gives the better sleep; with a hole in the hull it is an ordinary one', () => {
    for (const hole of [false, true]) {
      const objects = [...CORNERS.objects.filter((o) => o.def !== 'bed'), { def: 'bed', x: 2, y: 3, turned: false }, { def: 'bed', x: 3, y: 6, turned: true }, { def: 'bed', x: 5, y: 6, turned: true }];
      const t = bench(1, withStart({ hour: 23, objects, goods: { preservedMeal: 15 } }));
      for (const [def, x, y] of [['wall', 1, 2], ['wall', 2, 2], ['door', 1, 6], ['wall', 2, 6]] as const) putBuilding(t, def, x, y);
      setAll(t, { rest: 50, hunger: 95 });
      t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(40));
      const guest = t.b.otters.findIndex((o) => t.b.objects.find((x) => x.id === o.bed)?.tile === t.at(2, 3));
      expect(guest).toBeGreaterThanOrEqual(0);
      if (hole) t.step({ type: 'debug.wreck', tile: t.at(0, 4) });
      t.until(() => !t.b.otters[guest]!.asleep, 9 * HOUR);
      expect(kinds(t, guest)).toContain(hole ? D.sleep.good : D.rooms.bedroom!.sleepMemory);
    }
  });
});

describe('patients', () => {
  it('fuel first, then the hungry patient, when only one is awake', () => {
    const t = bench(1, withStart({ hour: 23, fuel: 200, goods: { preservedMeal: 15, shale: 200 } }));
    const [patient, sleeper, helper] = t.b.otters as [typeof t.b.otters[0], typeof t.b.otters[0], typeof t.b.otters[0]];
    t.step({ type: 'otter.shift', otter: helper!.id, shift: 'night' });
    setAll(t, { hunger: 90 });
    helper!.rest = 100;
    sleeper!.rest = 40;
    t.step({ type: 'travel.set', moving: true });
    t.until(() => sleeper!.asleep && t.b.travel.phase === 'moving', t.seconds(40));
    fell(t, patient!);
    patient!.hunger = 5;
    fuel(t, URGENT - 5);
    let full = -1;
    const events = t.until(() => {
      if (full < 0 && store(t) > URGENT) full = t.world.clock.tick;
      return patient!.hunger > D.hunger.low;
    }, 2 * HOUR);
    expect(full).toBeGreaterThan(0);
    expect(eventsOf(events, 'otter.ate').some((e) => e.otter === patient!.id)).toBe(true);
    expect(sleeper!.asleep).toBe(true);
  });

  it('one on rest cure gets up to help, and lies down again', () => {
    const t = bench(1, withStart({ hour: 1, goods: { preservedMeal: 15 } }));
    const [patient, sleeper, cured] = t.b.otters;
    setAll(t, { hunger: 90, rest: 40 });
    cured!.exhaustion = 0.4;
    t.step({ type: 'otter.activity', otter: cured!.id, activity: 'cure' });
    t.until(() => sleeper!.asleep && cured!.asleep, t.seconds(40));
    fell(t, patient!);
    patient!.hunger = 5;
    t.until(() => patient!.hunger > D.hunger.low && cured!.asleep, 2 * HOUR);
    expect(patient!.bed).toBeGreaterThanOrEqual(0);
    expect(sleeper!.asleep).toBe(true);
  });
});

describe('long runs', () => {
  it('seven days of raids with the lever up and the machine moving: nobody goes down from hunger while there is food', () => {
    const t = bench(4, { ...LIGHT, start: { ...B.start, goods: { ...B.start.goods, preservedMeal: 15, shale: 60 } } });
    let starved = 0;
    for (let hour = 0; hour < 7 * 24 && !t.world.over; hour++) {
      if (t.b.travel.phase === 'anchored' && !t.b.raid) t.step({ type: 'travel.set', moving: true });
      // Fuel and food never run out: this is about who finds the time to eat.
      if (have(t, 'shale') < 250) t.step({ type: 'debug.goods', item: 'shale', amount: 50 });
      if (have(t, 'preservedMeal') < 8) t.step({ type: 'debug.goods', item: 'preservedMeal', amount: 8 });
      if (hour % 24 === 12) farRaid(t);
      const events = t.run(HOUR);
      starved += eventsOf(events, 'otter.down').filter((e) => e.cause !== 'hurt').length;
      if (hour % 24 === 22 && t.b.raid) endRaid(t);
    }
    expect(starved).toBe(0);
    expect(t.b.otters.every((o) => o.hunger > 0 && o.malnutrition < D.malnutrition.steps[0]!.from)).toBe(true);
  }, 60_000);

  it('the lever left down after a raid for a day, then up: they recover by themselves', () => {
    const t = bench(2, withStart({ hour: 8, goods: { preservedMeal: 15 } }));
    farRaid(t);
    t.step({ type: 'lever.set', down: true });
    endRaid(t);
    t.run(20 * HOUR);
    expect(t.b.otters.some((o) => o.rest === 0)).toBe(true);
    t.step({ type: 'lever.set', down: false });
    t.run(30 * HOUR);
    expect(t.b.otters.every((o) => !o.down && o.outfit === 'work' && o.rest > 0 && o.hunger > 0)).toBe(true);
  }, 60_000);
});
