/**
 * The pages that show the filmed forms side by side, made from the clips of film.mjs and a few pictures of the page:
 *   sheet-<weapon>.webp   its forms in columns: close up while loading, at the distance of the game, four moments of the shot
 *   clips.html            all clips beside each other, with one button for all of them; the clips are inside the file
 *
 * usage: node tools/range/sheets.mjs <folder with clip-<weapon>-<1|2|3>.mp4> [--page=dist/forms.html]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2);
const folder = resolve(args.find((a) => !a.startsWith('--')));
const PAGE = (args.find((a) => a.startsWith('--page=')) ?? '--page=dist/forms.html').slice(7);
/** Which seconds of the clips the sheets show, and what they are called; `loaded` = how it is shown at the distance of the game. */
const MOMENTS = {
  rockets: { names: ['첫 발', '뒤로 뿜는 불', '쏟아지는 로켓', '쏘고 난 뒤'], at: [[3.3, 4.85, 6.3, 7.7], [2.75, 3.9, 5.1, 6.6], [2.8, 4.2, 6.1, 7.7]], close: 4.6 },
  thermobaric: { names: ['발사', '안개', '불과 충격파', '사그라드는 불'], at: [[1.65, 4.0, 4.4, 7.0], [2.72, 3.75, 4.35, 6.6], [2.2, 4.75, 5.25, 7.6]], close: 4 },
};
const temp = mkdtempSync(join(tmpdir(), 'sheets-'));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const FONT = "font-family: Pretendard, 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif";

const range = await browser.newPage({ viewport: { width: 480, height: 400 }, deviceScaleFactor: 1 });
await range.goto(`${pathToFileURL(resolve(PAGE))}#film`);
const weapons = (await range.evaluate(() => { document.getElementById('panel').hidden = true; return globalThis.range.weapons; })).filter((w) => existsSync(join(folder, `clip-${w.id}-1.mp4`)));
for (const w of weapons) {
  const { names, at, close } = MOMENTS[w.id];
  const rows = [['장전하는 모습', []], ['게임에서 보는 거리', []], ...names.map((n) => [n, []])];
  for (const [i, form] of w.forms.entries()) {
    // The second at the size of the game: 36 points a tile.
    for (const [row, look, before] of [[0, [4.4, 4, 1], close], [1, [480 / 36, 4.5, 0.5], 0.4]]) {
      await range.evaluate(async ([weapon, form, look, before]) => {
        const r = globalThis.range;
        r.set({ weapon, form, count: 1, crowd: 40, sky: 'day', quality: 'high' });
        r.look(...look);
        while (!r.ready()) await new Promise((done) => setTimeout(done, 50));
        r.wind(before + 0.4);
        for (let k = 0; k < 12; k++) r.film(1 / 30, k < 8);
      }, [w.id, form, look, before]);
      const file = join(temp, `${w.id}-${i}-${row}.jpg`);
      await range.screenshot({ path: file, type: 'jpeg', quality: 95 });
      rows[row][1].push(file);
    }
    for (const [k, t] of at[i].entries()) {
      const file = join(temp, `${w.id}-${i}-m${k}.jpg`);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(t), '-i', join(folder, `clip-${w.id}-${i + 1}.mp4`), '-frames:v', '1', '-vf', 'crop=864:720,scale=480:400:flags=lanczos', '-q:v', '2', file]);
      rows[k + 2][1].push(file);
    }
  }
  const sheet = await browser.newPage({ viewport: { width: 1480, height: 800 }, deviceScaleFactor: 1 });
  await sheet.setContent(`<style>body{margin:0;background:#14181d;color:#e8edf0;${FONT};word-break:keep-all}main{display:grid;grid-template-columns:repeat(3,480px);gap:8px;padding:12px}
    h1{grid-column:1/-1;margin:4px 0;font-size:28px}h1 small{font-weight:400;font-size:18px;color:#98a5ae;margin-left:12px}h2{font-size:21px;margin:4px 0}p{margin:0;color:#b9c4cb;font-size:16px;line-height:1.4}
    h3{grid-column:1/-1;margin:8px 0 0;font-size:17px;font-weight:600;color:#ffd9a8}img{display:block;border-radius:4px}</style>
    <main><h1>${w.name}<small>차지하는 자리: 가로 ${w.tiles[0][0]}칸, 세로 ${w.tiles[0][1]}칸</small></h1>${w.forms.map((_, i) => `<div><h2>${w.names[i]}</h2><p>${w.ideas[i]}</p></div>`).join('')}
    ${rows.map(([name, files]) => `<h3>${name}</h3>${files.map((f) => `<img src="${data(f, 'image/jpeg')}">`).join('')}`).join('')}</main>`);
  const png = join(temp, 'sheet.png');
  await sheet.screenshot({ path: png, fullPage: true });
  await sheet.close();
  for (const q of [82, 74, 66, 58, 50]) {
    const out = join(folder, `sheet-${w.id}.webp`);
    execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], quality=int(sys.argv[3]), method=6)', png, out, String(q)]);
    if (readFileSync(out).length < 400_000) break;
  }
  console.log(`sheet-${w.id}.webp`);
}
await browser.close();

const clip = (w, i) => join(folder, `clip-${w.id}-${i + 1}.mp4`);
writeFileSync(join(folder, 'clips.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>새 무기 영상</title><style>
body{margin:0;background:#0e1115;color:#e8edf0;${FONT};word-break:keep-all}header{position:sticky;top:0;z-index:1;display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px;background:#0e1115f0}
button{font:inherit;color:inherit;background:#232b33;border:1px solid #323c45;border-radius:6px;padding:7px 14px;cursor:pointer}button.on{border-color:#ff9a2e;color:#ffd9a8;background:#3a2c1b}button:focus-visible{outline:2px solid #ff9a2e}
section{padding:4px 12px 16px}h1{font-size:20px;margin:8px 0}.row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}figure{margin:0}video{width:100%;display:block;background:#000;border-radius:6px;cursor:pointer}
figcaption{margin-top:6px;font-size:14px;line-height:1.4;color:#b9c4cb}b{color:#e8edf0;margin-right:6px}.big{grid-column:1/-1;order:-1}</style></head><body>
<header><button id="play">모두 멈춤</button><button id="again">처음부터</button><button data-rate="1" class="on">제 속도</button><button data-rate="0.25">1/4 속도</button></header>
${weapons.map((w) => `<section><h1>${w.name}</h1><div class="row">${w.forms.map((_, i) => `<figure><video muted loop playsinline autoplay src="${data(clip(w, i), 'video/mp4')}"></video><figcaption><b>${w.names[i]}</b>${w.ideas[i]}</figcaption></figure>`).join('')}</div></section>`).join('')}
<p style="padding:0 12px 20px;color:#98a5ae">영상을 누르면 크게 보이고 소리가 납니다. 한 번 더 누르면 돌아갑니다.</p>
<script>
const all=[...document.querySelectorAll('video')],play=document.getElementById('play');let on=true;
const show=()=>{for(const v of all)on?v.play().catch(()=>{}):v.pause();play.textContent=on?'모두 멈춤':'모두 재생'};
play.onclick=()=>{on=!on;show()};
document.getElementById('again').onclick=()=>{for(const v of all)v.currentTime=0;on=true;show()};
for(const b of document.querySelectorAll('[data-rate]'))b.onclick=()=>{for(const v of all)v.playbackRate=+b.dataset.rate;for(const o of document.querySelectorAll('[data-rate]'))o.classList.toggle('on',o===b)};
for(const v of all)v.onclick=()=>{const f=v.parentElement,big=!f.classList.contains('big');for(const o of all){o.muted=true;o.parentElement.classList.remove('big')}if(big){f.classList.add('big');v.muted=false;v.currentTime=0;on=true;show();f.scrollIntoView({block:'center'})}};
</script></body></html>`);
rmSync(temp, { recursive: true });
console.log('clips.html');
