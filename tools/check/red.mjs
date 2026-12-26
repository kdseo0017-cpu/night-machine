// Proves `npm run check`: puts faults into a copy of the game, and asks whether the check turns red for each of them, in the
// part that is there for it and in no other.
//   node tools/check/red.mjs
// Nothing under src/ is touched: the copy is in dist/faults/red. It takes as long as the whole check. Exits 1 when a fault stays unseen.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './kit.mjs';

const SYSTEM = 'src/sim/battle/system.ts';
const STEP = '    const g = openBattle(ctx);\n    if (!g) return;\n';

/** `faults`: `file` gets `put` in the place of `old`, or before everything else without one. */
const PROOFS = [
  {
    what: 'a wrong reason for a refused order, and a game that leaves something behind for the next one in the same process',
    faults: [
      { file: 'src/sim/battle/tier.ts', old: "if (!next) return 'topTier';", put: "if (!next) return 'upgradeOrdered';" },
      { file: SYSTEM, put: 'let first = -1;\n' },
      { file: SYSTEM, old: STEP, put: `${STEP}    if (first < 0) first = ctx.world.meta.seed;\n    if (first !== ctx.world.meta.seed && g.tick === 100) g.b.signal += 1e-9;\n` },
    ],
    run: ['tools/check-all.mjs'],
    says: [/-- types: ok/, /-- build: ok/, /-- tests: FAILED/, /-- determinism: FAILED/, /FAIL battle seed \d+: run (\w+) rerun (?!\1)/, /check: FAILED: tests, determinism/],
  },
  {
    what: 'something that counts the steps outside the world',
    faults: [
      { file: SYSTEM, put: 'let steps = 0;\n' },
      { file: SYSTEM, old: STEP, put: `${STEP}    if (++steps === 12000) g.b.signal += 1e-9;\n` },
    ],
    run: ['dist/tools/determinism.mjs', '2'],
    says: [/FAIL .*(goes its own way|orders in a pause (\w+) replay (?!\2))/, /determinism: \d+ failure/],
  },
];

const at = join(root, 'dist', 'faults', 'red');
const run = (args) => new Promise((done) => {
  const child = spawn(process.execPath, args, { cwd: at });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (said += data));
  child.on('close', (status) => done({ said, status }));
});

let unseen = 0;
for (const { what, faults, run: args, says } of PROOFS) {
  rmSync(at, { recursive: true, force: true });
  mkdirSync(at, { recursive: true });
  for (const part of ['src', 'tools', 'docs', 'types', 'package.json', 'tsconfig.json', 'tsconfig.engine.json', 'vitest.config.ts']) cpSync(join(root, part), join(at, part), { recursive: true });
  symlinkSync(join(root, 'node_modules'), join(at, 'node_modules'));
  for (const { file, old, put } of faults) {
    const text = readFileSync(join(at, file), 'utf8');
    if (old && text.split(old).length !== 2) throw new Error(`the place in ${file} is not there any more: ${old}`);
    writeFileSync(join(at, file), old ? text.replace(old, () => put) : put + text);
  }
  const built = await run(['tools/build.mjs', 'tools']);
  if (built.status !== 0) throw new Error(built.said);
  const { said, status } = await run(args);
  const missing = says.filter((x) => !x.test(said));
  const found = status === 1 && missing.length === 0;
  if (!found) unseen++;
  console.log(`${found ? 'found ' : 'UNSEEN'} ${what}`);
  for (const line of said.split('\n').filter((x) => /^(FAIL |-- |check: |determinism: )|^ FAIL /.test(x)).slice(0, 14)) console.log(`         ${line.slice(0, 200)}`);
  if (!found) console.log(`       exit ${status}, not said: ${missing.join(', ')}`);
}
process.exit(unseen > 0 ? 1 : 0);
