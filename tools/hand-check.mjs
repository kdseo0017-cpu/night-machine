// Plays the rule of the pointer in a real browser with the real mouse: the left button chooses, the right one gives orders.
//   npm run build && node tools/hand-check.mjs [sizes=838x870,1920x1080] [painter=plain] [outDir=dist/hand]
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. Under a minute for the plain painter.
// Exits 1 on anything that is not so, on a console error, and when the browser's own menu could have opened.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const sizes = (process.argv[2] ?? '838x870,1920x1080').split(',').map((s) => s.split('x').map(Number));
const painter = process.argv[3] ?? 'plain';
const out = resolve(process.argv[4] ?? join(root, 'dist', 'hand'));
mkdirSync(out, { recursive: true });
/** Tiles of the largest things; for all others two by two leaves room enough. */
const SIZES = { heart: [3, 3], gearRack: [4, 1] };
let failed = 0;
const browser = await chromium.launch();
for (const [width, height] of sizes) {
  const tag = `${painter}-${width}x${height}`;
  const expect = (ok, text) => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${tag} ${text}`);
  };
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.on('console', (m) => (m.type() === 'error' || /INVALID_|program not valid|shader error/i.test(m.text())) && expect(false, `console: ${m.text()}`));
  page.on('pageerror', (e) => expect(false, `page: ${e.message}`));
  const wait = (ms) => page.waitForTimeout(ms);
  /** The view glides back to the machine. */
  const toMachine = async () => {
    await page.keyboard.press('c');
    await page.waitForFunction(() => !globalThis.nightMachine.gliding());
  };
  await page.goto(`file://${join(root, 'dist', 'night-machine.html')}#seed=8&dev`);
  await page.evaluate((p) => localStorage.setItem('night-machine-options', JSON.stringify({ painter: p, lang: 'en' })), painter);
  await page.reload();
  // Every menu that the browser was asked for, and whether the page held it back.
  await page.evaluate(() => {
    globalThis.menus = { asked: 0, open: 0 };
    addEventListener('contextmenu', (e) => setTimeout(() => (globalThis.menus.asked++, e.defaultPrevented || globalThis.menus.open++)), true);
  });
  // Without a graphics card the look takes a second for a picture: it draws now and then.
  if (painter === 'look') await page.evaluate(() => globalThis.nightMachine.rare(1500));
  await page.click('#startLast');
  if (await page.isVisible('#fresh')) await page.click('#freshYes');
  await wait(500);
  const world = () => page.evaluate(() => globalThis.nightMachine.world());
  const debug = (command) => page.evaluate((c) => globalThis.nightMachine.send(c), command);
  // The world is large: only what is asked for leaves the page.
  const mine = (id) => page.evaluate((i) => globalThis.nightMachine.world().state.battle.otters.find((o) => o.id === i), id);
  const across = (await world()).state.map.width;
  const spot = (tile) => page.evaluate(([x, y]) => globalThis.nightMachine.screenOf(x + 0.5, y + 0.5), [tile % across, Math.floor(tile / across)]);
  const click = async (tile, button = 'left') => {
    const p = await spot(tile);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    await page.mouse.click(p.x, p.y, { button });
    await wait(160);
  };
  /** Free floor of the core near which nobody stands, whose place on screen no panel covers. */
  const floors = async () => {
    const { state } = await world();
    const b = state.battle;
    const w = state.map.width;
    const out = [];
    for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) {
      const tile = (b.deck.y + y) * w + b.deck.x + x;
      const p = await spot(tile);
      const bare = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('#view') !== null, [p.x, p.y]);
      if (bare && !state.map.base[tile] && !b.crops[tile] && !b.jobs.some((j) => j.tile === tile) && b.objects.every((o) => { const [dx, dy] = [(tile % w) - (o.tile % w), Math.floor(tile / w) - Math.floor(o.tile / w)]; const [wide, high] = SIZES[o.def] ?? [2, 2]; return dx < 0 || dy < 0 || dx >= wide || dy >= high; }) && !b.otters.some((o) => Math.hypot(o.x - (tile % w), o.y - Math.floor(tile / w)) < 1.5)) out.push(tile);
    }
    return out;
  };
  const card = '#crew .mate >> nth=0';
  const picked = async () => (await page.locator('#crew .mate.picked').count()) === 1;
  const { id } = (await world()).state.battle.otters[0];
  const corner = () => page.evaluate(() => globalThis.nightMachine.screenOf(0, 0));
  const drag = async (tile, button, by = 30) => {
    const p = await spot(tile);
    await page.mouse.move(p.x, p.y, { steps: 3 });
    const from = await corner();
    await page.mouse.down({ button });
    const pressed = (await wait(120), await mine(id)).order;
    await page.mouse.move(p.x + by, p.y + by / 3, { steps: 6 });
    await page.mouse.up({ button });
    await wait(120);
    const to = await corner();
    return { pressed, moved: Math.round(Math.hypot(to.x - from.x, to.y - from.y)) };
  };
  await page.click('#pause');

  // ---- at work
  await page.click(card);
  let free = await floors();
  expect(free.length >= 6, `there is bare floor to click on (${free.length})`);
  await click(free[0], 'right');
  expect((await mine(id)).order === -1 && (await picked()) && (await page.textContent('#tip')).includes('Arm this otter first'), 'an otter at work is not sent, stays chosen, and the mouse says why');
  await page.screenshot({ path: join(out, `${tag}-1-arm-first.png`) });
  await wait(1700);
  expect(!(await page.isVisible('#tip')) || !(await page.textContent('#tip')).includes('Arm this'), 'the word is gone after a moment');
  expect((await drag(free[0], 'right')).moved >= 25, 'a right drag moves the picture');

  // ---- armed
  await debug({ type: 'otter.arm', otter: id, on: true });
  await toMachine();
  await wait(200);
  free = await floors();
  const slid = await drag(free[0], 'right');
  expect(slid.pressed === free[0], 'the order is there while the button is still down');
  expect((await mine(id)).order === free[0] && slid.moved === 0 && (await picked()), `a hand that slides 30 pixels loses nothing and moves nothing (${slid.moved})`);
  await page.mouse.move((await spot(free[1])).x, (await spot(free[1])).y);
  await wait(150);
  expect((await page.locator('#tip svg.mouse').count()) === 1 && (await page.textContent('#tip')).startsWith('Send '), 'the words beside the mouse carry the picture of the button');
  await page.mouse.down({ button: 'right' });
  await wait(60);
  await page.screenshot({ path: join(out, `${tag}-2-sent.png`) });
  await page.mouse.up({ button: 'right' });
  for (const state of ['paused', 'at 1x']) {
    if (state !== 'paused') await page.click('#pause');
    const goals = (await floors()).slice(0, 5);
    const places = [];
    for (const goal of goals) places.push(await spot(goal));
    const orders = [];
    const began = Date.now();
    for (const [i, p] of places.entries()) {
      await page.mouse.move(p.x, p.y);
      await page.mouse.click(p.x, p.y, { button: 'right' });
      await wait(40);
      orders.push((await mine(id)).order === goals[i]);
    }
    const took = Date.now() - began;
    expect(goals.length === 5 && orders.every(Boolean) && (took < 1000 || painter === 'look'), `five orders in ${took} ms ${state}, each takes over (${orders})`);
  }
  await page.click('#pause');
  await toMachine();
  await wait(200);
  const last = (await mine(id)).order;
  expect((await drag((await floors())[0], 'left')).moved >= 25 && (await drag((await floors())[0], 'middle')).moved >= 25 && (await mine(id)).order === last && (await picked()), 'the left and the middle button move the picture and order nothing');
  await page.keyboard.down('Space');
  expect((await drag((await floors())[0], 'right')).moved >= 25 && (await mine(id)).order === last, 'so does the right one with space held');
  await page.keyboard.up('Space');
  await toMachine();
  await wait(200);
  free = await floors();
  await click(free[2]);
  expect((await mine(id)).order === last && (await picked()), 'a left click on bare floor means nothing');
  // A press while the left button drags the picture still counts.
  {
    const p = await spot(free[3]);
    // The floor comes along under the hand: it is the tile where the drag began.
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 40, p.y, { steps: 4 });
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
    await page.mouse.up();
    await wait(150);
    expect((await mine(id)).order === free[3] && (await picked()), 'the right button counts while the left one drags the picture');
    await toMachine();
    await wait(200);
  }
  // Tool in hand: the first right click only puts it away.
  const held = (await mine(id)).order;
  await page.click('#openBuild');
  await page.click('[data-drawer="orders"]:not(.on)', { timeout: 1000 }).catch(() => {});
  await page.click('#work [data-id="demolish"]');
  await click(free[4], 'right');
  expect((await mine(id)).order === held && (await page.locator('#work [data-id="demolish"].on').count()) === 0, 'with a tool in hand a right click puts it away and orders nothing');
  await page.click(card);

  // ---- a raid
  await debug({ type: 'debug.raid', count: 6 });
  await page.click('#pause');
  await wait(400);
  // The lever is in the generator's card, and the alarm leads there.
  await page.click('[data-chip="raid"]');
  await page.click('#lever');
  await wait(200);
  expect((await world()).state.battle.leverDown, 'the alarm opens the generator, and its lever goes down');
  await wait(1200);
  if ((await page.locator('#pause.on').count()) === 0) await page.click('#pause');
  await toMachine();
  await wait(200);
  const { state } = await world();
  const guns = Object.entries(state.map.mount).filter(([, m]) => !m.wrecked).map(([tile]) => Number(tile));
  let gun = -1;
  for (const tile of guns) {
    const p = await spot(tile);
    const near = state.battle.otters.some((o) => Math.hypot(o.x - (tile % state.map.width), o.y - Math.floor(tile / state.map.width)) < 1.6);
    if (gun < 0 && !near && (await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#view') !== null, [p.x, p.y]))) gun = tile;
  }
  if (!(await picked())) await page.click(card);
  const before = (await mine(id)).order;
  await click(gun);
  expect((await page.isVisible('#info')) && /turret/i.test(await page.textContent('#info')) && (await mine(id)).order === before, 'in a raid a left click opens the window of a turret');
  await page.screenshot({ path: join(out, `${tag}-3-turret-in-a-raid.png`) });
  expect(!(await picked()), 'and lets go of the otter');
  free = await floors();
  await page.mouse.move((await spot(free[0])).x, (await spot(free[0])).y);
  await wait(200);
  expect(!(await page.isVisible('#tip')) || !(await page.textContent('#tip')).startsWith('Send '), 'no words beside the mouse offer to send it any more');
  await click(free[0], 'right');
  expect((await mine(id)).order === before && !(await page.isVisible('#info')), 'the right button sends nobody then, and closes the window');
  await page.click(card);
  await click(gun, 'right');
  expect((await mine(id)).order === before && (await picked()), 'with the otter chosen again, a right click on a turret is refused');
  await page.screenshot({ path: join(out, `${tag}-4-refused.png`) });
  await click(free[0], 'right');
  expect((await mine(id)).order === free[0], 'and on the floor it sends the otter');
  await page.keyboard.press('Escape');
  await wait(150);
  expect(!(await picked()), 'Escape lets go of the otter');
  await page.click('#pause');

  // ---- the browser's own menu, also over the panels and beside them
  for (const selector of ['#info', '#stock', '#crew', '#tabs', '#time', '#view']) {
    const box = await page.locator(selector).boundingBox();
    if (!box) continue;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  }
  await wait(100);
  const menus = await page.evaluate(() => globalThis.menus);
  expect(menus.asked > 10 && menus.open === 0, `the browser's own menu never opens (${menus.asked} right clicks)`);
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all well');
process.exit(failed ? 1 : 0);
