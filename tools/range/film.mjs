/**
 * Films one weapon of the forms page picture by picture, with its sound: true speed, however slow this computer draws.
 *
 * usage: node tools/build.mjs forms && node tools/range/film.mjs <weapon>/<form> <out.mp4>
 *          --lead=1.5    seconds of loading before the shot     --seconds=8   length of the clip
 *          --ahead=0.5   seconds the crowd walks before the clip begins
 *          --count=1 --crowd=200 --sky=night --quality=high --calm --melee --mate    as on the page
 *          --at=4.5,-7   the place it is pointed at, in tiles of the base (a weapon that takes one)
 *          --smash=3     so many seconds after the clip begins every third body in the thick of the crowd breaks, by no weapon
 *          --slow=4      so many times slower than life; --seconds stays the length of the clip
 *          --fps=30      pictures a second
 *          --size=960x720 --view=26.7,4.5,-2   the picture; tiles across, and its middle in tiles of the base
 *          --page=dist/forms.html
 *          --label="..."   a small line at the lower left of every picture
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const [what, out] = args.filter((a) => !a.startsWith('--'));
const [weapon, form] = what.split('/');
const [width, height] = flag('size', '960x720').split('x').map(Number);
const seconds = +flag('seconds', 8);
const FPS = +flag('fps', 30), SLOW = +flag('slow', 1);

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
let wrong = 0;
const complain = (text) => { wrong++; console.log(text.slice(0, 600)); };
page.on('pageerror', (e) => complain(`page error: ${e.message}`));
page.on('console', (m) => { if (['warning', 'error'].includes(m.type()) && !/ReadPixels/.test(m.text())) complain(`${m.type()}: ${m.text()}`); });
await page.goto(`${pathToFileURL(resolve(flag('page', 'dist/forms.html')))}#film`);
await page.evaluate((text) => {
  if (!text) return;
  const line = document.body.appendChild(document.createElement('div'));
  line.textContent = text;
  line.style.cssText = 'position:fixed;left:10px;bottom:8px;z-index:9;font:500 13px Pretendard,sans-serif;color:#e8e4da;opacity:.85;text-shadow:0 0 3px #000,0 1px 2px #000';
}, flag('label', ''));
await page.evaluate(async ([o, look, lead, ahead, at]) => {
  document.getElementById('panel').hidden = true;
  range.set(o);
  range.look(...look);
  if (at) range.mark(...at);
  while (!range.ready()) await new Promise((done) => setTimeout(done, 50));
  // The crowd comes near unseen; the last second of it is drawn, so that the picture has settled.
  range.wind(1000);
  for (let i = 0; i < ahead * 30; i++) range.film(1 / 30, i < ahead * 30 - 4);
  range.wind(lead);
  range.hush();
}, [{ weapon, form, count: +flag('count', 1), crowd: +flag('crowd', 200), sky: flag('sky', 'night'), quality: flag('quality', 'high'), calm: args.includes('--calm'), melee: args.includes('--melee'), mate: args.includes('--mate') }, flag('view', '26.7,4.5,-2').split(',').map(Number), +flag('lead', 1.5), +flag('ahead', 0.5), flag('at', '') ? flag('at', '').split(',').map(Number) : null]);

const dir = mkdtempSync(join(tmpdir(), 'film-'));
const silent = join(dir, 'silent.mp4');
const pipe = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
const start = Date.now();
for (let i = 0; i < seconds * FPS; i++) {
  if (i === Math.round(+flag('smash', -1) * FPS * SLOW)) await page.evaluate(() => {
    const { x, y } = range.trial().struck ?? range.trial().thick(), { deck } = range.board().b;
    range.smash(x - deck.x, y - deck.y, 3.4, 3);
  });
  await page.evaluate((s) => range.film(s), 1 / FPS / SLOW);
  if (!pipe.stdin.write(await page.screenshot({ type: 'jpeg', quality: 95 }))) await once(pipe.stdin, 'drain');
  if ((i + 1) % FPS === 0) console.log(`${what} ${(i + 1) / FPS} s  [${((Date.now() - start) / 1000).toFixed(0)} s]`);
}
pipe.stdin.end();
await once(pipe, 'close');
const wave = join(dir, 'sound.wav');
writeFileSync(wave, Buffer.from(await page.evaluate((s) => range.sound(s), seconds / SLOW), 'base64'));
await browser.close();
await once(spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', wave, '-c:v', 'copy', ...(SLOW > 1 ? ['-af', Array(Math.round(Math.log2(SLOW))).fill('atempo=0.5').join(',')] : []), '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', resolve(out)], { stdio: 'inherit' }), 'close');
rmSync(dir, { recursive: true });
console.log(`${out} done, ${wrong} messages`);
process.exitCode = wrong ? 1 : 0;
