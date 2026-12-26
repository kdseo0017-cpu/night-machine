/** When each of the three people pulls the lever: a choice they make by what they see, and not a time to react. */
import { describe, expect, it } from 'vitest';
import type { World } from '../../src/core';
import { PLAIN, layoutFrom, stage } from '../bench/layout';
import { nearest } from '../bench/near';
import { PEOPLE, withPeople, type Person } from './people';

/** Tiles of the nearest monster and seconds since the alarm when the lever goes down. */
function pull(name: Person, spoil: (world: World) => void = () => undefined): { near: number; seconds: number } {
  const { sim, world } = stage(layoutFrom(PLAIN), { shard: 10 }, 'east', 3);
  const act = withPeople(name, sim.config, () => []);
  sim.step(world, [{ type: 'debug.raid', count: 1 }]);
  spoil(world);
  const from = world.clock.tick;
  while (!world.state.battle?.leverDown) {
    if (world.clock.tick - from > 60 * sim.config.tickRate) throw new Error('the lever stays up');
    const { near } = nearest(world, sim.config);
    sim.step(world, act(world));
    if (world.state.battle?.leverDown) return { near, seconds: (world.clock.tick - from) / sim.config.tickRate };
  }
  throw new Error('the lever was down');
}

describe('the lever', () => {
  it('falls at the alarm for the novice, and as late as each allows for the others', () => {
    expect(pull('novice').seconds).toBeLessThan(3);
    for (const name of ['standard', 'exploiter'] as const) {
      const { near } = pull(name);
      expect(near).toBeLessThanOrEqual(PEOPLE[name].lever);
      expect(near).toBeGreaterThan(PEOPLE[name].lever - 3);
    }
  });

  it('falls at once for the standard when a turret is not standing', () => {
    const broken = (world: World): void => {
      const mount = Object.values(world.state.map.mount)[0];
      if (mount) mount.wrecked = true;
    };
    expect(pull('standard', broken).seconds).toBeLessThan(3);
    expect(pull('exploiter', broken).seconds).toBeGreaterThan(3);
    // What lies in ruins inside is no reason to hurry.
    const inside = (world: World): void => {
      const b = world.state.battle!;
      const { base, width } = world.state.map;
      const wall = Object.values(base)[0]!;
      base[String((b.deck.y + 1) * width + b.deck.x + 4)] = { ...structuredClone(wall), wrecked: true };
    };
    expect(pull('standard', inside).seconds).toBeGreaterThan(3);
  });

  it('stays up until some seconds after the first hit for the one that waits, ready or not', () => {
    const { sim, world } = stage(layoutFrom(PLAIN), { shard: 10 }, 'east', 3);
    const act = withPeople('standardLate', sim.config, () => []);
    sim.step(world, [{ type: 'debug.raid', count: 1 }]);
    const b = world.state.battle!;
    const full = (def: string): number => sim.config.battle.monsters[def]?.hp ?? 0;
    let hit = -1;
    while (!b.leverDown && world.clock.tick < 90 * sim.config.tickRate) {
      sim.step(world, act(world));
      if (hit < 0 && (b.monsters.some((m) => m.hp < full(m.def)) || Object.values(b.records.at(-1)!.kills).some((n) => n > 0))) hit = world.clock.tick;
    }
    expect(b.leverDown).toBe(true);
    expect(hit).toBeGreaterThan(0);
    expect((world.clock.tick - hit) / sim.config.tickRate).toBeCloseTo(PEOPLE.standardLate.afterHit!, 0);
  });
});
