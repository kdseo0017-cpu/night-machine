/** Digging outside, the ground, the rig on the hull, and coming in again (docs/DECISIONS.md, 2026-12-23, addendum 15). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { TileIndex } from '../map/types';
import { at, readBattle, type Board } from './battle';
import { deviceStatus, homePower } from './devices';
import { landAt } from './derive';
import { amountOf, rackGroup } from './goods';
import { homeSpot, inDigReach, isMarked, isOutside, leftIn, markedTiles, patchOf } from './outside';
import { footOf, onField, outward } from './rig';
import { eachFieldTile, eachStanding, fieldOfStretch, standingAt } from './terrain';
import { BARE, bench, eventsOf, give, have, objectOf, setAll, setHour, stageRaid, type Bench, HOUSE } from './testHelpers';
import type { BattleState, Otter } from './types';
import { FAR, reachOf } from './ways';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
/** Work begins, there is a rack for everything and nothing lies in it. */
const morning = (over: Partial<StartDef> = {}): StartDef => ({ ...HOUSE, hour: B.time.workFrom, goods: { preservedMeal: 15 }, crops: [], ...over });
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const carryMost = (item: string): number => Math.floor(B.goods.carryVolume / B.items[item]!.volume);

/** What stands within reach and gives this, the nearest to the door first. */
function standing(t: Bench, item: string): TileIndex[] {
  const g = board(t);
  const reach = reachOf(g, t.b.otters[0]!);
  const near = (x: TileIndex): number => Math.min(...[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => reach.of(x + dy * g.d.width + dx))));
  return [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x)?.item === item && inDigReach(g, x) && near(x) < FAR).sort((p, q) => near(p) - near(q) || p - q);
}

/** Only this otter works, and only outside. */
function digger(t: Bench, o: Otter = t.b.otters[0]!): Otter {
  for (const x of t.b.otters) for (const c of Object.keys(x.marks) as (keyof Otter['marks'])[]) x.marks[c] = x === o && c === 'mining' ? 'first' : 'never';
  setAll(t, { hunger: 100, rest: 100 });
  return o;
}

const outside = (t: Bench, o: Otter): boolean => isOutside(board(t), o);

describe('the ground', () => {
  const W = B.deck.size + 2 * B.deck.margin;
  const near = 25;
  const stateAt = (gone: number): BattleState => ({ travel: { gone: gone * 1000 }, lane: { from: B.deck.margin, to: B.deck.margin + B.deck.size }, land: { left: {}, marked: {} } }) as unknown as BattleState;
  const from = (v: number): number => Math.max(B.deck.margin - v, 0, v - B.deck.margin - B.deck.size + 1);

  it('has enough rock and ore at every stop, and on average what was asked for', () => {
    const sum = { stone: 0, ore: 0 };
    let stops = 0;
    for (let seed = 1; seed <= 15; seed++) {
      for (let gone = 0; gone < 3000; gone += 97) {
        const got = { stone: 0, ore: 0 };
        const there = new Map<TileIndex, string>();
        eachStanding(B, seed, stateAt(gone), W, W, (t, def) => there.set(t, def));
        for (const [t, def] of there) {
          expect(from(Math.floor(t / W))).toBeGreaterThan(B.land.clearance);
          if (from(t % W) ** 2 + from(Math.floor(t / W)) ** 2 <= near ** 2) got[B.terrain[def]!.item as 'stone' | 'ore'] += B.terrain[def]!.amount;
        }
        expect(got.stone).toBeGreaterThanOrEqual(120);
        expect(got.ore).toBeGreaterThanOrEqual(80);
        sum.stone += got.stone;
        sum.ore += got.ore;
        stops++;
      }
    }
    expect(Math.abs(sum.stone / stops - 400)).toBeLessThan(60);
    expect(Math.abs(sum.ore / stops - 300)).toBeLessThan(60);
  });

  it('is the same whichever way it is worked out, and wherever it is seen from', () => {
    for (const gone of [0, 58, 1234]) {
      const b = stateAt(gone);
      const all = new Map<TileIndex, string>();
      eachStanding(B, 3, b, W, W, (t, def) => all.set(t, def));
      for (let t = 0; t < W * W; t += 1) if (all.has(t) || t % 37 === 0) expect(standingAt(B, 3, b, t, W, W)).toBe(all.get(t) ?? '');
    }
  });

  it('has a field of shale across or beside the lane in every stretch but the first, which the machine comes over', () => {
    const { every, long } = B.land.fields;
    for (let seed = 1; seed <= 20; seed++) {
      expect(fieldOfStretch(B, seed, 0)).toBe(null);
      for (let n = 1; n < 6; n++) {
        const f = fieldOfStretch(B, seed, n)!;
        expect(f.long).toBeGreaterThanOrEqual(long.from);
        expect(f.long).toBeLessThanOrEqual(long.to);
        const first = (f.midX - f.long + 1) / 2;
        expect([Math.floor(first / every), Math.floor((first + f.long - 1) / every)]).toEqual([n, n]);
        // With its middle before the hull, some of it lies in the lane.
        const tiles: number[] = [];
        eachFieldTile(B, seed, stateAt(Math.floor(f.midX / 2) - B.deck.margin - 4), W, W, (t) => tiles.push(t));
        expect(tiles.some((t) => from(t % W) === 0 && from(Math.floor(t / W)) === 0)).toBe(true);
      }
      // The first one can be reached with the fuel aboard at the start.
      expect(2 * every).toBeLessThan((HOUSE.fuel / B.fuel.perHour) * B.time.hourSeconds * B.travel.speed);
    }
  });
});

describe('digging', () => {
  it('a mark sends an otter out; it digs until its load is full and brings it in at once', () => {
    for (const item of ['stone', 'ore']) {
      const t = bench(1, { ...LIGHT, start: morning() });
      const o = digger(t);
      const tiles = standing(t, item);
      t.step({ type: 'dig.mark', tiles: tiles.slice(0, 6), on: true });
      t.until(() => o.dig !== null && at(board(t), o) === o.post, 2 * HOUR);
      expect(outside(t, o)).toBe(true);
      const began = t.world.clock.tick;
      t.until(() => o.carry?.amount === carryMost(item) || (!o.dig && !!o.carry), 5 * HOUR);
      expect(o.carry!.amount).toBe(carryMost(item));
      // With the ways between the rocks it takes a little longer than the pace says.
      const { perHour } = Object.values(B.terrain).find((x) => x.item === item)!;
      const hours = (t.world.clock.tick - began) / HOUR;
      expect(hours).toBeGreaterThan(carryMost(item) / perHour - 0.05);
      expect(hours).toBeLessThan((carryMost(item) / perHour) * 1.35);
      t.until(() => !o.carry, HOUR);
      const racks = t.b.objects.filter((x) => B.objects[x.def]!.rackVolume > 0);
      expect(racks.reduce((n, x) => n + amountOf(t.b.stock[String(x.tile)], item), 0)).toBe(carryMost(item));
      expect(t.b.dug[item]).toBe(carryMost(item));
    }
  });

  it('what is dug out is flat ground, and stays so in a saved game; what is left in a started one too', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    const o = digger(t);
    const [first, second] = standing(t, 'stone') as [number, number];
    t.step({ type: 'dig.mark', tiles: [first, second], on: true });
    const events = t.until(() => leftIn(board(t), first) === 0 || leftIn(board(t), second) === 0, 4 * HOUR);
    expect(eventsOf(events, 'land.dug')).toHaveLength(1);
    const gone = leftIn(board(t), first) === 0 ? first : second;
    const other = gone === first ? second : first;
    const { d } = board(t);
    expect([d.land[gone], d.ground[gone], d.outWalk[gone], d.sight[gone]]).toEqual([0, 1, 1, 0]);
    expect(isMarked(board(t), gone)).toBe(false);
    t.until(() => leftIn(board(t), other) < B.terrain.tallRock!.amount, HOUR);
    const left = leftIn(board(t), other);
    const world = loadWorld(saveWorld(t.world), t.config.version);
    const g = readBattle(t.sim, world)!;
    expect([g.d.land[gone], leftIn(g, other)]).toEqual([0, left]);
    // Taking the mark off is enough: it brings in what it has.
    t.step({ type: 'dig.mark', tiles: patchOf(board(t), other), on: false });
    t.until(() => !outside(t, o) && !o.carry, HOUR);
    expect(have(t, 'stone')).toBe(B.terrain.tallRock!.amount + B.terrain.tallRock!.amount - left);
  });

  it('refuses what cannot be marked', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    const [rock] = standing(t, 'stone') as [number];
    expect(t.reason({ type: 'dig.mark', tiles: [t.at(4, 4), t.at(-1, 4)], on: true })).toBe('noRock');
    const g = board(t);
    const far = [...g.d.land.keys()].find((x) => g.d.land[x] !== 0 && !inDigReach(g, x))!;
    expect(t.reason({ type: 'dig.mark', tiles: [far], on: true })).toBe('tooFar');
    expect(t.reason({ type: 'dig.mark', tiles: [rock], on: false })).toBe('unchanged');
    // Of many tiles those count that can be marked.
    t.step({ type: 'dig.mark', tiles: [far, rock, t.at(4, 4)], on: true });
    expect(markedTiles(board(t))).toEqual([rock]);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(60));
    expect(markedTiles(board(t))).toEqual([]);
    expect(t.reason({ type: 'dig.mark', tiles: [rock], on: true })).toBe('notAnchored');
  });

  it('without a rack for it one load is brought in, and no more until that is used', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    const o = digger(t);
    for (const x of t.b.objects) x.accepts = x.accepts.filter((i) => i !== 'ore');
    for (const x of t.b.otters) x.marks.mining = 'first';
    t.step({ type: 'dig.mark', tiles: standing(t, 'ore'), on: true });
    let most = 0;
    for (let i = 0; i < 8 * HOUR; i++) {
      t.step();
      most = Math.max(most, t.b.otters.filter((x) => x.dig !== null).length);
    }
    expect([most, have(t, 'ore')]).toEqual([1, carryMost('ore')]);
    for (const x of t.b.otters) if (x !== o) x.marks.mining = 'never';
    setAll(t, { hunger: 100, rest: 100 });
    for (const x of t.b.objects) if (B.objects[x.def]!.rackVolume > 0) x.accepts.push('ore');
    t.until(() => o.dig !== null, 20);
  });

  it('no more go out than the racks have room for full loads', () => {
    for (const loads of [0, 1]) {
      const t = bench(1, { ...LIGHT, start: morning() });
      for (const o of t.b.otters) for (const c of Object.keys(o.marks) as (keyof Otter['marks'])[]) o.marks[c] = c === 'mining' ? 'first' : 'never';
      const load = Math.floor(B.goods.carryVolume / B.items.stone!.volume);
      const racks = t.b.objects.filter((o) => B.objects[o.def]!.rackVolume > 0 && o.accepts.includes('stone') && !t.b.stock[String(o.tile)]);
      for (const o of t.b.objects) if (!racks.includes(o)) o.accepts = o.accepts.filter((x) => x !== 'stone');
      // So many of them have room for a load each, one more for a few pieces, and the others take none.
      // A load of it is aboard already, or one would go for that.
      racks.forEach((o, i) => {
        const room = i < loads ? load : 5;
        if (i > loads) o.accepts = o.accepts.filter((x) => x !== 'stone');
        else give(t, { tile: o.tile }, 'stone', Math.floor(B.objects[o.def]!.rackVolume / B.items.stone!.volume) - room);
      });
      expect(racks.length).toBeGreaterThan(loads);
      t.step({ type: 'dig.mark', tiles: standing(t, 'stone'), on: true });
      let most = 0;
      for (let i = 0; i < HOUR; i++) {
        t.step();
        most = Math.max(most, t.b.otters.filter((o) => o.dig !== null).length);
      }
      expect(most).toBe(loads);
    }
  });

  it('it comes in with what it has to eat, to sleep and at the end of its day', () => {
    const reasons: Record<string, (t: Bench, o: Otter) => void> = {
      hungry: (_, o) => void (o.hunger = 10),
      tired: (_, o) => void (o.rest = 0),
      evening: (t) => setHour(t, 24 + B.time.workTo - 0.01),
    };
    for (const [why, happen] of Object.entries(reasons)) {
      const t = bench(1, { ...LIGHT, start: morning() });
      const o = digger(t);
      t.step({ type: 'dig.mark', tiles: standing(t, 'stone').slice(0, 5), on: true });
      t.until(() => (o.carry?.amount ?? 0) >= 5, 2 * HOUR);
      happen(t, o);
      t.until(() => o.dig === null, t.seconds(2));
      t.until(() => !outside(t, o), t.seconds(20));
      t.until(() => o.carry === null, t.seconds(10));
      expect(Object.keys(t.b.stock).every((key) => board(t).d.deck[Number(key)] === 1), why).toBe(true);
      t.run(t.seconds(10));
      expect(outside(t, o), why).toBe(false);
    }
  });
});

/** An otter at work outside, with something in its load. */
function out(over: Partial<BattleConfig> = {}): { t: Bench; o: Otter } {
  const t = bench(1, { ...LIGHT, start: morning(), ...over });
  const o = digger(t);
  t.step({ type: 'dig.mark', tiles: standing(t, 'stone').slice(0, 5), on: true });
  t.until(() => (o.carry?.amount ?? 0) >= 5, 2 * HOUR);
  return { t, o };
}

describe('who is outside when it matters', () => {
  it('the alarm brings everybody in at once, with the load, whatever the lever; nobody goes out before the raid is over', () => {
    for (const lever of [false, true]) {
      const { t, o } = out();
      const had = o.carry!.amount;
      stageRaid(t, [[4, -90]], 1e6)[0]!.wake = 1e9;
      if (lever) t.step({ type: 'lever.set', down: true });
      t.until(() => o.dig === null && o.cost > 0, t.seconds(1));
      expect(o.carry?.amount).toBeGreaterThanOrEqual(had);
      t.until(() => !outside(t, o), t.seconds(B.alarm.seconds / 2));
      t.until(() => o.carry === null, t.seconds(10));
      expect(t.b.otters.every((x) => !outside(t, x))).toBe(true);
      t.run(t.seconds(20));
      expect(t.b.otters.every((x) => !outside(t, x))).toBe(true);
      expect(eventsOf(t.run(30), 'shot').filter((e) => e.weapon === B.otter.weapon)).toEqual([]);
    }
  });

  it('one that is caught is hurt; one that falls outside is brought in after the raid, bed or no bed', () => {
    for (const beds of [true, false]) {
      const objects = HOUSE.objects.filter((o) => beds || !B.objects[o.def]!.bed);
      const { t, o } = out({ start: morning({ objects }) });
      for (const x of t.b.otters) x.marks.care = 'normal';
      // Shut in by them, it does not get away.
      const free8 = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [o.x + dx, o.y + dy] as const)).filter(([x, y]) => (x !== o.x || y !== o.y) && board(t).d.ground[y * board(t).d.width + x] === 1);
      o.hp = 1;
      stageRaid(t, free8.map(([x, y]) => [x - t.b.deck.x, y - t.b.deck.y]), 1e6);
      const events = t.until(() => o.down, t.seconds(60));
      expect(eventsOf(events, 'otter.struck').some((e) => e.otter === o.id)).toBe(true);
      expect([outside(t, o), o.carry]).toEqual([true, null]);
      t.run(t.seconds(5));
      expect(outside(t, o)).toBe(true);
      t.b.monsters.length = 0;
      t.sim.dropDerived(t.world);
      o.mending = 0;
      t.step();
      // It does not get up by itself while it is carried.
      o.mending = 1e6;
      t.until(() => !outside(t, o) && !t.b.otters.some((x) => x.care?.patient === o.id), t.seconds(40));
      expect(o.bed >= 0).toBe(beds);
      expect(board(t).d.inside[at(board(t), o)]).toBe(1);
      // Its load is fetched as well.
      for (const x of t.b.otters) x.marks.hauling = 'normal';
      t.until(() => Object.keys(t.b.stock).every((key) => board(t).d.deck[Number(key)] === 1), HOUR);
    }
  });

  it('the machine leaves when the last one is aboard; pressing again calls it off', () => {
    const { t, o } = out();
    expect(eventsOf(t.step({ type: 'travel.set', moving: true }), 'travel.leaving').map((e) => e.on)).toEqual([true]);
    expect([t.b.travel.phase, t.b.travel.leaving]).toEqual(['anchored', true]);
    expect(t.reason({ type: 'travel.set', moving: true })).toBe('unchanged');
    t.step({ type: 'travel.set', moving: false });
    expect([t.b.travel.phase, t.b.travel.leaving]).toEqual(['anchored', false]);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'folding', t.seconds(30));
    expect(outside(t, o)).toBe(false);
    t.until(() => t.b.travel.phase === 'moving', t.seconds(B.travel.foldSeconds + 1));
  });

  it('with one down outside it is fetched first, even by one that sleeps', () => {
    const { t, o } = out();
    Object.assign(o, { malnutrition: 1, hunger: 0 });
    t.until(() => o.down, 2);
    for (const x of t.b.otters) if (x !== o) Object.assign(x, { asleep: true, lookAt: t.world.clock.tick + 1e6 });
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'folding', t.seconds(60));
    expect(outside(t, o)).toBe(false);
  });

  it('what lies outside is fetched while the machine stands, and stays behind when it drives', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    const spot = t.at(6, 11);
    give(t, { tile: spot }, 'ore', 10);
    for (const x of t.b.otters) for (const c of Object.keys(x.marks) as (keyof Otter['marks'])[]) x.marks[c] = c === 'hauling' ? 'first' : 'never';
    t.until(() => !t.b.stock[String(spot)], HOUR);
    t.until(() => t.b.otters.every((x) => !outside(t, x) && !x.carry), HOUR);
    for (const x of t.b.otters) x.marks.hauling = 'never';
    give(t, { tile: spot }, 'ore', 10);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(30));
    expect([t.b.stock[String(spot)], have(t, 'ore')]).toEqual([undefined, 10]);
  });

  it('in the last two hours before the dark nobody goes out, and those outside come in', () => {
    const { t, o } = out({ era: B.era });
    setHour(t, B.era.lightDays * B.time.hoursPerDay - B.era.warningHours - 0.02);
    t.until(() => o.dig === null, t.seconds(3));
    t.until(() => !outside(t, o), t.seconds(20));
    t.run(HOUR);
    expect(t.b.otters.every((x) => !outside(t, x))).toBe(true);
  });

  it('a locked door keeps everybody in, and nobody out', () => {
    const { t, o } = out();
    const door = t.at(6, 8);
    const [again] = standing(t, 'ore') as [number];
    t.step({ type: 'door.lock', tile: door, locked: true });
    expect(homeSpot(board(t), o)).toBeGreaterThanOrEqual(0);
    t.step({ type: 'dig.mark', tiles: markedTiles(board(t)), on: false });
    t.until(() => !outside(t, o), t.seconds(20));
    t.until(() => !o.carry, t.seconds(10));
    t.step({ type: 'dig.mark', tiles: [again], on: true });
    t.run(HOUR);
    expect(outside(t, o)).toBe(false);
  });

  it('two hundred monsters with everybody outside', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    for (const o of t.b.otters) o.marks.mining = 'first';
    setAll(t, { hunger: 100, rest: 100 });
    t.step({ type: 'dig.mark', tiles: [...standing(t, 'stone').slice(0, 6), ...standing(t, 'ore').slice(0, 6)], on: true });
    t.until(() => t.b.otters.filter((o) => outside(t, o)).length === 3, HOUR);
    t.step({ type: 'debug.raid', count: 200 });
    t.until(() => t.b.otters.every((o) => o.down || !outside(t, o)), t.seconds(B.alarm.seconds));
    t.run(t.seconds(15));
  }, 60_000);
});

describe('the rig', () => {
  const { perHour, fieldPace, draw } = B.objects.rig!.device!;
  const { hullFoot } = B.objects.rig!;
  const pumped = (t: Bench, hours: number): number => {
    const from = t.b.made.shale ?? 0;
    t.run(hours * HOUR);
    return (t.b.made.shale ?? 0) - from;
  };

  it('hangs on the hull from the start, pumps while the machine stands and draws its power', () => {
    expect([perHour, fieldPace, draw, hullFoot]).toEqual([2, 3, 150, 75]);
    const t = bench(1, { ...LIGHT, start: morning(), ...BARE });
    const rig = objectOf(t, 'rig');
    expect(outward(board(t), rig.tile)).toEqual([1, 0]);
    expect(onField(board(t))).toBe(false);
    expect(Math.abs(pumped(t, 3) - 3 * perHour)).toBeLessThanOrEqual(1);
    expect(homePower(board(t))).toMatchObject({ demand: draw, share: 1 });
    t.step({ type: 'travel.set', moving: true });
    expect(deviceStatus(board(t), rig)).toBe('notAnchored');
    // What was in its tray lies on the deck now.
    t.run(2);
    expect(rig.holds).toEqual({});
  });

  it('is three times as fast with any part of the hull over a field', () => {
    const t = bench(1, { ...LIGHT, start: morning(), ...BARE });
    const f = fieldOfStretch(B, 1, 1)!;
    t.b.travel.gone = (Math.floor(f.midX / 2) - B.deck.margin - 4) * 1000;
    t.sim.dropDerived(t.world);
    expect(onField(board(t))).toBe(true);
    expect(Math.abs(pumped(t, 2) - 2 * perHour * fieldPace)).toBeLessThanOrEqual(1);
  });

  it('stops when so much lies at its foot, and goes on when it is carried away', () => {
    const t = bench(1, { ...LIGHT, start: morning(), ...BARE });
    for (const o of t.b.otters) for (const c of Object.keys(o.marks) as (keyof Otter['marks'])[]) o.marks[c] = 'never';
    const rig = objectOf(t, 'rig');
    expect(pumped(t, Math.ceil(hullFoot / perHour) + 1)).toBe(hullFoot);
    expect(deviceStatus(board(t), rig)).toBe('noRoom');
    const foot = footOf(board(t), rig);
    expect(foot).toContain(rig.tile - 1);
    for (const o of t.b.otters) o.marks.hauling = 'normal';
    t.until(() => deviceStatus(board(t), rig) === 'working', 24 * HOUR);
  });

  it('does not squeeze its shale in crumbs between other goods: it takes floor with nothing else on it', () => {
    const t = bench(1, { ...LIGHT, start: morning(), ...BARE });
    for (const o of t.b.otters) for (const c of Object.keys(o.marks) as (keyof Otter['marks'])[]) o.marks[c] = 'never';
    const rig = objectOf(t, 'rig');
    const per = B.items.stone!.volume;
    const foot = footOf(board(t), rig);
    // Next to it lies stone that leaves room for a few pieces only.
    for (const tile of foot) give(t, { tile }, 'stone', Math.floor((B.goods.floorVolume - 3) / per));
    const shale = (tile: number): number => t.b.stock[String(tile)]?.shale ?? 0;
    const lying = (): number => Object.values(t.b.stock).reduce((n, x) => n + (x.shale ?? 0), 0);
    t.until(() => lying() > 0, (B.goods.lotVolume / perHour + 1) * HOUR);
    expect([foot.map(shale), lying()]).toEqual([foot.map(() => 0), B.goods.lotVolume]);
  });

  it('is slowed down with the other machines when power is short', () => {
    const t = bench(1, { ...LIGHT, ...BARE, start: morning(), power: { ...B.power, output: 100 } });
    expect(Math.abs(pumped(t, 3) - 3 * perHour * (100 / draw))).toBeLessThanOrEqual(1);
  });

  it('moves to the new outer wall when a module is joined on its side, and nowhere otherwise', () => {
    for (const [x, y, moves] of [[9, 0, true], [9, 5, true], [9, 6, true], [9, -5, false], [0, -9, false]] as const) {
      const t = bench(1, { ...LIGHT, ...BARE, start: morning({ goods: { steel: 75, stone: 75, preservedMeal: 6 } }), day: { ...B.day, module: { ...B.day.module, wall: '', buildSeconds: 2 } } });
      const rig = objectOf(t, 'rig');
      const from = rig.tile;
      give(t, { tile: t.at(x + 4, y + 4) }, 'ore', 3);
      t.step({ type: 'module.place', tile: t.at(x, y) });
      t.until(() => t.b.joined.length === 1, 2 * HOUR);
      expect(rig.tile !== from).toBe(moves);
      expect(outward(board(t), rig.tile)).toEqual([1, 0]);
      expect(footOf(board(t), rig).length).toBeGreaterThan(0);
      expect(have(t, 'ore')).toBe(3);
      t.run(HOUR);
    }
  });
});

describe('racks', () => {
  it('those that touch are one block, whatever their kind', () => {
    const t = bench(1, { ...LIGHT, start: morning({ objects: [...HOUSE.objects, { def: 'freezerRack', x: 6, y: 2, turned: false }] }) });
    const all = rackGroup(board(t), t.at(7, 2)).map((o) => o.def).sort();
    expect(all).toEqual(['freezerRack', 'materialRack', 'materialRack', 'materialRack']);
    expect(rackGroup(board(t), t.at(6, 2), true)).toHaveLength(1);
  });
});
