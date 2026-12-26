/** The new start [director 2026-12-23]: two modules, a cut to be closed and a bare deck; what may lie and stand on that; the first raid. */
import { describe, expect, it } from 'vitest';
import { START_CONFIGS, battleConfig, type BattleConfig, type StartDef } from '../../config';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { openHoles } from './breach';
import { hourTicks, skyAt } from './calendar';
import { isInside, isOuterTile, landAt, onDeck, roomAt } from './derive';
import { fuelRate, readFuel } from './devices';
import { hungBefore } from './rig';
import { inDigReach, isAway, isOutside } from './outside';
import { foodDays } from './food';
import { signalGain } from './raid';
import { wreckPrice } from './jobs';
import { staysDoor } from './placement';
import { eachStanding } from './terrain';
import { BARE, bench, eventsOf, give, have, objectOf, putBuilding, putObject, setAll, setHour, stageRaid, store, type Bench, raised } from './testHelpers';

const B = battleConfig.battle;
const S = B.start;
const HOUR = hourTicks(battleConfig);
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
/** The game as it begins, without raids of its own. */
const begin = (over: Partial<BattleConfig> = {}, start: Partial<StartDef> = {}): Bench => bench(1, { start: { ...S, ...start }, ...BARE, ...over });

const width = (t: Bench): number => t.world.state.map.width;
/** Tiles of the hull that are open. */
const gaps = (t: Bench): number[] => [...S.gaps, ...S.wrecks].map((p) => t.at(p.x, p.y));
const place = (def: string, tile: number, turned = false, flipped = false): GameCommand => ({ type: 'build.place', def, tile, turned, flipped });
const closeCut = (t: Bench): GameCommand[] => S.gaps.map((p) => place('wall', t.at(p.x, p.y)));
/** The rim of both modules where nothing stands yet, the wrecks aside. */
const rim = (t: Bench): number[] => {
  const all = { ...t.b, joined: t.b.joined.map((m) => ({ ...m, closed: true })) };
  const base = t.world.state.map.base;
  return [...Array(width(t) * t.world.state.map.height).keys()].filter((i) => isOuterTile(all, width(t), i) && !base[String(i)]);
};
const stands = (t: Bench, tile: number): boolean => t.world.state.map.base[String(tile)]?.wrecked === false;
/** The middle of the cut, where the door has fallen. */
const DOOR = S.doors.find((d) => d.x === S.gaps[0]!.x)!;
/** Rocks or veins within reach that give the item, the nearest first: what a player would click with the pick. */
const near = (t: Bench, item: string): number[] => {
  const g = board(t);
  const [x, y] = [t.b.deck.x + B.deck.size / 2, t.b.deck.y + B.deck.size / 2];
  const far = (tile: number): number => Math.hypot((tile % width(t)) - x, Math.floor(tile / width(t)) - y);
  const all: number[] = [];
  eachStanding(B, t.world.meta.seed, t.b, width(t), t.world.state.map.height, (tile) => void (landAt(g.d, g.cfg, tile)?.item === item && inDigReach(g, tile) && all.push(tile)));
  return all.sort((p, q) => far(p) - far(q) || p - q);
};
/** The cut closed at once, without anybody's work: a wall in place of the door as well. */
const shut = (t: Bench): void => {
  for (const p of S.wrecks) {
    delete t.world.state.map.base[String(t.at(p.x, p.y))];
    putBuilding(t, 'wall', p.x, p.y);
  }
  for (const p of S.gaps) putBuilding(t, 'wall', p.x, p.y);
};

describe('the start', () => {
  it('stone stays on the open deck while there is something to build, unless hauling has the highest mark', () => {
    for (const mark of ['normal', 'first'] as const) {
      const t = begin();
      for (const [x, y] of [[1, 2], [1, 3], [2, 3]] as const) putObject(t, 'materialRack', x, y);
      // The one that builds only when nothing else is to do.
      const o = t.b.otters.find((x) => x.marks.construction === 'helping' && x.marks.hauling === 'normal')!;
      for (const x of t.b.otters) if (x !== o) for (const c of Object.keys(x.marks) as (keyof typeof x.marks)[]) x.marks[c] = 'never';
      o.marks.hauling = mark;
      t.step(...closeCut(t));
      const toRacks = (): boolean => o.haul?.to.at === 'tile' && o.haul.item === 'stone';
      let early = false;
      for (let i = 0; i < 4 * HOUR && t.b.jobs.length > 0; i++) {
        t.step();
        early ||= toRacks() && t.b.jobs.length > 0;
      }
      expect(early).toBe(mark === 'first');
      // With all of it built the racks are filled.
      if (mark === 'normal') t.until(toRacks, HOUR);
    }
  });

  it('is what was decided, pinned here and nowhere else', () => {
    expect([1 + S.modules.length, S.fuel, B.fuel.perHour, B.fuel.perModule, S.firstRaid]).toEqual([2, 300, 10, 5, { from: 42, to: 46, monsters: null }]);
    expect(S.piles.map((p) => [p.item, p.amount])).toEqual([['stone', 400], ['steel', 300], ['steelRound', 200] /* [ops, for testing] */, ['preservedMeal', 29]]);
    expect(['bed', 'gearRack', 'fuelTank'].map((def) => B.objects[def]!.cost)).toEqual([{ stone: 20 }, { steel: 25 }, { steel: 20 }]);
  });

  it('is a core with one open side and a bare deck beside it; nothing else but the generator, the rig and what the first raid is met with', () => {
    const t = begin();
    const { base, mount } = t.world.state.map;
    const n = B.deck.size;
    const joint = [...gaps(t)].sort((p, q) => p - q);
    expect(joint).toHaveLength(n);
    // The cut is the side toward the other module.
    for (const tile of joint) expect(onDeck(t.b, width(t), tile - 1) && !isInside(t.b, width(t), tile - 1)).toBe(true);
    expect(Object.keys(base)).toHaveLength(4 * (n - 1) - S.gaps.length);
    expect(Object.values(base).filter((x) => x.def === 'door' && !x.wrecked)).toHaveLength(1);
    expect(Object.keys(base).filter((k) => base[k]!.wrecked).map(Number)).toEqual(S.wrecks.map((p) => t.at(p.x, p.y)).sort((p, q) => p - q));
    expect(Object.keys(mount)).toHaveLength(1);
    expect([...new Set(t.b.objects.map((o) => o.def))].sort()).toEqual(['firingStep', 'gearRack', 'heart', 'rig']);
    expect(t.b.crops).toEqual({});
    for (const { item, amount } of S.piles) expect(have(t, item)).toBe(amount);
    for (const key of Object.keys(t.b.stock)) expect(isInside(t.b, width(t), Number(key))).toBe(false);
    expect(store(t)).toBe(S.fuel);
    t.step();
  });

  it('has its door halfway along the side across from the cut, with nothing before it; everybody goes in and out there once the cut is closed', () => {
    const n = B.deck.size;
    const [door] = S.doors.filter((d) => d !== DOOR);
    expect(door).toEqual({ def: 'door', x: n - 1, y: Math.floor(n / 2) }); // [director 2026-12-25]
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = bench(seed, { start: S, ...BARE, land: B.land });
      shut(t);
      const at = t.at(door!.x, door!.y);
      const g = board(t);
      for (const beside of [at - 1, at + 1]) expect([seed, g.d.objectOn[beside], hungBefore(g, beside), g.d.land[beside]]).toEqual([seed, -1, undefined, 0]);
      for (let x = 2; x <= 6; x++) putObject(t, 'materialRack', x, 6);
      t.step({ type: 'dig.mark', tiles: near(t, 'stone').slice(0, 6), on: true });
      const passes = new Set<number>();
      const outside = (): boolean => t.b.otters.some((o) => isOutside(board(t), o));
      const pass = (): void => t.b.otters.forEach((o) => void (o.y * width(t) + o.x === at && passes.add(o.id)));
      t.until(() => (pass(), outside()), 6 * HOUR);
      t.until(() => (pass(), !outside()), 6 * HOUR);
      expect(passes.size).toBeGreaterThan(0);
      expect(t.b.dug.stone ?? 0).toBeGreaterThan(0);
    }
  });

  it('has meals until what is sown on day 2 is ripe, and a day longer', () => {
    const ripe = 2 * B.time.hoursPerDay + B.day.crops.mushroom!.hours - S.hour;
    const eaten = ((ripe + B.time.hoursPerDay) / B.time.hoursPerDay) * B.day.food.perDay * S.otters.length;
    const { nutrition } = B.day.items.preservedMeal!;
    const meals = S.piles.find((p) => p.item === 'preservedMeal')!.amount;
    // They begin with a full belly.
    expect(meals * nutrition + S.otters.length * 100).toBeGreaterThanOrEqual(eaten);
    expect((meals - 6) * nutrition + S.otters.length * 100).toBeLessThan(eaten);
  });

  it('everything a base needs can be built from the first moment', () => {
    const t = begin();
    ([['bed', 1, 2], ['workbench', 5, 7, true], ['fuelTank', 3, 2], ['stove', 6, 2], ['smelter', 7, 3], ['materialRack', 6, 1], ['freezerRack', 2, 2]] as [string, number, number, boolean?][]).forEach(([def, x, y, flipped]) => expect([def, t.reason(place(def, t.at(x, y), false, flipped))]).toEqual([def, null]));
  });

  it('two modules burn and call what one did; each one more adds to it', () => {
    const t = begin();
    const signal = signalGain(t.config, t.b);
    const { burns } = B.growth.tiers[0]!;
    expect(fuelRate(board(t))).toBe(burns + B.fuel.perHour);
    expect(signal).toBeCloseTo(B.raids.signal.pace * (B.growth.tiers[0]!.output / B.raids.signal.outputPer + B.raids.signal.perModule + B.raids.signal.perOtter * S.otters.length), 9);
    t.b.joined.push({ x: t.b.deck.x, y: t.b.deck.y - B.deck.size, closed: false });
    expect(fuelRate(board(t))).toBe(burns + B.fuel.perHour + B.fuel.perModule);
    expect(signalGain(t.config, t.b)).toBeCloseTo(signal + B.raids.signal.pace * B.raids.signal.perModule, 9);
    expect(readFuel(board(t)).store).toBeLessThan(S.fuel / (burns + B.fuel.perHour));
  });

  it('brings the first raid on the evening of day 2, whatever the seed', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const t = bench(seed, { start: S, raids: B.raids });
      const sky = skyAt(battleConfig, t.b.nextRaid);
      expect([sky.day, sky.hour >= 18 && sky.hour < 22]).toEqual([2, true]);
    }
  });

  it('the other way to start has two closed modules', () => {
    const { start } = START_CONFIGS.lastDay.battle;
    const t = bench(1, { start });
    expect([t.b.joined.length, t.b.joined.every((m) => m.closed), openHoles(board(t))]).toEqual([1, true, []]);
    t.run(5);
  });
});

describe('the stores', () => {
  it('food that is being carried counts as food', () => {
    const t = begin();
    const days = foodDays(board(t));
    putObject(t, 'materialRack', 2, 3);
    objectOf(t, 'materialRack').accepts = ['preservedMeal'];
    t.until(() => t.b.otters.some((o) => o.carry?.item === 'preservedMeal'), HOUR);
    expect(foodDays(board(t))).toBeCloseTo(days);
  });
});

describe('the door in the cut', () => {
  it('lies in the middle, as open as a hole, and is not raised by itself while nothing is planned beside it', () => {
    const t = begin();
    const tile = t.at(DOOR.x, DOOR.y);
    expect(t.world.state.map.base[String(tile)]).toMatchObject({ def: 'door', wrecked: true });
    expect(openHoles(board(t))).toContain(tile);
    t.run(3 * HOUR);
    expect(t.b.jobs.some((j) => j.tile === tile)).toBe(false);
    expect(t.world.state.map.base[String(tile)]!.wrecked).toBe(true);
    // One wall beside it is enough.
    t.step(place('wall', t.at(DOOR.x, DOOR.y + 1)));
    t.step();
    expect(t.b.jobs.find((j) => j.tile === tile)).toMatchObject({ kind: 'repair', def: 'door' });
  });

  it('stays a door under a line of walls, and gives way to a single wall that is ordered on it', () => {
    const t = begin();
    const tile = t.at(DOOR.x, DOOR.y);
    expect([staysDoor(board(t), 'wall', tile), staysDoor(board(t), 'door', tile), staysDoor(board(t), 'wall', t.at(S.wrecks[0]!.x, S.wrecks[0]!.y))]).toEqual([true, false, false]);
    expect(t.reason(place('wall', tile))).toBe(null);
  });
});

describe('closing it', () => {
  it('the wrecks are raised without a word, the door among them once walls are planned beside it, and the cut is closed within two hours; then the core is a room', () => {
    const t = begin();
    expect(roomAt(board(t).d, t.at(1, 4))).toBeUndefined();
    t.step(...closeCut(t));
    t.until(() => gaps(t).every((x) => stands(t, x)), 2 * HOUR);
    expect(t.b.joined[0]!.closed).toBe(false);
    expect(roomAt(board(t).d, t.at(1, 4))).toBeDefined();
    expect(openHoles(board(t))).toEqual([]);
    expect(have(t, 'stone')).toBe(400 - S.gaps.length * B.structures.wall!.cost.stone! - 2 * wreckPrice(board(t), 'wall').stone! - wreckPrice(board(t), 'door').stone!);
    expect(t.world.state.map.base[String(t.at(DOOR.x, DOOR.y))]).toMatchObject({ def: 'door', wrecked: false });
  });

  it('wrapping both takes about four hours and most of the stone; then both are inside', () => {
    const t = begin();
    const walls = rim(t);
    expect(walls).toHaveLength(3 * B.deck.size - 2);
    const events = t.step(...walls.map((x) => place('wall', x)));
    events.push(...t.until(() => t.b.joined[0]!.closed, 4.1 * HOUR));
    expect(eventsOf(events, 'module.closed')).toHaveLength(1);
    expect(openHoles(board(t))).toEqual([]);
    expect(have(t, 'stone')).toBeLessThan(160);
    // The cut is floor now.
    expect(t.reason(place('bed', t.at(0, 4)))).toBe(null);
    expect(roomAt(board(t).d, t.at(-4, 4))).toBe(roomAt(board(t).d, t.at(1, 4)));
  });

  it('by the first night walls and beds stand', () => {
    const t = begin({ land: B.land });
    // Walls around both modules take nearly all the stone: that for the beds is dug.
    t.step({ type: 'dig.mark', tiles: near(t, 'stone').slice(0, 6), on: true }, ...rim(t).map((x) => place('wall', x)), ...[[7, 2], [6, 2], [7, 4]].map(([x, y]) => place('bed', t.at(x!, y!))));
    t.until(() => t.b.jobs.length === 0, (B.time.bed - S.hour) * HOUR);
    t.run(6 * HOUR);
    expect(t.b.otters.every((o) => o.bed >= 0 || !o.asleep)).toBe(true);
  });

  it('nobody is shut in or out for good: whoever is on the open deck when the cut closes comes round by the door', () => {
    const t = begin({}, { otters: S.otters.map((o, i) => (i === 0 ? { ...o, x: -7, y: 6 } : o)) });
    shut(t);
    const o = t.b.otters[0]!;
    t.step({ type: 'otter.arm', otter: o.id, on: true }, { type: 'otter.move', otter: o.id, tile: t.at(2, 2) });
    t.until(() => o.x === t.b.deck.x + 2 && o.y === t.b.deck.y + 2, t.seconds(40));
  });

  it('two modules that lie open side by side close together', () => {
    const t = begin({ day: { ...B.day, module: { ...B.day.module, wall: '' } } }, { wrecks: [], gaps: [] , modules: [{ x: -9, y: 0, closed: false }, { x: -18, y: 0, closed: false }] });
    raised(t);
    for (const tile of rim(t)) putBuilding(t, 'wall', (tile % width(t)) - t.b.deck.x, Math.floor(tile / width(t)) - t.b.deck.y);
    t.step();
    expect(t.b.joined.map((m) => m.closed)).toEqual([true, true]);
  });
});

describe('no dead end', () => {
  it('without steel, smelter and workbench: stone and ore from outside make a smelter, and that the steel for the rest', () => {
    // Not even stone is aboard, only the food.
    const t = begin({ land: B.land }, { piles: S.piles.filter((p) => !['stone', 'steel'].includes(p.item)) });
    expect(['stone', 'steel', 'ore'].map((item) => have(t, item))).toEqual([0, 0, 0]);
    expect(t.b.objects.filter((o) => B.objects[o.def]!.device?.crewed)).toEqual([]);
    t.step({ type: 'dig.mark', tiles: [...near(t, 'stone').slice(0, 6), ...near(t, 'ore').slice(0, 6)], on: true }, place('smelter', t.at(6, 2)));
    t.until(() => t.b.objects.some((o) => o.def === 'smelter'), 12 * HOUR);
    expect(t.b.made.steel ?? 0).toBe(0);
    // No stock target is set: the plan that waits for steel is enough.
    t.step(place('workbench', t.at(5, 7), false, true));
    t.until(() => t.b.objects.some((o) => o.def === 'workbench'), 12 * HOUR);
    expect(t.b.made.steel).toBeGreaterThanOrEqual(B.objects.workbench!.cost.steel!);
  });
});

describe('a night without anything', () => {
  it('all sleep on the floor, eat off the floor, and nothing is lost', () => {
    const t = begin();
    t.run(24 * HOUR);
    expect(t.b.otters.every((o) => !o.down)).toBe(true);
    expect(have(t, 'stone')).toBe(400 - 2 * wreckPrice(board(t), 'wall').stone!);
    expect(have(t, 'preservedMeal')).toBeLessThan(29);
  });
});

describe('the bare deck', () => {
  it('goods are carried out of the way of what is built among them', () => {
    const t = begin();
    const { x, y, item } = S.piles[0]!;
    give(t, { tile: t.at(6, 6) }, 'ore', B.objects.smelter!.cost.ore!);
    t.step(place('smelter', t.at(x, y)), place('firingStep', t.at(x + 2, y)), place('wall', t.at(x + 3, y)));
    t.until(() => t.b.jobs.length === 0, 3 * HOUR);
    expect(t.b.stock[String(t.at(x + 3, y))]).toBeUndefined();
    expect(have(t, item)).toBeGreaterThan(300);
  });

  it('with the cut closed its goods are still brought in, round by the door', () => {
    const t = begin();
    shut(t);
    const rack = putObject(t, 'materialRack', 6, 1);
    const tile = t.b.objects.find((o) => o.id === rack)!.tile;
    t.until(() => (t.b.stock[String(tile)]?.steel ?? t.b.stock[String(tile)]?.stone ?? 0) >= 75, 3 * HOUR);
    // And plans over there are worked on.
    t.step(place('bed', t.at(-3, 6)));
    t.until(() => t.b.objects.some((o) => o.def === 'bed'), 3 * HOUR);
  });

  it('walls that stand alone carry turrets, and steps look out beside the rim', () => {
    const t = begin();
    t.step(place('wall', t.at(-5, 0)));
    t.until(() => stands(t, t.at(-5, 0)), HOUR);
    t.step({ type: 'debug.goods', item: 'turret', amount: 1 }, place('turret', t.at(-5, 0)), place('firingStep', t.at(-6, 1)));
    t.until(() => t.b.jobs.length === 0, HOUR);
    expect(t.world.state.map.mount[String(t.at(-5, 0))]?.def).toBe('turret');
  });

  it('at the alarm everybody on it comes into the core, the cut open or closed', () => {
    for (const closed of [false, true]) {
      const t = begin({}, { otters: S.otters.map((o, i) => ({ ...o, x: -7 + i, y: 6 })) });
      if (closed) shut(t);
      stageRaid(t, [[4, 60]], 1e6)[0]!.wake = 1e9;
      t.until(() => t.b.otters.every((o) => isInside(t.b, width(t), o.y * width(t) + o.x)), t.seconds(30));
    }
  });

  it('monsters walk over it and in through the cut; with the cut closed they stay outside until a wall falls', () => {
    const t = begin();
    // They find the cut open when they set out.
    for (const m of stageRaid(t, [[-20, 4], [-20, 5], [-20, 3]], 1e6)) m.rollOnArrival = true;
    t.until(() => t.b.monsters.some((m) => m.inside && isInside(t.b, width(t), m.y * width(t) + m.x)), t.seconds(60));

    const u = begin();
    shut(u);
    stageRaid(u, [[-20, 4], [-20, 5], [-20, 3]], 1e6);
    let fell = false;
    for (let i = 0; i < u.seconds(60); i++) {
      fell ||= eventsOf(u.step(), 'breach').length > 0;
      if (!fell) expect(u.b.monsters.some((m) => isInside(u.b, width(u), m.y * width(u) + m.x))).toBe(false);
    }
  });

  it('nothing that lies or stands on it is lost on a drive', () => {
    const t = begin();
    give(t, { tile: t.at(-6, 7) }, 'ore', 5);
    const before = Object.fromEntries(Object.keys(B.items).map((item) => [item, have(t, item)]));
    setAll(t, { hunger: 100 });
    t.step();
    for (const j of [...t.b.jobs]) t.step({ type: 'job.cancel', job: j.id });
    t.step({ type: 'travel.set', moving: true });
    t.run(2 * HOUR);
    expect(t.b.travel.phase).toBe('moving');
    for (const item of ['stone', 'steel', 'ore']) expect(have(t, item)).toBe(before[item]);
  });

  it('the machine waits for one that would be cut off on it, asleep or at work, and for one that is down there', () => {
    for (const down of [false, true]) {
      const t = begin({}, { otters: S.otters.map((o, i) => (i === 0 ? { ...o, x: -7, y: 6 } : o)) });
      shut(t);
      const o = t.b.otters[0]!;
      if (down) Object.assign(o, { hp: 0, down: true, malnutrition: 0.9 });
      else t.step(place('stove', t.at(-7, 4)));
      expect([isAway(board(t), o), isOutside(board(t), o)]).toEqual([true, false]);
      t.step({ type: 'travel.set', moving: true });
      expect(t.b.travel).toMatchObject({ phase: 'anchored', leaving: true });
      t.until(() => t.b.travel.phase === 'folding', 2 * HOUR);
      expect(isInside(t.b, width(t), o.y * width(t) + o.x)).toBe(true);
    }
  });

  it('with the cut open, or a door in it, nobody has to be waited for', () => {
    const t = begin({}, { otters: S.otters.map((o, i) => (i === 0 ? { ...o, x: -7, y: 6 } : o)) });
    expect(isAway(board(t), t.b.otters[0]!)).toBe(false);
    t.step({ type: 'travel.set', moving: true });
    expect(t.b.travel.phase).toBe('folding');
  });

  it('the rig stays on the core, on the side away from the cut', () => {
    const t = begin();
    expect(onDeck(t.b, width(t), objectOf(t, 'rig').tile + 1)).toBe(false);
  });
});

describe('the first raid', () => {
  /** The night of the first raid as it comes by itself, with the lever pulled two seconds after the alarm. Who is down when it is over; null = lost. */
  const fight = (seed: number, build: (t: Bench) => void): number | null => {
    const t = bench(seed, { start: S, raids: B.raids });
    build(t);
    // Straight to its evening, with the signal a base of this size has by then.
    setHour(t, S.firstRaid.from - 1);
    t.b.signal = S.signal + signalGain(t.config, t.b);
    t.until(() => t.b.raid !== null, (S.firstRaid.to - S.firstRaid.from + 2) * HOUR);
    t.run(2);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.raid === null || t.world.over !== null, t.seconds(600));
    return t.world.over ? null : t.b.records.at(-1)!.downed.length;
  };
  /** How many of the first raids that are not lost, seed by seed. */
  const held = (seeds: number, build: (t: Bench) => void): number => Array.from({ length: seeds }, (_, i) => fight(i + 1, build)).filter((down) => down !== null).length;

  it('is held with the cut closed by the basic guns and the one turret of the start, nearly always', () => {
    expect(held(10, shut)).toBeGreaterThanOrEqual(8);
  });

  it('can be held with both modules wrapped and a turret more: more wall to hold, so not every time', () => {
    const wrapped = (t: Bench): void => {
      for (const p of S.wrecks) delete t.world.state.map.base[String(t.at(p.x, p.y))];
      for (const tile of rim(t)) putBuilding(t, 'wall', (tile % width(t)) - t.b.deck.x, Math.floor(tile / width(t)) - t.b.deck.y);
      putBuilding(t, 'turret', -9, 0);
      putObject(t, 'firingStep', -8, 1);
    };
    expect(held(6, wrapped)).toBeGreaterThanOrEqual(3);
  });

  it('may well be lost by whoever has built nothing', () => {
    expect(held(8, () => undefined)).toBeLessThan(8);
  });

  it('begins the last day short of fuel, and ten of its hours on a field are enough', () => {
    const { start, era, fuel, growth, objects, time } = START_CONFIGS.lastDay.battle;
    const burns = fuel.perHour + growth.tiers[0]!.burns;
    const aboard = start.fuel + (start.goods.shale ?? 0);
    const { perHour, fieldPace } = objects.rig!.device!;
    const dark = era.darkDays * time.hoursPerDay * burns;
    expect(aboard).toBeLessThan(dark);
    expect(aboard + 10 * perHour * fieldPace).toBeGreaterThanOrEqual(dark + era.warningHours * burns);
  });
});
