// The railgun's firing range as one self-contained page: node tools/range/rail/build.mjs -> dist/rail.html
// Needs two of the bakes, furrow and earth, of tools/range/bake/rail.cpp in tools/range/baked/rail/ (kept on the branch claude/weapons-rail-files).
import { build } from 'esbuild';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..', '..', '..');
const js = await build({ entryPoints: [join(here, 'page.ts')], bundle: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true, write: false, legalComments: 'eof' });
const texts = (dir) => readdirSync(dir).filter((f) => /\.(avif|json)$/.test(f) && !/^(torn|muzzle)\b/.test(f)).sort().map((f) => `<script type="text/plain" id="bake:${f}">${readFileSync(join(dir, f)).toString(f.endsWith('.json') ? 'utf8' : 'base64')}</script>`).join('\n');
const baked = [join(root, 'src', 'ui', 'look', 'baked'), join(here, '..', 'baked', 'rail')].map(texts).join('\n');
const html = readFileSync(join(here, 'page.html'), 'utf8').replace('<!--__BAKED__-->', () => baked).replace('/*__JS__*/', () => js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist', 'rail.html'), html);
console.log(`built dist/rail.html ${(html.length / 1048576).toFixed(1)} MB`);
