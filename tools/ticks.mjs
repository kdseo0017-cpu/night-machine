/**
 * What a tick costs, beside an older version (for the record, not a CI gate).
 *   npm run ticks                      the files as they are now beside the last commit
 *   npm run ticks -- <commit>          beside another commit, a branch or a tag
 *   npm run ticks -- <commit> <scene>  only these scenes, with commas between
 * The scenes stand in tools/ticks/bench.ts. Both versions play the same ones with the bench of today, in turns and one
 * at a time; of two rounds the lower number counts, and what looks slower
 * is measured twice more before it is marked. Let nothing else run beside it. It ends with 1 when a number is marked
 * as slower.
 */
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { COUNTS, counting } from './ticks/count.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCENES = {
  first: 'day 1, benches, 60 plans and too few goods for them',
  bare: 'day 1, no benches yet, 60 plans',
  grown: 'day 18, four modules, at rest',
  busy: 'day 18, four modules, eight otters at work, over 30 plans, many half supplied',
  dark: 'day 20, four modules, on the move in the dark',
  raid40: 'raid of 40',
  raid200: 'raid of 200',
  ride200: 'raid of 200, the machine drives through it',
};
/** Bases out of records, taken with `npm run layout`. */
const LAYOUTS = Object.fromEntries(readdirSync(join(root, 'tools', 'ticks')).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), join(root, 'tools', 'ticks', f)]));
for (const name of Object.keys(LAYOUTS)) SCENES[name] = 'a base as somebody played it, in its heaviest hour';
const ROUNDS = 2;
/** From this share more than before a number is marked: less than that the computer does by itself, most of all to a single tick. */
const WORSE = { mean: 0.1, p99: 0.15, most: 0.3, cold: 0.3 };
/** And from this many ms on. */
const FELT = { mean: 0.005, p99: 0.05, most: 0.5, cold: 2 };
/** The profile only looks now and then: a function that takes less than this says nothing by its change. */
const SEEN = 0.005;

const [base = 'HEAD', wanted = Object.keys(SCENES).join(',')] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28 });
const commit = git('rev-parse', '--short', '--verify', `${base}^{commit}`).toString().trim();
const out = join(root, 'dist', 'ticks');
rmSync(out, { recursive: true, force: true });

/** Counters that have no place in a version. */
const uncounted = { before: new Set(), now: new Set() };
/** The bench with the sources of one version, and the same again with counters. */
async function bundle(side) {
  let from = root;
  if (side === 'before') {
    from = join(out, 'src-before');
    mkdirSync(join(from, 'tools', 'ticks'), { recursive: true });
    execFileSync('tar', ['-x', '-C', from], { input: git('archive', commit, 'src') });
    for (const file of ['bench.ts', 'layout.ts']) copyFileSync(join(root, 'tools', 'ticks', file), join(from, 'tools', 'ticks', file));
  }
  const outfile = join(out, `${side}.mjs`);
  const options = { entryPoints: [join(from, 'tools', 'ticks', 'bench.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node22', logLevel: 'warning' };
  const counted = join(out, `${side}-counts.mjs`);
  const zero = JSON.stringify(Object.fromEntries(Object.keys(COUNTS).map((name) => [name, 0])));
  await build({ ...options, outfile });
  await build({ ...options, outfile: counted, banner: { js: `globalThis.counts = ${zero};` }, plugins: [counting((name) => uncounted[side].add(name))] });
  return { times: outfile, counts: counted };
}

const run = promisify(execFile);
async function measure(file, scene) {
  try {
    return JSON.parse((await run('node', [file, LAYOUTS[scene] ?? scene], { maxBuffer: 1 << 26 })).stdout);
  } catch (e) {
    return { failed: String(e.stderr || e.message).split('\n').find((l) => /Error/.test(l)) ?? String(e.message) };
  }
}
const worse = (before, now, k) => now[k] > before[k] * (1 + WORSE[k]) && now[k] - before[k] > FELT[k];
const lower = (a, b) => {
  if (!a || a.failed || b.failed) return a?.failed ? a : b;
  const best = { ...(b.mean < a.mean ? b : a) };
  for (const k of ['mean', 'p99', 'most', 'cold']) best[k] = Math.min(a[k], b[k]);
  return best;
};

const ms = (n) => n.toFixed(n < 1 ? 3 : 1);
const change = (now, then) => `${now >= then ? '+' : ''}${Math.round((100 * (now - then)) / then)}%`;
const table = (rows) => {
  const wide = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  for (const r of rows) console.log(`  ${r.map((c, i) => (i === 0 ? c.padEnd(wide[i]) : c.padStart(wide[i]))).join('  ')}`);
};
/** Above these nothing is told apart. */
const OUTER = new Set(['play', 'run', 'step', 'update']);

const began = Date.now();
const files = { before: await bundle('before'), now: await bundle('now') };
console.log(`ms a tick: before = ${commit}, now = the files as they are\n`);
let marked = 0;
for (const scene of wanted.split(',')) {
  if (!SCENES[scene]) throw new Error(`scenes: ${Object.keys(SCENES).join(', ')}`);
  const got = {};
  const measureBoth = async () => {
    for (let i = 0; i < ROUNDS; i++) for (const side of i % 2 ? ['now', 'before'] : ['before', 'now']) got[side] = lower(got[side], await measure(files[side].times, scene));
  };
  await measureBoth();
  if (!got.before.failed && !got.now.failed && Object.keys(WORSE).some((k) => worse(got.before, got.now, k))) await measureBoth();
  const { before, now } = got;
  console.log(`${scene}: ${SCENES[scene]}`);
  if (before.failed || now.failed) {
    for (const [side, x] of Object.entries(got)) if (x.failed) console.log(`  ${side} cannot play it: ${x.failed}`);
    if (now.failed) process.exitCode = 1;
    console.log('');
    continue;
  }
  const rows = [['', 'before', 'now', 'change', '']];
  for (const [k, label] of [['mean', 'mean'], ['p99', '99% are below'], ['most', 'longest'], ['cold', 'longest, first time']]) {
    const slower = worse(before, now, k);
    if (slower) marked++;
    rows.push([label, ms(before[k]), ms(now[k]), change(now[k], before[k]), slower ? '<-- slower' : '']);
  }
  table(rows);
  const [did, does] = await Promise.all([measure(files.before.counts, scene), measure(files.now.counts, scene)]);
  const n = (x) => x.toFixed(x > 0 && x < 10 ? 2 : 0);
  console.log('  what it does in a tick, the same on every computer:');
  table(Object.keys(COUNTS).map((name) => {
    const [a, b] = [did, does].map((x, i) => (x.failed || uncounted[i ? 'now' : 'before'].has(name) ? null : x[name]));
    return [`  ${name}`, a === null ? '?' : n(a), b === null ? '?' : n(b), a && b !== null ? change(b, a) : ''];
  }));
  const same = before.hash === now.hash;
  console.log(`  longest at tick ${now.at.tick}${now.at.events ? ` (${now.at.events})` : ''}; ${same ? `same game, ends with ${now.hash}` : `NOT the same game: ends with ${before.hash} before, ${now.hash} now`}`);
  if (now.refused && scene !== 'first') console.log(`  a command of the scene was refused: ${now.refused}`);
  // The dearest of either version, so that one that went away shows too.
  const lines = (which, n) =>
    [...new Set([...Object.keys(before[which]), ...Object.keys(now[which])])]
      .filter((f) => !OUTER.has(f))
      .map((f) => [f, before[which][f] ?? 0, now[which][f] ?? 0])
      .sort((a, b) => Math.max(b[1], b[2]) - Math.max(a[1], a[2]))
      .slice(0, n)
      .map(([f, then, is]) => [f, ms(then), ms(is), then === 0 ? 'new' : is === 0 ? 'gone' : Math.max(then, is) < SEEN ? '' : change(is, then)]);
  console.log('  what takes it, with all it calls:');
  table(lines('all', 12).map((r) => [`  ${r[0]}`, ...r.slice(1)]));
  console.log('  by itself:');
  table(lines('own', 6).map((r) => [`  ${r[0]}`, ...r.slice(1)]));
  console.log('');
}
if (marked > 0) process.exitCode = 1;
console.log(`${marked} number(s) marked as slower; ${Math.round((Date.now() - began) / 1000)} s`);
