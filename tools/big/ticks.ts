/**
 * What the world's step costs in the great battle, each system on its own (node tools/big.mjs ticks). tools/big.mjs builds it with
 * a clock round every call that src/sim/battle/system.ts makes. A battle is played several times from the same world and of
 * each tick the shortest time counts: a hiccup of the computer hits another tick each time and drops out.
 */
import { PerformanceObserver } from 'node:perf_hooks';
import { hashWorld } from '../../src/core';
import { great, type Great } from './scene';

const TIMES = 3;
/** Ticks from the lever: the crowd arrives, and then fights at full number. */
const FROM = 900, TO = 2100;
const [base = 'four', monsters = '500', way = 'driving', ...flags] = process.argv.slice(2);
const what: Great = { base: base as Great['base'], monsters: Number(monsters), drives: way === 'driving' };

const spent: Record<string, number> = {};
(globalThis as Record<string, unknown>).clocked = <T>(name: string, run: () => T): T => {
  const from = performance.now();
  try {
    return run();
  } finally {
    spent[name] = (spent[name] ?? 0) + performance.now() - from;
  }
};

const pauses: number[] = [];
const watch = new PerformanceObserver((list) => pauses.push(...list.getEntries().map((e) => e.duration)));
watch.observe({ entryTypes: ['gc'] });

const { sim, world: start, orders } = great(what);
const best: Record<string, number>[] = [];
let hash = '', most = 0, sum = 0, left = 0;
for (let round = 0; round <= TIMES; round++) {
  const world = structuredClone(start);
  for (let i = 0; i < TO && !world.over; i++) {
    for (const name of Object.keys(spent)) spent[name] = 0;
    const from = performance.now();
    sim.step(world, i === 0 ? orders : []);
    spent['the whole step'] = performance.now() - from;
    if (round === 0 || i < FROM) continue;
    const at = (best[i - FROM] ??= {});
    for (const [name, t] of Object.entries(spent)) at[name] = Math.min(at[name] ?? Infinity, t);
    if (round === 1) {
      const n = world.state.battle?.monsters.length ?? 0;
      most = Math.max(most, n);
      sum += n;
      left = n;
    }
  }
  hash = hashWorld(world);
}
await new Promise((done) => setTimeout(done, 20));
const names = [...new Set(best.flatMap((x) => Object.keys(x)))];
const rows = names
  .map((name) => {
    const list = best.map((x) => x[name] ?? 0).sort((a, b) => a - b);
    const at = (share: number): number => list[Math.min(list.length - 1, Math.floor(share * list.length))] as number;
    return { name, mean: list.reduce((a, b) => a + b, 0) / list.length, mid: at(0.5), p95: at(0.95), p99: at(0.99), most: at(1) };
  })
  .sort((a, b) => b.p95 - a.p95);
console.log(JSON.stringify({ what, hash, ticks: best.length, monsters: { most, mean: sum / best.length, left }, gc: { share: pauses.reduce((a, b) => a + b, 0) / ((TIMES + 1) * TO), longest: Math.max(0, ...pauses), pauses: pauses.length }, rows: flags.includes('all') ? rows : rows.filter((r) => r.p95 >= 0.01) }));
