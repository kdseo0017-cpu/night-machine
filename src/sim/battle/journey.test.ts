/** Driving, the calendar, when raids come and how large, and the dark era. Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type GameConfig } from '../../config';
import { bindRng } from '../../core/rng';
import { readBattle } from './battle';
import { calendarTick, dayTicks, hourTicks, skyAt } from './calendar';
import { departLeft, fuelGoal, fuelPlan, standLeft, type FuelPlan } from './era';
import { breakCost } from './monsters';
import { STRAIGHT_STEP } from '../pathfinding/types';
import { nextAlarm, signalGain } from './raid';
import { DRIVING, CORNERS, bench, disarm, eventsOf, give, setHour, stageRaid, store, type Bench, BARE, rolling } from './testHelpers';
import { onGround } from './travel';

const B = battleConfig.battle;
const HOUR = hourTicks(battleConfig);
const DAY = dayTicks(battleConfig);
const DARK = B.era.lightDays * B.time.hoursPerDay;
const LIGHT = DARK + B.era.darkDays * B.time.hoursPerDay;
const RAIDS: Partial<BattleConfig> = { raids: B.raids };

/** One tank has room for the whole dark era: what these tests look at is the fuel, not where it lies. */
const DEEP: Partial<BattleConfig> = { objects: { ...B.objects, fuelTank: { ...B.objects.fuelTank!, tankVolume: 2 * fuelGoal(B) * DRIVING } } };

const drive = (t: Bench): void => {
  t.step({ type: 'travel.set', moving: true });
  t.until(() => t.b.travel.phase === 'moving', t.seconds(B.travel.foldSeconds) + 2);
};
/** A bench just before an hour of the calendar, with enough fuel to drive. */
const at = (hour: number, over: Partial<BattleConfig> = {}): Bench => {
  const t = bench(1, { start: { ...CORNERS, fuel: B.fuel.capacity }, ...over });
  setHour(t, hour);
  return t;
};

describe('decided numbers (docs/DECISIONS.md)', () => {
  it('are pinned here and nowhere else', () => {
    expect([B.travel.speed, B.travel.foldSeconds, B.travel.lowerSeconds, B.era.graceSeconds, B.era.creditSeconds]).toEqual([1.5, 5, 5, 15, 30]);
    expect([B.era.lightDays, B.era.darkDays, B.era.warningHours, B.era.noticeHours]).toEqual([24, 4, 2, 24]);
    expect(B.raids).toMatchObject({ gapDays: { from: 3, to: 5 }, quietHours: 12, chance: 0.15, signal: { outputPer: 2.5, perModule: 3, perOtter: 2, pace: 0.55, fades: 0.04 } });
    expect(B.raids.adjust).toEqual({ stronger: 1.08, weaker: 0.85, min: 0.8, max: 1.3 });
    expect([B.start.signal, B.otter.movingHitShare]).toEqual([48, 0.5]);
  });
});

describe('driving', () => {
  it('folds, drives and lowers in the decided times; the ground passes at the decided speed', () => {
    const t = bench();
    const events = t.step({ type: 'travel.set', moving: true });
    events.push(...t.until(() => t.b.travel.phase === 'moving', t.seconds(10)));
    const [folding, moving] = eventsOf(events, 'travel.changed');
    expect([folding!.phase, moving!.phase]).toEqual(['folding', 'moving']);
    expect(moving!.tick - folding!.tick).toBe(t.seconds(B.travel.foldSeconds) - 1);
    const from = t.b.travel.gone;
    t.run(t.seconds(10));
    expect((t.b.travel.gone - from) / 1000).toBeCloseTo(10 * B.travel.speed, 6);
    expect(t.reason({ type: 'travel.set', moving: true })).toBe('unchanged');
    t.step({ type: 'travel.set', moving: false });
    t.run(t.seconds(B.travel.lowerSeconds));
    expect(t.b.travel.phase).toBe('anchored');
  });

  it('a change of mind takes back only the time already spent', () => {
    const t = bench();
    t.step({ type: 'travel.set', moving: true });
    t.run(t.seconds(1) - 1);
    t.step({ type: 'travel.set', moving: false });
    t.run(t.seconds(1) + 1);
    expect(t.b.travel).toEqual({ phase: 'anchored', left: 0, x: 0, y: 0, gone: 0, step: { dx: 1, dy: 0, done: 0 }, way: null, leaving: false, course: { dx: 1, dy: 0 } });
  });

  it('needs fuel and a raised lever; an empty store lowers the anchor', () => {
    const dry = bench(1, { start: { ...CORNERS, fuel: 0 } });
    expect(dry.reason({ type: 'travel.set', moving: true })).toBe('noFuel');
    const t = bench(1, { start: { ...CORNERS, fuel: 1, goods: {} } });
    drive(t);
    const events = t.until(() => t.b.travel.phase === 'anchored', HOUR);
    expect(eventsOf(events, 'fuel.empty')).toHaveLength(1);
    expect(t.b.used).toEqual({ shale: 1 });
    expect(store(t)).toBe(0);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    expect(t.reason({ type: 'travel.set', moving: true })).toBe('leverDown');
  });

  it('the ground is the same wherever it is seen from: what lies ahead arrives tile by tile', () => {
    const t = bench(7);
    drive(t);
    const rock = (): number[] => {
      const d = readBattle(t.sim, t.world)!.d;
      return [...d.land.keys()].filter((i) => d.land[i] !== 0);
    };
    const before = new Set(rock());
    const gone = Math.floor(t.b.travel.gone / 1000);
    t.until(() => Math.floor(t.b.travel.gone / 1000) === gone + 5, t.seconds(5));
    const { width } = t.world.state.map;
    const after = new Set(rock());
    for (const i of before) if (i % width >= 5) expect(after.has(i - 5)).toBe(true);
    t.sim.dropDerived(t.world);
    expect(new Set(rock())).toEqual(after);
  });

  it('pulling the lever anchors first; the turrets fire once the anchor holds', () => {
    const t = bench(1, { ...BARE });
    drive(t);
    stageRaid(t, [[4, -3]], 1e6);
    const pulled = t.world.clock.tick;
    const events = [...t.step({ type: 'lever.set', down: true }), ...t.run(t.seconds(B.travel.lowerSeconds + 2))];
    const first = eventsOf(events, 'shot').find((e) => e.weapon === 'turret')!;
    expect(first.tick - pulled).toBeGreaterThanOrEqual(t.seconds(B.travel.lowerSeconds) - 1);
    expect(t.b.travel.phase).toBe('anchored');
  });
});

describe('a chase', () => {
  it('monsters catch the running machine from every side, hold on and are dragged along', () => {
    const t = bench(1, { ...BARE });
    disarm(t);
    drive(t);
    const all = stageRaid(t, [[4, -20], [4, 28], [-20, 4], [28, 4]], 1e6);
    t.until(() => all.every((m) => m.role === 'strike'), t.seconds(25));
    const where = all.map((m) => [m.x, m.y]);
    const gone = t.b.travel.gone;
    const hits = eventsOf(t.run(t.seconds(5)), 'wall.struck');
    expect(t.b.travel.gone).toBeGreaterThan(gone);
    expect(all.map((m) => [m.x, m.y])).toEqual(where);
    expect(hits.length).toBeGreaterThanOrEqual(4 * 4);
  });

  it('whoever is on its feet outside falls behind by what the machine drives', () => {
    const t = bench(1, { ...BARE });
    drive(t);
    const [m] = stageRaid(t, [[4, -30]], 1e6);
    m!.wake = 1e9;
    const { x } = m!;
    const gone = Math.floor(t.b.travel.gone / 1000);
    expect(onGround(readBattle(t.sim, t.world)!, m!)).toBe(true);
    t.run(t.seconds(10));
    expect(x - m!.x).toBe(Math.floor(t.b.travel.gone / 1000) - gone);
  });

  it('otters mend at the pace of a raid, and through a breach monsters come in', () => {
    const t = bench(1, { ...BARE });
    disarm(t);
    drive(t);
    const [m] = stageRaid(t, [[4, -1]], 1e6);
    t.until(() => m!.role === 'strike', t.seconds(3));
    const tile = String(t.at(0, 4));
    t.b.damage[tile] = 200;
    t.step({ type: 'repair.order', tile: Number(tile) });
    t.until(() => t.b.damage[tile]! < 200, t.seconds(10));
    const before = t.b.damage[tile]!;
    t.run(t.config.tickRate);
    const shard = B.monsters.shard!;
    expect(before - t.b.damage[tile]!).toBeCloseTo((shard.wallDamage / shard.strikeSeconds) * B.work.repairRatio, 6);
    t.step({ type: 'debug.wreck', tile: t.at(m!.x - t.b.deck.x, 0) });
    t.until(() => m!.inside, t.seconds(2));
    t.until(() => m!.role === 'otter', t.seconds(20));
  });

  it('from the running machine, monsters that do not move with it are hit half as often', () => {
    const rate = (attached: boolean): number => {
      const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...CORNERS, fuel: B.fuel.capacity }, monsters: { shard: { ...B.monsters.shard!, wallDamage: 1e-3 } } });
      disarm(t);
      for (const o of t.b.otters) t.step({ type: 'otter.arm', otter: o.id, on: true });
      t.run(t.seconds(12));
      drive(t);
      const spots: [number, number][] = [[4, -1], [9, 4], [5, 9], [-1, 4]];
      const list = stageRaid(t, spots, 1e6);
      const events: ReturnType<Bench['run']> = [];
      for (let i = 0; i < t.seconds(600); i++) {
        for (const [k, m] of list.entries()) {
          if (attached) continue;
          // Kept on its feet two tiles from the wall.
          m.wake = 1e9;
          const [x, y] = spots[k]!;
          m.x = m.toX = t.b.deck.x + x;
          m.y = m.toY = t.b.deck.y + y;
        }
        events.push(...t.step());
      }
      const shots = eventsOf(events, 'shot');
      expect(shots.length).toBeGreaterThan(300);
      return shots.filter((e) => e.hit).length / shots.length;
    };
    const chance = B.weapons.otterGun!.hitChance;
    expect(Math.abs(rate(true) - chance)).toBeLessThan(0.06);
    expect(Math.abs(rate(false) - chance * B.otter.movingHitShare)).toBeLessThan(0.06);
  });
});

describe('when raids come', () => {
  it('the first on day 2, then three to five days apart, never in the quiet time', () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const t = bench(seed, RAIDS);
      expect(skyAt(battleConfig, t.b.nextRaid).day).toBe(2);
      const rng = bindRng({}, seed, 'test');
      let now = t.b.nextRaid;
      for (let k = 0; k < 20; k++) {
        const next = nextAlarm(battleConfig, rng, now);
        const sky = skyAt(battleConfig, next);
        expect(sky.quiet).toBe(false);
        expect(sky.dark).toBe(false);
        const free = skyAt(battleConfig, now + B.raids.gapDays.to * DAY);
        if (!free.quiet && !free.dark && free.day < B.era.lightDays) gaps.push(next - now);
        now = next;
      }
    }
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(B.raids.gapDays.from * DAY);
      expect(gap).toBeLessThanOrEqual(B.raids.gapDays.to * DAY);
    }
    const mean = gaps.reduce((sum, x) => sum + x, 0) / gaps.length / DAY;
    const middle = (B.raids.gapDays.from + B.raids.gapDays.to) / 2;
    expect(mean).toBeGreaterThan(middle - 0.2);
    expect(mean).toBeLessThan(middle + 0.2);
  });

  it('quiet time runs from six hours before the dark to twelve hours after the light, and not before the first dark era', () => {
    const quiet = (hour: number): boolean => skyAt(battleConfig, hour * HOUR).quiet;
    expect([quiet(1), quiet(DARK - B.raids.quietBeforeHours - 0.1), quiet(DARK - B.raids.quietBeforeHours)]).toEqual([false, false, true]);
    expect([quiet(LIGHT - 1), quiet(LIGHT + B.raids.quietHours - 0.1), quiet(LIGHT + B.raids.quietHours)]).toEqual([true, true, false]);
    const t = at(DARK - 1);
    expect(t.reason({ type: 'debug.raid', count: 0 })).toBe('quietTime');
  });

  it('the signal gains what output, module and otters give and loses its share, a little every tick', () => {
    const t = bench();
    const gain = signalGain(t.config, t.b);
    expect(gain).toBeCloseTo(B.raids.signal.pace * (B.growth.tiers[0]!.output / B.raids.signal.outputPer + B.raids.signal.perModule + B.raids.signal.perOtter * 3), 9);
    const { fades } = B.raids.signal;
    const level = gain / fades;
    const from = t.b.signal;
    t.run(12 * HOUR);
    expect(t.b.signal).toBeCloseTo(level - (level - from) * Math.exp(-fades / 2), 1);
  });

  it('brings as many monsters as the signal, the hidden adjustment and chance say', () => {
    const sizes: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const t = bench(seed);
      t.b.signal = 160;
      t.b.adjust = 1.2;
      t.step({ type: 'debug.raid', count: 0 });
      sizes.push(t.b.monsters.length);
    }
    const middle = (160 / B.raids.signal.perMonster) * 1.2;
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(Math.floor(middle * (1 - B.raids.chance)));
    expect(Math.max(...sizes)).toBeLessThanOrEqual(Math.ceil(middle * (1 + B.raids.chance)));
    expect(new Set(sizes).size).toBeGreaterThan(3);
  });

  it('the hidden adjustment follows how the base held out, within its limits', () => {
    const { adjust } = B.raids;
    const after = (from: number, spoil: (t: Bench) => void): number => {
      const t = bench();
      t.b.adjust = from;
      t.step({ type: 'debug.raid', count: 1 });
      spoil(t);
      t.b.monsters.length = 0;
      t.step();
      return t.b.adjust;
    };
    expect(after(1, () => undefined)).toBe(adjust.stronger);
    expect(after(1, (t) => t.step({ type: 'debug.wreck', tile: t.at(4, 0) }))).toBe(1);
    expect(after(1, (t) => t.step({ type: 'debug.wreck', tile: t.at(0, 0) }))).toBe(adjust.weaker);
    expect(after(adjust.max, () => undefined)).toBe(adjust.max);
    expect(after(adjust.min, (t) => t.step({ type: 'debug.wreck', tile: t.at(0, 0) }))).toBe(adjust.min);
  });

  it('ordinary raids come by themselves', () => {
    const t = bench(3, { ...RAIDS, start: { ...CORNERS, firstRaid: { from: 8, to: 9, monsters: null } } });
    const events = t.until(() => t.b.raid !== null, 3 * HOUR);
    expect(eventsOf(events, 'raid.alarm')).toHaveLength(1);
    t.b.monsters.length = 0;
    t.step();
    expect(t.b.nextRaid).toBeGreaterThanOrEqual(t.b.startTick + t.world.clock.tick + B.raids.gapDays.from * DAY - 1);
  });
});

describe('monsters without anything to do', () => {
  /** Steps without the watch of the bench: these runs show faults on purpose. */
  const plain = (t: Bench, ticks: number) => Array.from({ length: ticks }, () => t.sim.step(t.world, []).events).flat();

  it('choose again after a while', () => {
    const t = bench(1, { ...BARE });
    disarm(t);
    const [m] = stageRaid(t, [[4, -3]], 1e6);
    t.until(() => m!.role === 'strike', t.seconds(5));
    // Something went wrong: its next strike never comes.
    t.b.places[0]!.due = 1e9;
    expect(eventsOf(t.run(t.seconds(B.raids.idleSeconds) - 2), 'wall.struck')).toEqual([]);
    expect(eventsOf(t.run(t.seconds(2)), 'wall.struck').length).toBeGreaterThan(0);
  });

  it('a raid in which nothing happens any more ends, as a fault, and does not make the next one harder', () => {
    const t = bench();
    disarm(t);
    const [m] = stageRaid(t, [[4, 40]], 1e6);
    m!.pace = 0;
    const events = plain(t, t.seconds(B.raids.stuckSeconds) + 1);
    expect(eventsOf(events, 'raid.stuck')).toMatchObject([{ raid: 0, monsters: [{ id: m!.id }] }]);
    expect(eventsOf(events, 'raid.cleared')).toHaveLength(1);
    expect([t.b.raid, t.b.monsters, t.b.adjust]).toEqual([null, [], 1]);
  });

  it('a way through a wall costs the walk a monster could make while a full crowd breaks it, by the full health of that wall', () => {
    const shard = B.monsters.shard!;
    const { wall } = B.structures;
    const thin = { ...B.structures, door: { ...B.structures.door!, hp: 300 } };
    const t = bench(1, { structures: thin, start: { ...CORNERS, doors: [{ def: 'door', x: 4, y: 8 }] } });
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.b.damage[String(t.at(0, 4))] = 100;
    // Costs are whole numbers, STRAIGHT_STEP to a tile.
    const cost = (hp: number): number => Math.round((1 + (hp * shard.strikeSeconds * shard.speed) / (shard.wallDamage * B.push.cap)) * STRAIGHT_STEP);
    const g = readBattle(t.sim, t.world)!;
    expect(breakCost(g, t.at(0, 4))).toBe(cost(wall!.hp));
    expect(breakCost(g, t.at(4, 8))).toBe(cost(300));
  });
});

describe('the dark era', () => {
  it('warns two hours before, keeps everyone up and at work, and a day before if fuel is short', () => {
    const t = at(DARK - B.era.noticeHours);
    expect(eventsOf(t.step(), 'era.notice')).toHaveLength(1);
    const rich = at(DARK - B.era.noticeHours, { ...DEEP, start: { ...CORNERS, fuel: B.fuel.capacity, goods: { shale: (fuelGoal(B) + B.era.noticeHours) * DRIVING - B.fuel.capacity } } });
    expect(eventsOf(rich.step(), 'era.notice')).toHaveLength(0);
    setHour(t, DARK - B.era.warningHours);
    expect(eventsOf(t.step(), 'era.warning')).toHaveLength(1);
    t.run(HOUR);
    expect(t.b.otters.some((o) => o.asleep)).toBe(false);
    expect(t.b.otters.some((o) => o.device >= 0)).toBe(true);
  });

  it('takes every monster at once, inside too, and they do no more harm', () => {
    const t = at(DARK - 1);
    setHour(t, DARK - B.raids.quietBeforeHours - 1);
    disarm(t);
    const [, inside] = stageRaid(t, [[4, -1], [4, 6]], 1e6);
    inside!.inside = true;
    t.run(20);
    setHour(t, DARK);
    const events = [...t.step(), ...t.run(t.seconds(4))];
    expect(eventsOf(events, 'era.dark')[0]).toMatchObject({ standing: true });
    expect(eventsOf(events, 'era.dark')[0]!.swallowed).toHaveLength(2);
    expect(t.b.monsters).toEqual([]);
    expect(t.b.raid).toBeNull();
    expect(eventsOf(events.slice(1), 'wall.struck')).toEqual([]);
    expect(eventsOf(events.slice(1), 'otter.struck')).toEqual([]);
  });

  it('taking a raid does not make the next one harder, but its losses still make it easier', () => {
    for (const spoil of [false, true]) {
      const t = at(DARK - 1);
      setHour(t, DARK - B.raids.quietBeforeHours - 1);
      disarm(t);
      stageRaid(t, [[4, 40]], 1e6);
      if (spoil) t.b.records.at(-1)!.turretsWrecked = 1;
      setHour(t, DARK);
      t.step();
      expect(t.b.adjust).toBe(spoil ? B.raids.adjust.weaker : 1);
    }
  });

  it('the last moment to depart is the one the screen counts down to', () => {
    for (const late of [0, 1]) {
      const t = at(DARK);
      const left = (): number => departLeft(readBattle(t.sim, t.world)!);
      t.step();
      expect(left()).toBe(t.seconds(B.era.graceSeconds - B.travel.foldSeconds));
      t.until(() => left() === 1 - late, t.seconds(B.era.graceSeconds));
      t.step({ type: 'travel.set', moving: true });
      t.run(t.seconds(B.travel.foldSeconds) + 1);
      expect(t.world.over?.reason ?? t.b.travel.phase).toBe(late ? 'battle.lose.swallowed' : 'moving');
    }
  });

  it('counts a half lowered anchor by the way it has to come back', () => {
    const lower = B.travel.lowerSeconds;
    // Seconds of lowering behind it, and seconds it may still stand.
    for (const [down, stand] of [[1, 14], [1, 5], [2, 4], [3, 4.5], [1, 1.5], [lower + 1, 8]] as const) {
      const scene = (): { t: Bench; left: () => number } => {
        const t = at(DARK - 1);
        drive(t);
        setHour(t, DARK);
        t.step();
        t.step({ type: 'travel.set', moving: false });
        t.run(t.seconds(down));
        t.b.era.credit = t.seconds(stand);
        return { t, left: () => departLeft(readBattle(t.sim, t.world)!) };
      };
      const first = scene().left();
      expect(first).toBeGreaterThan(0);
      // It is a true count: pressed in its last tick it saves the machine, one tick later it does not.
      for (const late of [0, 1]) {
        const { t, left } = scene();
        t.run(first - 1 + late);
        expect(left()).toBe(1 - late);
        t.step({ type: 'travel.set', moving: true });
        t.run(t.seconds(B.travel.foldSeconds) + 1);
        expect([down, stand, t.world.over?.reason ?? t.b.travel.phase]).toEqual([down, stand, late ? 'battle.lose.swallowed' : 'moving']);
      }
    }
  });

  it('one press on depart raises the lever that a raid left down, and folds the anchor', () => {
    const t = at(DARK - B.raids.quietBeforeHours - 1);
    const all = stageRaid(t, [[4, 40]], 1e6);
    all[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    expect(t.reason({ type: 'travel.set', moving: true })).toBe('leverDown');
    setHour(t, DARK);
    t.b.monsters.length = 0;
    t.step();
    expect([t.b.raid, t.b.leverDown]).toEqual([null, true]);
    t.step({ type: 'travel.set', moving: true });
    expect([t.b.leverDown, t.b.travel.phase]).toEqual([false, 'folding']);
  });

  it('swallows a machine that stands still for the grace, at the start or later', () => {
    const t = at(DARK);
    const from = t.world.clock.tick;
    t.until(() => t.world.over !== null, t.seconds(B.era.graceSeconds) + 2);
    expect(t.world.over).toEqual({ result: 'lose', reason: 'battle.lose.swallowed' });
    expect(t.world.clock.tick - from).toBe(t.seconds(B.era.graceSeconds) + 1);

    const late = at(DARK - 1);
    drive(late);
    setHour(late, DARK + 5);
    late.run(t.seconds(30));
    late.step({ type: 'travel.set', moving: false });
    late.run(late.seconds(5));
    expect(late.b.era.grace).toBeGreaterThan(0);
    late.step({ type: 'travel.set', moving: true });
    late.run(late.seconds(B.travel.foldSeconds) + 1);
    expect(late.b.era.grace).toBe(-1);
    late.step({ type: 'travel.set', moving: false });
    late.until(() => late.world.over !== null, late.seconds(B.era.graceSeconds) + 2);
  });

  it('gives one dark era a credit for all standing, which driving does not refill', () => {
    const { graceSeconds, creditSeconds } = B.era;
    const t = at(DARK - 1);
    drive(t);
    setHour(t, DARK);
    t.step();
    const { era } = t.b;
    const stop = (extra: number): void => {
      t.step({ type: 'travel.set', moving: false });
      t.run(t.seconds(B.travel.lowerSeconds + extra));
      t.step({ type: 'travel.set', moving: true });
      t.until(() => t.b.travel.phase === 'moving' && era.grace < 0, t.seconds(B.travel.foldSeconds) + 2);
    };
    expect(era.credit).toBe(t.seconds(creditSeconds));
    stop(2);
    const left = era.credit;
    expect(Math.abs(left - t.seconds(creditSeconds - B.travel.lowerSeconds - 2 - B.travel.foldSeconds))).toBeLessThan(5);
    t.run(t.seconds(20));
    expect(era.credit).toBe(left);
    // A new stretch has its own limit again, until less than that is left of the credit.
    stop(2);
    const last = era.credit;
    expect(last).toBeLessThan(t.seconds(graceSeconds));
    const events = t.step({ type: 'travel.set', moving: false });
    events.push(...t.step());
    expect(era.grace).toBeGreaterThan(last);
    expect(eventsOf(events, 'era.grace')[0]!.ticks).toBe(last);
    expect(standLeft(readBattle(t.sim, t.world)!)).toBe(era.credit);
    t.until(() => t.world.over !== null, last + 2);
    expect(t.world.over!.reason).toBe('battle.lose.swallowed');
  });

  it('gives the next dark era a new credit', () => {
    const t = at(DARK + 1);
    rolling(t);
    t.step();
    t.b.era.credit = 5;
    setHour(t, LIGHT);
    t.step();
    expect(t.b.era.credit).toBe(0);
    setHour(t, LIGHT + B.era.lightDays * 24);
    t.step();
    expect(t.b.era.credit).toBe(t.seconds(B.era.creditSeconds));
  });

  describe('fuel for the way to the light', () => {
    const DRIVE = B.era.darkDays * 24;
    const fold = B.travel.foldSeconds / B.time.hourSeconds;
    /** A machine with so many hours of fuel, the store full and the rest in tanks, and nobody digging more. */
    const withFuel = (hours: number, hour: number, digs = false): Bench => {
      const pieces = Math.round(hours * DRIVING);
      const store = Math.min(B.fuel.capacity, pieces);
      const objects = CORNERS.objects.filter((o) => digs || o.def !== 'mill');
      const extra = [[1, 5]].map(([x, y]) => ({ def: 'fuelTank', x: x!, y: y!, turned: false }));
      const t = at(hour, { ...DEEP, start: { ...CORNERS, objects: [...objects, ...extra], fuel: store, goods: { shale: pieces - store, preservedMeal: 40 /* nobody goes down for want of food on the way */ } } });
      return t;
    };
    const plan = (t: Bench): FuelPlan => fuelPlan(readBattle(t.sim, t.world)!, skyAt(t.config, calendarTick(t.b, t.world.clock)));

    it('asks for the hours between the warning and the dark too', () => {
      expect(fuelGoal(B)).toBe(DRIVE + B.era.warningHours);
      const t = withFuel(DRIVE, DARK - 30);
      expect(plan(t)).toMatchObject({ need: fuelGoal(B), advice: null });
    });

    it('never says to leave when that uses up what is needed later: it counts to the moment that is early enough', () => {
      const t = withFuel(DRIVE + B.era.spareHours + 0.6, DARK - B.era.warningHours);
      t.step();
      const first = plan(t);
      expect(first.advice).toBe('wait');
      expect(first.need).toBeCloseTo(DRIVE + fold + ((B.era.warningHours - fold) * B.growth.tiers[0]!.burns) / DRIVING);
      t.run(first.ticks - 2);
      expect(plan(t).advice).toBe('wait');
      t.run(3);
      expect(plan(t).advice).toBe('leave');
      t.step({ type: 'travel.set', moving: true });
      t.until(() => t.b.era.survived > 0 || t.world.over !== null, (DRIVE + 3) * HOUR);
      expect(t.world.over).toBeNull();
    });

    it('leaving at the first warning with little fuel is what loses the run', () => {
      const t = withFuel(DRIVE + 1.1, DARK - B.era.warningHours);
      t.step({ type: 'travel.set', moving: true });
      expect(plan(t).need).toBeCloseTo(DRIVE + B.era.warningHours, 1);
      expect(plan(t).advice).toBe('anchor');
      // Taking the advice: standing still until the last moment.
      t.step({ type: 'travel.set', moving: false });
      t.until(() => plan(t).advice === 'leave', B.era.warningHours * HOUR);
      t.step({ type: 'travel.set', moving: true });
      t.until(() => t.b.era.survived > 0 || t.world.over !== null, (DRIVE + 3) * HOUR);
      expect(t.world.over).toBeNull();
    });

    it('on the last day a machine that drives with too little is told to anchor and dig, and that saves it', () => {
      const driving = (hours: number, hour: number, digs = false): Bench => {
        const t = withFuel(hours, hour, digs);
        drive(t);
        return t;
      };
      const short = driving(DRIVE - 11, DARK - 17);
      expect(plan(short)).toMatchObject({ advice: 'anchorDig', needFor: 'driving' });
      expect(plan(short).need).toBeCloseTo(DRIVE + 17, 0);
      expect(plan(driving(DRIVE + 5, DARK - 17)).advice).toBe('anchor');
      expect(plan(driving(DRIVE + 17.5, DARK - 17)).advice).toBeNull();
      // Far from the dark nobody drives all the way there: the ordinary goal.
      expect(plan(driving(16, DARK - B.era.noticeHours - 10))).toMatchObject({ need: fuelGoal(B), needFor: 'goal', advice: null });

      const t = driving(DRIVE - 1, DARK - B.era.warningHours, true);
      expect(plan(t).advice).toBe('anchorDig');
      t.step({ type: 'travel.set', moving: false });
      t.until(() => plan(t).advice === 'leave', B.era.warningHours * HOUR);
      t.step({ type: 'travel.set', moving: true });
      t.until(() => t.b.era.survived > 0 || t.world.over !== null, (DRIVE + 3) * HOUR);
      expect(t.world.over).toBeNull();
    });

    it('that only just suffices is said with both ends of the time, and more fuel moves it up', () => {
      const t = withFuel(DRIVE + 0.6, DARK - B.era.warningHours);
      t.step();
      const first = plan(t);
      expect(first).toMatchObject({ advice: 'tight', needFor: 'last' });
      expect(first.ticks).toBe(B.era.warningHours * HOUR - t.seconds(B.travel.foldSeconds) - 1);
      expect(first.from).toBeGreaterThan(0);
      expect(first.from).toBeLessThan(first.ticks);
      // From one tick to the next it counts down, and never says anything else.
      for (let i = 1; i <= first.ticks; i++) {
        t.step();
        expect(plan(t)).toMatchObject(i < first.ticks ? { advice: 'tight', from: Math.max(0, first.from - i), ticks: first.ticks - i } : { advice: 'leave', ticks: 0 });
      }
      const more = withFuel(DRIVE + 0.6, DARK - B.era.warningHours);
      more.step();
      give(more, { tile: more.at(6, 6) }, B.fuel.item, B.era.spareHours * DRIVING);
      expect(plan(more).advice).toBe('wait');
      give(more, { tile: more.at(6, 6) }, B.fuel.item, 2 * B.era.spareHours * DRIVING);
      expect(plan(more).advice).toBe('leave');
    });

    it('nobody who follows the advice is told to anchor, not even one who is a little early', () => {
      for (const early of [0, B.travel.foldSeconds - 1]) {
        const t = withFuel(DRIVE + 0.6, DARK - B.era.warningHours);
        t.step();
        t.run(plan(t).from - t.seconds(early));
        t.step({ type: 'travel.set', moving: true });
        while (!t.b.era.dark) {
          expect(plan(t).advice).toBeNull();
          t.step();
        }
      }
    });

    it('after the last call it does not send the machine back to its anchor', () => {
      const t = withFuel(DRIVE - 5, DARK - 0.7);
      t.until(() => plan(t).advice === 'leave', HOUR);
      t.step({ type: 'travel.set', moving: true });
      while (!t.b.era.dark) {
        expect(plan(t).advice).toBeNull();
        t.step();
      }
    });

    it('with enough aboard it says to leave at once; with too little, to dig until shortly before', () => {
      const full = withFuel(fuelGoal(B) + B.era.spareHours + 0.2, DARK - B.era.warningHours);
      full.step();
      expect(plan(full)).toMatchObject({ advice: 'leave', ticks: B.era.warningHours * HOUR - full.seconds(B.travel.foldSeconds) - 1 });
      const poor = withFuel(DRIVE - 5, DARK - B.era.warningHours);
      poor.step();
      expect(plan(poor).advice).toBe('short');
      poor.run(plan(poor).ticks - poor.seconds(B.era.lastCallSeconds) + 1);
      expect(plan(poor).advice).toBe('leave');
    });
  });

  it('a machine out of fuel is swallowed too', () => {
    const t = at(DARK - 1, { start: { ...CORNERS, fuel: 12, goods: {} } });
    drive(t);
    setHour(t, DARK);
    const events = t.until(() => t.world.over !== null, 3 * HOUR);
    expect(eventsOf(events, 'era.short')).toHaveLength(1);
    // With the odd piece the rig still holds it rolls on for a moment.
    expect(eventsOf(events, 'fuel.empty').length).toBeGreaterThan(0);
  });

  it('says that fuel is short once, and again only after there was clearly enough', () => {
    const t = at(DARK - 1, { start: { ...CORNERS, fuel: B.fuel.capacity, goods: { shale: 100 } } });
    drive(t);
    setHour(t, DARK + 1);
    const said = (steps: number): number => eventsOf(t.run(steps), 'era.short').length;
    expect(said(60)).toBe(1);
    const heart = t.b.objects.find((o) => o.def === 'heart')!;
    const add = (pieces: number): void => {
      heart.holds.shale = (heart.holds.shale ?? 0) + pieces;
      t.b.made.shale = (t.b.made.shale ?? 0) + pieces;
    };
    // Just enough, then one piece short again: no second word.
    const need = (LIGHT - DARK - 1) * DRIVING;
    heart.holds.shale = 200;
    t.b.used.shale = t.b.made.shale! - 200;
    t.b.stock = {};
    for (const o of t.b.objects) if (o !== heart) o.holds = {};
    t.b.used.stone = t.b.made.stone!;
    t.b.used.steel = t.b.made.steel!;
    for (const o of t.b.otters) Object.assign(o, { carry: null, haul: null });
    expect(said(5)).toBe(0);
    t.config.battle.fuel.capacity = 2 * need;
    add(need - 200 + 5);
    expect(said(5)).toBe(0);
    add(-10);
    expect(said(5)).toBe(0);
    add(10 + B.era.shortAgainHours * DRIVING);
    expect(said(5)).toBe(0);
    add(-10 - B.era.shortAgainHours * DRIVING);
    expect(said(5)).toBe(1);
  });

  it('ends in the light: announced two hours before, counted, and the run goes on', () => {
    const t = at(DARK + 1);
    rolling(t);
    setHour(t, LIGHT - B.era.warningHours);
    expect(eventsOf(t.step(), 'era.lightSoon')).toHaveLength(1);
    setHour(t, LIGHT);
    expect(eventsOf(t.step(), 'era.light')).toEqual([{ type: 'era.light', survived: 1, tick: t.world.clock.tick - 1 }]);
    t.step({ type: 'travel.set', moving: false });
    t.run(t.seconds(B.era.graceSeconds) * 2);
    expect(t.world.over).toBeNull();
    expect(t.b.era.survived).toBe(1);
  });

  it('never comes when it is switched off', () => {
    const config: GameConfig = { ...battleConfig, battle: { ...B, era: { ...B.era, on: false } } };
    expect(skyAt(config, DARK * HOUR).dark).toBe(false);
  });
});
