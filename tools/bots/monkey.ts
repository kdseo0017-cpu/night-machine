/**
 * Presses every button of build 1, sensibly and not. A pure function of the world, the seed and the tick, so two
 * runs, a loaded save and a replay all get the same commands. Used by tools/determinism.ts.
 */
import { bindRng, type Rng } from '../../src/core/rng';
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { calendarTick, skyAt, type Sky } from '../../src/sim/battle/calendar';
import type { CommandType, GameCommand } from '../../src/sim/types';

/** The commands of build 1: each must be accepted at least once in the runs. */
export const PRESSED = [
  'door.lock',
  'lever.set',
  'travel.set',
  'otter.move',
  'otter.arm',
  'crew.stance',
  'build.place',
  'mount.move',
  'object.move',
  'demolish.order',
  'repair.order',
  'repair.all',
  'job.cancel',
  'device.make',
  'device.limit',
  'rack.accept',
  'fuel.fill',
  'debug.raid',
  'debug.goods',
  'debug.wreck',
] as const satisfies readonly CommandType[];

export function monkey(world: World, config: GameConfig, seed: number): GameCommand[] {
  const b = world.state.battle;
  if (!b) return [];
  const { tick } = world.clock;
  const rng = bindRng({}, (seed * 100003 + tick) >>> 0, 'monkey');
  const out: GameCommand[] = [];
  const { width } = world.state.map;
  if (tick === 0) return [{ type: 'debug.goods', item: config.battle.fuel.item, amount: 40 }];
  // An inner door early on.
  if (tick === 1) return [{ type: 'build.place', def: 'door', tile: (b.deck.y + 6) * width + b.deck.x + 3, turned: false }];
  if (tick < 200) return [];
  const sky = skyAt(config, calendarTick(b, world.clock));
  // The backbone: big raids keep coming, the lever mostly follows them, and the machine mostly runs from the dark.
  if (!b.raid && b.leverDown && rng.chance(0.05)) out.push({ type: 'lever.set', down: false });
  if (!b.raid && !b.leverDown && !sky.quiet && rng.chance(0.0006)) out.push({ type: 'debug.raid', count: rng.pick([0, 10, 40]) });
  if (b.raid && !b.leverDown && rng.chance(0.02)) out.push({ type: 'lever.set', down: true });
  if (sky.dark && b.travel.phase !== 'moving' && rng.chance(0.03)) out.push({ type: 'travel.set', moving: true });
  if (!sky.dark && b.travel.phase === 'moving' && rng.chance(0.004)) out.push({ type: 'travel.set', moving: false });
  if (rng.chance(0.002)) out.push({ type: 'debug.goods', item: rng.pick(Object.keys(config.battle.items)), amount: rng.int(1, 60) });
  if (rng.chance(b.raid ? 0.03 : 0.1)) out.push(anything(world, config, sky, rng));
  const doors = Object.keys(world.state.map.base).filter((k) => world.state.map.base[k]?.door);
  if (doors.length > 0 && rng.chance(0.004)) out.push({ type: 'door.lock', tile: Number(rng.pick(doors)), locked: rng.chance(0.5) });
  return out;
}

function anything(world: World, config: GameConfig, sky: Sky, rng: Rng): GameCommand {
  const { map, battle: b } = world.state;
  if (!b) return { type: 'repair.all' };
  const { items, objects } = config.battle;
  const deckTile = (): number => (b.deck.y + rng.int(0, b.deck.size - 1)) * map.width + b.deck.x + rng.int(0, b.deck.size - 1);
  const tile = (): number => (rng.chance(0.95) ? deckTile() : rng.int(-5, map.width * map.height + 5));
  const innerTile = (): number => (b.deck.y + rng.int(1, b.deck.size - 2)) * map.width + b.deck.x + rng.int(1, b.deck.size - 2);
  const mounts = Object.keys(map.mount).map(Number);
  const broken = [...Object.keys(b.damage), ...Object.keys(map.base).filter((k) => map.base[k]?.wrecked)];
  const racks = b.objects.filter((o) => (objects[o.def]?.rackVolume ?? 0) > 0);
  const devices = b.objects.filter((o) => objects[o.def]?.device);
  const item = (): string => (rng.chance(0.9) ? rng.pick(Object.keys(items)) : 'nothing');
  const turned = rng.chance(0.5);
  const make: (() => GameCommand)[] = [
    () => (rng.chance(0.05) ? { type: 'debug.raid', count: rng.int(0, 40) } : { type: 'repair.all' }),
    () => ({ type: 'lever.set', down: rng.chance(0.7) }),
    () => ({ type: 'travel.set', moving: rng.chance(sky.dark ? 0.9 : 0.4) }),
    () => ({ type: 'fuel.fill', on: rng.chance(0.7) }),
    () => ({ type: 'otter.move', otter: rng.chance(0.9) ? rng.pick(b.otters).id : 999, tile: tile() }),
    () => ({ type: 'otter.arm', otter: rng.pick(b.otters).id, on: rng.chance(0.3) }),
    () => ({ type: 'crew.stance', stance: rng.pick(['post', 'inside'] as const) }),
    () => ({ type: 'build.place', def: rng.pick(['wall', 'door', 'door', 'turret', 'mortar', 'firingStep', 'bed', 'nothing']), tile: tile(), turned }),
    () => ({ type: 'build.place', def: rng.pick(['door', 'wall', 'firingStep', 'materialRack', 'smelter', 'drill']), tile: innerTile(), turned }),
    () => ({ type: 'build.place', def: rng.pick(['turret', 'mortar']), tile: Number(rng.pick(Object.keys(map.base))), turned }),
    () => ({ type: 'mount.move', from: rng.chance(0.9) && mounts.length > 0 ? rng.pick(mounts) : tile(), to: tile() }),
    () => ({ type: 'object.move', object: rng.pick(b.objects).id, tile: tile(), turned }),
    () => ({ type: 'demolish.order', tile: mounts.length > 0 && rng.chance(0.3) ? rng.pick(mounts) : tile() }),
    () => ({ type: 'repair.order', tile: broken.length > 0 && rng.chance(0.7) ? Number(rng.pick(broken)) : tile() }),
    () => ({ type: 'repair.all' }),
    () => ({ type: 'job.cancel', job: b.jobs.length > 0 && rng.chance(0.6) ? rng.pick(b.jobs).id : -1 }),
    () => ({ type: 'device.make', object: rng.pick(devices.length > 0 ? devices : b.objects).id, item: item() }),
    () => ({ type: 'device.limit', object: rng.pick(devices.length > 0 ? devices : b.objects).id, amount: rng.int(0, 200) }),
    () => ({ type: 'rack.accept', tile: rng.chance(0.9) && racks.length > 0 ? rng.pick(racks).tile : tile(), item: item(), on: rng.chance(0.7) }),
    () => ({ type: 'door.lock', tile: tile(), locked: rng.chance(0.5) }),
    () => ({ type: 'debug.wreck', tile: tile() }),
    () => ({ type: 'debug.build', tile: tile(), def: Object.keys(config.buildings)[0] ?? '' }),
  ];
  return rng.pick(make)();
}
