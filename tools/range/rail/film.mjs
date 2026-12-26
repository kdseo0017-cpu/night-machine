/**
 * Films or photographs the railgun's range picture by picture: true speed, however slow this computer draws.
 *
 * usage: node tools/range/rail/build.mjs && node tools/range/rail/film.mjs <out.mp4 | out folder>
 *          --pose=fire[,out,side,back] --count=1 --sky=night --calm --quality=high
 *          --lead=0.4   seconds before it begins to load     --seconds=8     length of the clip
 *          --at=1.9,2.0 only these seconds, as png into the folder
 *          --hold=0.6:-1,1:-1   charge:since of still poses instead; each gets a picture
 *          --size=960x720 --view=23,16.4,4.4 --notarget --crowd=230 --gap=0.75 --big (the first shot goes at the big one) --stamp=<text>
 *          --slow=0.1 --skip=5   at a tenth of the speed, beginning after so many seconds
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const flag = (name, or) => (args.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${or}`).slice(name.length + 3);
const out = resolve(args.find((a) => !a.startsWith('--')));
const [width, height] = flag('size', '960x720').split('x').map(Number);
const FPS = 30, LEAD = +flag('lead', 0.4);
const at = flag('at', '').split(',').filter(Boolean).map(Number), holds = flag('hold', '').split(',').filter(Boolean).map((h) => h.split(':').map(Number));

const poses = flag('pose', 'fire').split(','), look = flag('view', '23,16.4,4.4').split(',').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
let wrong = 0;
const complain = (text) => { wrong++; if (wrong < 6) console.log(text.slice(0, 1200)); };
page.on('pageerror', (e) => complain(`page error: ${e.message}`));
page.on('console', (m) => { if (['warning', 'error'].includes(m.type()) && !/ReadPixels/.test(m.text())) complain(`${m.type()}: ${m.text()}`); });
await page.goto(`${pathToFileURL(resolve(flag('page', 'dist/rail.html')))}#film`);
await page.evaluate(async ([o, look, lead, stamp]) => {
  document.getElementById('panel').hidden = true;
  range.set(o);
  range.stamp(stamp);
  while (!range.ready()) { range.film(0); await new Promise((done) => setTimeout(done, 60)); }
  range.start();
  range.look(...look);
  range.wind(lead + 0.3);
  // The lamps find their targets and the picture settles before the clip begins.
  for (let i = 0; i < 9; i++) range.film(1 / 30);
}, [{ pose: poses[0], count: +flag('count', 1), sky: flag('sky', 'night'), quality: flag('quality', 'high'), crowd: +flag('crowd', 230), gap: +flag('gap', 0.75), big: args.includes('--big'), target: !args.includes('--notarget'), calm: args.includes('--calm') }, look, LEAD, flag('stamp', '')]);
const start = Date.now();
if (holds.length > 0) {
  mkdirSync(out, { recursive: true });
  for (const pose of poses) for (const [i, [charge, since]] of holds.entries()) {
    if (i === 0) await page.evaluate(([pose, look]) => { range.set({ pose }); range.look(...look); for (let k = 0; k < 5; k++) range.film(1 / 30); }, [pose, look]);
    await page.evaluate(([charge, since]) => { range.hold({ charge, since }); for (let k = 0; k < 6; k++) range.film(1 / 30); }, [charge, since]);
    await page.screenshot({ path: join(out, `${pose}-${i}.png`) });
  }
} else if (at.length > 0) {
  mkdirSync(out, { recursive: true });
  let n = 0;
  for (const t of at) {
    // Between two pictures it goes on in larger steps while nothing is flying.
    for (; n < Math.round(t * FPS); n++) await page.evaluate(() => range.film(1 / 30));
    await page.screenshot({ path: join(out, `at-${t.toFixed(2)}.png`) });
  }
} else {
  const pipe = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const shots = [], SLOW = +flag('slow', 1);
  for (let i = 0; i < Math.round(+flag('skip', 0) * FPS); i++) await page.evaluate(() => range.film(1 / 30));
  let fired = await page.evaluate(() => range.fired());
  for (let i = 0; i < +flag('seconds', 8) * FPS; i++) {
    const now = await page.evaluate((dt) => (range.film(dt), range.fired()), SLOW / 30);
    if (now !== fired) shots.push((i / FPS).toFixed(2));
    fired = now;
    if (!pipe.stdin.write(await page.screenshot({ type: 'jpeg', quality: 96 }))) await once(pipe.stdin, 'drain');
  }
  pipe.stdin.end();
  await once(pipe, 'close');
  console.log(`shots ${shots.join(',')}`);
}
await browser.close();
console.log(`${out} done in ${((Date.now() - start) / 1000).toFixed(0)} s, ${wrong} messages`);
process.exitCode = wrong ? 1 : 0;
