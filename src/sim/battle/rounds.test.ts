/** Ammunition for the turrets [director 2026-12-26] (docs/DECISIONS.md, addenda 46 to 48): what a store holds, who fills it, and what makes it. */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import type { GameCommand, GameEvent } from '../types';
import { readBattle, type Board } from './battle';
import { ammoLiesWhere, fuelWorth, total } from './goods';
import { callingTurrets, heldBack } from './loading';
import { inMagazines, readAmmo } from './rounds';
import { BARE, HOUSE, bench, eventsOf, give, have, objectOf, putBuilding, putObject, setAll, setAmmo, stageRaid, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds;
const [GUN, MORTAR, FLAME, BIG] = ['turret', 'mortar', 'flame', 'autocannon'] as const;
const ROUND = B.weapons[GUN]!.ammo!.item;
const SHELL = B.weapons[MORTAR]!.ammo!.item;
const FULL = B.weapons[GUN]!.ammo!.holds;
const RECIPES = B.objects.workbench!.device!.recipes!;
/** One turret in the corner, and no goods for it anywhere. */
const BASE: StartDef = { ...HOUSE, doors: [], crops: [], turrets: [{ def: GUN, x: 8, y: 0 }], goods: {} };

const make = (over: Partial<BattleConfig> = {}, start: Partial<StartDef> = {}): Bench => bench(1, { ...BARE, ...over, start: { ...BASE, ...start } });
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const corner = (t: Bench): number => t.at(8, 0);
const left = (t: Bench, tile = corner(t)): number => readAmmo(board(t), tile)!.pieces;
const load = (t: Bench, o: Otter, tile = corner(t)): GameCommand => ({ type: 'otter.do', otter: o.id, tile });
/** Whoever is on the way to a turret, or stands there and loads it. */
const loaders = (t: Bench): Otter[] => t.b.otters.filter((o) => o.haul?.to.at === 'mount');
/** Monsters that stay where they are put and live on, and otters that keep away from the fight. */
function siege(t: Bench, spots: [number, number][] = [[12, 0]]): void {
  for (const m of stageRaid(t, spots, 1e9)) m.wake = 1e9;
}
const shots = (events: GameEvent[], tile: number): number => eventsOf(events, 'shot').filter((e) => e.shooter === tile).length;

describe('what a turret fires', () => {
  it('has the numbers that the director gave', () => {
    const { weapons } = B;
    expect(weapons[GUN]!.ammo!.holds).toBe(150);
    expect(weapons[BIG]!.ammo).toEqual({ item: ROUND, holds: 450, shots: 1 });
    expect(weapons[FLAME]!.ammo!.item).toBe('chemfuel');
    expect(weapons[B.otter.weapon]!.ammo).toBeNull();
    // Rounds are made of steel, in ten minutes of the clock at most.
    expect(Object.keys(RECIPES[ROUND]!.takes)).toEqual(['steel']);
    expect(RECIPES[ROUND]!.seconds).toBeLessThanOrEqual(HOUR / 6);
    // Two steel and fuel worth six of raw fuel, whichever it is.
    for (const takes of [RECIPES[SHELL]!.takes, RECIPES[SHELL]!.or!]) {
      expect(takes.steel).toBe(2);
      expect(fuelWorth(B, takes)).toBe(6);
    }
  });

  it('starts the game with a full turret and some rounds beside it', () => {
    const t = bench(1, { start: B.start });
    for (const key of Object.keys(t.world.state.map.mount)) expect(left(t, Number(key))).toBe(FULL);
    expect(have(t, ROUND)).toBe(B.start.piles.find((p) => p.item === ROUND)!.amount);
    t.run(30);
  });

  it('takes a round for every shot, and falls silent without one', () => {
    const t = make();
    setAmmo(t, corner(t), 3);
    setAll(t, { armed: false });
    siege(t);
    const events = t.run(t.seconds(5));
    expect(shots(events, corner(t))).toBe(3);
    expect(eventsOf(events, 'turret.empty').map((e) => e.tile)).toEqual([corner(t)]);
    expect(left(t)).toBe(0);
    // It does not aim, so it draws no power.
    expect(t.b.aiming).toEqual({});
  });

  it('burns a piece of refined fuel for so many bursts', () => {
    const t = make();
    putBuilding(t, FLAME, 8, 4);
    const tile = t.at(8, 4);
    const { shots: per } = B.weapons[FLAME]!.ammo!;
    setAmmo(t, tile, 1);
    siege(t, [[11, 4]]);
    const events = t.run(t.seconds(4 * per * B.weapons[FLAME]!.shotSeconds));
    expect(eventsOf(events, 'flame').filter((e) => e.shooter === tile)).toHaveLength(per);
    expect(eventsOf(events, 'turret.empty').map((e) => e.tile)).toEqual([tile]);
  });

  it('fires a mortar shell by shell', () => {
    const t = make();
    putBuilding(t, MORTAR, 0, 4);
    const tile = t.at(0, 4);
    setAmmo(t, tile, 2);
    siege(t, [[-6, 4]]);
    const events = t.run(t.seconds(6 * B.weapons[MORTAR]!.shotSeconds));
    expect(eventsOf(events, 'shell.fired').filter((e) => e.tile === tile)).toHaveLength(2);
  });
});

describe('a turret that comes and goes', () => {
  /** The wall beside the corner. */
  const spot = (t: Bench): number => t.at(4, 0);
  const place = (t: Bench): GameCommand => ({ type: 'build.place', def: GUN, tile: spot(t), turned: false });
  const FREE: Partial<BattleConfig> = { structures: { ...B.structures, [GUN]: { ...B.structures[GUN]!, cost: {} } } };

  it('is empty when it is built, and an otter fills it at once', () => {
    const t = make(FREE);
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    t.step(place(t));
    t.until(() => t.world.state.map.mount[String(spot(t))] !== undefined, t.seconds(60));
    expect(left(t, spot(t))).toBe(0);
    const events = t.until(() => left(t, spot(t)) === FULL, t.seconds(60));
    expect(eventsOf(events, 'turret.loaded')).toMatchObject([{ tile: spot(t), item: ROUND, amount: FULL }]);
    expect(have(t, ROUND)).toBe(200 - FULL);
  });

  it('comes full when the config says so', () => {
    const t = make({ ...FREE, ammo: { ...B.ammo, newIsFull: true } });
    t.step(place(t));
    t.until(() => t.world.state.map.mount[String(spot(t))] !== undefined, t.seconds(60));
    expect(left(t, spot(t))).toBe(FULL);
  });

  it('gives its rounds back when it is taken down', () => {
    const t = make();
    setAmmo(t, corner(t), 40);
    t.step({ type: 'demolish.order', tile: corner(t) });
    t.until(() => t.world.state.map.mount[String(corner(t))] === undefined, t.seconds(60));
    expect(have(t, ROUND)).toBe(40);
    expect(t.b.magazines).toEqual({});
  });

  it('takes them along when it is moved', () => {
    const t = make();
    setAmmo(t, corner(t), 120);
    t.step({ type: 'mount.move', from: corner(t), to: spot(t) });
    t.until(() => t.world.state.map.mount[String(spot(t))] !== undefined, t.seconds(60));
    expect(left(t, spot(t))).toBe(120);
    expect(Object.keys(t.b.magazines)).toEqual([String(spot(t))]);
  });

  it('loses them with its wall, and is empty when it is raised again', () => {
    const t = make();
    t.step({ type: 'debug.wreck', tile: corner(t) });
    expect(t.b.magazines).toEqual({});
    expect(t.b.used[ROUND]).toBe(FULL);
    give(t, { tile: t.at(5, 5) }, 'steel', 60);
    give(t, { tile: t.at(5, 6) }, 'stone', 60);
    t.until(() => t.world.state.map.mount[String(corner(t))]?.wrecked === false, t.seconds(120));
    expect(left(t)).toBe(0);
  });
});

describe('who loads it', () => {
  it('is wanted below a share of the store, and not above it', () => {
    const line = Math.ceil(FULL * B.ammo.callBelow);
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 100);
    setAmmo(t, corner(t), line);
    t.run(t.seconds(10));
    expect(left(t)).toBe(line);
    setAmmo(t, corner(t), line - 1);
    t.until(() => left(t) === FULL, t.seconds(60));
  });

  it('stands inside at the wall for some seconds, and the turret fires on meanwhile', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    setAmmo(t, corner(t), 20);
    t.until(() => t.b.otters.some((o) => o.haul?.loading !== undefined), t.seconds(60));
    const [o] = loaders(t);
    expect(board(t).d.inside[o!.y * t.world.state.map.width + o!.x]).toBe(1);
    expect(o!.haul!.loading).toBeGreaterThan(t.seconds(B.ammo.loadSeconds) - 3);
    siege(t);
    expect(shots(t.until(() => left(t) > 20, t.seconds(B.ammo.loadSeconds + 2)), corner(t))).toBeGreaterThan(0);
  });

  it('sends one otter to a turret in a raid, and no more than a share of the crew at a time', () => {
    const t = make({}, { turrets: [[8, 0], [0, 0], [0, 8]].map(([x, y]) => ({ def: GUN, x: x!, y: y! })) });
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    give(t, { tile: t.at(5, 6) }, ROUND, 200);
    siege(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
    const most = Math.max(1, Math.floor(t.b.otters.length * B.ammo.crewShare));
    for (const key of Object.keys(t.b.magazines)) setAmmo(t, Number(key), Math.ceil(FULL * B.ammo.raidCallBelow) - 1);
    let away = 0;
    t.until(() => {
      away = Math.max(away, loaders(t).length);
      return Object.keys(t.b.magazines).every((key) => left(t, Number(key)) > FULL * B.ammo.raidCallBelow);
    }, t.seconds(120));
    expect(away).toBe(most);
    // Back to the steps, still in combat gear.
    t.run(t.seconds(15));
    expect(loaders(t)).toHaveLength(0);
    expect(t.b.otters.every((o) => o.outfit === 'gear')).toBe(true);
  });

  it('goes where the player sends it, also when it is called to fight', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    siege(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
    setAmmo(t, corner(t), FULL - 10);
    const o = t.b.otters[2]!;
    t.step(load(t, o));
    t.run(B.otter.thinkTicks);
    expect(loaders(t).map((x) => x.id)).toEqual([o.id]);
    expect(eventsOf(t.until(() => loaders(t).length === 0, t.seconds(60)), 'turret.loaded')).toMatchObject([{ otter: o.id }]);
    expect(o.errand).toBeNull();
  });

  it('finishes when the lever moves, and puts the rounds down when the turret falls or the player sends it elsewhere', () => {
    const begun = () => {
      const t = make();
      give(t, { tile: t.at(5, 5) }, ROUND, 200);
      siege(t);
      t.step({ type: 'lever.set', down: true });
      t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
      setAmmo(t, corner(t), 20);
      t.until(() => loaders(t).some((o) => o.carry), t.seconds(60));
      return { t, o: loaders(t)[0]! };
    };
    const { t, o } = begun();
    const { amount } = o.carry!;
    t.step({ type: 'lever.set', down: false });
    expect(loaders(t).map((x) => x.id)).toEqual([o.id]);
    expect(eventsOf(t.until(() => loaders(t).length === 0, t.seconds(60)), 'turret.loaded')).toMatchObject([{ otter: o.id, amount }]);

    // Nobody hauls in combat gear, which every step is checked for: the rounds stay where the otter hears of it.
    const w = begun();
    w.t.step({ type: 'lever.set', down: false });
    w.t.step({ type: 'debug.wreck', tile: corner(w.t) });
    w.t.until(() => loaders(w.t).length === 0, w.t.seconds(3));
    expect(w.o.carry).toBeNull();

    const u = begun();
    u.t.step({ type: 'otter.move', otter: u.o.id, tile: u.t.at(5, 6) });
    expect([loaders(u.t).includes(u.o), u.o.carry]).toEqual([false, null]);
  });

  it('puts the rounds down and forgets the order when the wall under the turret falls in the fight', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    siege(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
    setAmmo(t, corner(t), FULL - 10);
    const o = t.b.otters[2]!;
    t.step(load(t, o));
    t.until(() => o.carry !== null, t.seconds(60));
    t.step({ type: 'debug.wreck', tile: corner(t) });
    expect([o.haul, o.carry, o.errand]).toEqual([null, null, null]);
    expect(have(t, ROUND)).toBe(200);
  });

  it('forgets an order to load a turret that falls before anybody has set out, and a plan when the lever calls whoever is loading', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    setAll(t, { armed: false });
    const [o] = t.b.otters;
    o!.swapping = t.seconds(8);
    setAmmo(t, corner(t), 20);
    t.step(load(t, o!));
    expect(o!.errand).not.toBeNull();
    t.step({ type: 'debug.wreck', tile: corner(t) });
    expect(o!.errand).toBeNull();

    // It loads by itself and is told to do a plan next; then the lever goes down.
    const u = make();
    give(u, { tile: u.at(5, 5) }, ROUND, 200);
    give(u, { tile: u.at(5, 6) }, 'stone', 20);
    setAll(u, { armed: false });
    u.step({ type: 'build.place', def: 'materialRack', tile: u.at(2, 6), turned: false });
    siege(u);
    setAmmo(u, corner(u), 20);
    u.until(() => loaders(u).length > 0, u.seconds(30));
    const [x] = loaders(u);
    u.step({ type: 'otter.do', otter: x!.id, tile: u.b.jobs[0]!.tile });
    expect(x!.errand).toMatchObject({ at: 'job' });
    expect(loaders(u)).toContain(x);
    u.step({ type: 'lever.set', down: true });
    expect(loaders(u)).toContain(x);
    expect(x!.errand).toBeNull();
  });

  it('is left to whoever was told to load it, even while that one still changes its clothes', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    setAll(t, { armed: false });
    const [o] = t.b.otters;
    o!.swapping = t.seconds(8);
    setAmmo(t, corner(t), 20);
    t.step(load(t, o!));
    expect(callingTurrets(board(t))).toEqual([]);
    const who = new Set<number>();
    t.until(() => {
      for (const x of loaders(t)) who.add(x.id);
      return left(t) === FULL;
    }, t.seconds(90));
    expect([...who]).toEqual([o!.id]);
  });

  it('comes before other work when little is left, and is filled by whoever may haul between the alarm and the fight', () => {
    // One otter works, building has the higher mark, and there is something to build.
    const first = (store: number): string => {
      const t = make();
      give(t, { tile: t.at(5, 5) }, ROUND, 200);
      give(t, { tile: t.at(5, 6) }, 'stone', 20);
      for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
      Object.assign(t.b.otters[0]!.marks, { construction: 'normal', hauling: 'helping' });
      setAmmo(t, corner(t), store);
      t.step({ type: 'build.place', def: 'materialRack', tile: t.at(2, 6), turned: false });
      t.until(() => t.b.otters.some((o) => o.haul !== null), t.seconds(20));
      return loaders(t).length > 0 ? 'turret' : 'plan';
    };
    const low = Math.ceil(FULL * B.ammo.raidCallBelow);
    expect([first(low - 1), first(low)]).toEqual(['turret', 'plan']);

    const t = make({}, { turrets: [[8, 0], [0, 0], [0, 8]].map(([x, y]) => ({ def: GUN, x: x!, y: y! })) });
    give(t, { tile: t.at(5, 5) }, ROUND, 400);
    for (const o of t.b.otters) o.marks.hauling = 'helping';
    t.b.otters[0]!.marks.hauling = 'never';
    // The monsters are on their way, out of reach.
    siege(t, [[Math.ceil(B.weapons[GUN]!.range) + 20, 0]]);
    for (const key of Object.keys(t.b.magazines)) setAmmo(t, Number(key), FULL - 20);
    const seen = new Set<number>();
    const loaded = new Set<number>();
    let most = 0;
    for (let i = 0; i < t.seconds(60); i++) {
      for (const e of eventsOf(t.run(1), 'turret.loaded')) loaded.add(e.tile);
      for (const x of loaders(t)) seen.add(x.id);
      most = Math.max(most, loaders(t).length);
    }
    expect(loaded.size).toBe(3);
    expect(seen.has(t.b.otters[0]!.id)).toBe(false);
    expect(most).toBe(t.b.otters.length - 1);
  });

  it('keeps nobody from the walls in a fight with the lever up, and is loaded only when little is left', () => {
    const { ammo: _, ...rest } = B.weapons[GUN]!;
    const free: Partial<BattleConfig> = { weapons: { ...B.weapons, [GUN]: { ...rest, ammo: null } } };
    const hurt = [[1, 0], [3, 0], [5, 0], [0, 2], [0, 5]] as const;
    /** Ticks until the walls are whole, with three turrets that fire all the time. */
    const mended = (over: Partial<BattleConfig>, store: number): number => {
      const t = make(over, { turrets: [[8, 0], [0, 0], [0, 8]].map(([x, y]) => ({ def: GUN, x: x!, y: y! })) });
      give(t, { tile: t.at(5, 5) }, ROUND, 400);
      siege(t, [[12, -3], [-4, 4]]);
      setAll(t, { armed: false });
      for (const [x, y] of hurt) t.b.damage[String(t.at(x, y))] = B.structures.wall!.hp / 2;
      const keys = Object.keys(t.b.magazines).map(Number);
      for (const key of keys) setAmmo(t, key, store);
      const most = Math.max(1, Math.floor(t.b.otters.length * B.ammo.crewShare));
      let [ticks, fired] = [0, 0];
      let was: number[] = [];
      t.until(() => {
        ticks++;
        fired += t.b.used[ROUND] ?? 0;
        // Whoever sets out goes to a turret under the bound, and nobody leaves a wall for it.
        for (const o of loaders(t)) if (!was.includes(o.id) && t.b.raid?.begun) expect(left(t, o.haul!.to.id)).toBeLessThan(FULL * B.ammo.raidCallBelow);
        was = loaders(t).map((o) => o.id);
        expect(was.length).toBeLessThanOrEqual(most);
        return Object.keys(t.b.damage).length === 0;
      }, t.seconds(600));
      expect(t.b.leverDown).toBe(false);
      if (keys.length > 0) expect(fired).toBeGreaterThan(0);
      return ticks;
    };
    const plain = mended(free, 0);
    expect(mended({}, FULL)).toBeLessThanOrEqual(plain * 1.1);
    expect(mended({}, Math.floor(FULL / 5))).toBeLessThanOrEqual(plain * 1.5);
  });

  it('is loaded by one who mends a wall when nobody else can, and by one only', () => {
    const t = make({}, { turrets: [[8, 0], [0, 0], [0, 8]].map(([x, y]) => ({ def: GUN, x: x!, y: y! })) });
    give(t, { tile: t.at(5, 5) }, ROUND, 400);
    setAll(t, { armed: false });
    siege(t, [[12, -3], [-4, 4]]);
    const mending = (): number => t.b.otters.filter((o) => t.b.jobs.some((j) => j.kind === 'repair' && j.id === o.job)).length;
    for (const [x, y] of [[1, 0], [3, 0], [5, 0], [0, 2], [0, 5]]) t.b.damage[String(t.at(x!, y!))] = B.structures.wall!.hp - 1;
    t.until(() => mending() === t.b.otters.length, t.seconds(60));
    for (const key of Object.keys(t.b.magazines)) setAmmo(t, Number(key), 0);
    t.run(2 * B.otter.thinkTicks);
    expect([loaders(t).length, mending()]).toEqual([1, t.b.otters.length - 1]);
    let most = 0;
    t.until(() => {
      most = Math.max(most, loaders(t).length);
      return Object.keys(t.b.magazines).every((key) => left(t, Number(key)) > 0);
    }, t.seconds(120));
    expect(most).toBe(1);
  });

  it('is loaded in turn after a raid too, as long as the lever is down', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    siege(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
    for (const m of t.b.monsters) m.hp = 1e-3;
    t.until(() => t.b.raid === null, t.seconds(120));
    expect(t.b.leverDown).toBe(true);
    setAmmo(t, corner(t), Math.ceil(FULL * B.ammo.raidCallBelow) - 1);
    t.until(() => left(t) === FULL, t.seconds(60));
  });

  it('shares out what is too little for all while a turret stands empty, and brings a whole store otherwise', () => {
    const first = (stock: number, empty: number, planned = false, begun = false): number => {
      const t = make({}, { turrets: [[8, 0], [0, 0], [0, 8]].map(([x, y]) => ({ def: GUN, x: x!, y: y! })) });
      const guns = Object.keys(t.b.magazines);
      give(t, { tile: t.at(5, 5) }, ROUND, stock);
      // Nothing is there to build it of, so it stays a plan, unless it has been brought already.
      if (planned) t.step({ type: 'build.place', def: GUN, tile: t.at(8, 8), turned: false });
      const plan = t.b.jobs.find((j) => j.layer === 'mount');
      if (plan && begun) {
        const [item] = Object.keys(plan.cost);
        plan.got = { [item!]: 1 };
        t.b.made[item!] = (t.b.made[item!] ?? 0) + 1;
      }
      guns.slice(0, empty).forEach((key) => setAmmo(t, Number(key), 0));
      return eventsOf(t.until(() => Object.values(t.b.magazines).every((m) => (m.holds[ROUND] ?? 0) > 0), t.seconds(120)), 'turret.loaded')[0]!.amount;
    };
    const part = Math.ceil(FULL * B.ammo.scarceShare);
    expect([first(3 * part, 3), first(3 * FULL, 3), first(FULL, 1), first(FULL, 1, true), first(FULL, 1, true, true)]).toEqual([part, FULL, FULL, FULL, FULL - part]);
  });

  it('has rounds held back while its own goods are aboard and only wait to be brought, and not while steel lacks', () => {
    const held = (steel: number): number => {
      const t = make({}, { objects: [...BASE.objects, { def: 'workbench', x: 5, y: 6, turned: false }] });
      if (steel > 0) give(t, { tile: t.at(5, 4) }, 'steel', steel);
      t.step({ type: 'build.place', def: GUN, tile: t.at(8, 8), turned: false });
      return heldBack(board(t), readAmmo(board(t), corner(t))!);
    };
    const price = RECIPES[GUN]!.takes.steel!;
    expect([held(0), held(price - 1), held(price)]).toEqual([0, 0, Math.ceil(FULL * B.ammo.scarceShare)]);
  });

  it('has its rounds behind the walls where a rack there has room, and they stay there', () => {
    // An open module with a rack on it beside the walled house.
    const N = B.deck.size;
    const inHouse = (t: Bench, item: string): number => Object.entries(t.b.stock).reduce((n, [key, goods]) => n + (board(t).d.inside[Number(key)] === 1 ? (goods[item] ?? 0) : 0), 0);
    const base = (over: Partial<StartDef> = {}): Bench => {
      const t = make({}, { modules: [{ x: -N, y: 0, closed: false }], doors: [{ def: 'door', x: 0, y: 4 }], ...over });
      putObject(t, 'materialRack', -3, 3);
      putObject(t, 'materialRack', 6, 6);
      return t;
    };
    const t = base();
    give(t, { tile: t.at(-3, 3) }, ROUND, 200);
    give(t, { tile: t.at(-3, 3) }, 'stone', 20);
    expect(inHouse(t, ROUND)).toBe(0);
    expect([ammoLiesWhere(board(t), ROUND), ammoLiesWhere(board(t), SHELL)]).toEqual(['outside', 'none']);
    t.until(() => inHouse(t, ROUND) === 200, t.seconds(4 * HOUR));
    // What no turret fires stays where it is, and nothing goes back.
    t.run(t.seconds(4 * HOUR));
    expect([inHouse(t, ROUND), inHouse(t, 'stone')]).toEqual([200, 0]);
    expect(ammoLiesWhere(board(t), ROUND)).toBe('inside');
    // The player may keep rounds out of a rack.
    for (const o of t.b.objects) o.accepts = o.accepts.filter((x) => x !== ROUND);
    const [key] = Object.entries(t.b.stock).find(([, goods]) => goods[ROUND])!;
    t.b.stock[String(t.at(-3, 3))] = { ...t.b.stock[String(t.at(-3, 3))], [ROUND]: t.b.stock[key]![ROUND]! };
    delete t.b.stock[key];
    expect(ammoLiesWhere(board(t), ROUND)).toBe('noRack');

    // The racks inside are full, or no turret here fires them.
    const full = base();
    for (const rack of full.b.objects.filter((o) => o.accepts.includes('stone') && board(full).d.inside[o.tile] === 1)) give(full, { tile: rack.tile }, 'stone', B.objects[rack.def]!.rackVolume / B.items.stone!.volume);
    const none = base({ turrets: [{ def: MORTAR, x: 8, y: 0 }] });
    for (const u of [full, none]) give(u, { tile: u.at(-3, 3) }, ROUND, 200);
    // Nobody is kept busy for nothing either.
    let carried = 0;
    for (let i = 0; i < full.seconds(4 * HOUR); i++) {
      full.step();
      if (full.b.otters.some((o) => o.haul?.item === ROUND)) carried++;
    }
    expect(carried).toBe(0);
    none.run(none.seconds(4 * HOUR));
    expect([inHouse(full, ROUND), inHouse(none, ROUND)]).toEqual([0, 0]);
  });

  it('is told why it cannot', () => {
    const t = make();
    const o = t.b.otters[0]!;
    expect(t.reason(load(t, o))).toBe('turretFull');
    setAmmo(t, corner(t), 10);
    expect(t.reason(load(t, o))).toBe('noAmmo');
  });

  it('goes on after a save in the middle of loading', () => {
    const t = make();
    give(t, { tile: t.at(5, 5) }, ROUND, 200);
    setAmmo(t, corner(t), 20);
    t.until(() => t.b.otters.some((o) => (o.haul?.loading ?? 99) < 30), t.seconds(60));
    const copy = loadWorld(saveWorld(t.world), t.config.version) as typeof t.world;
    for (let i = 0; i < 300; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(left(t)).toBe(FULL);
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('making it', () => {
  const work = (goods: Record<string, number>): Bench => {
    const t = make({}, { targets: {}, turrets: [], fuel: B.fuel.capacity, objects: BASE.objects.filter(({ def }) => ['heart', 'gearRack', 'rig', 'fuelTank'].includes(def)) });
    putObject(t, 'workbench', 6, 1);
    let x = 1;
    for (const [item, amount] of Object.entries(goods)) give(t, { tile: t.at(x++, 2) }, item, amount);
    setAll(t, { armed: false });
    return t;
  };
  const order = (item: string, amount: number): GameCommand => ({ type: 'target.set', item, way: 'stock', amount });

  it('makes nothing until the player says how much', () => {
    const t = work({ steel: 20 });
    t.run(t.seconds(HOUR));
    expect(t.b.made[ROUND] ?? 0).toBe(0);
  });

  it('makes a batch of rounds of its steel, and stops at the target', () => {
    const { gives, takes } = RECIPES[ROUND]!;
    const t = work({ steel: 20 });
    t.step(order(ROUND, 2 * gives!));
    t.until(() => total(t.b, ROUND) >= 2 * gives!, t.seconds(3 * HOUR));
    t.run(t.seconds(HOUR));
    expect(t.b.made[ROUND]).toBe(2 * gives!);
    expect(t.b.used.steel).toBe(2 * takes.steel!);
  });

  it.each([['raw fuel first', { shale: 20, chemfuel: 20 }, 'takes'], ['refined fuel without raw fuel', { chemfuel: 20 }, 'or']] as const)('makes shells of %s', (_, fuel, way) => {
    const { gives } = RECIPES[SHELL]!;
    const t = work({ steel: 20, ...fuel });
    // Whatever the generator burns is no part of this.
    const before = have(t, 'chemfuel');
    t.step(order(SHELL, gives!));
    t.until(() => total(t.b, SHELL) === gives!, t.seconds(3 * HOUR));
    expect(t.b.used.steel).toBe(RECIPES[SHELL]![way]!.steel);
    expect(before - have(t, 'chemfuel')).toBe(RECIPES[SHELL]![way]!.chemfuel ?? 0);
    expect(objectOf(t, 'workbench').progress).toBe(0);
  });

  it('makes what an empty turret fires before parts and before what plans wait for, but only what was ordered', () => {
    const PART = 'component';
    const batch = RECIPES[ROUND]!.takes.steel!;
    /** What the bench makes first when there is steel for one thing only, and how much of it the plan has got by then. */
    const first = (rounds: GameCommand[], store: number): [string | undefined, number] => {
      const t = work({ steel: Math.max(batch, RECIPES[PART]!.takes.steel!) });
      putBuilding(t, GUN, 8, 0);
      setAmmo(t, corner(t), store);
      t.step(order(PART, 5), ...rounds, { type: 'build.place', def: 'gearRack', tile: t.at(2, 6), turned: false });
      const [made] = eventsOf(t.run(t.seconds(4 * HOUR)), 'device.made').filter((e) => [PART, ROUND].includes(e.item));
      return [made?.item, t.b.jobs[0]?.got.steel ?? 0];
    };
    expect(first([order(ROUND, 100)], 0)[0]).toBe(ROUND);
    // Laid aside, not ordered, or with something left to fire: the plan was there first and keeps its steel.
    for (const [rounds, store] of [[[], 0], [[order(ROUND, 100), { type: 'target.pause', item: ROUND, on: true }], 0], [[order(ROUND, 100)], Math.floor(FULL * B.ammo.firstBelow) + 1]] as [GameCommand[], number][]) {
      const [made, got] = first(rounds, store);
      expect(made).toBeUndefined();
      expect(got).toBeGreaterThan(0);
    }
  });

  it('leaves the steel to what is being mended', () => {
    const t = work({ steel: 2 * RECIPES[ROUND]!.takes.steel! });
    putBuilding(t, GUN, 8, 0);
    putBuilding(t, GUN, 0, 8);
    setAmmo(t, corner(t), 0);
    t.step({ type: 'debug.wreck', tile: t.at(0, 8) }, order(ROUND, 100));
    // Raising it again takes more than there is.
    const mend = t.b.jobs.find((j) => j.kind === 'repair' && j.layer === 'mount')!;
    expect(mend.cost.steel).toBeGreaterThanOrEqual(2 * RECIPES[ROUND]!.takes.steel!);
    expect(eventsOf(t.run(t.seconds(4 * HOUR)), 'device.made').filter((e) => e.item === ROUND)).toEqual([]);
  });

  it('does not count what lies in the turrets as stock', () => {
    const t = make();
    expect(inMagazines(t.b, ROUND)).toBe(FULL);
    expect(have(t, ROUND)).toBe(0);
  });
});
