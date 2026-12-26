/** Raw fuel dug by hand out of the bare ground, anywhere outside (docs/DECISIONS.md, 2026-12-26, addenda 46 and 47). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type Mark, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import type { TileIndex } from '../map/types';
import { at, readBattle, type Board } from './battle';
import { landAt } from './derive';
import { errandProblem } from './errands';
import { readFuel } from './devices';
import { digAt, inDigReach, isMarked, isOutside, leftIn, markedTiles, patchOf } from './outside';
import { fieldKey, fieldOfSquare, inField, leftInField } from './terrain';
import { readAmmo } from './rounds';
import { BARE, bench, give, objectOf, setAll, setAmmo, stageRaid, type Bench, HOUSE } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const { bare } = B.land;
const FUEL = bare.item;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const RIG = B.objects.rig!.device!;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const STILL: Partial<BattleConfig> = { era: { ...B.era, on: false } };
/** Work begins; no rig, so that all raw fuel comes out of paws. */
const start = (over: Partial<StartDef> = {}): StartDef => ({ ...HOUSE, hour: B.time.workFrom, objects: HOUSE.objects.filter((o) => o.def !== 'rig'), goods: { preservedMeal: 15 }, crops: [], ...over });

/** Bare ground all round, no rocks. */
const plain = (over: Partial<StartDef> = {}): Bench => bench(1, { ...BARE, ...STILL, skills: B.skills, start: start(over) });

/** The same with a field under what lies north of the machine: its middle is `off` tiles from the hull. */
function onField(off = 6, over: Partial<StartDef> = {}): Bench {
  const t = plain(over);
  const f = fieldOfSquare(t.config.battle, t.world.meta.seed, 2, 2)!;
  t.b.travel.x = Math.floor(f.midX / 2) - t.b.deck.x - 4;
  t.b.travel.y = Math.floor(f.midY / 2) - t.b.deck.y + off;
  t.sim.dropDerived(t.world);
  return t;
}

/** Only this otter works, and only outside, at a level of its own. */
function digger(t: Bench, level = 5, o: Otter = t.b.otters[0]!): Otter {
  for (const x of t.b.otters) for (const c of Object.keys(x.marks) as (keyof Otter['marks'])[]) x.marks[c] = x === o && c === 'mining' ? 'first' : 'never';
  setAll(t, { hunger: 100, rest: 100, mood: 50 });
  o.skills.mining.level = level;
  o.skills.mining.xp = 0;
  return o;
}

const mark = (t: Bench, tiles: TileIndex[], on = true): void => void t.step({ type: 'dig.mark', tiles, on });
const digs = (t: Bench, o: Otter) => (): boolean => o.dig !== null && at(board(t), o) === o.post && o.cost === 0;
/** Game hours for so many pieces, once it has begun. */
function hoursFor(t: Bench, o: Otter, pieces: number): number {
  t.until(digs(t, o), 2 * HOUR);
  t.until(() => o.carry !== null, 3 * HOUR);
  const [from, had] = [t.world.clock.tick, o.carry!.amount];
  t.until(() => (o.carry?.amount ?? 0) >= had + pieces, 5 * HOUR);
  return (t.world.clock.tick - from) / HOUR;
}

describe('the numbers', () => {
  it('are the director\'s, pinned here and nowhere else', () => {
    expect([bare.perHour, bare.fieldPace]).toEqual([2, 3]);
    // One without skill is as fast as a rig on bare ground.
    expect(bare.perHour * B.skills.speed[0]!).toBe(RIG.perHour);
    expect([B.skills.speed[5], FUEL]).toEqual([1, B.fuel.item]);
  });
});

describe('what a tile gives', () => {
  it('bare ground anywhere outside gives raw fuel, a field more of it; the machine nothing', () => {
    const t = onField();
    const g = board(t);
    const f = fieldOfSquare(g.cfg, t.world.meta.seed, 2, 2)!;
    let [rich, poor] = [0, 0];
    for (let tile = 0; tile < g.d.land.length; tile++) {
      if (g.d.deck[tile] === 1) {
        expect(digAt(g, tile)).toBeNull();
        continue;
      }
      const lies = inField(f, (tile % g.d.width) + t.b.travel.x, Math.floor(tile / g.d.width) + t.b.travel.y);
      const got = digAt(g, tile);
      // The edge of the map, and old bunkers.
      if (!got) continue;
      if (lies) expect(got).toEqual({ item: FUEL, perHour: bare.perHour * bare.fieldPace, ends: false, rich: true });
      if (lies) rich++;
      else if (!got.rich) poor++;
    }
    expect(rich).toBeGreaterThan(50);
    expect(poor).toBeGreaterThan(50);
  });

  it('a rock or a vein comes first, and the ground under it when it is gone', () => {
    const t = bench(1, { ...STILL, start: start() });
    const g = board(t);
    const vein = [...g.d.land.keys()].find((x) => landAt(g.d, g.cfg, x)?.item === 'ore')!;
    expect(digAt(g, vein)).toMatchObject({ item: 'ore', ends: true });
    t.b.land.left[`${(vein % g.d.width) + t.b.travel.x},${Math.floor(vein / g.d.width) + t.b.travel.y}`] = 0;
    t.sim.dropDerived(t.world);
    expect(digAt(board(t), vein)).toMatchObject({ item: FUEL, ends: false });
  });
});

describe('the pace', () => {
  for (const level of [0, 5, 12]) {
    it(`at level ${level} is the table's times the skill, three times that on a field`, () => {
      for (const [t, times] of [[plain(), 1], [onField(), bare.fieldPace]] as const) {
        const o = digger(t, level);
        mark(t, [t.at(4, -2)]);
        const pieces = times === 1 ? 1 : 4;
        // Within a tick for each piece, and what hunger takes in that time.
        expect(Math.abs(hoursFor(t, o, pieces) * bare.perHour * times * B.skills.speed[level]! - pieces)).toBeLessThan(0.03 * pieces);
      }
    });
  }
});

describe('the ground', () => {
  it('stays marked: it is dug for days, brought in after each stint, and never runs out', () => {
    const t = plain();
    const o = digger(t);
    const spot = t.at(4, -2);
    mark(t, [spot]);
    const most = B.otter.stintHours * bare.perHour;
    let loads = 0;
    let had = 0;
    for (let i = 0; i < 12 * HOUR; i++) {
      t.step();
      const has = o.carry?.item === FUEL ? o.carry.amount : 0;
      if (has < had) loads++;
      had = has;
      expect(has).toBeLessThanOrEqual(most);
    }
    expect(loads).toBeGreaterThan(3);
    expect(markedTiles(board(t))).toEqual([spot]);
    expect(t.b.dug[FUEL]).toBeGreaterThan(0.7 * 12 * bare.perHour);
    expect([t.b.land.left, t.b.land.pumped]).toEqual([{}, {}]);
    // Taken off, nobody goes on.
    mark(t, [spot], false);
    t.until(() => !o.dig && !o.carry && !isOutside(board(t), o), HOUR);
    const then = t.b.dug[FUEL];
    t.run(2 * HOUR);
    expect(t.b.dug[FUEL]).toBe(then);
  });

  it('a field gives what it holds, piece by piece as under a rig; dry it is bare ground', () => {
    const t = onField();
    const o = digger(t);
    const spot = t.at(4, -2);
    const key = fieldKey(t.config.battle, 4 + t.b.deck.x + t.b.travel.x, -2 + t.b.deck.y + t.b.travel.y);
    const { fieldHolds } = B.growth;
    t.b.land.pumped[key] = fieldHolds - 5;
    t.b.dug[FUEL] = fieldHolds - 5;
    t.b.made[FUEL] = (t.b.made[FUEL] ?? 0) + fieldHolds - 5;
    t.b.used[FUEL] = (t.b.used[FUEL] ?? 0) + fieldHolds - 5;
    mark(t, [spot]);
    t.until(() => leftInField(t.config.battle, t.b, key) === 4, 2 * HOUR);
    t.until(() => leftInField(t.config.battle, t.b, key) === 0, 6 * HOUR);
    expect(t.b.dug[FUEL]).toBe(fieldHolds);
    expect([isMarked(board(t), spot), digAt(board(t), spot)]).toEqual([true, { item: FUEL, perHour: bare.perHour, ends: false, rich: false }]);
    t.until(() => t.b.dug[FUEL] === fieldHolds + 3, 6 * HOUR);
    expect(t.b.land.pumped[key]).toBe(fieldHolds);
    expect(o.down).toBe(false);
  });

  it('each tile is dug by one otter; several dig beside each other', () => {
    const t = plain();
    digger(t);
    for (const o of t.b.otters) o.marks.mining = 'first';
    const tiles = [t.at(3, -2), t.at(4, -2), t.at(5, -2)];
    mark(t, [tiles[0]!]);
    t.run(HOUR);
    expect(t.b.otters.filter((o) => o.dig)).toHaveLength(1);
    mark(t, tiles.slice(1));
    t.until(() => t.b.otters.every((o) => o.dig), 2 * HOUR);
    expect(new Set(t.b.otters.map((o) => o.dig!.tile)).size).toBe(3);
  });

  it('comes after the rocks and veins that are marked, however near it is', () => {
    const t = bench(1, { ...STILL, start: start() });
    const o = digger(t);
    const g = board(t);
    const rock = [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x)?.item === 'stone' && inDigReach(g, x))[0]!;
    mark(t, [t.at(6, 10)]);
    t.until(() => o.carry?.item === FUEL, 3 * HOUR);
    mark(t, [rock]);
    // It ends its stint, brings that in and goes to the rock.
    t.until(() => o.dig?.tile === rock, (B.otter.stintHours + 1.5) * HOUR);
    t.until(() => leftIn(board(t), rock) === 0, 4 * HOUR);
    t.until(() => o.dig?.tile === t.at(6, 10), 2 * HOUR);
  });
});

describe('among the other work of the table', () => {
  /** Three rested otters with the same mark in every column, a workbench and a desk, steel for two turrets, and three marked tiles. */
  const works = (t: Bench, mining: Mark = 'normal'): TileIndex[] => {
    setAll(t, { hunger: 100, rest: 100, mood: 50 });
    for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === 'mining' ? mining : 'normal';
    return [t.at(3, -2), t.at(4, -2), t.at(5, -2)];
  };
  const shop = (): Partial<StartDef> => ({
    research: [],
    targets: {},
    doors: [{ def: 'door', x: 4, y: 0 }],
    objects: [
      ...HOUSE.objects.filter((o) => ['heart', 'gearRack', 'bed', 'fuelTank'].includes(o.def)),
      { def: 'materialRack', x: 1, y: 4, turned: false },
      { def: 'workbench', x: 6, y: 1, turned: false },
      { def: 'researchBench', x: 5, y: 6, turned: false },
    ],
    goods: { steel: 80 },
  });
  const order = (t: Bench, tiles: TileIndex[]): void => void t.step({ type: 'dig.mark', tiles, on: true }, { type: 'target.set', item: 'turret', way: 'count', amount: 2 }, { type: 'research.choose', project: 'refinery' });

  it('bare ground comes last: turrets and research go on, and only one that finds nothing else goes out', () => {
    const t = plain(shop());
    order(t, works(t));
    const [smithy, desk] = [objectOf(t, 'workbench').id, objectOf(t, 'researchBench').id];
    const at = (id: number): boolean => t.b.otters.some((o) => o.device === id || (o.haul?.to.at === 'object' && o.haul.to.id === id));
    const made = (): number => t.b.made.turret ?? 0;
    let went = 0;
    let had = new Set<number>();
    for (let i = 0; i < 8 * HOUR && made() < 2; i++) {
      t.step();
      const out = new Set(t.b.otters.filter((o) => o.dig).map((o) => o.id));
      for (const id of out) {
        if (had.has(id)) continue;
        went++;
        expect([at(smithy), at(desk)]).toEqual([true, true]);
      }
      had = out;
    }
    expect(made()).toBe(2);
    expect(t.b.research.progress.refinery ?? 0).toBeGreaterThan(0);
    expect(went).toBeGreaterThan(0);
  });

  it('work that comes up calls one of them in after the piece it is at, with all that it has dug', () => {
    const t = plain(shop());
    t.step({ type: 'dig.mark', tiles: works(t), on: true });
    t.until(() => t.b.otters.every((o) => o.dig && o.carry), 3 * HOUR);
    const smithy = objectOf(t, 'workbench').id;
    t.step({ type: 'target.set', item: 'turret', way: 'count', amount: 1 });
    // The slowest needs an hour for a piece.
    const came = new Set<number>();
    const aboard = (): number => t.b.dug[FUEL]! - t.b.otters.reduce((n, o) => n + (o.carry?.item === FUEL ? o.carry.amount : 0), 0);
    t.until(() => {
      for (const o of t.b.otters) if (!o.dig) came.add(o.id);
      return t.b.otters.some((o) => o.device === smithy);
    }, 1.6 * HOUR);
    expect(came.size).toBe(1);
    // What it had dug is on the machine.
    expect(aboard()).toBeGreaterThan(0);
    // The others go on, although the bench is taken: nothing waits any more.
    t.run(HOUR / 4);
    expect(t.b.otters.filter((o) => o.dig)).toHaveLength(2);
  });

  it('a turret with little left calls one in as well, for it comes before all other work', () => {
    const t = plain({ ...shop(), turrets: [{ def: 'turret', x: 2, y: 0 }] });
    const { item, holds } = B.weapons.turret!.ammo!;
    const tile = t.at(2, 0);
    t.step({ type: 'dig.mark', tiles: works(t), on: true });
    t.until(() => t.b.otters.every((o) => o.dig && o.carry), 3 * HOUR);
    give(t, { tile: t.at(3, 3) }, item, holds);
    setAmmo(t, tile, Math.floor(holds * B.ammo.raidCallBelow) - 1);
    // The slowest needs an hour for a piece; the stint, which begins anew here, would last for two.
    for (const o of t.b.otters) o.stint = Math.round(B.otter.stintHours * HOUR);
    t.until(() => readAmmo(board(t), tile)!.pieces === holds, 1.6 * HOUR);
    expect(t.b.otters.filter((o) => o.dig).length).toBeGreaterThan(0);
  });

  it('one that was sent there by hand stays for its two hours', () => {
    const t = plain(shop());
    const tiles = works(t);
    const [o] = t.b.otters;
    t.step({ type: 'dig.mark', tiles, on: true }, { type: 'otter.do', otter: o!.id, tile: tiles[0]! }, { type: 'target.set', item: 'turret', way: 'count', amount: 1 });
    t.until(() => o!.dig !== null && o!.carry !== null, 3 * HOUR);
    t.run(HOUR / 2);
    expect(o!.dig?.tile).toBe(tiles[0]);
  });

  it('whoever has a higher mark for digging goes there first', () => {
    const t = plain(shop());
    order(t, works(t, 'first'));
    t.until(() => t.b.otters.every((o) => o.dig), HOUR);
  });

  it('a field keeps its place before crafting and research, as rocks and veins do', () => {
    const t = onField(6, shop());
    order(t, works(t));
    t.until(() => t.b.otters.every((o) => o.dig), HOUR);
  });

  it('of a field and bare ground the field comes first, although the other is nearer', () => {
    const t = onField();
    const o = digger(t);
    const g = board(t);
    const near = (rich: boolean): TileIndex[] => [...g.d.ground.keys()].filter((x) => inDigReach(g, x) && digAt(g, x)?.rich === rich).sort((p, q) => far(p) - far(q));
    const far = (x: TileIndex): number => Math.hypot((x % g.d.width) - o.x, Math.floor(x / g.d.width) - o.y);
    const [ground, field] = [near(false)[0]!, near(true).at(-1)!];
    expect(far(field)).toBeGreaterThan(far(ground));
    mark(t, [ground, field]);
    t.until(() => o.dig !== null, HOUR);
    expect(o.dig!.tile).toBe(field);
  });
});

describe('the order', () => {
  it('is that for rocks and veins: refused on the machine, too far away and on the road, and gone when the machine leaves', () => {
    const t = plain();
    const g = board(t);
    expect(t.reason({ type: 'dig.mark', tiles: [t.at(4, 4)], on: true })).toBe('noRock');
    const far = [...g.d.land.keys()].find((x) => digAt(g, x) && !inDigReach(g, x))!;
    expect(t.reason({ type: 'dig.mark', tiles: [far], on: true })).toBe('tooFar');
    expect(t.reason({ type: 'dig.mark', tiles: [t.at(4, -2)], on: false })).toBe('unchanged');
    mark(t, [t.at(4, -2), t.at(4, 4), far]);
    expect(markedTiles(board(t))).toEqual([t.at(4, -2)]);
    t.step({ type: 'travel.set', moving: true });
    t.until(() => t.b.travel.phase === 'moving', t.seconds(90));
    expect(t.b.land.marked).toEqual({});
    expect(t.reason({ type: 'dig.mark', tiles: [t.at(4, -2)], on: true })).toBe('notAnchored');
  });

  it('is what hangs together on one ground: a field and the bare ground beside it are two', () => {
    const t = onField();
    const g = board(t);
    // A row across the edge of the field.
    const row = Array.from({ length: g.d.width }, (_, x) => Math.floor(t.at(0, -3) / g.d.width) * g.d.width + x).filter((x) => inDigReach(g, x));
    mark(t, row);
    const rich = row.filter((x) => digAt(board(t), x)!.rich);
    expect(rich.length).toBeGreaterThan(0);
    expect(rich.length).toBeLessThan(row.length);
    const patch = patchOf(board(t), rich[0]!);
    expect(patch.every((x) => rich.includes(x))).toBe(true);
    const beside = row.find((x) => !rich.includes(x) && (rich.includes(x + 1) || rich.includes(x - 1)))!;
    expect(patchOf(board(t), beside).some((x) => rich.includes(x))).toBe(false);
    // Not marked, it is a tile by itself.
    expect(patchOf(board(t), t.at(4, 20))).toEqual([t.at(4, 20)]);
  });

  it('an alarm calls everybody in with what they have, and they go out again after it', () => {
    const t = plain();
    const o = digger(t);
    mark(t, [t.at(4, -2)]);
    t.until(() => (o.carry?.amount ?? 0) > 0, 3 * HOUR);
    stageRaid(t, [[4, -25]]);
    t.until(() => !isOutside(board(t), o), t.seconds(60));
    expect([o.dig, isMarked(board(t), t.at(4, -2))]).toEqual([null, true]);
  });

  it('goes to the generator when that asks for fuel', () => {
    const t = plain({ fuel: 20 });
    const o = digger(t);
    o.marks.hauling = 'normal';
    mark(t, [t.at(4, -2)]);
    const store = (): number => readFuel(board(t)).store;
    let grew = false;
    for (let i = 0; i < 5 * HOUR && !grew; i++) {
      const was = store();
      t.step();
      grew = store() > was;
    }
    expect([grew, o.down]).toEqual([true, false]);
  });

  it('a save in the middle of it goes on as it was', () => {
    const t = onField();
    digger(t);
    mark(t, [t.at(4, -2), t.at(5, -2)]);
    t.run(3 * HOUR);
    expect(Object.keys(t.b.land.pumped)).toHaveLength(1);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 3 * HOUR; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('sent there by hand', () => {
  const send = (t: Bench, o: Otter, tile: TileIndex) => ({ type: 'otter.do', otter: o.id, tile }) as const;
  /** Nobody digs by itself. */
  const idle = (t: Bench): Otter => {
    const o = digger(t);
    o.marks.mining = 'never';
    return o;
  };

  it('marked ground, a field and a rock take the order alike; without a mark there is nothing to do', () => {
    const rocky = bench(1, { ...STILL, skills: B.skills, start: start() });
    const g = board(rocky);
    const rock = [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x) && inDigReach(g, x))[0]!;
    for (const [t, tile] of [[plain(), plain().at(4, -2)], [onField(), onField().at(4, -2)], [rocky, rock]] as const) {
      const o = idle(t);
      expect(t.reason(send(t, o, tile))).toBe('empty');
      mark(t, [tile]);
      t.run(HOUR);
      expect(o.dig).toBeNull();
      t.step(send(t, o, tile));
      expect(t.reason(send(t, o, tile))).toBe('unchanged');
      t.until(digs(t, o), 2 * HOUR);
      expect([o.dig?.tile, o.errand]).toEqual([tile, { at: 'dig', id: tile }]);
    }
  });

  it('comes before the rocks that are marked, and goes on turn after turn past the end of the day', () => {
    const t = bench(1, { ...STILL, skills: B.skills, start: start() });
    const o = digger(t);
    const g = board(t);
    const rock = [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x) && inDigReach(g, x))[0]!;
    const ground = t.at(6, 10);
    mark(t, [rock, ground]);
    t.until(() => o.dig?.tile === rock, HOUR);
    t.step(send(t, o, ground));
    t.until(digs(t, o), 2 * HOUR);
    let loads = 0;
    let had = 0;
    for (let i = 0; i < 13 * HOUR; i++) {
      t.step();
      if (o.dig) expect(o.dig.tile).toBe(ground);
      const has = o.carry?.item === FUEL ? o.carry.amount : 0;
      if (has < had) loads++;
      had = has;
      if (i % HOUR === 0) o.hunger = 60;
    }
    expect(loads).toBeGreaterThan(4);
    expect([o.errand, isMarked(board(t), rock)]).toEqual([{ at: 'dig', id: ground }, true]);
  });

  it('a need ends it on ground that never does; a rock it comes back to', () => {
    const t = plain();
    const o = idle(t);
    mark(t, [t.at(4, -2)]);
    t.step(send(t, o, t.at(4, -2)));
    t.until(() => o.carry !== null, 3 * HOUR);
    o.hunger = B.day.hunger.low - 1;
    t.until(() => o.meal !== null, 2 * HOUR);
    expect([o.errand, o.carry]).toEqual([null, null]);
    t.run(2 * HOUR);
    expect(o.dig).toBeNull();

    const r = bench(1, { ...STILL, skills: B.skills, start: start() });
    const p = idle(r);
    const g = board(r);
    const rock = [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x) && inDigReach(g, x))[0]!;
    mark(r, [rock]);
    r.step(send(r, p, rock));
    r.until(() => p.carry !== null, 3 * HOUR);
    p.hunger = B.day.hunger.low - 1;
    r.until(() => p.meal !== null, 2 * HOUR);
    r.until(() => p.dig?.tile === rock, 2 * HOUR);
    r.until(() => p.errand === null, 24 * HOUR);
    expect(leftIn(board(r), rock)).toBe(0);
  });

  it('whoever digs there makes room, and nobody else takes the place while the load is brought in', () => {
    const t = plain();
    const [a, b] = t.b.otters as [Otter, Otter];
    digger(t, 5, a);
    const tile = t.at(4, -2);
    mark(t, [tile]);
    t.until(digs(t, a), 2 * HOUR);
    t.step(send(t, b, tile));
    t.until(digs(t, b), 2 * HOUR);
    for (let i = 0; i < 6 * HOUR; i++) {
      t.step();
      expect(a.dig).toBeNull();
    }
    expect(b.errand).not.toBeNull();
    // The last one sent counts.
    t.step(send(t, a, tile));
    expect([a.errand, b.errand]).toEqual([{ at: 'dig', id: tile }, null]);
    t.until(digs(t, a), 2 * HOUR);
  });

  it('is off with the mark, with an alarm, with a cross for mining, and when the machine leaves', () => {
    const ends: ((t: Bench, o: Otter, tile: TileIndex) => void)[] = [
      (t, _, tile) => mark(t, [tile], false),
      (t) => stageRaid(t, [[4, -25]]),
      (t, o) => void t.step({ type: 'otter.mark', otter: o.id, column: 'mining', mark: 'never' }),
      (t) => void t.step({ type: 'travel.set', moving: true }),
    ];
    for (const end of ends) {
      const t = plain();
      const o = digger(t);
      mark(t, [t.at(4, -2)]);
      t.step(send(t, o, t.at(4, -2)));
      t.until(digs(t, o), 2 * HOUR);
      end(t, o, t.at(4, -2));
      t.until(() => o.errand === null && o.dig === null && !isOutside(board(t), o), t.seconds(60));
    }
  });

  it('is refused with the reason while nobody may go out', () => {
    const t = plain();
    const o = idle(t);
    mark(t, [t.at(4, -2)]);
    const why = (): string | null => errandProblem(board(t), o.id, t.at(4, -2));
    expect(why()).toBeNull();
    t.b.travel.leaving = true;
    expect(why()).toBe('notAnchored');
    t.b.travel.leaving = false;
    stageRaid(t, [[4, -25]]);
    expect(why()).toBe('raidActive');
  });
});
