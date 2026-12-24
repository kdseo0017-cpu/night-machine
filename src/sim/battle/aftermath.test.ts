/** After a raid the crew mends first and rests then, whatever the hour (docs/DECISIONS.md, addendum 19). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../../config';
import { BARE, bench, fell, HOUSE, setAll, setHour, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
/** The nearest edges of the hull that carry no turret and no door, eight of them. */
const DENTED = [[1, 0], [3, 0], [5, 0], [0, 2], [0, 5], [8, 3], [2, 8], [4, 8]] as const;

/** The house as a raid of that hour leaves it: everybody in gear, the lever just up again. */
function after(hour: number, { stone = 60, rest = 60 } = {}): Bench {
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, crops: [], goods: { stone, steel: 40, preservedMeal: 15 } } });
  setHour(t, hour);
  setAll(t, { hunger: 60, rest, outfit: 'gear' });
  return t;
}
const dent = (t: Bench, all: number): void => {
  for (const [x, y] of DENTED) t.b.damage[String(t.at(x, y))] = Math.round(all / DENTED.length);
};
const whole = (t: Bench): boolean => Object.keys(t.b.damage).length === 0 && Object.values(t.world.state.map.base).every((x) => !x.wrecked) && Object.values(t.world.state.map.mount).every((x) => !x.wrecked);
/** Is there a repair that nobody is at or brings goods for? */
const open = (t: Bench): boolean => t.b.jobs.some((j) => j.otter < 0 && !t.b.otters.some((o) => o.haul?.to.at === 'job' && o.haul.to.id === j.id));
/** Goes on until everything is whole; true when nobody went to bed while there was a place left to mend. */
const mendsFirst = (t: Bench, limit: number): boolean => {
  let slept = false;
  let resting: number[] = [];
  t.until(() => {
    const now = t.b.otters.filter((o) => o.asleep || o.bed >= 0).map((o) => o.id);
    if (open(t)) slept ||= now.some((id) => !resting.includes(id));
    resting = now;
    return whole(t);
  }, limit);
  return !slept;
};

describe('after a raid', () => {
  it('that ended at 19:12 with eight dented walls all are whole before anybody lies down', () => {
    const t = after(19.2);
    dent(t, 1064);
    expect(mendsFirst(t, HOUR)).toBe(true);
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    // The gear goes back afterwards, and the night is for sleep.
    t.until(() => t.b.otters.every((o) => o.outfit === 'work' && o.swapping === 0), HOUR);
    t.until(() => t.b.otters.every((o) => o.asleep), 6 * HOUR);
  });

  it('that ended at 22:30 with a fallen wall it stands again the same night, by tired otters too', () => {
    const t = after(22.5, { rest: B.day.rest.tired - 10 });
    dent(t, 600);
    t.step({ type: 'debug.wreck', tile: t.at(6, 0) });
    expect(mendsFirst(t, 2 * HOUR)).toBe(true);
    t.until(() => t.b.otters.every((o) => o.asleep), 2 * HOUR);
  });

  it('nobody waits for goods that are not there', () => {
    const t = after(22.5, { stone: 0 });
    t.step({ type: 'debug.wreck', tile: t.at(6, 0) });
    t.until(() => t.b.otters.every((o) => o.asleep), HOUR);
    expect(whole(t)).toBe(false);
  });

  it('a fallen wall comes first, then a fallen turret, then the dent with the least health left', () => {
    const t = after(20);
    for (const o of t.b.otters.slice(1)) for (const c of COLUMNS) o.marks[c] = 'never';
    dent(t, 400);
    const [weak, mid] = [t.at(2, 8), t.at(0, 5)];
    t.b.damage[String(weak)] = B.structures.wall!.hp - 5;
    t.b.damage[String(mid)] = B.structures.wall!.hp - 50;
    t.step({ type: 'debug.wreck', tile: t.at(8, 0) });
    t.step({ type: 'debug.wreck', tile: t.at(6, 0) });
    const order: string[] = [];
    t.until(() => {
      const job = t.b.jobs.find((j) => j.id === t.b.otters[0]!.job);
      const now = job ? `${job.layer} ${job.tile}` : '';
      if (now && order.at(-1) !== now) order.push(now);
      return whole(t);
    }, 6 * HOUR);
    expect(order.map((x) => x.split(' ')[0]).slice(0, 3)).toEqual(['base', 'base', 'mount']);
    expect(order.slice(3, 5)).toEqual([`base ${weak}`, `base ${mid}`]);
  });

  it('one that is down is cared for before any wall', () => {
    const t = after(20);
    dent(t, 1064);
    const [patient, ...crew] = t.b.otters as [Otter, ...Otter[]];
    fell(t, patient);
    let mended = false;
    t.until(() => {
      const helped = patient.bed >= 0;
      if (!helped && !crew.some((o) => o.care?.patient === patient.id)) mended ||= crew.every((o) => o.job >= 0);
      return helped;
    }, HOUR);
    expect(mended).toBe(false);
  });

  it('wakes nobody, and is not for one on rest cure or without the mark', () => {
    const t = after(23);
    setAll(t, { outfit: 'work', rest: 30 });
    t.until(() => t.b.otters.every((o) => o.asleep), HOUR);
    dent(t, 1064);
    t.run(HOUR);
    expect(t.b.otters.every((o) => o.asleep)).toBe(true);

    const u = after(20);
    dent(u, 1064);
    u.b.otters[0]!.activity = 'cure';
    u.b.otters[1]!.marks.construction = 'never';
    const worked = new Set<number>();
    u.until(() => {
      for (const o of u.b.otters) if (o.job >= 0) worked.add(o.id);
      return whole(u);
    }, 2 * HOUR);
    expect([...worked]).toEqual([u.b.otters[2]!.id]);
  });

  it('one otter at each place; whoever finds none has its evening', () => {
    const t = after(20);
    t.b.damage[String(t.at(4, 0))] = B.structures.wall!.hp - 1;
    t.step();
    t.run(t.seconds(1));
    expect(t.b.otters.filter((o) => o.job >= 0)).toHaveLength(1);
  });
});
