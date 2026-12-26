// Plays the game in a real browser with the real mouse, from the built file, and checks the screen on the way.
//   npm run build && node tools/browser-check.mjs [width=1280] [height=720] [outDir=dist/shots] [seed=8] [painter=both] [part]
// Needs Playwright with a Chromium on the machine (not a dependency of this repository, not part of `npm run check`).
// SHOT_SCALE=2 in the environment takes the screenshots at twice the size. About ten minutes for the plain painter; the
// parts (first, day, table, dawn, hand, growth, base, gun, outside, raid, chase, fight, dark, still, lost, sizes) do not depend on each
// other and can run one by one.
//
// `painter` is look, plain or both (one after the other). Here the look is drawn without a graphics card, a few pictures
// a second at most, so between the screenshots it draws only now and then while the game and the panels run at full
// rate. Its speed is not judged here; the "measure speed" button in the settings does that on a real machine.
//
// What it plays: the first minutes from the beginning (panels, orders, a smelter, saving, "continue"); a raid and a
// chase on the last day before the dark era; the otters' day (their state, the table of work, stock targets, mushroom
// tiles, a room, the second module, the save slots); the workbench, the research bench and the refinery, from the
// first component to the mortar; digging outside (marking, waiting for those outside); the whole dark era into the light, with a record saved and watched; and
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
import { PAGE, saves } from './check/kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [width, height] = [Number(process.argv[2] ?? 1280), Number(process.argv[3] ?? 720)];
const out = resolve(process.argv[4] ?? join(root, 'dist', 'shots'));
const seed = Number(process.argv[5] ?? 8);
const painter = process.argv[6] ?? 'both';
const part = process.argv[7] ?? '';
if (painter === 'both') {
  const runs = ['plain', 'look'].map((one) => spawnSync(process.execPath, [fileURLToPath(import.meta.url), String(width), String(height), out, String(seed), one, part], { stdio: 'inherit' }).status);
  process.exit(runs.every((status) => status === 0) ? 0 : 1);
}
const plays = (name) => part === '' || part === name;
/** Some parts go on where the one before them ended; when only that part is played it begins on its own. */
const alone = (name) => part === name;
const look = painter === 'look';
/** The look's page, whole, but without its pictures (tools/check/kit.mjs): for everything that is not about how it looks. */
const blind = painter === 'blind';
/** Hours that nobody looks at fly by, and most parts begin with a base that stands: without a picture always, with one when tools/behave.mjs asks for it. */
const RUSH = blind || Boolean(process.env.CHECK_RUSH);
/** Milliseconds between two pictures of the look, apart from screenshots, each of which waits for two fresh ones. */
const RARE = look ? (RUSH ? 5000 : 1500) : 0;
/** The game stands still while a picture is drawn, and one takes a second here: everything needs longer by the clock. */
const PATIENCE = look ? 6 : blind ? 2 : 1;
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
page.on('console', (m) => (m.type() === 'error' || /INVALID_|program not valid|shader error/i.test(m.text())) && fail(`console: ${m.text()}`));
page.on('pageerror', (e) => fail(`page: ${e.message}`));
context.on('request', (r) => !/^(file|blob|data):/.test(r.url()) && fail(`outside request: ${r.url()}`));

/** Lets the look draw every picture for a while, or only now and then. */
const rare = (ms) => page.evaluate((n) => globalThis.nightMachine.rare(n), ms);
/** Waits for pictures drawn from now on. */
const fresh = async (count) => {
  const from = await page.evaluate(() => globalThis.nightMachine.pictures());
  await page.waitForFunction((n) => globalThis.nightMachine.pictures() >= n, from + count, { polling: 30, timeout: 60000 });
};
/** What is laid over the picture changes with the next one. */
const drawn = async (ms) => {
  await wait(ms);
  if (!look) return;
  await rare(0);
  await fresh(2);
  await rare(RARE);
};
const shot = async (name) => {
  if (blind) return;
  if (look) await rare(0);
  if (look) await fresh(2);
  await page.screenshot({ path: join(out, `${tag}-${name}.png`) });
  if (look) await rare(RARE);
};
/** As text: handing the world over thing by thing takes ten times as long. */
const world = async () => JSON.parse(await page.evaluate(() => JSON.stringify(globalThis.nightMachine.world())));
const battle = async () => (await world()).state.battle;
const pause = (ms) => page.waitForTimeout(ms);
/** The view glides to where it is sent: until it is there. */
const glided = () => page.waitForFunction(() => !globalThis.nightMachine.gliding());
const toMachine = async () => {
  await page.keyboard.press('c');
  await glided();
};
/** After a click or a move of the mouse: long enough for the panels to have looked at the state again, even while a slow picture is drawn. */
const settled = async (ms = 120) => {
  if (blind) return page.evaluate((n) => new Promise((done) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), n))), Math.max(90, ms - 60));
  await pause(ms);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), 90))));
};
/** The waits of a blink are there for the panels; the others are for the clock. */
const wait = (ms) => (ms >= 150 && ms <= 300 ? settled(ms) : pause(ms));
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
/** The first of these tiles near which nobody stands: a click on an otter would be for that otter. Waits a little for one. */
const nobodyOn = async (tiles) => {
  for (let i = 0; i < 60; i++) {
    const { otters, deck } = await battle();
    const free = tiles.find(([x, y]) => !otters.some((o) => Math.abs(o.x - deck.x - x) + Math.abs(o.y - deck.y - y) <= 1));
    if (free) return free;
    await wait(200);
  }
  return tiles[0];
};
/** Clicks the middle of a button with the mouse, as a person would. */
const press = async (selector) => {
  // A panel that is written anew at this very moment has no place for a blink.
  let box = null;
  for (let i = 0; i < 5 && !box; i++) box = await page.locator(selector).boundingBox();
  // At the fastest speed that can be at every try, for finding and measuring are two steps: here they are one.
  box ??= await page.evaluate((css) => {
    try {
      const r = document.querySelector(css)?.getBoundingClientRect();
      return r && r.width > 0 ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
    } catch {
      return null; // A selector that only Playwright knows.
    }
  }, selector);
  if (!box) return fail(`${selector} is not on screen`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.down();
  await wait(40);
  await page.mouse.up();
  await settled();
};
const expect = (ok, text) => (ok ? console.log(`ok   ${text}`) : fail(text));
/** The fastest speed runs ahead of the clock (kit.mjs), but only while something is waited for: what is done and read meanwhile has its own time. */
let rushes = RUSH;
const rushing = (work) => async (...given) => {
  const rush = (ms) => page.evaluate((n) => globalThis.nightMachine.hurry(n), ms);
  if (rushes) await rush(12);
  const got = await work(...given);
  if (rushes) await rush(0);
  return got;
};
const until = rushing(async (what, test, seconds) => {
  const end = Date.now() + seconds * PATIENCE * 1000;
  while (Date.now() < end) {
    const w = await world();
    if (test(w)) return w;
    await wait(RUSH ? 30 : 80);
  }
  fail(`timed out: ${what}`);
  return world();
});
/** No panel may cover the base at the first camera position. */
const clear = async (when, thing) => {
  const { deck, joined } = await battle();
  const parts = [deck, ...joined];
  const [low, high] = [(k) => Math.min(...parts.map((m) => m[k])), (k) => Math.max(...parts.map((m) => m[k])) + deck.size];
  const a = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [low('x'), low('y')]);
  const z = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [high('x'), high('y')]);
  // A card or the build window that the player opened may lie over the base; everything else must not.
  const card = await page.isVisible('#info');
  const opened = card || (await page.isVisible('#work')) || (await page.locator('.gizmo:visible').count()) > 0;
  const covering = await page.evaluate(
    ([l, t, r, b, opened]) =>
      ['#stock', '#crew', '#guide', '#time', '#banner', ...(opened ? [] : ['#work', '#info', '.gizmo']), '#tabs', '#say', '#replay', '#raidResult'].flatMap((id) =>
        [...document.querySelectorAll(id)].flatMap((e) => {
          const q = e.getBoundingClientRect();
          const [w, h] = [Math.min(q.right, r) - Math.max(q.left, l), Math.min(q.bottom, b) - Math.max(q.top, t)];
          return q.width > 0 && q.height > 0 && w > 0 && h > 0 ? [`${id} over ${Math.round(w)}x${Math.round(h)} px of ${Math.round(r - l)}x${Math.round(b - t)}`] : [];
        }),
      ),
    [a.x, a.y, z.x, z.y, opened],
  );
  // What the open card is about stays in sight, at 1280x720 and wider. `thing` = its tiles, from the corner of the deck.
  if (card && width >= 1280) {
    expect(thing !== undefined, `${tag} ${when}: the check knows what the open card is about`);
    if (thing) {
      const from = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [deck.x + thing.x, deck.y + thing.y]);
      const to = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x, y), [deck.x + thing.x + thing.w, deck.y + thing.y + thing.h]);
      const hides = await page.evaluate(([l, t, r, b]) => [...document.querySelectorAll('#info, .gizmo')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.left < r && q.right > l && q.top < b && q.bottom > t; }).map((e) => e.id || e.className), [from.x, from.y, to.x, to.y]);
      expect(hides.length === 0, `${tag} ${when}: the card does not lie over what it is about${hides.length ? ` (${hides})` : ''}`);
    }
  }
  // The goods and first steps at the left, the news at the right: nothing of either is scrolled or pushed out of the window.
  const cut = await page.evaluate(() => Math.max(...['left', 'news'].map((id) => { const q = document.getElementById(id); return Math.max(q.scrollHeight - q.clientHeight, Math.round(q.getBoundingClientRect().bottom - innerHeight)); })));
  expect(cut <= 1, `${tag} ${when}: the columns at the sides are whole${cut > 1 ? ` (${cut} px are cut off)` : ''}`);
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

/** Everything in the open panel can be read: no number or word broken, cut off, or under another, and the last line shows. */
const panelWhole = async (when, id = 'info') => {
  const bad = await page.evaluate((id) => {
    const out = [];
    const info = document.getElementById(id);
    const frame = info.getBoundingClientRect();
    if (frame.width === 0) return ['no panel'];
    if (info.scrollHeight > info.clientHeight + 1) out.push(`${info.scrollHeight - info.clientHeight} px of it are out of sight`);
    for (const list of info.querySelectorAll('.kinds')) if (list.scrollHeight > list.clientHeight + 1) out.push(`${list.scrollHeight - list.clientHeight} px of the rows of ${list.dataset.keep} are out of sight`);
    const scrolledAway = (n, q) => {
      const list = n.parentElement.closest('.kinds');
      return list !== null && (q.bottom > list.getBoundingClientRect().bottom + 1 || q.top < list.getBoundingClientRect().top - 1);
    };
    const parts = [];
    const walker = document.createTreeWalker(info, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) if (q.width > 0.5 && n.data.trim() && !scrolledAway(n, q)) parts.push({ q, n, text: n.data.trim() });
      const own = n.parentElement.getBoundingClientRect();
      for (const { q, n: of } of parts) if (of === n && (q.left < own.left - 1 || q.right > own.right + 1 || q.right > frame.right - 4 || q.left < frame.left + 4)) out.push(`"${n.data.trim()}" runs out`);
    }
    // The buttons of a number, and in the line of an order also how much there is of how much, which has two sizes of type.
    for (const row of info.querySelectorAll('.target .steps > *, .order > div > button, .order > div > em, .order > div > b, .ways > button')) {
      const boxes = [...row.childNodes].filter((c) => c.nodeName !== 'svg').flatMap((c) => { const g = document.createRange(); g.selectNodeContents(c); return [...g.getClientRects()].filter((q) => q.width > 0.5); });
      if (boxes.some((p) => boxes.some((q) => p.top >= q.bottom - 2))) out.push(`"${row.textContent}" is broken over lines`);
    }
    parts.forEach((a, i) => {
      for (const b of parts.slice(i + 1)) {
        if (a.n !== b.n && Math.min(a.q.right, b.q.right) - Math.max(a.q.left, b.q.left) > 1.5 && Math.min(a.q.bottom, b.q.bottom) - Math.max(a.q.top, b.q.top) > 5) out.push(`"${a.text}" and "${b.text}" lie over each other`);
      }
    });
    return [...new Set(out)];
  }, id);
  expect(bad.length === 0, `${tag} ${when}: the panel can be read${bad.length ? ` (${bad.join('; ')})` : ''}`);
};

/** The note at the mouse leaves the lines about the dark and about what to do readable. */
const lineFree = async (when) => {
  // The signal stands in the card of the generator, what is drawn in the card of a machine.
  for (const what of ['item.steel', 'era', 'signal', 'power']) {
    if (what === 'signal') await generator();
    if (what === 'power') {
      await closeCard();
      await openRig();
    }
    // The card may still be opening, or is written anew at this very moment.
    let box = null;
    for (const end = Date.now() + 5000; !box && Date.now() < end; await pause(20)) box = await page.locator(`[data-ask="${what}"]`).first().boundingBox({ timeout: 5000 }).catch(() => null);
    if (!box) {
      fail(`${tag} ${when}: ${what} is not on screen`);
      continue;
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await wait(200);
    const over = await page.evaluate(() => {
      const [a, ...lines] = ['tip', 'era', 'banner'].map((id) => document.getElementById(id).getBoundingClientRect());
      return a.width === 0 ? 'no note' : lines.some((z) => z.width > 0 && a.left < z.right && a.right > z.left && a.top < z.bottom && a.bottom > z.top) ? 'covered' : '';
    });
    expect(over === '', `${tag} ${when}: the note about ${what} leaves the lines free${over && ` (${over})`}`);
  }
  await closeCard();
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
const text = (selector) => page.textContent(selector);
/** Off without an end: with the button where it does that, else (in the light) by command. */
const go = async () => {
  await generator();
  if (await page.isVisible('#course')) await press('#drive');
  else await debug({ type: 'travel.steer', dx: 1, dy: 0 });
  await closeCard();
};
/** The Drive tool: the pointer to a place so many tiles away, and what it shows there; a click with `click`. */
const pointAt = async (dx, dy, click) => {
  const { x, y, w, h } = await page.evaluate(() => globalThis.nightMachine.box());
  const to = await page.evaluate(([tx, ty]) => globalThis.nightMachine.screenOf(tx + 0.5, ty + 0.5), [x + Math.floor(w / 2) + dx, y + Math.floor(h / 2) + dy]);
  await page.mouse.move(to.x, to.y, { steps: 3 });
  await wait(120);
  if (click) await page.mouse.click(to.x, to.y);
  await wait(120);
};
const paused = () => page.evaluate(() => document.getElementById('pause').classList.contains('on'));
/** Sets a speed and lets the clock run: choosing a speed alone keeps a pause. */
const speed = async (n) => {
  await press(`[data-speed="${n}"]`);
  if (await paused()) await press('#pause');
};
/** Does the clock run at full speed? */
const fast = async () => (await page.locator('[data-speed="12"].on').count()) > 0 && !(await paused());
/** Deck place of the first object of a kind, or the object itself. */
const find = async (def) => {
  const w = await world();
  const b = w.state.battle;
  const o = b.objects.find((x) => x.def === def);
  return o && { ...o, x: (o.tile % w.state.map.width) - b.deck.x, y: Math.floor(o.tile / w.state.map.width) - b.deck.y };
};
/** A rack that nobody stands on: a click there would mean the otter. `touching` = one with another rack beside it. */
const freeRack = async (touching = false) => {
  const w = await world();
  const b = w.state.battle;
  const o = b.objects.find((x) => x.def === 'materialRack' && (!touching || b.objects.some((q) => q.def === x.def && [1, w.state.map.width].includes(Math.abs(q.tile - x.tile)))) && !b.otters.some((q) => Math.abs(q.x - (x.tile % w.state.map.width)) + Math.abs(q.y - Math.floor(x.tile / w.state.map.width)) <= 1));
  return o ? { ...o, x: (o.tile % w.state.map.width) - b.deck.x, y: Math.floor(o.tile / w.state.map.width) - b.deck.y } : find('materialRack');
};
/** A tile of the core with nothing on it and nobody near. */
const freeFloor = async () => {
  const { state } = await world();
  const b = state.battle;
  const free = [[6, 6], [5, 6], [3, 6], [7, 6], [6, 7], [7, 7], [4, 6], [2, 6], [2, 7], [3, 7], [4, 7], [5, 7], [1, 6], [1, 7], [7, 2], [7, 3], [6, 1], [7, 1]].filter(([x, y]) => {
    const tile = (b.deck.y + y) * state.map.width + b.deck.x + x;
    return !b.stock[tile] && !b.crops[tile] && !b.objects.some((o) => o.tile === tile) && !b.jobs.some((j) => j.tile === tile);
  });
  // With nobody beside it either; in a full house at least with nobody on it, or below it with the head over it.
  const from = (x, y) => b.otters.map((o) => [Math.abs(o.x - b.deck.x - x), o.y - b.deck.y - y]);
  const lonely = free.find(([x, y]) => from(x, y).every(([dx, dy]) => dx + Math.abs(dy) > 1));
  const [x, y] = lonely ?? free.find(([x, y]) => from(x, y).every(([dx, dy]) => dx > 0 || dy < 0 || dy > 1)) ?? [6, 6];
  return { x, y, lonely: lonely !== undefined };
};
/** Opens the panel of a rack. An otter that stands on it is what the first click means; the next ones go below it. */
const openRack = async (touching = false) => {
  const o = await freeRack(touching);
  for (let i = 0; i < 4; i++) {
    await clickTile(o.x, o.y);
    if (await page.isVisible('#gizmos [data-move]')) break;
  }
  return o;
};
/** Marks the nearest rocks or veins that give something, without the mouse. */
const markNearest = async (item, count) => {
  const { state } = await world();
  const { deck } = state.battle;
  const far = (o) => Math.hypot(o.x - deck.x - 4, o.y - deck.y - 4);
  const tiles = (await page.evaluate(() => globalThis.nightMachine.land())).filter((o) => o.item === item).sort((p, q) => far(p) - far(q));
  await debug({ type: 'dig.mark', tiles: tiles.slice(0, count).map((o) => o.y * state.map.width + o.x), on: true });
};
/** Opens the build panel, if it is not open. */
const openBuild = async () => {
  if (!(await page.isVisible('#work'))) await press('#openBuild');
};
/** Takes a tool of the build panel in hand, from whatever drawer it is in. */
const tool = async (id) => {
  await openBuild();
  const drawer = await page.evaluate((x) => document.querySelector(`#work [data-id="${x}"]`)?.dataset.in, id);
  if (drawer && !(await page.isVisible(`#work [data-id="${id}"]`))) await press(`[data-drawer="${drawer}"]`);
  await press(`#work [data-id="${id}"]`);
};
/** Selects an otter by its portrait. A second click right after the first would go there, and a later one would let go. */
const pickOtter = async (i) => {
  await pause(400);
  const mate = `#crew .mate >> nth=${i}`;
  if (!(await page.locator(mate).evaluate((e) => e.classList.contains('picked')))) await press(mate);
};
/**
 * Opens the card of the generator, where the lever and the way to drive are. In a raid by its alarm (an armed otter
 * would be sent by a click on the deck), else with a click on the generator; an otter that stands on it is what the first
 * click means.
 */
const generator = async () => {
  // The build panel may lie over the generator.
  if (await page.isVisible('#work')) await press('#openBuild');
  // While the machine drives in the light the view stays with the ground: the key brings it back.
  if (!(await page.isVisible('#lever'))) await toMachine();
  for (let i = 0; i < 4 && !(await page.isVisible('#lever')); i++) {
    if (await page.locator('[data-chip="raid"]').count()) {
      await press('[data-chip="raid"]');
      await toMachine();
      await settled();
    } else await clickTile(4, 4);
  }
};
/** Shuts the card that is open. Never with nothing open: Esc would open the menu. */
const closeCard = async () => {
  if (await page.isVisible('#info')) await page.keyboard.press('Escape');
  await wait(150);
};
/** A press on a button of the generator's card. */
const atGenerator = async (selector) => {
  await generator();
  await press(selector);
  await closeCard();
};
/** The lever by its key, which works without the card. For the helpers that only play on. */
const keyLever = async () => {
  await page.keyboard.press('l');
  await settled();
};
/** Opens the card of the rig: a machine, whose card says what it draws. */
const openRig = async () => {
  const rig = await find('rig');
  await clickTile(rig.x + 1, rig.y);
};
/** What the card of the selected thing says, with its buttons. */
const cardText = async () => `${await text('#info')} ${(await page.isVisible('#gizmos')) ? await text('#gizmos') : ''}`;
/** In a narrow window the list of goods starts folded: food and names are hidden then. */
const unfold = async () => {
  if (await page.locator('#stock.folded').count()) await press('#stockFold');
};
/** Folds the list again where it starts folded: the screen as it is found is what may not cover the base. */
const refold = async () => {
  if (width <= 1000 && !(await page.locator('#stock.folded').count())) await press('#stockFold');
};
/** Orders so many of an item with the buttons of the open card: the line with less and more, with Shift for the large step. */
/** The number of an order: pieces still to make, or the target of the stock. */
const wanted = (target) => (target.way === 'count' ? target.count : target.amount);
const order = async (item, amount) => {
  const line = `#info .order[data-target="${item}"]`;
  if (!(await page.isVisible(line))) await press(`#info .more button[data-send*='"${item}"']`);
  for (let i = 0; i < 30; i++) {
    const is = wanted((await battle()).targets[item]);
    if (is === amount) return;
    const step = page.locator(`${line} [data-ask^="order.step"]`).nth(amount > is ? 1 : 0);
    const large = Number((await step.getAttribute('data-ask')).split(':')[1]);
    const shift = Math.abs(amount - is) >= large;
    if (shift) await page.keyboard.down('Shift');
    await press(`${line} [data-ask^="order.step"] >> nth=${amount > is ? 1 : 0}`);
    if (shift) await page.keyboard.up('Shift');
  }
};
/**
 * Full speed again, after whatever slowed the game. An alarm may come between a look at the world and the press of the
 * button, and hours would pass with the lever up, the more the busier the machine is: so the page is asked and hurried
 * on in one step, and only with no raid unanswered. `halt` = whatever else is to stop it: asked at the last moment, when
 * the panels have caught up with what slowed the game.
 */
const onward = async (halt = async () => false) => {
  const unanswered = (ms) => page.evaluate((n) => {
    const { raid, leverDown } = globalThis.nightMachine.world().state.battle;
    globalThis.nightMachine.hurry(raid && !leverDown ? 0 : n);
    return raid !== null && !leverDown;
  }, ms);
  const ms = rushes ? 12 : 0;
  if (await fast()) return void (await unanswered(ms));
  if (await unanswered(0)) return void (await keyLever());
  await settled();
  if (await halt()) return;
  await speed(12);
  if (await unanswered(ms)) await keyLever();
};
/** Plays on at full speed until something is so, answering every raid with the lever. */
const playOn = rushing(async (what, test, seconds) => {
  for (const end = Date.now() + seconds * PATIENCE * 1000; Date.now() < end; await wait(100)) {
    const w = await world();
    if (test(w)) return w;
    if (w.over) {
      const { records, otters } = w.state.battle;
      fail(`the game is lost while waiting for: ${what} (${w.over.reason}; raids ${JSON.stringify(records.map((r) => ({ day: r.day, count: r.count, kills: r.kills, lever: r.leverTick - r.alarmTick, contact: r.contactTick - r.alarmTick, downed: r.downed })))}; health ${otters.map((o) => Math.round(o.hp))})`);
      return w;
    }
    const b = w.state.battle;
    if (b.raid && !b.leverDown) await keyLever();
    if (!b.raid && b.leverDown) await keyLever();
    await onward();
  }
  fail(`timed out: ${what}`);
  return world();
});
/** A new game asks first when there is a saved one. */
const agree = async () => {
  if (!(await page.isVisible('#fresh'))) return;
  await press('#freshYes');
  await wait(200);
};
/** A new game begins on the screen on which its three otters are chosen; here the first three drawn are taken. */
const take = async () => {
  if (!(await page.isVisible('#choose'))) return;
  await press('#choose [data-act="begin"]');
  await wait(200);
};
const kept = (which = '') => page.evaluate((w) => localStorage.getItem(`night-machine-save${w}`), which);
const visit = async () => {
  await page.goto('about:blank');
  await page.goto(`file://${PAGE}#seed=${seed}&dev${blind ? '&blind' : ''}`);
};
// The painter is chosen in the options of the browser, once the page is there: written before the page's own script runs,
// it can make this Chromium open the file with a second, empty storage, and the saves seem to be gone.
await visit();
await page.evaluate((kind) => localStorage.setItem('night-machine-options', JSON.stringify({ painter: kind })), blind ? 'look' : painter);
const open = async (button) => {
  await visit();
  if (look) await rare(RARE);
  await wait(400);
  expect((await page.evaluate(() => globalThis.nightMachine.painter())).kind === (blind ? 'look' : painter), `the ${painter} painter ${blind ? 'is there and draws nothing' : 'draws'}`);
  if (button) await press(button);
  await wait(200);
  await agree();
  await take();
};

/** Goes on from the bare start to a small base: the cut closed, and in the core what one closed module has room for. */
const settle = async (played = false) => {
  if (RUSH && !played && part !== 'first') {
    // The same base, played by the rules alone (tools/scenes.ts).
    const { settled: save } = await saves(['settled']);
    await page.evaluate((text) => localStorage.setItem('night-machine-save', text), save);
    await open('#goOn');
    await page.evaluate(() => localStorage.removeItem('night-machine-save'));
    return speed(1);
  }
  const things = [
    // The door between them is raised by itself.
    ...[1, 2, 3, 5, 6, 7].map((y) => ['wall', 0, y]),
    ...[[1, 2], [2, 2], [3, 2, true]].map((p) => ['bed', ...p]),
    // The place before the stove, below it, stays free.
    ...[[7, 2], [7, 3], [2, 6]].map((p) => ['materialRack', ...p]),
    ['fuelTank', 6, 4, true],
    ['stove', 5, 2, true],
    ['freezerRack', 6, 1],
    ['turret', 8, 8],
  ];
  const { state } = await world();
  const { deck } = state.battle;
  const tile = (x, y) => (deck.y + y) * state.map.width + deck.x + x;
  // The freezer rack takes a component and the second turret a finished one, and there is no workbench yet.
  for (const item of ['component', 'turret']) await debug({ type: 'debug.goods', item, amount: 1 });
  for (const [def, x, y, turned = false] of things) await debug({ type: 'build.place', def, tile: tile(x, y), turned });
  await debug({ type: 'crop.mark', tiles: [[1, 4], [2, 4], [1, 5], [2, 5], [1, 6], [2, 7]].map((p) => tile(...p)), def: 'mushroom', more: false });
  const w = await playOn('the base stands', (x) => x.state.battle.jobs.length === 0, 90);
  expect(w.state.battle.objects.length >= 16 && Object.keys(w.state.map.mount).length === 2 && !Object.values(w.state.map.base).some((x) => x.wrecked), `a small base stands ${((w.clock.tick / 900) || 0).toFixed(1)} hours after the start`);
  await speed(1);
};

// ---------------------------------------------------------------- from the beginning
if (plays('first')) {
await open('');
await shot('00-title');
await wordsWhole('title');
expect(!(await page.isVisible('#goOn')), 'nothing to continue at first');
await press('#start');
expect(await page.isVisible('#choose'), 'a new game begins with the choice of three otters');
await take();
expect(!(await page.isVisible('#choose')), 'and goes on with the chosen ones');
// The generator is full, and there is no other shale.
const heap = (b) => Object.values(b.stock).reduce((n, x) => n + (x.shale ?? 0), 0) + b.objects.reduce((n, o) => n + (o.def === 'heart' ? 0 : (o.holds.shale ?? 0)), 0);
expect(heap(await battle()) === 0 && (await text('#goods [data-item="shale"]')) === '0', 'at first there is no shale but in the generator');
await generator();
const fillUp = '#info .fuel > button';
expect((await page.locator(fillUp).isDisabled()) && (await text(fillUp)).includes('가득'), `the button for filling up says that it is full (${await text(fillUp)})`);
await closeCard();
await wait(1500);
await clear('first minute');
await wordsWhole('first minute');
await shot('01-first-minute');
expect((await text('#eraWhen')).startsWith('암흑기까지') && (await page.isVisible('#era')), 'the line about the dark era is there');
await generator();
for (const what of ['signal', 'item.shale', 'fuel', 'power']) {
  if (what === 'power') {
    await closeCard();
    await openRig();
  }
  const box = await page.locator(`[data-ask="${what}"]`).boundingBox();
  await page.mouse.move(box.x + 12, box.y + box.height / 2);
  await settled(150);
  expect(await page.isVisible('#tip'), `${what} explains itself`);
  await wordsWhole(`explanation of ${what}`);
  if (what === 'signal') expect(!/\d/.test(await text('#tip')), `the signal shows its number and no other (${await text('#tip')})`);
}
await closeCard();
await openBuild();
for (const id of ['mortar', 'smelter', 'materialRack', 'demolish', 'rebuild', 'repair']) {
  const drawer = await page.evaluate((x) => document.querySelector(`#work [data-id="${x}"]`)?.dataset.in, id);
  if (drawer && !(await page.isVisible(`#work [data-id="${id}"]`))) await press(`[data-drawer="${drawer}"]`);
  const box = await page.locator(`#work [data-id="${id}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await settled();
  await wordsWhole(`explanation of ${id}`);
}
// Every button under the mouse has its own explanation, and an open drawer closes with Esc.
for (const id of ['rebuild', 'repair', 'demolish', 'undo', 'rebuild']) {
  const box = await page.locator(`#work [data-id="${id}"]`).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await wait(200);
  const name = await text(`#work [data-id="${id}"] span:not(.sign)`);
  expect((await text('#tip b')) === name, `the note follows the mouse to ${name} (${await text('#tip b')})`);
}
expect(await page.isVisible('#work .shelf'), 'a drawer is open');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#work')), 'Esc closes it');
await press('#era');
expect(await page.isVisible('#eraBox'), 'a click on the line opens what is missing');
await wordsWhole('dark era window');
await press('#era');

// Options, language, sound, pause, lever lock.
await generator();
await press('#options');
await wordsWhole('options');
await press('#language');
await wait(200);
expect((await text('#drive b')) === 'Drive (M)', `the language button switches to English (${await text('#drive b')})`);
await shot('02-english');
await wordsWhole('first minute in English');
expect((await page.isVisible('#menu')) && (await paused()), 'the game waits while the options are open');
await press('#language');
await press('#mute');
await press('#mute');
await press('#options');
expect(!(await page.isVisible('#menu')) && !(await paused()), 'and goes on when they are closed');
await closeCard();
await atGenerator('#lever');
expect(!(await battle()).leverDown, 'the lever stays locked without an alarm');
expect(!(await page.isVisible('#load')), 'and shows no power outside a raid');
await press('#pause');
const held = (await world()).clock.tick;
await wait(300);
expect((await world()).clock.tick === held, 'pause stops the clock');
await press('[data-speed="3"]');
await wait(200);
expect((await paused()) && (await world()).clock.tick === held && (await page.locator('[data-speed="3"].on').count()) === 1, 'choosing a speed keeps the pause');
await press('[data-speed="1"]');

// The view: a notch of the wheel around the mouse, the right button and the space bar move it, a key brings it back.
{
  const corner = () => page.evaluate(() => { const a = globalThis.nightMachine.screenOf(0, 0); const z = globalThis.nightMachine.screenOf(1, 1); return { x: a.x, y: a.y, size: z.x - a.x, high: z.y - a.y }; });
  const near = (a, b, by = 1) => Math.abs(a - b) <= by;
  const home = await corner();
  const p = await at(2, 6);
  await page.mouse.move(p.x, p.y);
  await page.mouse.wheel(0, -100);
  await wait(100);
  const closer = await corner();
  expect(near(closer.size / home.size, 1.2, 0.01) && near((await at(2, 6)).x, p.x) && near((await at(2, 6)).y, p.y), `one notch zooms by 1.2 and keeps the place under the mouse (${(closer.size / home.size).toFixed(3)})`);
  await page.mouse.wheel(0, 100);
  await wait(100);
  for (const [button, key] of [['right', ''], ['middle', ''], ['left', 'Space']]) {
    const from = await corner();
    if (key) await page.keyboard.down(key);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down({ button });
    await page.mouse.move(p.x + 60, p.y + 30, { steps: 5 });
    await page.mouse.up({ button });
    if (key) await page.keyboard.up(key);
    await wait(100);
    const to = await corner();
    expect(near(to.x - from.x, 60, 2) && near(to.y - from.y, 30, 2) && (await paused()), `dragging with ${key || `the ${button} button`} moves the view (${Math.round(to.x - from.x)}, ${Math.round(to.y - from.y)})`);
  }
  // Far beyond the edge it stops.
  await page.mouse.move(p.x, p.y);
  for (let i = 0; i < 20; i++) {
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(width - 5, height - 5, { steps: 3 });
    await page.mouse.up({ button: 'right' });
    await page.mouse.move(p.x, p.y);
  }
  const edge = await corner();
  expect(near(edge.x, 2 * edge.size, 2) && near(edge.y, 2 * edge.high, 2), 'the view stops two tiles beyond the edge of the map');
  await shot('39-edge');
  await toMachine();
  await wait(150);
  const back = await corner();
  expect(near(back.x, home.x) && near(back.y, home.y), 'a key brings it back to the machine');
}

// The rig before the hull says what it does; orders given while paused count.
const rig = await find('rig');
await clickTile(rig.x + 1, rig.y);
expect(await page.isVisible('#info'), 'a click on the rig opens its panel');
await wordsWhole('rig panel');
await press('#gizmos [data-send*="device.power"]');
expect((await find('rig')).on === false, 'the rig is turned off, while paused');
await press('#gizmos [data-send*="device.power"]');
expect((await find('rig')).on === true, 'and on again');
await press('#pause');
// With the cut closed and a small base in it the game goes on.
await settle();
await shot('43-small-base');
await wordsWhole('a small base');
let rack = await openRack();
await wordsWhole('rack panel');
expect((await page.locator('#info [data-send*="shale"]').count()) === 0, 'a rack offers no place for shale');
await press('#info .accepts [data-send*="\\"ore\\""]');
const { objects: racks } = await battle();
{
  // Two of the three touch.
  const { width } = (await world()).state.map;
  const column = racks.find((o) => o.id === rack.id).tile % width;
  expect(racks.filter((o) => o.def === 'materialRack').every((o) => o.accepts.includes('ore') === (o.tile % width !== column)), 'touching racks change what they take together');
}
await press('#info .accepts [data-send*="\\"ore\\""]');
const tank = await find('fuelTank');
await clickTile(tank.x, tank.y);
await wordsWhole('fuel tank panel');
expect((await text('#info')).includes('240'), 'the tank says how much it holds');
await clear('with a panel open', { x: tank.x, y: tank.y, w: 2, h: 1 });
await page.keyboard.press('Escape');

// A click on an otter tells about it. Only an armed one goes where it is sent.
const order = async () => (await battle()).otters[0].order;
await pickOtter(0);
// The names are drawn anew for every game.
const mates = await page.locator('#crew .mate').evaluateAll((all) => all.map((e) => [e.classList.contains('picked'), e.querySelector('b').textContent]));
const told = await text('#info');
expect(mates.length > 1 && mates.every(([picked, name], i) => picked === (i === 0) && name !== '' && told.includes(name) === picked), `a card opens the panel of its otter (${mates.map(([, name]) => name).join(', ')})`);
await shot('18-otter');
await wordsWhole('otter panel');
await clickTile(5, 7);
await wait(300);
expect((await order()) === -1, 'an otter that is not armed is not sent about');
await page.keyboard.press('Escape');
await pickOtter(0);
await press('#gizmos [data-send*="otter.arm"]');
await wait(200);
await wordsWhole('armed otter panel');
await clickTile(...(await nobodyOn([[5, 7], [4, 6], [6, 6], [6, 7]])), 'right');
await until('the armed otter is on its way', (x) => x.state.battle.otters[0].order >= 0, 3);
await shot('19-armed-otter');
await press('#gizmos [data-send*="otter.arm"]');
await page.keyboard.press('Escape');

// Two buttons held at once do not leave the view hanging on the mouse.
{
  const corner = () => page.evaluate(() => nightMachine.screenOf(nightMachine.world().state.battle.deck.x + 1.5, nightMachine.world().state.battle.deck.y + 1.5));
  const at = await corner();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.down({ button: 'right' });
  await page.mouse.up();
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(200);
  expect(!(await page.isVisible('#info')), 'two buttons at once are no click');
  await page.mouse.move(at.x + 60, at.y + 40, { steps: 4 });
  await page.waitForTimeout(200);
  const now = await corner();
  expect(Math.hypot(now.x - at.x, now.y - at.y) < 1, 'and the view does not follow the mouse afterwards');
  await page.mouse.click(at.x, at.y);
  await settled(200);
  expect(await page.isVisible('#info'), 'and the next click works');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
}

// Esc and the right button undo one step at a time: the tool, then what was opened last, then the otter.
// (The build panel and the card of an otter are never open together, so the otter is tried on its own.)
await press('#era');
await tool('wall');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.locator('#work button[data-id].on:not([data-id="rebuild"])').count()) && (await page.isVisible('#eraBox')) && (await page.isVisible('[data-id="wall"]')), 'Esc first puts the tool away');
await clickTile(4, -2, 'right');
expect(!(await page.isVisible('[data-id="wall"]')) && (await page.isVisible('#eraBox')), 'then the right button shuts the drawer, which was opened last');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#eraBox')), 'then the window before it');
await pickOtter(0);
await press('#era');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#eraBox')) && (await page.isVisible('#info')), 'with an otter selected the window goes first');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#info')), 'and last the otter');

// Things are moved from their panel: click the thing, "move", then the place.
expect((await page.locator('#work [data-id="move"]').count()) === 0, 'moving is no tool in the bar');
// Paused: a rack is moved within seconds.
await press('#pause');
rack = await openRack();
await wait(150);
expect((await page.isVisible('#gizmos [data-move]')) && (await page.isVisible('#gizmos [data-send*="demolish.order"]')), 'the panel of a rack offers to move it and to take it down');
await shot('20-rack-panel');
await wordsWhole('rack panel with its actions');
// A tile with nobody on it: a click there would be for the otter.
const free = await freeFloor();
const there = [free.x, free.y];
await press('#gizmos [data-move]');
await clickTile(...there);
expect((await battle()).jobs.some((j) => j.kind === 'move' && j.from === rack.id), 'the next click is its new place');
await clickTile(...there);
await settled(150);
{
  const opened = (await page.isVisible('#gizmos [data-send*="job.cancel"]')) && (await cardText()).includes('여기로 옮길 예정');
  const { otters, jobs, deck } = await battle();
  const about = opened ? '' : `: at ${there}, paused ${await paused()}, moves ${JSON.stringify(jobs.filter((j) => j.kind === 'move'))}, otters ${otters.map((o) => `${o.x - deck.x},${o.y - deck.y}`).join(' ')}, card "${(await page.isVisible('#info')) ? (await cardText()).slice(0, 120) : 'none'}"`;
  expect(opened, `a click on the planned place opens its panel${about}`);
}
await shot('24-planned-place');
await clickTile(rack.x, rack.y);
expect((await cardText()).includes('옮기기 취소') && !(await cardText()).includes('여기로'), 'the old place offers to call the move off');
await wordsWhole('a planned move');
await press('#gizmos [data-send*="job.cancel"]');
expect((await battle()).jobs.length === 0, 'and does');
await press('#gizmos [data-move]');
await clickTile(...there);
await clickTile(...there, 'right');
expect((await battle()).jobs.length === 0, 'the right button calls it off');
await press('#pause');

// A smelter is planned with the mouse, built, loaded, and gives steel.
await tool('smelter');
const place = await at(5, 6);
await page.keyboard.press('r');
await page.mouse.move(place.x, place.y, { steps: 5 });
await wait(200);
await shot('03-preview');
await clickTile(5, 6);
expect((await battle()).jobs.some((j) => j.def === 'smelter'), 'a smelter is planned');
await page.keyboard.press('Escape');
// Dragging a turret moves the view and nothing else; "Move" in its panel carries it to another wall, and the plan is cancelled.
const from = await at(8, 0);
await page.mouse.move(from.x, from.y);
await page.mouse.down();
await page.mouse.move(from.x - 60, from.y + 40, { steps: 8 });
await wait(150);
await page.mouse.up();
await wait(150);
const dragged = await at(8, 0);
expect(!(await battle()).jobs.some((j) => j.kind === 'move') && Math.abs(dragged.x - from.x + 60) < 2 && Math.abs(dragged.y - from.y - 40) < 2, 'dragging a turret moves the view and nothing else');
await clickTile(8, 0);
await press('#gizmos [data-move]');
await clickTile(8, 3);
expect((await battle()).jobs.some((j) => j.kind === 'move'), '"Move" and a click plan its move');
await clickTile(8, 3, 'right');
expect(!(await battle()).jobs.some((j) => j.kind === 'move'), 'the right button cancels the plan');
await tool('turret');
const wall = await at(4, 0);
await page.mouse.move(wall.x, wall.y, { steps: 5 });
await settled(250);
expect((await page.isVisible('#tip .bar')) && (await page.locator('#tip .bar i').count()) > 0 && /^[^\d]*\d+ → \d+\S*$/.test((await text('#tip')).trim()), `placing a turret shows a bar and how many can fire at once, no other words (${await text('#tip')})`);
await shot('42-power-bar');
await page.mouse.click(wall.x, wall.y);
await wait(300);
expect(!(await page.isVisible('#tip .bar')), 'the bar is gone where the turret was just placed');
const other = await at(3, 0);
await page.mouse.move(other.x, other.y, { steps: 3 });
await settled(250);
expect(await page.isVisible('#tip .bar'), 'and back on the next wall');
{
  // The module's price is that of its usual place, whatever the tool in hand hovers over.
  const price = () => text('#work [data-id="module"] em');
  const over = await price();
  await page.mouse.move((await at(8, 5)).x, (await at(8, 5)).y, { steps: 3 });
  await settled(250);
  const elsewhere = await price();
  await page.keyboard.press('Escape');
  await settled(250);
  expect(over === (await price()) && elsewhere === over, `the price of the module does not follow another tool (${over}, ${elsewhere}, ${await price()})`);
  await tool('turret');
}
await page.keyboard.press('Control+z');
await page.keyboard.press('Escape');
await markNearest('ore', 4);
await speed(6);
await until('the smelter stands', (x) => x.state.battle.objects.some((o) => o.def === 'smelter'), 60);
// More steel is aboard than its target asks for.
await debug({ type: 'target.set', item: 'steel', way: 'endless', amount: 0 });
const w1 = await playOn('the first steel', (x) => x.state.battle.objects.some((o) => o.def === 'smelter' && (o.progress > 0 || (o.holds.steel ?? 0) > 0)), 60);
expect(!w1.over, 'the smelter works');
await wait(200);
await shot('04-smelter');

// The save slot: by button, and the same world after "continue".
// In the half second before the page is left no morning may come, with a newer save of its own.
await press('#pause');
await press('#options');
// The message is gone after a few seconds, and on a busy machine two pictures of the look take as long: it is caught as it comes.
await page.evaluate(() => {
  globalThis.said = '';
  new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => (globalThis.said += n.textContent)))).observe(document.getElementById('say'), { childList: true });
});
await press('#saveNow');
expect((await page.evaluate(() => globalThis.said)).includes('저장했습니다') && (await kept()) !== null, 'saving says so, and the save is there');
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
const loaded = page.evaluate(() => new Promise((done) => {
  // The first world after the click, before a tick has passed; and what is said then, for on a slow computer the first picture outlasts the line.
  const { nightMachine: game } = globalThis;
  document.getElementById('goOn').addEventListener('click', () => done({ world: [game.hash(), game.world().clock.tick], says: document.getElementById('say').textContent }));
}));
await press('#goOn');
expect(JSON.stringify((await loaded).world) === JSON.stringify(saved), `continue loads the same world (${saved})`);
expect((await paused()) && (await loaded).says.includes('멈춘 채로'), 'a loaded game waits, and says so');
}

// ---------------------------------------------------------------- the otters' day
if (plays('day')) {
await open('#start');
// Not from the save: the list of the first steps belongs to a game that has been played from its start.
await settle(true);
// What is done stands for a few seconds more.
await page.waitForFunction(() => !document.querySelector('#guide li.done'), null, { timeout: 5000 * PATIENCE }).catch(() => {});
const steps = await page.locator('#guide li').allTextContents();
expect(steps.length > 0 && steps.length < 5 && (await page.locator('#guide li.done').count()) === 0, `the first steps that are done have left the list (${steps.length} stand)`);
await shot('29-first-steps-left');
expect(/^[45]일치$/.test(await text('#foodDays')), `the bar says how long the food lasts (${await text('#foodDays')})`);
await press('#pause');
// The sign of a material in the price of a card opens what it is and where it comes from, and leaves the card where it is.
{
  await openBuild();
  const drawer = await page.evaluate(() => document.querySelector('#work [data-id="materialRack"]').dataset.in);
  await press(`[data-drawer="${drawer}"]`);
  const sign = page.locator('#work [data-product]:visible').first();
  const item = await sign.getAttribute('data-product');
  const box = await sign.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await wait(200);
  expect((await page.isVisible('#info')) && (await page.locator('#info p').count()) > 0, `the sign of ${item} in a price opens its description (${await text('#info')})`);
  expect((await page.locator('#work button[data-id].on:not([data-id="rebuild"])').count()) === 0, 'and takes no card in hand');
  await shot('29-sign');
  await panelWhole('the description of a material');
  await page.keyboard.press('Escape');
}
await unfold();
await press('#foods [data-product="fineMeal"]');
await shot('30-food');
await wordsWhole('the food panel');
const target = async (item) => (await battle()).targets[item];
const meals = wanted(await target('fineMeal'));
await press('#info .order[data-target="fineMeal"] [data-ask^="order.step"] >> nth=1');
expect(wanted(await target('fineMeal')) === meals + 1, 'one more fine meal is wanted, while paused');
const stove = await find('stove');
await page.keyboard.press('Escape');
await clickTile(stove.x, stove.y);
// The stove has a line for what is ordered and a short one for what it could make as well.
expect((await page.locator('#info .order, #info .more').count()) === 2 && (await text('#info .order[data-target="fineMeal"] > div:nth-child(2) > b')) === `${meals + 1}`, 'the stove shows the same target');
await shot('31-stove');
await wordsWhole('the stove panel');
await panelWhole('the stove panel');
await refold();
await clear('the stove panel', { x: stove.x, y: stove.y, w: 1, h: 2 });
// Every target, small, large and without a limit, wherever it can be set, in both languages.
const places = [['stove', async () => clickTile(stove.x, stove.y)], ...['steel', 'fineMeal', 'simpleMeal', 'mushroom'].map((item) => [item, async () => unfold().then(() => press(`#stock [data-ask="item.${item}"]`))])];
const asBefore = (await battle()).targets;
for (const language of ['Korean', 'English']) {
  for (const [where, show] of places) {
    await page.keyboard.press('Escape');
    await show();
    for (const [amount, way] of [[0, 'stock'], [150, 'count'], [1000, 'stock'], [0, 'endless']]) {
      for (const item of Object.keys(asBefore)) await debug({ type: 'target.set', item, way, amount: Math.min(amount, item === 'steel' ? 1000 : 50) });
      await debug({ type: 'crop.limit', def: 'mushroom', amount: Math.min(200, amount) });
      await wait(150);
      await panelWhole(`${where}, ${way} ${amount}, in ${language}`);
      if (amount === 150) await shot(`31-target-${where}-${language}`);
    }
  }
  await press('#options');
  await press('#language');
  await press('#options');
}
for (const [item, { way, amount, count }] of Object.entries(asBefore)) await debug({ type: 'target.set', item, way, amount: way === 'count' ? count : amount });
await debug({ type: 'crop.limit', def: 'mushroom', amount: -1 });
expect((await page.locator('#foods .good:not([hidden]) svg').count()) === 4 && (await page.locator('#crew .mate .otterFace').count()) === 3, 'food and mood carry signs that need no explanation');
await page.keyboard.press('Escape');
await press('#pause');

}

// ---------------------------------------------------------------- the table of work, otters, painting tiles, a room
if (plays('table')) {
if (alone('table')) {
  await open('#start');
  await settle();
}
// The table of work stops the clock and gives it back.
await press('#openTable');
expect((await page.isVisible('#table')) && (await paused()), 'the table of work opens, and the clock waits');
await shot('32-table');
await wordsWhole('the table of work');
const marks = async () => (await battle()).otters[0].marks;
const digs = (await marks()).mining;
await press('#table tr:nth-child(2) td:nth-child(6) button');
expect((await marks()).mining !== digs, 'a click changes a mark');
await page.click('#table tr:nth-child(2) td:nth-child(6) button', { button: 'right' });
await wait(150);
expect((await marks()).mining === digs, 'the right button changes it back');
// The last row sets everybody at once.
await press('#table tr.all td:nth-child(4) button');
expect((await battle()).otters.every((o) => o.diet !== 'normal'), 'one button sets a switch for everybody');
await press('#table tr.all td:nth-child(4) button');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#table')) && !(await paused()), 'closed, the clock goes on');
// A window that opens over a paused game keeps it paused, whatever is pressed; and the table does not open over the options.
await press('#pause');
await page.keyboard.press('t');
await page.keyboard.press(' ');
await page.keyboard.press('2');
await wait(200);
expect((await page.isVisible('#table')) && (await paused()), 'neither space nor a speed starts the clock behind the table');
await page.keyboard.press('t');
await wait(150);
expect(await paused(), 'closed, the game is paused as before');
await press('#options');
await page.keyboard.press('t');
expect(!(await page.isVisible('#table')), 'no table over the options');
await page.keyboard.press(' ');
await wait(150);
expect(!(await page.isVisible('#menu')) && !(await paused()), 'space closes the options and lets the game go on');
await speed(1);

// An otter's switches.
await pickOtter(1);
await press('#gizmos [data-send*="overwork"]');
expect((await battle()).otters[1].activity === 'overwork', 'an otter is set to overwork');
expect((await text('#tip')).includes('탈진'), 'and what that costs stands under the mouse');
await shot('33-otter');
await press('#info [data-tab="state"]');
await panelWhole('the otter panel');
for (const what of ['activity', 'diet', 'shift']) {
  await page.hover(`#gizmos [data-ask^="${what}."]`);
  await wait(200);
  const over = await page.evaluate(() => {
    const [a, z] = ['tip', 'info'].map((id) => document.getElementById(id).getBoundingClientRect());
    return a.width === 0 || (a.left < z.right && a.right > z.left && a.top < z.bottom && a.bottom > z.top);
  });
  expect(!over, `${tag}: the note about ${what} covers no row of the panel`);
}
await wordsWhole('the otter panel');
await press('#info [data-tab="skills"]');
expect((await page.locator('#info .skill').count()) === 8 && (await page.isVisible('#gizmos [data-send*="otter.diet"]')), 'its other page lists eight skills, and its switches stay beside the card');
await page.hover('#info .skill >> nth=7');
await wait(200);
expect((await text('#tip')).includes('속도'), 'and the mouse over one says what it does');
await shot('33-skills');
await panelWhole('the skills of an otter');
await wordsWhole('the skills of an otter');
await press('#info [data-tab="state"]');
// The other button turns the switch back to normal.
await page.click('#gizmos [data-send*="otter.activity"]', { button: 'right' });
await settled();
await page.keyboard.press('Escape');

// Mushroom tiles are painted with the button held down.
const cropPlans = async () => (await battle()).jobs.filter((j) => j.layer === 'crop').length;
const crops = Object.keys((await battle()).crops).length;
await tool('mushroom');
const [left, right] = [await at(7, 4), await at(7, 5)];
await page.mouse.move(left.x, left.y, { steps: 3 });
await page.mouse.down();
await page.mouse.move(right.x, right.y, { steps: 8 });
await page.mouse.up();
await wait(200);
expect((await cropPlans()) === 2, 'plans for two mushroom tiles in one stroke');
await page.keyboard.press('Escape');
// The whole stroke goes with one step back; a wall is drawn the same way.
await tool('undo');
expect((await cropPlans()) === 0, 'one step back takes the whole stroke');
await tool('mushroom');
await page.mouse.move(left.x, left.y, { steps: 3 });
await page.mouse.down();
await page.mouse.move(right.x, right.y, { steps: 8 });
await page.mouse.up();
await wait(200);
await page.keyboard.press('Escape');
{
  await press('#pause');
  await tool('wall');
  const plans = (await battle()).jobs.length;
  const [from, to] = [await at(5, 6), await at(7, 6)];
  await page.mouse.move(from.x, from.y, { steps: 3 });
  await page.mouse.down();
  // In one jump, as a quick hand does it.
  await page.mouse.move(to.x, to.y);
  await page.mouse.up();
  await wait(200);
  const drawn = (await battle()).jobs.length - plans;
  expect(drawn === 3, `walls are drawn with the button held down, without gaps (${drawn} of 3)`);
  await shot('33-walls');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await wait(200);
  expect((await battle()).jobs.length === plans, 'and Ctrl+Z takes them back');
  await press('#pause');
}
await debug({ type: 'debug.goods', item: 'stone', amount: 10 });
await until('the mushroom tiles are built', ({ state: { battle: b } }) => !b.jobs.some((j) => j.layer === 'crop'), 120);
expect(Object.keys((await battle()).crops).length === crops + 2, 'an otter builds both');
// Paused, one of the tiles is far from everybody: a click on an otter would be for that otter.
await press('#pause');
await clickTile(...(await nobodyOn([[7, 5], [7, 4], [1, 4], [2, 4], [1, 5], [2, 5], [1, 6], [2, 7]])));
await wordsWhole('a mushroom tile');
await press('#gizmos [data-send*="demolish.order"]');
await wait(100);
expect((await cropPlans()) === 1, 'one is to be taken down');
// An otter beside the tile may be drawn half over it: then the game goes on for a moment.
let bare = await freeFloor();
for (let i = 0; i < 20 && !bare.lonely; i++) {
  await press('#pause');
  await wait(300);
  await press('#pause');
  bare = await freeFloor();
}
await clickTile(bare.x, bare.y);
await press('#pause');
const floorSays = await text('#info');
expect(floorSays.startsWith('✕방'), `a click on the floor tells about the room (${floorSays.slice(1, 14)})`);
await wordsWhole('a room');
await page.keyboard.press('Escape');

// Two modules are all that the generator carries: the button says what would lift that.
await openBuild();
if (!(await page.isVisible('#work [data-id="module"]'))) await press('[data-drawer="expansion"]');
{
  const most = await page.locator('#work [data-id="module"]').boundingBox();
  await page.mouse.move(most.x + most.width / 2, most.y + most.height / 2);
  await wait(200);
  expect((await text('#tip')).includes('올려야') && (await page.locator('#work [data-id="module"]').isDisabled()), `at the cap it says that the generator must be raised (${await text('#tip')})`);
  await shot('38-module-cap');
}

}

// ---------------------------------------------------------------- the saves at dawn
if (plays('dawn')) {
if (alone('dawn')) {
  await open('#start');
  await settle();
}
// Dawn after dawn, three slots in turn.
const slots = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('night-machine-dawn')).length);
await playOn('the second morning', (x) => x.clock.tick > 24 * 900 + 100, 90);
await wait(300);
expect((await slots()) >= 1, 'the game has saved itself at dawn');
await press('#options');
await press('#openLoads');
await shot('36-saves');
await wordsWhole('the saves');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#loads')), 'Esc closes the list of saves');
await press('#options');
await press('#openLoads');
await press('#loadList [data-load] >> nth=0');
await wait(300);
expect(!(await page.isVisible('#loads')) && (await paused()), 'a save opens from the list, and waits');
await press('#options');
await press('#toTitle');
await wait(300);
await press('#introLoads');
expect(await page.isVisible('#loads'), 'the title opens the list too');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#loads')) && (await page.isVisible('#intro')), 'and Esc closes it there');
}

// ---------------------------------------------------------------- orders by hand, and firing steps in one go
if (plays('hand')) {
await open('#start');
await settle();
await press('#pause');
await tool('firingStep');
{
  const [a, z] = [await at(8, 3), await at(8, 7)];
  await page.mouse.move(a.x, a.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move(a.x - 8, (a.y + z.y) / 2, { steps: 5 });
  await page.mouse.move(z.x, z.y, { steps: 5 });
  await page.mouse.up();
  await wait(200);
}
const columns = async () => { const w = await world(); return w.state.battle.jobs.filter((j) => j.def === 'firingStep').map((j) => (j.tile % w.state.map.width) - w.state.battle.deck.x); };
const laid = await columns();
expect(laid.length >= 3 && laid.every((x) => x === 7), `one drag along the wall lays a row of steps behind it (${laid.length})`);
await shot('50-steps-planned');
await page.mouse.click((await at(4, 5)).x, (await at(4, 5)).y, { button: 'right' });
await debug({ type: 'debug.goods', item: 'stone', amount: 75 });
await debug({ type: 'debug.goods', item: 'stone', amount: 75 });
await wait(200);
// One otter is told to build the last of them first.
await pickOtter(0);
const me = async () => (await battle()).otters[0];
const steps = (await battle()).jobs.filter((j) => j.def === 'firingStep');
const last = steps.at(-1);
const put = { x: 7, y: Math.floor(last.tile / (await world()).state.map.width) - (await battle()).deck.y };
await clickTile(put.x, put.y, 'right');
await wait(150);
expect((await me()).errand?.id === last.id && (await battle()).jobs.filter((j) => j.def === 'firingStep').length === steps.length, 'a right click with an otter selected orders it there, and the plan stays');
expect(await page.isVisible('#info'), 'its panel stays open');
await shot('51-order-by-hand');
// With an otter selected a right click is an order and nothing else: beside the machine too it stays selected.
await page.mouse.click((await at(4, -3)).x, (await at(4, -3)).y, { button: 'right' });
await wait(150);
expect(await page.isVisible('#info'), 'a right click beside the machine leaves the otter selected');
// A drawer still open would close first; one Esc more with nothing left would open the menu.
if (await page.isVisible('#work')) await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#info')), 'and Esc lets go of it');
// A left click on a machine means the machine alone, whoever was selected; a right click sends the otter to it.
await debug({ type: 'debug.goods', item: 'mushroom', amount: 5 });
// No target is set when a game begins, and without one there is nothing to cook.
await debug({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 5 });
await wait(150);
const stove = await find('stove');
// A stove cooks nothing until it is asked to.
await debug({ type: 'target.set', item: 'simpleMeal', way: 'stock', amount: 50 });
await wait(150);
await pickOtter(1);
await clickTile(stove.x, stove.y);
await wait(150);
expect((await page.locator('#crew .mate.picked').count()) === 0 && (await page.locator('#gizmos [data-send*="otter.do"]').count()) === 0, 'a left click on the stove lets go of the otter, and its window is about the stove alone');
await wordsWhole('the window of the stove');
await panelWhole('the window of the stove');
await shot('52-stove-after-an-otter');
await bothLanguages('window of the stove');
await page.keyboard.press('Escape');
await pickOtter(1);
await page.mouse.click((await at(stove.x, stove.y)).x, (await at(stove.x, stove.y)).y, { button: 'right' });
await wait(150);
expect((await battle()).otters[1].errand?.id === stove.id, 'a right click on it sends the otter there');
await page.keyboard.press('Escape');
await press('#pause');
await playOn('the otter has built its step', (x) => !x.state.battle.jobs.some((j) => j.id === last.id), 60);
await playOn('all steps stand', (x) => !x.state.battle.jobs.some((j) => j.def === 'firingStep'), 90);
await wait(300);
await shot('53-steps-in-a-row');
}

// ---------------------------------------------------------------- workbench, research, refinery, mortar
if (plays('growth')) {
await open('#start');
await settle();
// Four days pass here, on a slow machine with the lever a little late: two turrets are not enough for the raids.
// Five to build, with those that lie aboard already: the one planned later has to wait for the workbench.
{
  const b = await battle();
  const lying = [...Object.values(b.stock), ...b.objects.map((o) => o.holds)].reduce((n, x) => n + (x.turret ?? 0), 0);
  if (lying < 5) await debug({ type: 'debug.goods', item: 'turret', amount: 5 - lying });
}
await debug({ type: 'debug.goods', item: 'steel', amount: 160 });
// Nobody orders rounds in this part, and those of the start last for a raid or two.
await debug({ type: 'debug.goods', item: 'steelRound', amount: 1200 });
{
  const { state } = await world();
  const { deck } = state.battle;
  for (const [x, y] of [[0, 0], [0, 8], [8, 5], [2, 0], [2, 8]]) await debug({ type: 'build.place', def: 'turret', tile: (deck.y + y) * state.map.width + deck.x + x, turned: false });
}
await until('five turrets are planned', (w) => w.state.battle.jobs.length > 0, 20);
await playOn('more turrets', (w) => w.state.battle.jobs.length === 0, 400);
await speed(1);
const status = async (name) => (await text('#info')).includes(name);
/** Puts one down with the mouse: the tool, and a click on the deck. */
const put = async (def, x, y, turns = 0) => {
  const before = (await battle()).jobs.length;
  await tool(def);
  for (let i = 0; i < turns; i++) await page.keyboard.press('r');
  const p = await at(x, y);
  await page.mouse.move(p.x, p.y, { steps: 3 });
  await wait(150);
  const said = await text('#tip');
  await clickTile(x, y);
  await clickTile(x, y, 'right');
  expect((await battle()).jobs.length > before, `a click plans ${def} (${said})`);
};
const has = (def) => (w) => w.state.battle.objects.some((o) => o.def === def);
const aboard = (b, item) => [...Object.values(b.stock), ...b.objects.map((o) => o.holds)].reduce((n, x) => n + (x[item] ?? 0), 0);
await tool('smelter');
await shot('g0-drawer');
await wordsWhole('the drawer of work');
expect(await page.locator('#work [data-id="refinery"]').evaluate((e) => e.classList.contains('shut')), 'the refinery is locked before its research');
await clickTile(6, 6, 'right');
const turrets = (w) => Object.values(w.state.map.mount).filter((m) => m.def === 'turret').length;
const stood = turrets(await world());
// A turret is marked on the wall before there is a workbench; it is made and mounted as soon as there is one.
await put('turret', 6, 0);
await clickTile(6, 0);
expect(await status('작업대가 있어야 합니다'), `the plan says what it needs (${await text('#info')})`);
await wordsWhole('a turret planned without a workbench');
await shot('g0-turret-without-bench');
await page.keyboard.press('Escape');
// Its front would be in the wall: R turns it a quarter at a time, and after two it looks inside.
{
  await tool('workbench');
  const p = await at(5, 7);
  const said = [];
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(p.x + i, p.y, { steps: 2 });
    await wait(150);
    said.push(await text('#tip'));
    if (i === 0) await shot('g0-front-in-the-wall');
    if (i === 2) await shot('g0-front-free');
    await page.keyboard.press('r');
  }
  expect(said[0].includes('기계 앞은 비워 두어야 합니다') && !said[2].includes('기계 앞은'), `a machine needs the place before it free (${said.join(' | ')})`);
  await wordsWhole('a machine in hand');
  await clickTile(5, 7, 'right');
}
await put('workbench', 5, 7, 2);
await playOn('the workbench stands', has('workbench'), 400);
const mounted = (w) => w.state.battle.jobs.every((j) => j.def !== 'turret');
await playOn('a turret is begun', (w) => mounted(w) || w.state.battle.objects.some((o) => o.def === 'workbench' && o.progress > 0), 400);
await speed(1);
await clickTile(5, 7);
await panelWhole('a turret in the making');
await wordsWhole('a turret in the making');
await shot('g0-turret-in-the-making');
await clickTile(6, 0);
await shot('g0-turret-waits');
await wordsWhole('a turret that waits for the workbench');
await page.keyboard.press('Escape');
const up = await playOn('the turret is mounted', mounted, 400);
expect(turrets(up) === stood + 1, `the turret from the workbench stands on the wall (${stood} -> ${turrets(up)})`);
const bench = await find('workbench');
await clickTile(bench.x, bench.y);
expect((await battle()).targets.component.count === 0 && (await status('쉬는 중')), `nothing is made but for plans until the player asks for it (${await text('#info')})`);
await wordsWhole('the workbench at rest');
await shot('g1-workbench-at-rest');
// Components are counted one by one: up to six, down and back. Paused, or one that is finished meanwhile is ticked off the order.
await press('#pause');
for (const amount of [5, 6, 1, 6]) {
  await order('component', amount);
  expect((await battle()).targets.component.count === amount, `${amount} components can be ordered`);
}
await press('#pause');
// The three ways stand side by side, and the number comes along. It stays with six aboard: the refinery takes some.
for (const [way, number] of [['stock', 6], ['endless', 6], ['count', 6], ['stock', 6]]) {
  await press(`#info .order[data-target="component"] .ways button >> nth=${['count', 'stock', 'endless'].indexOf(way)}`);
  const order = (await battle()).targets.component;
  expect(order.way === way && (way === 'count' ? order.count : order.amount) === number, `components can be ordered by ${way}`);
}
await speed(1);
const parts = (await battle()).made.component ?? 0;
await playOn('the first component', (w) => (w.state.battle.made.component ?? 0) > parts, 400);
await speed(1);
await panelWhole('the workbench');
await wordsWhole('the workbench');
await shot('g1-workbench');
// The combat rack has no front: the places along both its long sides are shown.
const gear = await find('gearRack');
await clickTile(gear.x + 1, gear.y);
await shot('g1-combat-rack');
await clickTile(bench.x, bench.y);
expect((await page.locator('#info .order > p, #info .order + p, #info .target p').count()) === 0, 'no line explains the target');
await put('researchBench', 3, 6);
await playOn('the research bench stands', has('researchBench'), 400);
await speed(1);
const desk = await find('researchBench');
await clickTile(...(await nobodyOn([[desk.x, desk.y], [desk.x + 1, desk.y]])));
expect(await status('쉬는 중'), `the bench says that it rests (${(await text('#info')).slice(0, 80)})`);
await panelWhole('the research bench');
await wordsWhole('the research bench');
await shot('g2-research-bench');
/** The projects have a window of their own, opened from the card of the bench. It stops the clock. */
const projects = async () => {
  if (await page.isVisible('#table .projects')) return;
  if (!(await page.isVisible('#info [data-window="research"]'))) await clickTile(desk.x, desk.y);
  await press('#info [data-window="research"]');
};
const shutProjects = async () => {
  if (await page.isVisible('#table')) await page.keyboard.press('Escape');
  await wait(150);
};
// The first row now, the second after it.
await projects();
await panelWhole('the projects', 'table');
await wordsWhole('the projects');
const work = (id) => `#table .project button[data-send*='"research.choose"'][data-send*='"${id}"']`;
const lineUp = (id) => `#table .project button[data-send*='"research.line"'][data-send*='"${id}"']`;
await press(work('refinery'));
await press(lineUp('mortar'));
const line = (await battle()).research.line;
expect(line.join() === 'refinery,mortar', `clicks choose one project and line the other up (${line})`);
await shutProjects();
await playOn('research has begun', (w) => (w.state.battle.research.progress.refinery ?? 0) > 3_000_000, 400);
await speed(1);
await projects();
await panelWhole('research under way', 'table');
await shot('g3-researching');
// Out of the line again, so that nothing is chosen when the first is done.
await press(lineUp('mortar'));
await shutProjects();
const w1 = await playOn('the refinery is researched', (w) => w.state.battle.research.done.includes('refinery'), 400);
await speed(1);
expect(w1.state.battle.research.line.length === 0, 'nothing is chosen');
await clickTile(6, 6, 'right');
await wait(300);
const choose = page.getByText('다음 연구를 고르세요');
expect((await choose.count()) === 1, 'the notice asks for the next project, once');
await shot('g4-found');
await wordsWhole('a project done');
await choose.click();
await wait(300);
expect(await page.isVisible('#info [data-window="research"]'), 'the notice leads to the bench');
await projects();
await press(work('mortar'));
await wait(300);
expect((await battle()).research.line.join() === 'mortar' && (await choose.count()) === 0, 'the notice goes when a project is chosen');
await shutProjects();
await debug({ type: 'debug.goods', item: 'steel', amount: 80 });
await debug({ type: 'debug.goods', item: 'shale', amount: 90 });
await put('refinery', -4, 5);
await playOn('the refinery stands', has('refinery'), 400);
await playOn('refined fuel', (w) => (w.state.battle.made.chemfuel ?? 0) >= 12, 400);
await speed(1);
const works = await find('refinery');
await clickTile(works.x, works.y);
await panelWhole('the refinery');
await wordsWhole('the refinery');
await shot('g5-refinery');

await playOn('the mortar is researched', (w) => w.state.battle.research.done.includes('mortar'), 400);
await playOn('components for a mortar', (w) => aboard(w.state.battle, 'component') >= 6, 400);
await speed(1);
await clickTile(desk.x, desk.y);
await panelWhole('everything found');
await shot('g6-all-found');
await debug({ type: 'debug.goods', item: 'steel', amount: 80 });
await put('mortar', 4, 0);
await playOn('the mortar stands', (w) => Object.values(w.state.map.mount).some((m) => m.def === 'mortar'), 400);
await speed(1);
const before = await battle();
expect(aboard(before, 'chemfuel') > 0 && aboard(before, 'shale') > 0, `both kinds are aboard (${aboard(before, 'shale')} and ${aboard(before, 'chemfuel')})`);
// A generator of tier 1 takes raw fuel only: it drives on that, and the refined fuel stays in the racks. Enough for the way.
await debug({ type: 'debug.goods', item: 'shale', amount: 200 });
const refined = aboard(before, 'chemfuel');
await playOn('no raid any more', (w) => !w.state.battle.raid && !w.state.battle.leverDown, 100);
await go();
await until('the machine sets off', (w) => w.state.battle.travel.leaving || w.state.battle.travel.phase !== 'anchored', 12);
const hourTicks = 30 * (await page.evaluate(() => globalThis.nightMachine.calendar())).time.hourSeconds;
const under = await until('it drives', (w) => w.state.battle.travel.phase === 'moving', 30);
await speed(12);
const later = await until('some hours of driving', (w) => w.over || w.clock.tick > under.clock.tick + 3 * hourTicks, 60);
await speed(1);
const { holds } = later.state.battle.objects.find((o) => o.def === 'heart');
expect((holds.shale ?? 0) > 0 && !holds.chemfuel && aboard(later.state.battle, 'chemfuel') >= refined, `a generator of tier 1 takes raw fuel only (${JSON.stringify(holds)}, ${aboard(later.state.battle, 'chemfuel')} refined aboard)`);
expect(!later.over && later.state.battle.travel.phase === 'moving', 'it drives on');
await generator();
await panelWhole('the generator with refined fuel aboard');
await shot('g7-raw-only');
await bothLanguages('raw fuel only');
}

// ---------------------------------------------------------------- a base that grows: the generator, modules, rigs
if (plays('base')) {
await open('#start');
await settle();
await press('#pause');
const upgrade = '#info [data-send*="generator.upgrade"]';
await generator();
expect(await page.locator(upgrade).isDisabled(), 'the generator cannot be upgraded before the project is done');
await panelWhole('the generator at its first tier');
await shot('b1-generator');
// The project takes days: it is written into the save as done.
await press('#options');
await press('#saveNow');
await page.evaluate(() => {
  const slot = JSON.parse(localStorage.getItem('night-machine-save'));
  const world = JSON.parse(slot.world);
  world.world.state.battle.research.done.push('generator2');
  slot.world = JSON.stringify(world);
  localStorage.setItem('night-machine-save', JSON.stringify(slot));
});
await open('#goOn');
await generator();
await wordsWhole('the generator may be upgraded');
await press(upgrade);
expect((await battle()).jobs.some((j) => j.kind === 'upgrade') && !(await page.isVisible(upgrade)), 'the upgrade is ordered, once');
await shot('b2-upgrade-planned');
await wordsWhole('the upgrade is planned');
await tool('undo');
expect(!(await battle()).jobs.some((j) => j.kind === 'upgrade'), 'and can be undone');
if (!(await page.isVisible(upgrade))) await generator();
await press(upgrade);
for (const [item, amount] of [['component', 24], ['steel', 75], ['steel', 75], ['steel', 75], ...Array(8).fill(['stone', 75])]) await debug({ type: 'debug.goods', item, amount });
await playOn('the generator is upgraded', (x) => x.state.battle.tier === 2, 240);
await speed(1);
await generator();
const gives = await text('#info .shares.home .state span');
const { output } = await page.evaluate(() => globalThis.nightMachine.calendar());
expect(gives === `전체 ${output}kW`, `the card of the generator shows what it gives now (${gives})`);
// Tier 2 burns both fuels, and the card has the choice which one first.
await debug({ type: 'debug.goods', item: 'chemfuel', amount: 60 });
expect((await battle()).fuel.choice === 'refinedFirst', 'refined fuel burns first unless the player says otherwise');
await press('#info [data-ask="fuelChoice"]:not(.on)');
expect((await battle()).fuel.choice === 'rawOnly', 'a click chooses raw fuel only');
await press('#info [data-ask="fuelChoice"]:not(.on)');
expect((await battle()).fuel.choice === 'refinedFirst', 'and another refined fuel first again');
const heart = (w) => w.state.battle.objects.find((o) => o.def === 'heart').holds;
const mixed = await playOn('the generator holds both kinds', (w) => (heart(w).chemfuel ?? 0) > 0 && (heart(w).shale ?? 0) > 0, 150);
await speed(1);
expect(!mixed.over && mixed.state.battle.fuel.running, `a generator of tier 2 runs on both kinds (${JSON.stringify(heart(mixed))})`);
await generator();
await panelWhole('the generator with both kinds');
await shot('b2-mixed-fuel');
await bothLanguages('mixed fuel');

// Another module: preview, plan, deck.
await page.keyboard.press('Escape');
await tool('module');
// In a narrow window that place lies outside the picture: the view goes there first.
if ((await at(14, 4)).x > page.viewportSize().width) await page.evaluate(() => globalThis.nightMachine.look(24, 8, 4));
await settled();
const beside = await at(12, 4);
await page.mouse.move(beside.x, beside.y, { steps: 5 });
await wait(200);
expect(/\d+ → \d+시간/.test(await text('#tip')), 'the module says what it costs in fuel');
await shot('34-module');
await wordsWhole('placing the module');
const { deck: old } = await battle();
expect(!(await page.locator('#tip .bad:visible').count()), `the place at the right is free (${await text('#tip')})`);
await page.mouse.click(beside.x, beside.y);
await wait(200);
expect((await battle()).jobs.some((j) => j.layer === 'deck'), 'the module is planned');
await page.keyboard.press('Escape');
const joined = await playOn('the module is joined', (x) => x.state.battle.joined.length === 2, 240);
expect(joined.state.battle.joined[1].closed && !joined.state.battle.joined[0].closed, 'it comes with its walls; the cargo deck is as open as before');
expect(joined.state.battle.joined[1].x === old.x + old.size, 'it stands where the mouse was');
await wait(500);
expect((await text('#news')).includes('모듈'), 'a note tells about it');
await speed(1);
await shot('35-joined');
await wordsWhole('the joined module');

// The rig of the start has gone on to the new module, so the core has room for another: in hand it keeps to the hull.
await press('#pause');
for (const item of ['steel', 'component', 'stone', 'stone']) await debug({ type: 'debug.goods', item, amount: 75 });
await tool('rig');
const within = await at(5, 7);
await page.mouse.move(within.x, within.y, { steps: 5 });
await wait(200);
expect(await page.locator('#tip .bad:visible').count(), 'and inside it may not stand');
const hangs = await at(4, -1);
await page.mouse.move(hangs.x, hangs.y, { steps: 5 });
await wait(200);
// The words of the last refusal stay in the note while it is hidden.
expect(!(await page.locator('#tip .bad:visible').count()), `a rig may hang on the core (${await text('#tip')})`);
await shot('b3-rig-in-hand');
await wordsWhole('the prices of machines, a rig in hand');
await page.mouse.click(hangs.x, hangs.y);
await wait(150);
expect((await battle()).jobs.some((j) => j.def === 'rig'), 'the rig is planned');
await page.keyboard.press('Escape');
await playOn('the second rig works', (x) => x.state.battle.objects.filter((o) => o.def === 'rig').length === 2, 120);
await speed(1);
await clickTile(4, -1);
await panelWhole('a rig');
await shot('b4-rigs');

// The ways to shale and iron: signs only while Drive is in hand, and under nothing. Near the machine neither is in view, as good as always.
await page.keyboard.press('Escape');
const wayOf = (id = 'toField') => page.evaluate((id) => {
  const e = document.getElementById(id);
  const r = e.getBoundingClientRect();
  const over = [...document.querySelectorAll('#left > *, #top > *, #news > *, #corner > *, #tabs, #gizmos > *, #replay, #hud > .panel')].filter((x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; });
  return { shown: !e.hidden, text: e.textContent.trim(), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, over: over.map((x) => x.id || x.className), x: r.left, y: r.top };
}, id);
await page.evaluate(() => globalThis.nightMachine.look(11, 4, 4));
await drawn(200);
expect(!(await wayOf()).shown, 'nothing points at shale while the hand is empty');
await page.keyboard.press('m');
await drawn(300);
const way = await wayOf();
expect(way.shown && way.inside && way.over.length === 0 && way.text === '', `with Drive in hand a sign without words points at the next field, clear of every panel (${JSON.stringify(way)})`);
// And one at the next great lode, beside it where both lie the same way.
const iron = await wayOf('toLode');
expect(iron.shown && iron.inside && iron.over.length === 0 && iron.text === '' && Math.max(Math.abs(iron.x - way.x), Math.abs(iron.y - way.y)) >= 50, `and another at the next great lode (${JSON.stringify(iron)})`);
await shot('b5-way-to-shale');
await page.keyboard.press('Escape');
await drawn(200);
expect(!(await wayOf()).shown && !(await wayOf('toLode')).shown, 'and both are gone when Drive is put away');
}

// ---------------------------------------------------------------- digging outside
if (plays('outside')) {
await open('#start');
await settle();
await press('#pause');
const marks = async () => Object.keys((await battle()).land.marked).length;
await page.mouse.move(width / 2, height / 2);
for (let i = 0; i < 4; i++) {
  await page.mouse.wheel(0, 100);
  await wait(60);
}
// The view a little up, so that nothing lies over the ground above the machine.
await page.mouse.move(width / 2, height / 2);
await page.mouse.down({ button: 'right' });
await page.mouse.move(width / 2, height / 2 + height / 4, { steps: 5 });
await page.mouse.up({ button: 'right' });
await wait(150);
const { deck: base } = await battle();
const found = [];
for (const o of await page.evaluate(() => globalThis.nightMachine.land())) {
  const p = await page.evaluate(([x, y]) => {
    const q = globalThis.nightMachine.screenOf(x + 0.5, y + 0.5);
    return { ...q, free: document.elementFromPoint(q.x, q.y)?.closest('#view') != null };
  }, [o.x, o.y]);
  const far = Math.hypot(o.x - base.x - 4, o.y - base.y - 4);
  if (p.free && far < 28) found.push({ x: o.x - base.x, y: o.y - base.y, far });
}
found.sort((p, q) => p.far - q.far);
expect(found.length > 0, `rocks or veins are in sight of the machine (${found.length} tiles)`);
const [spot] = found;
const over = await at(spot.x, spot.y);
await page.mouse.move(over.x, over.y);
await settled(400);
expect(/바위|광맥/.test(await text('#tip')), `under the mouse stands what it is (${await text('#tip')})`);
await clickTile(spot.x, spot.y);
expect((await marks()) === 0 && (await page.isVisible('#gizmos [data-send*="dig.mark"]')), 'a click on a group only opens its window, with a button to dig');
await shot('54-group');
await wordsWhole('the window of a rock or vein');
await press('#gizmos [data-send*="dig.mark"]');
const patch = await marks();
expect(patch > 0, `the button orders the whole group (${patch})`);
await shot('54-marked');
await page.keyboard.press('KeyG');
await wait(150);
expect((await marks()) === 0, 'the key takes the order off again');
await page.keyboard.press('Escape');
await tool('dig');
{
  const [a, z] = [await at(spot.x, spot.y), await at(spot.x + 5, spot.y + 5)];
  const seen = await page.evaluate(() => globalThis.nightMachine.screenOf(0, 0));
  await page.mouse.move(a.x, a.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2, { steps: 5 });
  await page.mouse.move(z.x, z.y, { steps: 5 });
  await wait(100);
  await shot('55-marking-an-area');
  await page.mouse.up();
  await wait(150);
  const now = await page.evaluate(() => globalThis.nightMachine.screenOf(0, 0));
  expect((await marks()) > 0 && Math.hypot(now.x - seen.x, now.y - seen.y) < 1, 'dragging with the tool marks the area and leaves the view where it is');
  await page.keyboard.press('Escape');
}
// The stone aboard fills the racks, so nobody goes for more of it. Ore there is none yet.
await markNearest('ore', 4);
// What comes now is about moments outside, so the hours do not fly.
rushes = false;
await press('#pause');
const outside = (b) => b.otters.filter((o) => [b.deck, ...b.joined].every((m) => o.x < m.x || o.y < m.y || o.x >= m.x + b.deck.size || o.y >= m.y + b.deck.size));
await playOn('an otter digs outside', (x) => outside(x.state.battle).some((o) => o.dig && o.carry), 40);
// It goes home with what it has: the clock stands until the questions about it are asked.
await press('#pause');
await wait(300);
await shot('56-digging');
await wordsWhole('digging');
expect((await page.locator('[data-chip^="rack."], [data-chip^="locked."]').count()) === 0, 'no alarm about otters that are only outside');
// It waits for whoever is outside, and says so on its button.
await page.keyboard.press('m');
await wait(250);
await pointAt(-9, -8, false);
await shot('57-where-to');
await pointAt(-9, -8, true);
await wait(200);
const sent = (await battle()).travel;
expect(sent.leaving && sent.way !== null, `the key takes the tool for driving (${JSON.stringify(sent.way)})`);
await generator();
expect((await battle()).travel.leaving && (await text('#driveHint')).includes('기다리는'), `the machine waits for those outside (${await text('#driveHint')})`);
await wordsWhole('waiting to leave');
await shot('57-waiting');
await press('#drive');
await wait(150);
expect(!(await battle()).travel.leaving && (await battle()).travel.phase === 'anchored', 'the same button calls it off');
await generator();
await press('#drive');
await wait(150);
expect(!(await page.isVisible('#info')), 'the button for driving shuts the card');
await pointAt(-9, -8, true);
const course = JSON.stringify((await battle()).travel.way);
await pointAt(8, -8, true);
expect(JSON.stringify((await battle()).travel.way) === course, 'one click, and the tool is put away');
await closeCard();
await speed(1);
await until('it leaves with everybody aboard', (x) => x.state.battle.travel.phase === 'moving' && outside(x.state.battle).length === 0, 40);
await wait(600);
await shot('58-driving-with-the-rig-up');
expect((await marks()) === 0, 'nothing is marked any more');
{
  const { state: { battle: b } } = await until('it stands again, by itself', (x) => x.state.battle.travel.phase === 'anchored', 30);
  expect(b.travel.x === -9 && b.travel.y === -8, `it stands where it was sent (${b.travel.x}, ${b.travel.y})`);
}
await shot('59-arrived');
// Racks that touch are opened as one.
await press('#pause');
await toMachine();
const rack = await openRack(true);
expect((await page.locator('#info .accepts button b').count()) > 1, 'a click on a rack lists the goods of the whole block');
await panelWhole('the racks');
await shot('60-racks');
await bothLanguages('racks');
}

// ---------------------------------------------------------------- one day before the dark era
if (plays('raid')) {
await open('#startLast');
await wait(1200);
await clear('the last day');
await wordsWhole('the last day');
await shot('05-full-racks');
/** So many are beaten whenever the lever comes down; of 40 one fight in five is lost. */
const RAID = 34;
await debug({ type: 'debug.raid', count: RAID });
await until('the alarm', (x) => x.state.battle.raid !== null, 3);
await wait(400);
expect(/^습격: . 쪽에서\n포탑이 남는 전력만 씀: 레버를 내리세요$/.test(await text('[data-chip="raid"]')), `the alarm shows a direction and no number (${await text('[data-chip="raid"]')})`);
// Longer than the whole alarm: it must still go on afterwards. The picture comes after the pause: without a graphics
// card it takes longer than the alarm.
await press('#pause');
await shot('06-alarm');
await wait(300);
const blasts = () => page.evaluate(() => globalThis.nightMachine.effects()?.heard.alarm ?? 0);
const before = await blasts();
await wait(13000);
const during = await blasts();
await press('#pause');
await wait(1500);
for (let i = 0; look && i < 20 && (await blasts()) <= during; i++) await wait(500);
const after = await blasts();
expect(before > 0 && during === before && after > during, `a long pause holds the alarm and does not kill it (${before}, ${during}, ${after} blasts of the horn)`);
await press('[data-chip="raid"]');
expect(await page.isVisible('#lever'), 'the alarm leads to the generator, where the lever is');
await press('#lever');
expect((await battle()).leverDown, 'the lever is down');
await closeCard();
await toMachine();
await wait(2500);
expect((await page.isVisible('#load .bar')) && (await page.locator('#load .bar u').count()) === 1 && (await text('#load')).trim() === '', 'a bar at the lever shows the power, without words');
await clear('during a raid');
await wordsWhole('during a raid');
// Plans can be made in the middle of it, and taken back by button or key.
{
  const plans = async () => (await battle()).jobs.filter((j) => j.kind === 'build').length;
  const had = await plans();
  const { map } = (await world()).state;
  const b = await battle();
  const open = [...Array(81).keys()].map((i) => [i % 9, Math.floor(i / 9)]).filter(([x, y]) => {
    const tile = (b.deck.y + y) * map.width + b.deck.x + x;
    return x > 0 && y > 0 && x < 8 && y < 8 && !map.base[tile] && !b.crops[tile];
  });
  await tool('wall');
  let spot = null;
  for (const [x, y] of open) {
    const p = await at(x, y);
    await page.mouse.move(p.x, p.y);
    await wait(120);
    if (!(await page.locator('#tip .bad:visible').count()) && !b.objects.some((o) => o.tile === (b.deck.y + y) * map.width + b.deck.x + x)) {
      spot = [x, y];
      break;
    }
  }
  await clickTile(...spot);
  expect((await plans()) === had + 1, 'a wall is planned with the lever down');
  await clear('planning in a raid');
  await wordsWhole('planning in a raid');
  await shot('40-planning-in-a-raid');
  await tool('undo');
  expect((await plans()) === had, 'the button takes it back');
  await tool('wall');
  await clickTile(...spot);
  await page.keyboard.press('Control+z');
  await wait(150);
  expect((await plans()) === had, 'and so does Ctrl+Z');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}
await until('everyone in combat gear', (x) => x.state.battle.otters.every((o) => o.outfit === 'gear'), 20);
await press('#inside');
expect((await battle()).stance === 'inside', 'everyone falls back inside');
await press('#post');
expect((await battle()).stance === 'post', 'everyone returns to the steps');
await speed(3);
await until('contact', (x) => (x.state.battle.records[0]?.contactTick ?? -1) >= 0 || x.over, 40);
await speed(1);
await wait(1500);
expect((await page.isVisible('#load .bar')) && (await page.locator('#load .bar i').count()) > 0 && (await text('#load')).trim() === '', 'and once they fire it shows what they draw');
await shot('07-raid');
expect(new RegExp(`남은 적 \\d+ / ${RAID}$`).test(await text('[data-chip="raid"]')), `from the first strike it counts (${await text('[data-chip="raid"]')})`);
await page.hover('[data-chip="raid"]');
await settled(200);
expect(/첫 공격 뒤 \d+:\d\d/.test(await text('#tip')), `its note says how long the fight has lasted (${await text('#tip')})`);
await wordsWhole('the note of a raid');
await page.mouse.move(width / 2, height / 2);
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
    await settled(200);
    expect((await text('#tip')).includes('꺼짐'), 'a turret that is off says why');
    const standing = await page.evaluate(() => ['left', 'top', 'time'].map((id) => document.getElementById(id).textContent).join(' '));
    expect(!/대기 전력|켜진 포탑/.test(standing), 'the standing display says nothing about turret power');
    await shot('08-turret-off');
    await wordsWhole('a turret that is off');
  }
  await press('#pause');
}
expect(off, 'a large raid leaves a turret without power');
const w = await playOn('the raid is over', (x) => !x.state.battle.raid, 90);
expect(!w.over && w.state.battle.records[0].clearTick >= 0, 'the raid is beaten');
await wait(200);
await press('[data-chip="result"]');
const [record] = (await battle()).records;
const killed = Object.values(record.kills).reduce((x, y) => x + y, 0);
expect((await text('#raidResult')) === `✕습격 결과처치${killed}잃은 벽${record.wallsWrecked}잃은 포탑${record.turretsWrecked}쓰러진 수달${record.downed.length}` && !(await paused()), `a note says what it cost (${await text('#raidResult')})`);
await wordsWhole('after a raid');
await shot('41-after-a-raid');
await page.keyboard.press('j');
await wait(200);
expect((await paused()) && (await text('#table')).includes(`습격 ${RAID}마리: 처치 ${killed}`), 'the log has one line for it');
await shot('42-log');
await wordsWhole('the log');
await page.keyboard.press('Escape');
await wait(150);
expect(!(await page.isVisible('#table')) && !(await paused()), 'Esc closes the log, and the game goes on');
await press('#raidResult [data-close]');
expect(!(await page.isVisible('#raidResult')), 'the note goes when it is closed');
if ((await battle()).leverDown) {
  await generator();
  expect((await page.locator('#drive').count()) === 1 && !(await page.locator('#drive.locked').count()), 'with the raid over, depart is not locked by the lever');
  await closeCard();
  await press('[data-chip="lever"]');
  await press('#lever');
  await closeCard();
  await toMachine();
}
expect(!(await battle()).leverDown, 'the lever is up again');
// What fell in the raid is put on order without a word, and the switch leaves it lying.
const deck = await battle();
const across = (await world()).state.map.width;
const lying = async () => Object.values((await world()).state.map.base).filter((x) => x.wrecked).length;
await press('#pause');
for (const [x, y] of [[8, 4], [8, 5], [8, 8], [7, 8], [6, 8]]) {
  const tile = (deck.deck.y + y) * across + deck.deck.x + x;
  if (!(await world()).state.map.base[tile].wrecked) await debug({ type: 'debug.wreck', tile });
}
await press('#pause');
/** Fallen walls and the orders to raise them, at one moment: the game goes on between two questions. */
const fallen = ({ state: { battle: b, map } }) => [b.jobs.filter((j) => j.kind === 'repair' && j.layer === 'base' && j.needed > 0).length, Object.values(map.base).filter((x) => x.wrecked).length];
const [orders, down] = fallen(await until('the fallen walls are on order', (x) => fallen(x)[0] >= fallen(x)[1], 5));
expect(orders === down && down > 0, `every fallen wall is on order by itself (${orders} of ${down})`);
const repairs = async () => fallen(await world())[0];
await openBuild();
await press('[data-drawer="orders"]');
expect((await page.locator('#work [data-id="rebuild"].on').count()) === 1, 'auto rebuild is on from the start');
await shot('21-repairs-by-themselves');
await press('#pause');
await tool('rebuild');
await wait(200);
expect(!(await battle()).rebuild && !(await page.locator('#work [data-id="rebuild"].on').count()), 'a click turns it off');
expect((await battle()).jobs.every((j) => j.kind !== 'repair' || j.needed === 0 || j.done > 0), 'and calls off what nobody has begun');
expect((await text('#tip b')) === '자동 재건' && (await text('#tip')).trim() === '자동 재건', `its note is its name and nothing else (${await text('#tip')})`);
await shot('25-rebuild-off');
await bothLanguages('auto rebuild');
await tool('rebuild');
await wait(200);
expect((await battle()).rebuild && (await repairs()) === (await lying()), 'another click puts them all on order again');
await debug({ type: 'debug.goods', item: 'stone', amount: 150 });
await debug({ type: 'debug.goods', item: 'steel', amount: 100 });
await press('#pause');
await playOn('repairs done', (x) => Object.values(x.state.map.base).every((b) => !b.wrecked) && !x.state.battle.raid, 60);

}

// ---------------------------------------------------------------- a chase
if (plays('chase')) {
// A chase: 40 monsters behind a moving machine, at full frame rate. From the start of the day: no raid comes shortly
// before the dark.
await open('#startLast');
await speed(1);
await go();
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
expect(crowd > 20 && (look || blind || (own < 8 && (large || frames.fps >= 55))), `chase with ${crowd} monsters: ${frames.fps.toFixed(1)} frames a second, ${own.toFixed(1)} ms of our own work a frame, ${frames.slow} of ${many} frames late`);
await clear('a chase');
await wordsWhole('a chase');
await atGenerator('#lever');
await until('the lever goes down', (x) => x.state.battle.leverDown, 10);
expect((await battle()).travel.phase === 'moving', 'pulling the lever on the move changes nothing about the way');
await atGenerator('#drive');
await until('the machine stands', (x) => x.state.battle.travel.phase === 'anchored', 40);
expect((await battle()).leverDown, 'the machine anchors with the lever down');
}

/** Is the line about leaving there? */
const urgent = async () => ((await page.isVisible('#banner')) ? 1 : 0);
/**
 * The dark era by the config: raw fuel for so many hours of driving more than it lasts, the generator's share included,
 * the seconds it takes at the highest speed (12), the last day before it, the hours of fuel to have, what the generator
 * burns until the warning if the machine stands, and what an hour of driving takes.
 */
const theDark = async () => {
  const { era, time, standing, driving, toDark } = await page.evaluate(() => globalThis.nightMachine.calendar());
  const hours = era.darkDays * time.hoursPerDay;
  return { driving: (more) => (hours + more) * driving, inside: (hours * time.hourSeconds) / 12, last: era.lightDays, goal: hours + era.warningHours, burnt: Math.max(0, toDark - era.warningHours) * standing, perHour: driving };
};
const shaleAboard = async () => {
  const has = await battle();
  return [...Object.values(has.stock), ...has.objects.map((o) => o.holds), ...has.otters.map((o) => (o.carry ? { [o.carry.item]: o.carry.amount } : {}))].reduce((n, x) => n + (x.shale ?? 0), 0);
};
/** Plays to the two-hour warning before the dark. */
const toWarning = rushing(async () => {
  for (const end = Date.now() + 150000 * PATIENCE; Date.now() < end && !(await urgent()); await wait(60)) {
    const { over, state: { battle: b } } = await world();
    if (over) break;
    if ((b.raid !== null) !== b.leverDown) await keyLever();
    if (b.travel.phase === 'moving') await atGenerator('#drive');
    await onward(urgent);
  }
  expect((await urgent()) > 0, 'the warning comes before the dark');
  await wait(300);
  expect((await page.locator('[data-speed="1"].on').count()) === 1, 'the warning sets normal speed');
});

// ---------------------------------------------------------------- a gun that takes a block of walls: from the lock to the first shot
if (plays('gun')) {
await open('#start');
await settle();
await press('#pause');
// The gun goes into the hull at the south side, which the build panel would cover.
const lookSouth = async () => {
  await page.evaluate(() => globalThis.nightMachine.look(20, 5, 8));
  await settled(300);
};
await tool('turret');
const inDrawer = page.locator('#work [data-id="autocannon"]');
expect(await inDrawer.evaluate((e) => e.classList.contains('shut')), 'the autocannon is locked before its research');
await inDrawer.hover();
await wait(300);
await shot('n0-locked');
await wordsWhole('the locked autocannon');
await page.keyboard.press('Escape');
// Both projects take days: they are written into the save as done, and the tier with them.
await press('#options');
await press('#saveNow');
await page.evaluate(() => {
  const slot = JSON.parse(localStorage.getItem('night-machine-save'));
  const world = JSON.parse(slot.world);
  world.world.state.battle.research.done.push('generator2', 'autocannon');
  world.world.state.battle.tier = 2;
  slot.world = JSON.stringify(world);
  localStorage.setItem('night-machine-save', JSON.stringify(slot));
});
await open('#goOn');
await lookSouth();
// The hull has two walls of the block; the others are planned with the mouse, and the gun on another tile of the same block.
await debug({ type: 'debug.goods', item: 'stone', amount: 60 });
await debug({ type: 'debug.goods', item: 'autocannon', amount: 1 });
await tool('wall');
for (const x of [4, 5]) await clickTile(x, 7);
expect((await battle()).jobs.filter((j) => j.def === 'wall').length === 2, `the inner walls are planned (${await text('#tip')})`);
await page.keyboard.press('Escape');
await settled();
await playOn('the block stands', (w) => w.state.battle.jobs.length === 0, 120);
await speed(1);
await press('#pause');
await tool('autocannon');
const over = await at(5, 8);
await page.mouse.move(over.x, over.y, { steps: 4 });
await wait(200);
await shot('n1-in-hand');
await wordsWhole('the autocannon in hand');
await clickTile(5, 8);
const planned = (await battle()).jobs.filter((j) => j.def === 'autocannon');
expect(planned.length === 1, `a click on any tile of the block plans the gun (${await text('#tip')})`);
await page.keyboard.press('Escape');
const gunOf = (w) => Object.entries(w.state.map.mount).find(([, m]) => m.def === 'autocannon');
await playOn('the autocannon stands', (w) => gunOf(w) !== undefined, 120);
await speed(1);
await press('#pause');
await clickTile(4, 7);
await panelWhole('the autocannon');
await shot('n2-card');
await bothLanguages('the autocannon');
await generator();
await panelWhole('the generator with an autocannon');
await shot('n3-generator');
await wordsWhole('the generator with an autocannon');
// It comes empty, and an otter loads it as soon as there is something to load it with.
const roundsIn = (w) => Object.values(w.state.battle.magazines[gunOf(w)?.[0]]?.holds ?? {}).reduce((sum, n) => sum + n, 0);
await debug({ type: 'debug.goods', item: 'steelRound', amount: 600 });
await playOn('an otter loads the autocannon', (w) => roundsIn(w) > 0, 120);
await speed(1);
await press('#pause');
// Saved and loaded it stands where it stood, and it fires.
await press('#options');
await press('#saveNow');
await open('#goOn');
await lookSouth();
expect(gunOf(await world())?.[0] === String(planned[0].tile), 'the gun is in the save, on its block');
await debug({ type: 'debug.raid', count: 30 });
await speed(RUSH ? 12 : 3);
await until('the raid begins', (w) => w.state.battle.raid !== null, 10);
await atGenerator('#lever');
await until('the autocannon has power and fires', (w) => (w.state.battle.aiming[gunOf(w)?.[0]]?.onSince ?? -1) >= 0, 120);
await speed(1);
await wait(300);
await shot('n4-fires');
}

// ---------------------------------------------------------------- the big raid at once: shells, heat and fire
if (plays('fight')) {
await open('#startRaid');
expect((await battle()).monsters.length === 0, 'the third start begins before its raid');
await wordsWhole('the third start');
await speed(RUSH ? 12 : 3);
await until('the alarm of the big raid', (w) => w.state.battle.raid !== null, 40);
await speed(1);
await atGenerator('#lever');
expect((await battle()).leverDown, 'the lever goes down');
await toMachine();
await speed(RUSH ? 12 : 3);
await until('a flame turret burns', (w) => w.state.battle.monsters.some((m) => m.heat > 300), 60);
await speed(1);
await wait(700);
await shot('70-fire');
const glowing = await until('one with a shell glows', (w) => w.state.battle.monsters.some((m) => m.def === 'shelled' && m.heat > 600), 60);
expect(glowing.state.battle.monsters.some((m) => m.heat > 0 && m.def === 'shelled'), 'a shell gets hot');
await shot('71-hot-shell');
await until('the end of the big raid', (w) => w.over !== null || w.state.battle.raid === null, 150);
// Whether somebody burns to death hangs on the seed. What fire is for shows over a few of them, played without a picture.
const { seeds, asItIs, neverSoft } = JSON.parse(execFileSync(process.execPath, [join(root, 'dist', 'tools', 'flames.mjs')], { encoding: 'utf8' }));
expect(asItIs.killed > 0 && neverSoft.killed > 0 && asItIs.seconds < neverSoft.seconds, `over ${seeds} raids a hot shelled monster falls to the other guns after ${asItIs.seconds.toFixed(1)} s, and after ${neverSoft.seconds.toFixed(1)} s if heat did not soften its shell`);
expect(asItIs.burnt > 0, `fire alone killed ${asItIs.burnt} in them`);
}

// ---------------------------------------------------------------- the dark era, with fuel enough this time
if (plays('dark')) {
await open('#startLast');
const { driving, inside, goal, burnt } = await theDark();
await debug({ type: 'debug.goods', item: 'shale', amount: Math.max(1, Math.round(driving(3) + burnt) - (await shaleAboard())) });
await toWarning();
expect((await text('#banner')).includes('지금 출발하세요') && !(await text('#say')).includes('암흑기입니다'), 'with fuel enough one line says to leave');
await wait(500);
await shot('10-warning');
await clear('the warning');
await wordsWhole('the warning');
await lineFree('the warning');
await bothLanguages('the warning');
expect((await kept('-warning')) !== null, 'the warning makes a save of its own');
await press('#banner');
expect(await page.isVisible('#lever'), 'the line about leaving leads to the generator');
await press('#drive');
await closeCard();
await toMachine();
await until('the machine moves', (x) => x.state.battle.travel.phase === 'moving', 12);
await speed(12);
const speedAt = () => page.locator('[data-speed="1"]').boundingBox();
const stood = await speedAt();
await until('the dark', (x) => x.state.battle.era.dark, 30);
expect(!(await paused()), 'no pause when the machine is on its way');
// The panels are written a moment after the world has gone on.
const credit = await page.waitForSelector('#eraCredit', { state: 'visible', timeout: 2000 }).then(() => true, () => false);
const stands = await speedAt();
expect(credit && stands.y === stood.y, `a line more for the dark, and the buttons of the speed stay where they are (${credit}, ${stood.y}, ${stands.y})`);
await speed(1);
await wait(4000);
expect((await text('#eraCredit')).includes('30초'), 'in the dark the line shows what is left for stops');
await shot('11-dark-era');
await generator();
await panelWhole('the generator in the dark');
await press('[data-course="-1,1"]');
await wait(1500);
expect((await page.locator('[data-course="-1,1"].on').count()) === 1 && (await battle()).travel.step.dx === -1 && (await battle()).travel.step.dy === 1, 'an arrow turns it to another direction in the dark');
await shot('11-dark-slanting');
await closeCard();
await clear('the dark era');
await wordsWhole('the dark era');
await speed(12);
await atGenerator('#drive');
const { state } = await until('the grace runs', (x) => x.state.battle.era.grace >= 0, 10);
expect((await page.locator('[data-speed="1"].on').count()) === 1, 'the grace sets normal speed');
const said = Number(/(\d+)초 안에 출발/.exec(await text('#banner'))?.[1]);
expect(said > 0 && said <= Math.ceil(state.battle.era.grace / 30) - 5, `standing still in the dark warns with the seconds left to depart (${said})`);
expect(/이번 멈춤 \d+초 · 전체 여유 \d+초/.test(await text('#eraCredit')), 'both limits show while it stands');
await shot('12-grace');
await wordsWhole('the grace');
await clear('the grace');
await atGenerator('#drive');
await until('moving again', (x) => x.state.battle.travel.phase === 'moving' && x.state.battle.era.grace < 0, 15);
const w = await playOn('the light', (x) => x.state.battle.era.survived > 0, 1.5 * inside);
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
await generator();
expect((await text('#drive b')) === '정박' && (await text('#eraFuel')).endsWith(`/ ${goal}시간`), `driving in the light the line shows the ordinary goal (${await text('#eraFuel')})`);
await closeCard();
// The record opens in the game too.
await page.setInputFiles('#file', file);
await wait(400);
await press('#nextRaid');
await wait(300);
expect(await page.isVisible('#replay'), 'a record opens for watching');
await press('#leaveReplay');
expect(await page.isVisible('#intro'), 'leaving a record goes back to the title');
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
}

// ---------------------------------------------------------------- swallowed
if (plays('still')) {
await open('#startLast');
await press('#options');
await press('#saveNow');
await press('#options');
const ownSave = await kept();
// Another part may have left a game for the title before: that one has to stay as it is.
const leftSave = await kept('-left');
const savedTick = JSON.parse(ownSave).log.endTick;
// Enough for the dark, but not for leaving two hours before it.
const { driving, inside, last, perHour } = await theDark();
await debug({ type: 'device.power', object: (await find('rig')).id, on: false });
await toWarning();
// Measured out only now: the generator has burnt on until the warning.
await debug({ type: 'debug.goods', item: 'shale', amount: driving(1) - (await shaleAboard()) });
await generator();
expect(/겨우 맞습니다.*\d+~\d+초 뒤에 출발하세요/.test(await text('#banner')) && !(await page.locator('#drive.urgent').count()), `with less than an hour to spare at best it says that the fuel only just lasts (${await text('#banner')})`);
await shot('21-tight');
await wordsWhole('fuel that only just lasts');
// Half an hour more, and with some waiting there is an hour to spare.
await debug({ type: 'debug.goods', item: 'shale', amount: driving(0.5) - driving(0) });
await wait(300);
expect((await page.locator('#drive').count()) === 1 && /\d+초 뒤에 출발하면 연료가 넉넉합니다/.test(await text('#banner')) && !(await page.locator('#drive.urgent').count()), `it does not say to leave while that wastes fuel (${await text('#banner')})`);
await shot('22-wait');
await closeCard();
await clear('the wait');
await wordsWhole('the wait');
await atGenerator('#drive');
await until('the machine drives too early', (x) => x.state.battle.travel.phase === 'moving', 12);
await wait(200);
expect((await text('#banner')).includes('정박했다가'), 'on the way too early it says to anchor again');
await shot('23-anchor-again');
await wordsWhole('anchor again');
await atGenerator('#drive');
await until('it is time', (x) => x.state.battle.travel.phase === 'anchored', 12);
// The short drive has burnt fuel, so the time to leave would come only a second before the dark: at full speed that is easily missed.
await debug({ type: 'debug.goods', item: 'shale', amount: driving(0.5) - driving(0) });
if (RUSH) await speed(12);
await generator();
for (const end = Date.now() + 40000 * PATIENCE; Date.now() < end && !(await page.locator('#drive.urgent').count()); ) await wait(100);
{ const seen = [await page.locator('#drive').count(), await page.locator('#drive.urgent').count(), await text('#banner'), await page.evaluate(() => [globalThis.nightMachine.calendar().toDark, globalThis.nightMachine.world().state.battle.travel.phase])];
  expect(seen[1] === 1 && seen[2].includes('지금 출발하세요'), `then it says to leave (${JSON.stringify(seen)})`); }
await closeCard();
// Not pressed again when it is on: the automatic pause may come between, and would be ended.
if (!RUSH) await speed(12);
await until('the automatic pause', (x) => x.state.battle.era.dark, 30);
await wait(300);
expect(await paused(), 'the dark finds the machine standing: one automatic pause');
await shot('14-automatic-pause');
await press('#pause');
await until('swallowed', (x) => x.over !== null, 25);
await wait(500);
expect((await world()).over?.reason === 'battle.lose.swallowed' && (await page.isVisible('#result')), 'a machine that stands still is swallowed, and the result says so');
expect((await paused()) && (await page.locator('[data-speed="1"].on').count()) === 1, 'a lost run stands still at normal speed');
await page.keyboard.press('Space');
await wait(100);
expect(await paused(), 'and nothing sets it going again');
await shot('15-swallowed');
await wordsWhole('swallowed');
const offers = async () => (await page.locator('#result [data-act="load"]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
expect(new RegExp(`^암흑기 2시간 전 불러오기 ${last}일째 22:\\d\\d\\|마지막 저장 불러오기 ${last}일째 07:\\d\\d$`).test((await offers()).join('|')), `a lost run offers both of its saves, and says from when they are (${await offers()})`);
expect((await text('#result h2')).includes('너무 오래 멈춰'), 'and why it was lost');
await press('#result [data-act="look"]');
await press('#options');
await press('#toTitle');
expect((await kept()) === ownSave && (await kept('-left')) === leftSave, 'going to the title after a loss saves nothing');
await press('#introLoads');
await shot('37-saves-title');
await wordsWhole('the saves over the title');
await press('#loadList [data-load="night-machine-save"]');
await wait(300);
expect((await world()).over === null && (await world()).clock.tick === savedTick && (await paused()), 'the own save loads from the list, and waits');

// ---------------------------------------------------------------- out of fuel
await press('#pause');
await debug({ type: 'device.power', object: (await find('rig')).id, on: false });
await go();
await until('the machine drives too early', (x) => x.state.battle.travel.phase === 'moving', 12);
await wait(200);
expect((await text('#banner')).includes('정박해서 원료연료를 더 퍼 올리고'), `with far too little it says to anchor and pump (${await text('#banner')})`);
expect((await page.locator('#era.soon').count()) === 1 && !(await page.locator('[data-chip="fuel"]').count()), 'the line at the top is red, and no alarm repeats it');
await press('#era');
await wait(150);
// Read at one moment: under way the shale grows less.
const [above, told] = await page.evaluate(() => ['eraFuel', 'eraBox'].map((id) => document.getElementById(id).innerText));
const [, strip] = /\/ (\d+)시간/.exec(above);
const [, needed, aboard] = /필요\s(\d+)\s·\s지금\s(\d+)/.exec(told);
expect(Math.ceil(needed / perHour) === Number(strip) && told.includes(`${needed - aboard}개`) && told.includes(`원료연료 ${needed}개`), `the line and its window agree (${strip} hours, ${aboard} / ${needed})`);
expect(await page.evaluate(() => document.getElementById('eraBox').getBoundingClientRect().top >= document.getElementById('banner').getBoundingClientRect().bottom), 'and the window leaves the line free');
await shot('26-anchor-and-dig');
await wordsWhole('anchor and dig');
await press('#era');
await lineFree('anchor and dig');
/** Drives at full speed whatever the lines say, and answers raids. */
const driveOn = rushing(async (what, test, seconds) => {
  for (const end = Date.now() + seconds * PATIENCE * 1000; Date.now() < end; await wait(100)) {
    const x = await world();
    if (test(x) || x.over) return x;
    const b = x.state.battle;
    if (b.raid && !b.leverDown) await keyLever();
    else if (!b.raid && b.travel.phase === 'anchored' && (x.state.battle.objects.find((o) => o.def === 'heart').holds.shale ?? 0) > 0) await go();
    await onward();
  }
  fail(`timed out: ${what}`);
  return world();
});
await driveOn('the dark', (x) => x.state.battle.era.dark && x.state.battle.travel.phase === 'moving', 120);
await speed(1);
await atGenerator('#drive');
await wait(300);
await press('#options');
await press('#toTitle');
const warned = await kept('-warning');
expect((await kept()) === ownSave && warned !== ownSave, 'to the title while standing in the dark: the last seconds take the place of no save');
await press('#goOn');
expect((await world()).clock.tick === JSON.parse(warned).log.endTick && (await paused()), '"continue" opens the newest save, the one of the warning');
const w = await driveOn('the fuel runs out', () => false, 1.5 * inside);
await wait(500);
expect(w.over?.reason === 'battle.lose.swallowed' && (await text('#result h2')).includes('연료가 떨어져'), `a loss for want of fuel says so (${await text('#result h2')})`);
expect(new RegExp(`^마지막 저장 불러오기 (\\d+)일째 06:00\\|암흑기 2시간 전 불러오기 ${last}일째 22:\\d\\d$`).exec((await offers()).join('|'))?.[1] > last, `the save from before the dark is still there (${await offers()})`);
await shot('27-out-of-fuel');
await wordsWhole('out of fuel');
await press('#result [data-save="warning"]');
expect((await world()).clock.tick === JSON.parse(warned).log.endTick && (await paused()) && !(await page.isVisible('#result')), 'and loads');
}

// ---------------------------------------------------------------- lost with a save of another run
if (plays('lost')) {
// A browser that is full: the way to the title says so once.
await open('#startLast');
await page.evaluate(() => {
  globalThis.keepItem = Storage.prototype.setItem;
  Storage.prototype.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
});
// The words are gone after three seconds, and without a graphics card that is a picture or two: they are caught as they come.
await page.evaluate(() => {
  globalThis.said = '';
  const box = document.getElementById('say');
  new MutationObserver(() => (globalThis.said += box.textContent)).observe(box, { childList: true });
});
await press('#options');
await press('#toTitle');
expect((await page.evaluate(() => globalThis.said)).includes('저장 없이') && !(await page.isVisible('#intro')), 'a save that fails on the way to the title says so');
await shot('38-not-saved');
await press('#toTitle');
expect(await page.isVisible('#intro'), 'and the next press leaves');
await page.evaluate(() => {
  Storage.prototype.setItem = globalThis.keepItem;
});
await open('#startLast');
// The two runs have the same seed: only what was ordered in the first one tells its save from one of the second.
await debug({ type: 'debug.goods', item: 'stone', amount: 1 });
await press('#options');
await press('#saveNow');
const lastKept = await kept();
await open('#startLast');
expect((await kept()) === lastKept, 'the old save stays until the new run is saved');
await debug({ type: 'debug.raid', count: 150 });
await until('the alarm of the last raid', (x) => x.state.battle.raid !== null, 3);
await rushing(async () => {
  for (const end = Date.now() + 90000 * PATIENCE; Date.now() < end && !(await world()).over; await wait(100)) if (!(await fast())) await speed(12);
})();
await wait(400);
expect((await world()).over?.reason === 'battle.lose.allDown' && (await page.isVisible('#result')), 'the base falls when nobody pulls the lever');
expect(!(await page.isVisible('#result [data-act="load"]')), 'a save of another run is not offered');
await shot('17-lost-without-save');
await wordsWhole('lost without a save');
await press('#result [data-act="same"]');
await agree();
expect((await world()).meta.seed === seed && (await battle()).records.length === 0, 'the same start begins again');
await go();
await wait(150);
expect((await battle()).travel.phase === 'folding', 'the buttons act on the new run');
}
await browser.close();
// ---------------------------------------------------------------- windows of many sizes: a check of its own
if (plays('sizes') && painter === 'plain') expect(spawnSync(process.execPath, [join(root, 'tools', 'fit-check.mjs'), 'all', 'all'], { stdio: 'inherit' }).status === 0, 'every panel can be seen and clicked in windows of every size (tools/fit-check.mjs)');
console.log(problems.length === 0 ? `browser ${tag}: all good` : `browser ${tag}: ${problems.length} problem(s)`);
process.exit(problems.length === 0 ? 0 : 1);
