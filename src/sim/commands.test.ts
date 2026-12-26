import { describe, expect, it } from 'vitest';
import { battleConfig, defaultConfig } from '../config';
import { firstDraw } from './battle/crew';
import { hashWorld, loadWorld, saveWorld } from '../core';
import type { World } from '../core/types';
import { createGameSim } from '.';
import { checkMapDerived, checkMapState } from './map/invariants';
import { commandsFor, tileOf } from './map/testHelpers';
import type { GameCommand } from './types';

const cfg = defaultConfig;
const sim = createGameSim();

// A small walled room with a door, so door and building commands have real targets.
const ROOM = [
  '#####', //
  '#...#',
  '#...D',
  '#####',
];
const DOOR = tileOf(ROOM, 'D');

function roomWorld(): World {
  const world = sim.createWorld(3);
  expect(sim.step(world, commandsFor(ROOM)).rejected).toEqual([]);
  return world;
}

/** Malformed payloads as a bot or a replayed JSON log could send them. */
const MALFORMED: [string, unknown, string][] = [
  ['drive without mode', { type: 'drive' }, 'badPayload'],
  ['drive with a number', { type: 'drive', mode: 1 }, 'badPayload'],
  ['drive with an inherited key', { type: 'drive', mode: 'toString' }, "unknown drive mode 'toString'"],
  ['drive with an empty mode', { type: 'drive', mode: '' }, "unknown drive mode ''"],
  ['door.lock with a string', { type: 'door.lock', tile: DOOR, locked: 'yes' }, 'badPayload'],
  ['door.lock without locked', { type: 'door.lock', tile: DOOR }, 'badPayload'],
  ['door.lock with a string tile', { type: 'door.lock', tile: String(DOOR), locked: true }, 'badPayload'],
  ['door.lock with a fractional tile', { type: 'door.lock', tile: DOOR + 0.5, locked: true }, 'outOfBounds'],
  ['debug.combat without on', { type: 'debug.combat' }, 'badPayload'],
  ['debug.combat with a number', { type: 'debug.combat', on: 1 }, 'badPayload'],
  ['debug.map without buildable', { type: 'debug.map', width: 3, height: 3 }, 'badPayload'],
  ['debug.map with a non-array buildable', { type: 'debug.map', width: 3, height: 3, buildable: 'all' }, 'badPayload'],
  ['debug.map with a string tile', { type: 'debug.map', width: 3, height: 3, buildable: [0, 'x'] }, 'badPayload'],
  ['debug.map with a fractional tile', { type: 'debug.map', width: 3, height: 3, buildable: [0, 1.5] }, 'outOfBounds'],
  ['debug.map with a fractional width', { type: 'debug.map', width: 2.5, height: 3, buildable: [] }, 'badSize'],
  ['debug.map with a string width', { type: 'debug.map', width: '3', height: 3, buildable: [] }, 'badPayload'],
  ['debug.map 100000 x 100000', { type: 'debug.map', width: 100000, height: 100000, buildable: [] }, 'badSize'],
  ['debug.map one tile too wide', { type: 'debug.map', width: cfg.map.maxSide + 1, height: 1, buildable: [] }, 'badSize'],
  ['debug.map one tile too tall', { type: 'debug.map', width: 1, height: cfg.map.maxSide + 1, buildable: [] }, 'badSize'],
  ['debug.buildable without tiles', { type: 'debug.buildable', on: true }, 'badPayload'],
  ['debug.buildable without on', { type: 'debug.buildable', tiles: [0] }, 'badPayload'],
  ['debug.buildable with a null tile', { type: 'debug.buildable', tiles: [null], on: true }, 'badPayload'],
  ['debug.build without def', { type: 'debug.build', tile: 6 }, 'badPayload'],
  ['debug.build with a number def', { type: 'debug.build', tile: 6, def: 7 }, 'badPayload'],
  ['debug.build without tile', { type: 'debug.build', def: 'wall' }, 'badPayload'],
  ['debug.remove with an unknown layer', { type: 'debug.remove', tile: 0, layer: 'roof' }, 'badPayload'],
  ['debug.remove without layer', { type: 'debug.remove', tile: 0 }, 'badPayload'],
  ['debug.wreck without tile', { type: 'debug.wreck' }, 'badPayload'],
  ['debug.repair with an array tile', { type: 'debug.repair', tile: [0] }, 'badPayload'],
  ['debug.door without open', { type: 'debug.door', tile: DOOR }, 'badPayload'],
  ['debug.door with a string', { type: 'debug.door', tile: DOOR, open: 'true' }, 'badPayload'],
  ['a null command', null, 'unknown command'],
  ['a command without type', { tile: 0 }, 'unknown command'],
  ['a command with a number type', { type: 3 }, 'unknown command'],
  ['an inherited type', { type: 'toString' }, 'unknown command'],
  ['an inherited type', { type: '__proto__' }, 'unknown command'],
  ['a type without a prototype', { type: Object.create(null) }, 'unknown command'],
];

describe('malformed commands', () => {
  it.each(MALFORMED)('rejects %s, changes nothing and keeps the world saveable', (_name, cmd, reason) => {
    // The same world stepped with no command at all: the malformed command must leave no other trace.
    const world = roomWorld();
    const twin = roomWorld();
    sim.step(twin, []);
    let res: ReturnType<typeof sim.step> | undefined;
    expect(() => {
      res = sim.step(world, [cmd as GameCommand]);
    }).not.toThrow();
    expect(res?.rejected.map((r) => r.reason)).toEqual([reason]);
    expect(res?.events.filter((e) => e.type === 'command.rejected').map((e) => e.reason)).toEqual([reason]);
    expect(hashWorld(world)).toBe(hashWorld(twin));
    expect(world).toEqual(twin);
    expect(world.clock.tick).toBe(2);
    // JSON-plain: a JSON round trip gives back the same state.
    expect(JSON.parse(JSON.stringify(world.state))).toEqual(world.state);
    expect(checkMapState(world.state.map, cfg)).toEqual([]);
    expect(checkMapDerived(world.state.map, cfg, sim.derived(world).map)).toEqual([]);
    expect(loadWorld(saveWorld(world), cfg.version)).toEqual(world);
  });

  it("records an unknown command's type as a plain string in the event", () => {
    const res = sim.step(roomWorld(), [null, { tile: 0 }, { type: 3 }, { type: 'nope' }, { type: Object.create(null) }] as never);
    const named = res.events.flatMap((e) => (e.type === 'command.rejected' ? [e.command] : []));
    expect(named).toEqual(['undefined', 'undefined', '3', 'nope', '[object Object]']);
  });

  it('a malformed command does not stop the commands after it', () => {
    const world = roomWorld();
    const res = sim.step(world, [
      { type: 'door.lock', tile: DOOR, locked: 'yes' } as never,
      { type: 'door.lock', tile: DOOR, locked: true },
    ]);
    expect(res.rejected.map((r) => r.reason)).toEqual(['badPayload']);
    expect(world.state.map.base[String(DOOR)]?.door).toEqual({ open: false, locked: true });
  });

  it('accepts a map of exactly the largest side', () => {
    const world = sim.createWorld(3);
    const res = sim.step(world, [{ type: 'debug.map', width: cfg.map.maxSide, height: 1, buildable: [0] }]);
    expect(res.rejected).toEqual([]);
    expect(world.state.map.width).toBe(cfg.map.maxSide);
  });
});

describe('battle commands', () => {
  const battle = createGameSim(battleConfig);

  /** Every battle command once, well formed. */
  const PLAIN: GameCommand[] = [
    { type: 'crew.choose', crew: firstDraw(3, battleConfig.battle.start.otters.length).crew },
    { type: 'debug.raid', count: 0 },
    { type: 'debug.rescue' },
    { type: 'debug.goods', item: 'steel', amount: 1 },
    { type: 'travel.set', moving: true },
    { type: 'otter.arm', otter: 1, on: true },
    { type: 'device.make', object: 1, item: 'ore' },
    { type: 'rack.accept', tile: 0, item: 'ore', on: false },
    { type: 'target.pause', item: 'steel', on: true },
    { type: 'fuel.fill', on: true },
    { type: 'lever.set', down: true },
    { type: 'otter.move', otter: 1, tile: 0 },
    { type: 'crew.stance', stance: 'inside' },
    { type: 'build.place', def: 'wall', tile: 0, turned: false },
    { type: 'mount.move', from: 0, to: 1 },
    { type: 'object.move', object: 1, tile: 0, turned: false },
    { type: 'demolish.order', tile: 0 },
    { type: 'repair.order', tile: 0 },
    { type: 'rebuild.set', on: false },
    { type: 'job.cancel', job: 1 },
  ];

  it.each(PLAIN.map((c) => [c.type, c] as const))('%s needs a battle', (_type, command) => {
    const world = sim.createWorld(3);
    expect(sim.step(world, [command]).rejected[0]?.reason).toBe('noBattle');
  });

  const BROKEN: unknown[] = [undefined, null, 'x', [0], {}, 1.5, Number.NaN];
  it.each(PLAIN.filter((c) => Object.keys(c).length > 1).map((c) => [c.type, c] as const))(
    '%s rejects a missing or malformed field and changes nothing',
    (_type, command) => {
      for (const field of Object.keys(command)) {
        if (field === 'type') continue;
        for (const value of BROKEN) {
          if ((field === 'def' || field === 'item') && value === 'x') continue; // a string is well formed there, just unknown
          const world = battle.createWorld(3);
          const untouched = battle.createWorld(3);
          battle.step(untouched, []);
          const { rejected } = battle.step(world, [{ ...command, [field]: value } as GameCommand]);
          expect([field, value, rejected[0]?.reason]).toEqual([field, value, 'badPayload']);
          expect(hashWorld(world)).toBe(hashWorld(untouched));
        }
      }
    },
  );

  it.each([
    { type: 'debug.combat', on: true },
    { type: 'debug.map', width: 3, height: 3, buildable: [] },
    { type: 'debug.buildable', tiles: [0], on: true },
    { type: 'debug.build', tile: 0, def: 'wall' },
    { type: 'debug.remove', tile: 0, layer: 'base' },
    { type: 'debug.repair', tile: 0 },
    { type: 'debug.door', tile: 0, open: true },
    { type: 'drive', mode: 'stop' },
  ] as GameCommand[])('$type is refused in a battle, whose books it would break', (command) => {
    expect(battle.step(battle.createWorld(3), [command]).rejected[0]?.reason).toBe('inBattle');
  });
});
