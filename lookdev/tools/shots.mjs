// Screenshot every scene of one approach: node tools/shots.mjs <a|b|c> [round-tag] [scene,scene...] [patchJSON]
// Writes screens/<approach>/<tag>/<scene>.png at 1280x720, deviceScaleFactor 2 (use DSF=1 env for quick checks).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const [approach = 'b', tag = 'latest', list, patchJson] = process.argv.slice(2);
const scenes = list && list !== 'all' ? list.split(',') : ['day', 'leverBefore', 'leverAfter', 'raid', 'breach', 'dark', 'darkBeam', 'swallowBefore', 'swallowAfter'];
const patch = patchJson ? JSON.parse(patchJson) : {};
const port = 5300 + Math.floor(Math.random() * 500);
const srv = spawn(process.execPath, [join(root, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 400));
const dsf = Number(process.env.DSF ?? 2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 + 60 }, deviceScaleFactor: dsf });
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(`http://localhost:${port}/${approach}/index.html?scene=${scenes[0]}`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const out = join(root, 'screens', approach, tag);
  mkdirSync(out, { recursive: true });
  for (const s of scenes) {
    await page.evaluate(([n, p]) => window.renderScene(n, p), [s, patch]);
    await page.waitForTimeout(approach === 'c' ? 300 : 50);
    const el = await page.$('#stage');
    await el.screenshot({ path: join(out, `${s}.png`) });
    console.log('shot', approach, tag, s);
  }
} finally {
  await browser.close();
  srv.kill();
}
