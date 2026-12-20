// Measures how bright the rooms are in each light mode, straight from the rendered picture:
// the average relative luminance (linear) over the floor of every room, as a share of day peacetime.
// usage: node tools/roomlight.mjs        (needs dist/index.html: run "npm run build" first)
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CASES = [
  ['day peacetime (lamps on, thin sun)', 'scene=placeA&t=12'],
  ['day raid (emergency light)', 'scene=day&t=12'],
  ['night raid (emergency light)', 'scene=night&t=12'],
  ['night peacetime (lamps on)', 'scene=lever&t=8'],
  ['dark era, home power 100 %', 'scene=dark&t=12'],
  ['dark era, home power 40 %', 'scene=dark&home=40&t=12'],
  ['dark era, home power 0 %', 'scene=dark&home=0&t=12'],
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
let base = null;
for (const [label, query] of CASES) {
  await page.goto(`${pathToFileURL(resolve(root, 'dist/index.html'))}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  const mean = await page.evaluate(() => {
    const { view, sim, renderer } = window.__lookdev, L = sim.drawList(90);
    // no signs and nobody firing in the measured picture
    L.preview = null; L.ghost = null; L.hover = null;
    view.sync(L); view.render();
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cam = view.camera, rows = L.map.rows, perTile = W / (cam.right - cam.left);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    let sum = 0, n = 0;
    for (const room of view.world.info.rooms) for (let y = room.y0; y < room.y1; y++) for (let x = room.x0; x < room.x1; x++) {
      if (view.world.info.roomIndex[y][x] !== room.index) continue;
      // the middle of each floor tile of the room
      for (let b = 0.2; b < 0.9; b += 0.2) for (let a = 0.2; a < 0.9; a += 0.2) {
        const sx = Math.round(W / 2 + (x + a - L.camera.x) * perTile), sy = Math.round(H / 2 - (y + b - L.camera.y) * perTile);
        if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const i = (sy * W + sx) * 4;
        sum += 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]);
        n++;
      }
    }
    return sum / n;
  });
  if (base === null) base = mean;
  console.log(`${label.padEnd(36)} ${(mean * 100).toFixed(2).padStart(6)}  = ${((mean / base) * 100).toFixed(0).padStart(3)} % of day peacetime`);
}
await browser.close();
