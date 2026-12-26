// The music in the running game: silent before the first click, right for what happens, and gone when it is switched off.
//   npm run build && node tools/music-check.mjs [outDir]
// Needs Playwright with a Chromium, like tools/browser-check.mjs. Plain painter. Exits 1 on anything that is not as it
// should be, or on a console error. How it sounds only a person can say (tools/listen, tools/music-render.mjs).
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AT, browser, built, PAGE } from './check/kit.mjs';

built();
const out = process.argv[2] ? resolve(process.argv[2]) : '';
if (out) mkdirSync(out, { recursive: true });
let failed = 0;
const expect = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const chrome = await browser();
async function open(width, height, lang, hash, before) {
  const context = await chrome.newContext({ viewport: { width, height }, deviceScaleFactor: out ? 2 : 1 });
  await context.addInitScript((l) => location.protocol === 'file:' && !localStorage.getItem('night-machine-options') && localStorage.setItem('night-machine-options', JSON.stringify({ painter: 'plain', lang: l })), lang);
  if (before) await context.addInitScript(before);
  const page = await context.newPage();
  page.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /audio/i.test(m.text()))) && expect(false, `console: ${m.text()}`));
  page.on('pageerror', (e) => expect(false, `page: ${e.message}`));
  await page.goto(`file://${PAGE}${hash}`);
  await page.waitForTimeout(300);
  const music = () => page.evaluate(() => globalThis.nightMachine.music());
  const send = (command) => page.evaluate((c) => globalThis.nightMachine.send(c), command);
  /** Waits until it is so, and says after how many seconds. */
  const until = async (test, seconds) => {
    const from = Date.now();
    for (;;) {
      const m = await music();
      if (test(m)) return (Date.now() - from) / 1000;
      if (Date.now() - from > seconds * 1000) return Infinity;
      await page.waitForTimeout(40);
    }
  };
  return { page, music, send, until, context };
}
const has = (m, ...ids) => ids.every((id) => (m.layers[id] ?? 0) > 0.02);

{
  const { page, music, send, until, context } = await open(1280, 720, 'ko', '#dev&seed=8');
  expect((await music()).audio === null, 'nothing before the first click');
  await page.mouse.click(5, 5);
  expect((await until((m) => m.audio === 'running' && has(m, 'floor'), 20)) < 20, 'the title sounds after a click anywhere');
  await page.click(AT.start);
  await page.click(AT.begin);
  expect((await until((m) => m.situation === 'quiet', 5)) < 5, 'a new game begins with the quiet piece');
  expect((await until((m) => m.ready, 40)) < 40, 'all layers are made');
  await send({ type: 'debug.raid', count: 3 });
  expect((await until((m) => m.situation === 'before' || m.situation === 'raid', 5)) < 5, 'the alarm changes it');
  expect((await until((m) => has(m, 'heart', 'floor'), 3)) <= 2, 'its layers are there within two seconds');
  await page.keyboard.press('KeyL');
  await page.keyboard.press('Digit3');
  expect((await until((m) => m.situation === 'raid', 60)) < 60, 'the first shot brings the raid');
  expect((await until((m) => has(m, 'drive', 'heart', 'floor'), 3)) <= 2, 'its layers are there within two seconds');
  expect((await until((m) => m.hold > 0, 120)) < 120, 'after the last monster the music holds back');
  const still = await until((m) => m.hold === 0, 5);
  expect(still > 1.2 && still < 3.5, `for about two real seconds, at a fast speed too (${still.toFixed(1)})`);
  expect((await until((m) => m.situation === 'after' && has(m, 'warm', 'floor'), 6)) < 6, 'and comes back with the piece after the battle');
  if (out) await page.screenshot({ path: join(out, 'after.png') });

  await page.click(AT.options);
  for (const [w, h] of [[1280, 720], [838, 870]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(200);
    const cut = await page.evaluate(() => {
      const menu = document.querySelector('#menu');
      const q = menu.getBoundingClientRect();
      return { outside: q.top < 0 || q.left < 0 || q.right > innerWidth || q.bottom > innerHeight, scrolls: menu.scrollHeight > menu.clientHeight + 1 };
    });
    expect(!cut.outside, `the menu is inside ${w}x${h}${cut.scrolls ? ' (it scrolls)' : ''}`);
    if (out) await page.screenshot({ path: join(out, `menu-${w}.png`) });
  }
  await page.fill('#music', '0');
  expect((await until((m) => Object.keys(m.layers).length === 0, 20)) < 20, 'music at nothing: no layer runs');
  await page.fill('#music', '60');
  expect((await until((m) => has(m, 'floor'), 10)) < 10, 'and comes back');
  await page.click('#mute');
  expect((await until((m) => Object.keys(m.layers).length === 0, 20)) < 20, 'mute stops it too');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('night-machine-options')));
  expect(kept.music === 0.6 && kept.effects === 1 && kept.muted === true, 'the volumes are kept with the settings');
  await context.close();
}
{
  const { page, music, until, context } = await open(1280, 720, 'en', '#dev&seed=8');
  await page.click(AT.startLast);
  if (await page.isVisible(AT.freshYes)) await page.click(AT.freshYes);
  if (await page.isVisible(AT.begin)) await page.click(AT.begin);
  await until((m) => m.ready, 40);
  await page.evaluate(() => globalThis.nightMachine.hurry(12));
  const seen = [];
  const step = async () => {
    // What pauses or slows the run is waved on, as a player does.
    await page.evaluate(() => {
      if (document.querySelector('#pause')?.classList.contains('on')) document.querySelector('#pause').click();
      document.querySelector('[data-speed="12"]')?.click();
    });
    const { situation } = await music();
    if (seen.at(-1) !== situation) seen.push(situation);
    return situation;
  };
  for (let i = 0; i < 900 && (await page.evaluate(() => globalThis.nightMachine.calendar().toDark)) > 9; i++) {
    await step();
    await page.waitForTimeout(60);
  }
  await page.evaluate(() => globalThis.nightMachine.hurry(0));
  let warned = false;
  for (let i = 0; i < 1500 && (await step()) !== 'dark'; i++) {
    const { toDark } = await page.evaluate(() => globalThis.nightMachine.calendar());
    warned ||= toDark > 0 && toDark < 2 && (await music()).situation === 'before';
    await page.waitForTimeout(60);
  }
  // A machine that stands in it is lost within seconds of the game's time.
  await page.evaluate(() => document.querySelector('[data-speed="1"]').click());
  expect(warned, `the hours before the dark (${seen.join(', ')})`);
  expect(seen.at(-1) === 'dark', 'then the dark');
  await page.waitForTimeout(2300);
  const m = await music();
  expect(m.situation === 'dark' && !m.layers.wind && !m.layers.floor && has(m, 'rumble', 'engine'), `nothing from outside in it (${m.situation}: ${Object.keys(m.layers).join(', ')})`);
  await context.close();
}
// A computer without sound: none at all, one that refuses, and one whose sound never wakes.
for (const [what, before] of [
  ['no sound in the browser', () => { delete globalThis.AudioContext; }],
  ['a sound device that refuses', () => { globalThis.AudioContext = class { constructor() { throw new DOMException('no device', 'NotSupportedError'); } }; }],
  ['a sound that never wakes', () => { AudioContext.prototype.resume = () => Promise.reject(new DOMException('no device', 'InvalidStateError')); Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' }); }],
]) {
  const { page, send, context } = await open(1280, 720, 'ko', '#dev&seed=8', before);
  await page.keyboard.press('Escape');
  await page.click(AT.start);
  await page.click(AT.begin);
  await send({ type: 'debug.raid', count: 3 });
  await page.keyboard.press('KeyL');
  const from = await page.evaluate(() => globalThis.nightMachine.world().clock.tick);
  await page.waitForTimeout(3000);
  expect((await page.evaluate(() => globalThis.nightMachine.world().clock.tick)) > from, `the game runs with ${what}`);
  await context.close();
}
await chrome.close();
console.log(failed ? `${failed} wrong` : 'all right');
process.exitCode = failed ? 1 : 0;
