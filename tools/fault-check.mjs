// Throws on purpose in the built page, in the rules, in a panel and in the painter, once and in every picture, and asks
// whether the game stands it: the page goes on, a run that broke says so and can be left, the saves stay byte for byte.
//   npm run build && node tools/fault-check.mjs [outDir or -] [sizes=1280x720,838x870]
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. About half a minute. With an outDir it
// takes pictures of the window, in both languages. Exits 1 on anything that is not as it should be.
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AT, browser, built, Game, saves, sideBySide } from './check/kit.mjs';

built();
const out = process.argv[2] && process.argv[2] !== '-' ? resolve(process.argv[2]) : '';
if (out) mkdirSync(out, { recursive: true });
const sizes = (process.argv[3] ?? '1280x720,838x870').split(',').map((s) => s.split('x').map(Number));
const WINDOW = '#fault';
let failed = 0;
const expect = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};

const { settled: home } = await saves(['settled']);
const b = await browser();

/** Everything in the storage but the options. */
const stored = (game) => game.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key !== 'night-machine-options').sort()));
const tick = async (game) => (await game.world()).clock.tick;
const faults = (game) => game.page.evaluate(() => globalThis.nightMachine.faults());
const fail = (game, place, times) => game.page.evaluate(([p, n]) => globalThis.nightMachine.fail(p, n), [place, times]);
const running = async (options) => {
  const game = await Game.open(b, options);
  await game.begin({ save: home });
  await game.pause(false);
  return game;
};
/** What `press` lets the player keep, as an object. */
async function taken(game, press) {
  const [file] = await Promise.all([game.page.waitForEvent('download', { timeout: 10_000 }), press()]);
  return JSON.parse(readFileSync(await file.path(), 'utf8'));
}
/** On purpose is fine; anything else is not. */
const calm = (game, name) => {
  const other = game.trouble.filter((line) => !line.includes('on purpose'));
  expect(other.length === 0, `${name}: no other trouble ${other.join(' | ')}`);
};

const jobs = [];
for (const [place, picture] of [['panels', 'blind'], ['picture', 'blind'], ['picture', 'plain']]) {
  for (const [often, times] of [['once', 1], ['always', 1e9]]) {
    jobs.push(async () => {
      const name = `${place} (${picture}), ${often}`;
      const game = await running({ picture });
      const before = await stored(game);
      const from = await tick(game);
      await fail(game, place, times);
      await game.page.waitForTimeout(1500);
      const to = await tick(game);
      expect(to > from + 15, `${name}: the game goes on (${to - from} ticks)`);
      expect(!(await game.sees(WINDOW)), `${name}: no window over it`);
      const list = await faults(game);
      expect(list.length === 1 && list[0].place === place && (times === 1 ? list[0].count === 1 : list[0].count > 5), `${name}: written down once, with a count (${list.map((f) => f.count)})`);
      expect((await stored(game)) === before, `${name}: the saves are as they were`);
      const record = await taken(game, async () => {
        await game.key('Escape');
        await game.page.evaluate(() => document.getElementById('save').click());
      });
      expect(record.faults?.[0]?.text.includes('on purpose') && record.endHash !== '', `${name}: the record tells of it`);
      calm(game, name);
      await game.close();
    });
  }
}

for (const [width, height] of sizes) {
  for (const lang of ['ko', 'en']) {
    for (const [often, times] of [['once', 1], ['always', 1e9]]) {
      jobs.push(async () => {
        const name = `rules, ${often}, ${width}x${height} ${lang}`;
        const game = await Game.open(b, { width, height, scale: out ? 2 : 1, picture: 'plain' });
        await game.page.evaluate((l) => localStorage.setItem('night-machine-options', JSON.stringify({ painter: 'plain', lang: l })), lang);
        await game.begin({ save: home });
        await game.pause(false);
        const before = await stored(game);
        await fail(game, 'rules', times);
        await game.page.waitForSelector(WINDOW, { state: 'visible', timeout: 5000 });
        const [{ tick: at }] = await faults(game);
        const from = await tick(game);
        // Nothing the player presses gets it going again, or saves it.
        for (const key of ['Space', '4', 'Escape', 'l', 't', 'Tab', 'Tab', 'Tab']) await game.page.keyboard.press(key);
        await game.page.waitForTimeout(500);
        expect((await tick(game)) === from && (await game.sees(WINDOW)), `${name}: it stands still`);
        expect((await stored(game)) === before, `${name}: the saves are as they were`);
        const text = await game.page.locator(WINDOW).innerText();
        expect(!/fault\.|loads\.|intro\.|undefined|\{/.test(text) && text.includes(`tick ${at}`), `${name}: the window has its words`);
        const outside = await game.page.evaluate((s) => [...document.querySelectorAll(`${s} *`)].filter((e) => e.offsetParent !== null).some((e) => {
          const q = e.getBoundingClientRect();
          return q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline';
        }), WINDOW);
        expect(!outside, `${name}: all of it is in the window`);
        if (out) await game.page.screenshot({ path: join(out, `fault-${width}-${lang}.png`) });
        const record = await taken(game, () => game.page.click('#faultRecord'));
        expect(record.format === 'night-machine-log' && record.endHash === '' && record.faults[0].place === 'rules' && record.faults[0].tick === at && record.faults[0].text.includes('on purpose'), `${name}: the record holds the fault and its tick`);
        expect(!/file:|\/home\/|night-machine\.html/.test(JSON.stringify(record.faults)), `${name}: and no way on the disk`);
        await game.page.click('#faultLoad');
        await game.settled(200);
        expect(!(await game.sees(WINDOW)) && (await game.paused()), `${name}: the last save opens`);
        if (times === 1) {
          const again = await tick(game);
          await game.pause(false);
          await game.page.waitForTimeout(800);
          expect((await tick(game)) > again, `${name}: and goes on`);
          // The record opens in the page.
          await game.page.setInputFiles(AT.file, { name: 'record.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(record)) });
          await game.settled(300);
          expect(await game.sees('#replay'), `${name}: the record opens`);
        }
        calm(game, name);
        await game.close();
      });
    }
  }
}

jobs.push(async () => {
  const name = 'rules, a run without a save';
  const game = await Game.open(b, { picture: 'plain' });
  await game.begin({ press: AT.start });
  await fail(game, 'rules', 1);
  await game.pause(false).catch(() => {});
  await game.page.waitForSelector(WINDOW, { state: 'visible', timeout: 5000 });
  expect(!(await game.sees('#faultLoad')) && (await game.sees('#faultTitle')), `${name}: the way to the title in place of the save`);
  await game.page.click('#faultTitle');
  await game.settled();
  expect((await game.sees('#intro')) && !(await game.sees(WINDOW)) && (await stored(game)) === '[]', `${name}: the title, and nothing was saved`);
  await game.press(AT.start);
  await game.press(AT.begin);
  const from = await tick(game);
  await game.page.waitForTimeout(800);
  expect((await tick(game)) > from, `${name}: a new game runs`);
  calm(game, name);
  await game.close();
});

jobs.push(async () => {
  const name = 'outside the loop';
  const game = await running({});
  await game.page.evaluate(() => {
    setTimeout(() => { throw new Error('on purpose, one'); });
    void Promise.reject(new Error('on purpose, two'));
  });
  const from = await tick(game);
  await game.page.waitForTimeout(600);
  expect((await faults(game)).filter((f) => f.place === 'page').length === 2, `${name}: both are written down`);
  expect((await tick(game)) > from, `${name}: the game goes on`);
  calm(game, name);
  await game.close();
});

await sideBySide(jobs, async (job) => {
  try {
    await job();
  } catch (e) {
    expect(false, `broke off: ${e.message.split('\n')[0]}`);
  }
});
await b.close();
console.log(failed === 0 ? '\nall is well' : `\n${failed} failure(s)`);
process.exit(failed === 0 ? 0 : 1);
