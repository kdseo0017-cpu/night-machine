/** Digging outside, the ground, the rig on the hull, and coming in again (docs/DECISIONS.md, 2026-12-23, addendum 15). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { TileIndex } from '../map/types';
import { at, readBattle, type Board } from './battle';
import { deviceStatus, homePower, paceHere } from './devices';
import { footprint, landAt } from './derive';
import { amountOf, objectAt, rackGroup, room } from './goods';
import { digStop, homeSpot, inDigReach, isMarked, isOutside, leftIn, markedTiles, patchOf } from './outside';
import { hangsAt, onField, outward, overField } from './rig';
import { crush, eachFieldTile, eachStanding, fieldOfSquare, fieldsOnMap, groundKey, inField, standingAt, tileOfGround, type Field } from './terrain';
import { BARE, bench, eventsOf, give, have, objectOf, putObject, setAll, setHour, stageRaid, type Bench, HOUSE, giving } from './testHelpers';
import type { BattleState, Otter } from './types';
import { FAR, reachOf, sidesOf } from './ways';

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
  const stateAt = (x: number, y: number): BattleState => ({ deck: { x: B.deck.margin, y: B.deck.margin, size: B.deck.size }, joined: [], travel: { x, y }, land: { left: {}, marked: {}, heaps: {} } }) as unknown as BattleState;
  const from = (v: number): number => Math.max(B.deck.margin - v, 0, v - B.deck.margin - B.deck.size + 1);
  const STOPS = Array.from({ length: 40 }, (_, k): [number, number] => [((k * 97) % 1371) - 600, ((k * 211) % 997) - 500]);

  it('has rock and ore at every stop, whichever way it lies, and on average what was asked for', () => {
    const sum = { stone: 0, ore: 0 };
    let stops = 0;
    for (let seed = 1; seed <= 15; seed++) {
      for (const [x, y] of STOPS) {
        const b = stateAt(x, y);
        crush(B, seed, b, W);
        const got = { stone: 0, ore: 0 };
        eachStanding(B, seed, b, W, W, (t, def) => {
          const beside = [from(t % W), from(Math.floor(t / W))] as const;
          if (B.terrain[def]!.blocksMove) expect(Math.max(...beside)).toBeGreaterThan(B.land.clearance);
          // A great lode comes on top of what every stop has.
          if (def === B.land.lodes.def) return;
          if (beside[0] ** 2 + beside[1] ** 2 <= near ** 2 && Math.max(...beside) > 0) got[B.terrain[def]!.item as 'stone' | 'ore'] += B.terrain[def]!.amount;
        });
        expect(got.stone).toBeGreaterThan(0);
        expect(got.ore).toBeGreaterThan(0);
        sum.stone += got.stone;
        sum.ore += got.ore;
        stops++;
      }
    }
    expect(Math.abs(sum.stone / stops - 400)).toBeLessThan(60);
    expect(Math.abs(sum.ore / stops - 300)).toBeLessThan(60);
  });

  it('is the same whichever way it is worked out, and wherever it is seen from', () => {
    const key = (b: BattleState, t: TileIndex): string => groundKey(b, t, W);
    const seen = new Map<string, string>();
    for (const [x, y] of [[0, 0], [58, -31], [-1234, 777], [-1200, 760]] as const) {
      const b = stateAt(x, y);
      const all = new Map<TileIndex, string>();
      eachStanding(B, 3, b, W, W, (t, def) => all.set(t, def));
      for (let t = 0; t < W * W; t += 1) {
        const def = all.get(t) ?? '';
        if (def || t % 37 === 0) expect(standingAt(B, 3, b, t, W)).toBe(def);
        expect(tileOfGround(b, key(b, t), W, W)).toBe(t);
        if (seen.has(key(b, t))) expect(seen.get(key(b, t))).toBe(def);
        seen.set(key(b, t), def);
      }
    }
  });

  it('has a field of shale in every square, along or across, none where the run begins, and one the first fuel reaches', () => {
    const { square, long, half, free, bend, round } = B.land.fields;
    const shapes = new Set<boolean>();
    for (let seed = 1; seed <= 20; seed++) {
      for (let sy = -2; sy <= 2; sy++) {
        for (let sx = -2; sx <= 2; sx++) {
          const f = fieldOfSquare(B, seed, sx, sy);
          if (!f) {
            // Only where the start is.
            expect([sx, sy].every((n) => n === 0 || n === 1)).toBe(true);
            continue;
          }
          const [longer, shorter] = [Math.max(f.w, f.h), Math.min(f.w, f.h)];
          shapes.add(f.w > f.h);
          // Lobes and the bend make it broader than the oblong it is drawn from, never narrower.
          expect(longer >= long.from && shorter >= 2 * half.from + 1).toBe(true);
          expect(longer <= Math.max(long.to, (2 * half.to + 1) * round.to + 4 * bend) + 2 && shorter <= (2 * half.to + 1) * round.to + 4 * bend + 2).toBe(true);
          const [x, y] = [(f.midX - f.w + 1) / 2, (f.midY - f.h + 1) / 2];
          expect([Math.floor(x / square), Math.floor((x + f.w - 1) / square), Math.floor(y / square), Math.floor((y + f.h - 1) / square)]).toEqual([sx, sx, sy, sy]);
        }
      }
      const b = stateAt(0, 0);
      const tiles: number[] = [];
      eachFieldTile(B, seed, b, W, W, (t) => tiles.push(t));
      const nearest = Math.min(...tiles.map((t) => Math.max(from(t % W), from(Math.floor(t / W)))));
      expect(nearest).toBeGreaterThan(free - 1);
      expect(2 * nearest).toBeLessThan((HOUSE.fuel / B.fuel.perHour) * B.time.hourSeconds * B.travel.speed);
    }
    expect(shapes.size).toBe(2);
  });
});

describe('the outline of a field of shale', () => {
  const { fields } = B.land;
  function* some(): Generator<{ f: Field; tiles: Set<string> }> {
    for (let seed = 1; seed <= 25; seed++) for (const [sx, sy] of [[-1, -1], [2, 0], [0, 2], [3, 3]] as const) {
      const f = fieldOfSquare(B, seed, sx, sy)!;
      const tiles = new Set<string>();
      for (let y = sy * fields.square; y < (sy + 1) * fields.square; y++) for (let x = sx * fields.square; x < (sx + 1) * fields.square; x++) if (inField(f, x, y)) tiles.add(`${x},${y}`);
      yield { f, tiles };
    }
  }

  it('is bent and lobed, with bays: no oblong, but one piece, and its middle belongs to it', () => {
    let filled = 0;
    let n = 0;
    for (const { f, tiles } of some()) {
      n++;
      filled += tiles.size / (f.w * f.h);
      const [x0, y0] = [(f.midX - f.w + 1) / 2, (f.midY - f.h + 1) / 2];
      for (const key of tiles) {
        const [x, y] = key.split(',').map(Number) as [number, number];
        expect(x >= x0 && x < x0 + f.w && y >= y0 && y < y0 + f.h).toBe(true);
      }
      const from = `${Math.floor(f.midX / 2)},${Math.floor(f.midY / 2)}`;
      expect(tiles.has(from)).toBe(true);
      const joined = new Set([from]);
      for (const key of joined) {
        const [x, y] = key.split(',').map(Number) as [number, number];
        for (const next of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]) if (tiles.has(next)) joined.add(next);
      }
      // A crumb of a few tiles may lie beside a bay.
      expect(joined.size).toBeGreaterThan(0.97 * tiles.size);
    }
    expect(filled / n).toBeLessThan(0.8);
  });

  it('holds about as many tiles as the oblongs it took the place of', () => {
    // An oblong with round corners fills 0.93 of its rectangle.
    const before = 0.93 * ((fields.long.from + fields.long.to) / 2) * (fields.half.from + fields.half.to + 1);
    const sizes = [...some()].map(({ tiles }) => tiles.size);
    expect(Math.abs(sizes.reduce((sum, x) => sum + x, 0) / sizes.length / before - 1)).toBeLessThan(0.08);
  });
});

describe('digging', () => {
  it('stone comes four times as fast as ore, pinned here and nowhere else', () => {
    expect([B.terrain.tallRock!.perHour, B.terrain.oreVein!.perHour]).toEqual([60, 15]);
  });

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

  /** Stone fills every rack that takes it, but for so many full loads; what no rack takes lies nowhere yet. */
  const fillRacks = (t: Bench, loads: number): void => {
    let room = loads;
    for (const o of t.b.objects) {
      const most = Math.floor(B.objects[o.def]!.rackVolume / B.items.stone!.volume);
      if (most === 0 || !o.accepts.includes('stone')) continue;
      if (t.b.stock[String(o.tile)]) o.accepts = o.accepts.filter((x) => x !== 'stone');
      else give(t, { tile: o.tile }, 'stone', most - (room-- > 0 ? carryMost('stone') : 0));
    }
  };

  it('goes on with full racks: the loads go on the bare floor, and to where nothing is in the way first [director 2026-12-25]', () => {
    const t = bench(1, { ...LIGHT, start: morning() });
    const o = digger(t);
    fillRacks(t, 0);
    const before = have(t, 'stone');
    t.step({ type: 'dig.mark', tiles: standing(t, 'stone'), on: true });
    t.until(() => have(t, 'stone') === before + 2 * carryMost('stone') && !o.carry, 12 * HOUR);
    const g = board(t);
    const beside = new Set(t.b.objects.filter((x) => B.objects[x.def]!.bed || B.objects[x.def]!.device).flatMap((x) => sidesOf(g, footprint(B.objects[x.def]!, x.tile, x.turned, g.d.width))));
    const floor = Object.keys(t.b.stock).map(Number).filter((tile) => !t.b.objects.some((x) => x.tile === tile));
    expect(floor.reduce((n, tile) => n + amountOf(t.b.stock[String(tile)], 'stone'), 0)).toBe(2 * carryMost('stone'));
    for (const tile of floor) {
      expect(amountOf(t.b.stock[String(tile)], 'stone')).toBe(Math.floor(B.goods.floorVolume / B.items.stone!.volume));
      expect([g.d.deck[tile], g.d.inside[tile], beside.has(tile), g.map.base[String(tile)]?.def]).toEqual([1, 1, false, undefined]);
    }
  });

  it('no more go out than there is room for full loads on the whole deck, and with none they stay and it says why', () => {
    for (const loads of [0, 1]) {
      const t = bench(1, { ...LIGHT, start: morning() });
      for (const o of t.b.otters) for (const c of Object.keys(o.marks) as (keyof Otter['marks'])[]) o.marks[c] = c === 'mining' ? 'first' : 'never';
      // Everybody is full and rested: nobody carries anything else about.
      setAll(t, { hunger: 100, rest: 100 });
      fillRacks(t, loads);
      const g = board(t);
      for (let tile = 0; tile < g.d.deck.length; tile++) {
        const free = objectAt(g, tile) ? 0 : room(g, { at: 'tile', id: tile }, 'stone');
        if (free > 0) give(t, { tile }, 'stone', free);
      }
      t.step({ type: 'dig.mark', tiles: standing(t, 'stone'), on: true });
      expect(digStop(board(t))).toBe(loads === 0 ? 'noRoom' : null);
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
  const { outVolume: buffer } = B.objects.rig!.device!;
  const TANKLESS = HOUSE.objects.filter((o) => B.objects[o.def]!.tankVolume === 0);
  const pumped = (t: Bench, hours: number): number => {
    const from = t.b.made.shale ?? 0;
    t.run(hours * HOUR);
    return (t.b.made.shale ?? 0) - from;
  };

  it('hangs on the hull from the start, pumps while the machine stands and draws its power', () => {
    // How fast it is, and how much faster over a field, is pinned in ./dry.test.ts.
    expect([draw, buffer]).toEqual([150, 75]);
    const t = bench(1, { ...LIGHT, start: morning({ objects: TANKLESS, fuel: B.fuel.capacity }), ...BARE });
    const rig = objectOf(t, 'rig');
    expect(outward(board(t), rig.tile)).toEqual([1, 0]);
    expect(onField(board(t))).toBe(false);
    expect(Math.abs(pumped(t, 3) - 3 * perHour)).toBeLessThanOrEqual(1);
    expect(homePower(board(t))).toMatchObject({ demand: draw, share: 1 });
    t.step({ type: 'travel.set', moving: true });
    expect(deviceStatus(board(t), rig)).toBe('notAnchored');
    // What it has pumped stays in its own store.
    const kept = rig.holds.shale;
    expect(kept).toBeGreaterThan(0);
    t.until(() => t.b.travel.phase === 'moving', t.seconds(10));
    expect(rig.holds.shale).toBe(kept);
  });

  it('is three times as fast with a field right before it, and not with one under the hull alone', () => {
    const t = bench(1, { ...LIGHT, start: morning(), ...BARE });
    const [f] = fieldsOnMap(B, 1, t.b, t.world.state.map.width, t.world.state.map.height);
    const rig = objectOf(t, 'rig');
    const { width } = t.world.state.map;
    const before = hangsAt(board(t), rig);
    const put = (x: number, y: number): void => {
      Object.assign(t.b.travel, { x: x - (before % width), y: y - Math.floor(before / width) });
      t.sim.dropDerived(t.world);
    };
    // The last tile of the field on the side the rig looks to, and the one after it.
    const y = Math.floor(f!.midY / 2);
    let x = Math.floor(f!.midX / 2);
    while (inField(f!, x + 1, y)) x++;
    put(x + 1, y);
    expect(t.b.travel.x + rig.tile % width).toBe(x);
    expect([onField(board(t)), overField(board(t), rig), paceHere(board(t), B.objects.rig!.device!, 'shale', rig)]).toEqual([false, false, perHour]);
    expect(overField(board(t), rig, -1)).toBe(true);
    put(x, y);
    expect([onField(board(t)), overField(board(t), rig), paceHere(board(t), B.objects.rig!.device!, 'shale', rig)]).toEqual([true, true, perHour * fieldPace]);
    expect(Math.abs(pumped(t, 2) - 2 * perHour * fieldPace)).toBeLessThanOrEqual(1);
  });

  it('without a tank it stops when its own store is full, and goes on when a tank stands', () => {
    const t = bench(1, { ...LIGHT, start: morning({ objects: TANKLESS, fuel: B.fuel.capacity }), ...BARE });
    const rig = objectOf(t, 'rig');
    t.b.made.shale = (t.b.made.shale ?? 0) + buffer - perHour;
    rig.holds = { shale: buffer - perHour };
    t.run(2 * HOUR);
    expect([rig.holds.shale, deviceStatus(board(t), rig)]).toEqual([buffer, 'noRoom']);
    putObject(t, 'fuelTank', 1, 5);
    t.run(2);
    expect([rig.holds, deviceStatus(board(t), rig)]).toEqual([{}, 'working']);
  });

  it('is slowed down with the other machines when power is short', () => {
    const t = bench(1, { ...LIGHT, ...BARE, start: morning(), growth: giving(100) });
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
