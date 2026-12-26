// Writes the music down as files and measures it: nobody who runs this can hear.
//   node tools/build.mjs listen && node tools/music-render.mjs [folder] [stamp, such as "12-26 14:30"] [only: a situation]
// One file of 30 s for every situation and two with the changes between them, as MP3 (needs ffmpeg) and with these
// numbers: loudness and true peak, the share of each band, how much the level moves, samples at the limit.
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [folder = join(root, 'shots', 'music'), stamp = new Date().toISOString().slice(5, 16).replace('T', ' '), only] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const RATE = 48_000;

/** What leads to a situation; the last 30 seconds are kept. The siren of the alarm is over by then. */
const LEAD = { title: [['title', 42]], quiet: [['quiet', 42]], before: [['before', 54]], raid: [['before', 8], ['raid', 34]], after: [['raid', 10], ['after', 32]], dark: [['quiet', 8], ['dark', 34]], chase: [['dark', 8], ['chase', 34]], light: [['dark', 8], ['light', 34]] };
const names = { title: '첫 화면', quiet: '조용한 날', before: '습격 전', raid: '습격', after: '전투 뒤', dark: '암흑기', chase: '암흑기 추격', light: '빛이 돌아옴' };
const jobs = Object.entries(LEAD).map(([id, parts]) => ({ id, name: names[id], parts, skip: parts.reduce((s, [, x]) => s + x, 0) - 30, how: {} }));
jobs.push({ id: 'fight', name: '조용한 날에서 습격과 그 뒤까지, 총소리와 함께', parts: [['quiet', 22], ['before', 9], ['raid', 20], ['after', 19]], skip: 10, how: { guns: true, volumes: { volume: 0.7, music: 0.7 } } });
jobs.push({ id: 'darkness', name: '어둠이 오고 빛이 돌아오기까지', parts: [['before', 18], ['dark', 16], ['chase', 16], ['dark', 10], ['light', 18]], skip: 8, how: {} });

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page:', e.message));
await page.goto(pathToFileURL(join(root, 'dist', 'listening-page.html')).href);

let failed = false;
console.log('piece      LUFS  range  peak dB  limit | <60 -120 -250 -500  -1k  -2k  -4k  -8k (dB of the whole) | left-right  ms of work per s');
for (const [i, job] of jobs.entries()) {
  if (only && job.id !== only) continue;
  const got = await page.evaluate(async ({ parts, skip, how }) => {
    const { left, right, ms } = await globalThis.listening.render(parts, skip, how);
    const text = (d) => {
      const bytes = new Uint8Array(d.buffer);
      let out = '';
      for (let k = 0; k < bytes.length; k += 32768) out += String.fromCharCode(...bytes.subarray(k, k + 32768));
      return btoa(out);
    };
    return { left: text(left), right: text(right), ms };
  }, job);
  const side = (t) => { const b = Buffer.from(t, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const [left, right] = [side(got.left), side(got.right)];
  const n = left.length;
  const pcm = Buffer.alloc(n * 4);
  let [limit, mid, diff] = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    // Half a second at both ends: a file must not begin with a click.
    const edge = Math.min(1, k / (RATE / 2), (n - 1 - k) / (RATE / 2));
    for (const [c, d] of [left, right].entries()) {
      if (Math.abs(d[k]) >= 0.999) limit++;
      pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[k] * edge)) * 32767), k * 4 + c * 2);
    }
    mid += (left[k] + right[k]) ** 2;
    diff += (left[k] - right[k]) ** 2;
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  const wav = join(folder, `${job.id}.wav`);
  writeFileSync(wav, Buffer.concat([head, pcm]));
  const title = `음악 ${i + 1} · ${stamp}`;
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-b:a', '192k', '-metadata', `title=${title} · ${job.name}`, join(folder, `음악 ${i + 1} · ${stamp.replace(':', '')} · ${job.name}.mp3`)]);
  const said = spawnSync('ffmpeg', ['-hide_banner', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.split('Summary:')[1] ?? '';
  const find = (what) => Number(new RegExp(`${what}:\\s+(-?[\\d.]+|-inf)`).exec(said)?.[1] ?? NaN);
  const bands = share(left);
  // The music alone keeps a decibel free. With gunfire over it the effects reach the limit by themselves: that is said, and is no fault of a piece.
  const over = limit > 0 || find('Peak') > (job.how.guns ? 0 : -1);
  if (over && job.how.guns) console.log(`${job.id}: the effects go past the limit`);
  else if (over) failed = true;
  console.log(`${job.id.padEnd(9)} ${find('I').toFixed(1).padStart(5)} ${find('LRA').toFixed(1).padStart(6)} ${find('Peak').toFixed(1).padStart(8)} ${String(limit).padStart(6)} | ${bands.map((b) => b.toFixed(0).padStart(4)).join(' ')} | ${(10 * Math.log10((diff + 1e-9) / (mid + 1e-9))).toFixed(1).padStart(6)} ${(got.ms / (job.parts.reduce((s, [, x]) => s + x, 0))).toFixed(1).padStart(8)}`);
}
await browser.close();
if (failed) {
  console.error('a piece reaches the limit');
  process.exitCode = 1;
}

/** Decibels of each band against the whole. */
function share(x) {
  const size = 8192;
  const power = new Float64Array(size / 2);
  for (let at = 0; at + size <= x.length; at += size * 4) {
    const re = Float64Array.from({ length: size }, (_, k) => x[at + k] * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / size)));
    const im = new Float64Array(size);
    fft(re, im);
    for (let k = 1; k < size / 2; k++) power[k] += re[k] ** 2 + im[k] ** 2;
  }
  const edges = [20, 60, 120, 250, 500, 1000, 2000, 4000, 8000];
  const all = power.reduce((s, p) => s + p, 0) + 1e-30;
  return edges.slice(1).map((to, i) => 10 * Math.log10(power.reduce((s, p, k) => { const f = (k * RATE) / size; return f >= edges[i] && f < to ? s + p : s; }, 1e-12 * all) / all));
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let len = 2; len <= n; len <<= 1) {
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const a = (-2 * Math.PI * k) / len;
        const [c, s, p, q] = [Math.cos(a), Math.sin(a), i + k, i + k + len / 2];
        const [x, y] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c];
        [re[q], im[q], re[p], im[p]] = [re[p] - x, im[p] - y, re[p] + x, im[p] + y];
      }
    }
  }
}
