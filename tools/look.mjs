// Before and after on one sheet: takes fixed scenes of the game as it is now and as it was at a commit, and shows what
// differs. The clock and the dice stand still (tools/check/still.mjs), so what differs comes from the change.
//   npm run build && npm run look                       the scenes that the changed files can touch, against HEAD
//   npm run look -- raid,dark --base=97d31c4            these scenes, against that commit
//   npm run look -- all --base=97d31c4                  all of them, before a file is handed out
//   npm run look -- all --alone                         only whether each is drawn at all, without an older page
//   npm run look -- all --twice                         the page against itself: how still the scenes stand
// Writes dist/look/sheet.png (only the scenes that differ) and every picture beside it. Exits 1 when a picture is black,
// when things have vanished from it, or when the page or the card reported an error (every shader is asked after); whether a change is good is for the eye.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { browser, built, PAGE, root, saves, sideBySide, tidy, use } from './check/kit.mjs';
import { PICTURES, take, taken } from './check/still.mjs';
import { compare, sheet } from './check/sheet.mjs';
import { lend } from './older.mjs';

/** What a file can touch. The first line that fits counts; a file that fits none touches every scene. */
const FIGHT = ['raid', 'raidLight', 'driving', 'drivingLight', 'dark', 'darkLight', 'standRaid'];
const TOUCHES = [
  [/^(?!src\/)|\.test\.ts$|\/(sound|measure|testHouse)\.ts$/, []],
  [/^src\/ui\/(hud|panels|words|notes|guide|diary|research|skills|options|orders|saves|i18n|raising|laterSigns)\.ts$|^src\/ui\/(style\.css|index\.html)$|\/portraits\.ts$/, ['windows']],
  [/^src\/ui\/(stage|art|rays)\.ts$/, ['plain']],
  [/^src\/ui\/look\/(flames|strokes|beams|jolt|gl\/(fire|clouds|baked|bend|sprites))\.ts$|\/look\/baked\//, FIGHT],
  [/^src\/ui\/look\/(walls|pour)\.ts$/, ['base', 'baseLight', 'walls', 'raid', 'raidLight', 'stand']],
  [/^src\/ui\/look\/(ruts|pods|flow)\.ts$/, ['base', 'driving', 'drivingLight', 'dark', 'darkLight']],
  [/^src\/ui\/look\/gaze\.ts$/, ['dark', 'darkLight']],
  [/^src\/ui\/look\//, Object.keys(PICTURES).filter((name) => name !== 'plain')],
];

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
const option = (name) => process.argv.find((x) => x.startsWith(`--${name}=`))?.slice(name.length + 3);
const asked = process.argv.slice(2).filter((x) => !x.startsWith('--'))[0];
const twice = process.argv.includes('--twice');
const alone = process.argv.includes('--alone');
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
  // Several of these may run at once: each builds in a place of its own, and what is ready is put there in one move.
  if (!existsSync(page)) {
    mkdirSync(join(at, '..'), { recursive: true });
    const work = mkdtempSync(join(at, '..', 'making-'));
    execFileSync('tar', ['-x', '-C', work], { input: execFileSync('git', ['archive', commit], { cwd: root, maxBuffer: 1 << 30 }) });
    symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
    execFileSync(process.execPath, [join(work, 'tools', 'build.mjs'), 'game'], { stdio: 'pipe' });
    const ready = join(work, 'ready');
    mkdirSync(join(ready, 'tools'), { recursive: true });
    // The rules of that time play the scenes of today.
    renameSync(join(work, 'src'), join(ready, 'src'));
    renameSync(join(work, 'dist', 'night-machine.html'), join(ready, 'night-machine.html'));
    try {
      renameSync(ready, at);
    } catch (e) {
      // Another one was quicker.
      if (!existsSync(page)) throw e;
    }
    rmSync(work, { recursive: true, force: true });
  }
  use(at);
  lend(root, at, 'bench', 'big');
  for (const maker of ['scenes', 'look-scenes']) {
    const own = `${maker}-${process.pid}`;
    const place = join(at, 'tools', `${own}.ts`);
    writeFileSync(place, readFileSync(join(root, 'tools', `${maker}.ts`)));
    await build({ entryPoints: [place], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: join(at, `${own}.mjs`), logLevel: 'error' });
    rmSync(place);
    // The name of the file is written into it, and the saves are kept by what is in it.
    writeFileSync(join(at, `${own}.mjs`), readFileSync(join(at, `${own}.mjs`), 'utf8').replaceAll(own, maker));
    renameSync(join(at, `${own}.mjs`), join(at, `${maker}.mjs`));
  }
  return { page, tool: join(at, 'scenes.mjs'), commit };
}

const base = option('base') ?? 'HEAD';
const changed = twice || alone ? [] : [...git('diff', '--name-only', base).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
const touched = new Set(changed.flatMap((path) => (TOUCHES.find(([like]) => like.test(path)) ?? [null, Object.keys(PICTURES)])[1]));
const names = asked === 'all' || ((twice || alone) && !asked) ? Object.keys(PICTURES) : asked ? asked.split(',') : Object.keys(PICTURES).filter((name) => touched.has(name));
const strange = names.filter((name) => !PICTURES[name]);
if (strange.length > 0) throw new Error(`no such scene: ${strange.join(', ')} (${Object.keys(PICTURES).join(', ')})`);
if (names.length === 0) {
  console.log(`nothing that differs from ${base} can be seen in a scene (${changed.length} files); name the scenes, or another --base=`);
  process.exit(0);
}

const before = twice || alone ? { page: file, commit: 'the same page' } : await pageOf(base);
const kinds = [...new Set(names.map((name) => PICTURES[name].save))];
const [saveNow, saveThen] = await Promise.all([saves(kinds), twice || alone ? saves(kinds) : saves(kinds, before.tool)]);
console.log(`${names.join(', ')} ${alone ? 'alone' : `against ${before.commit}`} (pages and saves ready after ${seconds()})`);

const shots = {};
const jobs = names.flatMap((name) => ['after', ...(alone ? [] : ['before'])].map((when) => ({ name, when })));
await sideBySide(jobs, async ({ name, when }) => {
  const save = (when === 'after' ? saveNow : saveThen)[PICTURES[name].save];
  shots[`${name} ${when}`] = await (twice ? take : taken)(when === 'after' ? file : before.page, name, save);
}, Number(process.env.CHECK_JOBS) || 4);

/** With so much of the picture changed under the same rules, fewer triangles mean that a thing is gone; else that its model is simpler. */
const GONE = 1e-3;
const b = await browser();
let bad = 0;
const differ = [];
const same = [];
const broken = [];
for (const name of names) {
  const now = shots[`${name} after`];
  const then = shots[`${name} before`] ?? now;
  // A stand has a picture of each thing, and each is judged by itself.
  const found = { share: 0, bright: 255 };
  const kept = [];
  for (const [part, png] of Object.entries(now.parts)) {
    const label = part ? `${name}: ${part}` : name;
    const old = then.parts[part];
    if (!old) {
      console.log(`${label}: was not there before`);
      continue;
    }
    for (const [when, shot] of [['before', old], ['after', png]]) writeFileSync(join(out, `${name}${part && `-${part}`}-${when}.png`), shot);
    const one = await compare(b, old, png);
    found.share = Math.max(found.share, one.share);
    found.bright = Math.min(found.bright, one.bright);
    if (one.share >= 1e-4) {
      differ.push({ name: label, then: old, now: png, ...one });
      console.log(`${label}: ${(one.share * 100).toFixed(2)} % of the picture differs, by ${one.most} of 255 at most${save(name) ? '' : ' (the rules differ too: things stand elsewhere)'}`);
    } else kept.push((part || name) + (one.share > 0 ? ` (${one.pixels} pixels differ)` : ''));
  }
  if (kept.length > 0) same.push(PICTURES[name].stand ? `${name} (${kept.join(', ')})` : kept[0]);
  const fewer = now.counts.triangles < then.counts.triangles * 0.99 ? `${then.counts.triangles} triangles before, ${now.counts.triangles} now` : '';
  const wrong = [
    ...now.trouble,
    ...(found.bright < PICTURES[name].bright ? [`it is black: the bright parts reach ${found.bright} of 255, and at least ${PICTURES[name].bright} are expected`] : []),
    ...(fewer && save(name) && found.share >= GONE ? [`something is missing: ${fewer}`] : []),
  ];
  bad += wrong.length;
  if (wrong.length > 0) broken.push(name);
  for (const text of wrong) console.log(`FAIL ${name}: ${text}`);
  if (fewer && !(save(name) && found.share >= GONE)) console.log(`look at ${name}: ${fewer}; simpler models, or something is gone`);
}
function save(name) {
  return saveNow[PICTURES[name].save] === saveThen[PICTURES[name].save];
}
if (same.length > 0) console.log(alone ? `${names.length - new Set(broken).size} of ${names.length} scenes are drawn well` : `unchanged: ${same.join(', ')}`);
if (differ.length > 0) {
  writeFileSync(join(out, 'sheet.png'), await sheet(b, differ, before.commit));
  console.log(`the sheet: ${join(out, 'sheet.png').replace(`${root}/`, '')}`);
}
await b.close();
// What is kept from older runs. A picture belongs to its scene, and goes with the note that says what was counted.
const kept = join(root, 'dist', 'look');
tidy(join(kept, 'commits'), () => 'commit');
tidy(join(kept, 'pictures'), (name) => /^(\w+)-[0-9a-f]{12}\.json$/.exec(name)?.[1]);
for (const name of readdirSync(join(kept, 'pictures'))) if (name.endsWith('.png') && !existsSync(join(kept, 'pictures', `${/^\w+-[0-9a-f]{12}/.exec(name)?.[0]}.json`)) && Date.now() - statSync(join(kept, 'pictures', name)).mtimeMs > 3600e3) rmSync(join(kept, 'pictures', name));
console.log(`${seconds()}`);
process.exit(bad === 0 ? 0 : 1);
