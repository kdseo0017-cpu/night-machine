// The screen with the first otters, with a real mouse and real keys, in both sizes and both languages.
//   npm run build && node tools/start-check.mjs [outDir or -] [sizes]
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. Plain painter. With an outDir it takes
// pictures (two dots a pixel). Exits 1 on anything that is not as it should be, or on a console error.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'night-machine.html');
const out = process.argv[2] && process.argv[2] !== '-' ? resolve(process.argv[2]) : '';
if (out) mkdirSync(out, { recursive: true });
let failed = 0;
const expect = (ok, what) => {
  if (!ok) failed++;
  if (!ok) console.log(`FAIL ${what}`);
};
const browser = await chromium.launch();

async function walk(width, height, language) {
  const at = `${width}x${height} ${language}`;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: out ? 2 : 1 });
  await context.addInitScript((lang) => location.protocol === 'file:' && !localStorage.getItem('night-machine-options') && localStorage.setItem('night-machine-options', JSON.stringify({ painter: 'plain', lang })), language);
  const page = await context.newPage();
  page.on('console', (m) => (m.type() === 'error' || /INVALID_|program not valid|shader error/i.test(m.text())) && expect(false, `${at}: console: ${m.text()}`));
  page.on('pageerror', (e) => expect(false, `${at}: page: ${e.message}`));
  const visit = async (hash) => {
    await page.goto('about:blank');
    await page.goto(`file://${file}${hash}`);
    await page.waitForTimeout(200);
  };
  await visit('#seed=8');
  const middle = async (selector, nth = 0) => {
    const box = await page.locator(selector).nth(nth).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const click = async (selector, nth = 0) => {
    await page.mouse.click(...(await middle(selector, nth)));
    await page.waitForTimeout(60);
  };
  const cards = () => page.locator('#choose article').allInnerTexts();
  const isOpen = () => page.isVisible('#choose');
  const picture = (name) => out && page.screenshot({ path: join(out, `start-${name}-${width}-${language}.png`) });

  await click('#start');
  expect(await isOpen(), `${at}: the screen comes after "new game"`);
  expect((await page.evaluate(() => document.documentElement.lang)) === language, `${at}: the language is set`);
  const first = await cards();
  expect(first.length === 3, `${at}: three cards`);
  await picture('three');
  for (const part of ['#left', '#crew', '#time', '#corner', '#work', '#banner']) expect(!(await page.isVisible(part)), `${at}: ${part} does not stand behind the cards`);
  // All of it is in the window, nothing scrolls, nothing is cut off or runs out of its card.
  const bad = await page.evaluate(() => {
    const panel = document.querySelector('#choose .panel');
    const wrong = panel.scrollHeight > panel.clientHeight || panel.scrollWidth > panel.clientWidth ? ['the panel scrolls'] : [];
    for (const e of panel.querySelectorAll('*')) {
      const q = e.getBoundingClientRect();
      if (q.width > 0 && (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight)) wrong.push(`${e.className || e.tagName} is outside`);
    }
    for (const e of panel.querySelectorAll('.skill > span:not(.flames), .who b, .who .job, .who .age, .row button, h1')) {
      const range = document.createRange();
      range.selectNodeContents(e);
      const [text, box, next] = [range.getBoundingClientRect(), e.closest('article, .row, .panel').getBoundingClientRect(), e.nextElementSibling?.getBoundingClientRect()];
      if (text.right > box.right || (next && next.top < text.bottom && next.left > text.left && text.right > next.left + 0.5)) wrong.push(`"${e.textContent}" runs over`);
    }
    const tops = new Set([...panel.querySelectorAll('article')].map((e) => Math.round(e.getBoundingClientRect().top)));
    return tops.size === 1 ? wrong : [...wrong, 'the cards are not side by side'];
  });
  expect(bad.length === 0, `${at}: ${bad.join('; ')}`);

  // One line for a job, a flame, a bar and a lock, inside the window.
  for (const [what, count] of [['.job', 3], ['.flames[data-tell]', await page.locator('#choose .flames[data-tell]').count()], ['.bar', 24], ['.lock', 3]]) {
    for (let i = 0; i < count; i++) {
      await page.mouse.move(...(await middle(`#choose ${what}`, i)));
      await page.waitForTimeout(30);
      const tip = await page.locator('#chooseTip').boundingBox();
      expect(tip && tip.x >= 0 && tip.y >= 0 && tip.x + tip.width <= width && tip.y + tip.height <= height && tip.height < 40, `${at}: the line of ${what} ${i}`);
      if (i === 0) await picture({ '.job': 'job', '.bar': 'bar', '.lock': 'lock' }[what] ?? 'flame');
    }
  }
  await page.mouse.move(2, 2);
  await page.waitForTimeout(30);
  expect(!(await page.isVisible('#chooseTip')), `${at}: the line goes with the mouse`);

  // Drawing anew: all, then all but the locked ones, then none.
  await click('#choose [data-act=draw]');
  const second = await cards();
  expect(second.every((x, i) => x !== first[i]), `${at}: all three are others`);
  await click('#choose .lock', 1);
  for (let i = 0; i < 5; i++) await click('#choose [data-act=draw]');
  const third = await cards();
  expect(third[1] === second[1] && third[0] !== second[0] && third[2] !== second[2], `${at}: only the locked one stays`);
  await click('#choose .lock', 0);
  await picture('locked');
  await click('#choose [data-act=draw]');
  const fourth = await cards();
  expect(fourth[0] === third[0] && fourth[1] === third[1] && fourth[2] !== third[2], `${at}: two are locked`);
  await click('#choose .lock', 2);
  expect(await page.locator('#choose [data-act=draw]').isDisabled(), `${at}: nothing to draw when all are locked`);
  await click('#choose .lock', 1);
  expect(await page.locator('#choose [data-act=draw]').isEnabled(), `${at}: a lock opens again`);

  // Back to the title: Escape, the right button, the button. The same seed shows the same three again.
  for (const [name, away] of [['Escape', () => page.keyboard.press('Escape')], ['right button', () => page.mouse.click(5, 5, { button: 'right' })], ['back', () => click('#choose [data-act=back]')]]) {
    await away();
    await page.waitForTimeout(60);
    expect(!(await isOpen()) && (await page.isVisible('#intro')), `${at}: ${name} leads back to the title`);
    await click('#start');
    expect(JSON.stringify(await cards()) === JSON.stringify(first), `${at}: the same seed shows the same otters`);
  }

  // By the keyboard alone: lock the first, draw, begin.
  await page.keyboard.press('Escape');
  await page.focus('#start');
  await page.keyboard.press('Enter');
  const tabTo = async (selector) => {
    for (let i = 0; i < 12; i++) {
      if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return true;
      await page.keyboard.press('Tab');
    }
    return false;
  };
  expect(await tabTo('#choose [data-lock="0"]'), `${at}: Tab comes to the lock`);
  await page.keyboard.press('Space');
  expect(await tabTo('#choose [data-act=draw]'), `${at}: Tab comes to the button for drawing`);
  await page.keyboard.press('Enter');
  const last = await cards();
  expect(last[0] === first[0] && last[1] !== first[1], `${at}: the keys do what the mouse does`);
  const faces = (where) => page.$$eval(`${where} .otterFace`, (all) => all.map((x) => x.innerHTML));
  const drawn = await faces('#choose');
  expect(await tabTo('#choose [data-act=begin]'), `${at}: Tab comes to the button to begin`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(!(await isOpen()) && !(await page.isVisible('#intro')) && (await page.isVisible('#crew')), `${at}: the game begins, with its panels`);
  expect(JSON.stringify(await faces('#crew')) === JSON.stringify(drawn), `${at}: the faces above are those of the cards`);
  await page.click('#crew > *:first-child');
  await page.waitForTimeout(200);
  expect((await faces('#info'))[0] === drawn[0], `${at}: and so is the one on the otter's own card`);
  const { otters } = (await page.evaluate(() => globalThis.nightMachine.world())).state.battle;
  const shown = last.map((text) => text.split('\n').map((x) => x.trim()).filter((x) => /^\d+$/.test(x)).map(Number));
  otters.forEach((o, i) => {
    const levels = ['shooting', 'construction', 'crafting', 'farming', 'cooking', 'medicine', 'research', 'mining'].map((s) => o.skills[s].level);
    expect(o.trade && JSON.stringify(levels) === JSON.stringify(shown[i]), `${at}: otter ${i} is the one of the card (${levels} for ${shown[i]})`);
  });
  await context.close();
}

const sizes = (process.argv[3] ?? '838x870,1680x1050,835x555,1280x720').split(',').map((s) => s.split('x').map(Number));
for (const [w, h] of sizes) for (const language of ['ko', 'en']) await walk(w, h, language);
await browser.close();
console.log(failed === 0 ? 'the start screen is as it should be' : `${failed} findings`);
process.exit(failed === 0 ? 0 : 1);
