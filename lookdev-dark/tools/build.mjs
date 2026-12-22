// Bundles src/main.js with three.js and inlines it into ONE self-contained dist/index.html
// (no other file is loaded at run time).
// usage: node tools/build.mjs [--dev] [--entry=src/other.js --out=dist/other.html]
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const entry = resolve(root, arg('entry', 'src/main.js'));
const out = resolve(root, arg('out', 'dist/index.html'));
const result = await build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  minify: !process.argv.includes('--dev'),
  target: 'es2022',
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
// the baked fire and smoke (tools/bake) travel inside the page as text, so that it opens from a file with no server
const dir = resolve(root, arg('baked', 'baked')), names = existsSync(dir) ? readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f)).sort() : [];
let size = 0;
const baked = names.map((f) => { const d = readFileSync(resolve(dir, f)); size += d.length; return `<script type="text/plain" id="bake:${f}">${f.endsWith('.json') ? d.toString('utf8') : d.toString('base64')}</script>`; }).join('\n');
const html = readFileSync(resolve(root, 'src/page.html'), 'utf8').replace('<!--__BAKED__-->', () => baked).replace('/*__BUNDLE__*/', () => js);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`${out} written (${(html.length / 1024).toFixed(0)} KiB, of which baked pictures ${(size / 1048576).toFixed(2)} MiB before text encoding)`);
