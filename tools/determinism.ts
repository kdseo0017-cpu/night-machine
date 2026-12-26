/**
 * Determinism check (CI gate).
 *   node dist/tools/determinism.mjs [seeds=8] [ticks=5400] [--jobs=all cores] [--share=2/5] [--gather=dir]
 * Its parts depend on nothing but their seed, so each runs in a process of its own, side by side; what they say is
 * printed in a fixed order. Several machines take a --share each, leave what their runs met in dist/determinism, and
 * --gather asks of all shares together what is asked of the whole: that everything was met and every button pressed.
 * For each seed: runs the same scripted command sequence twice and compares world hashes, then
 * checks that saving mid-run and loading again continues to the same hash, and that a recorded
 * command log replays to the same hash. Every step of every run is also checked against the engine
 * invariants (src/core/invariants.ts) and the map state invariant. The map changes only through
 * commands, so after the steps that carried commands the full map invariants run too (a few scripted
 * phases skip the read so that edits from several steps, and a mid-run debug.map, pile up before one read): tile rules,
 * derived data (partial updates = full rebuild = the rules restated), and sample paths in both modes
 * (valid and shortest).
 *
 * Build 1 goes through the same four runs with tools/bots/monkey.ts pressing every button, against the battle
 * invariants (src/sim/battle/invariants.ts) on every step; the recorded run gives every order in a pause, without a tick. Its hours are short, so that every run sees raids, drives
 * through the whole dark era and comes out into the light; odd seeds start on the last day before it, with more
 * turrets than the power is enough for. The check fails when no run went through a power shortage, a chase, a grace
 * in the dark and the light after it, or when a command was never accepted.
 * Then a save in the middle of a day, with mixed racks switched off, goes on beside the game it was made from; so do a
 * base that grows, a machine that stands in the dark twice and drives off in time, an otter that is carried to bed, a sick room, otters that are wounded, the rescue of the fourth otter, plans that wait for each other and goods that are carried out of the way of plans; and walls are
 * raised, and stormed in raids.
 * Exits 1 on any mismatch or broken invariant.
 */
import { fork } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { battleConfig, defaultConfig, START_CONFIGS, type GameConfig } from '../src/config';
import { Recorder, checkClockOrder, checkClockStep, hashWorld, loadWorld, replay, saveWorld } from '../src/core';
import type { World } from '../src/core';
import type { Sim } from '../src/core/types';
import { createGameSim } from '../src/sim';
import { NOBODY, shootProblem } from '../src/sim/battle/byHand';
import { readBattle, type Board } from '../src/sim/battle/battle';
import { hourTicks } from '../src/sim/battle/calendar';
import { total } from '../src/sim/battle/goods';
import { raisedTo } from '../src/sim/battle/raise';
import { checkBattle, checkBattleOrder, checkBattleStep, checkFaults, checkHeat, checkMaking, checkPower, checkStrikes, markBattle, StuckWatch } from '../src/sim/battle/invariants';
import { checkHome, checkShares, homeInRaid } from '../src/sim/battle/invariants.skills';
import { waitsFor } from '../src/sim/battle/waiting';
import { littered } from '../src/sim/battle/clearing';
import { jobWaits } from '../src/sim/battle/jobs';
import { navGrid } from '../src/sim/map/derive';
import { checkMapDerived, checkMapState, checkPathOptimal, checkTileRules } from '../src/sim/map/invariants';
import type { PathMode, TileIndex } from '../src/sim/map/types';
import { findPath } from '../src/sim/pathfinding/pathfinding';
import { crush, fieldsOnMap, inField, leftInLode, nearestField, nearestLode, nothingKnown } from '../src/sim/battle/terrain';
import type { BattleState } from '../src/sim/battle/types';
import type { GameCommand } from '../src/sim/types';
import { monkey, PRESSED } from './bots/monkey';
import { largeGun } from './bots/grow';

const given = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const option = (name: string): string | undefined => process.argv.find((x) => x.startsWith(`--${name}=`))?.slice(name.length + 3);
const seeds = Number(given[0] ?? 8);
const ticks = Number(given[1] ?? 5400);
const sim = createGameSim();
const cfg = defaultConfig;

/** A seed-dependent test map: holes off the machine, one walled room with a door and a turret. */
function layout(seed: number) {
  const width = 16 + (seed % 9);
  const height = 14 + (seed % 7);
  const idx = (x: number, y: number): TileIndex => y * width + x;
  const x0 = 2 + (seed % 3);
  const y0 = 2 + (seed % 2);
  const x1 = x0 + 6 + (seed % 4);
  const y1 = y0 + 5 + (seed % 3);
  const ring: TileIndex[] = [];
  for (let x = x0; x <= x1; x++) ring.push(idx(x, y0), idx(x, y1));
  for (let y = y0 + 1; y < y1; y++) ring.push(idx(x0, y), idx(x1, y));
  const inRoomBox = (x: number, y: number): boolean => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const buildable: TileIndex[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (inRoomBox(x, y) || (x * 7 + y * 13 + seed) % 29 !== 0) buildable.push(idx(x, y));
  }
  const midX = (x0 + x1) >> 1;
  const midY = (y0 + y1) >> 1;
  return {
    width,
    height,
    buildable,
    ring,
    door: idx(midX, y1),
    turret: idx(x0 + 1, y0),
    split: idx(midX, midY),
    hole: idx(x0 + 1, midY),
    inside: idx(x0 + 1, y0 + 1),
    probes: [
      [idx(x0 + 1, y0 + 1), idx(0, 0)],
      [idx(0, 0), idx(width - 1, height - 1)],
      [idx(x1 - 1, y1 - 1), idx(width - 1, 0)],
    ] as [TileIndex, TileIndex][],
  };
}

/** The commands that make the seed's map from any state: debug.map, the walled room, its door and turret. */
function makeMap(m: ReturnType<typeof layout>): GameCommand[] {
  return [
    { type: 'debug.map', width: m.width, height: m.height, buildable: m.buildable },
    ...m.ring.filter((t) => t !== m.door).map((tile): GameCommand => ({ type: 'debug.build', tile, def: 'wall' })),
    { type: 'debug.build', tile: m.door, def: 'door' },
    { type: 'debug.build', tile: m.turret, def: 'turret' },
    { type: 'debug.build', tile: m.door, def: 'turret' }, // rejected: a door cannot hold a turret
  ];
}

function phaseOf(seed: number, tick: number): number {
  return (tick + seed * 37) % 900;
}

/**
 * Phases whose commands are not followed by a read of the derived data, so edits from several steps pile
 * up before one read (the partial update then covers all of them): 600-601 edit the split wall over three
 * steps, read after 602; 850 remakes the map mid-run (debug.map), and 851 builds on it before the read.
 */
const NO_READ_PHASES: ReadonlySet<number> = new Set([600, 601, 850]);

/** A fixed, seed-dependent command script that touches every command type. */
function script(seed: number, tick: number): GameCommand[] {
  const m = layout(seed);
  if (tick === 0) return makeMap(m);
  const phase = phaseOf(seed, tick);
  const out: GameCommand[] = [];
  if (phase === 100) out.push({ type: 'drive', mode: 'flank' });
  if (phase === 150) out.push({ type: 'door.lock', tile: m.door, locked: true }, { type: 'debug.door', tile: m.door, open: true });
  if (phase === 250) out.push({ type: 'debug.wreck', tile: m.turret }, { type: 'debug.wreck', tile: m.door });
  if (phase === 330 || phase === 340) out.push({ type: 'debug.repair', tile: m.turret });
  if (phase === 360) out.push({ type: 'debug.repair', tile: m.door }, { type: 'door.lock', tile: m.door, locked: false });
  if (phase === 450) {
    out.push(
      { type: 'debug.remove', tile: m.turret, layer: 'base' }, // rejected: the turret is still attached
      { type: 'debug.buildable', tiles: [m.turret], on: false }, // rejected: occupied
      { type: 'debug.remove', tile: m.turret, layer: 'mount' },
    );
  }
  if (phase === 480) out.push({ type: 'debug.build', tile: m.turret, def: 'turret' });
  if (phase === 520) out.push({ type: 'drive', mode: 'stop' });
  if (phase === 560) out.push({ type: 'debug.build', tile: m.inside, def: 'door' });
  if (phase === 600) out.push({ type: 'debug.build', tile: m.split, def: 'wall' }, { type: 'debug.buildable', tiles: [m.hole], on: false });
  if (phase === 601) out.push({ type: 'debug.wreck', tile: m.split }, { type: 'door.lock', tile: m.door, locked: true });
  if (phase === 602) out.push({ type: 'debug.repair', tile: m.split }, { type: 'door.lock', tile: m.door, locked: false });
  if (phase === 650) out.push({ type: 'debug.remove', tile: m.split, layer: 'base' }, { type: 'debug.buildable', tiles: [m.hole], on: true });
  if (phase === 700) out.push({ type: 'drive', mode: 'cruise' });
  if (phase === 800) out.push({ type: 'debug.door', tile: m.door, open: false }, { type: 'debug.remove', tile: m.inside, layer: 'base' });
  if (phase === 850 || phase === 851) {
    // Remake the map mid-run, split over two steps with no read in between.
    const remake = makeMap(m);
    const half = Math.ceil(remake.length / 2);
    out.push(...(phase === 850 ? remake.slice(0, half) : remake.slice(half)));
  }
  return out;
}

/**
 * Full map invariants and sample paths. Run after every step that carried commands, except the steps in
 * NO_READ_PHASES: their edits are checked together at the next read phase (602 for 600-601, 851 for
 * 850), which also carries commands.
 */
function mapChecks(world: World, seed: number): string[] {
  const map = world.state.map;
  const derived = sim.derived(world).map;
  const broken = [...checkTileRules(map, cfg), ...checkMapDerived(map, cfg, derived)];
  if (map.width * map.height === 0) return broken;
  for (const mode of ['auto', 'ordered'] as PathMode[]) {
    const grid = navGrid(map, cfg, derived, mode);
    for (const [start, goal] of layout(seed).probes) broken.push(...checkPathOptimal(map, cfg, start, goal, findPath(grid, start, goal), mode));
  }
  return broken;
}

let failures = 0;

function runTo(world: World, seed: number, until: number): World {
  while (world.clock.tick < until && !world.over) {
    const before = { ...world.clock };
    const commands = script(seed, world.clock.tick);
    sim.step(world, commands);
    const broken = [...checkClockStep(before, world.clock, cfg.tickRate), ...checkMapState(world.state.map, cfg)];
    const read = before.tick === 0 || !NO_READ_PHASES.has(phaseOf(seed, before.tick));
    if (commands.length > 0 && read) broken.push(...mapChecks(world, seed));
    if (broken.length > 0) {
      failures++;
      console.log(`FAIL seed ${seed} tick ${before.tick}: ${broken.join('; ')}`);
    }
  }
  return world;
}

function engine(seed: number): boolean {
  const a = hashWorld(runTo(sim.createWorld(seed), seed, ticks));
  const b = hashWorld(runTo(sim.createWorld(seed), seed, ticks));

  const half = runTo(sim.createWorld(seed), seed, Math.floor(ticks / 2));
  const restored = runTo(loadWorld(saveWorld(half), cfg.version), seed, ticks);
  const c = hashWorld(restored);

  const recWorld = sim.createWorld(seed);
  const rec = new Recorder(sim, recWorld);
  while (recWorld.clock.tick < ticks && !recWorld.over) rec.step(script(seed, recWorld.clock.tick));
  const d = hashWorld(replay(sim, rec.log));

  const ok = a === b && a === c && a === d;
  console.log(`${ok ? 'ok  ' : 'FAIL'} seed ${seed}: run ${a} rerun ${b} save/load ${c} replay ${d}`);
  return ok;
}

// ---- the battle

/** Hours of four seconds, otters that outlast the mischief, and a dark day that comes soon. */
function quick(config: GameConfig, era: Partial<GameConfig['battle']['era']>): GameConfig {
  const { battle } = config;
  const { day } = battle;
  return {
    ...config,
    battle: {
      ...battle,
      time: { ...battle.time, hourSeconds: 4 },
      era: { ...battle.era, ...era },
      structures: Object.fromEntries(Object.entries(battle.structures).map(([id, x]) => [id, { ...x, buildSeconds: x.buildSeconds / 8 }])),
      otter: { ...battle.otter, hp: 20 * battle.otter.hp },
      // Something is found out in every run, and pieces do not take a day of these short hours.
      research: Object.fromEntries(Object.entries(battle.research).map(([id, p]) => [id, { ...p, hours: p.hours / 8 }])),
      // A generator that can be raised at once, and carries a module more from the start: `growing` below plays by the real cap.
      growth: { ...battle.growth, tiers: battle.growth.tiers.map((x) => ({ ...x, seconds: x.seconds / 8, modules: x.modules + 1 })) },
      start: { ...battle.start, research: [...new Set([...battle.start.research, ...battle.growth.tiers.map((x) => x.needs).filter((x) => x !== '')])] },
      objects: Object.fromEntries(Object.entries(battle.objects).map(([id, o]) => [id, o.device?.recipes && !o.device.dishes ? { ...o, device: { ...o.device, recipes: Object.fromEntries(Object.entries(o.device.recipes).map(([item, r]) => [item, { ...r, seconds: Math.min(r.seconds, 4) }])) } } : o])),
      // They collapse soon and are up again soon, so that every run sees care.
      day: { ...day, malnutrition: { ...day.malnutrition, fillHours: 12, fadeHours: 6 }, exhaustion: { ...day.exhaustion, fillHours: 6, cureHours: 6 }, module: { ...day.module, buildSeconds: 6, wallShare: 0 } },
    },
  };
}
// In the longer one an otter goes down.
const QUICK = [quick(battleConfig, { lightDays: 1, darkDays: 0.5 }), quick(START_CONFIGS.lastDay, { darkDays: 0.25 })];
const battleSeeds = Math.max(2, Math.ceil(seeds * 0.75));
const battleTicks = Math.round((ticks * 5) / 3);
const accepted = new Set<string>();
/** What the runs went through. */
const seen = { found: false, refined: false, parts: false, pieces: false, mixed: false, shortage: false, raised: false, chase: false, grace: false, dark: false, light: false, down: false, up: false };

function battleTo(battle: Sim, world: World, seed: number, until: number): World {
  const watch = new StuckWatch(battle.config);
  while (world.clock.tick < until && !world.over) {
    const b = world.state.battle;
    if (!b) throw new Error('no battle');
    const before = { ...world.clock };
    const mark = markBattle(b, world, battle.config);
    const home = homeInRaid(readBattle(battle, world));
    const commands = monkey(world, battle.config, seed);
    const { rejected, events } = battle.step(world, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    for (const e of events) {
      if (e.type === 'turrets.power' && e.turrets.some((x) => x.power === 'off')) seen.shortage = true;
      else if (e.type === 'research.done') seen.found = true;
      else if (e.type === 'generator.upgraded') seen.raised = true;
      else if (e.type === 'device.made' && e.item === 'chemfuel') seen.refined = true;
      else if (e.type === 'device.made' && e.item === 'component') seen.parts = true;
      else if (e.type === 'device.made' && battle.config.battle.items[e.item]?.piece) seen.pieces = true;
      else if (e.type === 'era.dark') seen.dark = true;
      else if (e.type === 'era.grace') seen.grace = true;
      else if (e.type === 'era.light') seen.light = true;
      else if (e.type === 'otter.down') seen.down = true;
      else if (e.type === 'otter.up') seen.up = true;
    }
    if (b.travel.phase === 'moving' && b.monsters.length > 0) seen.chase = true;
    // A piece on the fire that is worth more than one of raw fuel.
    if (b.fuel.fire > hourTicks(battle.config)) seen.mixed = true;
    const broken = [
      ...checkClockStep(before, world.clock, battle.config.tickRate),
      ...checkBattle(world, battle.config, true, watch.known),
      ...checkBattleStep(mark, world, battle.config),
      ...checkMaking(mark, events, world, battle.config),
      ...checkHeat(mark, events, world, battle.config),
      ...watch.check(world),
      ...checkFaults(events),
      ...checkStrikes(events, battle.config),
      ...checkPower(events, world, battle.config),
      ...checkHome(mark, readBattle(battle, world) as Board),
      ...checkShares(home, readBattle(battle, world)),
    ];
    if (world.clock.tick % 900 === 0) {
      const { map } = world.state;
      broken.push(...checkMapState(map, battle.config), ...checkMapDerived(map, battle.config, battle.derived(world).map));
    }
    if (broken.length > 0) {
      failures++;
      console.log(`FAIL battle seed ${seed} tick ${before.tick}: ${broken.join('; ')}`);
    }
  }
  return world;
}

/**
 * The same game in the hands of a player who pauses for every order: each is carried out by itself without a tick, and the game is
 * saved and loaded between the orders and the rest of their tick. Returns the hash at the end and that of the replay.
 */
function pausing(battle: Sim, seed: number, until: number): [string, string] {
  const { version, tickRate } = battle.config;
  let world = battle.createWorld(seed);
  let rec = new Recorder(battle, world);
  let loadedAt = 0;
  const known = nothingKnown();
  while (world.clock.tick < until && !world.over) {
    const commands = monkey(world, battle.config, seed);
    for (const command of commands) {
      const before = { ...world.clock };
      const broken = checkBattleOrder(world, () => rec.order([command]));
      broken.push(...checkClockOrder(before, world.clock), ...checkBattle(world, battle.config, false, known));
      if (broken.length === 0) continue;
      failures++;
      console.log(`FAIL battle seed ${seed} tick ${before.tick}, ${command.type} without a tick: ${broken.join('; ')}`);
    }
    if (commands.length > 0 && world.clock.tick - loadedAt > 15 * tickRate) {
      loadedAt = world.clock.tick;
      // A record that ends in the pause; only early in a run, or it takes too long.
      if (loadedAt < 60 * tickRate && hashWorld(replay(battle, rec.log)) !== hashWorld(world)) {
        failures++;
        console.log(`FAIL battle seed ${seed} tick ${loadedAt}: a record made in the pause ends in another world`);
      }
      world = loadWorld(saveWorld(world), version);
      rec = new Recorder(battle, world, rec.log);
    }
    rec.step();
  }
  return [hashWorld(world), hashWorld(replay(battle, rec.log))];
}

/** The game of the monkey: odd ones start rich. Four runs of the same orders, which have to end in one world. */
const played = (i: number): Part[] => {
  const seed = 2000 + i * 7919;
  const battle = createGameSim(QUICK[i % 2] as GameConfig);
  const run = (): string[] => [hashWorld(battleTo(battle, battle.createWorld(seed), seed, battleTicks))];
  return [
    run,
    // Again, where another game was played before: whatever a game leaves behind outside its world shows here.
    () => {
      const n = (i + 1) % battleSeeds;
      const other = createGameSim(QUICK[n % 2] as GameConfig);
      battleTo(other, other.createWorld(2000 + n * 7919), 2000 + n * 7919, Math.round(battleTicks / 10));
      return run();
    },
    // Saved and loaded every few seconds, so that a load falls into every kind of moment.
    () => {
      let loaded = battle.createWorld(seed);
      for (let t = 450; t < battleTicks + 450; t += 450) loaded = loadWorld(saveWorld(battleTo(battle, loaded, seed, Math.min(t, battleTicks))), battle.config.version);
      return [hashWorld(loaded)];
    },
    // Recorded by a player who pauses for every order.
    () => pausing(battle, seed, battleTicks),
  ];
};
function sameEnd(seed: number, [a, b, c, d, e]: string[]): boolean {
  const ok = a !== undefined && [b, c, d, e].every((x) => x === a);
  console.log(`${ok ? 'ok  ' : 'FAIL'} battle seed ${seed}: run ${a} rerun ${b} save/load ${c} orders in a pause ${d} replay ${e}`);
  return ok;
}
/**
 * A save in the middle of a day, with racks holding several kinds of goods and then told not to take these any more. The game goes on
 * beside its loaded copy with the same commands, and the two are compared every second: goods must be carried away in
 * the same order, however they came to lie in the rack.
 */
function mixedRacks(seed: number): boolean {
  const battle = createGameSim(START_CONFIGS.lastDay);
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const at = (x: number, y: number): TileIndex => (b.deck.y + y) * world.state.map.width + b.deck.x + x;
  battle.step(world, [
    // Out of reach of the others, which are set together.
    { type: 'build.place', def: 'materialRack', tile: at(1, 5), turned: false },
  ]);
  for (let i = 0; i < 60 * tickRate && b.jobs.length > 0; i++) battle.step(world, []);
  const mixed = b.objects.filter((o) => (numbers.objects[o.def]?.rackVolume ?? 0) > 0 && Object.keys(b.stock[String(o.tile)] ?? {}).length > 1);
  if (b.jobs.length > 0 || mixed.length === 0) throw new Error(`seed ${seed}: no rack with several kinds of goods`);
  const copy = loadWorld(saveWorld(world), version);
  const off = mixed.flatMap((o) => Object.keys(b.stock[String(o.tile)] ?? {}).map((item): GameCommand => ({ type: 'rack.accept', tile: o.tile, item, on: false })));
  for (let i = 0; i < 90 * tickRate; i++) {
    battle.step(world, i === 0 ? off : []);
    battle.step(copy, i === 0 ? off : []);
    if (i % tickRate !== 0 || hashWorld(world) === hashWorld(copy)) continue;
    console.log(`FAIL mixed racks, seed ${seed}: the loaded game goes its own way ${i} ticks after the load`);
    return false;
  }
  console.log(`ok   mixed racks, seed ${seed}: game and loaded copy agree for 90 s`);
  return true;
}

/**
 * A base that grows, planned, paid for and done for certain: the generator raised to its next tier, a third module, and
 * a rig on it. The runs above do so only when luck has it. The game is saved and loaded every second, and compared with
 * one that is not.
 */
function growing(seed: number): boolean {
  const { day, growth, start, raids } = battleConfig.battle;
  const needs = growth.tiers.map((x) => x.needs).filter((x) => x !== '');
  // A field that a rig empties within the run, and short hours.
  const battle = createGameSim({ ...battleConfig, battle: { ...battleConfig.battle, time: { ...battleConfig.battle.time, hourSeconds: 10 }, growth: { ...growth, fieldHolds: 8, tiers: growth.tiers.map((x) => ({ ...x, seconds: x.seconds / 4 })) }, day: { ...day, module: { ...day.module, buildSeconds: day.module.buildSeconds / 4 } }, raids: { ...raids, on: false }, start: { ...start, research: needs } } });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  // The rig of the start stands on a field from the first tick on.
  {
    const b = world.state.battle as BattleState;
    const { map } = world.state;
    const rig = b.objects.find((o) => numbers.objects[o.def]?.onHull);
    const [f] = fieldsOnMap(numbers, seed, b, map.width, map.height);
    if (rig && f) {
      b.travel.x += Math.floor(f.midX / 2) - (rig.tile % map.width);
      b.travel.y += Math.floor(f.midY / 2) - Math.floor(rig.tile / map.width);
      crush(numbers, seed, b, map.width);
      battle.dropDerived(world);
    }
  }
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL a growing base, seed ${seed}: ${why}`);
    return false;
  };
  const RIG = Object.keys(numbers.objects).find((id) => numbers.objects[id]?.onHull) as string;
  const rigs = (b: BattleState): number => b.objects.filter((o) => o.def === RIG).length;
  const planned = (b: BattleState, kind: string, layer: string): boolean => b.jobs.some((j) => j.kind === kind && j.layer === layer);
  let joint = -1;
  const first = rigs(world.state.battle as BattleState);
  /** The next step, on whatever place takes it: the others are refused. */
  const next = (b: BattleState): GameCommand[] => {
    const { deck } = b;
    const { width } = world.state.map;
    if (b.tier === 1) return planned(b, 'upgrade', 'object') ? [] : [{ type: 'generator.upgrade' }];
    // The cut of the core: no module is inside before it is walled up.
    const holes = start.gaps.map(({ x, y }) => (deck.y + y) * width + deck.x + x).filter((tile) => !world.state.map.base[String(tile)] && !b.jobs.some((j) => j.tile === tile));
    if (holes.length > 0) return holes.map((tile) => ({ type: 'build.place', def: 'wall', tile, turned: false }));
    const more = (): GameCommand[] => {
      if (planned(b, 'build', 'deck')) return [];
      return [[0, -deck.size], [0, deck.size], [deck.size, 0], [-deck.size, 0]].map(([x, y]) => ({ type: 'module.place', tile: (deck.y + (y as number)) * width + deck.x + (x as number) }));
    };
    if (b.joined.length === numbers.start.modules.length) return more();
    if (b.jobs.some((j) => j.def === RIG)) return [];
    const m = b.joined[numbers.start.modules.length] ?? deck;
    const middle = deck.size >> 1;
    // The new module comes with walls all around: a door out of the core first.
    const door = (deck.y + middle + Math.sign(m.y - deck.y) * middle) * width + deck.x + middle + Math.sign(m.x - deck.x) * middle;
    if (world.state.map.base[String(door)]?.def !== 'door') return b.jobs.some((j) => j.tile === door) ? [] : [{ type: 'build.place', def: 'door', tile: door, turned: false }];
    if (rigs(b) > first) {
      if (b.joined.length < (growth.tiers[b.tier - 1]?.modules ?? 0) - 1) return more();
      // At last a wall between the core and the new module comes down.
      joint = door + (m.x === deck.x ? 1 : width);
      return b.jobs.some((j) => j.tile === joint) || !world.state.map.base[String(joint)] ? [] : [{ type: 'demolish.order', tile: joint }];
    }
    return [[0, middle], [middle, 0], [deck.size - 1, middle], [middle, deck.size - 1]].map(([x, y]) => ({ type: 'build.place', def: RIG, tile: (m.y + (y as number)) * width + m.x + (x as number), turned: false }));
  };
  const limit = 12 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate;
  const known = nothingKnown();
  for (let i = 0; i < limit; i++) {
    const b = world.state.battle as BattleState;
    const commands = i % tickRate === 0 ? next(b) : [];
    // Goods come as fast as they are used up.
    if (i % (10 * tickRate) === 5) {
      const lying = (item: string): number => Object.values(b.stock).reduce((sum, x) => sum + (x[item] ?? 0), 0);
      for (const j of b.jobs) for (const item of Object.keys(j.cost)) if ((j.cost[item] ?? 0) - (j.got[item] ?? 0) > lying(item) && !commands.some((c) => c.type === 'debug.goods' && c.item === item)) commands.push({ type: 'debug.goods', item, amount: 25 });
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    if (events.some((e) => e.type === 'generator.upgraded')) seen.raised = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
      copy = loadWorld(saveWorld(copy), version);
    }
    const dry = Object.values(b.land.pumped).some((n) => n >= numbers.growth.fieldHolds);
    if (rigs(b) > first && b.joined.length === (growth.tiers[b.tier - 1]?.modules ?? 0) - 1 && dry && joint >= 0 && !world.state.map.base[String(joint)]) {
      console.log(`ok   a growing base, seed ${seed}: tier ${b.tier}, ${1 + b.joined.length} modules, ${rigs(b)} rigs, a field emptied and a wall between two modules taken down after ${Math.round(i / tickRate)} s, game and loaded copy agree`);
      return true;
    }
  }
  return fail('never done');
}

/**
 * A great lode beside the machine, marked as a whole and dug out to the last piece: the runs above are nowhere near one.
 * The game is saved and loaded every second, and compared with one that is not.
 */
function mined(seed: number): boolean {
  const { land, terrain, raids } = battleConfig.battle;
  // As much as the racks of the start take: nobody builds here.
  const { lodes } = land;
  const rich = terrain[lodes.def];
  if (!rich) return false;
  const battle = createGameSim({ ...battleConfig, battle: { ...battleConfig.battle, terrain: { ...terrain, [lodes.def]: { ...rich, amount: 1 } }, raids: { ...raids, on: false } } });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  const b0 = world.state.battle as BattleState;
  const { width } = world.state.map;
  const { size } = b0.deck;
  const lode = nearestLode(numbers, seed, b0, { x: b0.deck.x, y: b0.deck.y, w: size, h: size });
  const fail = (why: string): boolean => {
    console.log(`FAIL a great lode, seed ${seed}: ${why}`);
    return false;
  };
  if (!lode) return fail('there is none');
  b0.travel.x = lode.x - b0.deck.x;
  b0.travel.y = lode.y - b0.deck.y - size - 5;
  crush(numbers, seed, b0, width);
  battle.dropDerived(world);
  let copy = loadWorld(saveWorld(world), version);
  const tiles = lode.tiles.map((t) => (t.y - b0.travel.y) * width + t.x - b0.travel.x);
  const known = nothingKnown();
  for (let i = 0; i < 4 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const commands: GameCommand[] = i === tickRate ? [{ type: 'dig.mark', tiles, on: true }] : [];
    const mark = markBattle(b, world, battle.config);
    const { rejected } = battle.step(world, commands);
    battle.step(copy, commands);
    if (rejected.length > 0) return fail(`the order is refused: ${rejected[0]?.reason}`);
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (leftInLode(numbers, b, lode) === 0) {
      console.log(`ok   a great lode, seed ${seed}: ${tiles.length} tiles dug out after ${Math.round(i / tickRate)} s, game and loaded copy agree`);
      return true;
    }
  }
  return fail(`${leftInLode(numbers, world.state.battle as BattleState, lode)} pieces are still in it`);
}

/**
 * Raw fuel dug by hand on a field that is soon empty, until more has come out than it held, and then the machine drives off, which ends the order. Saved and loaded every second.
 */
function dugByHand(seed: number): boolean {
  const { growth, raids } = battleConfig.battle;
  const holds = 12;
  const battle = createGameSim({ ...battleConfig, battle: { ...battleConfig.battle, growth: { ...growth, fieldHolds: holds }, raids: { ...raids, on: false } } });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  const b0 = world.state.battle as BattleState;
  const { width } = world.state.map;
  const { size } = b0.deck;
  const fail = (why: string): boolean => {
    console.log(`FAIL raw fuel dug by hand, seed ${seed}: ${why}`);
    return false;
  };
  const f = nearestField(numbers, seed, b0, { x: b0.deck.x, y: b0.deck.y, w: size, h: size });
  if (!f) return fail('there is no field');
  b0.travel.x = Math.floor(f.midX / 2) - b0.deck.x - (size >> 1);
  b0.travel.y = Math.floor((f.midY - f.h) / 2) - b0.deck.y - size - 2;
  crush(numbers, seed, b0, width);
  // No rig: all of it comes out of paws.
  b0.objects = b0.objects.filter((o) => !numbers.objects[o.def]?.onHull);
  for (const o of b0.otters) o.marks.mining = 'first';
  battle.dropDerived(world);
  let copy = loadWorld(saveWorld(world), version);
  const known = nothingKnown();
  // Four tiles of the field: when it is empty the same ones are bare ground.
  const tiles = Array.from({ length: 40 }, (_, i) => (b0.deck.y + size + 1 + (i >> 1)) * width + b0.deck.x + (size >> 1) + (i % 2)).filter((tile) => inField(f, (tile % width) + b0.travel.x, Math.floor(tile / width) + b0.travel.y)).slice(0, 4);
  let gone = false;
  for (let i = 0; i < 8 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const dug = b.dug[numbers.land.bare.item] ?? 0;
    const commands: GameCommand[] = i === tickRate ? [{ type: 'dig.mark', tiles, on: true }] : [];
    // One of them is sent there.
    if (i === 2 * tickRate) commands.push({ type: 'otter.do', otter: (b.otters[1] as BattleState['otters'][number]).id, tile: tiles[0] as TileIndex });
    if (!gone && dug > holds + 6) commands.push({ type: 'travel.set', moving: true });
    const mark = markBattle(b, world, battle.config);
    const { rejected } = battle.step(world, commands);
    battle.step(copy, commands);
    if (rejected.length > 0) return fail(`an order is refused: ${rejected[0]?.reason}`);
    if (commands.some((c) => c.type === 'travel.set')) gone = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (gone && b.travel.phase === 'moving') {
      if (Object.keys(b.land.marked).length > 0) return fail('something is still marked on the road');
      if (Object.values(b.land.pumped).reduce((sum, n) => sum + n, 0) < holds) return fail('the field is not empty');
      console.log(`ok   raw fuel dug by hand, seed ${seed}: a field of ${holds} emptied and ${dug - holds} out of the bare ground after ${Math.round(i / tickRate)} s, game and loaded copy agree`);
      return true;
    }
  }
  return fail('never done');
}

/**
 * The dark finds the machine standing: it drives off while there is time, stands once more, drives off again and comes out into
 * the light. Whether a run above ever stands in the dark is luck. The game is saved and loaded every second, in the grace, too.
 */
function standing(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const battle = createGameSim({ ...base, battle: { ...base.battle, raids: { ...base.battle.raids, on: false } } });
  const { tickRate, version, battle: numbers } = battle.config;
  const { era, travel, time } = numbers;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const known = nothingKnown();
  const drive = (moving: boolean): GameCommand => ({ type: 'travel.set', moving });
  // It waits for a third of the grace, and drives as long as that takes in between.
  const wait = Math.round((era.graceSeconds * tickRate) / 3);
  const went = { loaded: 0, stood: 0, dark: false, light: false };
  let since = 0;
  const fail = (why: string): boolean => {
    console.log(`FAIL standing in the dark, seed ${seed}: ${why}`);
    return false;
  };
  for (let i = 0; i < 3 * time.hoursPerDay * time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const { phase } = b.travel;
    since++;
    const commands: GameCommand[] = [];
    if (b.era.dark && since > wait) {
      if (phase === 'anchored' && !b.travel.leaving) commands.push(drive(true));
      else if (phase === 'moving' && went.stood === 1 && since > wait + travel.foldSeconds * tickRate) commands.push(drive(false));
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    if (rejected.length > 0) return fail(`the order is refused: ${rejected[0]?.reason}`);
    for (const c of commands) accepted.add(c.type);
    if (commands.length > 0) since = 0;
    for (const e of events) {
      if (e.type === 'era.dark') went.dark = true;
      else if (e.type === 'era.light') went.light = true;
      else if (e.type === 'era.grace') [went.stood, since] = [went.stood + 1, 0];
    }
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    if (b.era.grace >= 0) went.loaded++;
    copy = loadWorld(saveWorld(copy), version);
    if (!went.light) continue;
    if (went.stood < 2 || went.loaded < 2 || !went.dark) return fail(`stood ${went.stood} times, loaded ${went.loaded} times meanwhile`);
    Object.assign(seen, { grace: true, dark: true, light: true });
    console.log(`ok   standing in the dark, seed ${seed}: ${went.stood} times, loaded ${went.loaded} times meanwhile, in the light after ${i / tickRate} s, game and loaded copy agree`);
    return true;
  }
  return fail('the light never came');
}

/** One that is down and carried to a bed on order until it is up again: in the runs above whoever falls in a raid seldom gets up. */
function rescued(seed: number): boolean {
  const battle = createGameSim(START_CONFIGS.lastDay);
  const world = battle.createWorld(seed);
  const b = world.state.battle as BattleState;
  const [helper, patient] = b.otters;
  if (!helper || !patient) throw new Error('nobody aboard');
  Object.assign(patient, { down: true, exhaustion: 1, rest: 0 });
  let copy = loadWorld(saveWorld(world), battle.config.version);
  const help: GameCommand = { type: 'otter.help', otter: helper.id, patient: patient.id };
  for (let i = 0; i < 48 * battle.config.battle.time.hourSeconds * battle.config.tickRate && !world.over; i++) {
    const { rejected, events } = battle.step(world, i === 0 ? [help] : []);
    battle.step(copy, i === 0 ? [help] : []);
    if (i === 0 && rejected.length === 0) accepted.add(help.type);
    if (i % battle.config.tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) break;
      copy = loadWorld(saveWorld(copy), battle.config.version);
    }
    if (!events.some((e) => e.type === 'otter.up' && e.otter === patient.id)) continue;
    seen.up = true;
    console.log(`ok   a rescue, seed ${seed}: up after ${Math.round(i / battle.config.tickRate)} s, game and loaded copy agree`);
    return true;
  }
  console.log(`FAIL a rescue, seed ${seed}: the loaded game goes its own way, or nobody got up`);
  return false;
}

/** The gun that takes a block of walls. */
const LARGE = 'autocannon';

/**
 * From a workbench and a research bench to a turret, a mortar, a flame turret and an autocannon on the wall and a machine that drives on refined fuel: what the runs above are too rough and
 * too short for. Between the few orders that lead there it gets the random ones that belong to it. The game is saved and
 * loaded every second, and compared with one that is not.
 */
function growth(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start } = base.battle;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...base.battle.time, hourSeconds: 8 },
      start: { ...start, research: [...start.research, LARGE], objects: [...start.objects, { def: 'workbench', x: -5, y: 3, turned: false }, { def: 'researchBench', x: -5, y: 5, turned: false }], goods: { ...start.goods, shale: 60, steel: 160 }, fuel: 40 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL growth, seed ${seed}: ${why}`);
    return false;
  };
  const mine = new Set<GameCommand['type']>(['research.choose', 'research.line', 'target.set', 'device.power', 'otter.mark', 'otter.do', 'object.move']);
  const went = { found: false, refined: false, parts: false, pieces: false, large: false, mixed: false, rounds: false, loaded: false };
  /** Has the flame turret had its fuel since the last time that it was looked at? */
  let paid = false;
  const limit = 8 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate;
  const known = nothingKnown();
  for (let i = 0; i < limit; i++) {
    const b = world.state.battle as BattleState;
    const at = (x: number, y: number): TileIndex => (b.deck.y + y) * world.state.map.width + b.deck.x + x;
    const commands = monkey(world, battle.config, seed).filter((c) => mine.has(c.type));
    // The stove begins with the other dish.
    const stove = b.objects.find((o) => numbers.objects[o.def]?.device?.dishes);
    if (i === 0 && stove) commands.push({ type: 'device.make', object: stove.id, item: numbers.objects[stove.def]?.device?.makes.find((x) => x !== stove.makes) ?? '' });
    if (i % (10 * tickRate) === 0) {
      // What random orders have switched off or taken away is put right again.
      for (const o of b.objects) if (numbers.objects[o.def]?.device && !numbers.objects[o.def]?.onHull) commands.push({ type: 'device.power', object: o.id, on: true });
      for (const o of b.otters) commands.push({ type: 'otter.mark', otter: o.id, column: 'crafting', mark: 'normal' }, { type: 'otter.mark', otter: o.id, column: 'research', mark: 'normal' }, { type: 'otter.mark', otter: o.id, column: 'construction', mark: 'first' });
      if (!b.research.done.includes('refinery')) commands.push({ type: 'research.choose', project: 'refinery' });
      else if (![...b.objects, ...b.jobs].some((o) => o.def === 'refinery')) commands.push({ type: 'debug.goods', item: 'steel', amount: 60 }, ...[at(-2, 5), at(-8, 2), at(6, 3)].map((tile): GameCommand => ({ type: 'build.place', def: 'refinery', tile, turned: false })));
      // One turret of each kind, from the plan to the wall; what they are made of falls from the sky.
      for (const [def, x] of [['turret', 5], ['mortar', 6], ['flame', 7]] as const) if (!went.pieces && !world.state.map.mount[String(at(x, 0))] && !b.jobs.some((j) => j.tile === at(x, 0))) commands.push({ type: 'debug.goods', item: 'steel', amount: 75 }, { type: 'build.place', def, tile: at(x, 0), turned: false });
      commands.push({ type: 'target.set', item: 'chemfuel', way: 'stock', amount: 60 }, { type: 'target.set', item: 'component', way: 'stock', amount: went.large ? 0 : 6 }, { type: 'target.set', item: 'turret', way: 'count', amount: went.large ? 0 : 2 });
      // The new turrets are empty: rounds for them, once the bench is done with the guns.
      if (went.large) commands.push({ type: 'target.set', item: 'mortar', way: 'count', amount: 0 }, { type: 'target.set', item: 'steelRound', way: 'stock', amount: 900 });
      if (went.large && !went.rounds) commands.push(...(['steel', 'shale'] as const).filter((item) => total(b, item) < 40).map((item): GameCommand => ({ type: 'debug.goods', item, amount: 40 })));
      // And the large gun on walls of its own, with more steel as long as the bench waits for it.
      const large = Object.values(world.state.map.mount).some((m) => m.def === LARGE);
      if (went.pieces && !large && total(b, 'steel') < (numbers.objects.workbench?.device?.recipes?.[LARGE]?.takes.steel ?? 0)) commands.push({ type: 'debug.goods', item: 'steel', amount: 75 });
      if (went.pieces && !large && !b.jobs.some((j) => j.def === LARGE)) commands.push({ type: 'debug.goods', item: 'stone', amount: 20 }, ...largeGun(world, battle.config, LARGE));
      // Plain ground gives too little shale for a flame turret in this time.
      if (!went.pieces && !Object.values(b.stock).some((x) => (x.shale ?? 0) > 0)) commands.push({ type: 'debug.goods', item: 'shale', amount: 25 });
      // The generator takes all shale before the refinery gets any more: what the flame turret lacks falls from the sky too.
      const inside = b.objects.reduce((n, o) => n + (numbers.objects[o.def]?.fuelStore ? (o.holds.chemfuel ?? 0) : 0), 0);
      const lacks = (numbers.objects.workbench?.device?.recipes?.flame?.takes.chemfuel ?? 0) - total(b, 'chemfuel') + inside;
      if (went.refined && !went.pieces && lacks > 0) commands.push({ type: 'debug.goods', item: 'chemfuel', amount: lacks });
      if (!went.refined && b.objects.some((o) => o.def === 'refinery') && total(b, 'shale') < 160) commands.push({ type: 'debug.goods', item: 'shale', amount: 60 });
      // The flame turret has taken its refined fuel: more shale for what the machine is to drive on, unless some is aboard. Raw shale burns first.
      if (went.pieces && !paid && inside === 0) commands.push({ type: 'debug.goods', item: 'shale', amount: 60 });
      // Only a generator of the second tier burns refined fuel. It is told to leave it, and then to take it again.
      if (went.pieces && b.tier === 1 && !b.jobs.some((j) => j.kind === 'upgrade')) commands.push(...Object.entries(numbers.growth.tiers[1]?.cost ?? {}).map(([item, amount]): GameCommand => ({ type: 'debug.goods', item, amount })), { type: 'generator.upgrade' });
      if (b.tier > 1 && b.fuel.choice === 'rawOnly') commands.push({ type: 'fuel.choose', choice: 'refinedFirst' });
      else if (b.tier > 1 && !accepted.has('fuel.choose')) commands.push({ type: 'debug.goods', item: 'chemfuel', amount: 20 }, { type: 'fuel.choose', choice: 'rawOnly' });
      if (!b.fuel.running) commands.push({ type: 'generator.start' });
      paid = went.pieces;
      if (went.refined && went.pieces && b.travel.phase === 'anchored') commands.push({ type: 'travel.steer', dx: 1, dy: 0 });
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    if (events.some((e) => e.type === 'research.done')) went.found = true;
    if (events.some((e) => e.type === 'device.made' && e.item === 'component')) went.parts = true;
    if (events.some((e) => e.type === 'device.made' && e.item === 'chemfuel')) went.refined = true;
    if (events.some((e) => e.type === 'device.made' && e.item === 'steelRound')) went.rounds = true;
    if (events.some((e) => e.type === 'turret.loaded')) went.loaded = true;
    went.pieces ||= [5, 6, 7].every((x) => world.state.map.mount[String(at(x, 0))]);
    went.large ||= Object.values(world.state.map.mount).some((m) => m.def === LARGE);
    if (b.fuel.fire > hourTicks(battle.config)) went.mixed = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
      copy = loadWorld(saveWorld(copy), version);
    }
    if (world.over || !Object.values(went).every(Boolean)) {
      if (world.over) return fail(`over: ${world.over.reason}`);
      continue;
    }
    Object.assign(seen, went);
    console.log(`ok   growth, seed ${seed}: turret, mortar, flame turret and autocannon mounted, drives on refined fuel after ${Math.round(i / tickRate)} s, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

/**
 * The big raid of the third start against flame turrets: shells, heat and fire, saved and loaded every second. Now and then the
 * turrets and the otters are sent to one monster by hand, together or one alone, and left to themselves again, and the flame
 * turrets are pointed at the ground where one stands; a second run gets the same orders.
 */
function fire(seed: number): boolean {
  const battle = createGameSim(START_CONFIGS.bigRaid);
  const { tickRate, version } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const again = battle.createWorld(seed);
  const kills = new Set<string>();
  let hot = 0;
  let rests = 0;
  let scorched = 0;
  const known = nothingKnown();
  let sent = 0;
  let shots = 0;
  let held = 0;
  for (let i = 0; i < 180 * tickRate && !world.over; i++) {
    const b = world.state.battle as BattleState;
    const commands: GameCommand[] = b.raid && !b.leverDown ? [{ type: 'lever.set', down: true }] : [];
    const { mount } = world.state.map;
    const guns = Object.keys(mount).filter((key) => battle.config.battle.weapons[mount[key]?.def ?? '']?.byHand).map(Number);
    if (i % tickRate === 7 && guns.length > 0 && b.monsters.length > 0) {
      const turn = Math.floor(i / tickRate);
      commands.push({ type: 'turret.aim', tiles: turn % 3 === 0 ? guns.slice(0, 1) : guns, monster: turn % 5 === 4 ? NOBODY : (b.monsters[(turn * 7) % b.monsters.length]?.id ?? NOBODY) });
    }
    if (i % (3 * tickRate) === 17 && guns.length > 0 && b.monsters.length > 0) {
      const at = b.monsters[(Math.floor(i / tickRate) * 5) % b.monsters.length] as BattleState['monsters'][number];
      commands.push({ type: 'turret.hold', tiles: guns, place: at.y * world.state.map.width + at.x });
    }
    // The otters too, all of them or the first alone, at one of those that can be hit.
    if (i % tickRate === 11 && b.monsters.length > 0) {
      const turn = Math.floor(i / tickRate);
      const board = readBattle(battle, world);
      const ids = b.otters.map((o) => o.id);
      const hit = board ? b.monsters.filter((m) => ids.some((id) => shootProblem(board, id, m.id) === null)) : [];
      commands.push({ type: 'otter.aim', otters: turn % 3 === 0 ? ids.slice(0, 1) : ids, monster: turn % 5 === 4 ? NOBODY : (hit[turn % hit.length]?.id ?? NOBODY) });
    }
    const mark = markBattle(b, world, battle.config);
    const health = new Map(b.monsters.map((m) => [m.id, m.hp]));
    const { events, rejected } = battle.step(world, commands);
    battle.step(copy, commands);
    battle.step(again, JSON.parse(JSON.stringify(commands)) as GameCommand[]);
    if (commands.some((c) => c.type === 'turret.aim') && !rejected.some((r) => r.command.type === 'turret.aim')) {
      accepted.add('turret.aim');
      sent++;
    }
    if (commands.some((c) => c.type === 'turret.hold') && !rejected.some((r) => r.command.type === 'turret.hold')) {
      accepted.add('turret.hold');
      held++;
    }
    if (commands.some((c) => c.type === 'otter.aim') && !rejected.some((r) => r.command.type === 'otter.aim')) {
      accepted.add('otter.aim');
      shots++;
    }
    for (const e of events) if (e.type === 'monster.died') kills.add(e.weapon);
    for (const e of events) if (e.type === 'flame' && e.last) rests++;
    // Who loses health in a tick without a single shot or shell loses it to the burning.
    if (!events.some((e) => e.type === 'shot' || e.type === 'shell.landed')) for (const m of b.monsters) if (m.hp < (health.get(m.id) ?? m.hp)) scorched++;
    hot = Math.max(hot, ...b.monsters.map((m) => m.heat));
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) {
      console.log(`FAIL fire, seed ${seed}, tick ${i}: ${broken.join('; ')}`);
      return false;
    }
    if (i % tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) {
        console.log(`FAIL fire, seed ${seed}: the loaded game goes its own way ${i} ticks after the start`);
        return false;
      }
      copy = loadWorld(saveWorld(copy), version);
    }
    if (b.records.length > 0 && !b.raid) break;
  }
  const { burns, softens } = battle.config.battle.heat;
  if (hashWorld(world) !== hashWorld(again)) {
    console.log(`FAIL fire, seed ${seed}: the same orders end in another game`);
    return false;
  }
  // Burning is a trickle [director 2026-12-25] that need not kill anybody in these raids; that it can is tested in heat.test.ts.
  const met = scorched > 0 && rests > 0 && hot > Math.max(softens.to, burns.from) && sent > 0 && shots > 0 && held > 0;
  console.log(`${met ? 'ok  ' : 'FAIL'} fire, seed ${seed}: up to ${Math.round(hot)} degrees, ${rests} rests, ${sent} orders by hand and ${shots} for otters, burning alone hurt in ${scorched} cases, kills by ${[...kills].sort().join(', ')}, game and loaded copy agree`);
  return met;
}

/**
 * Fighting on the move, for certain: in the big raid of the third start the machine departs and anchors again and again, with the
 * lever down and up, runs dry once and is started again. Turrets and otters fire on the road, shells go with the hull and stay
 * with the ground, and orders by hand are given in every phase. Saved and loaded every second; a second run gets the same orders.
 */
function riding(seed: number): boolean {
  const base = START_CONFIGS.bigRaid;
  const { battle: numbers } = base;
  // The fight lasts long enough for all of it: the monsters stand more and break less. The fuel is gone after a minute.
  const monsters = Object.fromEntries(Object.entries(numbers.monsters).map(([id, m]) => [id, { ...m, hp: 4 * m.hp, wallDamage: m.wallDamage / 6 }]));
  const battle = createGameSim({ ...base, battle: { ...numbers, monsters, start: { ...numbers.start, fuel: 12 } } });
  const { tickRate, version } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const again = battle.createWorld(seed);
  const known = nothingKnown();
  const went = { down: 0, up: 0, flames: 0, otters: 0, quiet: 0, hull: 0, ground: 0, dry: 0, fueled: 0, loading: 0, started: 0, sent: 0, loaded: 0 };
  const fail = (why: string): boolean => {
    console.log(`FAIL riding, seed ${seed}: ${why}`);
    return false;
  };
  /** The monster farthest from the machine that a mortar still reaches: around it most are on the ground. */
  const far = ({ deck, monsters: all }: BattleState): number => {
    const away = (m: { x: number; y: number }): number => Math.hypot(m.x - deck.x - deck.size / 2, m.y - deck.y - deck.size / 2);
    return all.filter((m) => away(m) < (numbers.weapons.mortar?.range ?? 0)).sort((p, q) => away(q) - away(p))[0]?.id ?? NOBODY;
  };
  for (let i = 0; i < 300 * tickRate && !world.over; i++) {
    const b = world.state.battle as BattleState;
    const second = Math.floor(i / tickRate);
    const commands: GameCommand[] = [];
    const { mount } = world.state.map;
    const guns = Object.keys(mount).filter((key) => !mount[key]?.wrecked).map(Number);
    if (i % tickRate === 3 && b.raid) {
      if (second % 40 === 10) commands.push({ type: 'lever.set', down: true });
      if (second % 40 === 34) commands.push({ type: 'lever.set', down: false });
      // To the farthest place that the fuel would reach without the generator: so it runs out on the way, the goal is kept, and the machine goes on at a word.
      if (second % 25 === 2) commands.push(...(went.dry > 0 ? [{ type: 'travel.steer', dx: (second % 3) - 1, dy: 1 } as const] : [10, 20, 30, 40, 50, 60].map((far) => ({ type: 'travel.go', x: b.travel.x + far, y: b.travel.y + 5 }) as const)));
      if (b.travel.fueled) commands.push({ type: 'travel.set', moving: true });
      if (second % 25 === 20 && went.dry > 0 && b.travel.phase === 'moving') commands.push({ type: 'travel.set', moving: false });
      if (second % 4 === 1 && b.monsters.length > 0) commands.push({ type: 'turret.aim', tiles: guns, monster: second % 8 === 1 ? NOBODY : far(b) });
      // Whoever is to bring the fuel has to have the lever up; the player tries every second whether there is any.
      if (!b.fuel.running) commands.push(...(b.leverDown ? [{ type: 'lever.set', down: false } as const] : []), { type: 'generator.start' });
      if (!b.fuel.running && total(b, numbers.fuel.item) < 10) commands.push({ type: 'debug.goods', item: numbers.fuel.item, amount: 40 });
    }
    const mark = markBattle(b, world, battle.config);
    const { events, rejected } = battle.step(world, commands);
    battle.step(copy, commands);
    battle.step(again, JSON.parse(JSON.stringify(commands)) as GameCommand[]);
    for (const c of commands) {
      if (rejected.some((r) => r.command === c)) continue;
      accepted.add(c.type);
      if (c.type === 'turret.aim' && b.travel.phase !== 'anchored') went.sent++;
    }
    for (const e of events) {
      const road = b.travel.phase === 'moving';
      if (e.type === 'shot' && e.weapon === battle.config.battle.otter.weapon) went[road ? 'otters' : 'quiet'] += road || b.travel.phase !== 'anchored' ? 1 : 0;
      else if (e.type === 'shot' && road) went[b.leverDown ? 'down' : 'up']++;
      else if (e.type === 'flame' && road) went.flames++;
      else if (e.type === 'shell.fired' && road) went[e.ground ? 'ground' : 'hull']++;
      else if (e.type === 'fuel.empty' && b.raid) went.dry++;
      else if (e.type === 'travel.fueled') went.fueled++;
      else if (e.type === 'generator.started') went.started++;
    }
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkPower(events, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
      if (b.shells.length > 0) went.loaded++;
      if (b.loading) went.loading++;
      copy = loadWorld(saveWorld(copy), version);
    }
    if (b.records.length > 0 && !b.raid) break;
  }
  if (hashWorld(world) !== hashWorld(again)) return fail('the same orders end in another game');
  const never = Object.entries(went).flatMap(([what, n]) => (n > 0 ? [] : [what]));
  console.log(`${never.length === 0 ? 'ok  ' : 'FAIL'} riding, seed ${seed}: ${Object.entries(went).map(([what, n]) => `${what} ${n}`).join(', ')}${world.over ? `, over: ${world.over.reason}` : ''}, game and loaded copy agree`);
  return never.length === 0;
}

/**
 * The walls, for certain: standing walls are drawn over with better ones, and hold in a raid with the otters sent to their steps.
 * The game is saved and loaded every second, and compared with one that is not.
 */
function defence(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, walls } = base.battle;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...base.battle.time, hourSeconds: 8 },
      start: { ...start, research: [...start.research, ...walls.steps.map((s) => s.needs).filter((id) => id !== '')] },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL defence, seed ${seed}: ${why}`);
    return false;
  };
  const went = { raised: false, struck: false, cleared: false };
  const limit = 6 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate;
  let calm = 0;
  const known = nothingKnown();
  for (let i = 0; i < limit; i++) {
    const b = world.state.battle as BattleState;
    const g = readBattle(battle, world);
    if (!g) return fail('no battle');
    const commands: GameCommand[] = [];
    calm = b.raid ? 0 : calm + 1;
    // Another dish for the stove: random orders do not hit on it in every version.
    if (i === tickRate) for (const o of b.objects) for (const item of numbers.objects[o.def]?.device?.dishes ? (numbers.objects[o.def]?.device?.makes ?? []) : []) if (item !== o.makes) commands.push({ type: 'device.make', object: o.id, item });
    if (!b.raid) {
      if (b.leverDown) commands.push({ type: 'lever.set', down: false });
      if (i % (20 * tickRate) === 0) {
        commands.push({ type: 'debug.goods', item: 'steel', amount: 75 }, { type: 'debug.goods', item: 'stone', amount: 75 });
        const standing = Object.keys(world.state.map.base).map(Number).filter((t) => world.state.map.base[String(t)]?.wrecked === false && g.d.outer[t] === 1);
        for (const [n, step] of walls.steps.slice(1).entries()) {
          const tile = standing.filter((t) => raisedTo(numbers, world.state.map.base[String(t)]?.def ?? '', step.wall) !== '')[n];
          if (tile !== undefined) commands.push({ type: 'build.place', def: step.wall, tile, turned: false });
        }
      }
      // Time for some building.
      if (went.raised && calm > 30 * tickRate && !b.leverDown) commands.push({ type: 'debug.raid', count: 30 });
    } else if (!b.leverDown) {
      commands.push({ type: 'lever.set', down: true });
    } else if (i % tickRate === 0) {
      const steps = b.objects.filter((o) => numbers.objects[o.def]?.firingStep);
      for (const [n, o] of b.otters.entries()) {
        const step = steps[n % Math.max(1, steps.length)];
        if (step && !o.down && o.outfit === 'gear' && o.order !== step.tile) commands.push({ type: 'otter.move', otter: o.id, tile: step.tile });
      }
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) {
      if (rejected.some((r) => r.command === c)) continue;
      accepted.add(c.type);
    }
    if (events.some((e) => e.type === 'wall.raised')) went.raised = true;
    if (events.some((e) => e.type === 'wall.struck')) went.struck = true;
    if (events.some((e) => e.type === 'raid.cleared')) went.cleared = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate === 0) {
      if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
      copy = loadWorld(saveWorld(copy), version);
    }
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (!Object.values(went).every(Boolean)) continue;
    console.log(`ok   defence, seed ${seed}: walls raised, struck and held in a raid after ${Math.round(i / tickRate)} s, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

/**
 * Potatoes under lamps that go off and on, luxury meals from a kitchen, and otters that look for them. Beside it the random
 * orders that belong to it; saved and loaded every second.
 */
function feast(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, day } = base.battle;
  const things = [['heart', 3, 3], ['rig', 8, 2], ['fuelTank', 1, 1], ['materialRack', 5, 1], ['materialRack', 6, 1], ['materialRack', -3, 1], ['materialRack', -4, 1], ['freezerRack', 7, 1], ['bed', -3, 3], ['bed', -4, 3], ['stove', 7, 6]] as const;
  const crops = [['potato', 1, 3], ['potato', 1, 4], ['potato', 1, 5], ['mushroom', 1, 6], ['mushroom', 1, 7], ['mushroom', 2, 7]] as const;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...base.battle.time, hourSeconds: 8 },
      day: { ...day, crops: Object.fromEntries(Object.entries(day.crops).map(([id, c]) => [id, { ...c, hours: c.hours / 8 }])) },
      start: { ...start, gaps: [], hour: 8, research: [...(start.research ?? []), 'growLights'], objects: things.map(([def, x, y]) => ({ def, x, y, turned: false, flipped: def === 'stove' })), crops: crops.map(([def, x, y]) => ({ def, x, y })), goods: { mushroom: 10, potato: 2, preservedMeal: 20, stone: 100, steel: 30 }, targets: { luxuryMeal: 4 }, fuel: 100 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL feast, seed ${seed}: ${why}`);
    return false;
  };
  const mine = new Set<GameCommand['type']>(['crop.power', 'crop.limit', 'otter.diet']);
  const went = { withered: false, harvested: false, cooked: false, eaten: false, early: false, swapped: false };
  const known = nothingKnown();
  for (let i = 0; i < 5 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const commands = monkey(world, battle.config, seed).filter((c) => mine.has(c.type));
    if (i % (10 * tickRate) === 0) {
      const lamps = Object.keys(b.crops).filter((key) => b.crops[key]?.def === 'potato').map(Number);
      commands.push({ type: 'crop.power', tiles: lamps, on: (i / (10 * tickRate)) % 4 !== 3 }, { type: 'crop.limit', def: 'potato', amount: 30 }, { type: 'otter.diet', otter: -1, diet: 'luxury' });
      // One rack is harvested before its time again and again, and another goes from crop to crop, whatever grows there.
      const [young, other] = [[2, 7], [1, 7]].map(([x, y]) => (b.deck.y + (y as number)) * world.state.map.width + b.deck.x + (x as number)) as [number, number];
      commands.push({ type: 'crop.harvest', tiles: [young], on: (i / (10 * tickRate)) % 5 !== 4 });
      if (i > 0 && i % (60 * tickRate) === 0) commands.push({ type: 'crop.mark', tiles: [other], def: b.crops[String(other)]?.def === 'mushroom' ? 'potato' : 'mushroom' });
      // The corner of the stove is walled off: a kitchen.
      if (i === 0) for (const [def, x, y] of [['wall', 6, 5], ['wall', 7, 5], ['wall', 5, 6], ['door', 5, 7]] as const) commands.push({ type: 'build.place', def, tile: (b.deck.y + y) * world.state.map.width + b.deck.x + x, turned: false });
      if (i === 0) for (const o of b.otters) commands.push({ type: 'otter.mark', otter: o.id, column: 'growing', mark: 'first' }, { type: 'otter.mark', otter: o.id, column: 'construction', mark: 'first' }, { type: 'otter.mark', otter: o.id, column: 'cooking', mark: 'first' });
    }
    const mark = markBattle(b, world, battle.config);
    const grown = Object.fromEntries(Object.entries(b.crops).map(([key, c]) => [key, c.sown ? c.grown : 0]));
    const early = Object.keys(b.crops).filter((key) => b.crops[key]?.now && b.crops[key].grown < (numbers.day.crops[b.crops[key].def]?.hours ?? 0)).map(Number);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    if (events.some((e) => e.type === 'crop.done' && e.harvested && early.includes(e.tile))) went.early = true;
    if (events.some((e) => e.type === 'job.done' && e.kind === 'build' && grown[String(e.tile)] !== undefined)) went.swapped = true;
    if (events.some((e) => e.type === 'crop.done' && e.def === 'potato' && e.harvested)) went.harvested = true;
    else if (Object.entries(b.crops).some(([key, c]) => c.sown && c.grown < (grown[key] ?? 0))) went.withered = true;
    if (events.some((e) => e.type === 'device.made' && e.item === 'luxuryMeal')) went.cooked = true;
    if (events.some((e) => e.type === 'otter.ate' && e.item === 'luxuryMeal')) went.eaten = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...checkHome(mark, readBattle(battle, world) as Board)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (!Object.values(went).every(Boolean)) continue;
    console.log(`ok   feast, seed ${seed}: potatoes withered and harvested, a crop harvested before its time, a rack changed for another, luxury meals cooked and eaten after ${i / tickRate} s, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

/** A sick room is built, and all go through it: one on rest cure, one that collapsed and is carried there. Saved and loaded every second. */
function ward(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, time } = base.battle;
  const things = [['heart', 3, 3], ['gearRack', 1, 7], ['materialRack', 5, 1], ['materialRack', 6, 1], ['materialRack', -3, 1], ['bed', -3, 3], ['bed', -4, 3]] as const;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...time, hourSeconds: 8 },
      start: { ...start, gaps: [], hour: 8, research: [...(start.research ?? []), 'hospitalBed'], objects: things.map(([def, x, y]) => ({ def, x, y, turned: false })), crops: [], goods: { preservedMeal: 20, stone: 60, steel: 45, component: 4 }, targets: {}, fuel: 100 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL ward, seed ${seed}: ${why}`);
    return false;
  };
  const went = { built: false, cured: false, carried: false };
  let patients: number[] = [];
  const known = nothingKnown();
  for (let i = 0; i < 4 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const commands: GameCommand[] = monkey(world, battle.config, seed).filter((c) => c.type === 'otter.diet');
    const at = (x: number, y: number): number => (b.deck.y + y) * world.state.map.width + b.deck.x + x;
    if (i === 0) {
      for (const [def, x, y] of [['wall', 6, 5], ['wall', 7, 5], ['wall', 5, 6], ['door', 5, 7], ['hospital', 6, 6], ['hospital', 7, 6]] as const) commands.push({ type: 'build.place', def, tile: at(x, y), turned: false });
      for (const o of b.otters) commands.push({ type: 'otter.mark', otter: o.id, column: 'construction', mark: 'first' }, { type: 'otter.mark', otter: o.id, column: 'care', mark: 'first' });
    }
    const beds = b.objects.filter((o) => numbers.objects[o.def]?.forPatients === true).map((o) => o.id);
    if (!went.built && beds.length === 2 && b.jobs.length === 0) {
      went.built = true;
      patients = b.otters.slice(0, 2).map((o) => o.id);
      // Both games are spent alike: one on its feet, one that falls at the next tick.
      for (const w of [world, copy]) (w.state.battle as BattleState).otters.slice(0, 2).forEach((o, k) => Object.assign(o, k === 0 ? { exhaustion: 0.9, rest: 10 } : { exhaustion: 1, rest: 0 }));
      commands.push({ type: 'otter.activity', otter: patients[0]!, activity: 'cure' });
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    if (b.otters.some((o) => o.id === patients[0] && o.asleep && beds.includes(o.bed))) went.cured = true;
    if (b.otters.some((o) => o.id === patients[1] && o.down && beds.includes(o.bed))) went.carried = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...checkHome(mark, readBattle(battle, world) as Board)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (!Object.values(went).every(Boolean) || b.otters.some((o) => o.down || o.activity === 'cure')) continue;
    console.log(`ok   ward, seed ${seed}: a sick room built, one cured in it and one carried there and up again after ${i / tickRate} s, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}, or somebody never got well`);
}

/**
 * Wounds (docs/design/body-rooms-care.md, 11 to 15): raids come through a hole in the wall upon otters with their real health, until
 * one was injured, one went down of its wounds and is up again, and a bleeding was stopped by a helper and by oneself.
 * Saved and loaded every second, so also while somebody bleeds.
 */
function wounded(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, time } = base.battle;
  const things = [['heart', 3, 3], ['gearRack', 1, 7], ['materialRack', 5, 1], ['materialRack', 6, 1], ['materialRack', 7, 1], ['bed', 1, 1], ['bed', 2, 1], ['bed', 7, 5], ['bed', 1, 4], ['bed', 2, 4]] as const;
  // Five of them: a raid that beats one down leaves somebody to help it.
  const otters = [...start.otters, ...start.otters.slice(0, 2).map((o, i) => ({ ...o, x: 4 + i, y: 7 }))];
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...time, hourSeconds: 6 },
      otter: battleConfig.battle.otter,
      // An hour is short here, and a fight lasts most of a day: only wounds are to bring one down, not hunger or want of sleep.
      day: { ...battleConfig.battle.day, malnutrition: { ...battleConfig.battle.day.malnutrition, fillHours: 1e6 }, exhaustion: { ...battleConfig.battle.day.exhaustion, fillHours: 1e6 } },
      start: { ...start, hour: 8, otters, objects: things.map(([def, x, y]) => ({ def, x, y, turned: false })), crops: [], goods: { preservedMeal: 20, stone: 50 }, targets: {}, fuel: 200 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  let house = 0;
  let world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL wounded, seed ${seed}: ${why}`);
    return false;
  };
  const went = { injured: false, fell: false, up: false, helped: false, itself: false, loaded: false };
  let fell = -1;
  // Whether one goes down alone or all of them at once is chance: the slowest of 32 plays needed 14 days.
  for (let i = 0; i < 24 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const commands: GameCommand[] = [];
    // The next raid finds them whole again and is larger, until one of them is hurt; the lever comes up as soon as one is over.
    if (!b.raid && b.leverDown) commands.push({ type: 'lever.set', down: false });
    if (!b.raid && !b.leverDown && i % (20 * tickRate) === 0 && b.otters.every((o) => o.hp > 90)) commands.push({ type: 'debug.raid', count: 12 + 6 * b.records.length });
    if (b.raid && !b.leverDown) commands.push({ type: 'lever.set', down: true });
    // Every other one is told to see to itself.
    for (const o of b.otters) if (o.bleeding > 0 && !o.down && o.id % 2 === b.records.length % 2 && i % tickRate === 0) commands.push({ type: 'otter.stop', otter: o.id });
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    for (const e of events) {
      if (e.type === 'otter.injured') went.injured = true;
      else if (e.type === 'otter.stopped') went[e.by === e.otter ? 'itself' : 'helped'] = true;
      else if (e.type === 'otter.down' && e.cause === 'hurt') [went.fell, fell] = [true, e.otter];
      else if (e.type === 'otter.up' && e.otter === fell) went.up = true;
    }
    const broken = [...checkBattle(world, battle.config), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...checkHome(mark, readBattle(battle, world) as Board)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (i % tickRate !== 0 && !world.over) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    if (world.over) {
      // A house that is lost is an end like another: the next one shows what is still missing.
      world = battle.createWorld(seed + ++house);
      copy = loadWorld(saveWorld(world), version);
      fell = -1;
      continue;
    }
    if (b.otters.some((o) => o.bleeding > 0)) went.loaded = true;
    copy = loadWorld(saveWorld(copy), version);
    if (!Object.values(went).every(Boolean)) continue;
    console.log(`ok   wounded, seed ${seed}: one injured, one down of its wounds and up again, bleedings stopped by a helper and by oneself in ${i / tickRate} s (houses lost: ${house}), game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

/**
 * The rescue of the fourth otter (docs/design/raids-screen.md, 6): the call, the way there, the fight and the way aboard, each
 * with the game saved and loaded in the middle of it. The call comes by itself, soon and without raids before it.
 */
function fourth(seed: number): boolean {
  const base = quick(battleConfig, { lightDays: 8 });
  const { battle: b0 } = base;
  const battle = createGameSim({
    ...base,
    // They get hungry and tired at the real pace: the clock goes on in the fight, and collapsing is for the runs above.
    battle: { ...b0, day: battleConfig.battle.day, raids: { ...b0.raids, on: false }, rescue: { ...b0.rescue, afterRaid: 0, waitHours: { from: 2, to: 4 }, guards: { ...b0.rescue.guards, size: { from: 0.4, to: 0.5 } } } },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL the fourth otter, seed ${seed}: ${why}`);
    return false;
  };
  /** Loads in each part. */
  const loads = { call: 0, drive: 0, fight: 0, aboard: 0 };
  const watch = new StuckWatch(battle.config);
  for (let i = 0; i < 2 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const { signal, comes, joined } = b.rescue;
    const commands: GameCommand[] = i === 0 ? [{ type: 'debug.goods', item: numbers.fuel.item, amount: 60 }] : [];
    if (b.raid && !b.leverDown && world.clock.tick - (b.records.at(-1)?.alarmTick ?? 0) > 3 * tickRate) commands.push({ type: 'lever.set', down: true });
    if (!b.raid && b.leverDown) commands.push({ type: 'lever.set', down: false });
    // Not at once, so that a load falls into the call as well.
    if (signal?.phase === 'calls' && loads.call > 2 && loads.drive === 0 && b.travel.phase === 'anchored' && !b.travel.way) commands.push({ type: 'travel.go', x: signal.x - b.deck.x, y: signal.y - b.deck.y });
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    if (rejected.length > 0) return fail(`${rejected[0]?.command.type}: ${rejected[0]?.reason}`);
    const broken = [...checkBattle(world, battle.config), ...checkBattleStep(mark, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...watch.check(world)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (joined && Object.values(loads).every((n) => n > 0)) {
      console.log(`ok   the fourth otter, seed ${seed}: aboard after ${Math.round(i / tickRate)} s; loaded ${loads.call} times in the call, ${loads.drive} on the way, ${loads.fight} in the fight and ${loads.aboard} on its way aboard`);
      return true;
    }
    // The way aboard is short: there it is loaded more often.
    if (i % (comes >= 0 ? 5 : tickRate) !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (comes >= 0) loads.aboard++;
    else if (signal?.phase === 'fight') loads.fight++;
    else if (signal?.phase === 'calls') loads[b.travel.phase === 'anchored' ? 'call' : 'drive']++;
  }
  return fail(`never got through it: ${JSON.stringify(loads)}`);
}
/**
 * Plans that wait for each other (docs/design/work-goods-building.md, 8.22): walls and turrets in one breath, things that take
 * each other's place, now and then an order called off or undone. Saved and loaded every second.
 */
function waiting(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, time } = base.battle;
  const things = [['heart', 3, 3], ['gearRack', 1, 7], ['materialRack', 6, 1], ['materialRack', 7, 1], ['bed', 1, 1], ['bed', 2, 1]] as const;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...time, hourSeconds: 8 },
      start: { ...start, gaps: [], hour: 8, objects: things.map(([def, x, y]) => ({ def, x, y, turned: false })), crops: [], goods: { preservedMeal: 20, stone: 50, turret: 1 }, targets: {}, fuel: 100 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL waiting, seed ${seed}: ${why}`);
    return false;
  };
  const went = { turretOnPlan: false, chain: false, done: false, goneAlong: false, refused: false };
  const waited = new Set<number>();
  const known = nothingKnown();
  for (let i = 0; i < 2 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const { width } = world.state.map;
    const at = (x: number, y: number): number => (b.deck.y + y) * width + b.deck.x + x;
    const turn = (((seed + i) * 48271) % 2147483647) % 100003;
    const commands: GameCommand[] = [];
    if (i % (12 * tickRate) === 0) {
      const wall = at(4 + (turn % 4), 5 + (turn % 2));
      const [p, q] = [...b.objects.filter((o) => o.def === 'bed' || o.def === 'materialRack')].sort((x, y) => ((x.id * 7 + turn) % 5) - ((y.id * 7 + turn) % 5) || x.id - y.id);
      if (i > 0) commands.push({ type: 'debug.goods', item: 'stone', amount: 20 }, { type: 'debug.goods', item: 'turret', amount: 1 });
      commands.push({ type: 'build.place', def: 'wall', tile: wall, turned: false }, { type: 'build.place', def: 'turret', tile: wall, turned: false });
      // The second one goes to free floor, the first one where the second one stands, and a new one where the first one stood.
      if (p && q) commands.push({ type: 'object.move', object: q.id, tile: at(1 + (turn % 7), 4 + (turn % 3)), turned: false }, { type: 'object.move', object: p.id, tile: q.tile, turned: q.turned }, { type: 'build.place', def: 'materialRack', tile: p.tile, turned: false });
    }
    if (i % (12 * tickRate) === 2 * tickRate && turn % 3 > 0) {
      const root = b.jobs.find((j) => (turn % 3 === 1 ? j.kind === 'move' : j.layer === 'base'));
      commands.push(turn % 5 === 0 || !root ? { type: 'order.undo' } : { type: 'job.cancel', job: root.id });
    }
    // Every other round what was built goes again, and something else is planned there at once.
    if (i % (24 * tickRate) === 9 * tickRate) for (const o of b.objects.filter((x) => x.def === 'materialRack').slice(2)) commands.push({ type: 'demolish.order', tile: o.tile }, { type: 'build.place', def: 'materialRack', tile: o.tile, turned: false });
    // In between something new is tried where something stands: that is refused (8.23).
    if (i % (24 * tickRate) === 17 * tickRate) {
      const old = b.objects.filter((o) => ['bed', 'materialRack', 'freezerRack'].includes(o.def) && !b.jobs.some((j) => j.from === o.id));
      const o = old[turn % Math.max(1, old.length)];
      const [mount] = Object.keys(world.state.map.mount);
      if (o) commands.push({ type: 'build.place', def: o.def === 'bed' ? 'materialRack' : 'bed', tile: o.tile, turned: false });
      if (mount) commands.push({ type: 'build.place', def: 'mortar', tile: Number(mount), turned: false });
    }
    const before = new Set(b.jobs.map((j) => j.id));
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    if (rejected.some((r) => r.reason.startsWith('stands:'))) went.refused = true;
    const board = readBattle(battle, world) as Board;
    for (const j of b.jobs) {
      const first = waitsFor(board, j);
      if (first.length > 0) waited.add(j.id);
      if (j.layer === 'mount' && first.some((x) => x.layer === 'base' && x.kind === 'build')) went.turretOnPlan = true;
      if (j.layer === 'object' && first.some((x) => waitsFor(board, x).length > 0)) went.chain = true;
    }
    const calledOff = commands.some((c) => c.type === 'job.cancel' || c.type === 'order.undo');
    for (const id of before) if (waited.has(id) && !b.jobs.some((j) => j.id === id)) went[calledOff ? 'goneAlong' : 'done'] = true;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...checkHome(mark, board)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (i < 120 * tickRate || !Object.values(went).every(Boolean)) continue;
    console.log(`ok   waiting, seed ${seed}: ${waited.size} plans waited for others, some were built and some went with what they waited for in ${i / tickRate} s, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

/**
 * A gun that takes a block of walls, from the first plan to the last bolt (docs/DECISIONS.md, 2026-12-26, addendum 49): planned
 * on planned walls, shifted by less than its own size, its wall raised under it, in a raid sent by hand and thrown down with one of
 * its walls, mended and taken away. Saved and loaded every second. It costs a little steel here, so that the run is short: the way from the bench is the `growth` run's.
 */
function blocks(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, time, structures } = base.battle;
  const large = (id: string): boolean => base.buildings[id]?.layer === 'mount' && (base.buildings[id]?.w ?? 1) * (base.buildings[id]?.h ?? 1) > 1;
  const gun = Object.keys(base.buildings).find(large) as string;
  const { w = 1, h = 1 } = base.buildings[gun] ?? {};
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      // It is about the blocks: there is no bench for rounds here.
      ammo: { ...base.battle.ammo, newIsFull: true },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...time, hourSeconds: 8 },
      structures: { ...structures, [gun]: { ...(structures[gun] as (typeof structures)[string]), cost: { steel: 5 } } },
      start: { ...start, gaps: [], hour: 8, turrets: ([[0, 8], [8, 8], [8, 0]] as const).map(([x, y]) => ({ def: 'turret', x, y })), objects: ([['heart', 3, 3], ['gearRack', 1, 7], ['materialRack', 7, 5], ['materialRack', 7, 6]] as const).map(([def, x, y]) => ({ def, x, y, turned: false })), crops: [], goods: { preservedMeal: 20, stone: 40, steel: 30 }, targets: {}, fuel: 100, research: Object.keys(base.battle.research) },
    },
  });
  const { tickRate, version } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL blocks, seed ${seed}: ${why}`);
    return false;
  };
  const { map } = world.state;
  const b = world.state.battle as BattleState;
  const at = (x: number, y: number): number => (b.deck.y + y) * map.width + b.deck.x + x;
  const [left, top] = seed % 2 === 0 ? [1, 1] : [2, 1];
  const span = (x: number): number[] => Array.from({ length: w * h }, (_, i) => at(x + (i % w), top + Math.floor(i / w)));
  const wallAt = (tile: number, def = 'wall'): GameCommand => ({ type: 'build.place', def, tile, turned: false });
  const stands = (tile: number): boolean => map.mount[String(tile)]?.def === gun && map.mount[String(tile)]?.wrecked === false;
  const last = span(left + 1).at(-1) as number;
  let shots = 0;
  let sent = 0;
  let fell = false;
  const steps: { name: string; orders: GameCommand[]; done(): boolean }[] = [
    { name: 'planned on planned walls', orders: [{ type: 'debug.goods', item: 'stone', amount: 80 }, ...span(left).map((tile) => wallAt(tile)), { type: 'build.place', def: gun, tile: at(left, top), turned: false }], done: () => stands(at(left, top)) },
    { name: 'shifted by one tile', orders: [...span(left + 1).filter((t) => !span(left).includes(t)).map((tile) => wallAt(tile)), { type: 'mount.move', from: at(left, top), to: at(left + 1, top) }], done: () => stands(at(left + 1, top)) && !stands(at(left, top)) },
    { name: 'its wall raised', orders: [{ type: 'debug.goods', item: 'steel', amount: 30 }, wallAt(last, 'boundWall')], done: () => map.base[String(last)]?.def === 'boundWall' && stands(at(left + 1, top)) },
    { name: 'a raid', orders: [{ type: 'debug.raid', count: 8 }], done: () => fell && sent > 0 && !b.raid },
    { name: 'mended', orders: [{ type: 'lever.set', down: false }, { type: 'debug.goods', item: 'stone', amount: 60 }], done: () => stands(at(left + 1, top)) },
    { name: 'taken away', orders: [{ type: 'demolish.order', tile: last }], done: () => !stands(at(left + 1, top)) && Object.values(map.mount).every((m) => m.def !== gun) },
    { name: 'put there without a price', orders: [{ type: 'debug.build', tile: at(left + 1, top), def: gun }], done: () => stands(at(left + 1, top)) },
  ];
  const seenBefore = nothingKnown();
  let now = 0;
  let since = 0;
  for (let i = 0; i < 1200 * tickRate; i++) {
    const step = steps[now];
    if (!step) {
      console.log(`ok   blocks, seed ${seed}: ${gun} ${steps.map((x) => x.name).join(', ')}, ${shots} shots, ${sent} orders by hand, in ${Math.round(i / tickRate)} s, game and loaded copy agree`);
      return true;
    }
    if (i - since > 400 * tickRate) return fail(`never came to: ${step.name}`);
    const commands: GameCommand[] = i === since ? [...step.orders] : [];
    if (b.raid) {
      if (!b.leverDown) commands.push({ type: 'lever.set', down: true });
      // Any tile of it is as good as another.
      if (i % tickRate === 3 && !fell && b.monsters.length > 0) commands.push({ type: 'turret.aim', tiles: [last], monster: b.monsters[Math.floor(i / tickRate) % b.monsters.length]?.id ?? NOBODY });
      if (shots > 25 && !fell && sent > 0) commands.push({ type: 'debug.wreck', tile: span(left + 1)[1] as number });
    }
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    // The order by hand may come to nothing: nobody has to be in sight.
    const refused = rejected.find((r) => r.command.type !== 'turret.aim');
    if (refused) return fail(`${step.name}: ${refused.command.type} refused: ${refused.reason}`);
    if (commands.some((c) => c.type === 'turret.aim') && rejected.length === 0) sent++;
    for (const e of events) if (e.type === 'shot' && e.weapon === gun) shots++;
    fell ||= map.mount[String(at(left + 1, top))]?.wrecked === true;
    const broken = [...checkBattle(world, battle.config, true, seenBefore), ...checkBattleStep(mark, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (step.done()) {
      now++;
      since = i + 1;
    }
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
  }
  return fail('never ended');
}

/**
 * Goods that lie where something is to be built (docs/design/work-goods-building.md, 8.24): plans on goods of all kinds, on a
 * floor with room and on one that is full, and now and then called off halfway. Saved and loaded every second.
 */
function clearing(seed: number): boolean {
  const base = QUICK[1] as GameConfig;
  const { start, time } = base.battle;
  const things = [['heart', 3, 3], ['gearRack', 1, 7], ['materialRack', 7, 1], ['bed', 1, 1], ['bed', 2, 1]] as const;
  const battle = createGameSim({
    ...base,
    battle: {
      ...base.battle,
      raids: { ...base.battle.raids, on: false },
      era: { ...base.battle.era, lightDays: 30 },
      time: { ...time, hourSeconds: 8 },
      start: { ...start, gaps: [], hour: 8, objects: things.map(([def, x, y]) => ({ def, x, y, turned: false })), crops: [], goods: { preservedMeal: 20 }, targets: {}, fuel: 100 },
    },
  });
  const { tickRate, version, battle: numbers } = battle.config;
  const world = battle.createWorld(seed);
  let copy = loadWorld(saveWorld(world), version);
  const fail = (why: string): boolean => {
    console.log(`FAIL clearing, seed ${seed}: ${why}`);
    return false;
  };
  const went = { toRack: false, toFloor: false, calledOff: false, noRoom: false, stayed: false };
  const known = nothingKnown();
  let trips = 0;
  for (let i = 0; i < 2 * numbers.time.hoursPerDay * numbers.time.hourSeconds * tickRate; i++) {
    const b = world.state.battle as BattleState;
    const turn = (((seed + i) * 48271) % 2147483647) % 100003;
    const commands: GameCommand[] = [];
    const here = readBattle(battle, world) as Board;
    const free = Object.keys(b.stock).map(Number).filter((t) => here.d.deck[t] === 1 && here.d.objectOn[t] === -1 && !b.jobs.some((j) => j.tile === t));
    const beat = 8 * tickRate;
    if (i % beat === 0) {
      const items = ['stone', 'steel', 'component', 'shale', 'preservedMeal'];
      commands.push({ type: 'debug.goods', item: 'stone', amount: 30 }, { type: 'debug.goods', item: items[turn % items.length] as string, amount: 10 + (turn % 9) });
      // Every fifth round the floor is as good as full.
      if (i % (5 * beat) === 3 * beat) commands.push({ type: 'debug.goods', item: 'steel', amount: 700 });
    }
    if (i % beat === tickRate && free.length > 0) {
      const defs = ['wall', 'materialRack', 'bed', 'fuelTank', 'mushroom', 'freezerRack'];
      for (let n = 0; n < 2; n++) {
        const [tile, def] = [free[(turn + n * 5) % free.length] as number, defs[(turn + n) % defs.length] as string];
        commands.push(def === 'mushroom' ? { type: 'crop.mark', tiles: [tile], def } : { type: 'build.place', def, tile, turned: turn % 2 === 0 });
      }
      const rack = b.objects.find((o) => o.def === 'materialRack' && !b.jobs.some((j) => j.from === o.id));
      if (rack && turn % 4 === 0) commands.push({ type: 'object.move', object: rack.id, tile: free[(turn + 3) % free.length] as number, turned: false });
    }
    const busy = b.otters.find((o) => o.haul?.clears !== undefined);
    if (busy?.haul?.clears !== undefined && turn % 97 === 0) {
      commands.push({ type: 'job.cancel', job: busy.haul.clears });
      went.calledOff = true;
    }
    // What was built goes again, so that there is always some floor.
    if (i % (5 * beat) === 5 * beat - tickRate) for (const o of b.objects.filter((x) => ['materialRack', 'bed', 'fuelTank', 'freezerRack'].includes(x.def)).slice(3)) commands.push({ type: 'demolish.order', tile: o.tile });
    for (const o of b.otters) {
      if (o.haul?.clears === undefined) continue;
      trips++;
      const { to } = o.haul;
      went[to.at === 'object' || here.d.objectOn[to.id] !== -1 ? 'toRack' : 'toFloor'] = true;
    }
    if (i % tickRate === 0) for (const j of b.jobs) if (jobWaits(here, j, world.clock) === 'noRoom') went.noRoom = true;
    for (const j of b.jobs) if (j.done > 0 && littered(here, j).length > 0) went.stayed = true;
    const mark = markBattle(b, world, battle.config);
    const { rejected, events } = battle.step(world, commands);
    battle.step(copy, commands);
    for (const c of commands) if (!rejected.some((r) => r.command === c)) accepted.add(c.type);
    const board = readBattle(battle, world) as Board;
    const broken = [...checkBattle(world, battle.config, true, known), ...checkBattleStep(mark, world, battle.config), ...checkMaking(mark, events, world, battle.config), ...checkHeat(mark, events, world, battle.config), ...checkFaults(events), ...checkHome(mark, board)];
    if (broken.length > 0) return fail(`tick ${i}: ${broken.join('; ')}`);
    if (world.over) return fail(`over: ${world.over.reason}`);
    if (i % tickRate !== 0) continue;
    if (hashWorld(world) !== hashWorld(copy)) return fail(`the loaded game goes its own way ${i} ticks after the start`);
    copy = loadWorld(saveWorld(copy), version);
    if (i < 120 * tickRate || !Object.values(went).every(Boolean)) continue;
    console.log(`ok   clearing, seed ${seed}: goods were carried out of the way of plans for ${Math.round(trips / tickRate)} s, some stayed for the rack that was built on them, game and loaded copy agree`);
    return true;
  }
  return fail(`never went through ${Object.entries(went).flatMap(([what, was]) => (was ? [] : [what])).join(', ')}`);
}

// ---- all of it, side by side

/** What stands behind one or two lines of the result. `takes`: seconds on one core, for sharing it out: the longest begin first. */
interface Check {
  name: string;
  takes: number;
  parts: Part[];
  /** Compares what the parts gave, when they are only one check together. */
  end?: (hashes: string[]) => boolean;
}
/** Runs by itself, in any process. Says whether all was well, or gives hashes to compare. */
type Part = () => boolean | string[];
/** What a process tells of a part, apart from what it prints. */
interface Told {
  failures: number;
  hashes: string[];
  accepted: string[];
  seen: string[];
}

const times = (count: number, name: string, takes: number, from: number, check: (seed: number) => boolean): Check[] =>
  Array.from({ length: count }, (_, i) => ({ name: `${name} ${i}`, takes, parts: [() => check(from + i * 7919)] }));
const checks: Check[] = [
  ...times(seeds, 'engine', 1, 1000, engine),
  ...Array.from({ length: battleSeeds }, (_, i): Check => ({ name: `battle ${i}`, takes: 10, parts: played(i), end: (hashes) => sameEnd(2000 + i * 7919, hashes) })),
  ...times(battleSeeds, 'mixedRacks', 1, 3000, mixedRacks),
  ...times(2, 'growing', 75, 4000, growing),
  ...times(2, 'mined', 1, 5000, mined),
  ...times(2, 'dugByHand', 2, 5000, dugByHand),
  ...times(2, 'standing', 5, 5000, standing),
  ...times(2, 'rescued', 4, 5000, rescued),
  ...times(2, 'growth', 45, 6000, growth),
  ...times(3, 'fire', 5, 7000, fire),
  ...times(2, 'riding', 5, 13000, riding),
  ...times(2, 'defence', 2, 8000, defence),
  ...times(2, 'feast', 12, 8000, feast),
  ...times(2, 'ward', 3, 9000, ward),
  ...times(2, 'waiting', 6, 10000, waiting),
  ...times(2, 'clearing', 6, 12000, clearing),
  ...times(2, 'blocks', 6, 12000, blocks),
  ...times(2, 'fourth', 15, 11000, fourth),
  ...times(2, 'wounded', 20, 11000, wounded),
];

// What stands outside that list would be played again by every one of its processes.
if (accepted.size > 0 || failures > 0) throw new Error('a check runs before its turn: give it a line in `checks`');

/** What all runs together have to have met. */
function met(): boolean {
  console.log(`battle commands accepted at least once: ${[...accepted].sort().join(', ')}`);
  const unseen = Object.entries(seen).flatMap(([what, was]) => (was ? [] : [what]));
  const unpressed = PRESSED.filter((type) => !accepted.has(type));
  if (unseen.length + unpressed.length === 0) return true;
  console.log(`FAIL the battle runs never went through: ${[...unseen, ...unpressed].join(', ')}`);
  return false;
}
function add(told: Told): void {
  failures += told.failures;
  for (const type of told.accepted) accepted.add(type);
  for (const what of told.seen) seen[what as keyof typeof seen] = true;
}
const tell = (hashes: string[] = []): Told => ({ failures, hashes, accepted: [...accepted], seen: Object.entries(seen).flatMap(([what, was]) => (was ? [what] : [])) });

/** One part in a process of its own. Resolves with what it printed and told; without a word at the end it has failed. */
function apart(check: Check, part: number): Promise<{ said: string; told: Told }> {
  return new Promise((done) => {
    const child = fork(fileURLToPath(import.meta.url), [String(seeds), String(ticks), `--part=${check.name}:${part}`], { silent: true });
    let said = '';
    let told: Told | null = null;
    for (const stream of [child.stdout, child.stderr]) stream?.on('data', (data) => (said += data));
    child.on('message', (message) => (told = message as Told));
    child.on('close', (code) => {
      const whole = told !== null && code === 0;
      done({ said: whole ? said : `${said}FAIL ${check.name}: its process ended early (${code})\n`, told: whole ? (told as Told) : { failures: 1, hashes: [], accepted: [], seen: [] } });
    });
  });
}

/** Checks of one share of several, about as long as the others: each goes to the share that has the least so far. */
function share(which: number, of: number): Check[] {
  const shares = Array.from({ length: of }, () => ({ takes: 0, checks: [] as Check[] }));
  for (const check of [...checks].sort((a, b) => b.takes * b.parts.length - a.takes * a.parts.length)) {
    const least = shares.reduce((a, b) => (b.takes < a.takes ? b : a));
    least.takes += check.takes * check.parts.length;
    least.checks.push(check);
  }
  const mine = shares[which - 1]?.checks;
  if (!mine) throw new Error(`no share ${which} of ${of}`);
  return checks.filter((check) => mine.includes(check));
}

async function all(mine: Check[]): Promise<void> {
  const results = new Map(mine.map((check) => [check, check.parts.map(() => null as Awaited<ReturnType<typeof apart>> | null)]));
  const waiting = mine.flatMap((check) => check.parts.map((_, part) => ({ check, part }))).sort((a, b) => b.check.takes - a.check.takes);
  let printed = 0;
  const work = async (): Promise<void> => {
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      (results.get(job.check) as unknown[])[job.part] = await apart(job.check, job.part);
      // In the order of the list, whichever ends first.
      for (let check = mine[printed]; check; check = mine[++printed]) {
        const got = (results.get(check) ?? []).flatMap((x) => (x ? [x] : []));
        if (got.length < check.parts.length) break;
        for (const { said, told } of got) {
          process.stdout.write(said);
          add(told);
        }
        if (check.end && !check.end(got.flatMap(({ told }) => told.hashes))) failures++;
      }
    }
  };
  const jobs = Number(option('jobs') ?? availableParallelism());
  const at = Array.from({ length: jobs }, work);
  // tools/check-all.mjs says so when the other cores are free too.
  process.once('SIGUSR2', () => {
    while (at.length < availableParallelism()) at.push(work());
  });
  for (let i = 0; i < at.length; i++) await at[i];
}

const LEFT = 'dist/determinism';
const part = option('part');
const shared = option('share')?.split('/').map(Number) as [number, number] | undefined;
const gather = option('gather');
if (part) {
  const [name, index] = part.split(':');
  const got = checks.find((check) => check.name === name)?.parts[Number(index)]?.();
  if (got === undefined) throw new Error(`no part ${part}`);
  if (got === false) failures++;
  process.send?.(tell(got === true || got === false ? [] : got), () => process.disconnect?.());
} else {
  if (gather) {
    const files = readdirSync(gather, { recursive: true }).map(String).filter((f) => /share-\d+-of-\d+\.json$/.test(f));
    const of = Number(/of-(\d+)/.exec(files[0] ?? '')?.[1] ?? 0);
    const there = new Set(files.map((f) => /share-(\d+)/.exec(f)?.[1]));
    if (of === 0 || there.size !== of || files.some((f) => !f.endsWith(`-of-${of}.json`))) throw new Error(`not all shares are there: ${files.join(', ') || 'none'}`);
    for (const f of files) add(JSON.parse(readFileSync(join(gather, f), 'utf8')) as Told);
  } else await all(shared ? share(...shared) : checks);
  if (shared) {
    mkdirSync(LEFT, { recursive: true });
    writeFileSync(join(LEFT, `share-${shared[0]}-of-${shared[1]}.json`), JSON.stringify(tell()));
  } else if (!met()) failures++;
  console.log(
    failures > 0
      ? `determinism: ${failures} failure(s)`
      : shared
        ? `determinism: share ${shared.join(' of ')} is well`
        : `determinism: all ${seeds} + ${battleSeeds} battle seeds identical, state and clock invariants held on every step, full map checks after every command step (batched at the no-read phases)`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}
