// Aims the flame turrets by hand in a real browser with the real mouse: pick one, send it, take it back, pick all with a double click.
//   npm run build && node tools/aim-check.mjs [size=838x870] [painter=plain] [outDir=dist/aim] [page=dist/night-machine.html]
// Needs Playwright with a Chromium on the machine, like tools/browser-check.mjs. Exits 1 on anything that is not so.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [width, height] = (process.argv[2] ?? '838x870').split('x').map(Number);
const painter = process.argv[3] ?? 'plain';
const out = resolve(process.argv[4] ?? join(root, 'dist', 'aim'));
const file = resolve(process.argv[5] ?? join(root, 'dist', 'night-machine.html'));
mkdirSync(out, { recursive: true });
let failed = 0;
const expect = (ok, text) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${painter} ${width}x${height} ${text}`);
};
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage();
page.on('console', (m) => (m.type() === 'error' || /INVALID_|program not valid|shader error/i.test(m.text())) && expect(false, `console: ${m.text()}`));
page.on('pageerror', (e) => expect(false, `page: ${e.message}`));
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(`file://${file}#seed=8&dev`);
await page.evaluate((p) => localStorage.setItem('night-machine-options', JSON.stringify({ painter: p, lang: 'en' })), painter);
await page.reload();
// Without a graphics card the look takes a second for a picture: it draws now and then.
if (painter === 'look') await page.evaluate(() => globalThis.nightMachine.rare(1500));
await page.click('#startRaid');
if (await page.isVisible('#fresh')) await page.click('#freshYes');
await wait(500);
const read = () =>
  page.evaluate(() => {
    const { state } = globalThis.nightMachine.world();
    const { byHand, monsters, leverDown, raid, deck } = state.battle;
    return { byHand: byHand ?? {}, monsters: monsters.map(({ id, x, y, def, heat }) => ({ id, x, y, def, heat })), leverDown, raid: raid !== null, deck, width: state.map.width, mount: state.map.mount };
  });
/** Where a monster is seen now: it glides between its tiles. */
const body = async (id) => {
  const m = await page.evaluate((i) => globalThis.nightMachine.monsters().find((x) => x.id === i), id);
  return m ? spot(m.x - 0.5, m.y - 0.5) : { x: -1, y: -1 };
};
const spot = (x, y) => page.evaluate(([a, b]) => globalThis.nightMachine.screenOf(a, b), [x + 0.5, y + 0.5]);
/** Lets the game run without pictures until something is so. */
const until = async (is, seconds) => {
  for (let i = 0; i < seconds * 4; i++) {
    const now = await read();
    if (is(now)) return now;
    await page.evaluate(() => { for (let k = 0; k < 8; k++) globalThis.nightMachine.film(1 / 30, true); });
  }
  return read();
};
const picture = async (name) => {
  if (painter === 'look') {
    await page.evaluate(() => { globalThis.nightMachine.rare(0); for (let k = 0; k < 2; k++) globalThis.nightMachine.film(1 / 30); });
  } else await page.evaluate(() => globalThis.nightMachine.film(1 / 60));
  await page.screenshot({ path: join(out, `${name}.png`) });
  if (painter === 'look') await page.evaluate(() => globalThis.nightMachine.rare(1500));
};
/** The page's own clock is off: only what is filmed goes by. The last picture is shown, and the panels with it. */
const film = (n = 2) => page.evaluate((k) => { for (let i = 0; i < k; i++) globalThis.nightMachine.film(1 / 30, i < k - 1); }, n);
const press = async (p, button = 'left', count = 1) => {
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y, { button, clickCount: count, delay: 10 });
  await wait(300);
  await film();
};
await page.keyboard.press('c');
let now = await until((s) => s.raid, 60);
await page.evaluate(() => globalThis.nightMachine.send({ type: 'lever.set', down: true }));
const tileOf = (s, x, y) => (s.deck.y + y) * s.width + s.deck.x + x;
const flames = Object.keys(now.mount).filter((key) => now.mount[key].def === 'flame').map(Number);
const at = (tile) => [tile % now.width, Math.floor(tile / now.width)];
const reach = (s, tile) => s.monsters.filter((m) => Math.hypot(m.x - at(tile)[0], m.y - at(tile)[1]) <= 7);
now = await until((s) => flames.some((f) => reach(s, f).length > 4 && reach(s, f).some((m) => m.def === 'shelled')), 60);
const flame = [...flames].sort((p, q) => reach(now, q).length - reach(now, p).length)[0];
// The clock stands: every order is taken all the same.
if ((await page.locator('#pause.on').count()) === 0) await page.click('#pause');
await film();
now = await read();
const bare = (p) => page.evaluate(([x, y]) => (document.elementFromPoint(x, y)?.closest('#view') ?? null) !== null, [p.x, p.y]);
const wants = [...reach(now, flame).filter((m) => m.def === 'shelled'), ...reach(now, flame)];
let target;
for (const m of wants) if (!target && (await bare(await body(m.id)))) target = m;
expect(target !== undefined, `a monster in reach of the turret at ${at(flame)} can be clicked on (${target?.def})`);
const gun = await spot(...at(flame));
// The turret stands high on its wall: the picture leans, so it is seen a little above its tile.
await press(gun);
expect(/Flame turret/.test(await page.textContent('#info')), `a left click picks the flame turret (${(await page.textContent('#info')).slice(0, 40)})`);
await picture('1-picked');
// Unhurried, the next click takes the wall under it, and one more the turret again.
await wait(400);
await press(gun);
const names = async () => [await page.textContent('#info b.title'), await page.textContent('#gizmos'), await page.textContent('#tip')];
const under = await names();
expect(/[Ww]all/.test(under[0]) && !/Move|Demolish/.test(under[1]) && /Choose: Flame turret/.test(under[2]), `the second click takes the wall (${under.join(' | ')})`);
await picture('1-wall');
if (await page.locator('#info .do button:not([disabled])').count()) {
  await page.click('#info .do button');
  await film();
  expect(/Do not raise it/.test((await names())[1]), 'it can be raised with the turret on it');
}
await wait(400);
await press(gun);
const over = await names();
expect(/Flame turret/.test(over[0]) && /Move/.test(over[1]) && /Demolish/.test(over[1]) && !/raise/i.test(over[1]), `the third one takes the turret again, with all its buttons (${over.join(' | ')})`);
const there = await body(target.id);
await page.mouse.move(there.x, there.y);
await wait(300);
await film();
await picture('2-over-a-monster');
await press(there, 'right');
now = await read();
const [sent] = Object.values(now.byHand);
expect(Object.keys(now.byHand).join() === String(flame) && sent === target.id, `a right click sends it, while the game is paused (${JSON.stringify(now.byHand)})`);
await page.mouse.move(12, height / 2);
await page.click('#pause');
await film(50);
now = await read();
expect(!now.monsters.some((m) => m.id === sent) || Object.values(now.byHand)[0] === sent, 'it holds as time passes');
await picture('3-burns-it');
await page.click('#pause');
now = await read();
const ground = async () => {
  for (const [x, y] of [[-6, 4], [4, -8], [14, 4], [4, 14], [-7, -7], [15, 15]]) {
    const p = await spot(now.deck.x + x, now.deck.y + y);
    if (p.x > 0 && p.y > 0 && p.x < width && p.y < height && (await bare(p)) && now.monsters.every((m) => Math.hypot(m.x - now.deck.x - x, m.y - now.deck.y - y) > 2)) return p;
  }
  return null;
};
const empty = await ground();
if (empty && Object.keys(now.byHand).length > 0) {
  await press(empty, 'right');
  expect(Object.keys((await read()).byHand).length === 0 && (await page.isVisible('#info')), 'a right click on bare ground takes the order back, and the window stays');
}
await wait(500);
await page.mouse.move(gun.x, gun.y);
await page.mouse.dblclick(gun.x, gun.y);
await wait(300);
await film();
expect((await page.textContent('#info')).includes(`×${flames.length}`), `a double click picks all ${flames.length} (${(await page.textContent('#info')).slice(0, 40)})`);
now = await read();
let next;
for (const m of [...reach(now, flame).filter((x) => x.def === 'shelled'), ...reach(now, flame)]) if (!next && (await bare(await body(m.id)))) next = m;
if (next) {
  await press(await body(next.id), 'right');
  expect((await read()).byHand[flame] === next.id, 'and one right click sends whoever can');
}
await page.mouse.move(12, height / 2);
await picture('4-all-picked');
// It stays on that one until it is dead or out of range, and then aims by itself again; in this raid the turret may fall first.
if (next) {
  const sentNow = async () => (await read()).byHand[flame];
  await page.mouse.move(12, height / 2);
  await page.click('#pause');
  let held = 0;
  let other = false;
  let last;
  while (held < 5000 && (await sentNow()) !== undefined) {
    if ((await sentNow()) !== next.id) other = true;
    await film(1);
    last = (await read()).monsters.find((m) => m.id === next.id);
    held++;
  }
  const far = last ? Math.hypot(last.x - at(flame)[0], last.y - at(flame)[1]) : 0;
  const { raid, leverDown, mount } = await read();
  const { wrecked } = mount[flame];
  expect(held > 0 && !other && raid && leverDown && (wrecked || !last || far > 7), `it stays on it (${next.def}) for ${held} pictures, until ${wrecked ? 'the turret itself is wrecked' : last ? `it is out of range (${far.toFixed(1)} tiles)` : 'it is dead'}`);
  const aims = wrecked || (await page.evaluate((tile) => {
    for (let i = 0; i < 300; i++) {
      globalThis.nightMachine.film(1 / 30, true);
      const { battle } = globalThis.nightMachine.world().state;
      if (battle.aiming[tile]?.onSince >= 0 && battle.byHand === undefined) return true;
    }
    return false;
  }, flame));
  if (!wrecked) expect(aims, 'then it goes on by itself');
}

// ---- a basic turret and a mortar: the last day, where one stands, and a raid that is called
await page.reload();
if (painter === 'look') await page.evaluate(() => globalThis.nightMachine.rare(1500));
await page.click('#startLast');
if (await page.isVisible('#fresh')) await page.click('#freshYes');
await wait(500);
await page.evaluate(() => globalThis.nightMachine.send({ type: 'debug.raid', count: 24 }));
await film(3);
await page.evaluate(() => globalThis.nightMachine.send({ type: 'lever.set', down: true }));
await page.keyboard.press('c');
await film(20);
// Farther away, so that more of the ground around the machine is on the screen.
await page.mouse.move(width / 2, height / 2);
for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 120);
await film(20);
if ((await page.locator('#pause.on').count()) === 0) await page.click('#pause');
for (const [def, range, least] of [['turret', 10, 0], ['mortar', 16, 3]]) {
  // The farthest it can be sent to that is on the screen, of whatever gun of that kind.
  let pick;
  for (let i = 0; i < 160 && !pick; i++) {
    now = await read();
    for (const key of Object.keys(now.mount)) {
      if (now.mount[key].def !== def || now.mount[key].wrecked) continue;
      const [x, y] = at(Number(key));
      if (!(await bare(await spot(x, y)))) continue;
      const far = (m) => Math.hypot(m.x - x, m.y - y);
      const all = now.monsters.filter((m) => far(m) <= range - 1 && far(m) > least + 1).sort((a, b) => far(b) - far(a));
      if (all.length < 4) continue;
      for (const m of all) if (!pick && (await bare(await body(m.id)))) pick = { tile: Number(key), id: m.id, far: far(m) };
    }
    if (pick) break;
    await page.click('#pause');
    await film(8);
    await page.click('#pause');
  }
  expect(pick !== undefined, `${def}: one of them and a monster in its reach are on the screen`);
  if (!pick) continue;
  await press(await spot(...at(pick.tile)));
  await press(await body(pick.id), 'right');
  expect((await read()).byHand[pick.tile] === pick.id, `${def}: a right click sends it to one that is ${pick.far.toFixed(1)} tiles away`);
  await page.mouse.move(12, height / 2);
  await picture(`5-${def}`);
  await press(await body(pick.id), 'right');
  expect((await read()).byHand[pick.tile] === undefined, `${def}: the same click takes the order back`);
  await page.keyboard.press('Escape');
  await wait(400);
}
await browser.close();
console.log(failed === 0 ? `all of it is so; pictures in ${out}` : `${failed} things are not so`);
process.exit(failed === 0 ? 0 : 1);
