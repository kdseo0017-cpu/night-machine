/**
 * What a merge did to the numbers: compares every key of `src/config` of both sides and of where they parted with the
 * result, and names each one that did not simply take the side that changed it. Changes nothing.
 *
 *   npm run merged                 during a merge, before its commit: HEAD, MERGE_HEAD and the files as they are now
 *   npm run merged -- <commit>     a merge that is committed
 */
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const root = git('rev-parse', '--show-toplevel');
const commit = process.argv[2];
const [ours, theirs] = commit ? [`${commit}^1`, `${commit}^2`] : ['HEAD', 'MERGE_HEAD'];
const base = git('merge-base', ours, theirs);
mkdirSync(join(root, 'dist'), { recursive: true });
const work = mkdtempSync(join(root, 'dist', 'merged-'));

async function configOf(name, from) {
  let src = root;
  if (from) {
    src = join(work, name);
    mkdirSync(src);
    execFileSync('tar', ['-x', '-C', src], { input: execFileSync('git', ['-C', root, 'archive', from, 'src'], { maxBuffer: 1 << 28 }) });
  }
  const outfile = join(work, `${name}.mjs`);
  await build({ entryPoints: [join(src, 'src/config/index.ts')], bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'error' });
  return (await import(pathToFileURL(outfile).href)).battleConfig;
}

/** Every leaf by its path; a list is one leaf. */
function leaves(value, path = '', out = new Map()) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) for (const key of Object.keys(value)) leaves(value[key], path ? `${path}.${key}` : key, out);
  else out.set(path, JSON.stringify(value));
  return out;
}

try {
  const [was, a, b, now] = (await Promise.all([configOf('base', base), configOf('ours', ours), configOf('theirs', theirs), configOf('result', commit ?? null)])).map((c) => leaves(c));
  const groups = { 'changed on one side, and not in the result': [], 'changed on both sides in different ways': [], 'as on neither side': [] };
  for (const key of [...new Set([...was.keys(), ...a.keys(), ...b.keys(), ...now.keys()])].sort()) {
    const [w, x, y, z] = [was, a, b, now].map((m) => m.get(key) ?? '-');
    const line = `${key}: was ${w}, ours ${x}, theirs ${y}, now ${z}`;
    if (z !== x && z !== y) groups['as on neither side'].push(line);
    else if (x !== y && x !== w && y !== w) groups['changed on both sides in different ways'].push(line);
    else if (x !== y && z === w) groups['changed on one side, and not in the result'].push(line);
  }
  console.log(`src/config, ${now.size} numbers`);
  for (const [name, lines] of Object.entries(groups)) {
    console.log(`${name}: ${lines.length === 0 ? 'none' : ''}`);
    for (const line of lines) console.log(`  ${line}`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
