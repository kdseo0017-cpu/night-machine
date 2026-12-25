// Before and after on one sheet: takes fixed scenes of the game as it is now and as it was at a commit, and shows what
// differs. The clock and the dice stand still (tools/check/still.mjs), so what differs comes from the change.
//   npm run build && npm run look                       the scenes that the changed files can touch, against HEAD
//   npm run look -- raid,dark --base=97d31c4            these scenes, against that commit
//   npm run look -- all --base=97d31c4                  all of them, before a file is handed out
//   npm run look -- all --twice                         the page against itself: how still the scenes stand
// Writes dist/look/sheet.png (only the scenes that differ) and every picture beside it. Exits 1 when a picture is black,
// when things have vanished from it or when the page reported an error; whether a change is good is for the eye.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { browser, built, PAGE, root, saves, sideBySide } from './check/kit.mjs';
import { PICTURES, take, taken } from './check/still.mjs';
import { compare, sheet } from './check/sheet.mjs';

/** What a file can touch. The first line that fits counts; a file that fits none touches every scene. */
const FIGHT = ['raid', 'raidLight', 'driving', 'dark'];
const TOUCHES = [
  [/^(?!src\/)|\.test\.ts$|\/(sound|measure|testHouse)\.ts$/, []],
  [/^src\/ui\/(hud|panels|words|notes|guide|diary|research|skills|options|orders|saves|i18n|raising|laterSigns)\.ts$|^src\/ui\/(style\.css|index\.html)$|\/portraits\.ts$/, ['windows']],
  [/^src\/ui\/(stage|art|rays)\.ts$/, ['plain']],
  [/^src\/ui\/look\/(flames|strokes|beams|jolt|gl\/(fire|clouds|baked|bend|sprites))\.ts$|\/look\/baked\//, FIGHT],
  [/^src\/ui\/look\/(walls|pour)\.ts$/, ['base', 'walls', 'raid', 'raidLight']],
  [/^src\/ui\/look\/(ruts|pods|flow)\.ts$/, ['base', 'driving', 'dark']],
  [/^src\/ui\/look\/gaze\.ts$/, ['dark']],
  [/^src\/ui\/look\//, Object.keys(PICTURES).filter((name) => name !== 'plain')],
];

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const option = (name) => process.argv.find((x) => x.startsWith(`--${name}=`))?.slice(name.length + 3);
const asked = process.argv.slice(2).filter((x) => !x.startsWith('--'))[0];
const twice = process.argv.includes('--twice');
const file = PAGE;
built();
const out = join(root, 'dist', 'look', option('out') ?? '');
mkdirSync(out, { recursive: true });
const began = Date.now();
const seconds = () => `${((Date.now() - began) / 1000).toFixed(0)} s`;

/** The page of a commit and the tool that makes its saves, built once and kept. */
async function pageOf(name) {
  const commit = git('rev-parse', '--short=12', `${name}^{commit}`);
  const at = join(root, 'dist', 'look', 'commits', commit);
  const page = join(at, 'night-machine.html');
  if (!existsSync(page)) {
    mkdirSync(join(at, '..'), { recursive: true });
    const work = mkdtempSync(join(at, '..', 'making-'));
    execFileSync('tar', ['-x', '-C', work], { input: execFileSync('git', ['archive', commit], { cwd: root, maxBuffer: 1 << 30 }) });
    symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
    execFileSync(process.execPath, [join(work, 'tools', 'build.mjs'), 'game'], { stdio: 'pipe' });
    mkdirSync(at, { recursive: true });
    // The rules of that time play the scenes of today.
    execFileSync('cp', ['-r', join(work, 'src'), join(at, 'src')]);
    renameSync(join(work, 'dist', 'night-machine.html'), page);
    rmSync(work, { recursive: true, force: true });
  }
  mkdirSync(join(at, 'tools'), { recursive: true });
  writeFileSync(join(at, 'tools', 'scenes.ts'), readFileSync(join(root, 'tools', 'scenes.ts')));
  await build({ entryPoints: [join(at, 'tools', 'scenes.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: join(at, 'scenes.mjs'), logLevel: 'error' });
  return { page, tool: join(at, 'scenes.mjs'), commit };
}

const base = option('base') ?? 'HEAD';
const changed = twice ? [] : [...git('diff', '--name-only', base).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
const touched = new Set(changed.flatMap((path) => (TOUCHES.find(([like]) => like.test(path)) ?? [null, Object.keys(PICTURES)])[1]));
const names = asked === 'all' || (twice && !asked) ? Object.keys(PICTURES) : asked ? asked.split(',') : Object.keys(PICTURES).filter((name) => touched.has(name));
const strange = names.filter((name) => !PICTURES[name]);
if (strange.length > 0) throw new Error(`no such scene: ${strange.join(', ')} (${Object.keys(PICTURES).join(', ')})`);
if (names.length === 0) {
  console.log(`nothing that differs from ${base} can be seen in a scene (${changed.length} files); name the scenes, or another --base=`);
  process.exit(0);
}

const before = twice ? { page: file, commit: 'the same page' } : await pageOf(base);
const kinds = [...new Set(names.map((name) => PICTURES[name].save))];
const [saveNow, saveThen] = await Promise.all([saves(kinds), twice ? saves(kinds) : saves(kinds, before.tool)]);
console.log(`${names.join(', ')} against ${before.commit} (pages and saves ready after ${seconds()})`);

const shots = {};
const jobs = names.flatMap((name) => [{ name, when: 'after' }, { name, when: 'before' }]);
await sideBySide(jobs, async ({ name, when }) => {
  const save = (when === 'after' ? saveNow : saveThen)[PICTURES[name].save];
  shots[`${name} ${when}`] = await (twice ? take : taken)(when === 'after' ? file : before.page, name, save);
}, Number(process.env.CHECK_JOBS) || 4);

const b = await browser();
let bad = 0;
const differ = [];
const same = [];
for (const name of names) {
  const [then, now] = [shots[`${name} before`], shots[`${name} after`]];
  for (const [when, { png }] of [['before', then], ['after', now]]) writeFileSync(join(out, `${name}-${when}.png`), png);
  const found = await compare(b, then.png, now.png);
  const wrong = [
    ...now.trouble,
    ...(found.bright < PICTURES[name].bright ? [`it is black: the bright parts reach ${found.bright} of 255, and at least ${PICTURES[name].bright} are expected`] : []),
    ...(now.counts.triangles < then.counts.triangles * 0.99 ? [`something is missing: ${then.counts.triangles} triangles before, ${now.counts.triangles} now`] : []),
  ];
  bad += wrong.length;
  for (const text of wrong) console.log(`FAIL ${name}: ${text}`);
  if (found.share >= 1e-4) {
    differ.push({ name, then: then.png, now: now.png, ...found });
    console.log(`${name}: ${(found.share * 100).toFixed(2)} % of the picture differs, by ${found.most} of 255 at most${save(name) ? '' : ' (the rules differ too: things stand elsewhere)'}`);
  } else same.push(name + (found.share > 0 ? ` (${found.pixels} pixels differ)` : ''));
}
function save(name) {
  return saveNow[PICTURES[name].save] === saveThen[PICTURES[name].save];
}
if (same.length > 0) console.log(`unchanged: ${same.join(', ')}`);
if (differ.length > 0) {
  writeFileSync(join(out, 'sheet.png'), await sheet(b, differ, before.commit));
  console.log(`the sheet: ${join(out, 'sheet.png').replace(`${root}/`, '')}`);
}
await b.close();
console.log(`${seconds()}`);
process.exit(bad === 0 ? 0 : 1);
