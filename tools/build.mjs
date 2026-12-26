// Build script.
//   node tools/build.mjs          -> game + tools
//   node tools/build.mjs game     -> dist/night-machine.html (one self-contained file)
//   node tools/build.mjs light    -> dist/night-machine-light.html (the same game, starting in the light picture)
//   node tools/build.mjs release  -> dist/night-machine-release.html (as players get it: debug tools only in the developer mode)
//   node tools/build.mjs tools    -> dist/tools/<name>.mjs for every tools/<name>.ts CLI
//   node tools/build.mjs bench [name.html]  -> dist/look-bench.html (the game with readable names and clocks, for tools/look-bench.mjs)
//   node tools/build.mjs look-compare [commit]  -> dist/look-compare.html (HIGH before and after, to be measured on a real graphics card;
//                                             by hand: needs the git history and the scenes of dist/tools/look-scenes.mjs)
//   node tools/build.mjs range    -> dist/firing-range.html (by hand: needs the git history for the look from before)
//   node tools/build.mjs listen   -> dist/listening-page.html (the music by situation, to be heard; by hand)
//   node tools/build.mjs speed [stamp] -> dist/speed-check.html (the great battles in every quality, measured on a real computer; touches no save; by hand)
//   node tools/build.mjs hear [stamp] -> dist/sound-hear.html (says why a computer stays silent; by hand)
//   node tools/build.mjs board [stamp] -> dist/sound-board.html (every effect, to be heard and chosen; by hand)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pictureClocks } from './big/clocks.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] ?? 'all';
mkdirSync(join(root, 'dist'), { recursive: true });

/** One self-contained page: script, style and baked pictures go into the html. */
async function buildPage(o) {
  const extra = o.battles ? await battleTexts() : '';
  const text = (await pageOf(o)).replace('<!--__BAKED__-->', () => `${bakedTexts()}\n${extra}`);
  writeFileSync(join(root, 'dist', o.out), text);
  console.log(`built dist/${o.out} ${(text.length / 1024).toFixed(0)} KB`);
}

/** Baked pictures travel inside the page as text; src/ui/look/gl/baked.ts unpacks them. */
function bakedTexts() {
  const dir = join(root, 'src', 'ui', 'look', 'baked');
  const baked = readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f)).sort();
  return baked.map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`).join('\n');
}

/** The great battles that "Measure speed" plays (src/ui/measure.ts), worked out by the rules of this very build. */
const BATTLES = ['great-four-500-driving', 'great-nine-500-driving'];
/** Their fourth otter is only counted in the bench; here it is seen, so it has a name of the game. */
async function battleTexts() {
  const dir = join(root, 'dist', 'battles');
  const outfile = join(dir, 'scenes.mjs');
  await build({ entryPoints: [join(root, 'tools', 'look-scenes.ts')], bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile, logLevel: 'warning' });
  execFileSync('node', [outfile, dir, ...BATTLES]);
  return BATTLES.map((name) => `<script type="text/plain" id="battle:${name}">${readFileSync(join(dir, `${name}.json`), 'utf8').replaceAll('<', '\\u003c').replaceAll('otter.name.3', 'otter.name.willow')}</script>`).join('\n');
}

/** The page without its baked pictures. */
async function pageOf({ entry, page, css = '', plugins = [], quality = '', minify = true, release = false }) {
  const js = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify,
    write: false,
    legalComments: 'eof', // the licence line of three.js stays in the page
    plugins,
  });
  const html = readFileSync(page, 'utf8').replace('<html ', `<html ${quality ? `data-quality="${quality}" ` : ''}${release ? 'data-release ' : ''}`);
  if (!['/*__JS__*/', '<!--__BAKED__-->', ...(css ? ['/*__CSS__*/'] : [])].every((mark) => html.includes(mark))) {
    throw new Error(`${page} must contain the placeholders /*__CSS__*/, /*__JS__*/ and <!--__BAKED__-->`);
  }
  // Escape "</script" inside the bundle so it cannot close the inline script tag early.
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  return html.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => code);
}

async function buildGame(more = {}) {
  const ui = join(root, 'src', 'ui');
  for (const f of ['index.html', 'style.css', 'main.ts']) {
    if (!existsSync(join(ui, f))) throw new Error(`build game: missing src/ui/${f}`);
  }
  await buildPage({ entry: join(ui, 'main.ts'), page: join(ui, 'index.html'), css: ['style.css', 'startScreen.css'].map((f) => readFileSync(join(ui, f), 'utf8')).join(''), out: 'night-machine.html', battles: true, ...more });
}

// The director reads Korean time.
const koreanTime = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ');

/** The whole game with tools/speed/measure.ts in the place of its own measurement. */
async function buildSpeed(stamp = koreanTime()) {
  const own = join(root, 'tools', 'speed');
  const out = join(root, 'dist', 'speed-check.html');
  let swapped = 0;
  const plugins = [{ name: 'speed', setup: (b) => b.onResolve({ filter: /^\.\/measure$/ }, () => (swapped++, { path: join(own, 'measure.ts') })) }];
  await buildGame({ out: 'speed-check.html', plugins });
  if (swapped !== 1) throw new Error(`build speed: src/ui/main.ts asks for ./measure ${swapped} times`);
  const text = readFileSync(out, 'utf8');
  const head = `<title>속도 재기 1 · ${stamp}</title>\n<script>${readFileSync(join(own, 'storage.js'), 'utf8')}</script>\n<style>${readFileSync(join(own, 'speed.css'), 'utf8')}</style>`;
  if (text.split('<title>Night Machine</title>').length !== 2) throw new Error('build speed: the page has another title');
  writeFileSync(out, text.replace('<title>Night Machine</title>', () => head));
}

/** The commit whose look the firing range shows as "before": the last one before the guns were worked on. */
const BEFORE = 'e526ffd';

async function buildRange() {
  const range = join(root, 'tools', 'range');
  const old = join(root, 'dist', 'range-before');
  rmSync(old, { recursive: true, force: true });
  mkdirSync(join(old, 'tools', 'range'), { recursive: true });
  execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', BEFORE, 'src'], { cwd: root, maxBuffer: 1 << 28 }) });
  copyFileSync(join(range, 'side.ts'), join(old, 'tools', 'range', 'side.ts'));
  const plugins = [{ name: 'before', setup: (b) => b.onResolve({ filter: /^\.\/before$/ }, () => ({ path: join(old, 'tools', 'range', 'side.ts') })) }];
  await buildPage({ entry: join(range, 'range.ts'), page: join(range, 'range.html'), out: 'firing-range.html', plugins });
}

/** The trunk before the look was made cheaper. */
const SLOW = '0b289d6';

async function buildCompare(commit = SLOW) {
  const own = join(root, 'tools', 'look-compare');
  const old = join(root, 'dist', 'compare-before');
  const scenes = ['day', 'night', 'raid200'].map((name) => [name, join(root, 'dist', 'bench', `${name}.json`)]);
  for (const [, file] of scenes) if (!existsSync(file)) throw new Error(`no ${file}: node tools/build.mjs tools && node dist/tools/look-scenes.mjs`);
  rmSync(old, { recursive: true, force: true });
  // This game with the look of then: both sides play the same scenes by the same rules.
  cpSync(join(root, 'src'), join(old, 'src'), { recursive: true });
  rmSync(join(old, 'src', 'ui', 'look'), { recursive: true });
  execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', commit, 'src/ui/look'], { cwd: root, maxBuffer: 1 << 28 }) });
  const part = (id, text) => `<script type="text/plain" id="${id}">${Buffer.from(text).toString('base64')}</script>`;
  const side = async (from) => {
    const ui = join(from, 'src', 'ui');
    const text = await pageOf({ entry: join(ui, 'main.ts'), page: join(ui, 'index.html'), css: readFileSync(join(ui, 'style.css'), 'utf8') });
    // Inside a frame there is no address to write #dev into.
    if (!text.includes('.test(location.hash)')) throw new Error('build look-compare: the developer mode is asked for in another way');
    return text.replaceAll('.test(location.hash)', '.test("#dev")');
  };
  const parts = [part('before', await side(old)), part('after', await side(root)), part('inside', readFileSync(join(own, 'inside.js'), 'utf8')), ...scenes.map(([name, file]) => part(`scene:${name}`, readFileSync(file, 'utf8')))];
  const text = readFileSync(join(own, 'compare.html'), 'utf8').replace('<!--__BAKED__-->', bakedTexts).replace('/*__PARTS__*/', () => parts.join('\n'));
  writeFileSync(join(root, 'dist', 'look-compare.html'), text);
  console.log(`built dist/look-compare.html ${(text.length / 1024).toFixed(0)} KB: ${commit} and this one`);
}

async function buildTools() {
  const dir = join(root, 'tools');
  const entries = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  if (entries.length === 0) throw new Error('build tools: no tools/*.ts entry points');
  await build({
    entryPoints: entries.map((f) => join(dir, f)),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outdir: join(root, 'dist', 'tools'),
    outExtension: { '.js': '.mjs' },
    logLevel: 'warning',
  });
  console.log(`built dist/tools/{${entries.map((f) => f.replace(/\.ts$/, '')).join(',')}}.mjs`);
}

if (target === 'game') await buildGame();
else if (target === 'light') await buildGame({ out: 'night-machine-light.html', quality: 'light' });
else if (target === 'release') await buildGame({ out: 'night-machine-release.html', release: true });
else if (target === 'bench') await buildGame({ out: process.argv[3] ?? 'look-bench.html', minify: false, plugins: [pictureClocks()] });
else if (target === 'speed') await buildSpeed(process.argv[3]);
else if (target === 'range') await buildRange();
else if (target === 'listen') {
  const listen = join(root, 'tools', 'listen');
  const text = (await pageOf({ entry: join(listen, 'listen.ts'), page: join(listen, 'listen.html') })).replace('<!--__BAKED__-->', '');
  writeFileSync(join(root, 'dist', 'listening-page.html'), text);
  console.log(`built dist/listening-page.html ${(text.length / 1024).toFixed(0)} KB`);
}
else if (target === 'board' || target === 'hear') {
  const listen = join(root, 'tools', 'listen');
  const stamp = process.argv[3] ?? koreanTime();
  const out = { board: 'sound-board.html', hear: 'sound-hear.html' }[target];
  const text = (await pageOf({ entry: join(listen, `${target}.ts`), page: join(listen, `${target}.html`) })).replace('<!--__BAKED__-->', '').replace('<!--__STAMP__-->', stamp);
  writeFileSync(join(root, 'dist', out), text);
  console.log(`built dist/${out} ${(text.length / 1024).toFixed(0)} KB`);
}
else if (target === 'look-compare') await buildCompare(process.argv[3]);
else if (target === 'all') {
  if (existsSync(join(root, 'src', 'ui', 'main.ts'))) await buildGame();
  else console.log('skip game: src/ui/main.ts does not exist yet');
}
if (target === 'tools' || target === 'all') await buildTools();
