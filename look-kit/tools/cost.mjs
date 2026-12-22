// Where the triangles of a scene go: the biggest meshes, with copies, and how many of them cast shadows.
// usage: node tools/cost.mjs "scene=raid&t=16" ["more" ...]
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const file = ['dist/work.html', 'dist/index.html'].map((f) => resolve(root, f)).find((f) => existsSync(f));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
for (const q of process.argv.slice(2)) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.goto(`${pathToFileURL(file)}?${q}`);
  await page.waitForFunction(() => window.__kit?.ready, null, { timeout: 60000 });
  const out = await page.evaluate(() => {
    const rows = [], i = window.__kit.info();
    window.__kit.view.scene.traverseVisible((o) => { if (!o.isMesh && !o.isPoints) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3, c = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1; if (n * c) rows.push([o.name || o.parent?.name || '?', Math.round(n), c, Math.round(n * c), o.castShadow ? 'shadow' : '']); });
    return { info: i, rows: rows.sort((a, b) => b[3] - a[3]).slice(0, 26) };
  });
  console.log(`\n${q}  calls ${out.info.drawCalls}  triangles ${out.info.triangles}  shadow lights ${out.info.shadowLights}`);
  for (const r of out.rows) console.log(`${String(r[3]).padStart(8)}  = ${r[1]} x ${r[2]}  ${r[0]} ${r[4]}`);
  await page.close();
}
await browser.close();
