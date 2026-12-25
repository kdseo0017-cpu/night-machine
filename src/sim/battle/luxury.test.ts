/** The luxury meal: where it is cooked, who eats it and what it does (docs/design/otters-day.md, 18). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type StartDef } from '../../config';
import { readBattle, type Battle } from './battle';
import { roomAt } from './derive';
import { deviceStatus, nextPiece } from './devices';
import { chooseFood, foodDays, mealDue, plainOnly, wanted } from './food';
import { inside } from './goods';
import { remember } from './needs';
import { bench, eventsOf, give, have, HOUSE, objectOf, putBuilding, setAll, setCrop, type Bench } from './testHelpers';

const B = battleConfig.battle;
const D = B.day;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LUXURY = D.diets.luxury;
const board = (t: Bench): Battle => readBattle(t.sim, t.world) as Battle;

/** A stove in a room of its own (or in the big one), with everything for luxury meals, and one otter that cooks. */
function kitchen(closed = true, over: Partial<BattleConfig> = {}, start: Partial<StartDef> = {}): Bench {
  const objects = [...HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'fuelTank', 'firingStep', 'gearRack'].includes(o.def)), { def: 'stove', x: 7, y: 6, turned: false }];
  const t = bench(1, { era: { ...B.era, on: false }, ...over, start: { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, targets: { luxuryMeal: 3 }, objects: objects.filter((o) => o.def !== 'rig'), ...start } });
  if (closed) {
    for (const [x, y] of [[6, 5], [7, 5], [5, 6]] as const) putBuilding(t, 'wall', x, y);
    putBuilding(t, 'door', 5, 7);
  }
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === 'cooking' ? 'first' : 'never';
  const stove = objectOf(t, 'stove');
  give(t, { object: stove.id }, 'mushroom', 8);
  give(t, { object: stove.id }, 'potato', 4);
  // Enough of everything, so that food is not short.
  give(t, { tile: t.at(1, 7) }, 'preservedMeal', 5);
  give(t, { tile: t.at(2, 7) }, 'preservedMeal', 5);
  give(t, { tile: t.at(3, 7) }, 'preservedMeal', 5);
  return t;
}

describe('decided numbers of the luxury meal', () => {
  it('are pinned here and nowhere else', () => {
    expect(B.objects.stove!.device!.recipes!.luxuryMeal).toEqual({ takes: { mushroom: 2, potato: 1 }, seconds: 24, room: 'kitchen' });
    expect(B.objects.stove!.device!.makes).toEqual(['luxuryMeal', 'fineMeal', 'simpleMeal']);
    expect([D.items.luxuryMeal!.nutrition, D.items.luxuryMeal!.keeps, B.items.luxuryMeal!.volume, D.targets.luxuryMeal!.amount]).toEqual([80, 72, 10, 0]);
    expect(D.mood.memories.luxuryMeal).toMatchObject({ mood: 20, hours: 24, replaces: ['fineMeal'] });
    expect([LUXURY.startAt, LUXURY.early, LUXURY.eats, LUXURY.fallback]).toEqual([25, { at: 65, item: 'luxuryMeal' }, ['luxuryMeal', 'fineMeal', 'simpleMeal'], ['preservedMeal', 'mushroom', 'potato']]);
  });
});

describe('cooking it', () => {
  it('only in a kitchen, and only once grow lights are found out', () => {
    const t = kitchen();
    expect(roomAt(board(t).d, objectOf(t, 'stove').tile)?.use).toBe('kitchen');
    const made = eventsOf(t.until(() => t.b.objects.some((o) => o.makes === 'luxuryMeal') && have(t, 'luxuryMeal') > 0, 4 * HOUR), 'device.made');
    expect(made.map((e) => e.item)).toEqual(['luxuryMeal']);
    const open = kitchen(false);
    expect([nextPiece(board(open), objectOf(open, 'stove')).why, deviceStatus(board(open), objectOf(open, 'stove'))]).toEqual(['noKitchen', 'noKitchen']);
    open.run(2 * HOUR);
    expect(have(open, 'luxuryMeal')).toBe(0);
    const early = kitchen(true, {}, { research: [] });
    expect(nextPiece(board(early), objectOf(early, 'stove')).why).toBe('enough');
    expect(early.reason({ type: 'target.set', item: 'luxuryMeal', amount: 5, noLimit: false })).toBe('needsResearch');
  });

  it('one that is begun is finished when the room is no kitchen any more', () => {
    const t = kitchen();
    const stove = objectOf(t, 'stove');
    t.until(() => stove.progress > 0, 4 * HOUR);
    expect(stove.makes).toBe('luxuryMeal');
    setCrop(t, t.at(6, 6), 'mushroom');
    t.sim.dropDerived(t.world);
    expect(roomAt(board(t).d, stove.tile)?.use).not.toBe('kitchen');
    t.until(() => have(t, 'luxuryMeal') > 0, 4 * HOUR);
    t.run(HOUR);
    expect(have(t, 'luxuryMeal')).toBe(1);
    expect(stove.progress).toBe(0);
  });

  it('a stove fetches only for what it can begin where it stands, and has the rest for', () => {
    // In the open room, or without a potato, only the simple meal can be made: the other mushrooms stay where all can take them.
    const { takes } = B.objects.stove!.device!.recipes!.simpleMeal!;
    for (const [closed, potatoes] of [[false, 6], [true, 0]] as const) {
      const t = kitchen(closed);
      const stove = objectOf(t, 'stove');
      for (const [item, n] of Object.entries(stove.holds)) t.b.used[item] = (t.b.used[item] ?? 0) + n!;
      stove.holds = {};
      give(t, { tile: t.at(1, 5) }, 'mushroom', 14);
      if (potatoes > 0) give(t, { tile: t.at(2, 5) }, 'potato', potatoes);
      t.step({ type: 'target.set', item: 'simpleMeal', amount: 1, noLimit: false });
      let most = 0;
      t.until(() => {
        most = Math.max(most, inside(board(t), stove, 'mushroom'));
        return have(t, 'simpleMeal') > 0;
      }, 6 * HOUR);
      expect(have(t, 'simpleMeal')).toBe(1);
      expect(most).toBe(takes.mushroom);
    }
  });

  it('without a limit it fetches no more than goes with the potatoes', () => {
    const t = kitchen();
    const stove = objectOf(t, 'stove');
    for (const [item, n] of Object.entries(stove.holds)) t.b.used[item] = (t.b.used[item] ?? 0) + n!;
    stove.holds = {};
    for (const key of Object.keys(t.b.stock)) for (const item of ['mushroom', 'potato']) {
      const n = t.b.stock[key]?.[item] ?? 0;
      if (n === 0) continue;
      t.b.used[item] = (t.b.used[item] ?? 0) + n;
      delete t.b.stock[key]![item];
      delete t.b.fresh[key]?.[item];
    }
    const { takes } = B.objects.stove!.device!.recipes!.luxuryMeal!;
    give(t, { tile: t.at(1, 5) }, 'mushroom', 14);
    give(t, { tile: t.at(2, 5) }, 'potato', takes.potato!);
    t.step({ type: 'target.set', item: 'luxuryMeal', amount: 1, noLimit: true });
    let most = 0;
    t.until(() => {
      most = Math.max(most, inside(board(t), stove, 'mushroom'));
      return have(t, 'luxuryMeal') > 0;
    }, 8 * HOUR);
    expect(most).toBe(takes.mushroom);
  });

  it('waits while food is short', () => {
    const t = kitchen();
    for (const key of Object.keys(t.b.stock)) if (t.b.stock[key]!.preservedMeal) {
      t.b.used.preservedMeal = (t.b.used.preservedMeal ?? 0) + t.b.stock[key]!.preservedMeal!;
      delete t.b.stock[key];
      delete t.b.fresh[key];
    }
    t.step({ type: 'target.set', item: 'simpleMeal', amount: 2, noLimit: false });
    const made = eventsOf(t.until(() => have(t, 'simpleMeal') > 0, 4 * HOUR), 'device.made');
    expect(made.map((e) => e.item)).toEqual(['simpleMeal']);
  });
});

describe('eating it', () => {
  const table = (goods: Record<string, number>): Bench => {
    const t = bench(1, { era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], targets: {}, goods } });
    for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
    setAll(t, { hunger: 100, rest: 100 });
    return t;
  };

  it('the switch comes with the project', () => {
    const t = table({});
    t.b.research.done = [];
    const { id } = t.b.otters[0]!;
    expect(t.reason({ type: 'otter.diet', otter: id, diet: 'luxury' })).toBe('needsResearch');
    t.b.research.done.push('growLights');
    t.step({ type: 'otter.diet', otter: id, diet: 'luxury' });
    expect(t.b.otters[0]!.diet).toBe('luxury');
  });

  it('starts before it is hungry when there is one, and not while it still thinks of the last', () => {
    const t = table({ luxuryMeal: 1, fineMeal: 3 });
    const o = t.b.otters[0]!;
    o.diet = 'luxury';
    o.hunger = LUXURY.early!.at + 0.5;
    expect(mealDue(board(t), o)).toBe(false);
    o.hunger = LUXURY.early!.at;
    expect([mealDue(board(t), o), chooseFood(board(t), o, o)?.item]).toEqual([true, 'luxuryMeal']);
    remember(board(t), o, 'luxuryMeal');
    expect(mealDue(board(t), o)).toBe(false);
    o.hunger = LUXURY.startAt;
    expect(mealDue(board(t), o)).toBe(true);
    const none = table({ fineMeal: 3 });
    Object.assign(none.b.otters[0]!, { diet: 'luxury', hunger: LUXURY.early!.at });
    expect(mealDue(board(none), none.b.otters[0]!)).toBe(false);
  });

  it('lifts the mood, and stands over the memory of a fine meal in both orders', () => {
    const t = table({});
    const [o, q] = t.b.otters as [typeof t.b.otters[0], typeof t.b.otters[0]];
    const kept = (x: typeof o): string[] => x!.memories.map((m) => m.id);
    remember(board(t), o!, 'fineMeal');
    remember(board(t), o!, 'luxuryMeal');
    expect(kept(o)).toEqual(['luxuryMeal']);
    remember(board(t), q!, 'luxuryMeal');
    remember(board(t), q!, 'fineMeal');
    expect(kept(q)).toEqual(['luxuryMeal']);
  });

  it('counts as food only for those who eat it', () => {
    const t = table({ luxuryMeal: 6, simpleMeal: 3 });
    const [a] = t.b.otters;
    const per = D.food.perDay;
    const [luxury, simple] = [6 * D.items.luxuryMeal!.nutrition, 3 * D.items.simpleMeal!.nutrition];
    expect(foodDays(board(t))).toBeCloseTo(simple / (3 * per), 9);
    // One takes them: the simple ones are left to the two others.
    a!.diet = 'luxury';
    expect(foodDays(board(t))).toBeCloseTo(Math.min(simple / (2 * per), (luxury + simple) / (3 * per)), 9);
    for (const o of t.b.otters) o.diet = 'luxury';
    expect(foodDays(board(t))).toBeCloseTo((luxury + simple) / (3 * per), 9);
    // Nothing else aboard: the crew is told, and the sign says that there is none.
    const bare = bench(1, { start: { ...HOUSE, hour: B.time.workFrom, crops: [], targets: {}, goods: { luxuryMeal: 12 } } });
    setAll(bare, { hunger: 100, rest: 100 });
    bare.run(HOUR);
    expect([foodDays(board(bare)), bare.b.foodTold.crisis]).toEqual([0, true]);
  });

  it('a surplus of them that nobody eats does not stand in for the plain dish', () => {
    const t = kitchen();
    for (const key of Object.keys(t.b.stock)) for (const item of ['preservedMeal']) {
      const n = t.b.stock[key]?.[item] ?? 0;
      if (n === 0) continue;
      t.b.used[item] = (t.b.used[item] ?? 0) + n;
      delete t.b.stock[key]![item];
      delete t.b.fresh[key]?.[item];
    }
    give(t, { tile: t.at(2, 5) }, 'luxuryMeal', 3);
    t.step({ type: 'target.set', item: 'luxuryMeal', amount: 0, noLimit: false }, { type: 'target.set', item: 'simpleMeal', amount: 2, noLimit: false });
    expect([plainOnly(board(t)), wanted(board(t), 'simpleMeal')]).toEqual([true, true]);
    // For a crew that eats them all they are food like any other.
    for (const o of t.b.otters) o.diet = 'luxury';
    expect([plainOnly(board(t)), wanted(board(t), 'simpleMeal')]).toEqual([true, false]);
  });

  it('nobody else touches one, even when nothing else is left', () => {
    const t = table({ luxuryMeal: 3 });
    t.b.otters.forEach((o, i) => (o.diet = i === 0 ? 'normal' : 'sparing'));
    setAll(t, { hunger: 0 });
    for (const o of t.b.otters) expect(chooseFood(board(t), o, o)).toBeNull();
    t.run(HOUR);
    expect(have(t, 'luxuryMeal')).toBe(3);
  });
});
