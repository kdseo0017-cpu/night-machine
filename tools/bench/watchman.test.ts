import { describe, expect, it } from 'vitest';
import { START_CONFIGS } from '../../src/config';
import type { World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import { hourTicks } from '../../src/sim/battle/calendar';
import type { GameCommand } from '../../src/sim/types';
import { Watchman, warnings } from './watchman';

const config = START_CONFIGS.beginning;
const sim = createGameSim(config);
const hour = hourTicks(config);
const QUIET = 2 * config.battle.time.hoursPerDay;

/** Lets hours pass before the watchman's eyes, with so much more steel in each of them. */
function watch(hours: number, steel: number, orders: (h: number) => GameCommand[] = () => [], leaves: string[] = []): string[] {
  const world: World = sim.createWorld(1);
  const watchman = new Watchman(config, leaves);
  const heap = Object.values(world.state.battle!.stock)[0]!;
  for (let h = 1; h <= hours; h++) {
    world.clock.tick = world.clock.colonyTick = h * hour;
    heap.steel = (heap.steel ?? 0) + steel;
    watchman.see(world, orders(h), []);
  }
  return watchman.verdict();
}
const quiet = (list: string[]): string[] => list.filter((why) => why.startsWith('no order'));

describe('the watchman', () => {
  it('sees a bot that orders nothing while steel piles up, once for each stretch', () => {
    expect(quiet(watch(QUIET + 2, 5))).toHaveLength(1);
    expect(quiet(watch(QUIET - 2, 5))).toHaveLength(0);
  });

  it('lets a poor base wait, and one that goes on building', () => {
    expect(quiet(watch(QUIET + 2, 0))).toHaveLength(0);
    expect(quiet(watch(2 * QUIET, 5, (h) => (h % 24 === 0 ? [{ type: 'build.place', def: 'turret', tile: 0, turned: false }] : [])))).toHaveLength(0);
  });

  it('is not taken in by orders that change nothing about the base', () => {
    expect(quiet(watch(QUIET + 2, 5, () => [{ type: 'dig.mark', tiles: [1], on: true }]))).toHaveLength(1);
  });

  it('sees otters that have nothing to do for days, whatever is ordered', () => {
    const idle = (list: string[]): string[] => list.filter((why) => why.startsWith('otters with nothing to do'));
    const digs = (): GameCommand[] => [{ type: 'dig.mark', tiles: [1], on: true }];
    expect(idle(watch(QUIET + 24, 0, digs))).toHaveLength(1);
    expect(idle(watch(24, 0, digs))).toHaveLength(0);
  });

  it('names a thing that was open and paid for and never came, unless the bot means to do without', () => {
    const missing = 'never had a fuelTank, though it was open and paid for';
    expect(watch(QUIET + 2, 5)).toContain(missing);
    expect(watch(QUIET + 2, 5, undefined, ['fuelTank'])).not.toContain(missing);
    // What stands from the start is no news, and what is not open yet no reproach.
    expect(watch(QUIET + 2, 5).some((why) => /gearRack|mortar/.test(why))).toBe(false);
  });

  it('opens the report with INVALID and the reasons, the most frequent first', () => {
    expect(warnings('a', [[], []])).toEqual([]);
    const lines = warnings('a', [['x'], ['no order from day 1 to 3', 'x'], []]);
    expect(lines[0]).toMatch(/^INVALID: a, 2 of 3 games/);
    expect(lines.slice(1)).toEqual(['  in 2: x', '  in 1: no order from day 1 to 3']);
  });
});
