// Plays every part of tools/browser-check.mjs with the real mouse and keys, but without a picture and side by side: does
// each click, key and window do what it should? What the picture looks like is not asked here (npm run look).
//   npm run build && node tools/behave.mjs [parts=all] [WxH=1280x720] [painter=blind]
//   npm run behave -- first,hand
//   npm run behave -- all 1280x720 look      the same with real drawing, pictures in a folder of dist/shots: once for a file that is handed out
// Prints what failed, and with VERBOSE=1 all that was asked, and when. Exits 1 on any failure.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { built, PAGE, root, sideBySide, tidy, use } from './check/kit.mjs';

/** The parts, and about how many seconds each takes: the longest begin first. */
const PARTS = { growth: 100, dark: 95, still: 85, first: 65, fight: 55, raid: 50, outside: 40, day: 30, table: 30, gun: 30, base: 28, chase: 28, dawn: 14, hand: 13, lost: 13 };

const wanted = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : Object.keys(PARTS);
const [width, height] = (process.argv[3] ?? '1280x720').split('x');
const painter = process.argv[4] ?? 'blind';
/** One picture of the look keeps the whole processor busy; two pages that draw now and then still share it well. */
const many = painter === 'look' ? Math.ceil(cpus().length / 2) : cpus().length + 1;
const strange = wanted.filter((name) => !(name in PARTS));
if (strange.length > 0) throw new Error(`no such part: ${strange.join(', ')} (${Object.keys(PARTS).join(', ')})`);

built();
/** Every page has a folder of its own for its pictures; the last three of each painter are kept. */
const shots = join(root, 'dist', 'shots', `${painter}-${createHash('sha1').update(readFileSync(PAGE)).digest('hex').slice(0, 8)}`);
mkdirSync(shots, { recursive: true });
use(shots);
tidy(join(root, 'dist', 'shots'), (name) => /^(look|plain|both|blind)-[0-9a-f]{8}$/.exec(name)?.[1]);
const began = Date.now();
let [asked, failed] = [0, 0];
const play = ({ name }) => new Promise((done) => {
  const from = Date.now();
  const child = spawn(process.execPath, [join(root, 'tools', 'browser-check.mjs'), width, height, shots, '8', painter, name], { env: { ...process.env, CHECK_RUSH: '1' } });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => {
    said += data;
    if (process.env.VERBOSE) process.stdout.write(String(data).replace(/^(?=.)/gm, `${name} ${((Date.now() - from) / 1000).toFixed(1)} s  `));
  });
  child.on('close', (status) => {
    const lines = said.split('\n');
    const [good, bad] = ['ok ', 'FAIL'].map((mark) => lines.filter((line) => line.startsWith(mark)));
    asked += good.length + bad.length;
    // A part that broke off says why at its end.
    const off = status !== 0 && bad.length === 0;
    failed += bad.length + (off ? 1 : 0);
    console.log(`-- ${name}: ${((Date.now() - from) / 1000).toFixed(0)} s, ${good.length} good${bad.length ? `, ${bad.length} bad` : ''}${off ? ', BROKE OFF' : ''}`);
    if (!process.env.VERBOSE) for (const line of off ? lines.slice(-25) : bad) console.log(`   ${line}`);
    done();
  });
});
// The chase in the plain picture measures the frame rate: it has the machine for itself.
const apart = painter === 'plain' ? ['chase'] : [];
const jobs = wanted.map((name) => ({ name, takes: PARTS[name] }));
await sideBySide(jobs.filter(({ name }) => !apart.includes(name)), play, Number(process.env.CHECK_JOBS) || many);
await sideBySide(jobs.filter(({ name }) => apart.includes(name)), play, 1);
console.log(`\n${asked} questions in ${((Date.now() - began) / 1000).toFixed(0)} s, ${failed} failure(s)`);
process.exit(failed === 0 ? 0 : 1);
