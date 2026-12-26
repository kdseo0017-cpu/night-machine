/**
 * Whether the weapons look as they did: two pages of all of them (tools/build.mjs together), played with the clock and chance
 * held (tools/look-rig.mjs), 200 monsters, high, 960x600, day and night; the difference of all pixels at a few moments.
 *
 * A few pictures are not quite steady (the rockets by day differ now and then from one run of a page to the next). So where two
 * differ, both pages play again, up to --tries times: they are the same if both have shown the very same picture.
 *
 *   node tools/range/same.mjs <before.html> <after.html> [--scenes=rockets,autocannon,pulse,rail,light] [--at=1.1,1.6,3] [--skies=day,night] [--tries=5]
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rig } from '../look-rig.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (name, or) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
/** The beam charges for six seconds first. */
const MOMENTS = { light: [6.1, 6.6] };

async function play(browser, file, scene, sky) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log(`[${scene}] ${e.message}`));
  await page.addInitScript(rig);
  await page.goto(`${pathToFileURL(resolve(file))}#film`);
  await page.evaluate((o) => { document.getElementById('panel').hidden = true; range.set(o); }, { scene, quality: 'high', sky, crowd: 200 });
  await page.waitForFunction(() => range.ready(), null, { timeout: 180000, polling: 100 });
  const shots = [];
  // Waiting draws no picture: the rig's chance goes by the number of the picture, and has to be the same in both.
  await page.evaluate(() => { for (let i = 0; i < 3; i++) bench.step(0); range.start(); range.centre(); });
  let t = 0;
  for (const at of MOMENTS[scene] ?? flag('at', '1.1,1.6,3').split(',').map(Number)) {
    const n = Math.round(at * 60) - t;
    t += n;
    await page.evaluate((n) => { for (let i = 0; i < n; i++) (i < n - 4 ? bench.blind : bench.step)(1 / 60); }, n);
    shots.push([at, await page.screenshot({ type: 'png' })]);
  }
  await page.close();
  return shots;
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const paper = await browser.newPage();
for (const scene of flag('scenes', 'rockets,autocannon,pulse,rail,light').split(',')) for (const sky of flag('skies', 'day,night').split(',')) {
  const hash = (x) => createHash('sha256').update(x).digest('hex'), runs = [[], []];
  const same = (i) => runs[0].some((p) => runs[1].some((q) => hash(p[i][1]) === hash(q[i][1])));
  do for (const k of [0, 1]) runs[k].push(await play(browser, files[k], scene, sky));
  while (runs[0].length < +flag('tries', 5) && runs[0][0].some((_, i) => !same(i)));
  const [[a], [b]] = runs;
  for (const [i, [at, one]] of a.entries()) {
    const two = b[i][1];
    const { mean, most, share } = same(i) ? { mean: 0, most: 0, share: 0 } : await paper.evaluate(async (pair) => {
      const [p, q] = await Promise.all(pair.map(async (d) => {
        const m = await createImageBitmap(await (await fetch(`data:image/png;base64,${d}`)).blob()), c = new OffscreenCanvas(m.width, m.height).getContext('2d');
        c.drawImage(m, 0, 0);
        return c.getImageData(0, 0, m.width, m.height).data;
      }));
      let sum = 0, most = 0, n = 0;
      for (let k = 0; k < p.length; k += 4) { let d = 0; for (let c = 0; c < 3; c++) { const e = Math.abs(p[k + c] - q[k + c]); sum += e; d = Math.max(d, e); } most = Math.max(most, d); if (d) n++; }
      return { mean: sum / (p.length * 0.75), most, share: n / (p.length / 4) };
    }, [one.toString('base64'), two.toString('base64')]);
    console.log(`${scene} ${sky} ${at} s: mean ${mean.toFixed(3)} of 255, most ${most}, pixels that differ ${(share * 100).toFixed(3)} % (runs: ${runs[0].length})`);
  }
}
await browser.close();
