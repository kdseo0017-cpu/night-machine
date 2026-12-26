/**
 * What a tick costs, in some scenes that are the same every time. One process measures one scene of one version:
 * tools/ticks.mjs bundles this file with the sources of each version and lays the results side by side.
 *   node <bundle> <scene>     prints one line of JSON; <scene> may be the file of a layout (./layout.ts)
 * In the bundle that counts (./count.mjs) the scene is played once, and the line has the counts for each tick.
 *
 * A scene is played over and over from the same world, so tick number n does the same work every time. What counts for a
 * tick is the shortest of its times, for a hiccup of the computer hits another tick each time and drops out. Only the mean
 * takes the middle one, so that clearing away memory stays in it.
 */
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { START_CONFIGS, type GameConfig, type StartDef } from '../../src/config';
import { hashWorld } from '../../src/core';
import type { World } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import type { GameCommand, GameEvent } from '../../src/sim/types';
import { furnish, startFrom, type Layout } from './layout';

/** Times each scene is played for the clock, after one time to warm up, and as often again for the profile. */
const TIMES = 3;
/** Microseconds between two looks of the profile at what is running. */
const LOOK = 250;
const LEAD = 20;

interface Scene {
  config: GameConfig;
  seed?: number;
  /** Ticks that count. LEAD more go before them, for what is only worked out anew because the scene was just set up. */
  ticks: number;
  /** Before the clock starts. */
  prepare(run: Run): void;
  /** Commands by tick, the first one that counts being 0. */
  orders?: Record<number, GameCommand[]>;
}

type Spot = { def: string; x: number; y: number };
interface Run {
  world: World;
  step(...commands: GameCommand[]): void;
  /** Without a tick. */
  order(...commands: GameCommand[]): void;
  tile(x: number, y: number): number;
}

const starting = (start: StartDef, raids = false): GameConfig => {
  const { battle } = START_CONFIGS.beginning;
  return { ...START_CONFIGS.beginning, battle: { ...battle, start, raids: { ...battle.raids, on: raids } } };
};

/** A base with four modules and everything in them: the two of the "last day" start, and above them two more like them. */
function grown(day: number, hour: number): StartDef {
  const { start } = START_CONFIGS.lastDay.battle;
  const { hoursPerDay } = START_CONFIGS.lastDay.battle.time;
  const up = <T extends Spot>(list: readonly T[]): T[] => list.map((o) => ({ ...o, y: o.y - 9 }));
  const single = new Set(['heart', 'rig', 'gearRack']);
  const racks = Array.from({ length: 9 }, (_, i) => ({ def: 'materialRack', x: 3 + (i % 3), y: -6 + Math.floor(i / 3), turned: false }));
  return {
    ...start,
    hour: (day - 1) * hoursPerDay + hour,
    modules: [{ x: -9, y: 0 }, { x: -9, y: -9 }, { x: 0, y: -9 }].map((m) => ({ ...m, closed: true })),
    turrets: [
      ...[[-9, -9], [8, -9], [-9, 8], [8, 8], [-1, -9], [-1, 8], [-9, -5], [8, -5], [-9, 0], [8, 0], [-9, 4], [8, 4]].map(([x, y]) => ({ def: 'turret', x: x as number, y: y as number })),
      { def: 'mortar', x: 2, y: -9 },
      { def: 'mortar', x: -5, y: -9 },
    ],
    objects: [...start.objects, ...up(start.objects.filter((o) => !single.has(o.def))), ...racks],
    crops: [...start.crops, ...up(start.crops)],
    goods: { ...start.goods, ore: 120, stone: 400, steel: 150, mushroom: 60, fineMeal: 10, simpleMeal: 10 },
  };
}

/**
 * Day 1 after the first hours: more is planned than there are goods for, and benches stand that make pieces for the plans.
 * Without the benches nobody asks what is left for them, and the scene misses the fault it is here for: 882eac5 counted the
 * line of plans anew for every such question, which takes eight times as long here as in 62507c6.
 */
function begun(): StartDef {
  const { start } = START_CONFIGS.beginning.battle;
  const benches = [
    { def: 'workbench', x: 5, y: 7, turned: false, flipped: true },
    { def: 'stove', x: 1, y: 2, turned: false },
    { def: 'smelter', x: 2, y: 7, turned: true, flipped: true },
  ];
  return { ...start, objects: [...start.objects, ...benches] };
}

/** The same base in the middle of its work: everything makes something, eight otters, and more is planned than there are goods for. */
function busy(): StartDef {
  const start = grown(18, 8);
  const crew = [[2, 2], [7, 5], [-3, 6], [2, -5], [-3, -3], [7, -2], [-6, 3], [4, 4]];
  return {
    ...start,
    objects: [
      ...start.objects,
      { def: 'workbench', x: 3, y: 3, turned: false },
      { def: 'workbench', x: 6, y: 3, turned: false },
      { def: 'refinery', x: -5, y: 4, turned: false },
      { def: 'bed', x: -8, y: -6, turned: false },
      { def: 'bed', x: -7, y: -6, turned: false },
    ],
    otters: crew.map(([x, y], i) => ({ name: `otter.name.${i % 3}`, x: x as number, y: y as number })),
    goods: { ...start.goods, ore: 200, stone: 300, steel: 40 },
    research: ['mortar', 'refinery'],
  };
}

const KINDS = ['wall', 'materialRack', 'bed', 'turret', 'workbench', 'wall', 'materialRack', 'stove', 'turret', 'firingStep'];
/** These take goods of two sorts, so that many have the one and wait for the other. */
const MIXED = ['smelter', 'stove', 'workbench', 'turret', 'smelter', 'fuelTank', 'stove', 'turret', 'wall', 'workbench'];

/**
 * Puts plans wherever one can go, many kinds in turn, until so many wait. `top` = the first row of the deck. With `clear`
 * what stands in the way is ordered down first: up to 95027c3 a plan did that by itself, and a full base has no other room.
 */
function plan(run: Run, wanted: number, kinds = KINDS, top = 0, clear = false): void {
  const b = run.world.state.battle;
  if (!b) throw new Error('no battle');
  let next = 0;
  const open = (): boolean => b.jobs.filter((j) => j.kind !== 'demolish').length < wanted;
  for (let round = 0; round < 6 && open(); round++) {
    for (let y = top; y < 9 && open(); y++) {
      for (let x = -9; x < 9 && open(); x++) {
        const had = b.jobs.length;
        const tile = run.tile(x, y);
        const order: GameCommand = { type: 'build.place', def: kinds[next % kinds.length] as string, tile, turned: false };
        refused = '';
        run.step(order);
        if (clear && refused.startsWith('stands:')) {
          run.step({ type: 'demolish.order', tile });
          run.step(order);
          // Still no place for it: what stands there stays.
          if (refused !== '' && b.jobs.length > had) run.step({ type: 'order.undo' });
        }
        if (b.jobs.length > had || (x + y) % 3 === 0) next++;
      }
    }
  }
}

/** `drives` = the machine sets out with the alarm and does not stop. */
const raid = (count: number, drives = false): Scene => ({
  config: starting(grown(17, 9)),
  ticks: 2700,
  prepare: () => undefined,
  // The alarm is one of the ticks that count.
  orders: { 0: [{ type: 'debug.raid', count }], 1: [{ type: 'lever.set', down: true }, ...(drives ? [{ type: 'travel.steer', dx: 1, dy: 0 } as const] : [])] },
});

const SCENES: Record<string, Scene> = {
  first: { config: starting(begun()), ticks: 1200, prepare: (run) => plan(run, 60) },
  bare: { config: START_CONFIGS.beginning, ticks: 1200, prepare: (run) => plan(run, 60) },
  grown: { config: starting(grown(18, 8)), ticks: 3600, prepare: () => undefined },
  // Two hours of work before the clock starts: by then many plans have a part of their goods.
  busy: {
    config: starting(busy()),
    ticks: 1200,
    prepare: (run) => {
      const steel = run.world.state.battle?.targets.steel;
      // Older versions take the same order in other words.
      run.step((steel && 'way' in steel ? { type: 'target.set', item: 'steel', way: 'endless', amount: 0 } : { type: 'target.set', item: 'steel', amount: 150, noLimit: true }) as GameCommand);
      plan(run, 36, MIXED, -9, true);
      for (let i = 0; i < 1200; i++) run.step();
    },
  },
  dark: { config: starting(grown(20, 8)), ticks: 3600, prepare: (run) => run.step({ type: 'travel.set', moving: true }) },
  raid40: raid(40),
  raid200: raid(200),
  ride200: raid(200, true),
};

/** A base out of a record, as it was in its heaviest hour. */
function played(file: string): Scene {
  const layout = JSON.parse(readFileSync(file, 'utf8')) as Layout;
  const config = startFrom(layout);
  return { config, seed: layout.seed, ticks: 1200, prepare: (run) => furnish(run.world, config, layout, run.order) };
}

const name = process.argv[2] ?? '';
const scene = name.endsWith('.json') ? played(name) : SCENES[name];
if (!scene) throw new Error(`scenes: ${Object.keys(SCENES).join(', ')}`);
const sim = createGameSim(scene.config);
/** Only the bundle that counts sets these up, by its banner. */
const { counts } = globalThis as { counts?: Record<string, number> };

const start = sim.createWorld(scene.seed ?? 8);
const { deck } = start.state.battle ?? { deck: { x: 0, y: 0 } };
let refused = '';
const heard = ({ events }: { events: readonly GameEvent[] }): void => {
  for (const e of events) if (e.type === 'command.rejected') refused = e.reason;
};
scene.prepare({
  world: start,
  step: (...commands) => heard(sim.step(start, commands)),
  order: (...commands) => heard(sim.order(start, commands)),
  tile: (x, y) => (deck.y + y) * start.state.map.width + deck.x + x,
});
const plans = start.state.battle?.jobs.length ?? 0;

/** Plays the scene once; the time of each tick, and what happened in it. */
function play(ticks: number): { ms: number[]; ends: [from: number, to: number][]; events: string[]; world: World } {
  const world = structuredClone(start);
  const out = { ms: [] as number[], ends: [] as [number, number][], events: [] as string[], world };
  for (let i = 0; i < LEAD; i++) sim.step(world, []);
  for (const name of Object.keys(counts ?? {})) (counts as Record<string, number>)[name] = 0;
  for (let i = 0; i < ticks && !world.over; i++) {
    const commands = scene?.orders?.[i] ?? [];
    const from = process.hrtime.bigint();
    const { events } = sim.step(world, commands);
    const to = process.hrtime.bigint();
    out.ms.push(Number(to - from) / 1e6);
    out.ends.push([Number(from / 1000n), Number(to / 1000n)]);
    for (const e of events) if (e.type === 'command.rejected') refused = e.reason;
    out.events.push([...new Set(events.map((e) => e.type))].join(' '));
  }
  return out;
}

if (counts) {
  const { ms } = play(scene.ticks);
  console.log(JSON.stringify(Object.fromEntries(Object.entries(counts).map(([what, n]) => [what, n / ms.length]))));
  process.exit(0);
}

// The very first time the engine has seen none of it: that is how a player meets a rare tick such as the alarm.
const cold = Math.max(...play(scene.ticks).ms);
const runs = Array.from({ length: TIMES }, () => play(scene.ticks));
const first = runs[0] as ReturnType<typeof play>;
const times = first.ms.map((_, i) => runs.map((r) => r.ms[i] as number).sort((a, b) => a - b));
const ms = times.map((t) => t[0] as number);
const sorted = [...ms].sort((a, b) => a - b);
const most = ms.indexOf(sorted.at(-1) as number);

// And again under the profiler, for the shares only.
const session = new Session();
session.connect();
interface Profile {
  nodes: { id: number; callFrame: { functionName: string; url: string }; children?: number[] }[];
  startTime: number;
  samples: number[];
  timeDeltas: number[];
}
const post = (method: string, params: object = {}): unknown => {
  let answer: unknown;
  (session as unknown as { post(m: string, p: object, done: (e: Error | null, r: unknown) => void): void }).post(method, params, (e, r) => {
    if (e) throw e;
    answer = r;
  });
  return answer;
};
post('Profiler.enable');
post('Profiler.setSamplingInterval', { interval: LOOK });
post('Profiler.start');
const seen = Array.from({ length: TIMES }, () => play(scene.ticks).ends).flat();
const { profile } = post('Profiler.stop') as { profile: Profile };

const parent = new Map(profile.nodes.flatMap((n) => (n.children ?? []).map((c) => [c, n.id] as const)));
const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
const own: Record<string, number> = {};
const all: Record<string, number> = {};
/** The functions on the way down to a node, from the one that runs outward: a function without a name counts for the one around it. */
const chains = new Map<number, string[]>();
const chain = (id: number): string[] => {
  let list = chains.get(id);
  if (!list) {
    list = [];
    for (let at: number | undefined = id; at !== undefined; at = parent.get(at)) {
      const f = nodes.get(at)?.callFrame.functionName;
      // The bundler puts a number behind a name that two files use, not the same one in every version.
      if (f && f !== '(root)' && f !== '(program)' && f !== '(idle)') list.push(f.replace(/\d+$/, ''));
    }
    chains.set(id, list);
  }
  return list;
};
let clock = profile.startTime;
let tick = 0;
profile.samples.forEach((id, i) => {
  const took = (profile.timeDeltas[i] as number) / 1000;
  clock += profile.timeDeltas[i] as number;
  while (tick < seen.length && (seen[tick] as [number, number])[1] < clock) tick++;
  if (clock < (seen[tick]?.[0] ?? Infinity)) return;
  const list = chain(id);
  if (list[0] === undefined) return;
  own[list[0]] = (own[list[0]] ?? 0) + took;
  for (const f of new Set(list)) all[f] = (all[f] ?? 0) + took;
});
const perTick = (list: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(list).map(([f, sum]) => [f, sum / seen.length]));

console.log(
  JSON.stringify({
    scene: name,
    ticks: ms.length,
    plans,
    refused,
    end: { plans: first.world.state.battle?.jobs.length ?? 0, monsters: first.world.state.battle?.monsters.length ?? 0, over: first.world.over?.reason ?? '' },
    hash: hashWorld(first.world),
    mean: times.reduce((sum, t) => sum + (t[Math.floor(t.length / 2)] as number), 0) / ms.length,
    p99: sorted[Math.floor(0.99 * sorted.length)],
    most: sorted.at(-1),
    cold,
    at: { tick: most, events: first.events[most] },
    own: perTick(own),
    all: perTick(all),
  }),
);
