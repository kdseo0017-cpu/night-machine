// Looks at every panel, card and window in windows of many sizes, in both languages, and says what cannot be seen, read
// or clicked. No picture is drawn (tools/check/kit.mjs), so it takes seconds.
//   npm run build && node tools/fit-check.mjs [scenes=all] [sizes=usual|all|WxH,...] [outDir=-] [page=dist/night-machine.html]
//   npm run fit -- peace,raid 838x870,960x870
// Needs Playwright with a Chromium on the machine. With an outDir it takes a picture of every state at every size, which
// has the panels but no game behind them.
//
// Each part begins with a save of its own (tools/scenes.ts) in a window with room for everything; then the window is
// resized under it, so this also checks that the panels follow a window that changes. What counts as a fault is in
// tools/check/survey.mjs, which knows no panel by its place or name. Exits 1 on any finding or console error.
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { join, resolve } from 'node:path';
import { AT, browser, built, Game, PAGE, saves, sideBySide } from './check/kit.mjs';
import { survey } from './check/survey.mjs';

const USUAL = '838x870,960x870,1680x900,1920x1080';
const ALL = `${USUAL},1707x769,1680x870,1280x720,1024x700,853x640,835x555,800x540`;
const given = (i, or) => (process.argv[i] && !['all', '-'].includes(process.argv[i]) ? process.argv[i] : or);
const wanted = given(2, '').split(',').filter(Boolean);
const sizes = (process.argv[3] === 'all' ? ALL : given(3, 'usual').replace('usual', USUAL)).split(',').map((s) => s.split('x').map(Number));
const out = given(4, '') && resolve(given(4, ''));
const file = resolve(given(5, PAGE));
if (out) mkdirSync(out, { recursive: true });
if (file === resolve(PAGE)) built();
/**
 * The letters are not those of the player's computer, so words count as fitting only with some room to spare: the page gets
 * the letters of this machine under the name it asks for first, this much wider. FIT_ROOM=0 = just as they are.
 */
const ROOM = Number(process.env.FIT_ROOM ?? 8);
const HANGUL = 'U+1100-11FF,U+3000-303F,U+3130-318F,U+AC00-D7AF';
const face = (local, weight, range) => `@font-face { font-family: Pretendard; font-weight: ${weight}; src: local('${local}'); size-adjust: ${100 + ROOM}%; ${range ? `unicode-range: ${range};` : ''} }`;
const LETTERS = [face('Inter Regular', '100 500'), face('Inter SemiBold', '600'), face('Inter Bold', '700 900'), face('WenQuanYi Zen Hei', '100 900', HANGUL)].join('\n');
/** What lies over the game on purpose, and what comes and goes over the rest: see tools/check/survey.mjs. */
const HOW = { covers: '.cover, #menu, #table, #measure, [role=dialog]', lively: '#tip, #say, .waySign, [aria-live]', roomy: { width: 1280, height: 700 } };
/** Known of the usual arrangement and left as it is. */
const KNOWN = [];

const findings = new Map();
const known = new Set();
const shares = new Map();
let looks = 0;

/** One part: a page, and what is opened in it one after the other. */
class Part {
  constructor(name, game) {
    Object.assign(this, { name, game, page: game.page });
  }

  note(state, where, what) {
    const [w, h] = where.split(/[x ]/).map(Number);
    if (w >= HOW.roomy.width && h >= HOW.roomy.height && KNOWN.some((x) => x.test(what))) return known.add(what);
    const found = findings.get(what) ?? { states: new Set(), sizes: new Set() };
    found.states.add(`${this.name}${state && `: ${state}`}`);
    if (where) found.sizes.add(where);
    findings.set(what, found);
  }

  /** The present state at every size, in both languages. */
  async measure(state) {
    const { game, page } = this;
    await page.mouse.move(640, 360);
    for (const language of ['ko', 'en']) {
      if ((await page.evaluate(() => document.documentElement.lang)) !== language) {
        const open = await page.evaluate(() => document.querySelector('[data-drawer].on')?.dataset.drawer);
        await page.evaluate((s) => document.querySelector(s).click(), AT.language);
        await game.settled();
        if (open) await page.evaluate((id) => document.querySelector(`[data-drawer="${id}"]:not(.on)`)?.click(), open);
      }
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await game.settled(100);
        const { bad, free } = await page.evaluate(survey, HOW);
        looks++;
        for (const what of bad) this.note(state, `${width}x${height} ${language}`, what);
        if (language === 'ko') shares.set(`${width}x${height}`, [...(shares.get(`${width}x${height}`) ?? []), [free, `${this.name}, ${state}`]]);
        if (out) await page.screenshot({ path: join(out, `${this.name}-${state}-${width}x${height}-${language}.png`.replaceAll(' ', '-')) });
      }
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate((s) => document.documentElement.lang !== 'ko' && document.querySelector(s).click(), AT.language);
    await game.settled();
  }

  /** Opens one thing, looks at it and goes back. */
  async open(state, act, back = () => this.game.free()) {
    try {
      await act();
      await this.measure(state);
    } catch (e) {
      this.note(state, '', `cannot be opened: ${e.message.split('\n')[0]}`);
    }
    await back();
  }

  /** All drawers of the build window, which an open card or window gives way to. */
  async drawers(state = '') {
    await this.game.press(AT.build);
    const ids = await this.page.evaluate(() => [...document.querySelectorAll('[data-drawer]')].map((e) => e.dataset.drawer));
    if (ids.length === 0) this.note(`${state}build window`, '', 'has no drawers');
    for (const id of ids) {
      await this.open(`${state}drawer ${id}`, () => this.page.evaluate((x) => document.querySelector(`[data-drawer="${x}"]:not(.on)`)?.click(), id), async () => {});
    }
    await this.game.press(AT.build);
  }

  /** The generator's card, by a click on the generator: the lever, the way to drive and the shares of power are there. */
  async generator(state) {
    await this.open(state, async () => {
      await this.game.heart();
      if (!(await this.game.sees(AT.lever))) throw new Error('there is no lever in the card');
    });
  }

  /** Plays on until no otter stands at a tile, and halts at that very moment. */
  async leaves(tile) {
    const { game } = this;
    await game.press('[data-speed="12"]');
    await game.pause(false);
    await game.until('the otter there leaves', `(w, { tile, pause }) => {
      const { width } = w.state.map;
      if (w.state.battle.otters.some((o) => Math.abs(o.x - (tile % width)) + Math.abs(o.y - Math.floor(tile / width)) <= 1)) return false;
      if (!document.querySelector(pause).classList.contains('on')) document.querySelector(pause).click();
      return true;
    }`, { seconds: 30, arg: { tile, pause: AT.pause } });
    await game.settled();
  }

  /** The panel of one thing of every kind that is there, by a click on it, with all its pages. */
  async things(only, [nth, of] = [0, 1]) {
    const { game } = this;
    const { state } = await game.world();
    const b = state.battle;
    const { width } = state.map;
    const kinds = new Map();
    const add = (kind, tile) => kinds.has(kind) || (only && !only.test(kind)) || kinds.set(kind, Number(tile));
    // The generator in its middle, where nobody ever stands.
    for (const o of b.objects) add(o.def, o.def === 'heart' ? o.tile + width + 1 : o.tile);
    for (const [tile, m] of Object.entries(state.map.mount)) add(m.wrecked ? `wreck of ${m.def}` : m.def, tile);
    for (const [tile, w] of Object.entries(state.map.base)) if (!state.map.mount[tile]) add(w.wrecked ? `wreck of ${w.def}` : w.def, tile);
    for (const [tile, c] of Object.entries(b.crops)) add(`crop ${c.def}`, tile);
    for (const j of b.jobs) add(`plan ${j.def || j.kind}`, j.tile);
    // An otter that stands there is what the click means: what has one comes last, when it has gone.
    const stands = (tile) => b.otters.some((o) => Math.abs(o.x - (tile % width)) + Math.abs(o.y - Math.floor(tile / width)) <= 1);
    const mine = [...kinds].filter((_, i) => i % of === nth);
    const later = new Set(only ? [] : mine.filter(([, tile]) => stands(tile)).map(([kind]) => kind));
    for (const [kind, tile] of [...mine.filter(([kind]) => !later.has(kind)), ...mine.filter(([kind]) => later.has(kind))]) {
      await this.open(`panel of ${kind}`, async () => {
        if (later.has(kind)) await this.leaves(tile);
        await game.click(tile);
        if (!(await game.sees(AT.info))) throw new Error('a click on it opens no panel');
      }, () => game.free());
    }
  }
}

const parts = {
  title: {
    takes: 2,
    play: (p) => p.measure('title'),
  },
  peace: {
    save: 'settled',
    takes: 5,
    play: async (p) => {
      await p.game.hurry(0);
      await p.game.pause(false);
      await p.game.settled(1000);
      await p.game.pause(true);
      await p.measure('peace');
      await p.open('dark era window', () => p.game.press(AT.era), () => p.game.press(AT.era));
      await p.open('goods the other way', () => p.game.press(AT.stockFold), () => p.game.press(AT.stockFold));
      await p.generator('generator');
      await p.drawers();
    },
  },
  call: {
    save: 'calls',
    takes: 2,
    play: async (p) => {
      await p.measure('somebody calls');
      await p.open('the call', () => p.game.press('[data-chip="call"]'), () => p.page.keyboard.press('Escape'));
    },
  },
  four: {
    save: 'four',
    takes: 2,
    play: async (p) => {
      await p.measure('a crew of four');
      for (const [name, key] of [['work table of four', 'KeyT'], ['the recorder in the log', 'KeyJ']]) await p.open(name, () => p.page.keyboard.press(key), () => p.page.keyboard.press(key));
    },
  },
  first: {
    press: AT.start,
    takes: 3,
    play: async (p) => {
      await p.game.settled(400);
      await p.game.pause(true);
      await p.measure('first minute');
      // The whole list, where a small window cuts it.
      await p.page.setViewportSize({ width: 835, height: 555 });
      await p.game.settled(200);
      if (await p.page.locator(`${AT.guide}.cut`).count()) await p.open('whole list', () => p.game.press(AT.guide));
    },
  },
  windows: {
    save: 'benches',
    takes: 6,
    play: async (p) => {
      const { game } = p;
      await p.open('options', () => game.press(AT.options), async () => {});
      await p.open('saves', async () => {
        await game.press(AT.save);
        await game.press(AT.loads);
      }, () => game.press(AT.loadsBack));
      if (await game.sees(AT.title)) await game.press(AT.options);
      await p.open('table of work', () => game.press(AT.table));
      // Some of its lines are there only with a smelter and ore.
      await p.open('dark era window with a smelter', () => game.press(AT.era), () => game.press(AT.era));
      await p.open('research', () => game.press(AT.research));
      await p.open('diary', async () => {
        await game.press(AT.options);
        await game.press(AT.log);
      });
      await p.open('title with a save', async () => {
        await game.press(AT.options);
        await game.press(AT.title);
      }, async () => {});
      await p.open('question about a new game', () => game.press(AT.start), async () => {});
      await p.open('choosing three otters', () => game.press(AT.freshYes), async () => {});
    },
  },
  otters: {
    save: 'benches',
    takes: 4,
    play: async (p) => {
      const card = '[data-otter]';
      await p.open('otter', () => p.game.press(card), async () => {});
      for (const id of await p.page.evaluate(() => [...document.querySelectorAll('[data-tab]')].map((e) => e.dataset.tab))) {
        await p.open(`otter, page ${id}`, () => p.game.press(`[data-tab="${id}"]`), async () => {});
      }
      await p.open('otter with an order', () => p.things(/^workbench$/), async () => {});
      await p.game.key('Escape');
      // With nothing left to close the key opens the menu, which may lie over the cards of the otters.
      if (await p.game.sees('#menu')) await p.game.key('Escape');
      await p.game.press(card);
    },
  },
  things: { save: 'benches', takes: 7, play: (p) => p.things(undefined, [0, 2]) },
  things2: { save: 'benches', takes: 7, play: (p) => p.things(undefined, [1, 2]) },
  walls: { save: 'tier2', takes: 9, play: (p) => p.things(/wall|door|heart|rig|turret|crop/i) },
  goods: {
    save: 'benches',
    takes: 6,
    play: async (p) => {
      const goods = await p.page.evaluate(() => [...document.querySelectorAll('[data-product]')].filter((e) => e.checkVisibility() && !e.closest('#work')).map((e) => e.dataset.product));
      for (const item of [...new Set(goods)]) await p.open(`panel of ${item}`, () => p.game.press(`[data-product="${item}"]`));
    },
  },
  alarm: {
    press: AT.startRaid,
    takes: 5,
    play: async (p) => {
      const { game } = p;
      await game.hurry();
      await game.press('[data-speed="12"]');
      await game.until('the alarm', (w) => w.state.battle.raid !== null);
      // What is said at that moment is gone after three seconds.
      await game.pause(true);
      await p.measure('alarm');
      // The alarm leads to the generator, where the lever is.
      await p.open('generator at the alarm', () => game.press('[data-chip="raid"]'));
    },
  },
  raid: {
    save: 'raid',
    takes: 9,
    play: async (p) => {
      const { game } = p;
      await p.measure('raid');
      await p.drawers('raid and ');
      await p.open('generator in a raid', () => game.press('[data-chip="raid"]'));
      await p.open('otter in a raid', () => game.press('[data-otter]'));
    },
  },
  beaten: {
    save: 'benches',
    takes: 5,
    play: async (p) => {
      const { game, page } = p;
      await game.send({ type: 'debug.raid', count: 3 });
      await p.game.playOut('the end of a small raid', (w) => w.state.battle.raid === null && w.state.battle.records.length > 0);
      await game.pause(true);
      await p.measure('after the raid');
      for (const id of await page.evaluate(() => [...document.querySelectorAll('[data-chip]')].map((e) => e.dataset.chip))) await p.open(`alarm ${id}`, () => game.press(`[data-chip="${id}"]`));
    },
  },
  lost: {
    save: 'settled',
    takes: 3,
    play: async (p) => {
      const { game } = p;
      await game.send({ type: 'debug.raid', count: 150 });
      await game.playOut('the end', (w) => w.over !== null, { lever: false });
      await p.measure('lost');
    },
  },
  leave: {
    save: 'dusk',
    takes: 5,
    play: async (p) => {
      await p.measure('time to leave');
      await p.open('time to leave, dark era window', () => p.game.press(AT.era), () => p.game.press(AT.era));
      await p.generator('time to leave, generator');
      await p.drawers('time to leave and ');
    },
  },
  dark: {
    save: 'dark',
    takes: 6,
    play: async (p) => {
      const { game } = p;
      await p.measure('dark');
      await p.drawers('dark and ');
      await p.open('dark, otter', () => game.press('[data-otter]'));
      await p.generator('dark, generator');
      // Standing still: the grace, and at last the end.
      await game.pause(false);
      await game.heart();
      await game.press(AT.drive);
      await game.until('the grace', (w) => w.state.battle.era.grace >= 0);
      await game.pause(true);
      await p.measure('grace');
      await game.playOut('the end', (w) => w.over !== null);
      await p.measure('swallowed');
    },
  },
  light: { save: 'light', takes: 2, play: async (p) => p.measure('the light') },
  speed: {
    press: AT.start,
    takes: 1,
    play: async (p) => {
      // The real one takes a minute of drawing; this is its page with long words (src/ui/measure.ts).
      await p.page.evaluate(() => {
        const box = document.getElementById('measure');
        box.hidden = false;
        const row = (cells, tag = 'td') => `<tr>${cells.map((c, i) => `<${i ? tag : 'th'}>${c}</${i ? tag : 'th'}>`).join('')}</tr>`;
        box.firstElementChild.innerHTML = `<h2>속도 재기 결과</h2><p>1680 x 870 · 1.00 · ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)</p><table>${row(['', 'frames a second', 'slowest', 'script', 'card'], 'th')}${row(['The full picture, 40 monsters · low quality', '60', '41', '12.4 ms', '10.1 ms']).repeat(5)}</table><p>Click to close</p>`;
      });
      await p.measure('result of the measuring');
    },
  },
};

const began = Date.now();
const chosen = Object.entries(parts).filter(([name]) => wanted.length === 0 || wanted.includes(name)).map(([name, part]) => ({ name, ...part }));
if (chosen.length === 0) throw new Error(`no such part: ${Object.keys(parts).join(', ')}`);
const [made, b] = await Promise.all([saves(chosen.flatMap((p) => p.save ?? [])), browser()]);
await sideBySide(chosen, async ({ name, save, press, play }) => {
  const from = Date.now();
  const game = await Game.open(b, { file });
  const part = new Part(name, game);
  try {
    await game.begin({ save: save && made[save], press });
    if (ROOM > 0) {
      await game.page.addStyleTag({ content: LETTERS });
      const there = await game.page.evaluate(async () => {
        const all = [...document.fonts];
        await Promise.allSettled(all.map((x) => x.load('가a')));
        return all.filter((x) => x.status === 'loaded').length;
      });
      if (there < 4) throw new Error('this machine has other letters than Inter and WenQuanYi Zen Hei: name its own in LETTERS, or FIT_ROOM=0');
    }
    await game.page.evaluate(() => globalThis.nightMachine.rare(500));
    await play(part);
  } catch (e) {
    part.note('', '', `the part broke off: ${e.message.split('\n')[0]}`);
  }
  for (const what of new Set(game.trouble)) part.note('', '', what);
  await game.close();
  console.log(`-- ${name}: ${((Date.now() - from) / 1000).toFixed(1)} s`);
}, Number(process.env.CHECK_JOBS) || 2 * cpus().length);
await b.close();

console.log('\nPart of the window that shows the game, least first:');
for (const [size, list] of shares) console.log(`  ${size}: ${list.sort((p, q) => p[0] - q[0]).slice(0, 3).map(([free, state]) => `${free}% (${state})`).join(', ')}`);
for (const what of [...known].sort()) console.log(`known ${what}`);
console.log(`\n${looks} looks in ${((Date.now() - began) / 1000).toFixed(0)} s, ${findings.size} finding(s)`);
for (const [what, { states, sizes: at }] of [...findings].sort(([p], [q]) => p.localeCompare(q))) {
  const [first, ...rest] = states;
  console.log(`FAIL ${what}  [${[...at].sort().join(', ') || 'any size'}] in ${first}${rest.length ? ` and ${rest.length} more` : ''}`);
}
process.exit(findings.size === 0 ? 0 : 1);
