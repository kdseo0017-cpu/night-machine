// What the checks in the browser share: saves to begin with, a page with or without pictures, and jobs side by side.
//
// `blind` = the page runs whole (rules, panels, mouse, keys, what lies under a pixel), but no picture is drawn until one
// is asked for. It is a switch of the developer mode (`#dev&blind` in the address), so no player meets it.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** The page that is checked: the built one, or another by CHECK_PAGE in the environment (tools/check/faults.mjs). */
export const PAGE = process.env.CHECK_PAGE ?? join(root, 'dist', 'night-machine.html');
/** Nobody checks yesterday's page by mistake: it has to be younger than every file it is made of. */
export function built() {
  if (process.env.CHECK_PAGE) return;
  const page = existsSync(PAGE) ? statSync(PAGE).mtimeMs : 0;
  const newer = readdirSync(join(root, 'src'), { recursive: true }).filter((f) => !f.endsWith('.test.ts')).map((f) => join(root, 'src', f)).find((f) => statSync(f).isFile() && statSync(f).mtimeMs > page);
  if (newer) throw new Error(`the built page is older than ${newer.slice(root.length + 1)}: npm run build`);
}
const BLANK = join(root, 'dist', 'blank.html');
const run = promisify(execFile);

/** How the checks find what they press. Everything else is found by role and by data attributes: a new frame of the screen changes this list at most. */
export const AT = {
  start: '#start',
  startLast: '#startLast',
  startRaid: '#startRaid',
  goOn: '#goOn',
  freshYes: '#freshYes',
  fresh: '#fresh',
  /** The screen on which the three otters of a new game are chosen, and its button to begin. */
  choose: '#choose',
  begin: '#choose [data-act="begin"]',
  pause: '#pause',
  options: '#options',
  language: '#language',
  lever: '#lever',
  drive: '#drive',
  era: '#era',
  guide: '#guide',
  info: '#info',
  title: '#toTitle',
  save: '#saveNow',
  loads: '#openLoads',
  loadsBack: '#loadsBack',
  table: '#openTable',
  build: '#openBuild',
  research: '#openResearch',
  stockFold: '#stockFold',
  log: '#openLog',
  result: '#result',
  file: '#file',
};

export async function browser() {
  const { chromium } = createRequire(import.meta.url)('playwright');
  return chromium.launch();
}

/**
 * Of what the checks keep in `dir`, only the last three used stay; what `group` gives the same word counts together, and
 * what it gives nothing for is not theirs and stays. Another check may be at it: nothing goes within an hour of its last use.
 */
export function tidy(dir, group, now = Date.now()) {
  const groups = new Map();
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    const word = group(name);
    if (word) groups.set(word, [...(groups.get(word) ?? []), { at: join(dir, name), used: statSync(join(dir, name)).mtimeMs }]);
  }
  const gone = [...groups.values()].flatMap((all) => all.sort((p, q) => q.used - p.used).slice(3)).filter(({ used }) => now - used > 3600e3);
  for (const { at } of gone) rmSync(at, { recursive: true, force: true });
  return gone.length;
}
/** Marks it as used just now. */
export const use = (at) => utimesSync(at, new Date(), new Date());

/** `bench-four` is the scene `four` of the bench of the look (tools/look-scenes.ts), so that there is one of each. */
const BENCH = 'bench-';
/**
 * The saves by name (tools/scenes.ts), made side by side. They are kept under a name that says which rules made them, so
 * the second run finds them ready.
 */
export async function saves(names, tool = join(root, 'dist', 'tools', 'scenes.mjs'), dir = join(root, 'dist', 'scenes')) {
  const from = (name) => join(dirname(tool), name.startsWith(BENCH) ? 'look-scenes.mjs' : 'scenes.mjs');
  const made = await Promise.all(
    [...new Set(names)].map(async (name) => {
      const maker = from(name);
      if (!existsSync(maker)) throw new Error(`${maker} is missing: npm run build`);
      const kept = join(dir, createHash('sha1').update(readFileSync(maker)).digest('hex').slice(0, 12));
      mkdirSync(kept, { recursive: true });
      use(kept);
      const file = join(kept, `${name}.json`);
      if (!existsSync(file)) {
        // Another check may be making the same one: each writes into a place of its own, and the name is given at the end.
        const own = mkdtempSync(join(kept, `${name}-`));
        const called = name.startsWith(BENCH) ? name.slice(BENCH.length) : name;
        await run(process.execPath, [maker, own, called]);
        renameSync(join(own, `${called}.json`), file);
        rmSync(own, { recursive: true, force: true });
      }
      return [name, readFileSync(file, 'utf8')];
    }),
  );
  tidy(dir, (name) => /^[0-9a-f]{12}$/.test(name) && (readdirSync(join(dir, name)).some((x) => x.startsWith(BENCH)) ? 'bench' : 'scenes'));
  return Object.fromEntries(made);
}

/** Does the jobs side by side, the longest first when they say how long they take. */
export async function sideBySide(jobs, work, many = Number(process.env.CHECK_JOBS) || cpus().length) {
  const left = [...jobs].sort((a, b) => (b.takes ?? 0) - (a.takes ?? 0));
  await Promise.all(Array.from({ length: Math.min(many, left.length) }, async () => {
    for (let job = left.shift(); job; job = left.shift()) await work(job);
  }));
}

/**
 * A page of its own, with a storage of its own. `picture` is blind, look or plain; `save` is opened with "continue",
 * else `press` starts a game, else the title stays.
 */
export class Game {
  constructor(page, { picture = 'blind', seed = 8, file = PAGE, quality = 'high' }) {
    Object.assign(this, { page, picture, seed, file, quality });
    this.trouble = [];
    page.on('console', (m) => (m.type() === 'error' || /INVALID_|program not valid|shader error/i.test(m.text())) && this.trouble.push(`console: ${m.text()}`));
    page.on('pageerror', (e) => this.trouble.push(`page: ${e.message}`));
    page.context().on('request', (r) => !/^(file|blob|data):/.test(r.url()) && this.trouble.push(`outside request: ${r.url()}`));
  }

  static async open(b, { width = 1280, height = 720, scale = 1, ...more } = {}) {
    const context = await b.newContext({ viewport: { width, height }, deviceScaleFactor: scale, acceptDownloads: true });
    const game = new Game(await context.newPage(), more);
    // All pages from the disk share one storage. (Written by a script that runs before the page's own, it can make this
    // Chromium open the file with a second, empty storage.)
    await game.blank();
    await game.page.evaluate((o) => localStorage.setItem('night-machine-options', JSON.stringify(o)), { painter: more.picture === 'plain' ? 'plain' : 'look', quality: game.quality });
    return game;
  }

  close() {
    return this.page.context().close();
  }

  /** An empty page with the storage of the game: to put a save there costs no start of the game. */
  async blank() {
    mkdirSync(join(root, 'dist'), { recursive: true });
    if (!existsSync(BLANK)) writeFileSync(BLANK, '<!doctype html><title>blank</title>');
    await this.page.goto(`file://${BLANK}`);
  }

  async visit() {
    await this.page.goto('about:blank');
    await this.page.goto(`file://${this.file}#seed=${this.seed}&dev${this.picture === 'blind' ? '&blind' : ''}`);
  }

  /** The title, or a game: from one of the saves, or from a button of the title. */
  async begin({ save, press } = {}) {
    if (save) {
      await this.blank();
      await this.page.evaluate((text) => {
        for (const key of Object.keys(localStorage)) if (key !== 'night-machine-options') localStorage.removeItem(key);
        localStorage.setItem('night-machine-save', text);
      }, save);
    }
    await this.visit();
    await this.frames(3);
    if (save || press) await this.press(save ? AT.goOn : press);
    if (await this.sees(AT.freshYes)) await this.press(AT.freshYes);
    if (await this.sees(AT.begin)) await this.press(AT.begin);
  }

  /** Waits for so many turns of the page. */
  frames(count) {
    return this.page.evaluate((n) => new Promise((done) => {
      const next = () => (n-- > 0 ? requestAnimationFrame(next) : done());
      next();
    }), count);
  }

  /** Until the panels have looked at the state again: they do it every 80 ms. */
  async settled(ms = 90) {
    await this.page.evaluate((wait) => new Promise((done) => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(done)), wait))), ms);
  }

  sees(selector) {
    return this.page.locator(selector).first().isVisible();
  }

  /** Presses the middle of a thing with the real mouse. */
  async press(selector) {
    await this.page.locator(selector).first().click({ timeout: 5000 });
    await this.settled();
  }

  async key(name) {
    await this.page.keyboard.press(name);
    await this.settled();
  }

  /** As text: handing the world over thing by thing takes ten times as long. */
  async world() {
    return JSON.parse(await this.page.evaluate(() => JSON.stringify(globalThis.nightMachine.world())));
  }

  send(command) {
    return this.page.evaluate((c) => globalThis.nightMachine.send(c), command);
  }

  paused() {
    return this.page.evaluate((s) => document.querySelector(s).classList.contains('on'), AT.pause);
  }

  async pause(on = true) {
    if ((await this.paused()) !== on) await this.press(AT.pause);
  }

  /** Middle of a tile of the map on screen. */
  at(x, y) {
    return this.page.evaluate(([a, b]) => globalThis.nightMachine.screenOf(a + 0.5, b + 0.5), [x, y]);
  }

  /** Clicks a tile of the map, by its number. */
  async click(tile, button = 'left') {
    const { width } = (await this.world()).state.map;
    const p = await this.at(tile % width, Math.floor(tile / width));
    await this.page.mouse.move(p.x, p.y);
    await this.page.mouse.click(p.x, p.y, { button });
    await this.settled();
  }

  /** Closes whatever card or menu is open. With none open the key would open the menu. */
  async free() {
    for (let i = 0; i < 4 && ((await this.sees(AT.info)) || (await this.sees('#menu')) || (await this.sees('#table'))); i++) await this.key('Escape');
  }

  /** Opens the generator's card by a click on it, wherever the machine is. */
  async heart() {
    await this.free();
    await this.key('c');
    const { state } = await this.world();
    const { tile } = state.battle.objects.find((o) => o.def === 'heart');
    // Its middle: it is three tiles wide and high.
    await this.click(tile + state.map.width + 1);
  }

  /** At the fastest speed the page plays on for so many milliseconds more in every frame: hours pass in a moment. */
  hurry(ms = 12) {
    return this.page.evaluate((n) => globalThis.nightMachine.hurry(n), ms);
  }

  /** Until the world is as wanted. `test` runs in the page, with the world and `arg`. */
  async until(what, test, { seconds = 60, arg } = {}) {
    try {
      await this.page.waitForFunction(`(${test})(globalThis.nightMachine.world(), ${JSON.stringify(arg) ?? 'undefined'})`, null, { timeout: seconds * 1000, polling: 30 });
    } catch (e) {
      throw new Error(`${/Timeout/.test(e.message) ? 'timed out' : e.message.split('\n')[0]}: ${what}`);
    }
  }

  /** Plays on as fast as it goes until the world is as wanted. The lever follows the raids, unless `lever` is false. */
  async playOut(what, test, { seconds = 60, lever = true } = {}) {
    const { page } = this;
    await this.hurry();
    for (const end = Date.now() + seconds * 1000; ; await this.frames(3)) {
      const { done, on, clock, moves } = await page.evaluate(([wanted, stands]) => {
        const w = globalThis.nightMachine.world();
        const { raid, leverDown } = w.state.battle;
        return { done: (0, eval)(`(${wanted})`)(w) || w.over !== null, on: document.querySelector(stands).classList.contains('on'), clock: document.querySelector('[data-speed="12"]').classList.contains('on'), moves: (raid !== null) !== leverDown };
      }, [String(test), AT.pause]);
      if (done) break;
      if (Date.now() > end) throw new Error(`timed out: ${what}`);
      // By key: a button may be covered at this very moment by the window that ends it all.
      if (lever && moves) await page.keyboard.press('l');
      if (!clock) await page.keyboard.press('4');
      if (on) await page.keyboard.press(' ');
    }
    await this.hurry(0);
    await this.settled(300);
  }
}
