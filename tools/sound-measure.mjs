// Measures the effects: nobody who runs this can hear.
//   node tools/build.mjs board && node tools/sound-measure.mjs [folder for WAV files]
// For every recording: length, loudness, peak, where its strength lies, and how much one lone tone stands out of it (a
// cheap sound is a tone without a body). Then the fights of the listening board: loudness, peak, samples at the limit,
// voices at once, with one and with two autocannons, at speed 1 and 6. Exits 1 when something reaches the limit.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -99);
const cell = (x, n = 6, d = 1) => (typeof x === 'number' ? x.toFixed(d) : x).padStart(n);

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.error('page:', e.message));
page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()));
await page.goto(pathToFileURL(join(root, 'dist', 'sound-board.html')).href);
await page.evaluate(() => {
  globalThis.text = (d) => {
    const bytes = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    let out = '';
    for (let k = 0; k < bytes.length; k += 32768) out += String.fromCharCode(...bytes.subarray(k, k + 32768));
    return btoa(out);
  };
});
const floats = (t) => { const b = Buffer.from(t, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

function wav(name, rate, ...sides) {
  if (!folder) return;
  const n = sides[0].length;
  const c = sides.length;
  const pcm = Buffer.alloc(n * 2 * c);
  for (let i = 0; i < n; i++) sides.forEach((d, k) => pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, d[i])) * 32767), (i * c + k) * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(c, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2 * c, 28); head.writeUInt16LE(2 * c, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(join(folder, `${name}.wav`), Buffer.concat([head, pcm]));
}

/** Strength in each part of the spectrum over the whole sound. */
function spectrum(x, size = 4096) {
  const out = new Float64Array(size / 2);
  for (let at = 0; at === 0 || at + size / 2 < x.length; at += size / 2) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size; i++) re[i] = (x[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    for (let i = 1, j = 0; i < size; i++) {
      let bit = size >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= size; len <<= 1) {
      for (let i = 0; i < size; i += len) {
        for (let k = 0; k < len / 2; k++) {
          const a = (-2 * Math.PI * k) / len;
          const [p, q] = [i + k, i + k + len / 2];
          const r = re[q] * Math.cos(a) - im[q] * Math.sin(a);
          const s = re[q] * Math.sin(a) + im[q] * Math.cos(a);
          re[q] = re[p] - r; im[q] = im[p] - s; re[p] += r; im[p] += s;
        }
      }
    }
    for (let k = 0; k < size / 2; k++) out[k] += re[k] ** 2 + im[k] ** 2;
  }
  return out;
}
const EDGES = [0, 150, 400, 1000, 2500, 6000, 16000];

const list = await page.evaluate(async () => (await globalThis.board.all()).map((s) => ({ ...s, data: globalThis.text(s.data) })));
const byId = Map.groupBy(list, (s) => s.id);
let failed = false;
console.log('sound        takes  s     loud dB  peak dB | share of the strength, %: <150 -400 -1k -2.5k -6k more | middle Hz | lone tone above 250 Hz: Hz, % of all');
for (const [id, takes] of byId) {
  const [first] = takes;
  const x = floats(first.data);
  takes.forEach((t) => wav(`${id}-${t.take + 1}`, t.rate, floats(t.data)));
  const power = spectrum(x);
  const hz = first.rate / 2 / power.length;
  const all = power.reduce((s, p) => s + p, 0);
  const shares = EDGES.slice(1).map((to, i) => (100 * power.reduce((s, p, k) => (k * hz >= EDGES[i] && k * hz < to ? s + p : s), 0)) / all);
  let half = 0;
  let middle = 0;
  for (; half < all / 2; middle++) half += power[middle];
  // A tone is a few lines of the spectrum.
  let [tone, at] = [0, 0];
  for (let k = Math.ceil(250 / hz); k < power.length - 2; k++) {
    const p = power[k - 2] + power[k - 1] + power[k] + power[k + 1] + power[k + 2];
    if (p > tone) [tone, at] = [p, k * hz];
  }
  const peak = Math.max(...takes.map((t) => t.peak));
  if (peak >= 0.999) failed = true;
  console.log(`${id.padEnd(13)} ${takes.length} ${cell(x.length / first.rate, 6, 2)} ${cell(db(first.loud), 8)} ${cell(db(peak), 8)} | ${shares.map((s) => cell(s, 4, 0)).join(' ')} | ${cell(middle * hz, 6, 0)} | ${cell(at, 6, 0)} ${cell((100 * tone) / all, 4, 0)}`);
}

const fights = [
  ['a small fight', 'small', 1], ['a small fight, speed 6', 'small', 6], ['a big fight', 'big', 1], ['a big fight, speed 6', 'big', 6],
  ['with two autocannons', 'guns', 1], ['with two autocannons, speed 6', 'guns', 6],
  ['40 turrets, 8 autocannons, 12 jets', 'swarm', 1], ['the same, speed 12', 'swarm', 12],
  ['with them, all at 100', 'guns', 1, { volumes: { volume: 1, music: 1 } }], ['with music', 'guns', 1, { volumes: { music: 0.7 } }],
];
console.log('\nfight (15 s)                         loudness dB  loudest 50 ms  peak dB  samples at the limit  voices  ms per picture  ms per second of sound');
const mean = {};
for (const [name, kind, speed, how] of fights) {
  const got = await page.evaluate(async ([k, s, h]) => { const r = await globalThis.board.render(k, s, 15, h); return { left: globalThis.text(r.left), right: globalThis.text(r.right), most: r.most, work: r.work, whole: r.whole }; }, [kind, speed, how ?? {}]);
  const [l, r] = [floats(got.left), floats(got.right)];
  wav(name.replaceAll(/[ ,]+/g, '-'), 48000, l, r);
  let [sum, peak, limit, most, part] = [0, 0, 0, 0, 0];
  for (let i = 0; i < l.length; i++) {
    const p = (l[i] ** 2 + r[i] ** 2) / 2;
    sum += p; part += p;
    const high = Math.max(Math.abs(l[i]), Math.abs(r[i]));
    peak = Math.max(peak, high);
    if (high >= 0.999) limit++;
    if (i % 2400 === 2399) { most = Math.max(most, part / 2400); part = 0; }
  }
  if (limit > 0) failed = true;
  console.log(`${name.padEnd(35)} ${cell(10 * Math.log10(sum / l.length), 12)} ${cell(10 * Math.log10(most), 14)} ${cell(db(peak), 8)} ${cell(String(limit), 21)} ${cell(String(got.most), 7)} ${cell(got.work, 15, 3)} ${cell(got.whole, 23)}`);
  mean[name] = 10 * Math.log10(sum / l.length);
}

// Does what matters stand out? Each alone, at its loudest twentieth of a second, against a big fight that has stepped back for it.
console.log('\nagainst a big fight with two autocannons   loudest 50 ms   the fight then   dB above it');
for (const [id, back] of [['otterDown', 'down'], ['collapse', 'break'], ['alarm', 'signal'], ['leverDown', 'signal'], ['turret', ''], ['wallHit', ''], ['blast', '']]) {
  const [text, to] = await page.evaluate(async ([what, rank]) => { const r = await globalThis.board.render('', 1, 4, { press: [[0.1, what]] }); return [globalThis.text(r.left), globalThis.board.STEP_BACK[rank]?.to ?? 1]; }, [id, back]);
  const x = floats(text);
  let most = 0;
  for (let i = 0; i + 2400 <= x.length; i += 1200) most = Math.max(most, x.subarray(i, i + 2400).reduce((a, v) => a + v * v, 0) / 2400);
  const [own, fight] = [10 * Math.log10(most), mean['with two autocannons'] + 20 * Math.log10(to)];
  console.log(`${id.padEnd(41)} ${cell(own, 14)} ${cell(fight, 16)} ${cell(own - fight, 13)}`);
}
await browser.close();
if (failed) {
  console.error('something reaches the limit');
  process.exitCode = 1;
}
