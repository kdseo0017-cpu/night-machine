/** The shockwave launcher (docs/design/raids-screen.md, 3.4): aiming, the push, the stand, and where its charges come from. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig, type StartDef } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { amountOf, change, room } from './goods';
import { isOpen } from './research';
import { shockCatch, shockProblem, shockTiles, stepWalls } from './shock';
import { BARE, bench, clearGround, disarm, eventsOf, give, have, HOUSE, objectOf, putObject, rolling, setAll, stageRaid, type Bench } from './testHelpers';
import type { Monster, Otter } from './types';

const B = battleConfig.battle;
const S = B.shock;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** A house with steps at the middle of the upper side and in a corner. Its otters neither shoot nor work. */
const RANGE: StartDef = {
  ...HOUSE,
  turrets: [],
  crops: [],
  goods: {},
  objects: [
    { def: 'heart', x: 3, y: 3, turned: false },
    { def: 'firingStep', x: 4, y: 1, turned: false },
    { def: 'firingStep', x: 1, y: 1, turned: false },
    { def: 'gearRack', x: 2, y: 7, turned: false },
    { def: 'rig', x: 8, y: 6, turned: false },
  ],
};
const QUIET: Partial<BattleConfig> = { ...BARE, start: RANGE, weapons: { ...B.weapons, otterGun: { ...B.weapons.otterGun!, range: 0 } } };
const range = (over: Partial<BattleConfig> = {}): Bench => bench(1, { ...QUIET, ...over });

/** Puts an otter in combat gear on a tile, with a charge or without, held there by an order. */
function gunner(t: Bench, x: number, y: number, charge = true, who = 0): Otter {
  const o = t.b.otters[who]!;
  Object.assign(o, { armed: true, outfit: 'gear', swapping: 0, x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y, cost: 0, progress: 0, order: t.at(x, y), post: -1, idle: null, charge: '' });
  if (charge) {
    o.charge = S.charge;
    change(t.b.made, S.charge, 1);
  }
  return o;
}

const shock = (o: Otter, wall: number): GameCommand => ({ type: 'otter.shock', otter: o.id, wall });
/** Deck coordinates. */
const where = (t: Bench, m: Monster): [number, number] => [m.x - t.b.deck.x, m.y - t.b.deck.y];
/** Which of the monsters stay out of the way of a test: only the shock counts. */
const STAND = Math.round(S.standSeconds * battleConfig.tickRate);
const SLOW = Math.round(S.slowSeconds * battleConfig.tickRate);

describe('aiming', () => {
  it('is refused in the order of the design, and a refusal costs nothing', () => {
    const t = range();
    const wall = t.at(4, 0);
    const o = gunner(t, 4, 1);
    expect(t.reason({ type: 'otter.shock', otter: 9999, wall })).toBe('noOtter');
    const g = (): Board => board(t);
    expect(shockProblem(g(), { ...o, down: true, outfit: 'work', charge: '' })).toBe('otterDown');
    expect(shockProblem(g(), { ...o, outfit: 'work', charge: '', x: o.x + 1 })).toBe('notGeared');
    expect(shockProblem(g(), { ...o, swapping: 5, x: o.x + 1 })).toBe('notGeared');
    expect(shockProblem(g(), { ...o, charge: '', x: o.x + 1 })).toBe('noStep');
    expect(shockProblem(g(), { ...o, charge: '' })).toBe('noCharge');
    for (const far of [t.at(5, 0), t.at(4, 1), t.at(4, -1), -1]) expect(t.reason(shock(o, far))).toBe('noWall');
    expect([o.charge, have(t, S.charge)]).toEqual([S.charge, 1]);
    expect(t.reason(shock(o, wall))).toBeNull();
    expect([o.charge, have(t, S.charge), t.b.used[S.charge]]).toEqual(['', 0, 1]);
    expect(t.reason(shock(o, wall))).toBe('noCharge');
  });

  it('sweeps the ground of a full crowd straight out from the wall aimed at; from a corner both walls can be chosen', () => {
    const t = range();
    const rows = (dir: number, along: number, wall: number): number[] => S.rows.flatMap((n, r) => Array.from({ length: n }, (_, i) => wall + dir * (r + 1) + along * (i - (n - 1) / 2)));
    const w = t.world.state.map.width;
    const sorted = (list: number[]): number[] => [...list].sort((p, q) => p - q);
    expect(sorted(shockTiles(board(t), t.at(4, 1), t.at(4, 0)))).toEqual(sorted(rows(-w, 1, t.at(4, 0))));
    const o = gunner(t, 1, 1);
    expect(sorted(stepWalls(board(t), o))).toEqual(sorted([t.at(1, 0), t.at(0, 1)]));
    expect(sorted(shockTiles(board(t), t.at(1, 1), t.at(0, 1)))).toEqual(sorted(rows(-1, w, t.at(0, 1))));
  });
});

describe('the push', () => {
  it('moves a whole crowd as one, and everyone in it loses a little health, shell or not', () => {
    const t = range();
    const o = gunner(t, 4, 1);
    disarm(t);
    const spots: [number, number][] = [[4, -1], [3, -2], [4, -2], [5, -2], [2, -3], [3, -3], [4, -3], [5, -3], [6, -3]];
    const crowd = stageRaid(t, spots);
    crowd.forEach((m, i) => Object.assign(m, { def: i % 2 ? 'shelled' : 'shard', hp: 40 }));
    expect(shockCatch(board(t), t.at(4, 1), t.at(4, 0)).map((m) => m.id).sort()).toEqual(crowd.map((m) => m.id).sort());
    const events = t.step(shock(o, t.at(4, 0)));
    expect(crowd.map((m) => where(t, m))).toEqual(spots.map(([x, y]) => [x, y - S.push]));
    expect(crowd.map((m) => m.hp)).toEqual(crowd.map(() => 40 - S.damage));
    const [wave] = eventsOf(events, 'shock');
    expect(wave).toMatchObject({ otter: o.id, wall: t.at(4, 0), dx: 0, dy: -1 });
    expect(wave!.caught).toHaveLength(spots.length);
    expect(crowd.every((m) => m.role === 'walk' && m.place === '' && m.cost === 0)).toBe(true);
    expect(t.b.places).toEqual([]);
  });

  it('those it kills count for it', () => {
    const t = range();
    const o = gunner(t, 4, 1);
    stageRaid(t, [[4, -1], [4, -9]], S.damage);
    const events = t.step(shock(o, t.at(4, 0)));
    expect(eventsOf(events, 'monster.died').map((e) => e.weapon)).toEqual([S.weapon]);
    expect(t.b.records.at(-1)!.kills).toEqual({ [S.weapon]: 1 });
  });

  it('stops before a rock and before one that stands there; who cannot move keeps its place and strikes on after the stand', () => {
    const t = range({ land: B.land });
    const o = gunner(t, 4, 1);
    const [front, behind] = stageRaid(t, [[4, -1], [4, -2]]);
    const { width } = t.world.state.map;
    for (let y = -6; y < 0; y++) for (let x = 0; x < 9; x++) clearGround(t, t.at(x, y));
    t.sim.dropDerived(t.world);
    // Both at the wall: the one strikes, the other pushes.
    t.until(() => front!.role === 'strike' && behind!.role === 'push', t.seconds(5));
    // A third that is held right behind them.
    const third = { ...structuredClone(behind!), id: t.b.nextId++, y: behind!.y - 1, toY: behind!.y - 1, role: 'walk' as const, place: '', slot: -1, stunnedUntil: t.world.clock.tick + 1000, slowUntil: t.world.clock.tick + 1000 };
    t.b.monsters.push(third);
    t.sim.dropDerived(t.world);
    // It is on the third row itself and gets away; so it is put out of reach first.
    third.y -= 1;
    third.toY = third.y;
    t.sim.dropDerived(t.world);
    t.step(shock(o, t.at(4, 0)));
    expect([where(t, third), where(t, behind!), where(t, front!)]).toEqual([[4, -4], [4, -3], [4, -2]]);
    expect(front!.y * width + front!.x).toBe(t.at(4, -2));
    // Again, with nowhere to go: both stay where they are, and what they do begins after the stand.
    expect(behind!.stunnedUntil).toBe(t.world.clock.tick - 1 + STAND);
  });

  it('one that is walled in by others keeps its strike place', () => {
    const t = range();
    const o = gunner(t, 4, 1);
    const [front] = stageRaid(t, [[4, -1]]);
    t.until(() => front!.role === 'strike', t.seconds(5));
    // Somebody is held right behind it, and somebody behind that one, and so on past the last row.
    const held = [-2, -3, -4, -5].map((y) => ({ ...structuredClone(front!), id: t.b.nextId++, y: t.b.deck.y + y, toY: t.b.deck.y + y, role: 'walk' as const, place: '', stunnedUntil: t.world.clock.tick + 1000, slowUntil: t.world.clock.tick + 1000 }));
    t.b.monsters.push(...held);
    t.sim.dropDerived(t.world);
    const place = front!.place;
    const events = t.step(shock(o, t.at(4, 0)));
    expect(eventsOf(events, 'shock')[0]!.caught.every((c) => c.x === c.fromX && c.y === c.fromY)).toBe(true);
    expect([front!.role, front!.place, t.b.places.map((p) => p.striker)]).toEqual(['strike', place, [front!.id]]);
    const quiet = t.run(STAND - 1);
    expect(eventsOf(quiet, 'wall.struck')).toEqual([]);
    expect(eventsOf(t.run(t.seconds(2)), 'wall.struck').length).toBeGreaterThan(0);
  });

  it('leaves alone who is inside', () => {
    const t = range();
    const o = gunner(t, 4, 1);
    const [m] = stageRaid(t, [[4, -1]]);
    Object.assign(m!, { x: t.b.deck.x + 6, y: t.b.deck.y + 1, toX: t.b.deck.x + 6, toY: t.b.deck.y + 1, inside: true });
    t.sim.dropDerived(t.world);
    expect(shockCatch(board(t), t.at(4, 1), t.at(4, 0))).toEqual([]);
    const events = t.step(shock(o, t.at(4, 0)));
    expect(eventsOf(events, 'shock')[0]!.caught).toEqual([]);
  });

  it('works from the running machine as well', () => {
    const t = range({ fuel: { ...B.fuel, perHour: 1 } });
    give(t, { object: objectOf(t, 'heart').id }, B.fuel.item, 50);
    const o = gunner(t, 4, 1);
    const [m] = stageRaid(t, [[4, -2]]);
    rolling(t);
    t.step(shock(o, t.at(4, 0)));
    expect(m!.stunnedUntil).toBeGreaterThan(t.world.clock.tick);
  });
});

describe('the stand and the slow walk', () => {
  /** One monster far from everything, caught by a shock. */
  function caught(): { t: Bench; o: Otter; m: Monster; tick: number } {
    const t = range();
    const o = gunner(t, 4, 1);
    const [m] = stageRaid(t, [[4, -3]]);
    const { tick } = t.world.clock;
    t.step(shock(o, t.at(4, 0)));
    return { t, o, m: m!, tick };
  }

  it('it stands still for its time, then walks slower, then as before', () => {
    const { t, m, tick } = caught();
    expect([m.stunnedUntil, m.slowUntil]).toEqual([tick + STAND, tick + STAND + SLOW]);
    const there = where(t, m);
    t.run(STAND - 1);
    expect([where(t, m), m.cost]).toEqual([there, 0]);
    // The first steps after it.
    const speed = (from: number): number => {
      m.role = 'walk';
      Object.assign(m, { toX: m.x, toY: m.y - 1, cost: 10_000, progress: 0 });
      t.sim.dropDerived(t.world);
      t.run(from);
      return m.progress / from;
    };
    const slow = speed(10);
    expect(slow).toBeCloseTo(Math.round(m.pace * (1 - S.slowBy)), 6);
    t.run(SLOW);
    expect(speed(10)).toBeCloseTo(m.pace, 6);
  });

  it('a second shock does not add up: the later end counts', () => {
    const { t, o, m } = caught();
    t.run(10);
    o.charge = S.charge;
    change(t.b.made, S.charge, 1);
    // Back within reach.
    Object.assign(m, { y: t.b.deck.y - 2, toY: t.b.deck.y - 2 });
    t.sim.dropDerived(t.world);
    const { tick } = t.world.clock;
    t.step(shock(o, t.at(4, 0)));
    expect([m.stunnedUntil, m.slowUntil]).toEqual([tick + STAND, tick + STAND + SLOW]);
  });

  it('one that is held adds nothing to a crowd', () => {
    const t = range();
    disarm(t);
    const crowd = stageRaid(t, [[4, -1], [4, -2]]);
    t.until(() => crowd[0]!.role === 'strike' && crowd[1]!.role === 'push', t.seconds(5));
    crowd[1]!.stunnedUntil = crowd[1]!.slowUntil = t.world.clock.tick + 1000;
    const [blow] = eventsOf(t.run(t.seconds(2)), 'wall.struck');
    expect(blow!.crowd).toBe(1);
  });

  it('a saved game goes on the same way while they stand', () => {
    const { t } = caught();
    t.run(5);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < STAND + SLOW + 100; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('charges', () => {
  const kept = (t: Bench): number => amountOf(objectOf(t, 'gearRack').holds, S.charge);
  /** Charges in the rack, as if they had been brought. */
  const stockUp = (t: Bench, n: number): void => give(t, { object: objectOf(t, 'gearRack').id }, S.charge, n);

  it('come with the combat gear, as far as there are any, and go back with it', () => {
    const t = range();
    stockUp(t, 2);
    t.step(...t.b.otters.map((o): GameCommand => ({ type: 'otter.arm', otter: o.id, on: true })));
    t.until(() => t.b.otters.every((o) => o.outfit === 'gear'), t.seconds(60));
    expect([t.b.otters.filter((o) => o.charge === S.charge).length, kept(t), have(t, S.charge)]).toEqual([2, 0, 2]);
    t.step(...t.b.otters.map((o): GameCommand => ({ type: 'otter.arm', otter: o.id, on: false })));
    t.until(() => t.b.otters.every((o) => o.outfit === 'work'), t.seconds(60));
    expect([t.b.otters.every((o) => o.charge === ''), kept(t), have(t, S.charge)]).toEqual([true, 2, 2]);
  });

  it('stay with an otter that goes down in its gear', () => {
    const t = range();
    const o = gunner(t, 4, 1);
    stageRaid(t, [[4, -9]]);
    Object.assign(o, { hp: 0, down: true, armed: false, order: -1 });
    t.step();
    expect(have(t, S.charge)).toBe(1);
  });

  it('the rack takes so many for each set of gear, those in the launchers included, and nothing else', () => {
    const t = range();
    const place = { at: 'object' as const, id: objectOf(t, 'gearRack').id };
    const most = S.perGear * t.b.otters.length;
    expect([room(board(t), place, S.charge), room(board(t), place, 'steel')]).toEqual([most, 0]);
    stockUp(t, 1);
    gunner(t, 4, 1);
    expect(room(board(t), place, S.charge)).toBe(most - 2);
  });

  it('are hauled from the floor and the bench into the combat rack, not into any other and not out again', () => {
    const t = range();
    setAll(t, { hunger: 100, rest: 100 });
    putObject(t, 'materialRack', 6, 1);
    give(t, { tile: t.at(6, 3) }, S.charge, S.perGear * t.b.otters.length);
    t.until(() => kept(t) === S.perGear * t.b.otters.length, t.seconds(120));
    t.run(t.seconds(60));
    expect(kept(t)).toBe(S.perGear * t.b.otters.length);
  });

  it('are made at the workbench once they are found out and the player wants some', () => {
    const t = range();
    setAll(t, { hunger: 100, rest: 100 });
    putObject(t, 'workbench', 6, 1);
    // A full generator, or they burn what the bench is to have.
    give(t, { object: objectOf(t, 'heart').id }, B.fuel.item, 200);
    const { takes, needs } = B.objects.workbench!.device!.recipes![S.charge]!;
    for (const item of Object.keys(takes)) give(t, { tile: t.at(6, 3) }, item, 4 * takes[item]!);
    expect(t.b.targets[S.charge]!.amount).toBe(0);
    t.run(t.seconds(60));
    expect(have(t, S.charge)).toBe(0);
    t.b.research.done = [];
    expect([isOpen(board(t), S.charge), t.reason({ type: 'target.set', item: S.charge, amount: 1, noLimit: false })]).toEqual([false, 'needsResearch']);
    t.b.research.done = [needs!];
    t.step({ type: 'target.set', item: S.charge, amount: 1, noLimit: false });
    t.until(() => kept(t) === 1, t.seconds(300));
    expect(t.b.used.chemfuel).toBe(takes.chemfuel);
  });
});

describe('back for another charge', () => {
  const stockUp = (t: Bench, n: number): void => give(t, { object: objectOf(t, 'gearRack').id }, S.charge, n);
  const fetch = (o: Otter): GameCommand => ({ type: 'otter.charge', otter: o.id });

  it('is refused without gear, with a charge in hand, or without one in a rack', () => {
    const t = range();
    expect([t.reason({ type: 'otter.charge', otter: 9999 }), t.reason(fetch(t.b.otters[1]!))]).toEqual(['noOtter', 'notGeared']);
    const o = gunner(t, 4, 1);
    expect(t.reason(fetch(o))).toBe('hasCharge');
    change(t.b.used, S.charge, 1);
    o.charge = '';
    expect(t.reason(fetch(o))).toBe('noCharge');
  });

  it('it changes at the rack for the time of the gear and goes back to its step', () => {
    const t = range();
    const o = gunner(t, 4, 1, false);
    o.order = -1;
    stageRaid(t, [[4, -20]]);
    t.b.monsters[0]!.wake = t.world.clock.tick + 1e6;
    t.step({ type: 'lever.set', down: true });
    // It takes the step it likes best; the others have their gear before the one charge is there.
    const steps = t.b.objects.filter((x) => B.objects[x.def]!.firingStep).map((x) => x.tile);
    const tile = (): number => o.y * t.world.state.map.width + o.x;
    t.until(() => steps.includes(tile()) && o.cost === 0 && t.b.otters.every((x) => x.outfit === 'gear'), t.seconds(40));
    const from = tile();
    t.run(t.seconds(2));
    expect(tile()).toBe(from);
    stockUp(t, 1);
    t.step(fetch(o));
    t.until(() => o.swapping > 0, t.seconds(20));
    const began = t.world.clock.tick;
    t.until(() => o.charge !== '', t.seconds(20));
    expect(t.world.clock.tick - began).toBeGreaterThanOrEqual(t.seconds(B.otter.swapSeconds) - 2);
    expect([o.charge, o.outfit]).toEqual([S.charge, 'gear']);
    t.until(() => tile() === from && o.cost === 0, t.seconds(20));
    expect(o.refill).toBe(-1);
  });

  it('an order of the player ends it', () => {
    const t = range();
    const o = gunner(t, 4, 1, false);
    stockUp(t, 1);
    t.step(fetch(o));
    t.run(5);
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(6, 5) });
    t.until(() => o.x === t.b.deck.x + 6 && o.y === t.b.deck.y + 5, t.seconds(20));
    expect([o.refill, o.charge]).toEqual([-1, '']);
  });
});
