// Prints what every thing of the kit costs: triangles of one copy, draw calls, parts; a Markdown table for the README.
// usage: node tools/report.mjs      (needs dist/work.html or dist/index.html; opens the page headless)
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = [process.argv[2], 'dist/index.html', 'dist/work.html'].filter(Boolean).map((f) => resolve(root, f)).find((f) => existsSync(f));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`${pathToFileURL(file)}?scene=show&thing=rack&t=1`);
await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 60000 });
const rows = await page.evaluate(() => window.__kit.report());
await browser.close();
console.log('| id | size (tiles) | triangles | draw calls | parts |\n| --- | --- | ---: | ---: | ---: |');
for (const r of rows) console.log(`| ${r.id} | ${r.size} | ${r.tri} | ${r.calls} | ${r.parts} |`);
