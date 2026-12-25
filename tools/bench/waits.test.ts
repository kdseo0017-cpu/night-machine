import { describe, expect, it } from 'vitest';
import { START_CONFIGS } from '../../src/config';
import type { World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import { readBattle } from '../../src/sim/battle/battle';
import { hourTicks } from '../../src/sim/battle/calendar';
import { jobShut } from '../../src/sim/battle/jobs';
import { WAIT_HOURS, Waits, type Wait } from './waits';

const config = START_CONFIGS.beginning;
const sim = createGameSim(config);
const DAY = config.battle.time.hoursPerDay;

/** A world with one plan in it, for a wall on a floor where nothing stands in its way. */
function planned(): World {
  const { size } = sim.createWorld(1).state.battle!.deck;
  for (let i = 0; i < size * size; i++) {
    const world = sim.createWorld(1);
    const { battle, map } = world.state;
    const tile = (battle!.deck.y + Math.floor(i / size)) * map.width + battle!.deck.x + (i % size);
    sim.step(world, [{ type: 'build.place', def: 'wall', tile, turned: false }]);
    const job = battle!.jobs.find((j) => j.def === 'wall' && j.kind === 'build');
    if (!job || jobShut(readBattle(sim, world)!, job) !== null) continue;
    battle!.jobs = [job];
    return world;
  }
  throw new Error('no floor is free');
}

/** Days in which nobody lifts a paw for the plan. */
function wait(hours: number, set: (world: World) => void = () => {}): Wait[] {
  const world = planned();
  world.state.battle!.jobs[0]!.otter = -1;
  set(world);
  const waits = new Waits(sim);
  for (let h = 1; h <= hours; h++) {
    world.clock.tick = world.clock.colonyTick = h * hourTicks(config);
    waits.see(world);
  }
  return waits.list;
}

describe('plans that wait with everything there', () => {
  it('are told after more hours of work than they may wait, once for each', () => {
    const list = wait(4 * DAY);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ def: 'wall', open: true, why: 'all goods there' });
    expect(list[0]!.hours).toBeGreaterThan(WAIT_HOURS);
    expect(wait(WAIT_HOURS)).toEqual([]);
  });

  it('are none when goods are missing, or a raid is on', () => {
    expect(wait(4 * DAY, (world) => { world.state.battle!.jobs[0]!.cost = { stone: 9999, steel: 9999 }; })).toEqual([]);
    expect(wait(4 * DAY, (world) => { world.state.battle!.leverDown = true; })).toEqual([]);
  });
});
