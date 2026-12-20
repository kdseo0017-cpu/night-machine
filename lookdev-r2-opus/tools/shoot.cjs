// Render every scene to a 1920x1080 PNG with the pre-installed Playwright Chromium.
//   node tools/shoot.cjs [outDir] [sceneId[:breach]] ...
// Default: all scenes into ./screens
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const outDir = path.resolve(args[0] || path.join(root, 'screens'));
const list = args.length > 1 ? args.slice(1) : ['day-raid', 'night-raid', 'night-raid:breach', 'dark-era', 'deck9-night', 'place-wall', 'place-floor'];

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  for (const item of list) {
    const [id, flag] = item.split(':');
    const url = 'file://' + path.join(root, 'index.html') + `?scene=${id}&shot=1&t=0${flag === 'breach' ? '&breach=1' : ''}`;
    await page.goto(url);
    await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 60000 });
    const err = await page.evaluate(() => window.__error);
    if (err) { console.error(id, err); continue; }
    const ms = await page.evaluate(() => window.__frameMs);
    const file = path.join(outDir, `${id}${flag ? '-' + flag : ''}.png`);
    await page.locator('#c').screenshot({ path: file });
    console.log(`${file}  (${ms.toFixed(0)} ms/frame)`);
  }
  if (errors.length) console.error('page errors:\n' + errors.join('\n'));
  await browser.close();
})();
