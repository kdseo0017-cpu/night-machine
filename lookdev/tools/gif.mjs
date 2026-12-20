// Render the lever-scene frames of one approach into a GIF: node tools/gif.mjs <a|b|c> [out.gif]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import gifenc from 'gifenc';
const { GIFEncoder, quantize, applyPalette } = gifenc;
import { LEVER_FRAMES } from '../shared/leverFrames.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const [approach = "a", outArg, patchJson] = process.argv.slice(2);
const outName = outArg ?? `screens/${approach}/lever.gif`;
const extra = patchJson ? JSON.parse(patchJson) : {};
const port = 5900 + Math.floor(Math.random() * 90);
const srv = spawn(process.execPath, [join(root, 'tools/serve.mjs'), String(port)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 400));
const W = 960, H = 540;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 }, deviceScaleFactor: 1 });
  await page.goto(`http://localhost:${port}/${approach}/index.html?scene=leverBefore`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const gif = GIFEncoder();
  for (const f of LEVER_FRAMES) {
    await page.evaluate(([n, p]) => window.renderScene(n, p), [f.scene, { ...extra, ...f.patch }]);
    const rgba = await page.evaluate(([w, h]) => {
      const src = document.querySelector('#stage canvas');
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.drawImage(src, 0, 0, w, h);
      return Array.from(g.getImageData(0, 0, w, h).data);
    }, [W, H]);
    const data = new Uint8ClampedArray(rgba);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay: f.ms });
    process.stdout.write('.');
  }
  gif.finish();
  writeFileSync(outName.startsWith("/") ? outName : join(root, outName), gif.bytes());
  console.log('\nwrote', outName);
} finally { await browser.close(); srv.kill(); }
