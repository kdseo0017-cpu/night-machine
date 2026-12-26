/** Hunger, rest, the day, mood and the two switches (docs/design/otters-day.md). Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type GameConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import { readBattle } from './battle';
import { moodGoal, moodReasons, moodStep, workSpeed } from './needs';
import { bench, CORNERS, disarm, eventsOf, fell, free, give, have, NO_RACKS, objectOf, setAll, setHour, stageRaid, type Bench, HOUSE } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench) => readBattle(t.sim, t.world)!;
/** No dark era in the way. */
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
/** Nothing to do and nothing to eat. */
const BARE: Partial<BattleConfig> = { ...LIGHT, ...NO_RACKS };
/** Nothing to do, and this in the only rack. */
const fed = (goods: Record<string, number>, over: Partial<StartDef> = {}): Partial<BattleConfig> => ({
  ...LIGHT,
  start: { ...NO_RACKS.start!, objects: [...NO_RACKS.start!.objects, { def: 'materialRack', x: 7, y: 1, turned: false }], goods, ...over },
});
const first = (t: Bench): Otter => t.b.otters[0]!;
/** What moves its mood now. */
const goals = (t: Bench, o: Otter): string[] => moodReasons(board(t), o).map((r) => r.id);

describe('decided numbers of build 2 (docs/DECISIONS.md)', () => {
  it('are pinned here and nowhere else', () => {
    expect([D.hunger.perHour, D.hunger.effort, D.hunger.recoveryFactor]).toEqual([6.25, { sleep: 0.45, rest: 0.7, light: 1, heavy: 1.35 }, 1.25]);
    expect([D.rest.perHour, D.rest.bedPerHour, D.rest.floorPerHour, D.rest.tired, D.rest.bedtimeBelow]).toEqual([5, 12.5, 8.75, 25, 75]);
    expect([D.malnutrition.fillHours, D.malnutrition.fadeHours, D.malnutrition.steps.map((s) => [s.from, s.slower])]).toEqual([72, 120, [[0.15, 0.1], [0.4, 0.25], [0.7, 0.5]]]);
    expect([D.overwork.bed, D.overwork.wake, D.nightShift]).toEqual([0, 4, 12]);
    expect(D.mood.steps.map((s) => [s.from, s.work, s.fireRate, s.hit])).toEqual([[0, 0.7, 0.8, -0.08], [20, 0.85, 0.9, 0], [40, 1, 1, 0], [60, 1.08, 1.08, 0], [80, 1.15, 1.15, 0.05]]);
    expect(Object.fromEntries(Object.entries(D.items).map(([k, v]) => [k, v.nutrition]))).toEqual({ luxuryMeal: 80, fineMeal: 80, simpleMeal: 80, preservedMeal: 80, mushroom: 30, potato: 30 });
    expect([D.crops.mushroom!.hours, D.crops.mushroom!.yield, D.freezer.warmHours, D.module.cost, B.fuel.perModule]).toEqual([72, 6, 5, { steel: 60 }, 5]);
    expect([D.restartShare, D.food.perDay]).toEqual([0.8, 150]);
  });
});

describe('gauges', () => {
  it('fall by what the otter does, and go on falling while the lever is down in a raid', () => {
    const t = bench(1, BARE);
    const o = first(t);
    t.run(HOUR);
    // Nothing in hand: at rest.
    expect(100 - o.hunger).toBeCloseTo(D.hunger.perHour * D.hunger.effort.rest, 1);
    expect(100 - o.rest).toBeCloseTo(D.rest.perHour, 6);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    const before = [o.hunger, o.rest] as const;
    t.run(HOUR);
    expect(before[0] - o.hunger).toBeGreaterThanOrEqual(D.hunger.perHour * D.hunger.effort.rest - 0.1);
    expect(before[1] - o.rest).toBeCloseTo(D.rest.perHour, 1);
  });

  it('hunger 0 fills malnutrition; at the end the otter goes down, and with food and a helper it gets up again', () => {
    const t = bench(1, { ...BARE, day: { ...D, malnutrition: { ...D.malnutrition, fillHours: 4, fadeHours: 8 } } });
    const o = first(t);
    o.hunger = 0;
    const events = t.until(() => o.down, 4.1 * HOUR);
    expect(eventsOf(events, 'otter.down')).toMatchObject([{ otter: o.id, cause: 'starved' }]);
    expect(o.malnutrition).toBe(1);
    // The others are sad about it, and glad when it is up.
    expect(goals(t, t.b.otters[1]!)).toContain('down');
    give(t, { tile: t.at(1, 1) }, 'simpleMeal', 9);
    const up = t.until(() => !o.down, 4 * HOUR);
    expect(o.malnutrition).toBeLessThan(D.malnutrition.upBelow);
    expect(eventsOf(up, 'otter.ate').some((e) => e.otter === o.id)).toBe(true);
    expect(goals(t, t.b.otters[1]!)).not.toContain('down');
  });

  it('the last one standing ends the run as it goes down, also in the tick in which another would have got up', () => {
    const t = bench(1, BARE);
    // The gauges run in the order of the otters: the others are fit already when the last one starves.
    const others = t.b.otters.slice(0, -1);
    const last = t.b.otters.at(-1) as Otter;
    for (const o of others) Object.assign(o, { down: true, malnutrition: D.malnutrition.upBelow, hunger: 100 });
    Object.assign(last, { malnutrition: 1 - 1e-9, hunger: 0 });
    t.step();
    expect([t.world.over?.result, last.down, others.every((o) => o.down && o.malnutrition < D.malnutrition.upBelow)]).toEqual(['lose', true, true]);
  });

  it('malnutrition makes work and walking slower by the highest step it has reached', () => {
    const t = bench(1, BARE);
    const o = first(t);
    for (const s of D.malnutrition.steps) {
      o.malnutrition = s.from;
      expect(workSpeed(board(t), o, 'crafting')).toBeCloseTo(moodStep(board(t), o).work * (1 - s.slower), 9);
    }
  });

  it('overwork without an end: rest 0 wears it out, it sleeps the exhaustion off below the line, then works again', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 7, goods: { fineMeal: 10, simpleMeal: 10 } }, day: { ...D, exhaustion: { ...D.exhaustion, fadeHours: 12 } } });
    const o = first(t);
    t.step({ type: 'otter.activity', otter: o.id, activity: 'overwork' });
    Object.assign(o, { rest: 0, exhaustion: D.exhaustion.wornOutFrom - 0.001 });
    const notices = eventsOf(t.until(() => o.asleep, HOUR), 'otter.notice');
    expect(notices).toMatchObject([{ otter: o.id, about: 'overwork' }]);
    expect(o.wornOut).toBe(true);
    t.until(() => !o.asleep, 8 * HOUR);
    expect(o.exhaustion).toBeLessThan(D.exhaustion.restedBelow);
    expect(o.rest).toBeGreaterThanOrEqual(D.overwork.upRest);
    expect(o.wornOut).toBe(false);
  });

  it('exhaustion at the end fells it; it lies and rests until below the line', () => {
    const t = bench(1, BARE);
    const o = first(t);
    Object.assign(o, { rest: 0, exhaustion: 0.9999, activity: 'overwork' });
    setAll(t, { activity: 'overwork' });
    // Kept from lying down, as in combat gear for a whole night.
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    const events = t.until(() => o.down, HOUR);
    expect(eventsOf(events, 'otter.down')).toMatchObject([{ cause: 'collapsed' }]);
    t.until(() => !o.down, (1.01 - D.exhaustion.restedBelow) * D.exhaustion.cureHours * HOUR + 60);
    expect(o.exhaustion).toBeLessThan(D.exhaustion.restedBelow);
  });
});

describe('the night', () => {
  it('in bed at rest 25 or in the bedtime, up at six with a good sleep behind it', () => {
    const t = bench(1, fed({ fineMeal: 9 }, { hour: 20 }));
    const [a, b, c] = t.b.otters as [Otter, Otter, Otter];
    a.rest = D.rest.tired;
    b.rest = D.rest.tired + 30;
    c.rest = 90;
    t.until(() => a.asleep, t.seconds(15));
    t.run((B.time.bed - 20) * HOUR - t.seconds(20));
    expect([b.asleep, c.asleep]).toEqual([false, false]);
    t.run(t.seconds(35));
    expect(b.asleep).toBe(true);
    expect(c.asleep).toBe(false);
    // Rested enough at ten; it lies down when it falls below the line.
    t.until(() => c.asleep, 2 * HOUR);
    expect(c.rest).toBeLessThan(D.rest.bedtimeBelow);
    t.run((24 - 1 - B.time.bed + B.time.wake) * HOUR - t.seconds(30));
    expect([a.asleep, a.rest]).toEqual([true, 100]);
    const events = t.until(() => !a.asleep, 2 * HOUR);
    expect(eventsOf(events, 'otter.woke').some((e) => e.memory === D.sleep.good)).toBe(true);
    expect(goals(t, a)).toContain(D.sleep.good);
  });

  it('an alarm at two gets everybody up; after it they lie down again whatever their rest, and rest 100 keeps its good sleep', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 23 } });
    setAll(t, { rest: 60 });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(20));
    first(t).rest = 100;
    setHour(t, 26);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step();
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    expect(goals(t, first(t))).toContain(D.sleep.good);
    // The lever stays up: nobody lies down while the raid lasts.
    t.run(HOUR);
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    t.b.monsters.length = 0;
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(25));
  });

  it('without a free bed it sleeps where it stands, and is sorry for it', () => {
    const t = bench(1, { ...BARE, start: { ...NO_RACKS.start!, hour: 23, objects: NO_RACKS.start!.objects.filter((o) => !B.objects[o.def]?.bed) } });
    setAll(t, { rest: 20 });
    t.until(() => t.b.otters.every((o) => o.asleep), t.seconds(10));
    const { rest } = first(t);
    t.run(HOUR);
    expect(first(t).rest - rest).toBeCloseTo(D.rest.floorPerHour, 6);
    t.until(() => t.b.otters.every((o) => !o.asleep), 12 * HOUR);
    for (const o of t.b.otters) expect(goals(t, o)).toContain(D.sleep.floor);
  });

  it('the night shift lives the same day twelve hours later', () => {
    const t = bench(1, { ...BARE, start: { ...NO_RACKS.start!, hour: B.time.bed - D.nightShift } });
    setAll(t, { rest: 40 });
    const o = first(t);
    t.step({ type: 'otter.shift', otter: o.id, shift: 'night' });
    t.until(() => o.asleep, t.seconds(15));
    expect(t.b.otters.filter((x) => x.asleep)).toHaveLength(1);
    t.until(() => !o.asleep, 9 * HOUR);
    expect(t.world.clock.tick / HOUR).toBeCloseTo(24 + B.time.wake - B.time.bed, 0);
  });

  it('the departure warning keeps them up until the machine rolls, but not one at rest 0', () => {
    const hour = 24 * (B.era.lightDays - 1) + 24 - B.era.warningHours;
    const t = bench(1, { start: { ...CORNERS, hour, fuel: B.fuel.capacity } });
    setAll(t, { rest: 30 });
    const o = first(t);
    o.rest = 0;
    t.until(() => o.asleep, t.seconds(20));
    t.run(HOUR);
    expect(t.b.otters.filter((x) => x.asleep)).toEqual([o]);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.otters.every((x) => x.asleep), t.seconds(40));
  });
});

describe('meals', () => {
  it('start at 25 with the best dish; fine meals are remembered', () => {
    const t = bench(1, fed({ simpleMeal: 3, fineMeal: 3, preservedMeal: 3 }));
    const o = first(t);
    o.hunger = D.diets.normal.startAt + 0.5;
    t.run(5);
    expect(o.meal).toBeNull();
    o.hunger = D.diets.normal.startAt;
    const events = t.until(() => o.hunger > 50, t.seconds(20));
    expect(eventsOf(events, 'otter.ate')).toMatchObject([{ otter: o.id, item: 'fineMeal' }]);
    expect(o.hunger).toBeGreaterThan(100 - D.hunger.perHour);
    expect(goals(t, o)).toEqual(['fineMeal']);
  });

  it('one on sparing food waits a day from the start of its last meal, even at hunger 0, and takes the plainer dish', () => {
    const t = bench(1, fed({ simpleMeal: 3, fineMeal: 3 }, { hour: 7 }));
    const o = first(t);
    t.step({ type: 'otter.diet', otter: o.id, diet: 'sparing' });
    o.hunger = D.diets.sparing.startAt;
    const ate = t.until(() => o.hunger > 50, t.seconds(20));
    expect(eventsOf(ate, 'otter.ate')).toMatchObject([{ item: 'simpleMeal' }]);
    o.hunger = 0;
    t.run(3 * HOUR);
    expect(have(t, 'simpleMeal') + have(t, 'fineMeal')).toBe(5);
    o.lastMeal -= (D.diets.sparing.gapHours - 3) * HOUR;
    t.until(() => o.meal !== null, t.seconds(2));
  });

  it('raw mushrooms and preserved meals only when there is no dish, and never while somebody cooks', () => {
    const t = bench(1, fed({ mushroom: 4 }));
    const o = first(t);
    o.hunger = 10;
    const events = t.until(() => o.hunger >= D.hunger.enough || have(t, 'mushroom') === 0, t.seconds(60));
    expect(eventsOf(events, 'otter.ate').every((e) => e.item === 'mushroom')).toBe(true);
    expect(eventsOf(events, 'otter.ate').length).toBeGreaterThanOrEqual(3);
    expect(goals(t, o)).toEqual(['rawFood']);
  });

  it('critical hunger drops the load, an ordinary meal waits until it is where it belongs', () => {
    for (const hunger of [D.diets.normal.startAt - 1, 0]) {
      const t = bench(1, { ...LIGHT, start: { ...CORNERS, goods: { fineMeal: 3 } } });
      const o = first(t);
      for (const x of t.b.otters.slice(1)) for (const c of ['hauling', 'research'] as const) x.marks[c] = 'never';
      give(t, { tile: t.at(1, 6) }, 'steel', 25);
      o.marks.research = 'never';
      t.until(() => o.carry?.item === 'steel', t.seconds(20));
      o.hunger = hunger;
      t.until(() => o.meal !== null, t.seconds(20));
      expect([o.carry, have(t, 'steel')]).toEqual([null, 25]);
      const inRack = t.b.objects.some((x) => t.config.battle.objects[x.def]!.rackVolume > 0 && (t.b.stock[String(x.tile)]?.steel ?? 0) > 0);
      expect(inRack).toBe(hunger > 0);
    }
  });

  it('a called otter neither eats nor sleeps; the word about it comes once', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, goods: { fineMeal: 3 } } });
    const o = first(t);
    t.step({ type: 'otter.arm', otter: o.id, on: true });
    Object.assign(o, { hunger: D.hunger.low + 0.1, rest: 0.1 });
    const events = t.run(HOUR);
    expect(eventsOf(events, 'otter.notice').filter((e) => e.otter === o.id).map((e) => e.about).sort()).toEqual(['hungry', 'tired']);
    expect([o.meal, o.asleep]).toEqual([null, false]);
    // Let go, it eats first, still in its gear, then hands the gear back, then sleeps.
    o.rest = 50;
    t.step({ type: 'otter.arm', otter: o.id, on: false });
    t.until(() => o.meal !== null, t.seconds(1));
    expect(o.outfit).toBe('gear');
  });
});

describe('rest cure', () => {
  it('lies down at any hour, gets up to eat, and ends by itself', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 8, goods: { fineMeal: 6 } } });
    const o = first(t);
    expect(t.reason({ type: 'otter.activity', otter: o.id, activity: 'cure' })).toBe('nothingToCure');
    Object.assign(o, { exhaustion: 0.4, rest: 50, hunger: D.diets.normal.startAt + 3 });
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.asleep, t.seconds(20));
    const events = t.until(() => o.activity === 'normal', 8 * HOUR);
    expect(eventsOf(events, 'otter.ate').some((e) => e.otter === o.id)).toBe(true);
    expect([o.exhaustion, o.rest, o.asleep]).toEqual([0, 100, false]);
    // No good sleep comes from it.
    expect(goals(t, o)).not.toContain(D.sleep.good);
  });

  it('the lever calls it like everybody; the alarm alone does not', () => {
    const t = bench(1, { ...LIGHT, start: { ...CORNERS, hour: 8 } });
    disarm(t);
    const o = first(t);
    Object.assign(o, { exhaustion: 0.4 });
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.asleep, t.seconds(20));
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.run(t.seconds(3));
    expect(o.asleep).toBe(true);
    t.step({ type: 'lever.set', down: true });
    t.until(() => o.outfit === 'gear', t.seconds(20));
    t.step({ type: 'lever.set', down: false });
    // It takes the gear off where it stands and lies down again.
    t.until(() => o.asleep, t.seconds(20));
    expect(o.outfit).toBe('work');
  });
});

describe('mood', () => {
  it('drifts to its goal, faster up than down, and never past it', () => {
    const t = bench(1, BARE);
    const [a, b] = t.b.otters as [Otter, Otter];
    a.mood = 20;
    b.mood = 90;
    t.run(HOUR);
    expect(a.mood).toBeCloseTo(20 + D.mood.upPerHour, 1);
    expect(b.mood).toBeCloseTo(90 - D.mood.downPerHour, 1);
    t.run(5 * HOUR);
    expect([a.mood, b.mood].map(Math.round)).toEqual([D.mood.start, D.mood.start]);
    expect(moodGoal(board(t), a)).toBe(D.mood.start);
  });

  it('a kill point for every fifth of the raid, whoever kills; the victory takes their place', () => {
    const t = bench(1, BARE);
    disarm(t);
    const monsters = stageRaid(t, Array.from({ length: 10 }, (_, i): [number, number] => [i, 40]));
    for (const m of monsters) m.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(20));
    const o = first(t);
    const { mood } = o;
    // The otters shoot what is put before them, one after the other.
    const step = t.b.objects.find((x) => t.config.battle.objects[x.def]!.firingStep)!;
    const show = (n: number): void => {
      for (const m of t.b.monsters.slice(0, n)) Object.assign(m, { x: (step.tile % t.world.state.map.width), y: t.b.deck.y - 4, toX: step.tile % t.world.state.map.width, toY: t.b.deck.y - 4, hp: 0.1 });
      t.sim.dropDerived(t.world);
    };
    show(1);
    t.until(() => t.b.monsters.length === 9, t.seconds(20));
    expect(o.mood).toBe(mood);
    show(1);
    t.until(() => t.b.monsters.length === 8, t.seconds(20));
    expect(o.mood).toBeCloseTo(mood + 1, 6);
    while (t.b.monsters.length > 1) {
      show(1);
      const { length } = t.b.monsters;
      t.until(() => t.b.monsters.length < length, t.seconds(20));
    }
    expect(goals(t, o)).toEqual(['kills']);
    expect(moodReasons(board(t), o)[0]!.mood).toBe(D.mood.killMost - 1);
    show(1);
    t.until(() => t.b.raid === null, t.seconds(20));
    expect(goals(t, o)).toEqual(['victory']);
    expect(o.mood).toBeCloseTo(mood + D.mood.killMost - 1 + D.mood.memories.victory!.mood, 6);
  });

  it('changes how fast an otter shoots', () => {
    const shots = (mood: number): number => {
      const t = bench(1, BARE);
      disarm(t);
      stageRaid(t, [[4, -4]], 1e9)[0]!.wake = 1e9;
      t.step({ type: 'lever.set', down: true });
      t.until(() => t.b.otters.some((o) => o.reload > 0), t.seconds(30));
      // The clock goes on in a fight, and so do the moods.
      const held = (seconds: number): number => Array.from({ length: seconds }, () => (setAll(t, { mood }), eventsOf(t.run(t.seconds(1)), 'shot').length)).reduce((sum, n) => sum + n, 0);
      held(2);
      return held(60);
    };
    const [low, high] = [D.mood.steps[0]!, D.mood.steps.at(-1)!];
    expect(shots(high.from) / shots(low.from)).toBeCloseTo(high.fireRate / low.fireRate, 1);
  });

  it('two that are down weigh on the others, a third no more', () => {
    const t = bench(1, { ...BARE, start: { ...NO_RACKS.start!, otters: [...HOUSE.otters, { name: HOUSE.otters[0]!.name, x: 6, y: 6 }] } });
    const o = first(t);
    for (const [i, x] of t.b.otters.slice(1).entries()) {
      free(t, x);
      Object.assign(x, { rest: 0, exhaustion: 1 });
      t.step();
      expect(x.down).toBe(true);
      expect(moodGoal(board(t), o)).toBe(D.mood.start + D.mood.down * Math.min(D.mood.downMost, i + 1));
    }
  });
});

describe('a save in the middle of anything', () => {
  it('goes on like the game it was made from', () => {
    const config: GameConfig = { ...battleConfig, battle: { ...B, raids: { ...B.raids, on: false } } };
    const t = bench(3, { ...config.battle, start: HOUSE });
    fell(t, t.b.otters[2]!);
    t.b.otters[2]!.hunger = 10;
    for (let i = 0; i < 6; i++) {
      t.run(3 * HOUR + 131);
      const twin = loadWorld(saveWorld(t.world), t.config.version);
      for (let k = 0; k < HOUR; k++) {
        t.step();
        t.sim.step(twin, []);
      }
      expect(hashWorld(twin)).toBe(hashWorld(t.world));
    }
    expect(objectOf(t, 'stove')).toBeDefined();
  });
});
