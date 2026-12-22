// Measures how bright the rooms are in each light mode, straight from the rendered picture:
// the average relative luminance (linear) over the floor of every room, as a share of day peacetime.
// Every room is compared with ITSELF in day peacetime; "all" is the mean over every room tile.
// usage: node tools/roomlight.mjs [--json=<file>]      (needs dist/index.html: run "npm run build" first)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CASES = [
  ['day peace', 'scene=placeA&t=12'],
  ['day raid', 'scene=day&t=12'],
  ['night raid', 'scene=night&t=12'],
  ['night raid, quiet', 'scene=night&t=12', true], // the same frame without muzzle and blast flashes: the emergency light alone
  ['night peace', 'scene=peace&t=12'],
  ['dark, home 100 %', 'scene=dark&t=12'],
  ['dark, home 40 %', 'scene=dark&home=40&t=12'],
  ['dark, home 0 %', 'scene=dark&home=0&t=12'],
];
const jsonFile = (process.argv.find((a) => a.startsWith('--json=')) || '').slice(7);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const table = {};
let base = null;
for (const [label, query, quiet] of CASES) {
  await page.goto(`${pathToFileURL(resolve(root, 'dist/index.html'))}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  const rooms = await page.evaluate((quiet) => {
    const { view, sim, renderer } = window.__lookdev, L = sim.drawList(90);
    // no signs in the measured picture
    L.preview = null; L.ghost = null; L.hover = null;
    if (quiet) {
      L.blasts.length = 0; L.shells.length = 0; L.shots.length = 0;
      for (const t of L.turrets) t.sinceShot = -1;
      for (const o of L.otters) o.sinceShot = -1;
      L.puffs.length = 0;
    }
    view.sync(L); view.render();
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
    const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const cam = view.camera, perTile = W / (cam.right - cam.left);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const out = { all: { sum: 0, n: 0 } };
    for (const room of view.world.info.rooms) {
      const acc = (out[room.name] = { sum: 0, n: 0 });
      for (let y = room.y0; y < room.y1; y++) for (let x = room.x0; x < room.x1; x++) {
        if (view.world.info.roomIndex[y][x] !== room.index) continue;
        // sixteen points on each floor tile of the room
        for (let b = 0.2; b < 0.9; b += 0.2) for (let a = 0.2; a < 0.9; a += 0.2) {
          const sx = Math.round(W / 2 + (x + a - L.camera.x) * perTile), sy = Math.round(H / 2 - (y + b - L.camera.y) * perTile);
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          const i = (sy * W + sx) * 4, v = 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]);
          acc.sum += v; acc.n++; out.all.sum += v; out.all.n++;
        }
      }
    }
    const mean = {};
    for (const k of Object.keys(out)) mean[k] = out[k].sum / Math.max(1, out[k].n);
    return mean;
  }, !!quiet);
  if (!base) base = rooms;
  const pct = {};
  for (const k of Object.keys(rooms)) pct[k] = Math.round((rooms[k] / base[k]) * 1000) / 10;
  table[label] = { query, luminance: rooms, percentOfDayPeace: pct };
  const names = Object.keys(rooms).filter((k) => k !== 'all');
  console.log(`${label.padEnd(18)} all ${String(pct.all).padStart(5)} % (${(rooms.all * 100).toFixed(2)})   ` + names.map((k) => `${k} ${pct[k]}`).join('  '));
}
if (jsonFile) writeFileSync(jsonFile, JSON.stringify(table, null, 2) + '\n');
await browser.close();
