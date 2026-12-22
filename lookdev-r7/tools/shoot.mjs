// Takes 1920x1080 screenshots of dist/index.html with headless Chromium (software WebGL: there is no GPU here).
// usage: node tools/shoot.mjs "<query>=<file name>" ...     e.g.  "scene=night&t=12=night"
//        node tools/shoot.mjs            (no arguments: the thirty-three pictures of the round 6 brief)
//        --out=<folder>   where the pictures go (default: screenshots/)
//        --numbers=<file> also write the structure numbers of every picture as JSON
//        --zoom=x,y,k     look at tile (x, y) k times closer (for checking models; not for the brief's pictures)
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const R = 'scene=range&weapon=';
const ALL = [
  // rocket artillery: mid-salvo at 0.2 s and 0.1 s between rockets, loading, guided aim
  `${R}mlrs&t=3.4=mlrs-02`, `${R}mlrs&ripple=0.1&t=2.6=mlrs-01`, `${R}mlrs&t=9=mlrs-loading`, `${R}mlrs&aim=focus&t=3.4=mlrs-focus`,
  // thermobaric round: impact, fuel cloud, dome of fire, pressure ring; the dome with a white core
  `${R}thermo&t=3.56=thermo-1-impact`, `${R}thermo&t=4.25=thermo-2-cloud`, `${R}thermo&t=4.62=thermo-3-dome`, `${R}thermo&t=4.95=thermo-4-ring`, `${R}thermo&core=white&t=4.62=thermo-white`,
  // railgun (one shot a second): the shot and the afterglow; white beam: end of the charge, mid-sweep, the cooling mark
  `${R}rail&t=1.03=rail-shot`, `${R}rail&t=1.3=rail-afterglow`, `${R}beam&t=1.95=beam-charge`, `${R}beam&t=3.6=beam-sweep`, `${R}beam&t=7=beam-cooling`,
  `${R}rotary&t=2.5=rotary`, `${R}basic&t=6=basic`, `${R}mortar&t=5.72=mortar`, `${R}all&t=4.7=all`,
  `${R}mlrs&sky=day&t=3.4=day-mlrs`, `${R}thermo&sky=day&t=4.62=day-thermo`, `${R}mlrs&tilt=90&t=3.4=tilt90-mlrs`,
  // background events, on the firing range at night and in the dark era
  `${R}basic&event=grandA&t=3.04=event-a-flash`, `${R}basic&event=grandA&t=9.6=event-a-shock`, `${R}basic&event=grandB&t=4.2=event-b-flicker`, `${R}basic&event=grandB&t=9=event-b-still`, `${R}basic&event=horror&t=17=event-horror`,
  'scene=dark&event=grandA&t=3.04=dark-a-flash', 'scene=dark&event=grandA&t=9.4=dark-a-shock', 'scene=dark&event=grandB&t=4.2=dark-b-flicker', 'scene=dark&event=grandB&t=9=dark-b-still', 'scene=dark&event=horror&t=14=dark-horror',
  // flashes reduced
  `${R}mlrs&safe=1&t=3.4=safe-mlrs`, `${R}thermo&safe=1&t=4.95=safe-thermo`,
];
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const outDir = flag('out', resolve(root, 'screenshots'));
const numbersFile = flag('numbers', '');
const zoom = flag('zoom', '') ? flag('zoom', '').split(',').map(Number) : null;
const jobs = process.argv.slice(2).filter((a) => !a.startsWith('--'));
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')));
const numbers = {};
for (const job of jobs.length ? jobs : ALL) {
  const cut = job.lastIndexOf('=');
  const query = job.slice(0, cut), name = job.slice(cut + 1);
  const t0 = Date.now();
  await page.goto(`${pathToFileURL(resolve(root, 'dist/index.html'))}?${query}`);
  await page.waitForFunction(() => window.__lookdev && window.__lookdev.ready === true, null, { timeout: 600000 });
  if (zoom) {
    // look closer at one spot (for checking models): --zoom=x,y,scale in tiles
    await page.evaluate(([x, y, k]) => {
      const { view, sim } = window.__lookdev, L = sim.drawList(+(new URLSearchParams(location.search).get('tilt') || 80));
      L.camera.x = x; L.camera.y = y; L.camera.zoom = k;
      view.sync(L); view.render(); view.sync(L); view.render();
    }, zoom);
  }
  await page.locator('#c').screenshot({ path: resolve(outDir, `${name}.png`) });
  const info = await page.evaluate(() => window.__lookdev.info());
  numbers[name] = { query, ...info };
  console.log(`${name}.png  ${((Date.now() - t0) / 1000).toFixed(1)}s  ${JSON.stringify(info)}`);
}
if (numbersFile) writeFileSync(numbersFile, JSON.stringify(numbers, null, 2) + '\n');
await browser.close();
