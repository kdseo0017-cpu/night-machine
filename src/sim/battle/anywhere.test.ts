/** Driving anywhere (docs/DECISIONS.md, 2026-12-24, addendum 19, "Moving anywhere"). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { saveWorld } from '../../core/serialize';
import { at, readBattle, type Board } from './battle';
import { calendarTick, skyAt, type Sky } from './calendar';
import { eachDeckTile, landAt } from './derive';
import { change, lay, total } from './goods';
import { markedTiles } from './outside';
import { groundBefore, onField } from './rig';
import { crush, eachStanding, fieldsOnMap, groundKey, inField, standingAt, tileOfGround } from './terrain';
import { BARE, HOUSE, bench, disarm, eventsOf, give, objectOf, rolling, setAll, setHour, stageRaid, store, type Bench } from './testHelpers';
import { fuelPlan } from './era';
import { awaitsFuel, goalOf, goalProblem, isBound, lengthOf, onGround } from './travel';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
const FULL: StartDef = { ...HOUSE, fuel: B.fuel.capacity };
const DARK = B.era.lightDays * 24;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const place = (t: Bench): [number, number] => [t.b.travel.x, t.b.travel.y];
const EIGHT = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;

/** Runs until the machine stands on its anchors again. */
function arrive(t: Bench, most = 4 * HOUR): void {
  t.until(() => t.b.travel.phase === 'anchored' && !t.b.travel.leaving, most);
}

describe('a goal', () => {
  it('is reached on a straight line in steps of a tile, in every direction, at the same speed; there the machine anchors by itself', () => {
    for (const [x, y] of [[12, 0], [0, -12], [-12, 12], [12, 5], [-5, 12], [-12, -3], [3, -12], [1, 0]] as const) {
      const t = bench(1, { ...LIGHT, start: FULL });
      t.step({ type: 'travel.go', x, y });
      expect(goalOf(t.b.travel)).toEqual({ x, y });
      t.until(() => t.b.travel.phase === 'moving', t.seconds(30));
      const from = t.world.clock.tick;
      let last = place(t);
      while (t.b.travel.phase === 'moving') {
        t.step();
        const now = place(t);
        const by = [now[0] - last[0], now[1] - last[1]] as const;
        expect(Math.max(Math.abs(by[0]), Math.abs(by[1]))).toBeLessThanOrEqual(1);
        // Never more than half a tile beside the line.
        expect(Math.abs(now[0] * y - now[1] * x)).toBeLessThanOrEqual(Math.max(Math.abs(x), Math.abs(y)) / 2);
        last = now;
      }
      expect(place(t)).toEqual([x, y]);
      expect(Math.abs((t.world.clock.tick - from) / t.config.tickRate - lengthOf(x, y) / 1000 / B.travel.speed)).toBeLessThan(0.2);
      arrive(t);
      expect(place(t)).toEqual([x, y]);
      expect([t.b.travel.way, t.b.travel.step.done]).toEqual([null, 0]);
    }
  });

  it('can be changed on the way, and the machine can stop at any time: always on whole tiles', () => {
    const t = bench(1, { ...LIGHT, start: FULL });
    t.step({ type: 'travel.go', x: 20, y: 0 });
    t.until(() => t.b.travel.x === 5 && t.b.travel.step.done > 300, HOUR);
    t.step({ type: 'travel.go', x: 6, y: -8 });
    t.until(() => t.b.travel.y === -3, HOUR);
    expect(t.b.travel.x).toBe(6);
    t.run(7);
    expect(t.b.travel.step.done).toBeGreaterThan(0);
    const { x, y } = t.b.travel;
    t.step({ type: 'travel.set', moving: false });
    expect(t.b.travel.phase).toBe('lowering');
    arrive(t);
    expect(place(t)).toEqual([x, y - 1]);
    // It has no goal any more, and sets out for a new one.
    t.step({ type: 'travel.go', x: 6, y: -8 });
    arrive(t);
    expect(place(t)).toEqual([6, -8]);
    expect(t.reason({ type: 'travel.go', x: 6, y: -8 })).toBe('unchanged');
  });

  it('while the anchors come down it sets out again at once, and in a raid with the lever down as well', () => {
    const t = bench(1, { ...LIGHT, start: FULL });
    t.step({ type: 'travel.go', x: 3, y: 0 });
    t.until(() => t.b.travel.phase === 'lowering', HOUR);
    t.run(t.seconds(1));
    t.step({ type: 'travel.go', x: 3, y: 4 });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(1.5));
    arrive(t);
    expect(place(t)).toEqual([3, 4]);
    t.step({ type: 'debug.raid', count: 1 });
    t.step({ type: 'lever.set', down: true });
    // Nothing holds an anchored machine in a raid, not even the lever [director 2026-12-26]; and it stays where it is.
    t.step({ type: 'travel.go', x: 0, y: 0 });
    expect([t.b.travel.way !== null, t.b.leverDown]).toEqual([true, true]);
  });

  it('beyond the fuel aboard is refused in the light, and in the dark it is as good as any', () => {
    const fuel = 5;
    const start = { ...FULL, fuel, goods: { preservedMeal: 15 } };
    const t = bench(1, { ...BARE, start });
    const far = Math.floor((fuel / B.fuel.perHour) * B.time.hourSeconds * B.travel.speed);
    expect(t.reason({ type: 'travel.go', x: far + 2, y: 0 })).toBe('fuelShort');
    expect(t.reason({ type: 'travel.go', x: 0, y: -far + 2 })).toBe(null);
    const dark = bench(1, { ...BARE, start });
    setHour(dark, DARK + 1);
    dark.step();
    dark.step({ type: 'travel.go', x: 0, y: -far * 2 });
    expect(goalOf(dark.b.travel)).toEqual({ x: 0, y: -far * 2 });
  });

  it('costs its fuel however often the machine stops and departs on the way', () => {
    const used = (tap: boolean): number => {
      const t = bench(1, { ...BARE, ...LIGHT, start: FULL });
      const had = store(t);
      t.step({ type: 'travel.go', x: 60, y: 0 });
      for (let i = 0; i < 2 * HOUR * 4 && t.b.travel.x < 58; i++) {
        const { phase, step } = t.b.travel;
        if (tap && phase === 'moving' && step.done > 0) t.step({ type: 'travel.set', moving: false });
        else if (tap && phase === 'lowering' && step.done === 0) t.step({ type: 'travel.go', x: 60, y: 0 });
        else t.step();
      }
      expect(t.b.travel.x).toBe(58);
      return had - store(t);
    };
    expect(used(true)).toBeGreaterThanOrEqual(used(false));
  });

  it('that is refused changes nothing: the lever stays down, too', () => {
    const t = bench(1, { ...BARE, ...LIGHT, start: { ...FULL, fuel: 5 } });
    t.step({ type: 'debug.raid', count: 1 });
    t.step({ type: 'lever.set', down: true });
    t.b.monsters = [];
    t.until(() => t.b.raid === null, HOUR);
    expect(t.reason({ type: 'travel.go', x: 900, y: 0 })).toBe('fuelShort');
    expect(t.reason({ type: 'travel.go', x: 0, y: 0 })).toBe('unchanged');
    expect(t.b.leverDown).toBe(true);
    t.step({ type: 'travel.go', x: 3, y: 0 });
    expect([t.b.leverDown, isBound(t.b.travel, true)]).toEqual([false, true]);
  });

  it('is red in advance when the machine cannot set out at all, which the lever has no say in', () => {
    const t = bench(1, { ...BARE, ...LIGHT, start: { ...FULL, fuel: 0, goods: {} } });
    const sky = (): Sky => skyAt(t.config, calendarTick(t.b, t.world.clock));
    expect(goalProblem(board(t), sky(), 5, 5)).toBe('noFuel');
    const down = bench(1, { ...BARE, ...LIGHT, start: FULL });
    down.step({ type: 'debug.raid', count: 1 });
    down.step({ type: 'lever.set', down: true });
    expect(goalProblem(board(down), skyAt(down.config, calendarTick(down.b, down.world.clock)), 5, 5)).toBe(null);
  });

  it('is forgotten with a stop, but its direction is not: the next departure without a goal goes on along it', () => {
    const t = bench(1, { ...BARE, ...LIGHT, start: FULL });
    t.step({ type: 'travel.go', x: 60, y: -25 });
    t.until(() => t.b.travel.x === 5, HOUR);
    t.step({ type: 'travel.set', moving: false });
    arrive(t);
    const { x, y } = t.b.travel;
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.x === x + 60, 3 * HOUR);
    expect(t.b.travel.y).toBe(y - 25);
  });

  it('that is reached well before the dark brings no word about the fuel; one that is not, does as before', () => {
    const need = B.era.darkDays * B.time.hoursPerDay;
    const advice = (hours: number, spare: number, x: number): (string | null)[] => {
      const objects = { ...B.objects, fuelTank: { ...B.objects.fuelTank!, tankVolume: 2 * need * B.fuel.perHour } };
      const t = bench(1, { ...BARE, objects, start: FULL });
      setHour(t, DARK - hours);
      give(t, { object: objectOf(t, 'fuelTank').id }, B.fuel.item, (need + spare) * B.fuel.perHour - B.fuel.capacity);
      t.step({ type: 'travel.go', x, y: 0 });
      const out = new Set<string | null>();
      for (let k = 0; k < t.seconds(12) && isBound(t.b.travel, true); k++) {
        t.step();
        if (isBound(t.b.travel, true)) out.add(fuelPlan(board(t), skyAt(t.config, calendarTick(t.b, t.world.clock))).advice);
      }
      return [...out];
    };
    const { speed } = B.travel;
    expect(advice(20, 6, 12)).toEqual([null]);
    // Within the warning it is enough for the way and the dark era.
    expect(advice(B.era.warningHours, 1, 6)).toEqual([null]);
    // It would still be on its way when the dark comes: every hour until then is driven.
    expect(advice(10, 6, Math.ceil(12 * B.time.hourSeconds * speed))).toEqual(['anchor']);
  });

  /** On the way to 40, 10 with an empty generator: what was in the tank is gone. */
  const dry = (): Bench => {
    const t = bench(1, { ...BARE, ...LIGHT, start: { ...FULL, fuel: 1, goods: { preservedMeal: 15 } } });
    const tank = objectOf(t, 'fuelTank');
    give(t, { object: tank.id }, B.fuel.item, 150);
    t.step({ type: 'travel.go', x: 40, y: 10 });
    change(t.b.used, B.fuel.item, tank.holds[B.fuel.item] ?? 0);
    tank.holds = {};
    for (const o of t.b.otters) {
      if (o.carry) change(t.b.used, o.carry.item, o.carry.amount);
      o.haul = o.carry = null;
    }
    t.until(() => awaitsFuel(t.b.travel), HOUR);
    return t;
  };

  it('is not forgotten when the generator runs dry: the machine goes on once somebody has brought fuel', () => {
    const t = dry();
    expect(goalOf(t.b.travel)).toEqual({ x: 40, y: 10 });
    t.run(t.seconds(20));
    expect([t.b.travel.phase, awaitsFuel(t.b.travel)]).toEqual(['anchored', true]);
    give(t, { object: objectOf(t, 'fuelTank').id }, B.fuel.item, 150);
    t.until(() => t.b.travel.x === 40 && t.b.travel.phase === 'anchored', 3 * HOUR);
    expect([place(t), t.b.travel.way]).toEqual([[40, 10], null]);
  });

  it('is not given up for want of a full load: while the machine waits, a few pieces out of a tank will do', () => {
    const t = dry();
    // Too few to be worth a trip at other times.
    const few = Math.ceil((lengthOf(40, 10) / 1000 / B.travel.speed / B.time.hourSeconds) * B.fuel.perHour) + 1;
    expect(few).toBeLessThan(B.goods.lotVolume);
    give(t, { object: objectOf(t, 'fuelTank').id }, B.fuel.item, few);
    t.until(() => t.b.travel.x === 40 && t.b.travel.phase === 'anchored', 3 * HOUR);
    expect(place(t)).toEqual([40, 10]);
  });

  it('is passed in the dark even when the generator runs dry on the last tile before it', () => {
    const t = bench(1, { ...BARE, start: FULL });
    setHour(t, DARK + 1);
    t.step();
    t.step({ type: 'travel.go', x: 12, y: 0 });
    t.until(() => t.b.travel.x === 11 && t.b.travel.step.done > 0, HOUR);
    const heart = objectOf(t, 'heart');
    change(t.b.used, B.fuel.item, heart.holds[B.fuel.item]!);
    heart.holds = {};
    t.b.fuel.fire = 0;
    t.step();
    expect([awaitsFuel(t.b.travel), t.b.travel.way?.on]).toEqual([true, true]);
    give(t, { object: heart.id }, B.fuel.item, 50);
    t.until(() => t.b.travel.x === 20, 2 * HOUR);
    expect([t.b.travel.phase, t.b.travel.y]).toEqual(['moving', 0]);
  });

  it('that waits for fuel can be called off; the lever does not do it', () => {
    const t = dry();
    t.step({ type: 'debug.raid', count: 1 });
    t.step({ type: 'lever.set', down: true });
    expect(t.b.travel.way).not.toBe(null);
    t.step({ type: 'travel.set', moving: false });
    expect(t.b.travel.way).toBe(null);
  });

  it('on the machine itself means to stop there; in the dark it changes nothing', () => {
    for (const hour of [7, DARK + 1]) {
      const t = bench(1, { ...BARE, start: FULL });
      setHour(t, hour);
      t.step();
      t.step({ type: 'travel.steer', dx: 1, dy: 0 });
      t.until(() => t.b.travel.x === 5 && t.b.travel.step.done > 300, HOUR);
      expect(t.b.travel.way?.on).toBe(true);
      const here = { type: 'travel.go', x: 5, y: 0 } as const;
      expect(t.reason(here)).toBe(hour === 7 ? null : 'unchanged');
      if (hour === 7) arrive(t);
      else t.until(() => t.b.travel.x === 9, HOUR);
      expect(place(t)).toEqual([hour === 7 ? 6 : 9, 0]);
    }
  });

  it('reached in the dark, the machine goes on the same way; a direction can be given and changed', () => {
    const t = bench(1, { ...BARE, start: FULL });
    setHour(t, DARK - 1);
    t.step({ type: 'travel.go', x: 60, y: -30 });
    t.until(() => t.b.era.dark, 2 * HOUR);
    t.until(() => t.b.travel.x === 60, HOUR);
    expect(t.b.travel.y).toBe(-30);
    t.until(() => t.b.travel.x === 80, HOUR);
    expect([t.b.travel.y, t.b.travel.phase, goalOf(t.b.travel)]).toEqual([-40, 'moving', null]);
    t.step({ type: 'travel.steer', dx: -1, dy: 0 });
    t.until(() => t.b.travel.x === 60, HOUR);
    expect(Math.abs(t.b.travel.y + 40)).toBeLessThanOrEqual(1);
    expect(t.reason({ type: 'travel.steer', dx: -1, dy: 0 })).toBe('unchanged');
    // On the spot changes nothing: it goes on.
    expect(t.reason({ type: 'travel.go', x: t.b.travel.x, y: t.b.travel.y })).toBe('unchanged');
    t.run(t.seconds(5));
    expect(t.b.travel.phase).toBe('moving');
  });

  it('is not set out for before everybody is aboard, whatever the direction', () => {
    for (const [dx, dy] of [[0, 1], [-1, -1]] as const) {
      const t = bench(1, { ...LIGHT, start: { ...FULL, hour: B.time.workFrom } });
      for (const o of t.b.otters) o.marks.mining = 'first';
      setAll(t, { hunger: 100, rest: 100 });
      const g = board(t);
      const near = [...g.d.land.keys()].filter((x) => g.d.land[x] !== 0).sort((p, q) => Math.hypot((p % g.d.width) - 100, Math.floor(p / g.d.width) - 100) - Math.hypot((q % g.d.width) - 100, Math.floor(q / g.d.width) - 100));
      t.step({ type: 'dig.mark', tiles: near.slice(0, 6), on: true });
      const out = (): boolean => t.b.otters.some((o) => board(t).d.deck[at(board(t), o)] !== 1);
      t.until(out, 2 * HOUR);
      t.step({ type: 'travel.go', x: 9 * dx, y: 9 * dy });
      expect(t.b.travel.leaving).toBe(true);
      t.until(() => t.b.travel.phase === 'folding', HOUR);
      expect(out()).toBe(false);
      arrive(t);
      expect(place(t)).toEqual([9 * dx, 9 * dy]);
      expect(markedTiles(board(t))).toEqual([]);
    }
  });
});

describe('the ground on the way', () => {
  const near = (t: Bench, tile: number, by: number): boolean => {
    const { width } = t.world.state.map;
    const [x, y] = [tile % width, Math.floor(tile / width)];
    return [t.b.deck, ...t.b.joined].some((m) => x >= m.x - by && y >= m.y - by && x < m.x + B.deck.size + by && y < m.y + B.deck.size + by);
  };

  it('rocks in the way are crushed, give nothing and stay away; veins stay, and are there again behind the machine', () => {
    const t = bench(1, { ...LIGHT, start: FULL });
    const { width, height } = t.world.state.map;
    const all = new Map<string, string>();
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) for (let k = 0; k < 40; k += 4) eachStanding(B, 1, { ...t.b, travel: { ...t.b.travel, x: k * dx, y: k * dy } }, width, height, (tile, def) => all.set(groundKey({ ...t.b, travel: { ...t.b.travel, x: k * dx, y: k * dy } }, tile, width), def));
    const stone = t.b.made.stone;
    const events = [];
    const under = new Set<string>();
    for (const [x, y] of [[40, 0], [40, 40], [0, 40], [0, 0]] as const) {
      events.push(...t.step({ type: 'travel.go', x, y }));
      while (t.b.travel.phase !== 'anchored' || t.b.travel.leaving) {
        events.push(...t.step());
        eachDeckTile(board(t).d, (tile) => under.add(groundKey(t.b, tile, width)));
      }
    }
    const crushed = eventsOf(events, 'land.crushed');
    expect(crushed.length).toBeGreaterThan(4);
    expect(t.b.made.stone).toBe(stone);
    // The veins it has passed over are all there still, and nothing of them is missing.
    const veins = [...under].filter((key) => standingAt(B, 1, t.b, tileOfGround(t.b, key, width, height), width) === 'oreVein');
    expect(veins.length).toBeGreaterThan(2);
    expect(veins.every((key) => t.b.land.left[key] === undefined)).toBe(true);
    for (const key of under) if (all.get(key) === 'tallRock') expect(t.b.land.left[key]).toBe(0);
    // Round once more: nothing is left to crush.
    const again = [];
    for (const [x, y] of [[40, 0], [0, 0]] as const) {
      again.push(...t.step({ type: 'travel.go', x, y }));
      again.push(...t.until(() => t.b.travel.phase === 'anchored' && !t.b.travel.leaving, 4 * HOUR));
    }
    expect(eventsOf(again, 'land.crushed')).toEqual([]);
  });

  it('a vein is in nobody’s way: one walks and sees over it, digs it from beside or on top, and not under the machine', () => {
    const t = bench(3, { ...LIGHT, start: { ...FULL, hour: B.time.workFrom } });
    const g = board(t);
    const vein = [...g.d.land.keys()].filter((x) => landAt(g.d, B, x)?.item === 'ore').sort((p, q) => Math.hypot((p % g.d.width) - 100, Math.floor(p / g.d.width) - 100) - Math.hypot((q % g.d.width) - 100, Math.floor(q / g.d.width) - 100))[0]!;
    expect([g.d.outWalk[vein], g.d.ground[vein], g.d.sight[vein]]).toEqual([1, 1, 0]);
    // The machine drives right over it.
    const key = groundKey(t.b, vein, g.d.width);
    const [x, y] = [(vein % g.d.width) - t.b.deck.x - 4, Math.floor(vein / g.d.width) - t.b.deck.y - 4];
    t.step({ type: 'dig.mark', tiles: [vein], on: true });
    t.step({ type: 'travel.go', x, y });
    arrive(t);
    const there = tileOfGround(t.b, key, g.d.width, g.d.height);
    expect(there).toBe(t.at(4, 4));
    expect(board(t).d.land[there]).toBe(0);
    expect(t.reason({ type: 'dig.mark', tiles: [there], on: true })).toBe('noRock');
    // A little to the side, and it can be dug.
    t.step({ type: 'travel.go', x: x + 7, y });
    arrive(t);
    const now = tileOfGround(t.b, key, g.d.width, g.d.height);
    expect(near(t, now, B.land.clearance)).toBe(true);
    for (const o of t.b.otters) o.marks.mining = 'first';
    setAll(t, { hunger: 100, rest: 100 });
    t.step({ type: 'dig.mark', tiles: [now], on: true });
    t.until(() => t.b.land.left[key] === 0, 12 * HOUR);
    expect(t.b.dug.ore).toBe(B.terrain.oreVein!.amount);
  });

  it('goods on the ground stay where they lie: not aboard while it drives, there again when it is back, and none are lost', () => {
    const t = bench(1, { ...LIGHT, start: FULL });
    const { width } = t.world.state.map;
    const near = t.at(-3, 4);
    const under = t.at(12, 4);
    const had = total(t.b, 'ore');
    for (const tile of [near, under]) lay(board(t), tile, 'ore', 10, 1);
    change(t.b.made, 'ore', 20);
    for (const o of t.b.otters) o.marks.hauling = 'never';
    t.step({ type: 'travel.go', x: 6, y: 0 });
    t.until(() => t.b.travel.phase === 'moving', HOUR);
    expect(total(t.b, 'ore')).toBe(had);
    arrive(t);
    // One heap lies behind the machine now, the other one under it.
    expect([t.b.stock[String(near - 6)]?.ore, total(t.b, 'ore')]).toEqual([10, had + 10]);
    t.step({ type: 'travel.go', x: 0, y: -200 });
    t.until(() => t.b.travel.y < -width / 2 - 30, 4 * HOUR);
    t.step({ type: 'travel.go', x: 0, y: 0 });
    arrive(t);
    expect([t.b.stock[String(near)]?.ore, t.b.stock[String(under)]?.ore, total(t.b, 'ore')]).toEqual([10, 10, had + 20]);
    expect(t.b.land.heaps).toEqual({});
  });

  it('a long way takes little room in a saved game, and coming back finds what was left', () => {
    const t = bench(2, { ...LIGHT, raids: { ...B.raids, on: false }, start: FULL });
    const before = saveWorld(t.world).length;
    rolling(t);
    // As far as four dark eras go.
    const tiles = 4 * B.era.darkDays * 24 * B.time.hourSeconds * B.travel.speed;
    const { width } = t.world.state.map;
    const b = structuredClone(t.b);
    for (let k = 0; k < tiles; k++) {
      b.travel.x++;
      crush(B, 2, b, width);
    }
    const kept = JSON.stringify(b.land).length;
    expect(before).toBeGreaterThan(5000);
    expect(kept).toBeLessThan(20_000);
  });

  it('a rig finds the field under it wherever the machine has come from, and the outline says so before', () => {
    const t = bench(1, { ...LIGHT, start: FULL });
    const { width, height } = t.world.state.map;
    const [f] = fieldsOnMap(B, 1, t.b, width, height).sort((p, q) => Math.hypot(p.midX / 2 - 100, p.midY / 2 - 100) - Math.hypot(q.midX / 2 - 100, q.midY / 2 - 100));
    const rig = objectOf(t, 'rig');
    const goal = { x: Math.floor(f!.midX / 2) - groundBefore(board(t), rig).x, y: Math.floor(f!.midY / 2) - groundBefore(board(t), rig).y };
    // The outline tells it before, from far away too: at the edge of the map and past it as from beside the field.
    for (const [x, y] of [[width - t.b.deck.x, 0], [-t.b.deck.x - 5, -7], [3, height - t.b.deck.y - 4], [70, 70]] as const) {
      const far = structuredClone(board(t).b);
      const g = board(t);
      const there = onField(g, x, y);
      far.travel.x += x;
      far.travel.y += y;
      const at = groundBefore(g, rig);
      const found = fieldsOnMap(B, 1, far, width, height).some((q) => inField(q, at.x + x, at.y + y));
      expect(there).toBe(found);
    }
    expect([onField(board(t)), onField(board(t), goal.x, goal.y)]).toEqual([false, true]);
    t.step({ type: 'travel.go', ...goal });
    arrive(t);
    expect([onField(board(t)), onField(board(t), -goal.x, -goal.y)]).toEqual([true, false]);
  });
});

describe('monsters', () => {
  it('on their feet outside fall behind by what the machine drives, in every direction; those that hold on stay with it', () => {
    for (const [dx, dy] of EIGHT) {
      const t = bench(1, { ...BARE, ...LIGHT, start: FULL });
      // One far out on every side, and one at the middle of every wall.
      const far = [[4, -40], [4, 48], [-40, 4], [48, 4]] as [number, number][];
      const spots = [[4, -1], [4, 9], [-1, 4], [9, 4]] as [number, number][];
      const all = stageRaid(t, [...far, ...spots], 1e6);
      const loose = all.slice(0, 4);
      const holding = all.slice(4);
      for (const m of loose) m.wake = 1e9;
      t.until(() => holding.every((m) => m.role === 'strike'), t.seconds(5));
      const held = holding.map((m) => [m.x, m.y]);
      const were = loose.map((m) => [m.x, m.y]);
      t.step({ type: 'travel.go', x: 8 * dx, y: 8 * dy });
      arrive(t);
      expect(place(t)).toEqual([8 * dx, 8 * dy]);
      expect(loose.map((m, i) => [m.x - were[i]![0]!, m.y - were[i]![1]!])).toEqual(loose.map(() => [-8 * dx + 0, -8 * dy + 0]));
      expect(loose.every((m) => onGround(board(t), m))).toBe(true);
      expect(holding.map((m) => [m.x, m.y])).toEqual(held);
    }
  });

  it('left behind past the edge of the map they come on from there, whichever edge it is', () => {
    for (const [dx, dy] of EIGHT) {
      const t = bench(1, { ...BARE, ...LIGHT, start: FULL });
      const [m] = stageRaid(t, [[4 - 90 * dx, 4 - 90 * dy]], 1e6);
      m!.wake = 1e9;
      t.step({ type: 'travel.steer', dx, dy });
      t.until(() => Math.abs(t.b.travel.x) === 20 || Math.abs(t.b.travel.y) === 20, 2 * HOUR);
      const { width } = t.world.state.map;
      expect(Math.min(m!.x, m!.y, width - 1 - m!.x, width - 1 - m!.y)).toBe(1);
      m!.wake = 0;
      t.step({ type: 'travel.set', moving: false });
      t.until(() => m!.role === 'strike', t.seconds(90));
    }
  });

  it('before the bow are pushed along and not crushed: they have lost nothing and strike as soon as they can', () => {
    for (const [dx, dy] of EIGHT) {
      const t = bench(1, { ...BARE, ...LIGHT, start: FULL });
      // Else its turrets hurt them on the way.
      disarm(t);
      const [m] = stageRaid(t, [[4 + 9 * dx, 4 + 9 * dy]], 1e6);
      m!.wake = 1e9;
      t.step({ type: 'travel.steer', dx, dy });
      t.until(() => Math.abs(t.b.travel.x) === 12 || Math.abs(t.b.travel.y) === 12, 2 * HOUR);
      expect([m!.hp, t.b.monsters.length]).toEqual([1e6, 1]);
      expect(board(t).d.deck[m!.y * t.world.state.map.width + m!.x]).toBe(0);
      m!.wake = 0;
      t.until(() => m!.role === 'strike', t.seconds(20));
    }
  });

  it('a raid finds the machine wherever it stands and whichever way it drives', () => {
    for (const [i, [dx, dy]] of EIGHT.entries()) {
      const t = bench(i + 1, { ...LIGHT, start: FULL });
      t.step({ type: 'travel.steer', dx, dy });
      t.run(HOUR);
      const events = t.step({ type: 'debug.raid', count: 6 });
      expect(eventsOf(events, 'raid.alarm')).toHaveLength(1);
      t.until(() => t.b.records.at(-1)!.contactTick >= 0, t.seconds(3 * B.alarm.seconds));
    }
  });
});
