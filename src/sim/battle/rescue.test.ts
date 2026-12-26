/** The rescue of the fourth otter: the call, the way there, the fight and coming aboard. Expected values come from the config. */
import { describe, expect, it } from 'vitest';
import { COLUMNS, FURS, JOBS, SKILLS, battleConfig, crewNumbers, type BattleConfig, type Column, type Skill } from '../../config';
import { bindRng } from '../../core/rng';
import { readBattle } from './battle';
import { bunkerBox, doorOf, guardBox, hullGap2, inBox } from './bunker';
import { calendarTick, dayTicks, hourTicks, skyAt } from './calendar';
import { drawRescued, firstDraw } from './crew';
import { hullField } from './derive';
import { UNREACHABLE, costAt } from './field';
import { marksFrom } from './skills';
import { tileOfGround } from './terrain';
import { setBuildable } from '../map/edit';
import { BARE, CORNERS, HOUSE, bench, raised, disarm, eventsOf, fell, setHour, type Bench } from './testHelpers';
import type { Ground } from './types';

const B = battleConfig.battle;
const R = B.rescue;
const HOUR = hourTicks(battleConfig);
const DAY = dayTicks(battleConfig);
const DARK = B.era.lightDays * B.time.hoursPerDay;
const LIGHT = DARK + B.era.darkDays * B.time.hoursPerDay;

/** A bench on which somebody may call, in the morning of the first day, with fuel to drive. */
const caller = (seed = 1, over: Partial<BattleConfig> = {}): Bench => bench(seed, { rescue: R, start: { ...CORNERS, fuel: B.fuel.capacity }, ...over });
const now = (t: Bench): number => calendarTick(t.b, t.world.clock);
const clear = (t: Bench): void => {
  t.b.monsters.length = 0;
  t.sim.dropDerived(t.world);
  t.step();
};
/** An ordinary raid of this size that is over at once. */
const raid = (t: Bench, count = 1): void => {
  t.step({ type: 'debug.raid', count });
  clear(t);
};
const call = (t: Bench): NonNullable<Bench['b']['rescue']['signal']> => {
  t.step({ type: 'debug.rescue' });
  return t.b.rescue.signal!;
};
const gap = (t: Bench): number => Math.sqrt(hullGap2(t.b, guardBox(t.config.battle, t.b.rescue.signal!)));
const drive = (t: Bench, to: Ground): void => t.step({ type: 'travel.go', x: to.x - t.b.deck.x, y: to.y - t.b.deck.y }) as unknown as void;
/** The machine stands before the bunker, and the fight begins. */
const arrive = (t: Bench): void => {
  drive(t, t.b.rescue.signal!);
  t.until(() => t.b.raid !== null, 4 * HOUR);
};
const newcomer = (t: Bench) => t.b.otters[t.config.battle.start.otters.length];

describe('decided numbers (docs/DECISIONS.md, 2026-12-25)', () => {
  it('are pinned here and nowhere else', () => {
    expect([R.crewMost, R.afterRaid, R.guards.size]).toEqual([4, 3, { from: 1.1, to: 1.2 }]);
  });
});

describe('the call', () => {
  it('comes some hours after the end of the third ordinary raid, and not before', () => {
    const t = caller();
    for (let i = 1; i < R.afterRaid; i++) raid(t);
    t.step();
    expect(t.b.rescue.next).toBe(-1);
    raid(t);
    t.step();
    const wait = t.b.rescue.next - now(t);
    expect(wait).toBeGreaterThan(R.waitHours.from * HOUR - 5);
    expect(wait).toBeLessThanOrEqual(R.waitHours.to * HOUR);
    t.b.startTick += wait - 2;
    t.step();
    expect(t.b.rescue.signal).toBeNull();
    const events = t.run(3);
    expect(eventsOf(events, 'rescue.called')).toHaveLength(1);
    expect(t.b.rescue).toMatchObject({ next: -1, signal: { phase: 'calls' } });
  });

  const due = (hour: number): Bench => {
    const t = caller();
    setHour(t, hour);
    t.b.rescue.next = 0;
    return t;
  };
  it('does not come on the day before the dark, in the dark or in the first hours of light, but in the first hour after', () => {
    for (const hour of [DARK - R.clearHours, DARK - 1, LIGHT + 1, LIGHT + B.raids.quietHours - 0.1]) {
      const t = due(hour);
      t.run(3);
      expect([hour, t.b.rescue.signal]).toEqual([hour, null]);
    }
    for (const hour of [DARK - R.clearHours - 0.1, LIGHT + B.raids.quietHours]) {
      const t = due(hour);
      t.run(3);
      expect([hour, t.b.rescue.signal?.phase]).toEqual([hour, 'calls']);
    }
  });

  it('waits for the end of a raid, for the machine to stand, and for room in the crew', () => {
    const t = due(30);
    t.step({ type: 'debug.raid', count: 1 });
    t.run(3);
    expect(t.b.rescue.signal).toBeNull();
    t.b.rescue.next = 0;
    t.b.monsters.length = 0;
    t.sim.dropDerived(t.world);
    t.step({ type: 'travel.set', moving: true });
    t.run(10);
    expect(t.b.rescue.signal).toBeNull();
    t.step({ type: 'travel.set', moving: false });
    t.until(() => t.b.travel.phase === 'anchored', t.seconds(10));
    t.run(2);
    expect(t.b.rescue.signal).not.toBeNull();
    const full = caller(1, { rescue: { ...R, crewMost: B.start.otters.length } });
    full.b.rescue.next = 0;
    full.run(3);
    expect(full.b.rescue.signal).toBeNull();
    expect(full.reason({ type: 'debug.rescue' })).toBe('crewFull');
  });

  it('comes from bare ground within reach, away from lodes and fields, wherever the game begins', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const t = caller(seed);
      const s = call(t);
      const g = readBattle(t.sim, t.world)!;
      const far = Math.sqrt(hullGap2(t.b, bunkerBox(B, s)));
      expect(far).toBeGreaterThanOrEqual(R.bunker.from);
      expect(far).toBeLessThanOrEqual(R.bunker.to);
      const { margin } = R.bunker;
      for (let y = s.y - margin; y < s.y + R.bunker.h + margin; y++) {
        for (let x = s.x - margin; x < s.x + R.bunker.w + margin; x++) {
          const tile = tileOfGround(t.b, `${x},${y}`, g.d.width, g.d.height);
          const own = inBox(bunkerBox(B, s), x, y);
          expect([g.d.field[tile], g.d.lode[tile], g.d.land[tile], g.d.outWalk[tile]]).toEqual([0, 0, 0, own ? 0 : 1]);
        }
      }
      const door = doorOf(B, s);
      expect(costAt(hullField(g.d, 14 * (R.bunker.to + 50)), tileOfGround(t.b, `${door.x},${door.y}`, g.d.width, g.d.height))).toBeLessThan(UNREACHABLE);
    }
  });

  it('comes from the nearest place that will do where there is none at that distance', () => {
    const over: BattleConfig['rescue'] = { ...R, bunker: { ...R.bunker, from: 30, to: 30, tries: 0 } };
    const t = caller(1, { ...BARE, rescue: over });
    expect(Math.sqrt(hullGap2(t.b, bunkerBox(B, call(t))))).toBeCloseTo(30, 0);
    const none = caller(1, { ...BARE, rescue: { ...over, bunker: { ...over.bunker, from: 500, to: 500 } } });
    expect(Math.sqrt(hullGap2(none.b, bunkerBox(B, call(none))))).toBeGreaterThan(R.bunker.to);
  });

  it('draws from streams of its own', () => {
    const t = caller();
    raid(t, 6);
    const before = { ...t.world.rng } as Record<string, unknown>;
    call(t);
    arrive(t);
    clear(t);
    t.until(() => newcomer(t) !== undefined, 4 * HOUR);
    const now = t.world.rng as Record<string, unknown>;
    const drawn = Object.keys(now).filter((key) => now[key] !== before[key]);
    // The next ordinary raid is drawn anew, and otters pass their time.
    expect(drawn.filter((key) => !['raids', 'pastime'].includes(key)).sort()).toEqual(['crew.rescue', 'crew.rescue.looks', 'rescue']);
  });

  it('is guarded by a little more than the last ordinary raid, bare and shelled, all near the bunker', () => {
    const { from, to } = R.guards.size;
    for (let seed = 1; seed <= 8; seed++) {
      const t = caller(seed);
      raid(t, 4);
      raid(t, 40);
      const last = t.b.records.at(-1)!.size;
      expect(last).toBe(40);
      const s = call(t);
      const room = (def: string): number => R.guards.kinds.find((k) => k.monster === def)?.room ?? 1;
      const size = s.guards.reduce((sum, m) => sum + room(m.def), 0);
      expect(size).toBeGreaterThanOrEqual(Math.floor(last * from));
      expect(size).toBeLessThanOrEqual(Math.ceil(last * to));
      expect(new Set(s.guards.map((m) => m.def))).toEqual(new Set([B.raids.monster, ...R.guards.kinds.map((k) => k.monster)]));
      expect(new Set(s.guards.map((m) => `${m.x},${m.y}`)).size).toBe(s.guards.length);
      for (const m of s.guards) expect([inBox(guardBox(B, s), m.x, m.y), inBox(bunkerBox(B, s), m.x, m.y)]).toEqual([true, false]);
      expect(t.b.monsters).toEqual([]);
    }
  });

  it('goes out after its time, and comes again some days later from another place', () => {
    const t = caller();
    setHour(t, 24);
    const s = call(t);
    expect(s.until - now(t)).toBeGreaterThan(R.lastsHours * HOUR - 3);
    const place = { x: s.x, y: s.y };
    t.b.startTick += s.until - now(t) - 1;
    const events = t.run(3);
    expect(eventsOf(events, 'rescue.missed')).toHaveLength(1);
    expect(t.b.rescue).toMatchObject({ signal: null, empty: [place] });
    const wait = t.b.rescue.next - now(t);
    expect(wait).toBeGreaterThan(R.againDays.from * DAY - 5);
    expect(wait).toBeLessThanOrEqual(R.againDays.to * DAY);
    t.b.startTick += wait;
    t.run(3);
    expect(t.b.rescue.signal).toMatchObject({ phase: 'calls' });
    expect({ x: t.b.rescue.signal!.x, y: t.b.rescue.signal!.y }).not.toEqual(place);
  });

  it('goes out when the last hours before the dark begin, in which no fight starts', () => {
    const t = caller();
    setHour(t, DARK - R.clearHours - 5);
    expect(call(t).until).toBe((DARK - B.raids.quietBeforeHours) * HOUR);
    // At the bunker a tick before that it wakes them, a tick later nobody calls any more: no fight begins in the quiet time.
    t.b.startTick += t.b.rescue.signal!.until - now(t);
    t.run(2);
    expect([t.b.rescue.signal?.phase === 'calls', t.b.raid]).toEqual([false, null]);
  });

  it('can be called by hand once, on a machine that stands, outside a raid and the quiet time', () => {
    const t = caller();
    t.step({ type: 'debug.raid', count: 1 });
    expect(t.reason({ type: 'debug.rescue' })).toBe('raidActive');
    clear(t);
    call(t);
    expect(t.reason({ type: 'debug.rescue' })).toBe('unchanged');
    const quiet = caller();
    setHour(quiet, DARK - 1);
    expect(quiet.reason({ type: 'debug.rescue' })).toBe('quietTime');
    const off = caller();
    off.step({ type: 'travel.set', moving: true });
    expect(off.reason({ type: 'debug.rescue' })).toBe('notAnchored');
  });
});

describe('the way there', () => {
  it('ends before the monsters, however it is ordered, and the fight begins there', () => {
    const orders = [
      (t: Bench, s: Ground) => drive(t, s),
      // Past it, and on without an end.
      (t: Bench, s: Ground) => drive(t, { x: t.b.deck.x + 3 * (s.x - t.b.deck.x), y: t.b.deck.y + 3 * (s.y - t.b.deck.y) }),
      (t: Bench, s: Ground) => t.step({ type: 'travel.steer', dx: s.x - t.b.deck.x, dy: s.y - t.b.deck.y }),
    ];
    for (const [i, order] of orders.entries()) {
      const t = caller(i + 1);
      const s = call(t);
      order(t, { x: s.x, y: s.y });
      let least = Infinity;
      const events = t.until(() => {
        if (t.b.rescue.signal?.phase === 'calls') least = Math.min(least, gap(t));
        return t.b.raid !== null;
      }, 4 * HOUR);
      expect(least).toBeGreaterThanOrEqual(R.guards.near);
      expect(least).toBeLessThanOrEqual(R.guards.far);
      expect(t.b.travel.phase).toBe('anchored');
      expect(eventsOf(events, 'raid.alarm')).toHaveLength(1);
    }
  });

  it('wakes nobody while the machine drives by or stands farther away', () => {
    const t = caller(1, BARE);
    const s = call(t);
    const [dx, dy] = [s.x - t.b.deck.x, s.y - t.b.deck.y];
    // Most of the way.
    drive(t, { x: t.b.deck.x + Math.round(dx / 3), y: t.b.deck.y + Math.round(dy / 3) });
    t.until(() => t.b.travel.phase === 'anchored' && t.b.travel.way === null, 4 * HOUR);
    t.run(30);
    expect(gap(t)).toBeGreaterThan(R.guards.far);
    expect([t.b.raid, t.b.rescue.signal!.phase]).toEqual([null, 'calls']);
  });

  it('wakes nobody on the way past them, however near', () => {
    const t = caller(1, BARE);
    const s = call(t);
    const { deck } = t.b;
    // Beside the way of the machine, between the two distances.
    Object.assign(s, { x: deck.x + 40, y: deck.y + deck.size + R.guards.around + Math.floor((R.guards.near + R.guards.far) / 2) });
    s.guards = [{ def: s.guards[0]!.def, x: s.x - 1, y: s.y }];
    t.sim.dropDerived(t.world);
    drive(t, { x: deck.x + 90, y: deck.y });
    let least = Infinity;
    t.until(() => {
      least = Math.min(least, gap(t));
      return t.b.travel.phase === 'anchored' && t.b.travel.x > 80;
    }, 6 * HOUR);
    expect(least).toBeLessThan(R.guards.far);
    expect([t.b.records.length, t.b.rescue.signal!.phase]).toEqual([0, 'calls']);
  });

  it('leaves the machine time to mend after an ordinary raid beside the bunker', () => {
    const t = caller(1, BARE);
    raid(t, 6);
    const s = call(t);
    // It stands within reach when the raid ends.
    const { deck } = t.b;
    t.step({ type: 'debug.raid', count: 1 });
    Object.assign(s, { x: deck.x + deck.size + R.guards.around + Math.floor((R.guards.near + R.guards.far) / 2), y: deck.y + 2 });
    s.guards = [{ def: s.guards[0]!.def, x: s.x - 1, y: s.y }];
    clear(t);
    const from = now(t);
    t.until(() => t.b.raid !== null, (R.restHours + 1) * HOUR);
    expect(t.b.raid!.rescue).toBe(true);
    expect(now(t) - from).toBeGreaterThan(R.restHours * HOUR - 5);
    expect(now(t) - from).toBeLessThan(R.restHours * HOUR + 5);
  });

  it('nobody digs beside the monsters, and no module reaches out to them', () => {
    const t = caller(1, BARE);
    const s = call(t);
    const { width } = t.world.state.map;
    // As near as the machine may stand, without a tick in which it would wake them.
    s.x = t.b.deck.x + t.b.deck.size + R.guards.near + R.guards.around;
    s.y = t.b.deck.y + 2;
    const rock = s.y * width + s.x - R.guards.around;
    t.b.land.left = {};
    t.sim.dropDerived(t.world);
    const g = readBattle(t.sim, t.world)!;
    g.d.land[rock] = 1;
    const beside = t.b.deck.y * width + t.b.deck.x + t.b.deck.size;
    t.b.tier = B.growth.tiers.length;
    expect(t.sim.step(t.world, [{ type: 'dig.mark', tiles: [rock], on: true }, { type: 'module.place', tile: beside }]).rejected.map((r) => r.reason)).toEqual(['guards', 'guards']);
  });
});

describe('the fight', () => {
  it('is a raid of the monsters that stood there, from there, with the time of an alarm', () => {
    const t = caller();
    raid(t, 6);
    const s = call(t);
    const guards = s.guards.map((m) => m.def).sort();
    drive(t, s);
    const events = t.until(() => t.b.raid !== null, 4 * HOUR);
    const { dirX, dirY } = eventsOf(events, 'raid.alarm')[0]!;
    const mid = { x: s.x + R.bunker.w / 2 - t.b.travel.x - t.b.deck.x - t.b.deck.size / 2, y: s.y + R.bunker.h / 2 - t.b.travel.y - t.b.deck.y - t.b.deck.size / 2 };
    expect((dirX * mid.x + dirY * mid.y) / Math.hypot(dirX, dirY) / Math.hypot(mid.x, mid.y)).toBeGreaterThan(0.99);
    expect(t.b.monsters.map((m) => m.def).sort()).toEqual(guards);
    expect(t.b.raid!.rescue && t.b.records.at(-1)!.rescue).toBe(true);
    expect(t.b.rescue.signal).toMatchObject({ phase: 'fight', guards: [] });
    disarm(t);
    const alarm = t.world.clock.tick;
    t.until(() => t.b.records.at(-1)!.contactTick >= 0, t.seconds(2 * B.alarm.seconds));
    const took = (t.world.clock.tick - alarm) / t.config.tickRate;
    expect(took).toBeGreaterThan(B.alarm.seconds - 5);
    expect(took).toBeLessThan(B.alarm.seconds + B.alarm.startDelayMaxSeconds + 5);
  });

  it('wakes all of them once one is hurt', () => {
    const t = caller();
    raid(t, 6);
    call(t);
    arrive(t);
    t.b.monsters[0]!.hp -= 1;
    t.run(2);
    expect(t.b.monsters.every((m) => m.wake <= t.world.clock.tick)).toBe(true);
  });

  it('keeps ordinary raids away, counts for none of them and leaves the hidden adjustment and the sides alone', () => {
    const t = caller(1, { raids: B.raids });
    t.b.nextRaid = 1e9;
    raid(t, 6);
    t.b.nextRaid = 1e9;
    call(t);
    const { adjust, sides, signal } = structuredClone({ adjust: t.b.adjust, sides: t.b.sides, signal: t.b.signal });
    arrive(t);
    t.b.nextRaid = 0;
    t.run(60);
    expect(t.b.records).toHaveLength(2);
    clear(t);
    const wait = t.b.nextRaid - now(t);
    expect(wait).toBeGreaterThan(B.raids.gapDays.from * DAY - 5);
    // One that would fall into the quiet time comes in the day after it.
    expect(skyAt(t.config, t.b.nextRaid).quiet).toBe(false);
    expect(t.b.adjust).toBe(adjust);
    expect(t.b.sides).toEqual(sides);
    // It only fades and builds up as on any other day.
    expect(Math.abs(t.b.signal - signal)).toBeLessThan(signal * 0.1);
  });

  it('may come from a side that is still to have its turn, which stays in line', () => {
    const t = caller();
    raid(t);
    call(t);
    t.b.sides = [0, 1, 2, 3];
    arrive(t);
    // The bench checks every invariant after every tick.
    t.step();
    expect(t.b.raid).toMatchObject({ rescue: true });
    expect(t.b.sides).toEqual([0, 1, 2, 3]);
  });

  it('counts from the last ordinary raid, not from the fight at another bunker', () => {
    const t = caller();
    raid(t, 20);
    call(t);
    arrive(t);
    clear(t);
    const [ordinary, fight] = t.b.records;
    expect([ordinary!.rescue, fight!.rescue]).toEqual([false, true]);
    expect(fight!.size).toBeGreaterThan(ordinary!.size);
    // Had the first bunker been in vain, the next one would not be larger for it.
    Object.assign(t.b.rescue, { next: -1, signal: null, comes: -1, joined: null });
    t.b.otters.length = B.start.otters.length;
    fight!.size = 500;
    const s = call(t);
    const room = s.guards.reduce((sum, m) => sum + (R.guards.kinds.find((k) => k.monster === m.def)?.room ?? 1), 0);
    expect(room).toBeLessThan(2 * ordinary!.size);
  });
});

describe('coming aboard', () => {
  const freed = (over: Partial<BattleConfig> = {}, seed = 1): Bench => {
    const t = caller(seed, over);
    call(t);
    arrive(t);
    clear(t);
    return t;
  };
  const inside = (t: Bench): boolean => {
    const o = newcomer(t);
    return o !== undefined && readBattle(t.sim, t.world)!.d.inside[o.y * t.world.state.map.width + o.x] === 1;
  };

  it('the door opens after the last monster, and the otter walks to the machine and joins', () => {
    const t = freed({ start: { ...HOUSE, fuel: B.fuel.capacity } });
    const o = newcomer(t)!;
    expect(t.b.otters).toHaveLength(B.start.otters.length + 1);
    expect([o.hunger, o.rest, o.mood]).toEqual([100, 100, R.otter.mood]);
    expect(t.b.rescue).toMatchObject({ signal: null, comes: o.id, joined: null });
    expect(t.b.rescue.empty).toHaveLength(1);
    const events = t.until(() => t.b.rescue.comes < 0, t.seconds(60));
    expect(inside(t)).toBe(true);
    expect(eventsOf(events, 'rescue.joined')).toMatchObject([{ otter: o.id }]);
    expect(t.b.rescue.joined).toEqual({ otter: o.id, tick: expect.any(Number) });
    // Another one never calls.
    t.b.startTick += 20 * DAY;
    t.run(5);
    expect(t.b.rescue).toMatchObject({ next: -1, signal: null });
  });

  it('it climbs over the wall where there is no way in', () => {
    // No door in the outer walls.
    const t = freed();
    t.until(() => t.b.rescue.comes < 0, t.seconds(60));
    expect(inside(t)).toBe(true);
  });

  it('open parts of the deck are on its way, not the end of it', () => {
    // On the east side of the house hangs its rig.
    const sides = [[-1, 0], [0, 1], [0, -1]] as const;
    for (const start of [HOUSE, CORNERS]) {
      for (const seed of [1, 2]) {
        const t = raised(caller(seed, { ...BARE, start: { ...start, fuel: B.fuel.capacity } }));
        const { deck } = t.b;
        const { map } = t.world.state;
        for (const [dx, dy] of sides) {
          const [x, y] = [deck.x + dx * deck.size, deck.y + dy * deck.size];
          t.b.joined.push({ x, y, closed: false });
          setBuildable(map, null, Array.from({ length: deck.size ** 2 }, (_, i) => (y + Math.floor(i / deck.size)) * map.width + x + (i % deck.size)), true);
        }
        t.sim.dropDerived(t.world);
        call(t);
        arrive(t);
        clear(t);
        t.until(() => t.b.rescue.comes < 0, t.seconds(60));
        expect([seed, inside(t)]).toEqual([seed, true]);
      }
    }
  });

  it('it finds the machine that has driven on, as soon as it stands', () => {
    const t = caller(1, BARE);
    call(t);
    arrive(t);
    const s = { ...t.b.rescue.signal! };
    disarm(t);
    // Away from it with the lever up.
    drive(t, { x: 2 * t.b.deck.x + 2 * t.b.travel.x - s.x, y: 2 * t.b.deck.y + 2 * t.b.travel.y - s.y });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(20));
    clear(t);
    expect(t.b.rescue.signal).toMatchObject({ phase: 'open' });
    expect(newcomer(t)).toBeUndefined();
    t.until(() => newcomer(t) !== undefined, 4 * HOUR);
    expect(t.b.travel.phase).toBe('anchored');
    t.until(() => t.b.rescue.comes < 0, t.seconds(60));
    expect(inside(t)).toBe(true);
  });

  it('the machine does not leave without it', () => {
    const t = freed({ start: { ...HOUSE, fuel: B.fuel.capacity } });
    expect(newcomer(t)).toBeDefined();
    t.step({ type: 'travel.set', moving: true });
    expect(t.b.travel).toMatchObject({ phase: 'anchored', leaving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(90));
    expect(inside(t)).toBe(true);
  });

  it('it does not come out in the dark, but in the light after it', () => {
    const t = caller();
    call(t);
    arrive(t);
    setHour(t, DARK + 1);
    t.b.era.dark = true;
    t.b.era.credit = 1e6;
    t.b.era.grace = 1e6;
    clear(t);
    t.run(5);
    expect(newcomer(t)).toBeUndefined();
    setHour(t, LIGHT + 0.01);
    t.run(5);
    expect(newcomer(t)).toBeDefined();
  });

  it('it jumps on when the machine would run over its bunker in the dark', () => {
    const t = caller(1, BARE);
    call(t);
    arrive(t);
    setHour(t, DARK + 1);
    Object.assign(t.b.era, { dark: true, credit: 1e6, grace: 1e6 });
    clear(t);
    const s = { ...t.b.rescue.signal! };
    expect(s.phase).toBe('open');
    drive(t, s);
    const events = t.until(() => t.b.rescue.joined !== null, 4 * HOUR);
    expect(eventsOf(events, 'rescue.joined')).toHaveLength(1);
    expect(t.b.travel.phase).toBe('moving');
    t.run(t.seconds(5));
    expect(t.b.rescue.empty).toEqual([]);
  });

  it('one that is beaten down on the way is brought in', () => {
    const t = freed({ start: { ...HOUSE, fuel: B.fuel.capacity } });
    const o = newcomer(t)!;
    t.run(60);
    fell(t, o);
    t.until(() => t.b.rescue.comes < 0, 4 * HOUR);
    expect(inside(t)).toBe(true);
  });
});

describe('who it is', () => {
  type Mate = Parameters<typeof drawRescued>[2][number];
  const { gaps, lesser, helps, levels: given } = R.otter;
  const { usual, best: better } = crewNumbers.talents;
  const mate = (name: string, levels: Partial<Record<Skill, number>>, talents: Mate['talents'], coat?: Mate['coat']): Mate => ({
    name,
    ...(coat ? { coat } : {}),
    ...(talents ? { talents } : {}),
    skills: Object.fromEntries(SKILLS.map((s) => [s, { level: levels[s] ?? 0, xp: 0 }])) as Mate['skills'],
  });
  const draw = (crew: Mate[], seed = 1): ReturnType<typeof drawRescued> => {
    const states = {};
    return drawRescued(bindRng(states, seed, 'a'), bindRng(states, seed, 'b'), crew, R.otter);
  };
  const crews = Array.from({ length: 1000 }, (_, seed) => {
    const crew = firstDraw(seed + 1, 3).crew.map((o) => mate(o.name!, o.levels, o.talents, o.coat));
    return { crew, o: draw(crew, seed) };
  });
  const best = (crew: Mate[], s: Skill): number => Math.max(...crew.map((o) => o.skills[s].level));
  const sum = (crew: Mate[], s: Skill): number => crew.reduce((a, o) => a + o.skills[s].level, 0);
  const gifted = (crew: Mate[], s: Skill): boolean => crew.some((o) => o.talents?.[s] !== undefined);

  /** The row its skills are taken from, by the rule: gaps by the best level, then where a hand helps by the sum. */
  const row = (crew: Mate[]): Skill[] => {
    const open = (list: Skill[]): Skill[] => list.filter((s) => !gifted(crew, s)).sort((p, q) => best(crew, p) - best(crew, q) || list.indexOf(p) - list.indexOf(q));
    const all = [...open(gaps), ...open(lesser), ...[...helps].sort((p, q) => sum(crew, p) - sum(crew, q) || helps.indexOf(p) - helps.indexOf(q))];
    return all.filter((s, i) => all.indexOf(s) === i);
  };

  it('fills the gaps of the crew: three passions, or a genius and a passion, and nothing by chance on top', () => {
    let geniuses = 0;
    for (const { crew, o } of crews) {
      expect(o.gifts).toEqual(row(crew).slice(0, 3));
      const [first, second, third] = o.gifts;
      const genius = o.talents[first] === better;
      if (genius) geniuses++;
      expect(o.talents).toEqual(genius ? { [first]: better, [second]: usual } : { [first]: usual, [second]: usual, [third]: usual });
      expect([o.levels[first], o.levels[second]]).toEqual([given[0], given[1]]);
      if (!genius) expect(o.levels[third]).toBe(given[2]);
    }
    expect(Math.abs(geniuses / crews.length - R.otter.genius)).toBeLessThan(0.05);
    // Each of the five comes first in some game.
    expect(crews.map(({ o }) => o.gifts[0])).toEqual(expect.arrayContaining(gaps));
  });

  it('starts on the work table with the first two of its skills that are work', () => {
    for (const { o } of crews) {
      expect(o.trade).toEqual(o.gifts.filter((s) => s !== 'shooting').slice(0, 2));
      expect(JOBS[o.job]?.[0]).toBe(o.trade[0]);
      const marks = marksFrom(B, Object.fromEntries(SKILLS.map((s) => [s, { level: o.levels[s], xp: 0 }])) as Mate['skills'], o.trade);
      const columnOf = (s: Skill): Column => COLUMNS.find((c) => B.skills.columns[c] === s)!;
      expect(COLUMNS.filter((c) => marks[c] === B.skills.marks.main)).toEqual([columnOf(o.trade[0])]);
      expect(marks[columnOf(o.trade[1])]).toBe(B.skills.marks.second);
    }
  });

  it('is a shooter who mines and crafts for a miner, a builder and a cook', () => {
    // The crew of the director's game with the 12th file, day 15: its talents and best levels; the lower levels are filled in.
    const crew = [
      mate('miner', { mining: 4, construction: 3, research: 4, shooting: 2 }, { mining: 'passion', construction: 'passion', research: 'passion' }),
      mate('builder', { construction: 5, crafting: 6, medicine: 3, mining: 1, shooting: 1 }, { construction: 'passion', crafting: 'passion', medicine: 'passion' }),
      mate('cook', { cooking: 7, farming: 4, crafting: 1, construction: 1 }, { cooking: 'genius', farming: 'passion' }),
    ];
    expect(draw(crew).gifts).toEqual(['shooting', 'mining', 'crafting']);
    expect(draw(crew).trade).toEqual(['mining', 'crafting']);
  });

  it('is a crafter where nobody has a talent for it, however good they are', () => {
    const crew = [
      mate('guard', { shooting: 2, crafting: 6 }, { shooting: 'passion' }),
      mate('builder', { construction: 5, cooking: 1 }, { construction: 'passion', farming: 'passion' }),
      mate('researcher', { research: 5, mining: 4, medicine: 2 }, { research: 'genius', mining: 'passion' }),
    ];
    // Then what else nobody has a talent for, though all of them are better at crafting than at anything they lack.
    expect(draw(crew).gifts).toEqual(['crafting', 'cooking', 'medicine']);
  });

  it('is a pair of hands where they are weakest when there is a talent for everything', () => {
    const crew = [
      mate('one', { shooting: 1, crafting: 4, mining: 1, medicine: 2 }, { shooting: 'passion', crafting: 'passion', medicine: 'passion' }),
      mate('two', { construction: 3, research: 0, crafting: 2 }, { construction: 'passion', research: 'passion', farming: 'passion' }),
      mate('three', { mining: 3, cooking: 5 }, { mining: 'genius', cooking: 'passion' }),
    ];
    expect(SKILLS.every((s) => gifted(crew, s))).toBe(true);
    expect(draw(crew).gifts).toEqual(['construction', 'mining', 'crafting']);
  });

  it('goes by the order of the lists between equals, also for the fixed otters, who have no talents', () => {
    expect(draw([mate('one', {}, undefined), mate('two', {}, undefined)]).gifts).toEqual(gaps.slice(0, 3));
  });

  it('has a name and a shade of fur of its own', () => {
    for (const { crew, o } of crews) {
      expect(crew.map((x) => x.name)).not.toContain(o.name);
      expect(crew.map((x) => FURS[x.coat!.fur as keyof typeof FURS])).not.toContain(FURS[o.coat.fur]);
    }
  });
});
