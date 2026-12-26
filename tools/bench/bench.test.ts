/** The tools that measure: the base of the arena is a base of the game, and a record is played as it was. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../src/config';
import { Recorder, hashWorld, loadWorld, saveWorld } from '../../src/core';
import { createGameSim } from '../../src/sim';
import { readBattle } from '../../src/sim/battle/battle';
import { checkBattle } from '../../src/sim/battle/invariants';
import type { GameCommand } from '../../src/sim/types';
import { battleBot } from '../bots/battlebots';
import { PLAIN, SIDES, layoutFrom, layoutOf, layoutProblem, onSteps, raidSide, ringOf, spotsFor, stage, steelOf, worth, type Setup } from './layout';
import { readValue, rowsOf } from './plan';
import { PRESETS } from './presets';
import { playRaid } from './raid';
import { HERE, playRecord, savesOf, triesFrom, type RecordLog } from './rules';
import { apart, range90 } from './stats';

const { battle } = battleConfig;
const { size } = battle.deck;
const call: GameCommand = { type: 'debug.raid', count: 1 };

describe('the arena', () => {
  it('furnishes a base as far as there is room, and leaves it bare when asked to', () => {
    const inside = (setup: Partial<Setup>): string[] => layoutFrom({ ...PLAIN, ...setup }).objects.map((o) => o.def).filter((def) => def !== 'firingStep');
    expect(inside({ furniture: 'none' })).toEqual([]);
    const one = inside({ modules: 1 });
    expect(one).toEqual(expect.arrayContaining(['stove', 'workbench', 'smelter', 'fuelTank']));
    expect(inside({ modules: 2 }).length).toBeGreaterThan(one.length);
    for (const modules of [1, 2, 3, 4]) expect(layoutProblem(layoutFrom({ ...PLAIN, modules }))).toBeNull();
    for (const base of Object.keys(PRESETS)) expect(() => rowsOf({ base })).not.toThrow();
  });

  it('walks once around the hull, whatever its shape', () => {
    expect(ringOf([[0, 0]]).length).toBe(4 * (size - 1));
    expect(ringOf([[0, 0], [-size, 0]]).length).toBe(2 * (2 * size + size) - 4);
    // An L has as long a rim as the square around it; its inner corner is no hull tile.
    const l = ringOf([[0, 0], [-size, 0], [0, size]]);
    expect(l.length).toBe(4 * (2 * size - 1) - 1);
    expect(l.filter((t) => t.corner).length).toBe(5);
  });

  it('spreads turrets evenly, and never on a door', () => {
    const spots = spotsFor([[0, 0]], 8, 'even', (x, y) => x === size - 1 && y === 4);
    expect(new Set(spots.map(String)).size).toBe(8);
    expect(spots.some(([x, y]) => x === size - 1 && y === 4)).toBe(false);
    for (const side of SIDES) {
      const on = spots.filter(([x, y]) => (side === 'east' ? x === size - 1 : side === 'west' ? x === 0 : side === 'north' ? y === 0 : y === size - 1));
      expect(on.length).toBeGreaterThanOrEqual(2);
    }
    expect(spotsFor([[0, 0]], 4, 'corners', () => false).map(String).sort()).toEqual(['0,0', '0,8', '8,0', '8,8']);
  });

  it('puts guns that take a block of walls right behind the hull, with their walls, and leaves the rest its room', () => {
    const def = 'autocannon';
    const { w, h } = battleConfig.buildings[def]!;
    for (const place of ['even', 'corners'] as const) for (const modules of [1, 2, 4]) {
      const layout = layoutFrom({ ...PLAIN, modules, tier: modules > 2 ? 2 : 1, turrets: { turret: 4, [def]: 2 }, place, otters: { ...PLAIN.otters, arms: 'rack' }, steps: [] });
      const guns = layout.mount.filter((m) => m.def === def);
      expect([guns.length, layoutProblem(layout)]).toEqual([2, null]);
      const mods = [[0, 0] as const, ...layout.joined.map((m) => [m.x, m.y] as const)];
      const hull = new Set(ringOf(mods).map((t) => `${t.x},${t.y}`));
      for (const g of guns) {
        const block = Array.from({ length: w * h }, (_, i) => [g.x + (i % w), g.y + Math.floor(i / w)] as const);
        expect(block.every(([x, y]) => layout.base.some((b) => b.x === x && b.y === y) && !hull.has(`${x},${y}`))).toBe(true);
        const touched = ringOf(mods).filter((t) => block.some(([x, y]) => Math.abs(t.x - x) + Math.abs(t.y - y) === 1));
        expect(new Set(touched.map((t) => t.side)).size).toBeGreaterThanOrEqual(place === 'corners' ? 2 : 1);
      }
      const { sim, world } = stage(layout, { shard: 12 }, 'north', 3);
      expect(checkBattle(world, sim.config, false)).toEqual([]);
    }
    // Nobody on a firing step is walled in: no monster could get at them, and the raid would stand still.
    for (const count of [1, 2, 3]) {
      const layout = layoutFrom({ ...PLAIN, modules: 2, turrets: { [def]: count } });
      const { sim, world } = stage(layout, { shard: 1 }, 'north', 3);
      const { d, b } = readBattle(sim, world)!;
      const { width } = world.state.map;
      const [first, ...others] = b.otters.map((o) => o.y * width + o.x) as [number, ...number[]];
      const reached = [first];
      for (const t of reached) for (const n of [t - 1, t + 1, t - width, t + width]) if ((d.ground[n] === 1 || world.state.map.base[String(n)]?.door) && !reached.includes(n)) reached.push(n);
      expect([reached.length > size, others.filter((t) => !reached.includes(t))]).toEqual([true, []]);
    }
    // An exact place, and one that is not all on the deck.
    expect(layoutFrom({ ...PLAIN, turrets: { [def]: [[3, 1]] } }).mount).toEqual([{ x: 3, y: 1, def, wrecked: false }]);
    expect(() => layoutFrom({ ...PLAIN, turrets: { [def]: [[size - 1, 0]] } })).toThrow('not all on the deck');
  });

  it('puts up a base that keeps every rule of the game', () => {
    for (const set of [{}, { modules: 2, turrets: { turret: 6, flame: 2, mortar: 1 }, walls: 2 }, { modules: 4, tier: 2, walls: { north: 3 }, otters: { ...PLAIN.otters, arms: 'rack' } }, { modules: 3, doors: 2, tier: 2 }] as Partial<Setup>[]) {
      const layout = layoutFrom({ ...PLAIN, ...set });
      const { sim, world } = stage(layout, { shard: 12, shelled: 2 }, 'north', 3);
      expect(checkBattle(world, sim.config, false)).toEqual([]);
      const { events } = sim.step(world, [call]);
      expect(events.some((e) => e.type === 'raid.alarm')).toBe(true);
      expect(raidSide(world)).toBe('north');
      const b = world.state.battle!;
      expect(b.monsters.map((m) => m.def).sort()).toEqual([...Array<string>(12).fill('shard'), 'shelled', 'shelled']);
      // What was put in comes out again.
      const again = layoutOf(world);
      expect(again.base.map((x) => `${x.x},${x.y} ${x.def}`).sort()).toEqual(layout.base.map((x) => `${x.x},${x.y} ${x.def}`).sort());
      expect(again.mount.length).toBe(layout.mount.length);
      // And the raid breaks no rule either.
      sim.step(world, [{ type: 'lever.set', down: true }]);
      while (b.raid && !world.over) {
        sim.step(world);
        if (world.clock.tick % 10 === 0) expect(checkBattle(world, sim.config)).toEqual([]);
      }
    }
  });

  it('changes nothing of the config but the start', () => {
    const { sim } = stage(layoutFrom(PLAIN), { shard: 1 }, 'east', 1);
    const { start: _, ...rules } = sim.config.battle;
    const { start: __, ...game } = battle;
    expect(rules).toEqual(game);
  });

  it('plays the same raid twice alike, and counts all health that was taken', () => {
    const play = () => {
      const { sim, world } = stage(layoutFrom({ ...PLAIN, turrets: { turret: 4, flame: 2, mortar: 1 } }), { shard: 10, shelled: 2 }, 'west', 5);
      return playRaid(sim, world, 2, [call]);
    };
    const r = play();
    expect(play()).toEqual(r);
    expect(r.held).toBe(true);
    expect(r.killed).toBe(12);
    const arms = Object.values(r.arms);
    expect(arms.reduce((n, a) => n + a.kills, 0)).toBe(12);
    expect(arms.reduce((n, a) => n + a.damage, 0)).toBeCloseTo(10 * battle.monsters.shard!.hp + 2 * battle.monsters.shelled!.hp, 3);
  });

  it('puts everybody on a step in combat gear', () => {
    const layout = layoutFrom({ ...PLAIN, otters: { ...PLAIN.otters, arms: 'rack' } });
    expect(onSteps(layout).otters.every((o) => o.geared && layout.objects.some((s) => s.def === 'firingStep' && s.x === o.x && s.y === o.y))).toBe(true);
  });

  it('takes finished parts and components apart for the price in steel', () => {
    const { recipes } = battle.objects.workbench!.device!;
    const part = recipes!.component!.takes.steel!;
    expect(worth('turret').steel).toBe(recipes!.turret!.takes.steel);
    expect(worth('mortar').steel).toBe(recipes!.mortar!.takes.steel! + part * recipes!.mortar!.takes.component!);
    expect(steelOf(layoutFrom({ ...PLAIN, turrets: { turret: 3 } })).turrets).toBe(3 * worth('turret').steel);
  });

  it('makes a row of every combination, and refuses what is no base', () => {
    const { axes, rows } = rowsOf({ set: { walls: 2 }, axes: { turrets: [readValue('turret:6'), readValue('turret:4,flame:2')], 'monsters.shelled': [0, 4], 'walls.north': [1, 3] } });
    expect(axes).toEqual(['turrets', 'monsters.shelled', 'walls.north']);
    expect(rows.length).toBe(8);
    expect(rows[7]!.setup).toMatchObject({ turrets: { turret: 4, flame: 2 }, monsters: { shard: 20, shelled: 4 }, walls: { east: 2, north: 3 } });
    expect(() => rowsOf({ set: { steps: [[3, 3], [1, 1], [7, 7]] } })).toThrow(/heart/);
    expect(() => rowsOf({ set: { colour: 1 } })).toThrow(/unknown/);
    for (const base of Object.keys(PRESETS)) expect(rowsOf({ base }).rows.length).toBe(1);
  });

  it('knows how sure a share is', () => {
    const [low, high] = range90(20, 40);
    expect(low).toBeGreaterThan(0.36);
    expect(high).toBeLessThan(0.64);
    expect(apart(27, 40, 13, 40)).toBe(true);
    expect(apart(27, 40, 24, 40)).toBe(false);
  });
});

describe('a record', () => {
  it('that went on in a later version is played by one after the other, and the save between them is found', async () => {
    // Two configs of the same version whose worlds are alike once begun: the later one takes over a save of the first.
    const [first, later] = [createGameSim(battleConfig), createGameSim({ ...battleConfig, battle: { ...battle, start: { ...battle.start, signal: battle.start.signal + 1 } } })];
    const act = battleBot('sensible', battleConfig);
    const world = first.createWorld(11);
    const one = new Recorder(first, world);
    let dawn = -1;
    while (dawn < 0) if (one.step(act(world)).some((e) => e.type === 'day.dawn')) dawn = world.clock.tick;
    const taken = loadWorld(saveWorld(world), battleConfig.version);
    taken.meta.configHash = later.configHash;
    const two = new Recorder(later, taken, { ...one.log, configHash: later.configHash });
    for (let i = 0; i < 600; i++) two.step(act(taken));
    const log: RecordLog = { ...two.log, configHash: `${first.configHash}+${later.configHash}`, endHash: hashWorld(taken) };
    const files = { [first.configHash]: first, [later.configHash]: later };
    const part = (config: string, until: number) => ({ file: HERE, config, until, sim: files[config]! });
    const saves = await savesOf(log, part(first.configHash, log.endTick));
    expect(saves.map((s) => s.tick)).toEqual([dawn]);
    expect(await triesFrom(log, saves[0]!, part(later.configHash, log.endTick))).toBe(true);
    const played = await playRecord(log, [part(first.configHash, dawn), part(later.configHash, log.endTick)], 'person');
    expect(played.same).toBe(true);
    expect(played.book.days.length).toBe(2);
    expect(played.book.days[0]!.goods.steel).toBeGreaterThan(0);
  });
});
