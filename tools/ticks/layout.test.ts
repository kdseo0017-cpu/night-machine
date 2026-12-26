import { describe, expect, it } from 'vitest';
import { COLUMNS, MARKS, START_CONFIGS } from '../../src/config';
import type { World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import type { GameCommand } from '../../src/sim/types';
import { furnish, layoutOf, limitOf, startFrom, wayOf, type Layout } from './layout';

/** A base in the middle of something: planned, partly supplied, dug, and with a name that must not get out. */
function played(): { world: World; layout: Layout } {
  const config = START_CONFIGS.beginning;
  const sim = createGameSim(config);
  const world = sim.createWorld(11);
  const b = world.state.battle!;
  const tile = (x: number, y: number): number => (b.deck.y + y) * world.state.map.width + b.deck.x + x;
  for (const o of b.otters) o.name = 'Somebody 2026-12-25';
  const plans: GameCommand[] = [['workbench', 5, 6], ['materialRack', 2, 5], ['materialRack', 2, 6], ['bed', 6, 1], ['turret', 4, 0], ['wall', -9, 3], ['smelter', 3, 1]].map(([def, x, y]) => ({ type: 'build.place', def: def as string, tile: tile(x as number, y as number), turned: false }));
  sim.order(world, plans);
  sim.order(world, [{ type: 'target.set', item: 'steel', way: 'stock', amount: 77 }]);
  for (let i = 0; i < 1500; i++) sim.step(world, []);
  return { world, layout: layoutOf(world, config) };
}

describe('a base out of a record', () => {
  const { layout } = played();

  it('stands the same when it is set up again', () => {
    expect(layout.orders.length).toBeGreaterThan(0);
    const config = startFrom(JSON.parse(JSON.stringify(layout)) as Layout);
    const sim = createGameSim(config);
    const world = sim.createWorld(layout.seed);
    const refused: string[] = [];
    furnish(world, config, layout, (...commands) => {
      for (const e of sim.order(world, commands).events) if (e.type === 'command.rejected') refused.push(e.reason);
    });
    expect(refused).toEqual([]);
    expect(layoutOf(world, config)).toEqual(layout);
    for (let i = 0; i < 100; i++) sim.step(world, []);
  });

  it('says what is wanted in the words of older and newer versions', () => {
    expect([wayOf({ amount: 150, noLimit: true }), wayOf({ amount: 6, noLimit: false })]).toEqual([{ way: 'endless', amount: 150 }, { way: 'stock', amount: 6 }]);
    expect([limitOf({ way: 'endless', amount: 9, count: 0 }), limitOf({ way: 'count', amount: 9, count: 3 })]).toEqual([{ amount: 0, noLimit: true }, { amount: 0, noLimit: false }]);
  });

  it('holds places, numbers and ids of the content, and nothing about who played it or when', () => {
    const { battle, buildings } = START_CONFIGS.beginning;
    const b = START_CONFIGS.beginning.battle;
    const known = new Set([
      ...Object.keys(buildings), ...Object.keys(battle.structures), ...Object.keys(b.objects), ...Object.keys(b.items), ...Object.keys(b.day.crops), ...Object.keys(b.research), ...COLUMNS, ...MARKS,
      '', 'day', 'night', 'normal', 'sparing', 'luxury', 'overwork', 'cure',
      'count', 'stock', 'endless',
      'build', 'demolish', 'move', 'mountMove', 'crop', 'module', 'upgrade',
      'count', 'stock', 'endless',
    ]);
    const words: string[] = [];
    const look = (x: unknown): void => {
      if (typeof x === 'string') words.push(x);
      else if (x && typeof x === 'object') for (const y of Object.values(x)) look(y);
    };
    look(layout);
    expect(words.filter((w) => !known.has(w) && !/^-?\d+,-?\d+$/.test(w))).toEqual([]);
    expect(JSON.stringify(layout)).not.toContain('Somebody');
  });
});
