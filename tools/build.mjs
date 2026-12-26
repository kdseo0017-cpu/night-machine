// Build script.
//   node tools/build.mjs          -> game + tools
//   node tools/build.mjs game     -> dist/night-machine.html (one self-contained file)
//   node tools/build.mjs light    -> dist/night-machine-light.html (the same game, starting in the light picture)
//   node tools/build.mjs release  -> dist/night-machine-release.html (as players get it: debug tools only in the developer mode)
//   node tools/build.mjs tools    -> dist/tools/<name>.mjs for every tools/<name>.ts CLI
//   node tools/build.mjs bench [name.html]  -> dist/look-bench.html (the game with readable names, for tools/look-bench.mjs)
//   node tools/build.mjs look-compare [commit]  -> dist/look-compare.html (HIGH before and after, to be measured on a real graphics card;
//                                             by hand: needs the git history and the scenes of dist/tools/look-scenes.mjs)
//   node tools/build.mjs range    -> dist/firing-range.html (by hand: needs the git history for the look from before)
//   node tools/build.mjs forms [pack ...]  -> dist/forms.html (weapons on trial, tools/range/packs; with names only those: dist/forms-<name>.html)
//   node tools/build.mjs bodies           -> dist/bodies.html (the great guns side by side; tools/range/bodies.mjs)
//   node tools/build.mjs lineup           -> dist/lineup.html (all guns of today in one row; tools/range/lineup.mjs)
//   node tools/build.mjs together         -> dist/together.html (all of them on one base; tools/range/TOGETHER.md)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] ?? 'all';
mkdirSync(join(root, 'dist'), { recursive: true });

/** One self-contained page: script, style and baked pictures go into the html. */
async function buildPage(o) {
  const text = (await pageOf(o)).replace('<!--__BAKED__-->', () => [bakedTexts(), ...(o.baked ?? []).map((b) => (Array.isArray(b) ? bakedTexts(...b) : bakedTexts(b)))].join('\n'));
  writeFileSync(join(root, 'dist', o.out), text);
  console.log(`built dist/${o.out} ${(text.length / 1024).toFixed(0)} KB`);
}

/** Baked pictures travel inside the page as text; src/ui/look/gl/baked.ts unpacks them. */
function bakedTexts(dir = join(root, 'src', 'ui', 'look', 'baked'), only = /./) {
  const baked = readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f) && only.test(f)).sort();
  return baked.map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`).join('\n');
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
  await buildPage({ entry: join(ui, 'main.ts'), page: join(ui, 'index.html'), css: ['style.css', 'startScreen.css'].map((f) => readFileSync(join(ui, f), 'utf8')).join(''), out: 'night-machine.html', ...more });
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

/** The firing range for weapons that the game does not have yet: `packs` = files of tools/range/packs, whose weapons the page offers. */
async function buildForms(packs) {
  const range = join(root, 'tools', 'range');
  const all = readdirSync(join(range, 'packs')).filter((f) => f.endsWith('.ts') && /export const pack\b/.test(readFileSync(join(range, 'packs', f), 'utf8'))).map((f) => f.slice(0, -3)).sort();
  const names = packs.length > 0 ? packs : all;
  for (const name of names) if (!all.includes(name)) throw new Error(`build forms: no tools/range/packs/${name}.ts`);
  const contents = `${names.map((name, i) => `import { pack as p${i} } from './packs/${name}';`).join('\n')}\nexport const packs = [${names.map((_, i) => `p${i}`).join(', ')}];`;
  const plugins = [{ name: 'packs', setup(b) {
    b.onResolve({ filter: /^packs$/ }, () => ({ path: 'packs', namespace: 'packs' }));
    b.onLoad({ filter: /.*/, namespace: 'packs' }, () => ({ contents, loader: 'ts', resolveDir: range }));
  } }];
  // What only these weapons need lies beside their pack and never gets into the game's own page.
  const baked = names.map((name) => join(range, 'baked', name)).filter(existsSync);
  await buildPage({ entry: join(range, 'forms.ts'), page: join(range, 'forms.html'), out: `forms${packs.length > 0 ? `-${packs.join('-')}` : ''}.html`, plugins, baked });
}

/** One number for all sheets of a folder that get into the page: their names and what is in them. */
function sheetsOf(dir, only) {
  const files = readdirSync(dir).filter((f) => !only || only.test(f)).sort(), sum = createHash('sha256');
  for (const f of files) sum.update(`${f} ${createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')}\n`);
  return { files: files.length, sha256: sum.digest('hex') };
}

/**
 * The sheets lie outside git, so an old round of them can stay in the folder unseen, and everything counted with it is wrong
 * (it happened, 2026-12-26). tools/range/sheets.json says which ones belong to this state.
 * After fetching a new round on purpose: node tools/build.mjs together --take-sheets, and commit the list.
 */
function checkSheets(baked) {
  const list = join(root, 'tools', 'range', 'sheets.json'), known = JSON.parse(readFileSync(list, 'utf8'));
  const take = process.argv.includes('--take-sheets'), wrong = [];
  for (const [dir, only] of baked) {
    const name = basename(dir), now = sheetsOf(dir, only), entry = known[name];
    if (entry?.sha256 === now.sha256) continue;
    if (take && entry) Object.assign(entry, now);
    else wrong.push(`${name}: ${now.files} files, not the ${entry?.files ?? 0} of ${entry?.from ?? 'any branch'}`);
  }
  if (wrong.length > 0) throw new Error(`the baked sheets are not those of this state (tools/range/TOGETHER.md):\n  ${wrong.join('\n  ')}`);
  if (take) writeFileSync(list, `${JSON.stringify(known, null, 2)}\n`);
}

/** All weapons on trial on one base: tools/range/TOGETHER.md. */
async function buildTogether() {
  const range = join(root, 'tools', 'range');
  // The launcher's folder holds the sheets of older rounds too.
  const only = (name) => name !== 'fire' ? undefined : /^(slant|slantb|trio|plate|mouth|mouthb)[.-]/;
  const baked = ['fire', 'light', 'rail', 'thermite'].map((name) => [join(range, 'baked', name), only(name)]);
  for (const [dir] of baked) if (!existsSync(dir)) throw new Error(`no ${dir}: see tools/range/TOGETHER.md`);
  checkSheets(baked);
  await buildPage({ entry: join(range, 'together.ts'), page: join(range, 'together.html'), out: 'together.html', minify: false, baked });
}

/** Bodies out of the history: the thermite gun before its lid and spout; the rocket launcher and the railgun as they stand on their own branches (git fetch origin claude/weapons-fire claude/weapons-rail). */
const BODIES = { './thermite-4': 'f911d4e:src/ui/look/models/kit/thermite.js', './rockets-4': 'c814581:src/ui/look/models/kit/rockets.js', './rail-4': '82e821a:tools/range/rail/guns.js' };

/** The bodies of the great guns side by side: tools/range/bodies.mjs. */
async function buildBodies() {
  const range = join(root, 'tools', 'range'), kit = join(root, 'src', 'ui', 'look', 'models', 'kit');
  const plugins = [{ name: 'bodies', setup(b) {
    b.onResolve({ filter: /^\.\/(thermite|rockets|rail)-4$/ }, ({ path }) => ({ path, namespace: 'bodies' }));
    b.onLoad({ filter: /.*/, namespace: 'bodies' }, ({ path }) => ({ contents: execFileSync('git', ['show', BODIES[path]], { cwd: root, encoding: 'utf8' }), loader: 'js', resolveDir: path === './rail-4' ? join(range, 'rail') : kit }));
  } }];
  await buildPage({ entry: join(range, 'bodies.ts'), page: join(root, 'tools', 'heart2', 'stage.html'), out: 'bodies.html', plugins });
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
  const text = readFileSync(join(own, 'compare.html'), 'utf8').replace('<!--__BAKED__-->', () => bakedTexts()).replace('/*__PARTS__*/', () => parts.join('\n'));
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
else if (target === 'bench') await buildGame({ out: process.argv[3] ?? 'look-bench.html', minify: false });
else if (target === 'range') await buildRange();
else if (target === 'together') await buildTogether();
else if (target === 'bodies') await buildBodies();
else if (target === 'lineup') await buildPage({ entry: join(root, 'tools', 'range', 'lineup.ts'), page: join(root, 'tools', 'heart2', 'stage.html'), out: 'lineup.html' });
else if (target === 'forms') await buildForms(process.argv.slice(3));
else if (target === 'look-compare') await buildCompare(process.argv[3]);
else if (target === 'all') {
  if (existsSync(join(root, 'src', 'ui', 'main.ts'))) await buildGame();
  else console.log('skip game: src/ui/main.ts does not exist yet');
}
if (target === 'tools' || target === 'all') await buildTools();
