/**
 * Guns that take more than one tile [director 2026-12-26] (docs/DECISIONS.md, addendum 49): they stand on a whole block of
 * walls, fall with any tile of it, and those that fire straight look over the outer wall that the block touches.
 */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core';
import { spanOf } from '../map/tiles';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { gunEye, seen } from './derive';
import { nearestTarget } from './guns';
import { checkBattle } from './invariants';
import { mountMoveProblem } from './placement';
import { BARE, HOUSE, bench, eventsOf, putBuilding, putGun, setAll, stageRaid, supplies, type Bench } from './testHelpers';
import type { Monster } from './types';
import { waitsFor } from './waiting';

const B = battleConfig.battle;
const N = B.deck.size;
const GUN = 'autocannon';
const WEAPON = B.weapons[GUN]!;
const BASIC = B.weapons.turret!;
const TICKS = battleConfig.tickRate;
/** With a gun that can be ordered: that it cannot be yet is a matter of its price (`undecided`), not of these rules. */
const { undecided: _open, ...ORDERABLE } = B.structures[GUN]!;
const OPEN: Partial<BattleConfig> = { ...BARE, structures: { ...B.structures, [GUN]: ORDERABLE } };
/** Nothing on the deck but the generator, in the corner where no test puts a gun, and what a base cannot do without. */
const BASE: StartDef = {
  ...HOUSE,
  doors: [],
  turrets: [],
  crops: [],
  goods: {},
  objects: [
    { def: 'heart', x: 1, y: N - 4, turned: false },
    { def: 'gearRack', x: 4, y: N - 2, turned: false },
  ],
  otters: HOUSE.otters.map((o, i) => ({ ...o, x: 5 + i, y: N - 4 })),
};
/** The same with a second module to the east: 18 by 9. */
const LONG: StartDef = { ...BASE, modules: [{ x: N, y: 0, closed: true }] };
const MIDDLE = N - 1;

const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const make = (start: StartDef, over: Partial<BattleConfig> = {}): Bench => bench(1, { ...OPEN, ...over, start });
/** Does a gun of this kind with its top-left tile at (x, y) see the ground at (tx, ty)? */
const sees = (t: Bench, x: number, y: number, tx: number, ty: number, def = GUN): boolean => seen(board(t).d, gunEye(board(t).d, t.config, def, t.at(x, y)), t.at(tx, ty));
/** How many of the tiles along a side of the hull, where monsters stand against it, it sees. */
const north = (t: Bench, x: number, y: number, wide: number, def = GUN): number => Array.from({ length: wide }, (_, i) => sees(t, x, y, i, -1, def)).filter(Boolean).length;
const west = (t: Bench, x: number, y: number, high: number): number => Array.from({ length: high }, (_, i) => sees(t, x, y, -1, i)).filter(Boolean).length;
const gunAt = (t: Bench, tile: number): { def: string; wrecked: boolean } | undefined => t.world.state.map.mount[String(tile)];
const wreck = (t: Bench, x: number, y: number): GameCommand => ({ type: 'debug.wreck', tile: t.at(x, y) });
const place = (def: string, tile: number): GameCommand => ({ type: 'build.place', def, tile, turned: false });
/** Monsters that stay where they are put and live on, nobody else who shoots, and the lever down. */
function range(t: Bench, spots: [number, number][], hp = 1e9): Monster[] {
  const ms = stageRaid(t, spots, hp, 'shard');
  for (const m of ms) m.wake = 1e9;
  setAll(t, { armed: false });
  t.step({ type: 'lever.set', down: true });
  return ms;
}
const shots = (t: Bench, ticks: number): number[] => {
  const out: number[] = [];
  for (let i = 0; i < ticks; i++) if (eventsOf(t.step(), 'shot').some((e) => e.weapon === GUN)) out.push(i);
  return out;
};

describe('the autocannon (the one place its numbers are pinned)', () => {
  it('does eight times the damage of a basic turret for four times its power, by rate, bullet and reach', () => {
    const perSecond = (w: typeof WEAPON): number => (w.damage * w.hitChance) / w.shotSeconds;
    expect(perSecond(WEAPON) / perSecond(BASIC)).toBeCloseTo(8, 9);
    expect(WEAPON.draw).toBe(4 * BASIC.draw);
    expect([1 / WEAPON.shotSeconds, WEAPON.damage / BASIC.damage]).toEqual([12, expect.closeTo(4 / 3, 9)]);
    expect([WEAPON.hitChance, WEAPON.penetration, WEAPON.range, WEAPON.draw]).toEqual([BASIC.hitChance, 50, 15, 40]);
    const { w, h } = battleConfig.buildings[GUN]!;
    expect([w, h, WEAPON.overLine, WEAPON.byHand]).toEqual([2, 2, true, true]);
  });

  it('cannot be ordered while its price and its research are not decided', () => {
    const t = make(BASE, { structures: B.structures });
    supplies(t);
    for (const tile of spanOf(t.world.state.map, t.config, GUN, t.at(3, 1))) t.step(place('wall', tile));
    expect(B.structures[GUN]).toMatchObject({ undecided: true, cost: {}, needs: '' });
    expect(t.reason(place(GUN, t.at(3, 1)))).toBe('notBuildable');
  });
});

describe('what a gun behind the outer wall sees', () => {
  it('is all along the wall that its block touches, from the middle of it', () => {
    const t = make(LONG);
    putGun(t, GUN, MIDDLE, 1);
    expect(north(t, MIDDLE, 1, 2 * N)).toBe(2 * N);
    // Neither side wall is touched, nor the one across: there it sees only the tile that is in line with its wall.
    expect([west(t, MIDDLE, 1, N), sees(t, MIDDLE, 1, -1, 0), sees(t, MIDDLE, 1, MIDDLE, N)]).toEqual([1, true, false]);
    // It fires at the farthest of them, from the middle of its block.
    const [m] = range(t, [[0, -1]]);
    expect(nearestTarget(board(t), t.at(MIDDLE, 1) % board(t).d.width + 0.5, t.b.deck.y + 1.5, WEAPON, [gunEye(board(t).d, t.config, GUN, t.at(MIDDLE, 1))])).toBe(m);
    expect(shots(t, TICKS).length).toBeGreaterThan(0);
  });

  it('is both walls from a corner', () => {
    const t = make(LONG);
    putGun(t, GUN, 1, 1);
    expect([north(t, 1, 1, 2 * N), west(t, 1, 1, N)]).toEqual([2 * N, N]);
    expect(sees(t, 1, 1, -1, -1)).toBe(true);
  });

  it('is nothing outside one tile further in, with a second layer of wall before it or without', () => {
    for (const second of [false, true]) {
      const t = make(LONG);
      if (second) for (let x = 1; x < 2 * N - 1; x++) putBuilding(t, 'wall', x, 1);
      putGun(t, GUN, MIDDLE, 2);
      expect([second, north(t, MIDDLE, 2, 2 * N)]).toEqual([second, 0]);
    }
  });

  it('is what a basic turret sees from there for whoever does not stand high, and the walls it is not on block it', () => {
    const t = make(LONG);
    for (const x of [MIDDLE, MIDDLE + 1]) for (const y of [1, 2]) putBuilding(t, 'wall', x, y);
    expect(north(t, MIDDLE, 1, 2 * N, 'turret')).toBe(0);
  });

  it('is not less for walls and doors inside that touch the same outer wall, and those block it inside as ever', () => {
    const t = make(LONG);
    putGun(t, GUN, MIDDLE, 1);
    expect(sees(t, MIDDLE, 1, 3, 2)).toBe(true);
    for (const y of [1, 2, 3, 4]) putBuilding(t, y === 4 ? 'door' : 'wall', MIDDLE - 2, y);
    expect(north(t, MIDDLE, 1, 2 * N)).toBe(2 * N);
    expect(sees(t, MIDDLE, 1, 3, 2)).toBe(false);
  });

  it('is as much with a door in that wall, open or shut, and with holes in it', () => {
    const t = make({ ...LONG, doors: [{ def: 'door', x: MIDDLE - 3, y: 0 }, { def: 'door', x: MIDDLE + 1, y: 0 }] });
    putGun(t, GUN, MIDDLE, 1);
    expect(north(t, MIDDLE, 1, 2 * N)).toBe(2 * N);
    t.step(wreck(t, MIDDLE, 0), wreck(t, 3, 0));
    expect([north(t, MIDDLE, 1, 2 * N), gunAt(t, t.at(MIDDLE, 1))!.wrecked]).toEqual([2 * N, false]);
  });

  it('ends where the wall turns', () => {
    // A module to the east and one north of the first: the wall of the eastern one ends at the side of the northern one.
    const t = make({ ...LONG, modules: [...LONG.modules, { x: 0, y: -N, closed: true }] });
    putGun(t, GUN, N + 3, 1);
    expect(Array.from({ length: N }, (_, i) => sees(t, N + 3, 1, N + i, -1))).toEqual(Array.from({ length: N }, () => true));
    // Behind the northern module, in range, and before its far wall.
    expect([sees(t, N + 3, 1, -1, -3), sees(t, N + 3, 1, 3, -N - 1)]).toEqual([false, false]);
    // From the inner corner it fires over both walls that meet there.
    const u = make({ ...LONG, modules: [...LONG.modules, { x: 0, y: -N, closed: true }] });
    putGun(u, GUN, N - 1, 1);
    expect([sees(u, N - 1, 1, 2 * N - 1, -1), sees(u, N - 1, 1, N, -N)]).toEqual([true, true]);
  });

  it('is as much inside from every corner of the hull, with walls beside the inner corner of the block', () => {
    const corners = [[0, 0, 1, 1], [N - 2, 0, -1, 1], [0, N - 2, 1, -1], [N - 2, N - 2, -1, -1]] as const;
    const seenFrom = corners.map(([x, y, dx, dy]) => {
      const t = make({ ...BASE, objects: [], otters: BASE.otters.map((o, i) => ({ ...o, x: 3 + i, y: 4 })) });
      // The tile of the block at its inner corner, and a wall to each side of the tile diagonally beyond it.
      const [ix, iy] = [dx > 0 ? x + 1 : x, dy > 0 ? y + 1 : y];
      putBuilding(t, 'wall', ix + dx, iy);
      putBuilding(t, 'wall', ix, iy + dy);
      return [1, 2, 3].map((n) => sees(t, x, y, ix + n * dx, iy + n * dy));
    });
    for (const one of seenFrom) expect(one).toEqual([true, true, true]);
  });

  it('is the same from a block that is itself a part of the outer wall', () => {
    const t = make(LONG);
    putGun(t, GUN, MIDDLE, 0);
    expect(north(t, MIDDLE, 0, 2 * N)).toBe(2 * N);
  });
});

describe('its fire', () => {
  it('is twelve shots a second on average, evenly, and no chance in it', () => {
    const t = make(LONG);
    putGun(t, GUN, MIDDLE, 1);
    range(t, [[MIDDLE, -4]]);
    const at = shots(t, 20 * TICKS + 10);
    const gaps = new Set(at.slice(1).map((x, i) => x - at[i]!));
    const every = WEAPON.shotSeconds * TICKS;
    expect([...gaps].sort()).toEqual([Math.floor(every), Math.ceil(every)]);
    const seconds = (at.at(-1)! - at[0]!) / TICKS;
    expect((at.length - 1) / seconds).toBeCloseTo(1 / WEAPON.shotSeconds, 1);
  });

  it('goes to the monster it is sent to, by any of its tiles, and it holds as with a basic turret', () => {
    const t = make(LONG);
    const gun = putGun(t, GUN, MIDDLE, 1);
    const ms = range(t, [[MIDDLE, -3], [MIDDLE + 7, -6]]);
    const targets = (): number[] => [...new Set(eventsOf(t.run(TICKS), 'shot').map((e) => e.target))];
    expect(targets()).toEqual([ms[0]!.id]);
    t.step({ type: 'turret.aim', tiles: [t.at(MIDDLE + 1, 2)], monster: ms[1]!.id });
    expect(t.b.byHand).toEqual({ [gun]: ms[1]!.id });
    expect(targets()).toEqual([ms[1]!.id]);
  });

  it('stops when a tile of its block falls, and does not when one of the outer wall does', () => {
    for (const [x, y, falls] of [[0, 0, true], [1, 0, true], [0, 1, true], [1, 1, true], [0, -1, false], [1, -1, false]] as const) {
      const t = make(LONG);
      const gun = putGun(t, GUN, MIDDLE, 1);
      range(t, [[MIDDLE, -4]]);
      expect(shots(t, TICKS).length).toBeGreaterThan(0);
      const [event] = eventsOf(t.step(wreck(t, MIDDLE + x, 1 + y)), 'structure.wrecked');
      expect([event!.mount, gunAt(t, gun)!.wrecked]).toEqual([falls ? GUN : '', falls]);
      expect([x, y, shots(t, TICKS).length > 0]).toEqual([x, y, !falls]);
      expect(t.b.aiming[String(gun)] === undefined).toBe(falls);
      expect(t.b.records.at(-1)!.turretsWrecked).toBe(falls ? 1 : 0);
    }
  });
});

describe('building, repairing and moving it', () => {
  const spots = [[0, 0], [1, 0], [0, 1], [1, 1]] as const;
  const ready = (over: Partial<BattleConfig> = {}): Bench => {
    const t = make(LONG, over);
    for (let i = 0; i < 4; i++) supplies(t);
    return t;
  };
  const done = (t: Bench): unknown => t.until(() => t.b.jobs.length === 0, t.seconds(900));

  it('is ordered with its block in one breath, waits for all four walls, and goes up', () => {
    const t = ready();
    const tile = t.at(MIDDLE, 1);
    const walls = spots.map(([x, y]) => t.at(MIDDLE + x, 1 + y));
    // Three are not enough.
    t.step(...walls.slice(1).map((x) => place('wall', x)));
    expect(t.reason(place(GUN, tile))).toBe('noMountBase');
    t.step(place('wall', walls[0]!), place(GUN, tile));
    const gun = t.b.jobs.find((j) => j.def === GUN)!;
    expect(waitsFor(board(t), gun).map((j) => j.tile).sort((p, q) => p - q)).toEqual(walls);
    t.until(() => {
      if (walls.some((x) => t.world.state.map.base[String(x)] === undefined)) expect([gunAt(t, tile), gun.done, gun.otter]).toEqual([undefined, 0, -1]);
      return t.b.jobs.length === 0;
    }, t.seconds(900));
    expect(gunAt(t, tile)).toEqual({ def: GUN, wrecked: false, door: null });
  });

  it('is off when one of the walls it waits for is called off', () => {
    const t = ready();
    t.step(...spots.map(([x, y]) => place('wall', t.at(MIDDLE + x, 1 + y))), place(GUN, t.at(MIDDLE, 1)));
    t.step({ type: 'job.cancel', job: t.b.jobs.find((j) => j.layer === 'base' && j.tile === t.at(MIDDLE + 1, 2))!.id });
    expect(t.b.jobs.map((j) => j.layer)).toEqual(['base', 'base', 'base']);
  });

  it('shares no tile with another turret, standing or planned', () => {
    const t = ready();
    putGun(t, GUN, MIDDLE, 1);
    putBuilding(t, 'wall', MIDDLE + 2, 1);
    putBuilding(t, 'wall', MIDDLE + 2, 2);
    for (const [x, y] of spots) expect(t.reason(place('turret', t.at(MIDDLE + x, 1 + y)))).toBe(`stands:${GUN}`);
    expect(t.reason(place(GUN, t.at(MIDDLE + 1, 1)))).toBe(`stands:${GUN}`);
    expect(t.reason(place(GUN, t.at(MIDDLE, 1)))).toBe('unchanged');
    // Planned: what comes later takes the place of what overlaps it.
    const u = ready();
    for (const x of [0, 1, 2]) for (const y of [1, 2]) putBuilding(u, 'wall', MIDDLE + x, y);
    u.step(place('turret', u.at(MIDDLE + 2, 2)), place(GUN, u.at(MIDDLE, 1)));
    expect(u.b.jobs.map((j) => j.def)).toEqual(['turret', GUN]);
    u.step(place(GUN, u.at(MIDDLE + 1, 1)));
    expect(u.b.jobs.map((j) => [j.def, j.tile])).toEqual([[GUN, u.at(MIDDLE + 1, 1)]]);
  });

  it('comes back after any of its walls has fallen: that wall first, then the gun, without a word', () => {
    for (const [x, y] of spots) {
      const t = ready();
      const gun = putGun(t, GUN, MIDDLE, 1);
      t.step(wreck(t, MIDDLE + x, 1 + y));
      t.step();
      expect(t.b.jobs.map((j) => [j.kind, j.layer, j.tile])).toEqual([['repair', 'base', t.at(MIDDLE + x, 1 + y)], ['repair', 'mount', gun]]);
      done(t);
      expect([gunAt(t, gun)!.wrecked, t.world.state.map.base[String(t.at(MIDDLE + x, 1 + y))]!.wrecked]).toEqual([false, false]);
    }
  });

  it('is repaired by an order at any of its tiles, with the walls it needs, and called off with one of them', () => {
    for (const [x, y] of spots) {
      const t = ready();
      const gun = putGun(t, GUN, MIDDLE, 1);
      t.step({ type: 'rebuild.set', on: false }, wreck(t, MIDDLE, 1), wreck(t, MIDDLE + 1, 2));
      t.step({ type: 'repair.order', tile: t.at(MIDDLE + x, 1 + y), part: 'mount' });
      expect(t.b.jobs.map((j) => [j.layer, j.tile]).sort()).toEqual([['base', gun], ['base', t.at(MIDDLE + 1, 2)], ['mount', gun]].sort());
      t.step({ type: 'job.cancel', job: t.b.jobs.find((j) => j.tile === t.at(MIDDLE + 1, 2))!.id });
      expect(t.b.jobs.map((j) => [j.layer, j.tile])).toEqual([['base', gun]]);
    }
  });

  it('gives way for good to a turret that is planned on any tile of its wreck', () => {
    for (const [x, y] of spots) {
      const t = ready();
      const gun = putGun(t, GUN, MIDDLE, 1);
      t.step({ type: 'debug.goods', item: 'turret', amount: 1 }, { type: 'rebuild.set', on: false }, wreck(t, MIDDLE, 1));
      t.step({ type: 'repair.order', tile: gun, part: 'base' });
      done(t);
      expect(gunAt(t, gun)).toMatchObject({ def: GUN, wrecked: true });
      const tile = t.at(MIDDLE + x, 1 + y);
      t.step({ type: 'rebuild.set', on: true });
      t.step(place('turret', tile));
      t.run(3);
      expect(t.b.jobs.map((j) => [j.kind, j.def, j.tile])).toEqual([['build', 'turret', tile]]);
      done(t);
      expect(Object.entries(t.world.state.map.mount)).toEqual([[String(tile), { def: 'turret', wrecked: false, door: null }]]);
    }
  });

  it('leaves no wall behind it out of reach, in a corner either', () => {
    for (const fallen of [false, true]) {
      const t = ready();
      const gun = putGun(t, GUN, 1, 1);
      t.step(wreck(t, 0, 0), ...(fallen ? [wreck(t, 1, 1)] : []));
      done(t);
      expect([t.world.state.map.base[String(t.at(0, 0))]!.wrecked, gunAt(t, gun)!.wrecked]).toEqual([false, false]);
      // And it is raised like any other.
      const [, better] = B.walls.steps;
      t.b.research.done = Object.keys(B.research);
      t.step(place(better!.wall, t.at(0, 0)));
      done(t);
      expect(t.world.state.map.base[String(t.at(0, 0))]!.def).toBe(better!.wall);
    }
  });

  it('sends an otter to the fallen wall first, from any of its tiles', () => {
    for (const [x, y] of spots) {
      const t = ready();
      putGun(t, GUN, MIDDLE, 1);
      t.step({ type: 'rebuild.set', on: false }, wreck(t, MIDDLE, 1));
      t.step({ type: 'otter.do', otter: t.b.otters[0]!.id, tile: t.at(MIDDLE + x, 1 + y) });
      const wall = t.b.jobs.find((j) => j.layer === 'base' && j.tile === t.at(MIDDLE, 1))!;
      expect(t.b.otters[0]!.errand).toEqual({ at: 'job', id: wall.id });
      t.run(3);
      expect(t.b.otters[0]!.errand).not.toBeNull();
    }
  });

  it('is taken down by any of its tiles before its walls, and each of them is raised under it', () => {
    for (const [x, y] of spots) {
      const t = ready();
      const gun = putGun(t, GUN, MIDDLE, 1);
      const tile = t.at(MIDDLE + x, 1 + y);
      expect(t.reason(place('door', tile))).toBe(`stands:${GUN}`);
      t.step(place('boundWall', tile));
      done(t);
      expect([t.world.state.map.base[String(tile)]!.def, gunAt(t, gun)!.wrecked]).toEqual(['boundWall', false]);
      t.step({ type: 'demolish.order', tile });
      expect(t.b.jobs.map((j) => [j.kind, j.layer, j.tile])).toEqual([['demolish', 'mount', gun]]);
      expect(t.reason({ type: 'demolish.order', tile: gun })).toBe('demolishOrdered');
      done(t);
      expect([gunAt(t, gun), Object.keys(t.world.state.map.mount)]).toEqual([undefined, []]);
      t.step({ type: 'demolish.order', tile });
      expect(t.b.jobs.map((j) => [j.layer, j.tile])).toEqual([['base', tile]]);
    }
  });

  it('is moved to another block, also to one that shares walls with its own', () => {
    for (const to of [MIDDLE + 4, MIDDLE + 1]) {
      const t = ready();
      const from = putGun(t, GUN, MIDDLE, 1);
      for (const x of [0, 1]) for (const y of [1, 2]) if (!t.world.state.map.base[String(t.at(to + x, y))]) putBuilding(t, 'wall', to + x, y);
      expect(mountMoveProblem(board(t), from, from)).toBe(`stands:${GUN}`);
      // Any of its tiles names it.
      t.step({ type: 'mount.move', from: t.at(MIDDLE + 1, 2), to: t.at(to, 1) });
      expect(gunAt(t, from)).toBeDefined();
      done(t);
      expect(Object.keys(t.world.state.map.mount)).toEqual([String(t.at(to, 1))]);
    }
  });

  it('is placed by the debug command in a battle, on a whole block that stands', () => {
    const t = ready({ structures: B.structures });
    const tile = t.at(MIDDLE, 1);
    expect(t.reason({ type: 'debug.build', tile, def: GUN })).toBe('noMountBase');
    for (const [x, y] of spots) putBuilding(t, 'wall', MIDDLE + x, 1 + y);
    expect(t.reason({ type: 'debug.build', tile: t.at(3, 3), def: 'wall' })).toBe('inBattle');
    t.step({ type: 'debug.build', tile, def: GUN });
    expect(gunAt(t, tile)).toMatchObject({ def: GUN, wrecked: false });
    // The books hold for those that cost something.
    t.step({ type: 'debug.build', tile: t.at(3, 0), def: 'turret' });
    expect(gunAt(t, t.at(3, 0))).toMatchObject({ def: 'turret' });
  });
});

describe('a save in the middle of its fire', () => {
  it('goes on as if nothing had been', () => {
    const t = make(LONG);
    putGun(t, GUN, MIDDLE, 1);
    range(t, [[MIDDLE, -4]]);
    t.run(TICKS + 1);
    const again = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 2 * TICKS; i++) {
      t.sim.step(t.world, []);
      t.sim.step(again, []);
    }
    expect(hashWorld(again)).toBe(hashWorld(t.world));
    expect(checkBattle(again, t.config)).toEqual([]);
  });
});
