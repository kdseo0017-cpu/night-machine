/** Raising walls by drawing over them (docs/DECISIONS.md, 2026-12-24, addenda 22, 24, 29; docs/orders/build-3-stage-3.md, 2.2). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import type { GameCommand } from '../types';
import { readBattle, type Board } from './battle';
import { checkBattle } from './invariants';
import { shareOf, wreckPrice } from './jobs';
import { buildProblem } from './placement';
import { raisePrice, raiseSeconds } from './raise';
import { arm, bench, disarm, eventsOf, give, have, HOUSE, NO_RACKS, putBuilding, putObject, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
const base = (t: Bench, tile: number) => t.world.state.map.base[String(tile)];
const mount = (t: Bench, tile: number) => t.world.state.map.mount[String(tile)];
const draw = (def: string, tile: number, more = false): GameCommand => ({ type: 'build.place', def, tile, turned: false, more });
const done = (t: Bench): boolean => t.b.jobs.length === 0;

/** Without racks and machines, a wall wherever a test wants one, and goods on the floor. */
function site(goods: Record<string, number> = { stone: 25, steel: 50 }): Bench {
  const t = bench(1, NO_RACKS);
  let x = 2;
  for (const item of Object.keys(goods)) {
    for (let left = goods[item]!; left > 0; left -= 25) give(t, { tile: t.at(x++, 6) }, item, Math.min(25, left));
  }
  return t;
}

/** Another building on a tile, as if it had always stood there. */
function stands(t: Bench, tile: number, def: string, wrecked = false): void {
  t.world.state.map.base[String(tile)] = { def, wrecked, door: battleConfig.buildings[def]!.door ? { open: false, locked: false } : null };
  t.world.state.map.rev++;
  t.sim.dropDerived(t.world);
}

describe('drawing a better wall over a standing one', () => {
  it('costs the difference, gives nothing back, and the old wall holds until the new one is there', () => {
    for (const def of ['boundWall', 'concreteWall']) {
      const t = site();
      const wall = t.at(3, 0);
      const price = raisePrice(B, 'wall', def);
      const had = { stone: have(t, 'stone'), steel: have(t, 'steel') };
      t.step(draw(def, wall));
      expect(t.b.jobs.map((j) => [j.kind, j.layer, j.tile, j.def, j.cost, j.needed])).toEqual([['build', 'base', wall, def, price, t.seconds(raiseSeconds(B, 'wall', def))]]);
      const events = t.until(() => {
        if (!done(t)) expect(base(t, wall)).toEqual({ def: 'wall', wrecked: false, door: null });
        return done(t);
      }, t.seconds(200));
      expect(base(t, wall)).toEqual({ def, wrecked: false, door: null });
      expect(eventsOf(events, 'wall.raised').map((e) => [e.tile, e.from, e.def])).toEqual([[wall, 'wall', def]]);
      expect([have(t, 'stone'), have(t, 'steel')]).toEqual([had.stone - (price.stone ?? 0), had.steel - (price.steel ?? 0)]);
    }
  });

  it('keeps the turret on it, standing or fallen, and the gun goes on', () => {
    const t = site();
    const corner = t.at(8, 0);
    t.step(draw('boundWall', corner));
    t.until(() => done(t), t.seconds(200));
    expect([base(t, corner)!.def, mount(t, corner)]).toEqual(['boundWall', { def: 'turret', wrecked: false, door: null }]);
    // A fallen one lies on the wall as before.
    const u = site({ steel: 25 });
    u.step({ type: 'rebuild.set', on: false });
    mount(u, u.at(0, 0))!.wrecked = true;
    arm(u);
    u.step(draw('boundWall', u.at(0, 0)));
    u.until(() => done(u), u.seconds(200));
    expect([base(u, u.at(0, 0))!.def, mount(u, u.at(0, 0))!.wrecked]).toEqual(['boundWall', true]);
  });

  it('leaves a door a door, with its lock', () => {
    const t = site();
    const door = t.at(3, 0);
    stands(t, door, 'door');
    t.step({ type: 'door.lock', tile: door, locked: true });
    t.step(draw('concreteWall', door));
    expect(t.b.jobs[0]).toMatchObject({ def: 'concreteDoor', cost: raisePrice(B, 'door', 'concreteDoor') });
    t.until(() => done(t), t.seconds(200));
    expect(base(t, door)).toEqual({ def: 'concreteDoor', wrecked: false, door: { open: false, locked: true } });
  });

  it('a door cut into a wall is of the better step of the two, and not under a turret', () => {
    const t = site();
    const wall = t.at(3, 0);
    stands(t, wall, 'concreteWall');
    t.step(draw('door', wall));
    expect(t.b.jobs[0]).toMatchObject({ def: 'concreteDoor', cost: B.walls.door });
    t.until(() => done(t), t.seconds(200));
    expect(base(t, wall)).toEqual({ def: 'concreteDoor', wrecked: false, door: { open: false, locked: false } });
    for (const def of ['door', 'concreteDoor']) expect(t.reason(draw(def, t.at(8, 0)))).toBe('stands:turret');
  });

  it('does nothing where the wall is as good already, or where the same is planned', () => {
    const t = site();
    const wall = t.at(3, 0);
    stands(t, wall, 'boundWall');
    for (const def of ['wall', 'boundWall']) expect(t.reason(draw(def, wall))).toBe('noBetter');
    expect(t.reason(draw('wall', t.at(8, 0)))).toBe('noBetter');
    t.step(draw('concreteWall', wall));
    expect(t.reason(draw('concreteWall', wall))).toBe('unchanged');
    expect(t.b.jobs).toHaveLength(1);
  });

  it('takes the place of another plan for the wall, and undo gives that back [director 2026-12-25]', () => {
    const t = site();
    const wall = t.at(3, 0);
    const plans = (): string[] => t.b.jobs.filter((j) => j.tile === wall).map((j) => j.def);
    t.step(draw('boundWall', wall));
    t.step(draw('concreteWall', wall));
    expect(plans()).toEqual(['concreteWall']);
    expect(t.b.jobs[0]!.cost).toEqual(raisePrice(B, 'wall', 'concreteWall'));
    t.step({ type: 'order.undo' });
    expect(plans()).toEqual(['boundWall']);
    // The wall that stands is no plan: drawing it changes nothing.
    expect(t.reason(draw('wall', wall))).toBe('noBetter');
    expect(plans()).toEqual(['boundWall']);
    // A door is raised by a stroke of walls, and that is the same plan as the better door.
    const door = t.at(5, 0);
    stands(t, door, 'door');
    t.step(draw('boundWall', door));
    expect([t.reason(draw('boundDoor', door)), t.reason(draw('boundWall', door))]).toEqual(['unchanged', 'unchanged']);
  });

  it('leaves a plan for the turret on it, and one for a rig that hangs on it', () => {
    const t = site();
    const wall = t.at(3, 0);
    t.step(draw('turret', wall));
    t.step(draw('boundWall', wall));
    expect(t.b.jobs.filter((j) => j.tile === wall).map((j) => j.def)).toEqual(['turret', 'boundWall']);
    const hung = [...Array(B.deck.size).keys()].flatMap((i) => [t.at(i, 0), t.at(i, B.deck.size - 1), t.at(0, i), t.at(B.deck.size - 1, i)]).find((x) => buildProblem(board(t), 'rig', x, false) === null)!;
    t.step(draw('rig', hung));
    expect(t.reason(draw('boundWall', hung))).toBe('occupied');
    expect(t.b.jobs.some((j) => j.def === 'rig')).toBe(true);
  });

  it('asks for the research of what is drawn', () => {
    const t = site();
    const wall = t.at(3, 0);
    t.b.research.done = [];
    expect(buildProblem(board(t), 'concreteWall', wall, false)).toBe('needsResearch');
    expect(buildProblem(board(t), 'concreteDoor', wall, false)).toBe('needsResearch');
    expect(buildProblem(board(t), 'boundWall', wall, false)).toBeNull();
  });

  it('works for inner walls, and calling it off gives everything back', () => {
    const t = site();
    const wall = t.at(6, 3);
    putBuilding(t, 'wall', 6, 3);
    const had = [have(t, 'stone'), have(t, 'steel')];
    t.step(draw('concreteWall', wall));
    t.until(() => t.b.jobs[0]!.done > 0, t.seconds(200));
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    expect([base(t, wall)!.def, t.b.jobs, have(t, 'stone'), have(t, 'steel')]).toEqual(['wall', [], ...had]);
    t.step(draw('concreteWall', wall));
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
  });

  it('a stroke along a side: a turret, a door, a dent, a better wall and a wreck, each by its rule', () => {
    const t = site({ steel: 100, stone: 25 });
    t.step({ type: 'rebuild.set', on: false });
    const at = (x: number): number => t.at(x, 0);
    stands(t, at(2), 'door');
    stands(t, at(4), 'concreteWall');
    t.b.damage[String(at(3))] = 200;
    t.step({ type: 'debug.wreck', tile: at(5) });
    const said = [0, 1, 2, 3, 4, 5, 6].map((x) => t.reason(draw('boundWall', at(x), x > 0)));
    expect(said).toEqual([null, null, null, null, 'noBetter', 'wreckFirst', null]);
    t.until(() => done(t), t.seconds(600));
    expect([0, 1, 2, 3, 4, 5, 6].map((x) => base(t, at(x))!.def)).toEqual(['boundWall', 'boundWall', 'boundDoor', 'boundWall', 'concreteWall', 'wall', 'boundWall']);
    expect([t.b.damage, mount(t, at(0))!.wrecked]).toEqual([{}, false]);
  });
});

describe('a raise and what else goes on at the tile', () => {
  it('dents are repaired while it waits for its goods', () => {
    const t = site({});
    const wall = t.at(3, 0);
    t.b.damage[String(wall)] = 100;
    t.step(draw('boundWall', wall));
    t.until(() => t.b.damage[String(wall)] === undefined, t.seconds(200));
    expect(t.b.jobs.map((j) => [j.kind, j.def])).toEqual([['build', 'boundWall']]);
  });

  it('comes out whole, and the repair ends with it at no cost', () => {
    const t = site();
    const wall = t.at(3, 0);
    // Only one builds, and it is told to raise the wall first.
    const o = t.b.otters[0]!;
    for (const x of t.b.otters) x.marks.construction = x === o ? 'first' : 'never';
    t.b.damage[String(wall)] = B.structures.wall!.hp - 1;
    t.step(draw('boundWall', wall));
    const raise = t.b.jobs.find((j) => j.kind === 'build')!;
    const price = { ...raise.cost };
    raise.got = { ...price };
    for (const item of Object.keys(price)) t.b.made[item] = (t.b.made[item] ?? 0) + price[item]!;
    raise.done = raise.needed - 1;
    const steel = have(t, 'steel');
    t.step({ type: 'otter.do', otter: o.id, tile: wall });
    t.until(() => base(t, wall)!.def === 'boundWall', t.seconds(100));
    expect([t.b.damage, t.b.jobs, have(t, 'steel')]).toEqual([{}, [], steel - price.steel!]);
  });

  it('a wall that only becomes a door of its step keeps its damage and is repaired: no shorter way to a whole one', () => {
    for (const s of B.walls.steps) {
      const t = site();
      t.b.research.done = B.walls.steps.flatMap((x) => (x.needs === '' ? [] : [x.needs]));
      const wall = t.at(3, 0);
      base(t, wall)!.def = s.wall;
      t.world.state.map.rev++;
      t.step(draw(s.door, wall));
      const swap = t.b.jobs.find((j) => j.kind === 'build')!;
      t.until(() => swap.done > swap.needed * 0.9, t.seconds(200));
      t.b.damage[String(wall)] = s.hp - 1;
      t.until(() => base(t, wall)!.def === s.door, t.seconds(100));
      expect(t.b.damage[String(wall)]).toBeGreaterThan(s.hp / 2);
      t.until(() => done(t), t.seconds(200));
      expect([base(t, wall)!.def, t.b.damage]).toEqual([s.door, {}]);
    }
  });

  it('a turret may be ordered onto a wall that is to be raised, and the other way round', () => {
    for (const first of ['turret', 'boundWall']) {
      const t = site({ steel: 25, turret: 1 });
      const wall = t.at(3, 0);
      t.step(draw(first, wall));
      t.step(draw(first === 'turret' ? 'boundWall' : 'turret', wall));
      expect(t.b.jobs.map((j) => j.layer).sort()).toEqual(['base', 'mount']);
      t.until(() => done(t), t.seconds(300));
      expect([base(t, wall)!.def, mount(t, wall)?.def]).toEqual(['boundWall', 'turret']);
    }
    // But no turret onto what becomes a door, and no door where a turret is to stand.
    const t = site({ steel: 25, turret: 1 });
    t.step(draw('door', t.at(3, 0)), draw('turret', t.at(5, 0)));
    expect([t.reason(draw('turret', t.at(3, 0))), t.reason(draw('door', t.at(5, 0)))]).toEqual(['noMountBase', 'occupied']);
  });

  it.each(['before the goods come', 'with goods aboard', 'in the middle of the work'])('a turret is moved away while its wall is raised, %s, and both get done', (when) => {
    const t = site({ stone: 25, steel: 50 });
    const [from, to] = [t.at(8, 0), t.at(4, 0)];
    t.step(draw('concreteWall', from));
    const raise = t.b.jobs[0]!;
    const sum = (): number => Object.values(raise.got).reduce((n, x) => n + x, 0);
    if (when !== 'before the goods come') t.until(() => sum() > 0, t.seconds(200));
    if (when === 'in the middle of the work') t.until(() => raise.done > raise.needed / 3, t.seconds(200));
    expect([sum() > 0, raise.done > 0, done(t)]).toEqual([when !== 'before the goods come', when === 'in the middle of the work', false]);
    const [got, worked] = [{ ...raise.got }, raise.done];
    t.step({ type: 'mount.move', from, to });
    // What is aboard and what is done stays.
    expect([t.b.jobs.map((j) => j.kind), raise.done >= worked, Object.keys(got).every((k) => raise.got[k]! >= got[k]!)]).toEqual([['build', 'move'], true, true]);
    t.until(() => {
      expect(checkBattle(t.world, t.config)).toEqual([]);
      return done(t);
    }, t.seconds(400));
    expect([base(t, from)!.def, mount(t, from), base(t, to)!.def, mount(t, to)!.def]).toEqual(['concreteWall', undefined, 'wall', 'turret']);
  });

  it('a wall is raised as well while the turret on it is to go, and one that is mended does not hold its turret', () => {
    const t = site();
    const [a, b, c] = [t.at(8, 0), t.at(0, 0), t.at(4, 0)];
    putBuilding(t, 'turret', 4, 0);
    t.step({ type: 'demolish.order', tile: a }, draw('boundWall', a));
    t.b.damage[String(c)] = 20;
    t.until(() => t.b.jobs.some((j) => j.kind === 'repair' && j.tile === c), t.seconds(5));
    expect(mount(t, b)!.def).toBe('turret');
    t.step({ type: 'demolish.order', tile: c });
    t.until(() => done(t), t.seconds(400));
    expect([base(t, a)!.def, mount(t, a), base(t, c)!.def, mount(t, c), t.b.damage[String(c)] ?? 0]).toEqual(['boundWall', undefined, 'wall', undefined, 0]);
  });

  it('a repair may be ordered of the wall alone, or of the turret alone', () => {
    const t = site();
    const tile = t.at(8, 0);
    t.step({ type: 'rebuild.set', on: false }, { type: 'debug.wreck', tile });
    t.until(() => false === (mount(t, tile)?.wrecked ?? true) || base(t, tile)!.wrecked, t.seconds(5));
    const kinds = (): string[] => t.b.jobs.map((j) => j.layer).sort();
    expect([base(t, tile)!.wrecked, mount(t, tile)!.wrecked, kinds()]).toEqual([true, true, []]);
    t.step({ type: 'repair.order', tile, part: 'base' });
    expect(kinds()).toEqual(['base']);
    t.step({ type: 'repair.order', tile, part: 'mount' });
    expect(kinds()).toEqual(['base', 'mount']);
    // A turret needs its wall: with nothing on order for that, both are.
    t.step({ type: 'job.cancel', job: t.b.jobs.find((j) => j.layer === 'base')!.id });
    expect(kinds()).toEqual([]);
    t.step({ type: 'repair.order', tile, part: 'mount' });
    expect(kinds()).toEqual(['base', 'mount']);
    expect(t.reason({ type: 'repair.order', tile: t.at(0, 0), part: 'mount' })).toBe('notDamaged');
  });

  it('a turret comes off a wall that is to be raised', () => {
    const t = site({});
    const corner = t.at(8, 0);
    t.step(draw('boundWall', corner));
    t.step({ type: 'demolish.order', tile: corner });
    t.until(() => mount(t, corner) === undefined, t.seconds(200));
    expect(t.b.jobs.map((j) => j.def)).toEqual(['boundWall']);
  });
});

describe('a raid in the middle of it', () => {
  /** A wall half raised with all its goods there, and a raid before it. */
  function halfway(): { t: Bench; wall: number } {
    const t = site();
    const wall = t.at(3, 0);
    t.step(draw('concreteWall', wall));
    t.until(() => t.b.jobs[0]!.done > t.b.jobs[0]!.needed / 2, t.seconds(200));
    return { t, wall };
  }

  it('stops the work and keeps it, and it goes on afterwards', () => {
    const { t, wall } = halfway();
    const before = { done: t.b.jobs[0]!.done, got: { ...t.b.jobs[0]!.got } };
    disarm(t);
    const [m] = stageRaid(t, [[3, -20]]);
    m!.wake = t.world.clock.tick + 1e6;
    t.run(t.seconds(5));
    expect(t.b.jobs[0]).toMatchObject(before);
    t.b.monsters.length = 0;
    t.sim.dropDerived(t.world);
    t.until(() => done(t), t.seconds(200));
    expect(base(t, wall)!.def).toBe('concreteWall');
  });

  it('the wall falls at the health of the old step, the plan is off, and its goods lie on the ground', () => {
    const { t, wall } = halfway();
    const price = raisePrice(B, 'wall', 'concreteWall');
    disarm(t);
    const had = [have(t, 'stone'), have(t, 'steel')];
    stageRaid(t, [[3, -1]]);
    for (const o of t.b.otters) o.marks.construction = 'never';
    t.b.damage[String(wall)] = B.structures.wall!.hp - 1;
    const events = t.until(() => base(t, wall)!.wrecked, t.seconds(20));
    expect(eventsOf(events, 'structure.wrecked').map((e) => e.tile)).toEqual([wall]);
    expect([base(t, wall)!.def, t.b.jobs.filter((j) => j.kind === 'build')]).toEqual(['wall', []]);
    expect([have(t, 'stone'), have(t, 'steel')]).toEqual(had);
    const loose = Object.values(t.b.stock).reduce((sum, goods) => sum + (goods.steel ?? 0), 0);
    expect(loose).toBeGreaterThanOrEqual(price.steel!);
  });

  it('a saved game goes on the same way', () => {
    const { t } = halfway();
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < t.seconds(30); i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('fallen walls of a better step', () => {
  it('concrete is raised again for its own price and time, also by who has not found it out', () => {
    const t = site();
    const [concrete, bound] = [t.at(3, 0), t.at(5, 0)];
    stands(t, concrete, 'concreteWall');
    stands(t, bound, 'boundWall');
    t.step({ type: 'debug.wreck', tile: concrete }, { type: 'debug.wreck', tile: bound });
    t.step();
    const { mend } = B.walls.steps[2]!;
    const job = (tile: number) => t.b.jobs.find((j) => j.tile === tile)!;
    expect([job(concrete).cost, job(concrete).needed]).toEqual([mend!.cost, t.seconds(mend!.seconds)]);
    expect(job(bound).cost).toEqual(shareOf(B.structures.boundWall!.cost, B.work.wreckRepairShare, true));
    t.until(() => done(t), t.seconds(200));
    expect([base(t, concrete), base(t, bound)]).toEqual([{ def: 'concreteWall', wrecked: false, door: null }, { def: 'boundWall', wrecked: false, door: null }]);
    const u = site();
    stands(u, concrete, 'concreteWall', true);
    u.b.research.done = [];
    expect(buildProblem(board(u), 'concreteWall', concrete, false)).toBeNull();
    expect(wreckPrice(board(u), 'concreteWall')).toEqual(mend!.cost);
  });

  it('the wreck of a lower step has to be raised or cleared first; one of a better step makes room for any wall, for a quarter back', () => {
    const t = site();
    t.step({ type: 'rebuild.set', on: false });
    const [low, high] = [t.at(3, 0), t.at(5, 0)];
    stands(t, high, 'concreteWall');
    t.step({ type: 'debug.wreck', tile: low }, { type: 'debug.wreck', tile: high });
    expect([t.reason(draw('boundWall', low)), t.reason(draw('concreteDoor', low))]).toEqual(['wreckFirst', 'wreckFirst']);
    const had = [have(t, 'stone'), have(t, 'steel')];
    t.step(draw('wall', high));
    expect(t.b.jobs[0]!.cost).toEqual(B.structures.wall!.cost);
    t.until(() => done(t), t.seconds(200));
    // Its stone is gone, as with a standing one.
    const back = shareOf({ steel: B.structures.concreteWall!.cost.steel! }, B.work.rubbleRefund, false);
    expect([base(t, high)!.def, have(t, 'stone'), have(t, 'steel')]).toEqual(['wall', had[0]! - B.structures.wall!.cost.stone!, had[1]! + back.steel!]);
  });

  it('an intact wall gives back all its steel and no stone', () => {
    const t = site();
    putBuilding(t, 'concreteDoor', 6, 3);
    const had = [have(t, 'stone'), have(t, 'steel')];
    t.step({ type: 'demolish.order', tile: t.at(6, 3) });
    t.until(() => done(t), t.seconds(200));
    expect([have(t, 'stone'), have(t, 'steel')]).toEqual([had[0], had[1]! + B.structures.concreteDoor!.cost.steel!]);
  });
});

describe('monsters and better walls', () => {
  it('a wall takes the damage of its step', () => {
    const t = bench(1, { ...NO_RACKS, start: { ...HOUSE, objects: HOUSE.objects.filter((o) => ['heart', 'gearRack', 'rig'].includes(o.def)), turrets: [], goods: {} } });
    const wall = t.at(3, 0);
    stands(t, wall, 'boundWall');
    stageRaid(t, [[3, -1]]);
    for (const o of t.b.otters) o.marks.construction = 'never';
    t.b.damage[String(wall)] = B.structures.wall!.hp + 1;
    t.run(t.seconds(5));
    expect(base(t, wall)!.wrecked).toBe(false);
    t.b.damage[String(wall)] = B.structures.boundWall!.hp - 1;
    t.until(() => base(t, wall)!.wrecked, t.seconds(10));
    expect(base(t, wall)!.def).toBe('boundWall');
  });
});

describe('raising and what hangs on the hull', () => {
  it('a wall behind a rig is raised with the rig in its place, and becomes no door', () => {
    const t = site();
    const tile = t.at(8, 4);
    const hung = putObject(t, 'rig', 8, 4);
    expect([base(t, tile)!.def, t.reason(draw('door', tile)), t.reason(draw('boundDoor', tile))]).toEqual(['wall', 'occupied', 'occupied']);
    t.step(draw('boundWall', tile));
    t.until(() => done(t), t.seconds(300));
    expect([base(t, tile)!.def, t.b.objects.find((o) => o.id === hung)?.tile]).toEqual(['boundWall', tile]);
  });
});
