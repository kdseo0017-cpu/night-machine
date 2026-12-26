// The effects in the running game: what a player does is heard, a raid is heard in its order, fast time thins out, a pause is still.
//   npm run build && node tools/sound-check.mjs
// Needs Playwright with a Chromium, like tools/music-check.mjs. Plain painter. Exits 1 on anything that is not as it should
// be, or on a console error. How it sounds only a person can say (tools/listen/board.ts, tools/sound-measure.mjs).
import { AT, browser, built, PAGE } from './check/kit.mjs';

built();
let failed = 0;
const expect = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const chrome = await browser();
const context = await chrome.newContext({ viewport: { width: 1280, height: 720 } });
await context.addInitScript(() => {
  if (!localStorage.getItem('night-machine-options')) localStorage.setItem('night-machine-options', JSON.stringify({ painter: 'plain', lang: 'en' }));
  globalThis.long = [];
  new PerformanceObserver((l) => globalThis.long.push(...l.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] });
});
const page = await context.newPage();
page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /audio/i.test(m.text()))) && expect(false, `console: ${m.text()}`));
page.on('pageerror', (e) => expect(false, `page: ${e.message}`));
await page.goto(`file://${PAGE}#dev&seed=8`);
await page.waitForTimeout(1500);
const effects = () => page.evaluate(() => globalThis.nightMachine.effects());
const heard = async (id) => (await effects()).heard[id] ?? 0;
const until = async (test, seconds) => {
  const from = Date.now();
  for (;;) {
    if (test(await effects())) return (Date.now() - from) / 1000;
    if (Date.now() - from > seconds * 1000) return Infinity;
    await page.waitForTimeout(30);
  }
};
const sum = (h, ids) => ids.reduce((s, id) => s + (h[id] ?? 0), 0);
const WEAPONS = ['turret', 'otterGun', 'mortar', 'blast', 'ignite', 'gunsUp'];

expect(Object.keys((await effects()).made).length === 0, 'nothing is made before the first click');
const before = await page.evaluate(() => { const n = globalThis.long.length; globalThis.clicked = performance.now(); return n; });
await page.click(AT.startRaid);
if (await page.isVisible(AT.freshYes)) await page.click(AT.freshYes);
await page.click('[data-speed="1"]');
expect((await until((e) => (e.heard.speed ?? 0) > 0, 1)) < 1, 'the speed is a relay');
await page.click(AT.table);
expect((await until((e) => (e.heard.click ?? 0) > 0, 1)) < 1, 'a button is heard');
await page.click(AT.table);
const all = await until((e) => e.ready, 30);
expect(all < 10, `all effects are made (${all.toFixed(1)} s, ${((await effects()).bytes / 1e6).toFixed(1)} MB)`);
const tasks = await page.evaluate((n) => globalThis.long.slice(n), before);
expect(tasks.every(([, ms]) => ms < 100), `no long halt meanwhile (tasks over 50 ms: ${tasks.map(([, ms]) => `${ms} ms`).join(', ') || 'none'})`);
const raid = () => page.evaluate(() => { const b = globalThis.nightMachine.world().state.battle; return { raid: b.raid !== null, down: b.leverDown }; });
for (let i = 0; i < 600 && !(await raid()).raid; i++) await page.waitForTimeout(100);
expect((await until((e) => (e.heard.alarm ?? 0) > 0, 3)) < 3, 'the horn sounds for the raid');
expect((await until((e) => (e.heard.alarm ?? 0) >= 2, 5)) < 5, 'and again');
await page.keyboard.press('KeyL');
expect((await until((e) => (e.heard.leverDown ?? 0) > 0 && (e.heard.relay ?? 0) > 1, 4)) < 4, 'the lever falls, and the lamps with it');
const horns = await heard('alarm');
expect((await until((e) => sum(e.heard, WEAPONS) > 0, 90)) < 90, 'the first shot is heard');
expect((await heard('alarm')) === horns, 'the horn is silent since the lever');
/** Sounds in some real seconds, and the most voices. */
const count = async (seconds) => {
  const a = (await effects()).heard;
  let most = 0;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await page.waitForTimeout(50)) most = Math.max(most, (await effects()).voices);
  const b = (await effects()).heard;
  return { n: sum(b, Object.keys(b)) - sum(a, Object.keys(a)), most };
};
const slow = await count(6);
await page.keyboard.press('Space');
await page.waitForTimeout(400);
expect((await heard('pause')) > 0, 'the pause is heard');
const still = await count(1.5);
expect(still.n === 0, `and then nothing begins (${still.n})`);
await page.keyboard.press('Space');
await page.evaluate(() => document.querySelector('[data-speed="6"]').click());
await page.waitForTimeout(300);
const fast = await count(4);
expect(slow.n > 0 && fast.n / 4 < (slow.n / 6) * 2, `six times as fast is no hail: ${(slow.n / 6).toFixed(1)} sounds a second at 1, ${(fast.n / 4).toFixed(1)} at 6`);
expect(Math.max(slow.most, fast.most) <= 40, `voices at once: ${slow.most} and ${fast.most}`);
console.log('heard:', JSON.stringify((await effects()).heard));

// Two hundred at once against another base, as fast as it goes.
await page.reload();
await page.waitForTimeout(500);
await page.click(AT.startLast);
if (await page.isVisible(AT.freshYes)) await page.click(AT.freshYes);
if (await page.isVisible(AT.begin)) await page.click(AT.begin);
await until((e) => e.ready, 30);
await page.evaluate(() => globalThis.nightMachine.send({ type: 'debug.raid', count: 200 }));
let crowd = 0;
let monsters = 0;
for (const end = Date.now() + 40_000; Date.now() < end; await page.waitForTimeout(100)) {
  crowd = Math.max(crowd, (await effects()).voices);
  monsters = Math.max(monsters, await page.evaluate(() => globalThis.nightMachine.monsters().length));
  await page.evaluate(() => {
    if (document.querySelector('#pause')?.classList.contains('on')) document.querySelector('#pause').click();
    document.querySelector('[data-speed="12"]').click();
  });
  const { raid: on, down } = await raid();
  if (on && !down) await page.keyboard.press('KeyL');
}
expect(monsters >= 200 && crowd <= 40, `voices at once with ${monsters} monsters at speed 12: ${crowd}`);
console.log('heard:', JSON.stringify((await effects()).heard));
await chrome.close();
console.log(failed ? `${failed} not as it should be` : 'all right');
process.exitCode = failed ? 1 : 0;
