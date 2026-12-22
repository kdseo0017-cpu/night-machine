/**
 * Presses every button of the battle, sensibly and not. A pure function of the world, the seed and the tick, so
 * two runs, a loaded save and a replay all get the same commands. Used by tools/determinism.ts.
 */
import { bindRng, type Rng } from '../../src/core/rng';
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import type { GameCommand } from '../../src/sim/types';

export function monkey(world: World, config: GameConfig, seed: number): GameCommand[] {
  const b = world.state.battle;
  if (!b) return [];
  const { tick } = world.clock;
  const rng = bindRng({}, (seed * 100003 + tick) >>> 0, 'monkey');
  const out: GameCommand[] = [];
  // A door early on, so that locking has something to lock.
  if (tick === 0) return [{ type: 'build.place', def: 'door', tile: (b.deck.y + 3) * world.state.map.width + b.deck.x + 1 }];
  if (tick < 300) return [];
  // The backbone: raids keep coming, the lever mostly follows them.
  if (!b.raid && b.leverDown && rng.chance(0.05)) out.push({ type: 'lever.set', down: false });
  if (!b.raid && !b.leverDown && rng.chance(0.002)) out.push({ type: 'raid.call' });
  if (b.raid && !b.leverDown && rng.chance(0.02)) out.push({ type: 'lever.set', down: true });
  if (rng.chance(b.raid ? 0.03 : 0.15)) out.push(anything(world, config, rng));
  const doors = Object.keys(world.state.map.base).filter((k) => world.state.map.base[k]?.door);
  if (doors.length > 0 && rng.chance(0.004)) out.push({ type: 'door.lock', tile: Number(rng.pick(doors)), locked: rng.chance(0.5) });
  return out;
}

function anything(world: World, config: GameConfig, rng: Rng): GameCommand {
  const { map, battle: b } = world.state;
  if (!b) return { type: 'raid.call' };
  const deckTile = (): number => (b.deck.y + rng.int(0, b.deck.size - 1)) * map.width + b.deck.x + rng.int(0, b.deck.size - 1);
  const tile = (): number => (rng.chance(0.95) ? deckTile() : rng.int(-5, map.width * map.height + 5));
  const innerTile = (): number => (b.deck.y + rng.int(1, b.deck.size - 2)) * map.width + b.deck.x + rng.int(1, b.deck.size - 2);
  const mounts = Object.keys(map.mount).map(Number);
  const broken = [...Object.keys(b.damage), ...Object.keys(map.base).filter((k) => map.base[k]?.wrecked)];
  const make: (() => GameCommand)[] = [
    () => ({ type: 'raid.call' }),
    () => ({ type: 'lever.set', down: rng.chance(0.7) }),
    () => ({ type: 'otter.move', otter: rng.chance(0.9) ? rng.pick(b.otters).id : 999, tile: tile() }),
    () => ({ type: 'crew.stance', stance: rng.pick(['post', 'inside'] as const) }),
    () => ({ type: 'build.place', def: rng.pick(['wall', 'door', 'door', 'turret', 'mortar', 'firingStep', 'bed', 'nothing']), tile: tile() }),
    () => ({ type: 'build.place', def: rng.pick(['door', 'wall', 'firingStep']), tile: innerTile() }),
    () => ({ type: 'build.place', def: rng.pick(['turret', 'mortar']), tile: Number(rng.pick(Object.keys(map.base))) }),
    () => ({ type: 'mount.move', from: rng.chance(0.9) && mounts.length > 0 ? rng.pick(mounts) : tile(), to: tile() }),
    () => ({ type: 'object.move', object: rng.pick(b.objects).id, tile: tile(), turned: rng.chance(0.5) }),
    () => ({ type: 'demolish.order', tile: mounts.length > 0 && rng.chance(0.3) ? rng.pick(mounts) : tile() }),
    () => ({ type: 'repair.order', tile: broken.length > 0 && rng.chance(0.7) ? Number(rng.pick(broken)) : tile() }),
    () => ({ type: 'repair.all' }),
    () => ({ type: 'job.cancel', job: b.jobs.length > 0 && rng.chance(0.6) ? rng.pick(b.jobs).id : -1 }),
    () => ({ type: 'generator.upgrade' }),
    () => ({ type: 'door.lock', tile: tile(), locked: rng.chance(0.5) }),
    () => ({ type: 'debug.wreck', tile: tile() }),
    () => ({ type: 'debug.build', tile: tile(), def: Object.keys(config.buildings)[0] ?? '' }),
  ];
  return rng.pick(make)();
}
