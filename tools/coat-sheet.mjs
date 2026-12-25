// One picture of twelve drawn otters: the portrait, and beside it the same otter from above in the full picture at the
// zoom the game opens with, by day and at night; and the list of names.
//   npm run build && node tools/coat-sheet.mjs [out=dist/coats.png]
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. The otters come from real new games.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AT, browser, Game, root, sideBySide } from './check/kit.mjs';

const out = resolve(process.argv[2] ?? join(root, 'dist', 'coats.png'));
mkdirSync(dirname(out), { recursive: true });
const parts = join(root, 'dist', 'coat-parts.mjs');
const js = await build({
  stdin: { contents: "export { firstDraw } from './src/sim/battle/crew'; export { otterFace } from './src/ui/bits'; export { OTTER_SCARVES } from './src/ui/looks'; export { TEXTS } from './src/ui/i18n'; export { FURS, MARKINGS, OTTER_NAMES, PATCHES } from './src/config';", resolveDir: root, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', write: false,
});
writeFileSync(parts, js.outputFiles[0].text);
const { firstDraw, otterFace, OTTER_SCARVES, TEXTS, FURS, MARKINGS, OTTER_NAMES, PATCHES } = await import(pathToFileURL(parts));

// Four games that show every fur, patch and mark between them, or as many as four can.
const seeds = [];
const seen = new Set();
const news = (seed) => new Set(firstDraw(seed, 3).crew.flatMap(({ coat }) => Object.values(coat)).filter((x) => !seen.has(x)));
for (let i = 0; i < 4; i++) {
  const next = Array.from({ length: 500 }, (_, k) => k + 1).filter((s) => !seeds.includes(s)).reduce((a, b) => (news(b).size > news(a).size ? b : a));
  for (const x of news(next)) seen.add(x);
  seeds.push(next);
}
const left = [...Object.keys(FURS), ...PATCHES, ...MARKINGS].filter((x) => !seen.has(x));
if (left.length > 0) console.log(`not on the sheet: ${left.join(', ')}`);

/** Half the side of a picture from above, in CSS pixels. */
const HALF = 46;
const b = await browser();
const shots = new Map();
await sideBySide(seeds, async (seed) => {
  const game = await Game.open(b, { width: 1680, height: 900, scale: 2, seed });
  const above = async (time) => {
    // Without a graphics card a picture takes seconds: the game is played without any, and draws only here.
    await game.page.evaluate(() => globalThis.nightMachine.blind(false));
    const count = await game.page.evaluate(() => globalThis.nightMachine.pictures());
    await game.page.waitForFunction((n) => globalThis.nightMachine.pictures() >= n + 4, count, { timeout: 180_000 });
    await game.page.evaluate(() => globalThis.nightMachine.rare(1e9));
    const { state } = await game.world();
    for (const [i, o] of state.battle.otters.entries()) {
      const seen = await game.page.evaluate((id) => globalThis.nightMachine.otterAt(id), o.id);
      const { x, y } = await game.at(seen.x, seen.y);
      shots.set(`${seed} ${i} ${time}`, (await game.page.screenshot({ clip: { x: x - HALF, y: y - HALF, width: 2 * HALF, height: 2 * HALF } })).toString('base64'));
    }
    await game.page.evaluate(() => {
      globalThis.nightMachine.rare(0);
      globalThis.nightMachine.blind(true);
    });
  };
  await game.begin({ press: AT.start });
  await game.pause(true);
  await above('day');
  await game.pause(false);
  await game.playOut('the night', (w) => w.state.battle.otters.every((o) => !o.asleep) && w.clock.colonyTick >= 13.1 * 900, { seconds: 200 });
  await game.hurry(0);
  await game.pause(true);
  await above('night');
  for (const line of game.trouble) console.log(line);
  await game.close();
}, 2);

const card = (seed, o, i) => `<div class="one">${otterFace(OTTER_SCARVES[i], 2, o.coat)}<img src="data:image/png;base64,${shots.get(`${seed} ${i} day`)}"><img src="data:image/png;base64,${shots.get(`${seed} ${i} night`)}"><p><b>${TEXTS.ko[o.name]} · ${TEXTS.en[o.name]}</b><br>${o.coat.fur} · ${o.coat.patch} · ${o.coat.mark}</p></div>`;
const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:24px;width:1240px;background:#12171d;color:#e6ebef;font:15px Inter,'Noto Sans KR',sans-serif}h2{font-size:17px;margin:18px 0 8px}.row{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}.one{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#0c1014;border:1px solid #2c353d;border-radius:8px;padding:8px}.one img,.one svg{width:100%;aspect-ratio:1;border-radius:6px}.one p{grid-column:1/-1;margin:2px 4px;color:#98a5ae}.one b{color:#fff}.names{display:grid;grid-template-columns:repeat(6,1fr);gap:4px 12px}</style>
<h2>Twelve drawn otters, three to a game: portrait, by day, at night (full picture, zoom of a new game)</h2>${seeds.map((s) => `<div class="row">${firstDraw(s, 3).crew.map((o, i) => card(s, o, i)).join('')}</div>`).join('')}
<h2>Names (${OTTER_NAMES.length})</h2><div class="names">${OTTER_NAMES.map((id) => `<span>${TEXTS.ko[`otter.name.${id}`]} · ${TEXTS.en[`otter.name.${id}`]}</span>`).join('')}</div>`;
const page = await (await b.newContext({ viewport: { width: 1288, height: 900 }, deviceScaleFactor: 2 })).newPage();
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await b.close();
console.log(out);
