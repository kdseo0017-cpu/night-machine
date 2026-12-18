// Build script.
//   node tools/build.mjs          -> game + tools
//   node tools/build.mjs game     -> dist/night-machine.html (one self-contained file)
//   node tools/build.mjs tools    -> dist/tools/<name>.mjs for every tools/<name>.ts CLI
import { build } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv[2] ?? 'all';
mkdirSync(join(root, 'dist'), { recursive: true });

async function buildGame() {
  const ui = join(root, 'src', 'ui');
  for (const f of ['index.html', 'style.css', 'main.ts']) {
    if (!existsSync(join(ui, f))) throw new Error(`build game: missing src/ui/${f}`);
  }
  const js = await build({
    entryPoints: [join(ui, 'main.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    minify: false,
    write: false,
    legalComments: 'none',
  });
  const html = readFileSync(join(ui, 'index.html'), 'utf8');
  const css = readFileSync(join(ui, 'style.css'), 'utf8');
  if (!html.includes('/*__CSS__*/') || !html.includes('/*__JS__*/')) {
    throw new Error('build game: index.html must contain /*__CSS__*/ and /*__JS__*/ placeholders');
  }
  // Escape "</script" inside the bundle so it cannot close the inline script tag early.
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const out = html.replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => code);
  writeFileSync(join(root, 'dist', 'night-machine.html'), out);
  console.log(`built dist/night-machine.html ${(out.length / 1024).toFixed(0)} KB`);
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
else if (target === 'all') {
  if (existsSync(join(root, 'src', 'ui', 'main.ts'))) await buildGame();
  else console.log('skip game: src/ui/main.ts does not exist yet');
}
if (target === 'tools' || target === 'all') await buildTools();
