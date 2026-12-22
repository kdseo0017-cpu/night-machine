// Plays a whole battle in a real browser with the real mouse, from the built file, and checks the screen on the way.
//   node tools/browser-check.mjs [width=1280] [height=720] [outDir=dist/shots] [seed=7]
// Needs Playwright with a Chromium on the machine (not a dependency of this repository, not part of `npm run check`).
// Fails on any console error, any request that is not the file itself, a panel over the base, a refused or lost click,
// a word broken over two lines, an alarm that a long pause kills, or a saved record that does not replay to the same
// world. About five minutes: the battle runs at 3x.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [width, height] = [Number(process.argv[2] ?? 1280), Number(process.argv[3] ?? 720)];
const out = resolve(process.argv[4] ?? join(root, 'dist', 'shots'));
const seed = Number(process.argv[5] ?? 7);
mkdirSync(out, { recursive: true });

const problems = [];
const fail = (text) => {
  problems.push(text);
  console.log(`FAIL ${text}`);
};
const tag = `${width}x${height}`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1), acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => m.type() === 'error' && fail(`console: ${m.text()}`));
page.on('pageerror', (e) => fail(`page: ${e.message}`));
// Counts the wails of the alarm: the only sounds with an oscillator detuned by 9.
await page.addInitScript(() => {
  globalThis.wails = 0;
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    if (this.detune.value === 9) globalThis.wails++;
    return start.apply(this, args);
  };
});
context.on('request', (r) => !/^(file|blob|data):/.test(r.url()) && fail(`outside request: ${r.url()}`));

const shot = (name) => page.screenshot({ path: join(out, `${tag}-${name}.png`) });
const world = () => page.evaluate(() => globalThis.nightMachine.world());
const battle = async () => (await world()).state.battle;
const wait = (ms) => page.waitForTimeout(ms);
/** Middle of a deck tile on screen. */
const at = async (x, y) => {
  const b = await battle();
  return page.evaluate(([tx, ty]) => globalThis.nightMachine.screenOf(tx + 0.5, ty + 0.5), [b.deck.x + x, b.deck.y + y]);
};
const clickTile = async (x, y, button = 'left') => {
  const p = await at(x, y);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await wait(60);
  await page.mouse.click(p.x, p.y, { button });
  await wait(120);
};
/** Clicks the middle of a button with the mouse, as a person would. */
const press = async (selector) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) return fail(`${selector} is not on screen`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.down();
  await wait(40);
  await page.mouse.up();
  await wait(120);
};
const expect = (ok, text) => (ok ? console.log(`ok   ${text}`) : fail(text));
const until = async (what, test, seconds) => {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const w = await world();
    if (test(w)) return w;
    await wait(80);
  }
  fail(`timed out: ${what}`);
  return world();
};
/** No panel may cover the base at the first camera position. */
const clear = async (when) => {
  const { deck } = await battle();
  const a = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [deck.x, deck.y]);
  const z = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [deck.x + deck.size, deck.y + deck.size]);
  const covering = await page.evaluate(
    ([l, t, r, b]) =>
      ['bar', 'crew', 'work', 'orders', 'call', 'lever', 'say', 'replay']
        .filter((id) => {
          const q = document.getElementById(id).getBoundingClientRect();
          return q.width > 0 && q.height > 0 && q.left < r && q.right > l && q.top < b && q.bottom > t;
        }),
    [a.x, a.y, z.x, z.y],
  );
  expect(covering.length === 0, `${tag} ${when}: nothing covers the base${covering.length ? ` (${covering})` : ''}`);
};

/** No word on screen may run over two lines, least of all a Korean one. */
const wordsWhole = async (when) => {
  const broken = await page.evaluate(() => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (['SCRIPT', 'STYLE'].includes(n.parentElement.tagName)) continue;
      for (const m of n.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        if (new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size > 1) out.push(m[0]);
      }
    }
    // Labels that cannot break must not run out of their buttons either.
    for (const e of document.querySelectorAll('button')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push(`${e.textContent} (too wide)`);
    return out;
  });
  expect(broken.length === 0, `${tag} ${when}: no broken words${broken.length ? ` (${broken})` : ''}`);
};

await page.goto(`file://${join(root, 'dist', 'night-machine.html')}#seed=${seed}`);
await wait(400);
await shot('0-start');
await wordsWhole('start page');
await press('#start');
await clear('between raids');
await shot('1-before-lever');
await wordsWhole('between raids');
for (const id of ['mortar', 'demolish', 'repair', 'repairAll']) {
  const box = await page.locator(`#work [data-id="${id}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wait(80);
  await wordsWhole(`explanation of ${id}`);
}
await shot('1c-explanation');
expect((await page.textContent('#tip')).includes('수리할 것이 없습니다'), 'with nothing broken, repair all says so');

// The parts of the screen that are not the battle: options, language, sound, pause, lever lock.
await press('#options');
await press('#language');
expect((await page.textContent('#callRaid')).includes('Call raid'), 'the language button switches to English');
await shot('1b-english');
await press('#options');
if (!(await page.isVisible('#menu'))) await press('#options');
await press('#language');
await press('#options');
if (await page.isVisible('#menu')) await press('#options');
await press('#mute');
await press('#mute');
await press('#lever');
expect(!(await battle()).leverDown, 'the lever stays locked without an alarm');
await press('#pause');
const held = (await world()).clock.tick;
await wait(300);
expect((await world()).clock.tick === held, 'pause stops the clock');
// An order given while paused counts.
await press('#work [data-id="generator"]');
expect((await battle()).powerLevel === 1, 'an order works while paused');
// One click on "New battle" only asks.
await press('#options');
await wordsWhole('options');
await press('#restart');
expect((await battle()).powerLevel === 1, 'one click on New battle keeps the running one');
await wordsWhole('options, asking');
await press('#options');
await press('#pause');
await press('[data-speed="3"]');

/** Where new turrets go, in order; the raid's own sides get theirs first in a real game. */
const spots = [[4, 0], [8, 4], [4, 8], [0, 4], [2, 0], [8, 2], [6, 8], [0, 6]];
let used = 0;
const battlePrice = Object.fromEntries(await Promise.all(['turret', 'mortar'].map(async (id) => [id, Number(await page.textContent(`#work [data-id="${id}"] em`))])));
const taken = { wall: false, corner: false, mortar: false, off: false };

for (let raid = 0; raid < 5; raid++) {
  await wait(300);
  await press('#callRaid');
  let w = await until(`alarm ${raid + 1}`, (x) => x.state.battle.raid !== null || x.over, 5);
  if (raid === 0) {
    await shot('2-alarm');
    // Longer than the whole alarm: it must still go on afterwards.
    await press('#pause');
    await wait(300);
    const before = await page.evaluate(() => globalThis.wails);
    await wait(13000);
    const during = await page.evaluate(() => globalThis.wails);
    await press('#pause');
    await wait(1500);
    const after = await page.evaluate(() => globalThis.wails);
    expect(before > 0 && during === before && after > during, `a long pause holds the alarm and does not kill it (${before}, ${during}, ${after} wails)`);
  }
  await press('#lever');
  expect((await battle()).leverDown, `raid ${raid + 1}: the lever is down`);
  if (raid === 0) {
    await press('[data-speed="1"]');
    await wait(350);
    await shot('3-lever-changing');
    await wait(2200);
    await clear('during a raid');
    await shot('4-after-lever');
    await press('[data-speed="3"]');
  }
  if (raid === 1) {
    // Send an otter by hand, call everyone back, and to the steps again.
    await until('everyone in combat gear', (x) => x.state.battle.otters.every((o) => o.outfit === 'gear' && o.cost === 0), 15);
    const [o] = (await battle()).otters;
    const { deck } = await battle();
    await clickTile(o.x - deck.x, o.y - deck.y);
    await clickTile(1, 1);
    expect((await battle()).otters[0].order >= 0, 'a click sends the selected otter to a tile');
    await page.keyboard.press('Escape');
    await press('#inside');
    expect((await battle()).stance === 'inside', 'everyone falls back inside');
    await press('#post');
    expect((await battle()).stance === 'post', 'everyone returns to the steps');
  }
  w = await until(`contact ${raid + 1}`, (x) => (x.state.battle.records[raid]?.contactTick ?? -1) >= 0 || x.over, 40);
  if (raid === 0) await shot('5-first-contact');
  if (raid >= 2 && !taken.off) {
    // A turret with a target but no power: the red light on the map, and the reason at the mouse.
    const off = (x) => Object.entries(x.state.battle.aiming).filter(([, a]) => a.onSince < 0);
    for (const end = Date.now() + 15000; Date.now() < end && !taken.off; await wait(60)) {
      if (off(await world()).length === 0) continue;
      await press('#pause');
      const now = await world();
      const [first] = off(now);
      if (first) {
        taken.off = true;
        const { width: w0 } = now.state.map;
        const { deck } = now.state.battle;
        const p = await at((Number(first[0]) % w0) - deck.x, Math.floor(Number(first[0]) / w0) - deck.y);
        await page.mouse.move(p.x, p.y, { steps: 3 });
        await wait(150);
        expect((await page.textContent('#tip')).includes('꺼짐'), 'a turret that is off says why');
        const all = Object.values(now.state.battle.aiming);
        expect((await page.textContent('#turretsOn')) === `${all.length - off(now).length} / ${all.length}`, 'the bar counts the turrets that are on');
        await shot('11-turret-off');
        await wordsWhole('a turret that is off');
      }
      await press('#pause');
    }
  }
  if (raid === 4) {
    await until('a crowd at the walls', (x) => x.over || x.state.battle.places.reduce((n, p) => n + 1 + p.pushers.length, 0) >= 25, 20);
    await shot('10-raid5');
  }
  const walls = w.state.battle.records[raid]?.wallsWrecked ?? 0;
  w = await until(
    `raid ${raid + 1} over`,
    (x) => {
      const r = x.state.battle.records[raid];
      return x.over || !x.state.battle.raid || (!taken.wall && r.wallsWrecked > walls);
    },
    120,
  );
  if (!taken.wall && w.state.battle.raid && !w.over) {
    taken.wall = true;
    await shot('6-wall-falls');
    await wait(700);
    await shot('6b-close-fight');
    w = await until(`raid ${raid + 1} over`, (x) => x.over || !x.state.battle.raid, 120);
  }
  if (w.over) break;
  expect(w.state.battle.records[raid].clearTick >= 0, `raid ${raid + 1} beaten`);
  await wait(200);
  await press('#lever');
  expect(!(await battle()).leverDown, `raid ${raid + 1}: the lever is up again`);

  if (!taken.corner) {
    // The rubble of a corner looks like floor, but no way leads there: it must not be offered.
    const b = await battle();
    const { map } = (await world()).state;
    const last = b.deck.size - 1;
    const corner = [[0, 0], [last, 0], [0, last], [last, last]].find(([x, y]) => {
      const fallen = (cx, cy) => map.base[String((b.deck.y + cy) * map.width + b.deck.x + cx)]?.wrecked === true;
      return fallen(x, y) && !fallen(x === 0 ? 1 : last - 1, y) && !fallen(x, y === 0 ? 1 : last - 1);
    });
    if (corner) {
      taken.corner = true;
      await press('#crew button >> nth=0');
      const p = await at(...corner);
      await page.mouse.move(p.x, p.y, { steps: 4 });
      await wait(150);
      expect((await page.locator('#tip .bad').count()) === 1, 'a tile no way leads to is not offered to an otter');
      await shot('7b-unreachable');
      await page.keyboard.press('Escape');
    }
  }
  if (raid === 2) await shot('7c-racks');
  if (await page.locator('#work [data-id="repairAll"]').isEnabled()) await press('#work [data-id="repairAll"]');
  if (raid === 0) {
    // Carry a turret to another wall with the mouse, and bring it back. One under repair stays put.
    await until('repairs done', (x) => x.state.battle.jobs.length === 0, 60);
    const from = await at(8, 0);
    const to = await at(8, 3);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await wait(150);
    await shot('7-preview-move');
    await page.mouse.up();
    await wait(150);
    expect((await battle()).jobs.some((j) => j.kind === 'move'), 'dragging a turret plans its move');
    await clickTile(8, 3, 'right');
    expect(!(await battle()).jobs.some((j) => j.kind === 'move'), 'the right button cancels the plan');
  }
  for (;;) {
    const b = await battle();
    // Like the saver bot: nothing before the first mortar.
    const def = taken.mortar ? 'turret' : 'mortar';
    if (b.materials < battlePrice[def] || used >= spots.length) break;
    if (used % 2 === 1 && b.powerLevel < 3 && b.materials >= 80) {
      const level = b.powerLevel;
      await press('#work [data-id="generator"]');
      if ((await battle()).powerLevel === level) break;
      if ((await battle()).materials < 60) break;
    }
    const [x, y] = spots[used++];
    await press(`#work [data-id="${def}"]`);
    if (used === 1) {
      const p = await at(x, y);
      await page.mouse.move(p.x, p.y, { steps: 5 });
      await wait(250);
      await shot('8-preview-build');
      expect(/대기 전력 [\d.]+ → [\d.]+ \/ 발전기 [\d.]+/.test(await page.textContent('#tip')), 'placing a turret shows its standby draw');
    }
    const before = (await battle()).jobs.length;
    await clickTile(x, y);
    if ((await battle()).jobs.length <= before) console.log(`note: no ${def} at ${x},${y}`);
    else if (def === 'mortar') taken.mortar = true;
    await page.keyboard.press('Escape');
  }
  await until('work done', (x) => x.state.battle.jobs.length === 0 && x.state.battle.otters.every((o) => o.resting === 0), 100);
}

if (!taken.off) console.log('note: no turret was off for want of power');
const end = await until('the end', (x) => x.over !== null, 30);
await wait(500);
expect(await page.isVisible('#result'), `the result screen shows (${end.over?.result})`);
await shot('9-result');
await wordsWhole('result');
const [download] = await Promise.all([page.waitForEvent('download'), press('#result [data-act="save"]')]);
const file = join(out, `${tag}-record.json`);
await download.saveAs(file);
try {
  const text = execFileSync(process.execPath, [join(root, 'dist', 'tools', 'replay.mjs'), file], { encoding: 'utf8' });
  console.log(text.trim());
  expect(text.includes('same as recorded'), 'the saved record replays to the same world');
} catch (e) {
  fail(`replay: ${e.stdout ?? e.message}`);
}
// The same battle again, from the result: every button acts on the new battle.
await press('#result [data-act="same"]');
expect((await world()).meta.seed === seed && (await battle()).records.length === 0, 'the same battle starts again');
await press('#work [data-id="generator"]');
expect((await battle()).powerLevel === 1, 'work buttons act on the new battle');
await press('#crew button >> nth=0');
expect(await page.locator('#crew button.picked').count() === 1, 'otter cards act on the new battle');
await clickTile(5, 6);
await until('the otter is on its way', (x) => x.state.battle.otters[0].order >= 0 || x.state.battle.otters[0].cost > 0, 3);
await press('#callRaid');
await until('the next alarm', (x) => x.state.battle.raid !== null, 3);
// The record opens in the game too.
await page.setInputFiles('#file', file);
await wait(400);
await press('#nextRaid');
await wait(300);
expect(await page.isVisible('#replay'), 'a record opens for watching');
// The same battle once more: its buttons work on the new battle.
await press('#leaveReplay');
await press('#work [data-id="generator"]');
expect((await battle()).powerLevel === 1, 'buttons work after leaving a record');
await browser.close();
console.log(problems.length === 0 ? `browser ${tag}: all good` : `browser ${tag}: ${problems.length} problem(s)`);
process.exit(problems.length === 0 ? 0 : 1);
