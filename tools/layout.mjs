/**
 * Takes the base out of a record at its heaviest hour, as a scene for `npm run ticks`:
 *   npm run layout -- <record.json> <commit> [name=played]
 * `commit` = the one whose rules the record was made with. It writes tools/ticks/<name>.json, which `npm run ticks` then
 * plays under that name beside the other scenes. In it are places, numbers and the ids of the content, nothing about who
 * played, when or on what. The record itself stays outside the repository.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [record, commit, name = 'played'] = process.argv.slice(2);
if (!record || !commit || !/^[a-z][a-z0-9]*$/.test(name)) {
  console.error('usage: npm run layout -- <record.json> <commit> [name]');
  process.exit(2);
}
const tree = mkdtempSync(join(tmpdir(), 'night-machine-layout-'));
try {
  execFileSync('tar', ['-x', '-C', tree], { input: execFileSync('git', ['archive', commit, 'src'], { cwd: root, maxBuffer: 1 << 28 }) });
  mkdirSync(join(tree, 'tools', 'ticks'), { recursive: true });
  for (const file of ['layout.ts', 'take.ts']) copyFileSync(join(root, 'tools', 'ticks', file), join(tree, 'tools', 'ticks', file));
  const bundle = join(tree, 'take.mjs');
  await build({ entryPoints: [join(tree, 'tools', 'ticks', 'take.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: bundle, logLevel: 'warning' });
  execFileSync('node', [bundle, resolve(record), join(root, 'tools', 'ticks', `${name}.json`)], { stdio: 'inherit' });
} catch (e) {
  process.exitCode = typeof e.status === 'number' ? e.status : 1;
  if (typeof e.status !== 'number') console.error(e.message);
} finally {
  rmSync(tree, { recursive: true, force: true });
}
