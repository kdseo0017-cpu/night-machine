// node shoot.mjs out 'w,f,n,swarm,hour,q[,dark|calm|raidoff]' t1,t2.. [view,x,y] [WxH]   (several jobs separated by --)
import { createRequire } from 'node:module';
const { chromium } = createRequire('@REPO@/')('playwright');
import { execFileSync } from 'node:child_process';
const S = '@HERE@/';
const jobs = process.argv.slice(2).join(' ').split(' -- ').map((j) => j.trim().split(/\s+/));
const one = async ([out, set, times, look = '', size = '838x870']) => {
  const [w, f, n, swarm, hour, q = 'high', extra = ''] = set.split(',');
  const [W, H] = size.split('x').map(Number);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const bad = [];
  page.on('console', (m) => { if (m.type() !== 'log' && !/GPU stall due to ReadPixels/.test(m.text())) bad.push(m.text().slice(0, 1500)); });
  page.on('pageerror', (e) => bad.push(String(e.stack).slice(0, 900)));
  await page.goto('file://' + S + 'dev.html');
  await page.evaluate(([o, q, look]) => { dev.open(q); dev.set(o); if (look) dev.look(...look.split(',').map(Number)); }, [{ w: +w, f: +f, n: +n, swarm: +swarm, hour: +hour, dark: extra === 'dark', calm: /calm/.test(extra), tower: /t=([\d:.]+)/.exec(extra)?.[1], to: /to=(\w)/.exec(extra)?.[1], nth: /nth=(\d+)/.exec(extra)?.[1], drive: /drive=([-\d.]+)/.exec(extra)?.[1] }, q, look]);
  await page.waitForFunction(() => dev.ready(), null, { timeout: 60000 }); await page.waitForTimeout(200);
  for (let i = 0; i < 6; i++) await page.evaluate(() => { dev.step(0.0001); });
  let t = 0; const files = []; const skip = Math.max(0, +times.split(",")[0] - 1.2); if (skip > 0.5) { await page.evaluate((n) => { for (let i = 0; i < n; i++) dev.step(1 / 15, true); }, Math.round(skip * 15)); t = skip; }
  for (const at of times.split(',').map(Number)) {
    await page.evaluate(([k, real]) => { for (let i = 0; i < k; i++) dev.step(1 / 30, i < k - real); }, [Math.max(1, Math.round((at - t) * 30)), 2]);
    t = at;
    const file = `${S}shots/${out}-${at}.png`;
    await page.screenshot({ path: file });
    files.push(file);
  }
  const info = await page.evaluate(() => ({ c: dev.counts(), g: dev.guns().map((g) => +g.t.toFixed(2)), m: dev.board().b.monsters.length }));
  await browser.close();
  const cols = Math.min(files.length, size === '838x870' ? 3 : 4);
  execFileSync('/usr/local/bin/ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((x) => ['-i', x]), '-filter_complex', files.length === 1 ? 'null' : files.map((_, i) => `[${i}:v]`).join('') + `xstack=inputs=${files.length}:layout=${files.map((_, i) => `${Array.from({ length: i % cols }, () => 'w0').join('+') || 0}_${Array.from({ length: Math.floor(i / cols) }, () => 'h0').join('+') || 0}`).join('|')}:fill=black`, '-frames:v', '1', '-q:v', '3', `${S}shots/${out}.jpg`]);
  console.log(out, JSON.stringify(info), bad.length ? 'BAD ' + [...new Set(bad)].join('\n') : 'clean');
};
await Promise.all(jobs.map((j) => one(j).catch((e) => { console.log(j[0], 'FAILED', String(e).slice(0, 600)); process.exitCode = 1; setTimeout(() => process.exit(), 45000).unref?.(); })));
