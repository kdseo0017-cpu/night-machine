/** Ground that four modules close in all around, and four modules in a row (docs/DECISIONS.md, 2026-12-24, addendum 21). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import type { TileIndex } from '../map/types';
import { readBattle, type Board } from './battle';
import { enclosedBy, landAt, modulesOf } from './derive';
import { checkBattle } from './invariants';
import { jobWaits } from './jobs';
import { moduleDoor, wayOutWith } from './modules';
import { inDigReach, isMarked } from './outside';
import { buildProblem } from './placement';
import { outward } from './rig';
import { groundKey } from './terrain';
import { BARE, bench, eventsOf, free, give, have, HOUSE, objectOf, putBuilding, raised, rolling, stageRaid, supplies, type Bench } from './testHelpers';
import { FAR, reachOf } from './ways';

const B = battleConfig.battle;
const { size } = B.deck;
const N = size;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
type Spot = readonly [number, number];

describe('ground that is closed in, on paper', () => {
  const WIDTH = 100;
  const MID = 45;
  const apart = ([x, y]: Spot, [u, v]: Spot): boolean => Math.abs(x - u) >= size || Math.abs(y - v) >= size;
  const joint = ([x, y]: Spot, [u, v]: Spot): boolean => (Math.abs(x - u) === size && Math.abs(y - v) < size) || (Math.abs(y - v) === size && Math.abs(x - u) < size);
  /** Every place where one more can be joined. */
  const places = (all: readonly Spot[]): Spot[] => {
    const seen = new Map<string, Spot>();
    for (const [x, y] of all) for (let i = 1 - size; i < size; i++) for (const p of [[x + size, y + i], [x - size, y + i], [x + i, y + size], [x + i, y - size]] as Spot[]) seen.set(p.join(), p);
    return [...seen.values()].filter((p) => all.every((q) => apart(p, q)));
  };
  const closedIn = (all: readonly Spot[]): TileIndex[] => {
    const [first, ...joined] = all.map(([x, y]) => ({ x: MID + x, y: MID + y, closed: true }));
    return enclosedBy({ deck: { ...first!, size }, joined }, WIDTH);
  };
  /** The same worked out in another way: walking in from the edge of the map in all eight directions, past no corner. */
  const walked = (all: readonly Spot[]): TileIndex[] => {
    const [x0, y0] = [Math.min(...all.map((m) => m[0])) - 1, Math.min(...all.map((m) => m[1])) - 1];
    const [w, h] = [Math.max(...all.map((m) => m[0])) + size + 1 - x0, Math.max(...all.map((m) => m[1])) + size + 1 - y0];
    const free = new Uint8Array(w * h).fill(1);
    for (const [x, y] of all) for (let i = 0; i < size; i++) free.fill(0, (y - y0 + i) * w + x - x0, (y - y0 + i) * w + x - x0 + size);
    const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && free[y * w + x] !== 0;
    const got = new Uint8Array(w * h);
    const line = [0];
    got[0] = 1;
    for (const t of line) {
      const [x, y] = [t % w, Math.floor(t / w)];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const n = (y + dy) * w + x + dx;
          if (!open(x + dx, y + dy) || got[n] === 1 || !open(x + dx, y) || !open(x, y + dy)) continue;
          got[n] = 1;
          line.push(n);
        }
      }
    }
    return [...free.keys()].filter((t) => free[t] === 1 && got[t] === 0).map((t) => (MID + y0 + Math.floor(t / w)) * WIDTH + MID + x0 + (t % w));
  };

  it('three modules never close anything in, wherever they stand', () => {
    // The second to the right, from flush downward: every other case is this one turned or mirrored.
    for (let y = 0; y < size; y++) for (const third of places([[0, 0], [size, y]])) expect(walked([[0, 0], [size, y], third])).toEqual([]);
  });

  it('neither do four that begin as the game does, with two side by side', () => {
    const start: Spot[] = [[0, 0], ...B.start.modules.map(({ x, y }) => [x, y] as const)];
    expect(start).toEqual([[0, 0], [-size, 0]]);
    let tried = 0;
    for (const third of places(start)) {
      for (const fourth of places([...start, third])) {
        tried++;
        if (closedIn([...start, third, fourth]).length + walked([...start, third, fourth]).length > 0) throw new Error(`${third.join()} and ${fourth.join()} close something in`);
      }
    }
    expect(tried).toBeGreaterThan(5000);
  });

  it('a pinwheel does, around a hole of any size below a module, turned either way', () => {
    for (let w = 1; w < size; w++) {
      for (let h = 1; h < size; h++) {
        for (const mirror of [1, -1]) {
          const all = ([[0, 0], [size, h], [w, -size], [size + w, h - size]] as Spot[]).map(([x, y]) => [mirror * x, y] as const);
          const hole = closedIn(all);
          expect(hole).toHaveLength(w * h);
          expect(hole).toEqual(walked(all));
        }
      }
    }
    // Two that touch at a corner only let nobody through either.
    const corner: Spot[] = [[0, 0], [size, 1], [2 * size, 1 - size + 1], [size, -size]];
    expect(closedIn(corner)).toHaveLength(size);
    expect(closedIn(corner)).toEqual(walked(corner));
  });
});

/** Three that stand from the start, and where the fourth closes in four by four tiles: 9 to 12 across, 0 to 3 down. */
const THREE: Spot[] = [[size, 4], [4, -size]];
const FOURTH: Spot = [size + 4, 4 - size];
const HOLE: Spot[] = Array.from({ length: 16 }, (_, i) => [size + (i % 4), Math.floor(i / 4)]);
const QUICK: Partial<BattleConfig> = { ...BARE, era: { ...B.era, on: false }, day: { ...B.day, module: { ...B.day.module, buildSeconds: 2, wallShare: 0 } } };

/** The rig on the west side, where nothing is joined. */
const OBJECTS = HOUSE.objects.map((o) => (o.def === 'rig' ? { ...o, x: 0, y: 4 } : o));

function base(modules: readonly Spot[] = THREE, over: Partial<StartDef> = {}, more: Partial<BattleConfig> = {}): Bench {
  const t = bench(1, { ...QUICK, start: { ...HOUSE, objects: OBJECTS, hour: B.time.workFrom, crops: [], fuel: B.fuel.capacity, goods: { preservedMeal: 15 }, modules: modules.map(([x, y]) => ({ x, y, closed: true })), ...over }, ...more });
  t.b.tier = 2;
  return t;
}

/** Orders the fourth module, with everything it needs. */
function order(t: Bench): void {
  t.step({ type: 'module.place', tile: t.at(...FOURTH) });
  const j = t.b.jobs.find((x) => x.layer === 'deck')!;
  for (const item of Object.keys(j.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + j.cost[item]!;
  j.got = { ...j.cost };
}

function closeIn(t: Bench): void {
  order(t);
  t.until(() => t.b.joined.length === 3, 2 * HOUR);
}

const spot = (t: Bench, tile: TileIndex): Spot => [(tile % t.world.state.map.width) - t.b.deck.x, Math.floor(tile / t.world.state.map.width) - t.b.deck.y];

describe('ground that is closed in, in the game', () => {
  it('nobody walks there, nothing is struck from there and no rig hangs into it; one that did goes on beyond', () => {
    const t = base();
    const rig = objectOf(t, 'rig');
    rig.tile = t.at(8, 2);
    t.b.objectsRev++;
    t.sim.dropDerived(t.world);
    const hole = HOLE.map(([x, y]) => t.at(x, y));
    expect(board(t).d.outerPlaces.some((p) => hole.includes(p.tile))).toBe(true);
    closeIn(t);
    const g = board(t);
    expect([...g.d.enclosed.keys()].filter((x) => g.d.enclosed[x] === 1)).toEqual([...hole].sort((p, q) => p - q));
    expect(hole.some((x) => g.d.ground[x] === 1 || g.d.outWalk[x] === 1)).toBe(false);
    expect(g.d.outerPlaces.some((p) => hole.includes(p.tile) || p.fan.some((x) => hole.includes(x)))).toBe(false);
    const reach = reachOf(g, t.b.otters[0]!);
    expect(hole.every((x) => reach.of(x) >= FAR && !inDigReach(g, x))).toBe(true);
    expect(reach.of(t.at(6, 10))).toBeLessThan(FAR);
    // Over the hole and the new module.
    expect(spot(t, rig.tile)).toEqual([FOURTH[0] + size - 1, 2]);
    expect(outward(g, rig.tile)).toEqual([1, 0]);
    for (const [x, y] of [[8, 1], [10, 4], [13, 1], [11, -1]] as const) expect(buildProblem(g, 'rig', t.at(x, y), false)).toBe('noOuterSide');
    expect(buildProblem(g, 'rig', t.at(0, 4), false)).toBeNull();
    t.run(HOUR);
  });

  it('waits until nobody stands on that ground any more', () => {
    const t = base();
    const [o] = t.b.otters;
    order(t);
    const j = t.b.jobs.find((x) => x.layer === 'deck')!;
    const stay = (): void => {
      free(t, o!);
      const [x, y] = spot(t, t.at(10, 1));
      Object.assign(o!, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y, lookAt: t.world.clock.tick + 100 });
    };
    for (let i = 0; i < HOUR; i++) {
      stay();
      t.step();
    }
    expect([j.done, t.b.joined.length]).toEqual([j.needed, 2]);
    // It walks in by itself, and the work is finished.
    o!.lookAt = 0;
    t.until(() => t.b.joined.length === 3, HOUR);
  });

  it('is no way out: the new module gets a door when the only one leads there', () => {
    const t = base(THREE, { doors: [{ def: 'door', x: 8, y: 1 }], gaps: [] });
    const g = board(t);
    expect(g.b.joined.length).toBe(2);
    expect(wayOutWith(g, t.at(...FOURTH), -1)).toBe(false);
    // The joints of a start have no walls, those of a new module do; without them it is reached.
    for (const [x, y] of [[13, 4], [14, 4], [12, -2], [12, -3]] as const) delete t.world.state.map.base[String(t.at(x, y))];
    t.world.state.map.rev++;
    t.sim.dropDerived(t.world);
    const door = moduleDoor(board(t), t.at(...FOURTH));
    expect(door).toBeGreaterThanOrEqual(0);
    closeIn(t);
    expect(t.world.state.map.base[String(door)]?.door).not.toBeNull();
    const [dx, dy] = outward(board(t), door)!;
    expect(HOLE.map(([x, y]) => t.at(x, y))).not.toContain(door + dy * t.world.state.map.width + dx);
  });

  it('what lies there stays behind until the machine has moved on; marks there are gone', () => {
    const t = base();
    const tile = t.at(11, 2);
    const key = groundKey(t.b, tile, t.world.state.map.width);
    // Nobody fetches it meanwhile.
    for (const o of t.b.otters) Object.assign(o.marks, { hauling: 'never', mining: 'never' });
    give(t, { tile }, 'ore', 3);
    t.b.land.marked[key] = true;
    closeIn(t);
    expect([t.b.stock[String(tile)], t.b.land.heaps[key]?.goods, have(t, 'ore'), isMarked(board(t), tile)]).toEqual([undefined, { ore: 3 }, 0, false]);
    expect(landAt(board(t).d, B, tile)).toBeUndefined();
    t.run(HOUR);
    const world = loadWorld(saveWorld(t.world), t.config.version);
    expect(checkBattle(world, t.config)).toEqual([]);
    // Past it, and it lies on open ground.
    const from = t.b.travel.x;
    t.step({ type: 'travel.set', moving: true });
    t.until(() => Math.abs(t.b.travel.x - from) > 3 * size, 4 * HOUR);
    t.step({ type: 'travel.set', moving: false });
    t.until(() => t.b.travel.phase === 'anchored', t.seconds(60));
    expect([t.b.land.heaps[key], have(t, 'ore')]).toEqual([undefined, 3]);
  });

  it('a raid finds its way around it, and a saved game goes on the same way', () => {
    const t = base();
    closeIn(t);
    t.step({ type: 'debug.raid', count: 40 });
    const world = loadWorld(saveWorld(t.world), t.config.version);
    const ticks = t.seconds(B.alarm.seconds + 15);
    const events = t.run(ticks);
    expect(eventsOf(events, 'raid.contact')).toHaveLength(1);
    for (let i = 0; i < ticks; i++) t.sim.step(world, []);
    expect(saveWorld(world)).toBe(saveWorld(t.world));
  }, 60_000);

  // Two modules touch at a corner beside this hole, and the ground passes under a machine that drives aslant: a monster
  // outside that corner must hold on there.
  it('no monster is carried in between two corners when the machine drives aslant', () => {
    const t = base([[size, 1], [2 * size, 2 - size], [size, -size]], { gaps: [] });
    // The hole is one row at 9 to 17 across, 0 down; the corners of the first and the last module meet at its left end.
    expect(enclosedBy(t.b, t.world.state.map.width)).toContain(t.at(9, 0));
    const [m] = stageRaid(t, [[8, -1]], 1e6);
    m!.wake = 1e9;
    rolling(t);
    Object.assign(t.b.travel.way!, { dx: -1, dy: -1 });
    t.run(t.seconds(4));
  });
});

describe('four modules in a row', () => {
  it('leave room for the alarm and its monsters on every side', () => {
    const t = base([[size, 0], [2 * size, 0], [3 * size, 0]]);
    expect(modulesOf(t.b)).toHaveLength(4);
    const { width, height } = t.world.state.map;
    const sides = new Set<string>();
    for (let seed = 1; sides.size < 4 && seed < 40; seed++) {
      const x = bench(seed, { ...QUICK, start: t.config.battle.start });
      x.b.tier = 2;
      x.step({ type: 'debug.raid', count: 10 });
      expect(x.b.monsters).toHaveLength(10);
      for (const m of x.b.monsters) expect(m.x > 0 && m.y > 0 && m.x < width - 1 && m.y < height - 1).toBe(true);
      const { dirX, dirY } = x.b.raid!;
      const side = Math.abs(dirX) > Math.abs(dirY) ? (dirX > 0 ? 'east' : 'west') : dirY > 0 ? 'south' : 'north';
      if (sides.has(side)) continue;
      sides.add(side);
      const events = x.run(x.seconds(B.alarm.seconds + B.alarm.startDelayMaxSeconds + 10));
      expect(eventsOf(events, 'raid.contact')).toHaveLength(1);
      // Not sooner than the alarm says.
      const [r] = x.b.records;
      expect(r!.contactTick - r!.alarmTick).toBeGreaterThan(x.seconds(B.alarm.seconds) * 0.8);
    }
    expect([...sides].sort()).toEqual(['east', 'north', 'south', 'west']);
  }, 60_000);
});

describe('a part between the core and the open deck', () => {
  /** West the open deck, south a closed module; west of that one, below the open deck, a module with walls all around but for one tile. */
  const lastWall = (door: boolean): Bench => {
    const start = { ...battleConfig.battle.start, modules: [{ x: -N, y: 0, closed: false }, { x: -1, y: N, closed: true }, { x: -1 - N, y: N, closed: false }], gaps: [], wrecks: [], doors: [], piles: [] };
    const t = bench(1, { ...BARE, start });
    raised(t);
    const { base } = t.world.state.map;
    const put = (def: string, x: number, y: number): void => {
      delete base[String(t.at(x, y))];
      putBuilding(t, def, x, y);
    };
    for (let i = 1; i < N - 1; i++) put(i === 4 ? 'door' : 'wall', 0, i);
    put('door', 4, N - 1);
    for (let x = -1 - N; x < -2; x++) put('wall', x, N);
    for (let x = -1 - N; x < -1; x++) put('wall', x, 2 * N - 1);
    for (let y = N; y < 2 * N; y++) put('wall', -1 - N, y);
    if (door) put('door', -1, N + 4);
    t.sim.dropDerived(t.world);
    return t;
  };

  it('takes its last wall when a door leads into it, and without one takes a door there', () => {
    const last = (t: Bench, def: string): string | null => t.reason({ type: 'build.place', def, tile: t.at(-2, N), turned: false });
    expect(last(lastWall(true), 'wall')).toBeNull();
    expect(last(lastWall(false), 'wall')).toBe('sealsWay');
    expect(last(lastWall(false), 'door')).toBeNull();
  });

  it('is closed with it', () => {
    const t = lastWall(true);
    expect(t.b.joined[2]!.closed).toBe(false);
    supplies(t);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(-2, N), turned: false });
    t.until(() => t.b.joined[2]!.closed, 6 * HOUR);
    expect(t.b.joined[2]!.closed).toBe(true);
  });

  it('and no wall may take the place of that door once it has fallen, as long as it is the only way in', () => {
    const t = lastWall(true);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(-2, N), turned: false });
    const door = t.at(-1, N + 4);
    const wall = { type: 'build.place', def: 'wall', tile: door, turned: false } as const;
    t.step({ type: 'debug.wreck', tile: door });
    expect(t.reason(wall)).toBe('sealsWay');
    delete t.world.state.map.base[String(t.at(-1 - N, N + 4))];
    putBuilding(t, 'door', -1 - N, N + 4);
    t.sim.dropDerived(t.world);
    expect(t.reason(wall)).toBeNull();
  });
});

describe('two halves of the core, each with a door onto the open deck', () => {
  it('may not be made: in a raid nobody goes round over it, neither for a wall nor for a machine', () => {
    const start = { ...battleConfig.battle.start, modules: [{ x: -N, y: 0, closed: false }], objects: B.start.objects.filter((o) => o.def === 'heart'), gaps: [], wrecks: [], doors: [], piles: [], goods: {} };
    const t = bench(1, { ...BARE, start });
    const { base } = t.world.state.map;
    const put = (def: string, x: number, y: number): void => {
      delete base[String(t.at(x, y))];
      putBuilding(t, def, x, y);
    };
    for (let i = 1; i < N - 1; i++) put(i === 2 || i === 6 ? 'door' : 'wall', 0, i);
    for (const x of [1, 6, 7]) put('wall', x, 4);
    t.sim.dropDerived(t.world);
    for (const def of ['wall', 'smelter']) expect(t.reason({ type: 'build.place', def, tile: t.at(2, 4), turned: false })).toBe('sealsWay');
    expect(t.reason({ type: 'build.place', def: 'door', tile: t.at(2, 4), turned: false })).toBeNull();
  });
});
