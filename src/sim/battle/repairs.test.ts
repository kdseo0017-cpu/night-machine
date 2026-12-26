/** Repairs that nobody has to order [director 2026-12-23] (docs/design/work-goods-building.md, 7). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { lacking, materials, total } from './goods';
import { rankOfJob } from './jobs';
import { readBattle } from './battle';
import { NO_RACKS, arm, bench, give, putBuilding, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;

const base = (t: Bench, tile: number) => t.world.state.map.base[String(tile)]!;
const mount = (t: Bench, tile: number) => t.world.state.map.mount[String(tile)];

/** Goods for everything that is broken in a test. */
function goods(t: Bench): void {
  give(t, { tile: t.at(2, 6) }, 'stone', 20);
  give(t, { tile: t.at(3, 6) }, 'steel', 20);
}

describe('repair by itself', () => {
  it('wrecks and dents are repaired without a word, at the price of an order', () => {
    const t = bench(1, NO_RACKS);
    goods(t);
    const [wall, dent] = [t.at(0, 0), t.at(4, 0)];
    t.b.damage[String(dent)] = 100;
    t.step({ type: 'debug.wreck', tile: wall });
    t.step();
    const price = (def: string, item: string): number => Math.ceil((materials(B, B.structures[def]!.cost)[item] ?? 0) * B.work.wreckRepairShare);
    expect(t.b.jobs.map((j) => [j.kind, j.layer, j.tile, j.cost])).toEqual(
      expect.arrayContaining([
        ['repair', 'base', wall, { stone: price('wall', 'stone') }],
        ['repair', 'mount', wall, { steel: price('turret', 'steel') }],
        ['repair', 'base', dent, {}],
      ]),
    );
    t.until(() => t.b.jobs.length === 0, t.seconds(200));
    expect([base(t, wall).wrecked, mount(t, wall)!.wrecked, t.b.damage]).toEqual([false, false, {}]);
  });

  it('a base without steel can still close itself: a door waits for what it lacks, walls go on, and a wall may take its place', () => {
    const t = bench(1, NO_RACKS);
    const [door, wall] = [t.at(3, 0), t.at(5, 0)];
    t.world.state.map.base[String(door)] = { def: 'door', wrecked: false, door: { open: false, locked: false } };
    t.world.state.map.rev++;
    expect(B.structures.wall!.cost.steel).toBeUndefined();
    give(t, { tile: t.at(2, 6) }, 'stone', 25);
    expect(total(t.b, 'steel')).toBe(0);
    t.step({ type: 'debug.wreck', tile: door }, { type: 'debug.wreck', tile: wall });
    t.until(() => !base(t, wall).wrecked, t.seconds(200));
    t.run(t.seconds(60));
    const g = readBattle(t.sim, t.world)!;
    const waits = t.b.jobs.find((j) => j.tile === door && j.layer === 'base')!;
    expect([base(t, door).wrecked, lacking(g, waits)]).toEqual([true, ['steel']]);
    t.step({ type: 'build.place', def: 'wall', tile: door, turned: false });
    t.until(() => base(t, door)?.def === 'wall' && !base(t, door).wrecked, t.seconds(200));
  });

  it('comes before new building: outer walls, turrets, the rest', () => {
    const t = bench(1, NO_RACKS);
    const inner = t.at(1, 3);
    t.world.state.map.base[String(inner)] = { def: 'wall', wrecked: false, door: null };
    t.world.state.map.rev++;
    t.b.damage[String(inner)] = 100;
    t.step({ type: 'build.place', def: 'wall', tile: t.at(5, 6), turned: false }, { type: 'debug.wreck', tile: t.at(0, 0) });
    t.step();
    const g = readBattle(t.sim, t.world)!;
    const order = [...t.b.jobs].sort((p, q) => rankOfJob(g, p) - rankOfJob(g, q)).map((j) => `${j.kind} ${j.layer} ${j.tile}`);
    expect(order).toEqual([`repair base ${t.at(0, 0)}`, `repair mount ${t.at(0, 0)}`, `repair base ${inner}`, `build base ${t.at(5, 6)}`]);
    // The plan waits until somebody is at every wall; a turret waits for its wall.
    goods(t);
    t.until(() => t.b.jobs.some((j) => j.kind === 'build' && j.done > 0), t.seconds(300));
    expect(t.b.jobs.filter((j) => j.kind === 'repair' && j.layer === 'base' && j.otter < 0)).toEqual([]);
  });

  it('with the switch off only dents are repaired; turning it off calls off what nobody has begun', () => {
    const t = bench(1, NO_RACKS);
    const [wreck, dent] = [t.at(5, 0), t.at(3, 0)];
    t.step({ type: 'debug.wreck', tile: wreck });
    t.step();
    expect(t.b.jobs).toHaveLength(1);
    t.b.damage[String(dent)] = 50;
    t.step({ type: 'rebuild.set', on: false });
    expect(t.b.jobs.map((j) => j.tile)).toEqual([dent]);
    expect(t.reason({ type: 'rebuild.set', on: false })).toBe('unchanged');
    goods(t);
    t.until(() => t.b.jobs.length === 0, t.seconds(100));
    t.run(t.seconds(5));
    expect(base(t, wreck).wrecked).toBe(true);
    // An order still raises it, and so does the switch.
    t.step({ type: 'repair.order', tile: wreck });
    expect(t.b.jobs).toHaveLength(1);
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id }, { type: 'rebuild.set', on: true });
    t.until(() => !base(t, wreck).wrecked, t.seconds(100));
  });

  it('what the player calls off stays off until it is ordered', () => {
    const t = bench(1, NO_RACKS);
    const wreck = t.at(5, 0);
    t.step({ type: 'debug.wreck', tile: wreck });
    t.step();
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    t.run(t.seconds(2));
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'repair.order', tile: wreck });
    goods(t);
    t.until(() => !base(t, wreck).wrecked, t.seconds(100));
    t.step();
    expect(t.b.spared).toEqual([]);
  });

  it('calling off a fallen wall frees what lies ready for its turret', () => {
    const t = bench(1, NO_RACKS);
    const tile = t.at(0, 0);
    if (!t.world.state.map.mount[String(tile)]) putBuilding(t, 'turret', 0, 0);
    t.step({ type: 'debug.wreck', tile });
    const steel = total(t.b, 'steel');
    t.step();
    const [wall, turret] = [t.b.jobs.find((j) => j.layer === 'base')!, t.b.jobs.find((j) => j.layer === 'mount')!];
    turret.got = { ...turret.cost };
    for (const [item, n] of Object.entries(turret.cost)) t.b.made[item] = (t.b.made[item] ?? 0) + n;
    t.step({ type: 'job.cancel', job: wall.id });
    expect(t.b.jobs).toEqual([]);
    expect(Object.values(t.b.stock).reduce((n, x) => n + (x.steel ?? 0), 0)).toBeGreaterThanOrEqual(turret.cost.steel ?? 0);
    expect(total(t.b, 'steel')).toBe(steel + (turret.cost.steel ?? 0));
    t.run(t.seconds(2));
    expect(t.b.jobs).toEqual([]);
    // An order brings both back.
    t.step({ type: 'repair.order', tile });
    expect(t.b.jobs.map((j) => j.layer).sort()).toEqual(['base', 'mount']);
  });

  it('calling one repair off leaves the rest of its tile alone, and is forgotten once that part is whole', () => {
    const t = bench(1, NO_RACKS);
    goods(t);
    const corner = t.at(0, 0);
    const repair = (layer: string) => t.b.jobs.find((j) => j.kind === 'repair' && j.layer === layer && j.tile === corner);
    t.step({ type: 'debug.wreck', tile: corner });
    t.step();
    t.step({ type: 'job.cancel', job: repair('mount')!.id });
    t.until(() => !base(t, corner).wrecked, t.seconds(200));
    t.run(t.seconds(2));
    expect([mount(t, corner)!.wrecked, t.b.jobs]).toEqual([true, []]);
    // The wall under it is still looked after: dented, and fallen.
    t.b.damage[String(corner)] = 100;
    t.step();
    expect(repair('base')?.needed).toBe(0);
    t.until(() => t.b.damage[String(corner)] === undefined, t.seconds(100));
    t.step({ type: 'debug.wreck', tile: corner });
    t.step();
    expect([repair('base') !== undefined, repair('mount')]).toEqual([true, undefined]);
    // Ordered and raised, the turret is looked after again.
    t.until(() => !base(t, corner).wrecked, t.seconds(200));
    t.step({ type: 'repair.order', tile: corner });
    t.until(() => !mount(t, corner)!.wrecked, t.seconds(200));
    t.step({ type: 'debug.wreck', tile: corner });
    t.step();
    expect(repair('mount')).toBeDefined();
  });

  it('a wall whose dents were left alone is raised when it falls', () => {
    const t = bench(1, NO_RACKS);
    const wall = t.at(4, 0);
    t.b.damage[String(wall)] = 100;
    t.step();
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    t.run(t.seconds(2));
    expect(t.b.jobs).toEqual([]);
    t.step({ type: 'debug.wreck', tile: wall });
    t.step();
    expect(t.b.jobs.map((j) => [j.kind, j.tile])).toEqual([['repair', wall]]);
  });

  it('a turret is not raised for a door that is planned on its fallen wall', () => {
    const t = bench(1, NO_RACKS);
    const corner = t.at(4, 0);
    t.world.state.map.mount[String(corner)] = { def: 'turret', wrecked: false, door: null };
    arm(t);
    t.world.state.map.rev++;
    t.step();
    t.step({ type: 'rebuild.set', on: false }, { type: 'debug.wreck', tile: corner });
    t.step({ type: 'build.place', def: 'door', tile: corner, turned: false });
    t.reason({ type: 'repair.order', tile: corner });
    t.step({ type: 'rebuild.set', on: true });
    t.step();
    expect(t.b.jobs.map((j) => [j.kind, j.layer])).toEqual([['build', 'base']]);
  });

  it('in a raid with the lever up as well, and never with the lever down', () => {
    const t = bench(1, NO_RACKS);
    goods(t);
    const wall = t.at(4, 0);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    t.step({ type: 'debug.wreck', tile: wall });
    t.run(t.seconds(5));
    expect([t.b.jobs, base(t, wall).wrecked]).toEqual([[], true]);
    t.step({ type: 'lever.set', down: false });
    t.until(() => !base(t, wall).wrecked, t.seconds(200));
    expect(t.b.raid).not.toBeNull();
  });
});
