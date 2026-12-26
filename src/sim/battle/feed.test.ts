/** The line about ore in the window about the dark era: how long what is aboard feeds the smelters. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type Skill } from '../../config';
import { hashWorld } from '../../core/serialize';
import { readBattle } from './battle';
import { feedOf, rawKinds } from './feed';
import { BARE, bench, give, HOUSE, putObject, type Bench } from './testHelpers';

const B = battleConfig.battle;
const def = B.objects.smelter!.device!;
const { item, per } = def.takes!;
const HOURS = B.time.workTo - B.time.workFrom;
const N = 3 * def.takes!.room;

/** A house with so many smelters; only the first `hands` otters may work there, all at the level whose speed is 1. */
function house(smelters: number, hands: number): Bench {
  const t = bench(1, { ...BARE, start: { ...HOUSE, crops: [], goods: {}, objects: HOUSE.objects.filter((o) => !['freezerRack', 'materialRack', 'stove', 'rig'].includes(o.def)) } });
  const level = B.skills.speed.indexOf(1);
  t.b.otters.forEach((o, i) => {
    for (const c of COLUMNS) o.marks[c] = 'never';
    if (i < hands) o.marks.crafting = 'first';
    o.skills[B.skills.columns.crafting as Skill].level = level;
  });
  for (let i = 0; i < smelters; i++) putObject(t, 'smelter', 5 + i, 6, false);
  return t;
}
const board = (t: Bench) => readBattle(t.sim, t.world)!;
const smelters = (t: Bench) => t.b.objects.filter((o) => o.def === 'smelter');
const days = (t: Bench): number | null => feedOf(board(t), item).days;

describe('how long the ore aboard lasts', () => {
  it('counts what comes out of the ground and is melted, and nothing that is fuel', () => {
    expect(rawKinds(B)).toEqual([item]);
    expect(B.items[item]!.fuel).toBe(0);
  });

  it('is what lies aboard over what one smelter takes in the working hours of an otter', () => {
    const t = house(1, 1);
    give(t, { object: smelters(t)[0]!.id }, item, N);
    expect(feedOf(board(t), item).aboard).toBe(N);
    expect(days(t)).toBeCloseTo(N / (def.perHour * per * HOURS), 6);
  });

  it('counts a second smelter only with a second otter for it', () => {
    const one = house(2, 1);
    const two = house(2, 2);
    for (const t of [one, two]) give(t, { object: smelters(t)[0]!.id }, item, N);
    expect(days(one)! / days(two)!).toBeCloseTo(2, 6);
  });

  it('lets two shifts take turns at one smelter', () => {
    const t = house(1, 2);
    give(t, { object: smelters(t)[0]!.id }, item, N);
    const before = days(t)!;
    t.b.otters[1]!.shift = 'night';
    const own = (h: number): number => (h - B.day.nightShift + B.time.hoursPerDay) % B.time.hoursPerDay;
    const on = (h: number): boolean => h >= B.time.workFrom && h < B.time.workTo;
    const manned = Array.from({ length: B.time.hoursPerDay }, (_, h) => h).filter((h) => on(h) || on(own(h))).length;
    expect(days(t)! / before).toBeCloseTo(HOURS / manned, 6);
  });

  it('says only the amount without a smelter, with all of them off, and with nobody for them', () => {
    const none = house(0, 1);
    expect(feedOf(board(none), item)).toEqual({ aboard: 0, days: null });
    const off = house(1, 1);
    give(off, { object: smelters(off)[0]!.id }, item, N);
    smelters(off)[0]!.on = false;
    expect(feedOf(board(off), item)).toEqual({ aboard: N, days: null });
    const nobody = house(1, 0);
    give(nobody, { object: smelters(nobody)[0]!.id }, item, N);
    expect(feedOf(board(nobody), item)).toEqual({ aboard: N, days: null });
  });

  it('changes nothing in the world', () => {
    const t = house(2, 2);
    const before = hashWorld(t.world);
    feedOf(board(t), item);
    expect(hashWorld(t.world)).toBe(before);
  });
});
