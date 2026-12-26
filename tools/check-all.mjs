// `npm run check`: types, build, tests and determinism with all cores of one machine.
//   npm run check
// Types and build come first: they take seconds, and nothing else is worth its minutes when they fail. Then the tests
// have all cores but one, and determinism the last; when the tests are through, determinism takes their cores as well.
// More processes than cores would be no faster and would make tests that play long days run into their limit.
// GitHub shares the same work out over several machines: .github/workflows/ci.yml.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = (name) => join(root, 'node_modules', '.bin', name);
const cores = availableParallelism();
const began = Date.now();

/** `loud`: prints as it comes; else all at once at the end, so that two do not talk into each other. */
function run(name, command, args, loud = false) {
  const from = Date.now();
  const child = spawn(command, args, { cwd: root, stdio: ['ignore', loud ? 'inherit' : 'pipe', loud ? 'inherit' : 'pipe'] });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream?.on('data', (data) => (said += data));
  const ended = new Promise((done) => {
    child.on('error', (e) => done({ name, ok: false, said: String(e) }));
    child.on('close', (code) => done({ name, ok: code === 0, said }));
  }).then((result) => {
    process.stdout.write(result.said);
    console.log(`-- ${name}: ${result.ok ? 'ok' : 'FAILED'}, ${((Date.now() - from) / 1000).toFixed(0)} s`);
    return result;
  });
  return { child, ended };
}

function finish(results) {
  const bad = results.filter(({ ok }) => !ok).map(({ name }) => name);
  console.log(`\ncheck: ${bad.length === 0 ? 'all is well' : `FAILED: ${bad.join(', ')}`}, ${((Date.now() - began) / 60000).toFixed(1)} min`);
  process.exit(bad.length === 0 ? 0 : 1);
}

const first = await Promise.all([
  run('types', bin('tsc'), ['--noEmit']),
  run('types of the engine', bin('tsc'), ['--noEmit', '-p', 'tsconfig.engine.json']),
  run('build', process.execPath, ['tools/build.mjs']),
].map(({ ended }) => ended));
if (first.some(({ ok }) => !ok)) finish(first);

const determinism = run('determinism', process.execPath, ['dist/tools/determinism.mjs', '--jobs=1']);
const tests = run('tests', bin('vitest'), ['run', `--maxWorkers=${Math.max(1, cores - 1)}`], true);
void tests.ended.then(() => determinism.child.exitCode === null && determinism.child.kill('SIGUSR2'));
finish([...first, ...(await Promise.all([tests.ended, determinism.ended]))]);
