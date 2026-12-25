import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../config';
import { handlers } from '../sim/commands';
import { deriveGame, initialState } from '../sim/create';
import { createGameSim, SYSTEMS } from '../sim';
import type { GameCommand } from '../sim/types';
import { checkClockOrder, checkClockStep } from './invariants';
import { bindRng } from './rng';
import { Recorder, replay } from './replay';
import { canonicalJson, hashWorld, loadWorld, saveWorld } from './serialize';
import { createSim } from './sim';
import type { System } from './types';

const sim = createGameSim();
const TICKS_PER_SECOND = defaultConfig.tickRate;

function run(seed: number, ticks: number, script: (tick: number) => GameCommand[] = () => []) {
  const world = sim.createWorld(seed);
  for (let i = 0; i < ticks; i++) sim.step(world, script(world.clock.tick));
  return world;
}

describe('rng streams', () => {
  it('gives the same sequence for the same seed and stream', () => {
    const a = bindRng({}, 42, 'story');
    const b = bindRng({}, 42, 'story');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
    for (const v of seqA) expect(v >= 0 && v < 1).toBe(true);
  });

  it('keeps streams independent: drawing from one never shifts another', () => {
    const s1: Record<string, number> = {};
    const s2: Record<string, number> = {};
    const combatOnly = bindRng(s1, 7, 'combat');
    const storyAfterNoise = bindRng(s2, 7, 'story');
    const noise = bindRng(s2, 7, 'combat');
    for (let i = 0; i < 50; i++) noise.next();
    const storyClean = bindRng(s1, 7, 'story');
    combatOnly.next();
    expect(Array.from({ length: 10 }, () => storyClean.next())).toEqual(
      Array.from({ length: 10 }, () => storyAfterNoise.next()),
    );
  });

  it('diverges across seeds and stream names', () => {
    expect(bindRng({}, 1, 'story').next()).not.toBe(bindRng({}, 2, 'story').next());
    expect(bindRng({}, 1, 'story').next()).not.toBe(bindRng({}, 1, 'crew').next());
  });

  it('int is inclusive on both ends and pick/weighted/shuffled behave', () => {
    const r = bindRng({}, 3, 't');
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 3));
    expect([...seen].sort()).toEqual([1, 2, 3]);
    expect(() => r.pick([])).toThrow();
    expect(() => r.weighted([1, 2], () => 0)).toThrow();
    expect(r.weighted(['a', 'b'], (x) => (x === 'b' ? 1 : 0))).toBe('b');
    const input = [1, 2, 3, 4, 5];
    const out = r.shuffled(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect([...out].sort()).toEqual(input);
  });
});

describe('engine determinism', () => {
  const script = (tick: number): GameCommand[] =>
    tick === 30 ? [{ type: 'drive', mode: 'flank' }] : tick === 300 ? [{ type: 'debug.combat', on: true }] : [];

  it('same seed + same commands = same world, bit for bit', () => {
    const a = run(1234, 900, script);
    const b = run(1234, 900, script);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('a save taken mid-run and loaded again continues identically', () => {
    const uninterrupted = run(99, 600, script);
    const first = run(99, 250, script);
    const restored = loadWorld(saveWorld(first), defaultConfig.version);
    while (restored.clock.tick < 600) sim.step(restored, script(restored.clock.tick));
    expect(hashWorld(restored)).toBe(hashWorld(uninterrupted));
  });

  it('a recorded command log replays to the same world', () => {
    const world = sim.createWorld(5);
    const rec = new Recorder(sim, world);
    for (let i = 0; i < 700; i++) rec.step(script(world.clock.tick));
    const replayed = replay(sim, JSON.parse(JSON.stringify(rec.log)));
    expect(hashWorld(replayed)).toBe(hashWorld(world));
    expect(rec.log.entries.map((e) => e.tick)).toEqual([30, 300]);
  });

  it('orders without a tick move no clock, and leave the world that one step with all of them leaves', () => {
    const orders: GameCommand[] = [{ type: 'drive', mode: 'flank' }, { type: 'door.lock', tile: -1, locked: true }, { type: 'debug.combat', on: true }];
    const together = sim.createWorld(7);
    const paused = sim.createWorld(7);
    const rec = new Recorder(sim, paused);
    for (let i = 0; i < 5; i++) [sim.step(together), rec.step()];
    const before = { ...paused.clock };
    const told = orders.slice(0, 2).flatMap((o) => rec.order([o]));
    expect(checkClockOrder(before, paused.clock)).toEqual([]);
    expect(paused.state.journey.drive).toBe('flank');
    expect(told.map((e) => [e.type, e.tick])).toEqual([['command.rejected', 5]]);
    // A record that ends here has the orders in it, and so has one that goes on: one entry for the tick.
    expect(rec.log.endTick).toBe(5);
    expect(hashWorld(replay(sim, rec.log))).toBe(hashWorld(paused));
    const loaded = loadWorld(saveWorld(paused), defaultConfig.version);
    const on = new Recorder(sim, loaded, rec.log);
    for (const r of [rec, on]) told.push(...r.step(orders.slice(2)));
    sim.step(together, orders);
    expect(rec.log.entries).toEqual([{ tick: 5, commands: orders }]);
    for (const world of [paused, loaded, replay(sim, rec.log), replay(sim, on.log)]) expect(hashWorld(world)).toBe(hashWorld(together));
    expect(checkClockOrder(before, paused.clock)).not.toEqual([]);
  });

  it('refuses a world or a log from another config', () => {
    const other = createGameSim({ ...defaultConfig, tickRate: 60 });
    const world = sim.createWorld(1);
    expect(() => other.step(world)).toThrow(/config/);
    const rec = new Recorder(sim, sim.createWorld(1));
    rec.step();
    expect(() => replay(other, rec.log)).toThrow(/config/);
  });
});

describe('clock freeze (director decision 2026-12-18)', () => {
  it('stops colony systems and the colony clock during combat; real systems keep running', () => {
    let colonyRuns = 0;
    let realRuns = 0;
    const colonySpy: System = { id: 'colony-spy', clock: 'colony', update: () => void colonyRuns++ };
    const realSpy: System = { id: 'real-spy', clock: 'real', update: () => void realRuns++ };
    const s = createSim({ config: defaultConfig, systems: [...SYSTEMS, colonySpy, realSpy], handlers, initialState, derive: deriveGame });
    const world = s.createWorld(1);
    for (let i = 0; i < 10; i++) s.step(world);
    s.step(world, [{ type: 'debug.combat', on: true }]);
    for (let i = 0; i < 9; i++) s.step(world);
    expect(realRuns).toBe(20);
    expect(colonyRuns).toBe(10);
    expect(world.clock.tick).toBe(20);
    expect(world.clock.colonyTick).toBe(10);
    expect(world.clock.time).toBeCloseTo(20 / TICKS_PER_SECOND, 10);
    expect(world.clock.colonyTime).toBeCloseTo(10 / TICKS_PER_SECOND, 10);
    // The machine keeps moving during the fight (journey runs on the real clock).
    const before = world.state.journey.distance;
    s.step(world);
    expect(world.state.journey.distance).toBeGreaterThan(before);
  });
});

describe('derived data slot (outside the world: never saved, never hashed)', () => {
  /** A sim whose derive hook counts its calls and whose one spy system reads ctx.derived every tick. */
  function countingSim() {
    const calls = { derive: 0 };
    const seen: unknown[] = [];
    const reader: System = { id: 'derived-reader', clock: 'real', update: (ctx) => void seen.push(ctx.derived) };
    const s = createSim({
      config: defaultConfig,
      systems: [...SYSTEMS, reader],
      handlers,
      initialState,
      derive: (world, config) => {
        calls.derive++;
        return deriveGame(world, config);
      },
    });
    return { s, calls, seen };
  }

  it('is built lazily, once per world object, and the same object is reused across ticks', () => {
    const { s, calls, seen } = countingSim();
    const world = s.createWorld(3);
    expect(calls.derive).toBe(0);
    for (let i = 0; i < 5; i++) s.step(world);
    expect(calls.derive).toBe(1);
    expect(new Set(seen).size).toBe(1);
    expect(s.derived(world)).toBe(seen[0]);
    expect(calls.derive).toBe(1);
  });

  it('is not part of the world: keys, hash and save are the same with or without it', () => {
    const { s } = countingSim();
    const a = s.createWorld(9);
    const b = s.createWorld(9);
    s.step(a);
    s.step(b);
    s.derived(a);
    expect(Object.keys(a).sort()).toEqual(['clock', 'meta', 'over', 'rng', 'state']);
    expect(hashWorld(a)).toBe(hashWorld(b));
    expect(saveWorld(a)).toBe(saveWorld(b));
  });

  it('a loaded or cloned world gets its own fresh build (the rebuild-after-load hook)', () => {
    const { s, calls } = countingSim();
    const world = s.createWorld(4);
    const first = s.derived(world);
    const loaded = loadWorld(saveWorld(world), defaultConfig.version);
    const cloned = structuredClone(world);
    expect(s.derived(loaded)).not.toBe(first);
    expect(s.derived(cloned)).not.toBe(first);
    expect(calls.derive).toBe(3);
  });

  it('dropDerived forgets it; the next use builds it again', () => {
    const { s, calls } = countingSim();
    const world = s.createWorld(5);
    const first = s.derived(world);
    s.dropDerived(world);
    expect(s.derived(world)).not.toBe(first);
    expect(calls.derive).toBe(2);
  });

  it('two sims never share derived data for the same world', () => {
    const one = countingSim();
    const two = countingSim();
    const world = one.s.createWorld(6);
    expect(one.s.derived(world)).not.toBe(two.s.derived(world));
  });
});

describe('commands and run end', () => {
  it('rejects bad commands with an event and keeps going', () => {
    const world = sim.createWorld(1);
    const res = sim.step(world, [{ type: 'drive', mode: 'warp' as never }, { type: 'nope' } as never]);
    expect(res.rejected).toHaveLength(2);
    expect(res.events.filter((e) => e.type === 'command.rejected')).toHaveLength(2);
    expect(world.clock.tick).toBe(1);
  });

  it('ends the run at the destination and stops stepping afterwards', () => {
    const cfg = defaultConfig.journey;
    const ticks = Math.ceil((cfg.length / cfg.speeds.flank) * defaultConfig.tickRate) + 5;
    const world = run(1, ticks, (t) => (t === 0 ? [{ type: 'drive', mode: 'flank' }] : []));
    expect(world.over).toEqual({ result: 'win', reason: expect.any(String) });
    const tick = world.clock.tick;
    expect(sim.step(world).events).toEqual([]);
    expect(world.clock.tick).toBe(tick);
  });

  it('refuses duplicate system ids and bad seeds', () => {
    expect(() =>
      createSim({ config: defaultConfig, systems: [...SYSTEMS, ...SYSTEMS], handlers, initialState, derive: deriveGame }),
    ).toThrow(/Duplicate/);
    expect(() => sim.createWorld(-1)).toThrow();
    expect(() => sim.createWorld(1.5)).toThrow();
  });
});

describe('serialization', () => {
  it('canonical JSON sorts keys and rejects non-plain data', () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    expect(() => canonicalJson({ x: Number.NaN })).toThrow();
    expect(() => canonicalJson({ x: undefined })).toThrow();
    expect(() => canonicalJson({ x: new Map() })).toThrow();
    expect(canonicalJson({ z: -0 })).toBe('{"z":0}');
  });

  it('refuses saves of another version', () => {
    const json = saveWorld(sim.createWorld(1));
    expect(() => loadWorld(json, defaultConfig.version + 1)).toThrow(/version/);
    expect(() => loadWorld('{"format":"x"}', defaultConfig.version)).toThrow();
  });
});

describe('determinism hygiene', () => {
  it('src/core, src/sim and src/config never use wall clocks or Math.random', () => {
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts') && !p.endsWith('.test.ts')) {
          // Strip comments first: the docs may name the forbidden calls.
          const src = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
          if (/Math\.random|Date\.now|new Date\(|performance\.now|setTimeout|setInterval/.test(src)) offenders.push(p);
        }
      }
    };
    walk(join(__dirname, '..', 'core'));
    walk(join(__dirname, '..', 'sim'));
    walk(join(__dirname, '..', 'config'));
    expect(offenders).toEqual([]);
  });

  // Engine boundary: the engine runs headless, so it may import only itself. No DOM, no Node, no UI,
  // no packages. (tsconfig.engine.json also compiles it without DOM or Node types.)
  it('src/core, src/sim and src/config import only from each other', () => {
    const src = resolve(__dirname, '..');
    const engine = ['core', 'sim', 'config'];
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.ts') && !p.endsWith('.test.ts')) {
          const text = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
          for (const m of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)) {
            const spec = m[1] ?? '';
            const top = spec.startsWith('.') ? relative(src, resolve(dir, spec)).split(/[\\/]/)[0] : null;
            if (top === null || top === undefined || !engine.includes(top)) offenders.push(`${relative(src, p)} imports ${spec}`);
          }
        }
      }
    };
    for (const d of engine) walk(join(src, d));
    expect(offenders).toEqual([]);
  });
});

describe('engine invariants', () => {
  it('hold on every step of a run that enters and leaves combat', () => {
    const world = sim.createWorld(77);
    for (let i = 0; i < 400; i++) {
      const before = { ...world.clock };
      const t = world.clock.tick;
      sim.step(world, t === 100 ? [{ type: 'debug.combat', on: true }] : t === 250 ? [{ type: 'debug.combat', on: false }] : []);
      expect(checkClockStep(before, world.clock, defaultConfig.tickRate)).toEqual([]);
    }
    expect(world.clock.colonyTick).toBe(400 - 150);
  });

  it('report a colony tick that slipped through a freeze', () => {
    const before = { tick: 10, time: 10 / TICKS_PER_SECOND, colonyTick: 5, colonyTime: 5 / TICKS_PER_SECOND, frozen: true };
    const after = { tick: 11, time: 11 / TICKS_PER_SECOND, colonyTick: 6, colonyTime: 6 / TICKS_PER_SECOND, frozen: true };
    expect(checkClockStep(before, after, TICKS_PER_SECOND)).toHaveLength(1);
    expect(checkClockStep(before, { ...after, colonyTick: 5, colonyTime: 5 / TICKS_PER_SECOND }, TICKS_PER_SECOND)).toEqual([]);
  });
});
