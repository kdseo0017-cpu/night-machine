// Looks at the panels in windows of many sizes, in both languages, and says what cannot be seen or clicked.
//   npm run build && node tools/fit-check.mjs [scenes=all] [sizes=all] [outDir] [page=dist/night-machine.html]
//   node tools/fit-check.mjs peace,raid 838x870,835x555 dist/fit
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. Plain painter; a scene takes about a
// minute. With an outDir it takes a picture of every scene at every size.
//
// Each scene is set up once in a window with room for everything; then the window is resized under it, so this also checks
// that the panels follow a window that changes. For every control it asks the page what lies at its middle and near its
// corners. A finding is a control that is outside the window, cut off by its column, under something else or with words
// that run out of it, a panel over another, and in small windows a control below 26 px to the mouse or letters below 12 px.
// Exits 1 on any finding or console error.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = '1920x1080,1707x769,1680x870,1280x720,1024x700,853x640,838x870,835x555,800x540';
const given = (i, or) => (process.argv[i] && process.argv[i] !== 'all' ? process.argv[i] : or);
const wanted = given(2, '').split(',').filter(Boolean);
const sizes = given(3, SIZES).split(',').map((s) => s.split('x').map(Number));
const out = process.argv[4] && process.argv[4] !== '-' ? resolve(process.argv[4]) : '';
const file = resolve(process.argv[5] ?? join(root, 'dist', 'night-machine.html'));
if (out) mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const findings = new Map();
/** Known of the usual arrangement, from before the small one was made: the first list reaches a little under the build panel, one name is wider than its card, and in English the longest panels touch the drive button. */
const KNOWN = [/^#guide and #work \.(shelf|tabs) lie/, /^#work researchBench: its words/, /^#drive is under #info/, /^#info and #drive lie/];
const known = new Set();
const note = (scene, size, language, what) => {
  const [w, h] = size.split('x').map(Number);
  if (w >= 1280 && h >= 700 && KNOWN.some((x) => x.test(what))) return known.add(`${what}  [${size} ${language}]`);
  const key = `${scene}: ${what}`;
  findings.set(key, [...(findings.get(key) ?? []), `${size} ${language}`]);
};
page.on('console', (m) => m.type() === 'error' && note('any', '', '', `console: ${m.text()}`));
page.on('pageerror', (e) => note('any', '', '', `page: ${e.message}`));

const wait = (ms) => page.waitForTimeout(ms);
const world = () => page.evaluate(() => globalThis.nightMachine.world());
const debug = (command) => page.evaluate((c) => globalThis.nightMachine.send(c), command);
const press = async (selector) => {
  await page.locator(selector).first().click({ timeout: 5000 });
  await wait(150);
};
const until = async (what, test, seconds = 60) => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(100)) if (test(await world())) return;
  throw new Error(`timed out: ${what}`);
};
const pause = async (on) => {
  if ((await page.evaluate(() => document.getElementById('pause').classList.contains('on'))) !== on) await press('#pause');
};
const visit = () => page.goto(`file://${file}#seed=8&dev`);
await visit();
await page.evaluate(() => localStorage.setItem('night-machine-options', JSON.stringify({ painter: 'plain' })));
const start = async (button) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('about:blank');
  await visit();
  await wait(300);
  if (button) await press(button);
  if (await page.isVisible('#fresh')) await press('#freshYes');
  // The three otters of a new game are chosen first (tools/start-check.mjs looks at that screen).
  if (await page.isVisible('#choose')) await press('#choose [data-act="begin"]');
  await wait(300);
};
/** Clicks the middle of a thing. */
const click = async (def) => {
  const { state } = await world();
  const o = state.battle.objects.find((x) => x.def === def);
  const p = await page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x + 0.5, y + 0.5), [o.tile % state.map.width, Math.floor(o.tile / state.map.width)]);
  await page.mouse.click(p.x, p.y);
  await wait(200);
};
const escape = async () => {
  await page.keyboard.press('Escape');
  await wait(120);
};

/** Runs in the page. `only` = a window that covers the rest: just its own controls count. */
function look(only) {
  const bad = [];
  /** The usual arrangement keeps the sizes it always had. */
  const tight = innerWidth < 1280 || innerHeight < 700;
  const area = document.querySelector(only || 'body');
  const seen = (e) => {
    const q = e.getBoundingClientRect();
    return q.width > 0.5 && q.height > 0.5 && getComputedStyle(e).visibility !== 'hidden' ? q : null;
  };
  const name = (e) => {
    if (!e) return 'nothing';
    const id = e.id || (e.dataset.id ?? e.dataset.drawer ?? e.dataset.ask ?? e.dataset.speed ?? e.dataset.chip ?? e.dataset.close);
    const home = e.closest('[id]');
    return `${e.id ? '#' : home ? `#${home.id} ` : ''}${id || e.className || e.tagName}`;
  };
  /** What holds a thing, outward; what is fixed stands on its own. */
  const holders = (e) => {
    const list = [];
    for (let p = e; p && getComputedStyle(p).position !== 'fixed'; p = p.parentElement) if (p.parentElement) list.push(p.parentElement);
    return list;
  };
  const controls = [...area.querySelectorAll('button, input:not([type=file]), [data-send], [data-chip], [data-otter], [data-product], .read, #day, #clock, .good, #era, #banner, #storeText, #leverHint, #driveHint, .close, #guide b, #loadList .save')];
  for (const e of controls) {
    const q = seen(e);
    if (!q) continue;
    // Out of sight in something that scrolls is found by scrolling: the column at the left shows no bar, so there it counts.
    let hidden = false;
    for (const p of holders(e)) {
      const style = getComputedStyle(p);
      if (!/auto|scroll/.test(style.overflowY)) continue;
      const f = p.getBoundingClientRect();
      // The row with the orders stays at the lower edge while the rest scrolls under it.
      const stays = p.querySelector(':scope > .row.do');
      const end = stays && !stays.contains(e) ? stays.getBoundingClientRect().top : f.bottom;
      if (q.bottom > end + 1 || q.top < f.top - 1) {
        hidden = true;
        if (p.id === 'left') bad.push(`${name(e)} is cut off by the column`);
      }
    }
    if (hidden) continue;
    if (q.left < -1 || q.top < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1) {
      bad.push(`${name(e)} is outside the window`);
      continue;
    }
    const own = (x, y) => {
      const at = document.elementFromPoint(x, y);
      return at && (at === e || e.contains(at) || at.contains(e)) ? null : (at ?? document.body);
    };
    const [dx, dy] = [Math.min(5, q.width / 4), Math.min(5, q.height / 4)];
    const spots = [[(q.left + q.right) / 2, (q.top + q.bottom) / 2], [q.left + dx, q.top + dy], [q.right - dx, q.top + dy], [q.left + dx, q.bottom - dy], [q.right - dx, q.bottom - dy]];
    const over = [...new Set(spots.map(([x, y]) => own(x, y)).filter(Boolean).map((x) => name(x.closest('[id]') ?? x)))];
    if (over.length > 0) bad.push(`${name(e)} is under ${over.join(', ')}`);
    if (!e.matches('button, .opens, [data-chip]')) continue;
    const mid = spots[0];
    const hits = (x, y) => {
      const at = document.elementFromPoint(x, y);
      return at !== null && (at === e || e.contains(at));
    };
    if (tight && !e.disabled && over.length === 0 && (!(q.height >= 26 || (hits(mid[0], mid[1] - 13) && hits(mid[0], mid[1] + 13))) || !(q.width >= 26 || (hits(mid[0] - 13, mid[1]) && hits(mid[0] + 13, mid[1]))))) bad.push(`${name(e)} is small to the mouse (${Math.round(q.width)} x ${Math.round(q.height)})`);
    const inside = document.createRange();
    inside.selectNodeContents(e);
    if ([...inside.getClientRects()].some((r) => r.width > 0 && (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1))) bad.push(`${name(e)}: its words run out of it`);
  }
  const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const e = n.parentElement;
    if (!n.data.trim() || ['SCRIPT', 'STYLE'].includes(e.tagName) || !seen(e)) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    // The shell of a chip's cross is a sign, not a text.
    if (tight && size < 12 && n.data.trim() !== '✕') bad.push(`${name(e)}: letters of ${size} px`);
    const range = document.createRange();
    range.selectNodeContents(n);
    const q = range.getBoundingClientRect();
    let wide = q.left < -1 || q.right > innerWidth + 1;
    for (const p of [e, ...holders(e)]) wide ||= getComputedStyle(p).overflowX !== 'visible' && getComputedStyle(p).textOverflow !== 'ellipsis' && q.right > p.getBoundingClientRect().right + 1;
    if (wide) bad.push(`${name(e)}: "${n.data.trim().slice(0, 30)}" is cut off at the side`);
  }
  if (!only) {
    const panels = ['#bar', '#crew', '#windows', '#chips', '#guide', '#era', '#banner', '#eraBox', '#info', '#raidResult', '#work .shelf', '#work .tabs', '#orders', '#replay', '#drive', '#course', '#fuel', '#lever']
      .map((s) => [s, document.querySelector(s)]).filter(([, e]) => e && seen(e)).map(([s, e]) => [s, e.getBoundingClientRect()]);
    panels.forEach(([a, p], i) => {
      for (const [b, q] of panels.slice(i + 1)) if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) bad.push(`${a} and ${b} lie over each other`);
    });
  }
  // How much of the window shows the game.
  let [free, all] = [0, 0];
  for (let y = 4; y < innerHeight; y += 8) for (let x = 4; x < innerWidth; x += 8, all++) if (document.elementFromPoint(x, y)?.closest('#view')) free++;
  return { bad: [...new Set(bad)], free: Math.round((100 * free) / all) };
}

const shares = [];
/** The present scene at every size, in both languages. */
const measure = async (scene, only = '') => {
  console.log(`-- ${scene}`);
  await page.mouse.move(640, 360);
  for (const language of ['ko', 'en']) {
    if ((await page.evaluate(() => document.documentElement.lang)) !== language) await page.evaluate(() => document.getElementById('language').click());
    if (/^drawer /.test(scene)) await page.evaluate((id) => document.querySelector(`[data-drawer="${id}"]:not(.on)`)?.click(), scene.slice(7));
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await wait(260);
      const { bad, free } = await page.evaluate(look, only);
      for (const what of bad) note(scene, `${width}x${height}`, language, what);
      if (!only) shares.push([scene, `${width}x${height} ${language}`, free]);
      if (out) await page.screenshot({ path: join(out, `${scene.replaceAll(' ', '-')}-${width}x${height}-${language}.png`) });
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => document.documentElement.lang !== 'ko' && document.getElementById('language').click());
  await wait(260);
};

const scenes = {
  title: async () => {
    await start('');
    await measure('title', '#intro');
  },
  peace: async () => {
    await start('#start');
    await wait(1200);
    await pause(true);
    await measure('peace');
    await press('#era');
    await measure('dark era window');
    await press('#era');
    // The whole list, where a small window cuts it.
    await page.setViewportSize({ width: 835, height: 555 });
    await wait(300);
    if (await page.locator('#guide.cut').count()) {
      await press('#guide');
      await measure('whole list');
    }
  },
  drawers: async () => {
    await start('#start');
    await wait(1200);
    await pause(true);
    for (const id of ['defence', 'living', 'work', 'module']) {
      await page.evaluate((x) => document.querySelector(`[data-drawer="${x}"]:not(.on)`)?.click(), id);
      await wait(150);
      await measure(`drawer ${id}`);
    }
  },
  windows: async () => {
    await start('#startLast');
    await wait(800);
    await pause(true);
    await press('#options');
    await measure('options', '#menu');
    await press('#saveNow');
    await press('#openLoads');
    await measure('saves', '#loads');
    await press('#loadsBack');
    await press('#openTable');
    await measure('table of work', '#table');
    await escape();
    await press('#openLog');
    await measure('diary', '#table');
    await escape();
    await press('#options');
    await press('#toTitle');
    await measure('title with a save', '#intro');
    await press('#start');
    await measure('question about a new game', '#fresh');
  },
  panels: async () => {
    await start('#startLast');
    await wait(500);
    const { state } = await world();
    const { deck } = state.battle;
    const tile = (x, y) => (deck.y + y) * state.map.width + deck.x + x;
    for (const item of ['component', 'steel', 'stone', 'turret', 'chemfuel', 'preservedMeal']) await debug({ type: 'debug.goods', item, amount: 30 });
    await debug({ type: 'build.place', def: 'workbench', tile: tile(3, 1), turned: false });
    await debug({ type: 'build.place', def: 'researchBench', tile: tile(3, 6), turned: false });
    await press('[data-speed="12"]');
    await until('the benches stand', (w) => ['workbench', 'researchBench'].every((def) => w.state.battle.objects.some((o) => o.def === def)), 90).catch((e) => console.log(e.message));
    await press('[data-speed="1"]');
    await pause(true);
    await press('#crew .card');
    await measure('otter');
    await escape();
    for (const def of ['workbench', 'researchBench', 'materialRack', 'stove', 'smelter', 'heart']) {
      await click(def);
      if (await page.isVisible('#info')) await measure(`panel of ${def}`);
      else console.log(`   no panel of ${def}`);
      await escape();
      await escape();
    }
    await press('#foods [data-product]');
    await measure('panel of food');
    await page.evaluate(() => document.querySelector('[data-drawer="defence"]:not(.on)')?.click());
    await wait(200);
    await press('#crew .card');
    await measure('drawer defence with an otter');
  },
  raid: async () => {
    await start('#startRaid');
    await press('[data-speed="12"]');
    await until('the alarm', (w) => w.state.battle.raid !== null, 60);
    await wait(3600);
    await pause(true);
    await measure('alarm');
    await press('#lever');
    await pause(false);
    await press('[data-speed="3"]');
    await until('contact', (w) => (w.state.battle.records[0]?.contactTick ?? -1) >= 0, 60);
    await pause(true);
    await wait(3600);
    await measure('raid');
    await page.evaluate(() => document.querySelector('[data-drawer="defence"]:not(.on)')?.click());
    await wait(200);
    await measure('drawer defence in a raid');
    await page.evaluate(() => document.querySelector('[data-drawer="defence"].on')?.click());
    await press('[data-chip="raid"]');
    await measure('panel of the raid');
    await escape();
    await pause(false);
    await press('[data-speed="12"]');
    await until('the end of the raid', (w) => w.state.battle.raid === null || w.over !== null, 150);
    await wait(500);
    await pause(true).catch(() => {});
    if ((await world()).over) await measure('lost', '#result');
    else await measure('after the raid');
  },
  dark: async () => {
    await start('#startLast');
    await debug({ type: 'debug.goods', item: 'shale', amount: 150 });
    await press('[data-speed="12"]');
    for (const end = Date.now() + 150000; Date.now() < end && !(await page.isVisible('#course')); await wait(100)) {
      const { raid, leverDown } = (await world()).state.battle;
      if ((raid !== null) !== leverDown) await press('#lever');
      if (!(await page.locator('[data-speed="12"].on').count())) await press('[data-speed="12"]');
    }
    await pause(true);
    await measure('time to leave');
    await page.evaluate(() => document.querySelector('[data-drawer="work"]:not(.on)')?.click());
    await wait(200);
    await measure('drawer work');
    // The dark stops the clock once.
    for (const end = Date.now() + 90000; Date.now() < end && !(await world()).over; await wait(200)) if (await page.isVisible('#pause.on')) await press('#pause').catch(() => {}); // The end may come first and cover it.
    await wait(500);
    await measure('lost', '#result');
  },
  speed: async () => {
    // The real one takes a minute of drawing; this is its page with long words (src/ui/measure.ts).
    await start('#start');
    await page.evaluate(() => {
      const box = document.getElementById('measure');
      box.hidden = false;
      const row = (cells, tag = 'td') => `<tr>${cells.map((c, i) => `<${i ? tag : 'th'}>${c}</${i ? tag : 'th'}>`).join('')}</tr>`;
      box.firstElementChild.innerHTML = `<h2>속도 재기 결과</h2><p>1680 x 870 · 1.00 · ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)</p><table>${row(['', 'frames a second', 'slowest', 'script', 'card'], 'th')}${row(['The full picture, 40 monsters · low quality', '60', '41', '12.4 ms', '10.1 ms']).repeat(5)}</table><p>Click to close</p>`;
    });
    await measure('result of the measuring', '#measure');
  },
};

for (const [name, play] of Object.entries(scenes)) {
  if (wanted.length > 0 && !wanted.includes(name)) continue;
  try {
    await play();
  } catch (e) {
    note(name, '', '', `the scene broke off: ${e.message.split('\n')[0]}`);
  }
}
await browser.close();
const parts = new Map();
for (const [scene, size, free] of shares) parts.set(scene, [...(parts.get(scene) ?? []), `${size} ${free}%`]);
console.log('\nPart of the window that shows the game:');
for (const [scene, list] of parts) console.log(`  ${scene}: ${list.join(', ')}`);
for (const what of [...known].sort()) console.log(`known ${what}`);
console.log(`\n${findings.size} finding(s)`);
for (const [what, where] of findings) console.log(`FAIL ${what}  [${where.join(', ')}]`);
process.exit(findings.size === 0 ? 0 : 1);
