// The rules of one version in one file, without a picture, and the bots of that version: what a record made with it is played
// with, and beside.
//   npm run rules -- [commit ...] [bots=commit] [out=dist/rules]
// Without a commit it is the last one; `bots=` takes the bots of another version, when those of its own were broken. It
// writes <out>/rules-<config hash of a new game>-<commit>.mjs. The files belong outside the repository, beside the page that was
// handed out; any of them can be made again from its commit. tools/compare.ts reads them.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const out = resolve(args.find((a) => a.startsWith('out='))?.slice(4) ?? join(root, 'dist', 'rules'));
const bots = args.find((a) => a.startsWith('bots='))?.slice(5);
const commits = args.filter((a) => !a.includes('='));
const git = (...words) => execFileSync('git', words, { cwd: root, maxBuffer: 1 << 28 });

mkdirSync(out, { recursive: true });
for (const name of commits.length > 0 ? commits : ['HEAD']) {
  const commit = git('rev-parse', '--verify', `${name}^{commit}`).toString().trim();
  const tree = mkdtempSync(join(tmpdir(), 'night-machine-rules-'));
  try {
    execFileSync('tar', ['-x', '-C', tree], { input: git('archive', commit, 'src') });
    execFileSync('tar', ['-x', '-C', tree], { input: git('archive', bots ?? commit, 'tools/bots') });
    writeFileSync(join(tree, 'rules.ts'), `
      export { START_CONFIGS } from './src/config';
      export { hashWorld, loadWorld, saveWorld } from './src/core';
      export { createGameSim } from './src/sim';
      export { BOTS, battleBot } from './tools/bots/battlebots';
      export const COMMIT = '${commit}';
    `);
    const file = join(out, `making-${commit}.mjs`);
    await build({ entryPoints: [join(tree, 'rules.ts')], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: true, outfile: file, logLevel: 'warning' });
    const rules = await import(pathToFileURL(file).href);
    const hash = rules.createGameSim(rules.START_CONFIGS.beginning).configHash;
    const kept = join(out, `rules-${hash}-${commit.slice(0, 7)}.mjs`);
    renameSync(file, kept);
    console.log(`${kept} (${(statSync(kept).size / 1024).toFixed(0)} KB)`);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
}
