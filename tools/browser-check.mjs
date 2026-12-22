// Plays build 1 in a real browser with the real mouse, from the built file, and checks the screen on the way.
//   npm run build && node tools/browser-check.mjs [width=1280] [height=720] [outDir=dist/shots] [seed=8] [painter=both]
// Needs Playwright with a Chromium on the machine (not a dependency of this repository, not part of `npm run check`).
// SHOT_SCALE=2 in the environment takes the screenshots at twice the size. About eight minutes for the plain painter.
//
// `painter` is look, plain or both (one after the other). Here the look is drawn without a graphics card, a few pictures
// a second at most, so between the screenshots it draws only now and then while the game and the panels run at full
// rate. Its speed is not judged here; the "measure speed" button in the settings does that on a real machine.
//
// What it plays: the first minutes from the beginning (panels, orders, a smelter, saving, "continue"); a raid and a
// chase on the last day before the dark era; the whole dark era into the light, with a record saved and watched; and
// three lost runs: one that stood still, one out of fuel with two saves to go back to, and one without a save. Debug commands (developer mode, `#dev`) only
// set the scenes up.
//
// Exits 1 on any console error (a stuck raid is one), a request for anything but the file itself, a panel over the base,
// a refused or lost click, a word broken over two lines or running out of its button, an alarm that a long pause kills, a large raid without a
// switched-off turret, two lines about the coming dark at once, a chase of 40 monsters below 55 frames a second (small
// window; the large one is judged by the time our own code takes), a save that loads another world, is offered to a run
// it does not belong to or is lost without a question, or a saved record that does not replay to the same world.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [width, height] = [Number(process.argv[2] ?? 1280), Number(process.argv[3] ?? 720)];
const out = resolve(process.argv[4] ?? join(root, 'dist', 'shots'));
const seed = Number(process.argv[5] ?? 8);
const painter = process.argv[6] ?? 'both';
if (painter === 'both') {
  const runs = ['plain', 'look'].map((one) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), String(width), String(height), out, String(seed), one], { stdio: 'inherit' }).status);
  process.exit(runs.every((status) => status === 0) ? 0 : 1);
}
const look = painter === 'look';
/** Milliseconds between two pictures of the look, apart from screenshots. */
const RARE = look ? 1500 : 0;
/** The game stands still while a picture is drawn, and one takes a second here: everything needs longer by the clock. */
const PATIENCE = look ? 6 : 1;
mkdirSync(out, { recursive: true });

const problems = [];
const fail = (text) => {
  problems.push(text);
  console.log(`FAIL ${text}`);
};
const tag = `${painter}-${width}x${height}`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1), acceptDownloads: true });
const page = await context.newPage();
page.on('console', (m) => m.type() === 'error' && fail(`console: ${m.text()}`));
page.on('pageerror', (e) => fail(`page: ${e.message}`));
await page.addInitScript((kind) => {
  if (location.protocol === 'file:' && !localStorage.getItem('night-machine-options')) localStorage.setItem('night-machine-options', JSON.stringify({ painter: kind }));
}, painter);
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

/** Lets the look draw every picture for a while, or only now and then. */
const rare = (ms) => page.evaluate((n) => globalThis.nightMachine.rare(n), ms);
/** Waits for pictures drawn from now on. */
const fresh = async (count) => {
  const from = await page.evaluate(() => globalThis.nightMachine.pictures());
  await page.waitForFunction((n) => globalThis.nightMachine.pictures() >= n, from + count, { polling: 30, timeout: 60000 });
};
const shot = async (name) => {
  if (look) await rare(0);
  if (look) await fresh(2);
  await page.screenshot({ path: join(out, `${tag}-${name}.png`) });
  if (look) await rare(RARE);
};
const world = () => page.evaluate(() => globalThis.nightMachine.world());
const battle = async () => (await world()).state.battle;
const wait = (ms) => page.waitForTimeout(ms);
/** After a click: long enough for the panels to have looked at the state again, even while a slow picture is drawn. */
const settled = async () => {
  await wait(120);
  if (look) await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 90))));
};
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
  await settled();
};
/** The first of these deck tiles with no otter near it. */
const freeOf = async (tiles) => {
  const { deck, otters } = await battle();
  return tiles.find(([x, y]) => otters.every((o) => Math.hypot(o.x - deck.x - x - 0.5, o.y - deck.y - y - 0.5) > 1.1)) ?? tiles[0];
};
/** Clicks the middle of a button with the mouse, as a person would. */
const press = async (selector) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) return fail(`${selector} is not on screen`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.down();
  await wait(40);
  await page.mouse.up();
  await settled();
};
const expect = (ok, text) => (ok ? console.log(`ok   ${text}`) : fail(text));
const until = async (what, test, seconds) => {
  const end = Date.now() + seconds * PATIENCE * 1000;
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
      ['bar', 'crew', 'guide', 'era', 'banner', 'work', 'orders', 'drive', 'fuel', 'lever', 'info', 'say', 'replay']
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
    for (const e of document.querySelectorAll('button')) {
      const box = e.getBoundingClientRect();
      if (box.width === 0) continue;
      const inside = document.createRange();
      inside.selectNodeContents(e);
      if ([...inside.getClientRects()].some((r) => r.width > 0 && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5))) out.push(`${e.textContent} (runs out of its button)`);
    }
    return out;
  });
  expect(broken.length === 0, `${tag} ${when}: no broken words${broken.length ? ` (${broken})` : ''}`);
};

/** The note at the mouse leaves the line that says what to do readable. */
const lineFree = async (when) => {
  for (const what of ['signal', 'power', 'item.steel', 'era']) {
    const box = await page.locator(`[data-ask="${what}"]`).first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await wait(200);
    const over = await page.evaluate(() => {
      const [a, z] = ['tip', 'banner'].map((id) => document.getElementById(id).getBoundingClientRect());
      return a.width === 0 ? 'no note' : z.width > 0 && a.left < z.right && a.right > z.left && a.top < z.bottom && a.bottom > z.top ? 'covered' : '';
    });
    expect(over === '', `${tag} ${when}: the note about ${what} leaves the line free${over && ` (${over})`}`);
  }
};
/** Korean to English and back, with a look at every button in each. */
const bothLanguages = async (when) => {
  for (const name of ['English', 'Korean']) {
    await press('#options');
    await press('#language');
    await press('#options');
    await wait(150);
    await wordsWhole(`${when} in ${name}`);
    if (name === 'English') await shot(`${when.replaceAll(' ', '-')}-english`);
  }
};

/** Sets a scene up. */
const debug = (command) => page.evaluate((c) => globalThis.nightMachine.send(c), command);
const hash = () => page.evaluate(() => globalThis.nightMachine.hash());
const speed = (n) => press(`[data-speed="${n}"]`);
const text = (selector) => page.textContent(selector);
const paused = () => page.evaluate(() => document.getElementById('pause').classList.contains('on'));
/** Deck place of the first object of a kind, or the object itself. */
const find = async (def) => {
  const w = await world();
  const b = w.state.battle;
  const o = b.objects.find((x) => x.def === def);
  return o && { ...o, x: (o.tile % w.state.map.width) - b.deck.x, y: Math.floor(o.tile / w.state.map.width) - b.deck.y };
};
/** Plays on at full speed until something is so, answering every raid with the lever. */
const playOn = async (what, test, seconds) => {
  for (const end = Date.now() + seconds * PATIENCE * 1000; Date.now() < end; await wait(100)) {
    const w = await world();
    if (test(w) || w.over) return w;
    const b = w.state.battle;
    if (b.raid && !b.leverDown) await press('#lever');
    if (!b.raid && b.leverDown) await press('#lever');
    if (!(await page.locator('[data-speed="12"].on').count())) await speed(12);
  }
  fail(`timed out: ${what}`);
  return world();
};
/** A new game asks first when there is a saved one. */
const agree = async () => {
  if (!(await page.isVisible('#fresh'))) return;
  await press('#freshYes');
  await wait(200);
};
const kept = (which = '') => page.evaluate((w) => localStorage.getItem(`night-machine-save${w}`), which);
/** The names of the saves that this page finds in the browser. */
const saves = () => page.evaluate(() => (location.protocol === 'file:' ? Object.keys(localStorage).filter((k) => k.startsWith('night-machine-save')).sort().join() : ''));
const open = async (button) => {
  // This Chromium now and then shows a page of a file opened anew a storage without what was just written to it (an empty
  // page does it, too), and has it again the next time. Nothing of the game deletes a save, so that is looked up again.
  const had = await saves();
  for (let i = 0; i < 8 && (i === 0 || (await saves()) !== had); i++) {
    await wait(i * 200);
    await page.goto('about:blank');
    await page.goto(`file://${join(root, 'dist', 'night-machine.html')}#seed=${seed}&dev`);
  }
  if ((await saves()) !== had) fail(`the saves are gone (${had})`);
  if (look) await rare(RARE);
  await wait(400);
  expect((await page.evaluate(() => globalThis.nightMachine.painter())).kind === painter, `the ${painter} painter draws`);
  if (button) await press(button);
  await wait(200);
  await agree();
};

// ---------------------------------------------------------------- from the beginning
await open('');
await shot('00-title');
await wordsWhole('title');
expect(!(await page.isVisible('#goOn')), 'nothing to continue at first');
await press('#start');
await wait(1500);
await clear('first minute');
await wordsWhole('first minute');
await shot('01-first-minute');
expect((await text('#eraWhen')).startsWith('암흑기까지') && (await page.isVisible('#era')), 'the line about the dark era is there');
for (const id of ['mortar', 'drill', 'smelter', 'materialRack', 'demolish', 'repair', 'repairAll']) {
  const box = await page.locator(`#work [data-id="${id}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wait(120);
  await wordsWhole(`explanation of ${id}`);
}
expect((await text('#tip')).includes('망가진 것이 없습니다'), 'with nothing broken, repair all says so');
for (const what of ['signal', 'power', 'item.shale', 'fuel']) {
  const box = await page.locator(`[data-ask="${what}"]`).boundingBox();
  await page.mouse.move(box.x + 12, box.y + box.height / 2);
  await wait(150);
  expect(await page.isVisible('#tip'), `${what} explains itself`);
  await wordsWhole(`explanation of ${what}`);
}
await press('#era');
expect(await page.isVisible('#eraBox'), 'a click on the line opens what is missing');
await wordsWhole('dark era window');
await press('#era');

// Options, language, sound, pause, lever lock.
await press('#options');
await wordsWhole('options');
await press('#language');
await wait(200);
expect((await text('#driveName')) === 'Depart', 'the language button switches to English');
await shot('02-english');
await wordsWhole('first minute in English');
expect((await page.isVisible('#menu')) && (await paused()), 'the game waits while the options are open');
await press('#language');
await press('#mute');
await press('#mute');
await press('#options');
expect(!(await page.isVisible('#menu')) && !(await paused()), 'and goes on when they are closed');
await press('#lever');
expect(!(await battle()).leverDown, 'the lever stays locked without an alarm');
await press('#pause');
const held = (await world()).clock.tick;
await wait(300);
expect((await world()).clock.tick === held, 'pause stops the clock');

// The drill says what it does; orders given while paused count.
const drill = await find('drill');
await clickTile(drill.x, drill.y);
expect(await page.isVisible('#info'), 'a click on the drill opens its panel');
await wordsWhole('drill panel');
await press('#info [data-send*="ore"]');
expect((await find('drill')).makes === 'ore', 'the drill is set to ore, while paused');
await press('#pause');
const rack = await find('materialRack');
await clickTile(rack.x, rack.y);
await wordsWhole('rack panel');
await press('#info [data-send*="shale"]');
const { objects: racks } = await battle();
expect(racks.filter((o) => o.def === 'materialRack').every((o) => !o.accepts.includes('shale')), 'touching racks change what they take together');
await press('#info [data-send*="shale"]');
const collector = await find('collector');
await clickTile(collector.x, collector.y);
await wordsWhole('collector panel');
expect((await text('#info')).includes('달려야 일합니다'), 'the collector says why it stands still');
await press('#info [data-send*="200"]');
expect((await find('collector')).limit === 200, 'the stock limit for stone changes');
await clear('with a panel open');
await page.keyboard.press('Escape');

// A click on an otter tells about it. Only an armed one goes where it is sent.
const order = async () => (await battle()).otters[0].order;
await press('#crew .card >> nth=0');
expect((await page.locator('#crew .card.picked').count()) === 1 && (await text('#info')).includes('모리'), 'a card opens the panel of its otter');
await shot('18-otter');
await wordsWhole('otter panel');
await clickTile(5, 7);
await wait(300);
expect((await order()) === -1, 'an otter that is not armed is not sent about');
await page.keyboard.press('Escape');
await press('#crew .card >> nth=0');
await press('#info [data-send*="otter.arm"]');
await wait(200);
await wordsWhole('armed otter panel');
await clickTile(5, 7);
await until('the armed otter is on its way', (x) => x.state.battle.otters[0].order >= 0, 3);
await shot('19-armed-otter');
await press('#info [data-send*="otter.arm"]');
await page.keyboard.press('Escape');

// Things are moved from their panel: click the thing, "move", then the place.
expect((await page.locator('#work [data-id="move"]').count()) === 0, 'moving is no tool in the bar');
await clickTile(rack.x, rack.y);
await wait(150);
expect((await page.isVisible('#info [data-move]')) && (await page.isVisible('#info [data-send*="demolish.order"]')), 'the panel of a rack offers to move it and to take it down');
await shot('20-rack-panel');
await wordsWhole('rack panel with its actions');
// In a pause, so that nobody has carried it over before the plan has been looked at.
await press('#pause');
// Where no otter stands: a click on one is about the otter.
const spot = await freeOf([[2, 6], [1, 6], [2, 5], [1, 5], [4, 6]]);
await press('#info [data-move]');
await clickTile(...spot);
expect((await battle()).jobs.some((j) => j.kind === 'move' && j.from === rack.id), 'the next click is its new place');
await clickTile(...spot);
expect((await page.isVisible('#info [data-send*="job.cancel"]')) && (await text('#info')).includes('여기로 옮길 예정'), 'a click on the planned place opens its panel');
await shot('24-planned-place');
await clickTile(rack.x, rack.y);
expect((await text('#info')).includes('옮기기 취소') && !(await text('#info')).includes('여기로'), 'the old place offers to call the move off');
await wordsWhole('a planned move');
await press('#info [data-send*="job.cancel"]');
expect((await battle()).jobs.length === 0, 'and does');
await press('#info [data-move]');
await clickTile(...spot);
await clickTile(...spot, 'right');
expect((await battle()).jobs.length === 0, 'the right button calls it off');
await press('#pause');

// A smelter is planned with the mouse, built, loaded, and gives steel.
await press('#work [data-id="smelter"]');
const place = await at(6, 2);
await page.mouse.move(place.x, place.y, { steps: 5 });
await wait(200);
await shot('03-preview');
await clickTile(6, 2);
expect((await battle()).jobs.some((j) => j.def === 'smelter'), 'a smelter is planned');
await page.keyboard.press('Escape');
// A turret is carried to another wall, and the plan is cancelled.
const from = await at(8, 0);
const to = await at(8, 3);
await page.mouse.move(from.x, from.y);
await page.mouse.down();
await page.mouse.move(to.x, to.y, { steps: 8 });
await wait(150);
await page.mouse.up();
await wait(150);
expect((await battle()).jobs.some((j) => j.kind === 'move'), 'dragging a turret plans its move');
await clickTile(8, 3, 'right');
expect(!(await battle()).jobs.some((j) => j.kind === 'move'), 'the right button cancels the plan');
await press('#work [data-id="turret"]');
const wall = await at(4, 0);
await page.mouse.move(wall.x, wall.y, { steps: 5 });
await wait(250);
expect(/대기 전력 \d+ → \d+ \/ 발전기 \d+$/.test(await text('#tip')), 'placing a turret shows its standby draw');
await page.keyboard.press('Escape');
await speed(6);
await until('the smelter stands', (x) => x.state.battle.objects.some((o) => o.def === 'smelter'), 60);
const w1 = await playOn('the first steel', (x) => x.state.battle.objects.some((o) => o.def === 'smelter' && (o.work > 0 || (o.holds.steel ?? 0) > 0)), 60);
expect(!w1.over, 'the smelter works');
await wait(200);
await shot('04-smelter');

// The save slot: by button, and the same world after "continue".
await press('#pause');
await press('#options');
await press('#saveNow');
expect((await text('#say')).includes('저장했습니다') && (await kept()) !== null, 'saving says so, and the save is there');
const saved = [await hash(), (await world()).clock.tick];
await press('#pause');
await wait(500);
await open('');
expect(await page.isVisible('#goOn'), 'the title offers to continue');
await wordsWhole('title with a save');
// Another new game does not take its place without a question.
const first = await kept();
await press('#start');
expect((await page.isVisible('#fresh')) && (await page.isVisible('#intro')), 'a new game asks before it replaces the saved one');
await shot('16-ask-first');
await wordsWhole('the question before a new game');
await press('#freshNo');
expect(!(await page.isVisible('#fresh')) && (await page.isVisible('#intro')) && (await kept()) === first, 'back leaves the saved game alone');
const firstHash = page.evaluate(() => new Promise((done) => {
  // The first world after the click, before a tick has passed.
  document.getElementById('goOn').addEventListener('click', () => done([globalThis.nightMachine.hash(), globalThis.nightMachine.world().clock.tick]));
}));
await press('#goOn');
expect(JSON.stringify(await firstHash) === JSON.stringify(saved), `continue loads the same world (${saved})`);
expect((await paused()) && (await text('#say')).includes('멈춘 채로'), 'a loaded game waits, and says so');

// ---------------------------------------------------------------- one day before the dark era
await open('#startLast');
await wait(1200);
await clear('the last day');
await wordsWhole('the last day');
await shot('05-full-racks');
await debug({ type: 'debug.raid', count: 40 });
await until('the alarm', (x) => x.state.battle.raid !== null, 3);
await wait(400);
// Longer than the whole alarm: it must still go on afterwards. The picture comes after the pause: without a graphics
// card it takes longer than the alarm.
await press('#pause');
await shot('06-alarm');
await wait(300);
const before = await page.evaluate(() => globalThis.wails);
await wait(13000);
const during = await page.evaluate(() => globalThis.wails);
await press('#pause');
await wait(1500);
for (let i = 0; look && i < 20 && (await page.evaluate(() => globalThis.wails)) <= during; i++) await wait(500);
const after = await page.evaluate(() => globalThis.wails);
expect(before > 0 && during === before && after > during, `a long pause holds the alarm and does not kill it (${before}, ${during}, ${after} wails)`);
await press('#lever');
expect((await battle()).leverDown, 'the lever is down');
await wait(2500);
await clear('during a raid');
await wordsWhole('during a raid');
await until('everyone in combat gear', (x) => x.state.battle.otters.every((o) => o.outfit === 'gear'), 20);
await press('#inside');
expect((await battle()).stance === 'inside', 'everyone falls back inside');
await press('#post');
expect((await battle()).stance === 'post', 'everyone returns to the steps');
await speed(3);
await until('contact', (x) => (x.state.battle.records[0]?.contactTick ?? -1) >= 0 || x.over, 40);
await speed(1);
await wait(1500);
await shot('07-raid');
// A turret with a target but no power: the red light on the map, and the reason at the mouse. There must be one.
let off = false;
for (const end = Date.now() + 25000 * PATIENCE; Date.now() < end && !off; await wait(60)) {
  const none = (x) => Object.entries(x.state.battle.aiming).filter(([, a]) => a.onSince < 0);
  if (none(await world()).length === 0) continue;
  await press('#pause');
  const now = await world();
  const [first] = none(now);
  if (first) {
    off = true;
    const { width: w0 } = now.state.map;
    const { deck } = now.state.battle;
    const p = await at((Number(first[0]) % w0) - deck.x, Math.floor(Number(first[0]) / w0) - deck.y);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await wait(200);
    expect((await text('#tip')).includes('꺼짐'), 'a turret that is off says why');
    const all = Object.values(now.state.battle.aiming);
    expect((await text('#turretsOn')) === `${all.length - none(now).length} / ${all.length}`, 'the bar counts the turrets that are on');
    await shot('08-turret-off');
    await wordsWhole('a turret that is off');
  }
  await press('#pause');
}
expect(off, 'a raid of 40 leaves a turret without power');
let w = await playOn('the raid is over', (x) => !x.state.battle.raid, 90);
expect(!w.over && w.state.battle.records[0].clearTick >= 0, 'the raid is beaten');
await wait(200);
if ((await battle()).leverDown) {
  expect(!(await page.locator('#drive.locked').count()), 'with the raid over, depart is not locked by the lever');
  await press('#lever');
}
expect(!(await battle()).leverDown, 'the lever is up again');
// "Repair all" says what is under way instead of "something is here".
const deck = await battle();
const across = (await world()).state.map.width;
await debug({ type: 'debug.wreck', tile: (deck.deck.y + 4) * across + deck.deck.x });
await debug({ type: 'debug.wreck', tile: (deck.deck.y + 5) * across + deck.deck.x });
await wait(300);
await press('#work [data-id="repairAll"]');
await wait(200);
await press('#work [data-id="repairAll"]');
await wait(150);
expect(/이미 시켜 두었습니다|재료가 모자랍니다/.test(await text('#say')), `repair all twice gives the reason (${await text('#say')})`);
expect(/남은 수리 \d+/.test(await text('#work [data-id="repairAll"]')), 'its button counts the open repairs');
await shot('21-repair-all');
await wordsWhole('repair all');
// Repairs on order and new wrecks together, of two goods, and more than there is aboard: the widest this button gets.
await press('#pause');
for (const [x, y] of [[8, 8], [7, 8], [6, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7]]) {
  const tile = (deck.deck.y + y) * across + deck.deck.x + x;
  if (!(await world()).state.map.base[tile].wrecked) await debug({ type: 'debug.wreck', tile });
}
await wait(300);
expect(/^남은 수리 \d+\d*$/.test((await text('#work [data-id="repairAll"] em span')) ?? '') && (await page.locator('#work [data-id="repairAll"] .swatch').count()) === 2, `the button shows open repairs and two goods (${await text('#work [data-id="repairAll"]')})`);
{
  const box = await page.locator('#work [data-id="repairAll"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wait(150);
  expect(/모자란 재료: .*(돌|강철)/.test(await text('#tip')), `its note names what is missing (${await text('#tip')})`);
  await shot('25-repairs-and-wrecks');
}
await bothLanguages('repairs and wrecks');
await press('#work [data-id="repairAll"]');
await wait(200);
await wordsWhole('all repairs on order');
expect((await text('#tip')).includes('이미 시켜 두었습니다') && (await text('#tip')).includes('모자란 재료'), `with all on order it still names what is missing (${await text('#tip')})`);
await debug({ type: 'debug.goods', item: 'stone', amount: 150 });
await debug({ type: 'debug.goods', item: 'steel', amount: 100 });
await press('#pause');
if (await page.locator('#work [data-id="repairAll"]').isEnabled()) await press('#work [data-id="repairAll"]');
await playOn('repairs done or waiting', (x) => x.state.battle.jobs.length === 0, 60);

// A chase: 40 monsters behind a moving machine, at full frame rate.
await speed(1);
await press('#drive');
await until('the machine moves', (x) => x.state.battle.travel.phase === 'moving', 12);
await debug({ type: 'debug.raid', count: 40 });
await until('the alarm on the move', (x) => x.state.battle.raid !== null, 3);
const raids = (await battle()).records.length;
await speed(3);
await until('the chase has caught up', (x) => (x.state.battle.records[raids - 1]?.contactTick ?? -1) >= 0 || x.over, 60);
await speed(1);
await wait(1500);
await shot('09-chase');
if (look) await rare(0);
/** Pictures looked at: the look is slow without a graphics card. */
const many = look ? 24 : 300;
const cdp = await context.newCDPSession(page);
await cdp.send('Performance.enable');
const scripted = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ScriptDuration').value;
const scriptBefore = await scripted();
const frames = await page.evaluate(
  (many) =>
    new Promise((done) => {
      const gaps = [];
      let last = performance.now();
      const step = (now) => {
        gaps.push(now - last);
        last = now;
        if (gaps.length < many) requestAnimationFrame(step);
        else done({ fps: (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0), slow: gaps.filter((g) => g > 34).length });
      };
      requestAnimationFrame(step);
    }),
  many,
);
const own = (1000 * ((await scripted()) - scriptBefore)) / many;
const load = await page.evaluate(() => globalThis.nightMachine.painter());
if (look) await rare(RARE);
const crowd = (await battle()).monsters.length;
// This browser paints without a graphics card, so only the small window can hold the full rate; the large one must
// leave most of a frame (16.7 ms) to the painting.
const large = width * height > 1280 * 800;
if (look) {
  console.log(`     ${JSON.stringify(load)}`);
  expect(load.drawCalls <= 300 && load.triangles <= 1e6 && load.lights <= 16 && load.shadowLights <= 4 && load.bakedMB <= 256, 'the look stays inside its limits');
}
// The script time of the look is measured on a machine that also paints in software, so it is only written down.
expect(crowd > 20 && (look || (own < 8 && (large || frames.fps >= 55))), `chase with ${crowd} monsters: ${frames.fps.toFixed(1)} frames a second, ${own.toFixed(1)} ms of our own work a frame, ${frames.slow} of ${many} frames late`);
await clear('a chase');
await wordsWhole('a chase');
await press('#lever');
await until('the turrets wake', (x) => x.state.battle.travel.phase === 'anchored', 15);
expect((await battle()).leverDown, 'pulling the lever on the move anchors first');

// ---------------------------------------------------------------- the dark era, with fuel enough this time
await open('#startLast');
await debug({ type: 'debug.goods', item: 'shale', amount: 150 });
const urgent = async () => ((await page.isVisible('#banner')) ? 1 : 0);
/** Plays to the two-hour warning before the dark. */
const toWarning = async () => {
  for (const end = Date.now() + 150000 * PATIENCE; Date.now() < end && !(await urgent()); await wait(60)) {
    const { over, state: { battle: b } } = await world();
    if (over) break;
    if ((b.raid !== null) !== b.leverDown) await press('#lever');
    if (b.travel.phase === 'moving') await press('#drive');
    if (!(await page.locator('[data-speed="12"].on').count()) && !(await urgent())) await speed(12);
  }
  expect((await urgent()) > 0, 'the warning comes before the dark');
  await wait(300);
  expect((await page.locator('[data-speed="1"].on').count()) === 1, 'the warning sets normal speed');
};
await toWarning();
expect((await text('#banner')).includes('지금 출발하세요') && !(await text('#say')).includes('암흑기입니다'), 'with fuel enough one line says to leave');
await wait(500);
await shot('10-warning');
await clear('the warning');
await wordsWhole('the warning');
await lineFree('the warning');
await bothLanguages('the warning');
expect((await kept('-warning')) !== null, 'the warning makes a save of its own');
await press('#drive');
await until('the machine moves', (x) => x.state.battle.travel.phase === 'moving', 12);
await speed(12);
await until('the dark', (x) => x.state.battle.era.dark, 30);
expect(!(await paused()), 'no pause when the machine is on its way');
await speed(1);
await wait(4000);
expect((await text('#eraCredit')).includes('30초'), 'in the dark the line shows what is left for stops');
await shot('11-dark-era');
await clear('the dark era');
await wordsWhole('the dark era');
await speed(12);
await press('#drive');
const { state } = await until('the grace runs', (x) => x.state.battle.era.grace >= 0, 10);
expect((await page.locator('[data-speed="1"].on').count()) === 1, 'the grace sets normal speed');
const said = Number(/(\d+)초 안에 출발/.exec(await text('#banner'))?.[1]);
expect(said > 0 && said <= Math.ceil(state.battle.era.grace / 30) - 5, `standing still in the dark warns with the seconds left to depart (${said})`);
expect(/이번 멈춤 \d+초 · 전체 여유 \d+초/.test(await text('#eraCredit')), 'both limits show while it stands');
await shot('12-grace');
await wordsWhole('the grace');
await clear('the grace');
await press('#drive');
await until('moving again', (x) => x.state.battle.travel.phase === 'moving' && x.state.battle.era.grace < 0, 15);
w = await playOn('the light', (x) => x.state.battle.era.survived > 0, 200);
await wait(500);
expect(!w.over && (await page.isVisible('#result')), 'the first dark era ends with a result screen');
expect(await paused(), 'the game waits behind it');
await shot('13-result');
await wordsWhole('result');
const [download] = await Promise.all([page.waitForEvent('download'), press('#result [data-act="save"]')]);
const file = join(out, `${tag}-record.json`);
await download.saveAs(file);
try {
  const said = execFileSync(process.execPath, [join(root, 'dist', 'tools', 'replay.mjs'), file], { encoding: 'utf8' });
  console.log(said.trim().split('\n').slice(-3).join('\n'));
  expect(said.includes('same as recorded'), 'the saved record replays to the same world');
} catch (e) {
  fail(`replay: ${e.stdout ?? e.message}`);
}
await press('#result [data-act="goOn"]');
await wait(300);
expect(!(await page.isVisible('#result')) && !(await paused()), 'the game goes on after it');
expect((await text('#driveName')) === '정박' && (await text('#eraFuel')).endsWith('/ 50시간'), `driving in the light the line shows the ordinary goal (${await text('#eraFuel')})`);
// The record opens in the game too.
await page.setInputFiles('#file', file);
await wait(400);
await press('#nextRaid');
await wait(300);
expect(await page.isVisible('#replay'), 'a record opens for watching');
await press('#leaveReplay');
expect(await page.isVisible('#intro'), 'leaving a record goes back to the title');

// ---------------------------------------------------------------- swallowed
await press('#startLast');
await agree();
await press('#options');
await press('#saveNow');
await press('#options');
const ownSave = await kept();
const savedTick = JSON.parse(ownSave).log.endTick;
// Enough for the dark, but not for leaving two hours before it.
const fuelAboard = (await text('#goods [data-item="shale"]')) * 1;
await debug({ type: 'device.make', object: (await find('drill')).id, item: 'ore' });
await debug({ type: 'debug.goods', item: 'shale', amount: 490 - fuelAboard });
await toWarning();
expect(/지금 떠나면 연료가 모자랍니다\. \d+초 뒤에/.test(await text('#banner')) && !(await page.locator('#drive.urgent').count()), `it does not say to leave while that wastes fuel (${await text('#banner')})`);
await shot('22-wait');
await clear('the wait');
await wordsWhole('the wait');
await press('#drive');
await until('the machine drives too early', (x) => x.state.battle.travel.phase === 'moving', 12);
await wait(200);
expect((await text('#banner')).includes('정박했다가'), 'on the way too early it says to anchor again');
await shot('23-anchor-again');
await wordsWhole('anchor again');
await press('#drive');
await until('it is time', (x) => x.state.battle.travel.phase === 'anchored', 12);
for (const end = Date.now() + 40000 * PATIENCE; Date.now() < end && !(await page.locator('#drive.urgent').count()); ) await wait(100);
expect((await text('#banner')).includes('지금 출발하세요'), 'then it says to leave');
await speed(12);
await until('the automatic pause', (x) => x.state.battle.era.dark, 30);
await wait(300);
expect(await paused(), 'the dark finds the machine standing: one automatic pause');
await shot('14-automatic-pause');
await press('#pause');
await until('swallowed', (x) => x.over !== null, 25);
await wait(500);
expect((await world()).over?.reason === 'battle.lose.swallowed' && (await page.isVisible('#result')), 'a machine that stands still is swallowed, and the result says so');
await shot('15-swallowed');
await wordsWhole('swallowed');
const offers = async () => (await page.locator('#result [data-act="load"]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
expect((await offers()).join('|').match(/^암흑기 2시간 전 불러오기 8일째 22:\d\d\|마지막 저장 불러오기 8일째 07:\d\d$/) !== null, `a lost run offers both of its saves, and says from when they are (${await offers()})`);
expect((await text('#result h2')).includes('너무 오래 멈춰'), 'and why it was lost');
await press('#result [data-act="look"]');
await press('#options');
await press('#toTitle');
expect((await kept()) === ownSave, 'going to the title after a loss leaves the save alone');
await press('#goOn');
await wait(300);
expect((await world()).over === null && (await world()).clock.tick === savedTick && (await paused()), 'it loads, and waits');

// ---------------------------------------------------------------- out of fuel
await press('#pause');
await debug({ type: 'device.make', object: (await find('drill')).id, item: 'ore' });
await press('#drive');
await until('the machine drives too early', (x) => x.state.battle.travel.phase === 'moving', 12);
await wait(200);
expect((await text('#banner')).includes('정박해서 셰일을 더 캐고'), `with far too little it says to anchor and dig (${await text('#banner')})`);
await press('#era');
await wait(150);
const [, strip] = /\/ (\d+)시간/.exec(await text('#eraFuel'));
const [, aboard, needed] = /(\d+) \/ (\d+)/.exec(await text('#eraBox'));
expect(Math.ceil(needed / 10) === Number(strip) && (await text('#eraBox')).includes(`${needed - aboard}개`) && (await text('#eraBox')).includes(`셰일 ${needed}개`), `the line and its window agree (${strip} hours, ${aboard} / ${needed})`);
expect(await page.evaluate(() => document.getElementById('eraBox').getBoundingClientRect().top >= document.getElementById('banner').getBoundingClientRect().bottom), 'and the window leaves the line free');
await shot('26-anchor-and-dig');
await wordsWhole('anchor and dig');
await press('#era');
await lineFree('anchor and dig');
/** Drives at full speed whatever the lines say, and answers raids. */
const driveOn = async (what, test, seconds) => {
  for (const end = Date.now() + seconds * PATIENCE * 1000; Date.now() < end; await wait(100)) {
    const x = await world();
    if (test(x) || x.over) return x;
    const b = x.state.battle;
    if (b.raid && !b.leverDown) await press('#lever');
    else if (!b.raid && b.travel.phase === 'anchored' && (x.state.battle.objects.find((o) => o.def === 'heart').holds.shale ?? 0) > 0) await press('#drive');
    if (!(await page.locator('[data-speed="12"].on').count())) await speed(12);
  }
  fail(`timed out: ${what}`);
  return world();
};
await driveOn('the dark', (x) => x.state.battle.era.dark && x.state.battle.travel.phase === 'moving', 120);
await speed(1);
await press('#drive');
await wait(300);
await press('#options');
await press('#toTitle');
const warned = await kept('-warning');
expect((await kept()) === warned && warned !== ownSave, 'to the title while standing in the dark: the save of the warning stays, not the last seconds');
await press('#goOn');
expect((await world()).clock.tick === JSON.parse(warned).log.endTick && (await paused()), 'it loads the moment of the warning');
w = await driveOn('the fuel runs out', () => false, 200);
await wait(500);
expect(w.over?.reason === 'battle.lose.swallowed' && (await text('#result h2')).includes('연료가 떨어져'), `a loss for want of fuel says so (${await text('#result h2')})`);
expect(/^마지막 저장 불러오기 9일째 06:00\|암흑기 2시간 전 불러오기 8일째 22:\d\d$/.test((await offers()).join('|')), `the save from before the dark is still there (${await offers()})`);
await shot('27-out-of-fuel');
await wordsWhole('out of fuel');
await press('#result [data-save="warning"]');
expect((await world()).clock.tick === JSON.parse(warned).log.endTick && (await paused()) && !(await page.isVisible('#result')), 'and loads');
const lastKept = await kept();

// ---------------------------------------------------------------- lost with a save of another run
await open('#startLast');
expect((await kept()) === lastKept, 'the old save stays until the new run is saved');
await debug({ type: 'debug.raid', count: 150 });
await until('the alarm of the last raid', (x) => x.state.battle.raid !== null, 3);
for (const end = Date.now() + 90000 * PATIENCE; Date.now() < end && !(await world()).over; await wait(100)) if (!(await page.locator('[data-speed="12"].on').count())) await speed(12);
await wait(400);
expect((await world()).over?.reason === 'battle.lose.allDown' && (await page.isVisible('#result')), 'the base falls when nobody pulls the lever');
expect(!(await page.isVisible('#result [data-act="load"]')), 'a save of another run is not offered');
await shot('17-lost-without-save');
await wordsWhole('lost without a save');
await press('#result [data-act="same"]');
await agree();
expect((await world()).meta.seed === seed && (await battle()).records.length === 0, 'the same start begins again');
await press('#drive');
expect((await battle()).travel.phase === 'folding', 'the buttons act on the new run');
// ---------------------------------------------------------------- the record of the dark era once more
// Watched to its end, picture after picture, it is the same world whichever painter draws it.
await open('');
await page.setInputFiles('#file', file);
await wait(400);
const record = JSON.parse(readFileSync(file, 'utf8'));
await speed(12);
await page.evaluate(async (end) => {
  const game = globalThis.nightMachine;
  for (let i = 0; i < 20000 && (i % 20 !== 0 || game.world().clock.tick < end); i++) {
    game.film(0.1, i % 60 !== 0);
    if (i % 60 === 0) await new Promise((done) => setTimeout(done));
  }
}, record.endTick);
const watched = [await hash(), (await world()).clock.tick];
expect(watched[0] === record.endHash && watched[1] === record.endTick, `watched to its end the record gives the recorded world (${watched})`);
await browser.close();
console.log(problems.length === 0 ? `browser ${tag}: all good` : `browser ${tag}: ${problems.length} problem(s)`);
process.exit(problems.length === 0 ? 0 : 1);
