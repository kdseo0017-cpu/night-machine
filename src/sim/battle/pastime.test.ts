/** What otters do with nothing to do, on the road, and in the nights of the dark era (docs/DECISIONS.md, addendum 19). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS } from '../../config';
import { calendarTick, dutyOf } from './calendar';
import { checkBattle } from './invariants';
import { isThere, isStoker } from './pastime';
import { readBattle, type Board } from './battle';
import { BARE, bench, eventsOf, give, have, HOUSE, objectOf, putBuilding, putObject, setAll, setHour, store, type Bench, rolling } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const DARK = B.era.lightDays * B.time.hoursPerDay;
const { idle } = B.day;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const tile = (t: Bench, o: Otter): number => o.y * t.world.state.map.width + o.x;
const duty = (t: Bench, o: Otter) => dutyOf(t.config, calendarTick(t.b, t.world.clock), o);

/** The house, its goods in the racks, and nobody who takes any work. */
function lazy(hour: number, over: Partial<typeof B> = {}, goods = HOUSE.goods): Bench {
  const t = bench(3, { ...BARE, era: { ...B.era, on: false }, ...over, start: { ...HOUSE, hour: 7, crops: [], fuel: B.fuel.capacity, goods } });
  setHour(t, hour);
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
  return t;
}

describe('an otter with nothing to do', () => {
  it('goes from place to place, never the same one twice, and stays as long as it should', () => {
    const t = lazy(8);
    const stays = new Map<number, { spot: number; since: number }>();
    const lengths: number[] = [];
    let still = 0;
    t.run(1);
    for (let i = 0; i < 6 * HOUR; i++) {
      t.step();
      for (const o of t.b.otters) {
        if (!o.idle && o.cost === 0 && !o.meal) still++;
        if (!isThere(board(t), o)) continue;
        const was = stays.get(o.id);
        if (was?.spot === o.idle!.spot) continue;
        stays.set(o.id, { spot: o.idle!.spot, since: t.world.clock.tick });
        if (was) lengths.push((t.world.clock.tick - was.since) / t.config.tickRate);
      }
    }
    expect(lengths.length).toBeGreaterThan(12);
    // The way to the next place comes on top; a mate that leaves ends a talk early.
    expect(Math.max(...lengths)).toBeLessThan(idle.stay.to + 10);
    expect(still).toBeLessThan(6 * HOUR * 0.02 * t.b.otters.length);
  });

  it('passes its time in the narrowest base too: in a passage, or just where it stands', () => {
    // Free floor beside the generator, all else walled up; at least a tile for each.
    for (const free of [3, 4, 6]) {
      const t = lazy(19.5, {}, {});
      const { width } = t.world.state.map;
      t.b.objects.splice(0, t.b.objects.length, ...t.b.objects.filter((o) => B.objects[o.def]!.fuelStore));
      t.b.objectsRev++;
      const heart = t.b.objects[0]!;
      const row = Array.from({ length: free }, (_, i) => heart.tile - width + i - 1);
      t.b.otters.forEach((o, i) => {
        const tile = row[i % free]!;
        Object.assign(o, { idle: null, post: -1, x: tile % width, y: Math.floor(tile / width), toX: tile % width, toY: Math.floor(tile / width), cost: 0, progress: 0 });
      });
      for (let y = 1; y < B.deck.size - 1; y++) for (let x = 1; x < B.deck.size - 1; x++) if (!row.includes(t.at(x, y)) && board(t).d.objectOn[t.at(x, y)] === -1) putBuilding(t, 'wall', x, y);
      let [idles, looks] = [0, 0];
      for (let i = 0; i < 2 * HOUR; i++) {
        t.step();
        looks += t.b.otters.length;
        idles += t.b.otters.filter((o) => o.idle).length;
      }
      expect([free, idles / looks > 0.9]).toEqual([free, true]);
    }
  });

  it('keeps its seat when a raid is called in a pause, and gets up with the first tick', () => {
    const t = lazy(19);
    const sitting = (): number => t.b.otters.filter((o) => o.idle && idle.pastimes[o.idle.act]?.sits).length;
    expect(t.until(() => sitting() > 0, 4 * HOUR)).toBeTruthy();
    const seats = sitting();
    expect(t.sim.order(t.world, [{ type: 'debug.raid', count: 1 }]).rejected).toEqual([]);
    expect([sitting(), checkBattle(t.world, t.config, false)]).toEqual([seats, []]);
    t.step();
    expect([t.b.raid !== null, sitting()]).toEqual([true, 0]);
  });

  it('stays on its feet in working hours, and sits down in the evening only', () => {
    const acts = (hour: number): Set<string> => {
      const t = lazy(hour);
      const out = new Set<string>();
      t.run(1);
      for (let i = 0; i < 2.5 * HOUR; i++) {
        t.step();
        for (const o of t.b.otters) if (o.idle && isThere(board(t), o)) out.add(o.idle.act);
      }
      return out;
    };
    const sits = (act: string): boolean => idle.pastimes[act]!.sits;
    expect([...acts(8)].filter(sits)).toEqual([]);
    expect([...acts(19)].some(sits)).toBe(true);
  });

  it('two near each other turn face to face', () => {
    const t = lazy(8);
    t.until(() => t.b.otters.some((o) => o.idle !== null && o.idle.mate >= 0), 4 * HOUR);
    const one = t.b.otters.find((o) => o.idle && o.idle.mate >= 0)!;
    const other = t.b.otters.find((o) => o.id === one.idle!.mate)!;
    expect([one.idle!.face, other.idle!.face]).toEqual([tile(t, other), tile(t, one)]);
  });

  it('plays at the pebble board in its free time, two at a time, and it moves no gauge', () => {
    const t = lazy(19);
    const id = putObject(t, 'pebbleBoard', 2, 5);
    const { tile: at } = t.b.objects.find((o) => o.id === id)!;
    const bare = lazy(19);
    let most = 0;
    let watched = false;
    for (let i = 0; i < 2 * HOUR; i++) {
      t.step();
      bare.step();
      const playing = t.b.otters.filter((o) => o.idle?.act === 'play' && isThere(board(t), o));
      most = Math.max(most, playing.length);
      watched ||= t.b.otters.some((o) => o.idle?.act === 'watchGame');
      for (const o of playing) expect(o.idle!.face).toBe(at);
    }
    expect([most, watched]).toEqual([B.objects.pebbleBoard!.players, true]);
    expect(t.b.otters.map((o) => [o.mood, o.memories.map((m) => m.id)])).toEqual(bare.b.otters.map((o) => [o.mood, o.memories.map((m) => m.id)]));
  });

  it('drops it at once for work, and nothing is used up by it', () => {
    const t = lazy(8);
    t.run(HOUR);
    const goods = Object.keys(B.items).filter((x) => !B.items[x]!.fuel).map((item) => have(t, item));
    t.run(2 * HOUR);
    expect(Object.keys(B.items).filter((x) => !B.items[x]!.fuel).map((item) => have(t, item))).toEqual(goods);
    for (const o of t.b.otters) o.marks.construction = 'normal';
    t.step({ type: 'build.place', def: 'materialRack', tile: t.at(4, 6), turned: false });
    t.until(() => t.b.otters.some((o) => o.haul !== null || o.job >= 0), t.seconds(2));
    expect(t.b.otters.filter((o) => o.haul || o.job >= 0).every((o) => o.idle === null)).toBe(true);
  });
});

describe('on the road', () => {
  const road = (hour = 8): Bench => {
    const t = lazy(hour);
    rolling(t);
    return t;
  };
  const posts = (t: Bench): string[] => t.b.otters.map((o) => o.idle?.act ?? '').sort();

  it('the posts are filled in their order: generator, look-out ahead, round', () => {
    const t = road();
    t.until(() => t.b.otters.every((o) => o.idle), t.seconds(5));
    expect(posts(t)).toEqual([...idle.posts.map((x) => x.id)].sort());
    t.run(t.seconds(20));
    const guard = t.b.otters.find((o) => o.idle?.act === idle.posts[1]!.id)!;
    // A firing step on the leading side is there.
    expect([tile(t, guard), guard.idle!.face]).toEqual([t.at(7, 4), t.at(8, 4)]);
    const walked = new Set<number>();
    const round = t.b.otters.find((o) => o.idle?.act === idle.posts[2]!.id)!;
    t.run(1);
    for (let i = 0; i < t.seconds(40); i++) {
      t.step();
      walked.add(tile(t, round));
    }
    expect(walked.size).toBeGreaterThan(12);
  });

  it('ordinary refuelling goes to the stoker, and other work to the others first', () => {
    const t = road();
    for (const o of t.b.otters) Object.assign(o.marks, { hauling: 'normal', construction: 'normal' });
    t.until(() => t.b.otters.every((o) => o.idle), t.seconds(8));
    const stoker = t.b.otters.find((o) => isStoker(board(t), o))!;
    t.step({ type: 'build.place', def: 'materialRack', tile: t.at(4, 6), turned: false });
    t.until(() => t.b.jobs.length === 0 || t.b.otters.some((o) => o.haul), t.seconds(10));
    expect(stoker.idle?.act).toBe(idle.posts[0]!.id);
    t.until(() => t.b.jobs.length === 0 && t.b.otters.every((o) => o.idle), HOUR);
    const now = t.b.otters.find((o) => isStoker(board(t), o))!;
    const tank = objectOf(t, 'fuelTank');
    give(t, { object: tank.id }, B.fuel.item, 100);
    const heart = objectOf(t, 'heart');
    const burn = store(t) - B.fuel.capacity * B.fuel.refillBelow + 1;
    heart.holds[B.fuel.item]! -= burn;
    t.b.used[B.fuel.item] = (t.b.used[B.fuel.item] ?? 0) + burn;
    t.until(() => t.b.otters.some((o) => o.haul), t.seconds(10));
    expect(t.b.otters.filter((o) => o.haul).map((o) => o.id)).toEqual([now.id]);
  });
});

describe('the nights of the dark era', () => {
  it('have somebody up most of the time, nobody below the safe line for it, and no work is lost by it', () => {
    /** Hours of the first dark night with somebody up, the least rest while on watch, and the hours of work slept through next day. */
    const night = (early: number, keep: number): { up: number; least: number; late: number; lowest: number } => {
      const t = bench(1, { ...BARE, raids: { ...B.raids, on: false }, era: { ...B.era, watch: { early, keep } }, start: { ...HOUSE, hour: 7, crops: [], fuel: B.fuel.capacity, goods: { stone: 60, steel: 60, preservedMeal: 15 } } });
      give(t, { object: objectOf(t, 'fuelTank').id }, B.fuel.item, 200);
      setHour(t, DARK + 7);
      rolling(t);
      setAll(t, { hunger: 100, rest: 95 });
      let [up, late, looks] = [0, 0, 0];
      let least = 100;
      let lowest = 100;
      for (let i = 0; i < 36 * HOUR; i++) {
        t.step();
        const hour = (calendarTick(t.b, t.world.clock) / HOUR) % 24;
        if (hour >= B.time.bed || hour < B.time.wake) {
          looks++;
          up += t.b.otters.some((o) => !o.asleep && o.bed < 0) ? 1 : 0;
        }
        const keeper = t.b.otters.find((o) => o.id === t.b.era.keeper);
        if (keeper) least = Math.min(least, keeper.rest);
        lowest = Math.min(lowest, ...t.b.otters.map((o) => o.rest));
        // The evening before is not counted: whoever lies down early had nothing to do.
        if (i > 20 * HOUR) for (const o of t.b.otters) if (o.asleep && duty(t, o) === 'work') late++;
      }
      return { up: up / looks, least, late: late / HOUR, lowest };
    };
    const { early, keep } = B.era.watch;
    const watched = night(early, keep);
    expect(watched.up).toBeGreaterThan(0.8);
    expect(watched.least).toBeGreaterThanOrEqual(keep - 1);
    expect(watched.lowest).toBeGreaterThan(B.day.rest.low);
    // Without an early sleep the night is empty for the most part.
    expect(night(B.time.bed - 0.1, 99).up).toBeLessThan(watched.up / 2);
    // At most one otter-hour in twenty of the next day's work.
    expect(watched.late).toBeLessThan((B.start.otters.length * 12) / 20);
  });

  it('one that goes down on its watch keeps it no more', () => {
    const t = bench(1, { ...BARE, start: { ...HOUSE, hour: 7, crops: [], fuel: B.fuel.capacity, goods: { preservedMeal: 15 } } });
    setHour(t, DARK + B.time.hoursPerDay - 1);
    rolling(t);
    setAll(t, { hunger: 100, rest: 95 });
    t.until(() => t.b.era.keeper >= 0, HOUR);
    const keeper = t.b.otters.find((o) => o.id === t.b.era.keeper)!;
    Object.assign(keeper, { hunger: 0, malnutrition: 0.99999 });
    // The bench looks after every tick whether the watch is kept by one that is up.
    t.until(() => keeper.down, HOUR);
    expect(t.b.era.keeper).not.toBe(keeper.id);
  });

  it('are watched from the first one on, after a last evening in the light, and up to the hour of the light', () => {
    const day = B.time.hoursPerDay;
    for (const [from, to] of [[DARK, DARK + B.time.wake], [DARK + (B.era.darkDays - 1) * day + B.time.bed, DARK + B.era.darkDays * day]] as const) {
      const t = bench(1, { ...BARE, start: { ...HOUSE, hour: 7, crops: [], fuel: B.fuel.capacity, goods: { stone: 60, steel: 60, preservedMeal: 15 } } });
      give(t, { object: objectOf(t, 'fuelTank').id }, B.fuel.item, 200);
      // From the morning before; it leaves half an hour before the dark at the latest.
      setHour(t, Math.floor((from - 1) / day) * day + 7);
      if (t.b.era.dark || from > DARK) rolling(t);
      setAll(t, { hunger: 100, rest: 95 });
      const hour = (): number => calendarTick(t.b, t.world.clock) / HOUR;
      let [up, looks] = [0, 0];
      while (hour() < to) {
        const leaves = from === DARK && t.b.travel.phase === 'anchored' && !t.b.travel.leaving && hour() >= DARK - 0.5;
        t.step(...(leaves ? [{ type: 'travel.set', moving: true } as const] : []));
        if (hour() < from) continue;
        looks++;
        up += t.b.otters.some((o) => !o.asleep && o.bed < 0) ? 1 : 0;
      }
      expect(up / looks).toBeGreaterThan(0.6);
    }
  });

  it('send nobody to bed while all are kept awake before the dark', () => {
    const t = bench(1, { ...BARE, start: { ...HOUSE, hour: 7, crops: [], fuel: B.fuel.capacity, goods: { preservedMeal: 15 } } });
    setHour(t, DARK - B.era.warningHours);
    setAll(t, { hunger: 100, rest: 60 });
    t.b.era.early = t.b.otters[0]!.id;
    const events = t.run(Math.floor((B.era.warningHours * HOUR) / 2));
    expect(eventsOf(events, 'otter.woke')).toEqual([]);
    expect(t.b.otters.every((o) => !o.asleep && o.bed < 0)).toBe(true);
  });
});
