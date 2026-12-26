/**
 * What the shot of a weapon of the forms page adds to a picture: draw calls, triangles, textures, and the script's own time.
 * Every fifth of a second the same moment is drawn twice, with the weapons and without them (their models included).
 *
 * usage: node tools/build.mjs forms && node tools/range/cost.mjs pulse/three [--count=1] [--quality=high] [--sky=night] [--view=27.5] [--page=dist/forms.html]
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const what = args.find((a) => !a.startsWith('--'));
const [weapon, form] = what.split('/');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 360 }, deviceScaleFactor: 1 });
await page.goto(`${pathToFileURL(resolve(flag('page', 'dist/forms.html')))}#film`);
const o = { weapon, form, count: +flag('count', 1), crowd: 200, sky: flag('sky', 'night'), quality: flag('quality', 'high'), view: +flag('view', 27.5) };
const r = await page.evaluate(async (o) => {
  document.getElementById('panel').hidden = true;
  range.set(o);
  while (!range.ready()) await new Promise((done) => setTimeout(done, 50));
  range.wind(1000);
  for (let i = 0; i < 100; i++) range.film(1 / 30, i < 97);
  range.wind(0.1);
  const { guests } = range.paint().fx;
  const [guest] = guests;
  let script = 0;
  for (const name of ['update', 'light', 'draw']) {
    const own = guest[name].bind(guest);
    guest[name] = (...a) => { const t = performance.now(); own(...a); script += performance.now() - t; };
  }
  const rows = [];
  for (let i = 0; i < 14; i++) {
    for (let k = 0; k < 5; k++) range.film(1 / 30, true);
    script = 0;
    range.film(1 / 30);
    const ms = script;
    const { drawCalls, triangles } = range.painter();
    // The same moment without them.
    guests.length = 0;
    const own = guest.meshes().filter((m) => m.visible);
    for (const m of own) m.visible = false;
    range.film(0);
    const bare = range.painter();
    for (const m of own) m.visible = true;
    guests.push(guest);
    rows.push([drawCalls - bare.drawCalls, triangles - bare.triangles, ms, drawCalls, triangles]);
  }
  const { bakedMB, textures, programs } = range.painter();
  return { rows, bakedMB, textures, programs };
}, o);
await browser.close();
const col = (i) => r.rows.map((x) => x[i]);
const max = (i) => Math.max(...col(i));
const mean = (i) => col(i).reduce((a, b) => a + b, 0) / r.rows.length;
console.log(`${what} x${o.count} ${o.quality}: adds up to ${max(0)} draw calls (mean ${mean(0).toFixed(1)}), up to ${max(1)} triangles (mean ${mean(1).toFixed(0)}); script ${mean(2).toFixed(2)} ms a picture, at most ${max(2).toFixed(2)}; whole picture up to ${max(3)} calls, ${max(4)} triangles`);
