/**
 * "소리 확인 2": the game's sound as it was (A), made for small loudspeakers (B) and twice as much (C), recorded from the
 * game's own code at the player's default loudness, to be judged on the computer in question. Needs the listening page
 * and the board: node tools/build.mjs listen && node tools/build.mjs board && node tools/hear2.mjs → dist/sound-hear-2.html
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const WHICH = { A: 0, B: 1, C: 2 };
const MUSIC = [['음악 · 조용한 낮', [['quiet', 26]], 14], ['음악 · 전투', [['before', 4], ['raid', 16]], 7], ['음악 · 어둠', [['quiet', 4], ['dark', 18]], 10]];
const EFFECTS = [['효과음 · 누르는 소리', 'place', [0.3, 1.1, 1.9], 3], ['효과음 · 기본 포탑', 'turret', [0.3, 0.8, 1.3, 1.8], 3.2], ['효과음 · 박격포', 'mortar', [0.3, 2.3], 4.5], ['효과음 · 큰 레버', 'leverDown', [0.3], 3.5]];

const dir = mkdtempSync(join(tmpdir(), 'hear2-'));
const browser = await chromium.launch();
const open = async (name) => {
  const page = await browser.newPage();
  await page.goto(`file://${join(root, 'dist', name)}`);
  await page.evaluate(() => {
    globalThis.text = ({ left, right }) => {
      const both = new Float32Array(left.length * 2);
      left.forEach((x, i) => { both[i * 2] = x; both[i * 2 + 1] = right[i]; });
      const bytes = new Uint8Array(both.buffer);
      let s = '';
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return btoa(s);
    };
  });
  return page;
};
/** An MP3 inside the page, from `from` seconds on, with soft ends. */
function file(raw, from, whole) {
  const [a, b] = [join(dir, 'a.f32'), join(dir, 'b.mp3')];
  writeFileSync(a, Buffer.from(raw, 'base64'));
  const fades = from > 0 ? ['-af', `afade=t=in:d=0.4,afade=t=out:st=${whole - from - 1}:d=1`] : [];
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-ss', String(from), '-i', a, ...fades, '-b:a', '160k', b], { encoding: 'utf8' });
  if (status !== 0) throw new Error(stderr);
  return `data:audio/mpeg;base64,${readFileSync(b).toString('base64')}`;
}
const clips = [];
const music = await open('listening-page.html');
for (const [name, parts, from] of MUSIC) {
  const takes = {};
  const whole = parts.reduce((s, [, n]) => s + n, 0);
  for (const [w, middle] of Object.entries(WHICH)) takes[w] = file(await music.evaluate(async ([p, m]) => text(await listening.render(p, 10, { middle: m, every: 0.05, volumes: { volume: 0.7, music: 0.7, effects: 0 } })), [parts, middle]), from, whole);
  clips.push({ name, takes });
}
const board = await open('sound-board.html');
for (const [name, id, at, seconds] of EFFECTS) {
  const takes = {};
  for (const [w, middle] of Object.entries(WHICH)) takes[w] = file(await board.evaluate(async ([i, t, s, m]) => text(await globalThis.board.render('', 1, s, { middle: m, press: t.map((x) => [x, i]) })), [id, at, seconds, middle]), 0, seconds);
  clips.push({ name, takes });
}
await browser.close();
rmSync(dir, { recursive: true });
// The director reads Korean time.
const stamp = process.argv[2] ?? new Date(Date.now() + 9 * 3_600_000).toISOString().slice(5, 16).replace('T', ' ');
const page = readFileSync(join(root, 'tools', 'listen', 'hear2.html'), 'utf8').replace('<!--__STAMP__-->', stamp).replace('/*__CLIPS__*/', () => JSON.stringify(clips));
writeFileSync(join(root, 'dist', 'sound-hear-2.html'), page);
console.log(`built dist/sound-hear-2.html ${(page.length / 1024).toFixed(0)} KB`);
