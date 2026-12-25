/**
 * Plays a record and writes down the base in its heaviest hour (./layout.ts). tools/layout.mjs bundles it with the rules
 * the record was made with:
 *   node <bundle> <record.json> <out.json> [part=0] [until] [carry.json]
 * A game that went on with later rules is played in parts, one for each of its rules: each hands the world on in
 * `carry.json` at the tick `until`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { START_CONFIGS } from '../../src/config';
import { hashWorld, loadWorld, saveWorld, type CommandLog } from '../../src/core';
import { createGameSim } from '../../src/sim';
import { hourTicks } from '../../src/sim/battle/calendar';
import { layoutOf, type Layout } from './layout';

const [file = '', out = '', part = '0', to = '', carry = ''] = process.argv.slice(2);
const log = JSON.parse(readFileSync(file, 'utf8')) as CommandLog & { endHash?: string };
/** A game that went on with later rules has the hashes of all of them. */
const rules = String(log.configHash).split('+');
const sim = Object.values(START_CONFIGS).map(createGameSim).find((s) => s.configHash === rules[Number(part)]);
const until = to === '' ? log.endTick : Number(to);
if (!sim || (to === '' && Number(part) !== rules.length - 1)) {
  console.error(rules.length > 1 ? `This game was played with ${rules.length} rules, one after the other: name all of their commits, each but the first with its first tick (a,b@tick).` : 'This record was made with the rules of another commit.');
  process.exit(2);
}
const { hoursPerDay } = sim.config.battle.time;
const hour = hourTicks(sim.config);
const before = carry && existsSync(carry) ? (JSON.parse(readFileSync(carry, 'utf8')) as { world: string; hours: [number, Hour][] }) : null;
const world = before ? loadWorld(before.world, sim.config.version) : sim.createWorld(log.seed);
world.meta.configHash = sim.configHash;
const orders = new Map(log.entries.map((e) => [e.tick, e.commands]));

interface Hour {
  /** As it was in the middle of it. */
  layout: Layout | null;
  ms: number[];
}
const hours = new Map<number, Hour>(before?.hours);
// The engine learns its work first, or the first hours would look dear.
const warm = sim.createWorld(log.seed);
for (let tick = 0; tick < Math.min(3 * hour, until); tick++) sim.step(warm, orders.get(tick) ?? []);
while (world.clock.tick < until && !world.over) {
  const b = world.state.battle;
  const now = b ? Math.floor((b.startTick + world.clock.colonyTick) / hour) : 0;
  let here = hours.get(now);
  if (!here) hours.set(now, (here = { layout: null, ms: [] }));
  // A raid is another matter, and has scenes of its own.
  if (here.ms.length >= hour / 2 && !b?.raid) here.layout ??= layoutOf(world, sim.config);
  const commands = orders.get(world.clock.tick) ?? [];
  const from = process.hrtime.bigint();
  sim.step(world, commands);
  const ms = Number(process.hrtime.bigint() - from) / 1e6;
  if (!b?.raid) here.ms.push(ms);
}
if (to !== '') {
  writeFileSync(carry, JSON.stringify({ world: saveWorld(world), hours: [...hours] }));
  process.exit(0);
}
// Given while the clock stood still at the end.
const late = orders.get(log.endTick);
if (late && world.clock.tick === log.endTick) sim.order(world, late);
if (log.endHash) console.log(hashWorld(world) === log.endHash ? 'The same game as recorded.' : 'NOT the same game as recorded: are these its rules?');

const mean = (ms: readonly number[]): number => ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length);
const p99 = (ms: readonly number[]): number => [...ms].sort((a, b) => a - b)[Math.floor(ms.length * 0.99)] ?? 0;
/** Hours of which a raid left too little say nothing. */
const whole = [...hours.entries()].flatMap(([n, { layout, ms }]) => (layout ? [[n, { layout, ms }] as const] : []));
const halves = new Map<number, (typeof whole)[number][]>();
for (const one of whole) {
  const half = Math.floor((2 * one[0]) / hoursPerDay);
  halves.set(half, [...(halves.get(half) ?? []), one]);
}
const cost = [...halves.entries()].map(([half, list]) => ({ half, list, ms: mean(list.flatMap(([, h]) => h.ms)) }));
for (const { half, list, ms } of cost) console.log(`  day ${1 + Math.floor(half / 2)}, ${half % 2 ? 'second' : 'first'} half: ${ms.toFixed(3)} ms a tick, 99% below ${p99(list.flatMap(([, h]) => h.ms)).toFixed(2)}, up to ${Math.max(...list.map(([, h]) => h.layout.orders.length))} plans`);
const heavy = cost.sort((a, b) => b.ms - a.ms)[0]?.list.sort((a, b) => mean(b[1].ms) - mean(a[1].ms))[0]?.[1];
if (!heavy) throw new Error('nothing was played outside raids');
heavy.layout.was = { mean: Number(mean(heavy.ms).toFixed(3)), p99: Number(p99(heavy.ms).toFixed(3)) };
writeFileSync(out, `${JSON.stringify(heavy.layout)}\n`);
const { hour: at, was, otters, objects, orders: plans } = heavy.layout;
console.log(`heaviest: day ${1 + Math.floor(at / hoursPerDay)}, ${at % hoursPerDay}:00, ${was.mean} ms a tick; ${otters.length} otters, ${objects.length} things, ${plans.length} plans -> ${out}`);
