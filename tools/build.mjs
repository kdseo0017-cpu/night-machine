// Build script.
//   node tools/build.mjs          -> game + tools
//   node tools/build.mjs game     -> dist/night-machine.html (one self-contained file)
//   node tools/build.mjs light    -> dist/night-machine-light.html (the same game, starting in the light picture)
//   node tools/build.mjs release  -> dist/night-machine-release.html (as players get it: debug tools only in the developer mode)
//   node tools/build.mjs tools    -> dist/tools/<name>.mjs for every tools/<name>.ts CLI
//   node tools/build.mjs range    -> dist/firing-range.html (by hand: needs the git history for the look from before)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] ?? 'all';
mkdirSync(join(root, 'dist'), { recursive: true });

/** One self-contained page: script, style and baked pictures go into the html. */
async function buildPage({ entry, page, css = '', out, plugins = [], quality = '', release = false }) {
  const js = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: true,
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
  // Baked pictures travel inside the page as text; src/ui/look/gl/baked.ts unpacks them.
  const dir = join(root, 'src', 'ui', 'look', 'baked');
  const baked = readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f)).sort();
  const texts = baked.map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`);
  const text = html.replace('/*__CSS__*/', () => css).replace('<!--__BAKED__-->', () => texts.join('\n')).replace('/*__JS__*/', () => code);
  writeFileSync(join(root, 'dist', out), text);
  console.log(`built dist/${out} ${(text.length / 1024).toFixed(0)} KB`);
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
else if (target === 'range') await buildRange();
else if (target === 'all') {
  if (existsSync(join(root, 'src', 'ui', 'main.ts'))) await buildGame();
  else console.log('skip game: src/ui/main.ts does not exist yet');
}
if (target === 'tools' || target === 'all') await buildTools();
