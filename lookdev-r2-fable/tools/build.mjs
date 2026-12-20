// Bundles src/main.js with three.js and inlines it into one self-contained index.html.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const result = await build({
  entryPoints: [resolve(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: !process.argv.includes('--dev'),
  target: 'es2022',
  write: false,
  legalComments: 'none',
});
const js = result.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = readFileSync(resolve(root, 'src/page.html'), 'utf8').replace('/*__BUNDLE__*/', () => js);
writeFileSync(resolve(root, 'index.html'), html);
console.log(`index.html written (${(html.length / 1024).toFixed(0)} KiB)`);
