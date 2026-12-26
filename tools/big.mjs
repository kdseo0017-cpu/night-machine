/**
 * The great battle, measured (by hand, not a CI gate): tools/big/scene.ts has the scene. What a picture of it takes: the
 * scenes great-... of tools/look-scenes.ts, with `node tools/look-bench.mjs parts`.
 *
 *   node tools/big.mjs ticks [four,nine] [100,200,500] [standing,driving]    the world's step, each system on its own
 *
 * Milliseconds: the middle, the slowest of twenty, of a hundred, and the longest. Let nothing else run beside it.
 */
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { systemClocks } from './big/clocks.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [what = 'ticks', bases = 'four,nine', counts = '100,200,500', ways = 'standing,driving'] = process.argv.slice(2);
if (what !== 'ticks') throw new Error(`ticks, not ${what}`);

const outfile = join(root, 'dist', 'big', 'ticks.mjs');
await build({ entryPoints: [join(root, 'tools', 'big', 'ticks.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile, plugins: [systemClocks()], logLevel: 'warning' });
const ms = (n) => n.toFixed(2).padStart(7);
for (const base of bases.split(',')) for (const way of ways.split(',')) for (const count of counts.split(',')) {
  const r = JSON.parse(execFileSync('node', [outfile, base, count, way], { maxBuffer: 1 << 26 }).toString());
  console.log(`\n${base} modules, ${way}, ${count} monsters (${r.monsters.mean.toFixed(0)} on average, ${r.monsters.left} at the end), ${r.ticks} ticks, world ${r.hash}; clearing memory ${r.gc.share.toFixed(3)} a tick, longest ${r.gc.longest.toFixed(1)}`);
  console.log(`  ${''.padEnd(20)} middle   1 in 20  1 in 100  longest`);
  for (const x of r.rows) console.log(`  ${x.name.padEnd(20)}${ms(x.mid)}  ${ms(x.p95)}  ${ms(x.p99)}  ${ms(x.most)}`);
}
