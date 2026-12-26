/** Whoever follows the advice before the dark reaches the light, and is never told on the way that fuel is short. */
import { beforeAll, describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../config';
import { readBattle } from '../sim/battle/battle';
import { calendarTick, hourTicks, skyAt } from '../sim/battle/calendar';
import { fuelFallsShort, fuelPlan, type FuelPlan } from '../sim/battle/era';
import { bench, CORNERS, DRIVING, eventsOf, setHour, type Bench } from '../sim/battle/testHelpers';
import { setLang } from './i18n';
import { against, leavesNow } from './timeWords';

const B = battleConfig.battle;
/** One dark day is as good as four for this. */
const era: BattleConfig['era'] = { ...B.era, darkDays: 1 };
const DRIVE = era.darkDays * B.time.hoursPerDay;
const DARK = era.lightDays * B.time.hoursPerDay;
beforeAll(() => setLang('en'));

const plan = (t: Bench): FuelPlan => fuelPlan(readBattle(t.sim, t.world)!, skyAt(t.config, calendarTick(t.b, t.world.clock)));

/** A machine at the first warning, with so many hours of fuel, that nobody adds to. */
const atWarning = (hours: number): Bench => {
  const pieces = Math.round(hours * DRIVING);
  const store = Math.min(B.fuel.capacity, pieces);
  const start = { ...CORNERS, objects: CORNERS.objects.filter((o) => o.def !== 'mill'), fuel: store, goods: { shale: pieces - store, preservedMeal: 40 } };
  const t = bench(5, { era, start });
  setHour(t, DARK - era.warningHours);
  t.step();
  return t;
};

/** Off, and through the dark: how often the line looked short on the way, and what was said. */
const leave = (t: Bench): { short: number; told: number; least: number } => {
  const out = { short: 0, told: 0, least: Infinity };
  t.step({ type: 'travel.set', moving: true });
  let alarmed = false;
  while (t.b.era.survived === 0 && !t.world.over) {
    const events = t.step();
    if (eventsOf(events, 'era.light').length > 0) break;
    out.told += eventsOf(events, 'era.short').length;
    const { have, need } = plan(t);
    const said = against(have, need);
    const sky = skyAt(t.config, calendarTick(t.b, t.world.clock));
    alarmed = fuelFallsShort(readBattle(t.sim, t.world)!, sky, alarmed);
    if (!sky.dark) continue;
    if (said.have < said.need || alarmed) out.short++;
    out.least = Math.min(out.least, have - need);
  }
  expect(t.world.over).toBeNull();
  expect(t.b.era.survived).toBe(1);
  return out;
};

describe('the advice before the dark, followed', () => {
  const fold = B.travel.foldSeconds / B.time.hourSeconds;
  const spare = era.spareHours;
  /** What it takes to stand until the last moment and be off: folding, and what the generator burns until then. */
  const last = fold + ((era.warningHours - fold) * B.growth.tiers[0]!.burns) / DRIVING;
  // Hours over the drive itself, and what is said at the first warning.
  const cases: [name: string, over: number, first: FuelPlan['advice'], at: 'first' | 'last'][] = [
    ['leave, at once', era.warningHours + spare + 0.1, 'leave', 'first'],
    ['leave, at the last moment', era.warningHours + spare + 0.1, 'leave', 'last'],
    ['wait, then leave at once', spare + last + 0.3, 'wait', 'first'],
    ['only just, as soon as it may', last + 0.3, 'tight', 'first'],
    ['only just, at the last moment', last + 0.3, 'tight', 'last'],
    ['only just, with the least there can be', Math.ceil(last * DRIVING) / DRIVING, 'tight', 'first'],
  ];
  it.each(cases)('%s', (_, over, first, at) => {
    const t = atWarning(DRIVE + over);
    expect(plan(t).advice).toBe(first);
    t.until(() => leavesNow(plan(t)), era.warningHours * hourTicks(t.config));
    if (at === 'last') t.run(plan(t).ticks);
    expect(leavesNow(plan(t))).toBe(true);
    const way = leave(t);
    expect(way).toMatchObject({ short: 0, told: 0 });
    // What was called fuel to spare is there until the light.
    if (first !== 'tight') expect(way.least).toBeGreaterThan(spare - 0.01);
  });
});
