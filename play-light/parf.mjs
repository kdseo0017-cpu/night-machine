// node par.mjs out set seconds stills [look] [size] : one clip in four pieces side by side, and the sheet
import { createRequire } from 'node:module';
const { chromium } = createRequire('@REPO@/')('playwright');
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const S = '@HERE@/', FF = '/usr/local/bin/ffmpeg';
const [out, set, secs, stills, look = '21,4.5,-1.4', size = '960x720', parts = '4'] = process.argv.slice(2);
const [w, f, n, swarm, hour, q = 'high', extra = ''] = set.split(','), [W, H] = size.split('x').map(Number), N = +parts;
const marks = stills.split(',').map((x) => Math.round(+x * 30)), total = Math.round(+secs * 30), ends = Math.max(total, ...marks.map((m) => m + 1));
const bad = [], began = Date.now();
const piece = async (p) => {
  const from = Math.round((total * p) / N), to = p === N - 1 ? ends : Math.round((total * (p + 1)) / N);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => { if (m.type() !== 'log' && !/GPU stall due to ReadPixels/.test(m.text())) bad.push(m.text().slice(0, 900)); });
  page.on('pageerror', (e) => bad.push(String(e.stack).slice(0, 900)));
  await page.goto('file://' + S + 'dev.html');
  await page.evaluate(([o, q, look]) => { dev.open(q); dev.set(o); dev.look(...look.split(',').map(Number)); }, [{ w: +w, f: +f, n: +n, swarm: +swarm, hour: +hour, dark: extra === 'dark', calm: extra === 'calm' }, q, look]);
  await page.waitForFunction(() => dev.ready(), null, { timeout: 60000 }); await page.waitForTimeout(200);
  for (let i = 0; i < 5; i++) await page.evaluate(() => dev.step(0.0001));
  for (let i = 0; i < from; i += 30) await page.evaluate(([k, last]) => { for (let j = 0; j < k; j++) dev.step(1 / 30, !(last && j === k - 1)); }, [Math.min(30, from - i), i + 30 >= from]);
  const ff = spawn(FF, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'veryfast', `${S}tmp/${out}.${p}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = from; i < to; i++) {
    const film = i < total, mark = marks.indexOf(i);
    await page.evaluate((blind) => dev.step(1 / 30, blind), !film && mark < 0 && !marks.includes(i + 1));
    if (film) ff.stdin.write(await page.screenshot({ type: 'jpeg', quality: 93 }));
    if (mark >= 0) {
      await page.setViewportSize({ width: 838, height: 870 });
      await page.evaluate(() => { dev.step(0.0001); dev.step(0.0001); });
      await page.screenshot({ path: `${S}shots/${out}-${mark}.png` });
      await page.setViewportSize({ width: W, height: H });
      await page.evaluate(() => dev.step(0.0001));
    }
    if (i % 40 === 0) console.log(p, i, Math.round((Date.now() - began) / 1000) + 's');
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await browser.close();
};
await Promise.all(Array.from({ length: N }, (_, p) => piece(p)));
writeFileSync(`${S}tmp/${out}.txt`, Array.from({ length: N }, (_, p) => `file '${S}tmp/${out}.${p}.mp4'`).join('\n'));
execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${S}tmp/${out}.txt`, '-c', 'copy', `${S}out/${out}.mp4`]);
execFileSync(FF, ['-y', '-loglevel', 'error', ...marks.flatMap((_, i) => ['-i', `${S}shots/${out}-${i}.png`]), '-filter_complex', `hstack=inputs=${marks.length},scale=3000:-2`, '-frames:v', '1', '-q:v', '4', `${S}out/${out}.jpg`]);
console.log(out, Math.round((Date.now() - began) / 1000) + 's', bad.length ? 'BAD ' + [...new Set(bad)].join('\n') : 'clean');
