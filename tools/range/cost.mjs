/**
 * What the shot of a weapon of the forms page adds to a picture: draw calls, triangles, textures, and the script's own time.
 * Every fifth of a second the same moment is drawn twice, with the weapons and without them (their models included).
 *
 * usage: node tools/build.mjs forms && node tools/range/cost.mjs rockets/box [--count=1] [--quality=high] [--sky=night] [--view=27.5] [--page=dist/forms.html] [--size=480x360: a small one, as 96x72, leaves the script waiting less for a painter in software]
 */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const what = args.find((a) => !a.startsWith('--'));
const [weapon, form] = what.split('/');
const [width, height] = flag('size', '480x360').split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
await page.goto(`${pathToFileURL(resolve(flag('page', 'dist/forms.html')))}#film`);
const o = { weapon, form, count: +flag('count', 1), crowd: 200, sky: flag('sky', 'night'), quality: flag('quality', 'high'), view: +flag('view', 27.5) };
const r = await page.evaluate(async (o) => {
  document.getElementById('panel').hidden = true;
  range.set(o);
  while (!range.ready()) await new Promise((done) => setTimeout(done, 50));
  range.wind(1000);
  for (let i = 0; i < 100; i++) range.film(1 / 30, i < 97);
  range.wind(0.4);
  const { guests } = range.paint().fx;
  const [guest] = guests;
  let script = 0;
  for (const name of ['update', 'light', 'draw']) {
    const own = guest[name].bind(guest);
    guest[name] = (...a) => { const t = performance.now(); own(...a); script += performance.now() - t; };
  }
  const rows = [];
  for (let i = 0; i < 9 * 5 * Math.sqrt(o.count); i++) {
    for (let k = 0; k < 5; k++) range.film(1 / 30, true);
    script = 0;
    range.film(1 / 30);
    const ms = script;
    const passes = guest.on.melts?.passes ?? 0;
    const { drawCalls, triangles } = range.painter();
    // The same moment without them: what of theirs is instanced goes to nothing with an empty round.
    guests.length = 0;
    const seen = range.paint().scene.children.filter((c) => c.visible && ['forms', 'trails'].includes(c.name));
    const { models, trails, rings, scars, strikes, exhaust, puffs, spikes, bends, blasts, muzzle, dust, trio, haze, shade } = guest.on;
    const clouds = [strikes, blasts, muzzle, exhaust, puffs, dust, trio].flat().filter((p) => p?.mesh.visible);
    const own = [models, ...[trails, rings, scars, spikes, ...(bends ?? []), ...clouds].map((m) => m?.mesh), haze?.seen, shade?.seen].filter((m) => m?.visible);
    // How many great clouds there are, and how many times over they cover a picture of 960 x 720 that is --view tiles wide.
    let area = 0;
    let many = 0;
    for (const p of clouds) {
      const [box, look] = ['iBox', 'iLook'].map((n) => p.data.get(n).array);
      for (let c = 0; c < p.count; c++, many++) area += box[c * 4 + 2] * box[c * 4 + 3] * look[c * 4] ** 2;
    }
    for (const m of [...own, ...seen]) m.visible = false;
    const any = range.paint().fx.anySeen;
    range.film(0);
    const bare = range.painter();
    for (const m of [...own, ...seen]) m.visible = true;
    guests.push(guest);
    rows.push([drawCalls - bare.drawCalls, triangles - bare.triangles, ms, drawCalls, triangles, any ? 1 : 0, many, area / (o.view * o.view * 0.75)]);
  }
  const { bakedMB, textures, programs } = range.painter();
  // The painter counts the game's own fires only; the weapon on trial brings more.
  const ownMB = guest.on.bakes.reduce((n, b) => n + b.bytes, (guest.on.haze?.bytes ?? 0) + (guest.on.shade?.bytes ?? 0)) / 1048576;
  return { rows, bakedMB, ownMB, textures, programs };
}, o);
await browser.close();
const col = (i) => r.rows.map((x) => x[i]);
const max = (i) => Math.max(...col(i));
const mean = (i) => col(i).reduce((a, b) => a + b, 0) / r.rows.length;
console.log(`${what} x${o.count} ${o.quality}: adds up to ${max(0)} draw calls (mean ${mean(0).toFixed(1)}), up to ${max(1)} triangles (mean ${mean(1).toFixed(0)}); script ${mean(2).toFixed(2)} ms a picture, at most ${max(2).toFixed(2)}; whole picture up to ${max(3)} calls, ${max(4)} triangles; baked ${r.ownMB.toFixed(1)} MB of its own beside the game's ${r.bakedMB.toFixed(1)} MB; up to ${max(6)} great clouds at once, which cover the picture ${max(7).toFixed(2)} times over (mean ${mean(7).toFixed(2)})`);
