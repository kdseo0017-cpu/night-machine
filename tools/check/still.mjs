// Pictures with the clock and the dice held still: the same page and the same scene give the same picture, pixel for pixel.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AT, browser, Game, root } from './kit.mjs';

/**
 * The scenes. `save` is one of tools/scenes.ts; `look` = tiles in the height of the picture, and its middle, counted
 * from the corner of the core; `open` is pressed first; `panels` = the panels are in the picture too. `bright`: the brightest
 * twentieth of the picture reaches at least this much of 255, about half of what it was when the scene was made.
 */
export const PICTURES = {
  base: { save: 'benches', look: [11, 4.5, 4.5], bright: 80, shows: 'a base by day from near: benches, racks, beds, otters' },
  walls: { save: 'tier2', look: [15, 9, 4.5], bright: 80, shows: 'two modules, the second generator, walls of every step' },
  raid: { save: 'raid', look: [16, 8, 5.5], bright: 40, shows: 'a raid at night with shelled monsters, shots, flames, searchlights' },
  raidLight: { save: 'raid', look: [16, 8, 5.5], quality: 'light', bright: 40, shows: 'the same in the light picture' },
  plain: { save: 'raid', look: [16, 8, 5.5], picture: 'plain', bright: 45, shows: 'the same in the plain picture' },
  driving: { save: 'driving', look: [26, 4.5, 4.5], bright: 80, shows: 'the machine under way by day: tracks, ruts, dust' },
  dark: { save: 'dark', look: [22, 4.5, 4.5], bright: 55, shows: 'under way in the dark era' },
  baseLight: { save: 'benches', look: [11, 4.5, 4.5], quality: 'light', bright: 80, shows: 'the base by day in the light picture' },
  drivingLight: { save: 'driving', look: [26, 4.5, 4.5], quality: 'light', bright: 80, shows: 'under way by day in the light picture' },
  darkLight: { save: 'dark', look: [22, 4.5, 4.5], quality: 'light', bright: 45, shows: 'under way in the dark era in the light picture' },
  windows: { save: 'benches', look: [20, 4.5, 4.5], size: [838, 870], open: [AT.table], panels: true, bright: 75, shows: 'a small window with the panels and the table of work' },
};
const SIZE = [1280, 720];
/** Pictures that are played unseen before the first drawn one: long enough for lamps, shots and tracks to be there. */
const UNSEEN = 45;
const DRAWN = 3;
const TURN = 1 / 30;

/** Runs in the page before its own script. Nobody turns the pictures but `film`, and time passes only when it is told to. */
const still = () => {
  let now = 1000;
  let dice = 1;
  let [begun, done] = [0, 0];
  const bitmap = globalThis.createImageBitmap.bind(globalThis);
  performance.now = () => now;
  Date.now = () => 1.7e12 + now;
  globalThis.requestAnimationFrame = () => 0;
  // Sounds roll the same dice, and begin when the machine is ready for them.
  delete globalThis.AudioContext;
  Math.random = () => {
    dice = (dice + 0x6d2b79f5) | 0;
    let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // The baked fire is unpacked beside the page: nobody films before it is there. Always in the order it was asked for,
  // since what comes first is drawn first.
  let line = Promise.resolve();
  globalThis.createImageBitmap = (...args) => {
    begun++;
    const mine = bitmap(...args);
    const turn = line.then(() => mine).finally(() => done++);
    line = turn.catch(() => {});
    return turn;
  };
  globalThis.still = { pass: (ms) => { now += ms; }, roll: () => { dice = 1; }, unpacked: () => [begun, done] };
};

/**
 * Runs in the page before its own script as well: asks after every shader whether the card took it, in every quality. The game
 * itself does not ask in the light one, for it makes a slow computer wait; there a broken shader only leaves a hole.
 */
const watched = () => {
  const all = new Set();
  const { getContext } = HTMLCanvasElement.prototype;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const gl = getContext.apply(this, args);
    if (gl && 'linkProgram' in gl) all.add(gl);
    return gl;
  };
  const { linkProgram } = WebGL2RenderingContext.prototype;
  WebGL2RenderingContext.prototype.linkProgram = function (program) {
    linkProgram.call(this, program);
    if (this.getProgramParameter(program, this.LINK_STATUS) || this.isContextLost()) return;
    const said = this.getAttachedShaders(program).map((x) => this.getShaderInfoLog(x)).filter(Boolean).join(' ') || this.getProgramInfoLog(program);
    console.error(`the card refuses a shader: ${said.replace(/\s+/g, ' ').slice(0, 300)}`);
  };
  /** What is wrong with the drawing itself. */
  globalThis.drawing = () => [...all].flatMap((gl) => {
    if (gl.isContextLost()) return ['the picture is lost: the page has no graphics any more'];
    const error = gl.getError();
    return error === 0 ? [] : [`the card refused something that was drawn (error ${error})`];
  });
};

async function baked(page) {
  for (let calm = 0, turn = 0; calm < 4 && turn < 600; turn++) {
    const [begun, done] = await page.evaluate(() => globalThis.still.unpacked());
    calm = begun === done ? calm + (begun > 0 ? 1 : 0.4) : 0;
    await page.waitForTimeout(50);
  }
}

/** Takes one picture. Gives the png, what the painter counted, and what went wrong. */
export async function take(file, name, save) {
  const { look, size: [width, height] = SIZE, quality = 'high', picture = 'look', open = [], panels = false } = PICTURES[name];
  const b = await browser();
  try {
    const game = await Game.open(b, { width, height, quality, picture, file });
    const { page } = game;
    await page.evaluate((text) => localStorage.setItem('night-machine-save', text), save);
    await page.addInitScript(still);
    if (picture === 'look') await page.addInitScript(watched);
    await game.visit();
    await baked(page);
    if (!panels) await page.addStyleTag({ content: 'body * { visibility: hidden } #view, #view * { visibility: visible }' });
    for (const press of [AT.goOn, ...open, AT.pause]) await page.evaluate((what) => document.querySelector(what).click(), press);
    const counts = await page.evaluate(async ([where, unseen, drawn, turn]) => {
      const { still: s, nightMachine: n } = globalThis;
      s.roll();
      n.look(...where);
      for (let i = 0; i < unseen + drawn; i++) {
        s.pass(turn * 1000);
        n.film(turn, i < unseen);
        // What waits for the end of a turn gets its turn, as between two pictures of the running game.
        await new Promise((done) => setTimeout(done, 0));
      }
      return n.painter();
    }, [look, UNSEEN, DRAWN, TURN]);
    const wrong = picture === 'look' ? await page.evaluate(() => globalThis.drawing()) : [];
    const png = await page.screenshot({ animations: 'disabled' });
    await game.close();
    return { png, counts, trouble: [...game.trouble, ...wrong] };
  } finally {
    await b.close();
  }
}

/** As `take`, but a picture of the same page and save that was taken before is not taken again. */
export async function taken(file, name, save, dir = join(root, 'dist', 'look', 'pictures')) {
  const hash = createHash('sha1').update(readFileSync(new URL(import.meta.url))).update(readFileSync(file)).update(save).update(name);
  const at = join(dir, `${name}-${hash.digest('hex').slice(0, 12)}`);
  if (existsSync(`${at}.json`)) return { png: readFileSync(`${at}.png`), ...JSON.parse(readFileSync(`${at}.json`, 'utf8')) };
  const { png, counts, trouble } = await take(file, name, save);
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${at}.png`, png);
  writeFileSync(`${at}.json`, JSON.stringify({ counts, trouble }));
  return { png, counts, trouble };
}
