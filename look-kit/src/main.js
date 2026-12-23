// The director's page. Address values (for tools and frozen pictures):
//   ?scene=show|home|raid|steps|drive   &thing=<menu entry of the showroom>   &light=day|dusk|night|alarm
//   &t=12       frozen picture at second 12 (the page then has no buttons unless &ui=1)
//   &step=a|b|c|both   firing steps: one layer, single pieces, joined platform, a and b half and half      &tier=2 heart generator of tier 2
//   &night=1 (drive, steps)   &day=1 (attack)
//   &zoom=2  &x=9 &y=4.5  &tilt=80   camera      &safe=1 less flashing      &ss=2 double resolution      &q=low
import { View } from './view/view.js';
import { HomeScene, StepScene } from './stage/living.js';
import { RaidScene } from './stage/raid.js';
import { DriveScene } from './stage/drive.js';
import { ShowScene } from './stage/show.js';
import { GROUPS, NAME } from './page/words.js';
import { Measure } from './measure.js';
import { KIT } from './kit/index.js';
import { RigSet } from './kit/rig.js';

const q = new URLSearchParams(location.search), num = (k) => (q.has(k) && Number.isFinite(+q.get(k)) ? +q.get(k) : null), $ = (id) => document.getElementById(id);
const SCENES = { show: ['1 전시실', ShowScene], home: ['2 살아 있는 기지', HomeScene], raid: ['3 습격', RaidScene], steps: ['4 발판 비교', StepScene], drive: ['주행', DriveScene] };
const opt = {
  scene: SCENES[q.get('scene')] ? q.get('scene') : 'home', thing: NAME[q.get('thing')] ? q.get('thing') : 'otterLooks', light: q.get('light') || 'day', step: ['a', 'b', 'c', 'both'].includes(q.get('step')) ? q.get('step') : null,
  t: num('t'), tier: num('tier') === 2 ? 2 : 1, zoom: num('zoom'), x: num('x'), y: num('y'), tilt: num('tilt') ?? 80, safe: q.get('safe') === '1', ss: num('ss') || 1, q: q.get('q') === 'low' ? 'low' : 'high', night: q.get('night') === '1', day: q.get('day') === '1', slow: 1, numbers: q.get('numbers') === '1',
};
const frozen = opt.t !== null;
window.addEventListener('error', (e) => { $('err').textContent = String(e.message); });
const canvas = $('c'), view = new View(canvas, { ss: opt.ss * (frozen ? 1 : Math.min(1.5, window.devicePixelRatio || 1)), quality: opt.q });
let scene = null, clock = 0, paused = false, cam = { x: 9, y: 4.5, zoom: 2 }, info = null;
const resize = () => { view.resize(innerWidth, innerHeight); };
resize();

const homeZoom = () => Math.min((innerWidth * 0.94) / view.px / 21.5, (innerHeight * 0.86) / view.px / 12.4);
/** The distance of the game's usual camera: 27 pixels a tile on a 1080-line screen. */
const GAME = 0.75;
function frameCamera() {
  if (scene instanceof ShowScene) { // beside the menu on the left, between the two rows of buttons
    const menu = document.body.classList.contains('bare') ? 0 : 196, zoom = scene.fit(view.px, innerWidth - menu, innerHeight - (menu ? 110 : 0));
    cam = { x: 22 - menu / 2 / (view.px * zoom), y: 13.15, zoom };
  }
  else cam = { x: 9, y: 4.5, zoom: homeZoom() };
  if (scene instanceof RaidScene) cam.zoom *= 0.78; else if (scene instanceof DriveScene) { cam.zoom *= 0.8; cam.y = 6; }
  if (opt.zoom !== null) cam.zoom = opt.zoom;
  if (opt.x !== null) cam.x = opt.x;
  if (opt.y !== null) cam.y = opt.y;
}
function open(id = opt.scene) {
  if (scene) scene.dispose();
  opt.scene = id;
  scene = new SCENES[id][1](view, { step: opt.step || 'c', tier: opt.tier, night: opt.night, day: opt.day, light: opt.light, thing: opt.thing });
  clock = scene.start;
  frameCamera();
}
function draw(t, dt) {
  view.look({ x: cam.x, y: cam.y, zoom: cam.zoom, tilt: opt.tilt });
  view.begin(opt.safe);
  const f = scene.frame(t, dt);
  f.camera = cam;
  view.end(f);
  scene.base.glow();
}
const kit = (window.__kit = { ready: false, info: () => ({ ...view.info(), monsters: scene?.monsters || 0 }), view, opt, get scene() { return scene; }, draw, open, set clock(v) { clock = v; }, get clock() { return clock; }, cam: () => cam,
  renderer: view.renderer,
  /** For the tools: go on by n sixtieths of a second and draw; gives the new time. */
  advance(n) { clock += n / 60; if (scene.length && clock >= scene.length) clock -= scene.length; draw(clock, n / 60); return clock; },
  /** For tools/show.mjs: one entry of the showroom, frozen at second t. */
  show(thing, zoom, t) { opt.thing = thing; opt.zoom = zoom; scene.pick(thing); frameCamera(); draw(t, 0); draw(t, 0); clock = t; words(); },
  /** For tools/report.mjs: what one copy of every thing costs. */
  report: () => Object.keys(KIT).map((id) => { const o = KIT[id].build({ cap: 1 }), R = o instanceof RigSet ? Object.values(o.rigs) : [o], t = R.map((r) => r.tri); const out = { id, size: (KIT[id].size || [1, 1]).join(' x '), tri: Math.min(...t) === Math.max(...t) ? `${t[0]}` : `${Math.min(...t)} - ${Math.max(...t)}`, calls: R.length, parts: Math.max(...R.map((r) => r.bones.length)) }; o.dispose(); return out; }),
});

// ---------------------------------------------------------------------------------------------------- the buttons
function button(box, label, on, fn, tip) { const b = document.createElement('button'); b.textContent = label; if (on) b.className = 'on'; if (tip) b.title = tip; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.onclick = () => { fn(); buttons(); }; box.appendChild(b); return b; }
const measure = new Measure(view, $('measure'), { open, setClock: (t) => { clock = t; }, options: opt, done: () => { open(); buttons(); } });
kit.measure = measure;
function buttons() {
  const tabs = $('tabs'), bar = $('bar'), list = $('list'), gap = () => { const s = document.createElement('span'); s.className = 'gap'; bar.appendChild(s); };
  tabs.textContent = bar.textContent = '';
  for (const id in SCENES) button(tabs, SCENES[id][0], opt.scene === id && !measure.on, () => { if (!measure.on) { opt.zoom = null; open(id); warm(); } });
  button(tabs, '5 성능 재기 (약 40초)', measure.on, () => measure.start());
  list.style.display = opt.scene === 'show' ? 'block' : 'none';
  if (opt.scene === 'show') {
    const keep = list.scrollTop; list.textContent = '';
    for (const [title, ids] of GROUPS) { const h = document.createElement('h2'); h.textContent = title; list.appendChild(h); for (const id of ids) button(list, NAME[id], opt.thing === id, () => { opt.thing = id; opt.zoom = null; scene.pick(id); frameCamera(); }); }
    list.scrollTop = keep;
    for (const [k, w] of [['day', '낮'], ['dusk', '저녁'], ['night', '밤 (실내등)'], ['alarm', '비상등']]) button(bar, w, opt.light === k, () => { opt.light = k; scene.o.light = k; });
    gap();
  }
  if (opt.scene === 'home') { for (const [t, w] of [[6, '낮'], [30, '저녁'], [44, '밤']]) button(bar, `${w}으로`.replace('저녁으로', '저녁으로'), false, () => { clock = t; }); gap(); }
  if (opt.scene === 'raid') { button(bar, '처음부터', false, () => { clock = 0; }); button(bar, '한창 싸울 때로', false, () => { clock = 14; }); button(bar, opt.day ? '밤 습격으로' : '낮 습격으로', false, () => { opt.day = !opt.day; scene.o.day = opt.day; }); gap(); }
  if (opt.scene === 'drive') { button(bar, opt.night ? '낮으로' : '밤으로', false, () => { opt.night = !opt.night; scene.o.night = opt.night; }); gap(); }
  if (opt.scene === 'steps') {
    const set = (k) => () => { opt.step = k; scene.setStep(k); };
    button(bar, '(다) 합친 안', scene.step === 'c', set('c')); button(bar, '(가) 한 층', scene.step === 'a', set('a')); button(bar, '(나) 낱개', scene.step === 'b', set('b')); button(bar, '왼쪽 (가) · 오른쪽 (나)', scene.step === 'both', set('both'));
    button(bar, opt.night ? '낮으로' : '밤으로', false, () => { opt.night = !opt.night; scene.o.night = opt.night; }); gap();
  } else if (opt.scene !== 'show') { button(bar, `발판: ${{ a: '(가) 한 층', b: '(나) 낱개', c: '(다) 합친 안' }[scene.step] || '(가)·(나)'}`, false, () => { opt.step = { c: 'a', a: 'b' }[scene.step] || 'c'; scene.setStep(opt.step); }, '누르면 (다), (가), (나) 순서로 바꿉니다'); button(bar, `심장 ${opt.tier}단계`, false, () => { opt.tier = 3 - opt.tier; scene.o.tier = opt.tier; }); gap(); }
  button(bar, '게임 거리', Math.abs(cam.zoom - GAME) < 0.01, () => { cam.zoom = GAME; }, '게임에서 보통 보는 거리 (한 칸 27픽셀)'); button(bar, '전체', false, () => { opt.zoom = null; frameCamera(); }); button(bar, '가까이', false, () => { cam.zoom = Math.min(6, cam.zoom * 1.5); });
  gap();
  button(bar, paused ? '계속' : '멈춤', paused, () => { paused = !paused; }); button(bar, '느리게', opt.slow !== 1, () => { opt.slow = opt.slow === 1 ? 0.25 : 1; });
  button(bar, '점멸 줄이기', opt.safe, () => { opt.safe = !opt.safe; }); button(bar, '숫자 보기', opt.numbers, () => { opt.numbers = !opt.numbers; });
}
/** Names under the things of the showroom, and one line of what is happening. */
let sayText = null;
function words() {
  const box = $('labels'), show = scene instanceof ShowScene;
  const list = show ? scene.at : [];
  while (box.children.length > list.length) box.lastChild.remove();
  while (box.children.length < list.length) box.appendChild(document.createElement('div'));
  const s = view.px * cam.zoom, tilt = Math.sin((opt.tilt * Math.PI) / 180);
  list.forEach((a, i) => { const el = box.children[i], text = a.label; if (el.textContent !== text) el.textContent = text; el.style.left = `${innerWidth / 2 + (a.x - cam.x) * s}px`; el.style.top = `${innerHeight / 2 + (a.z + scene.set.d / 2 - 0.42 - cam.y) * s * tilt}px`; el.style.display = s < 22 ? 'none' : ''; });
  const line = show ? [scene.title, scene.note] : opt.scene === 'steps' ? ['발판 세 안', { c: '(다) 짙은 판이 바닥과 뚜렷이 갈리고, 이어 놓으면 테두리와 줄무늬가 한 덩어리로 이어집니다. 작은 노란 눈금이 칸의 경계입니다.', a: '(가) 바깥벽과 같은 돌로 벽을 따라 한 층으로 이어집니다.', b: '(나) 칸마다 따로 놓습니다.', both: '왼쪽 절반은 (가) 벽을 따라 한 층, 오른쪽 절반은 (나) 칸마다 따로 놓는 발판입니다.' }[scene.step]] : ['', scene.caption ? scene.caption(clock) : ''];
  const text = line.join('|');
  if (text !== sayText) { sayText = text; const say = $('say'); say.textContent = ''; say.hidden = !line[0] && !line[1]; if (line[0]) { const b = document.createElement('b'); b.textContent = line[0]; say.appendChild(b); } const p = document.createElement('span'); p.textContent = line[1]; say.appendChild(p); }
}
let hudAt = 0, frames = 0, cpu = 0;
function numbers(now) {
  const hud = $('hud'); hud.style.display = opt.numbers ? 'block' : 'none';
  if (now - hudAt < 500) return;
  if (opt.numbers) { const i = view.info(); hud.textContent = `초당 그림 ${((frames * 1000) / (now - hudAt)).toFixed(0)}\n스크립트 ${(cpu / Math.max(1, frames)).toFixed(1)} ms\n그리기 명령 ${i.drawCalls}\n삼각형 ${i.triangles.toLocaleString()}\n등 ${i.activeLights}  그림자 ${i.shadowLights}${i.warnings.length ? `\n! ${i.warnings.join('\n! ')}` : ''}`; }
  hudAt = now; frames = 0; cpu = 0;
}
// ---- drag to move, wheel to come closer
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!drag) return; const s = view.px * cam.zoom; cam.x = drag.cx - (e.clientX - drag.x) / s; cam.y = drag.cy - (e.clientY - drag.y) / s; });
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoom = Math.min(7, Math.max(0.5, cam.zoom * Math.exp(-e.deltaY * 0.0012))); }, { passive: false });

function warm() { draw(clock, 0); view.warm(); }
document.body.classList.toggle('bare', frozen && q.get('ui') !== '1');
open();
if (frozen) {
  if (q.get('ui') === '1') buttons();
  draw(opt.t, 0); draw(opt.t, 0);
  clock = opt.t; words();
  kit.ready = true;
} else {
  buttons(); warm();
  addEventListener('resize', () => { resize(); if (opt.zoom === null) frameCamera(); });
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000), before = last; last = now;
    if (!paused || measure.on) clock += dt * (measure.on ? 1 : opt.slow);
    if (scene.length && clock >= scene.length) clock -= scene.length;
    const c0 = performance.now();
    measure.before(); draw(clock, dt); const c1 = performance.now(); measure.after(now, before, c1 - c0);
    words(); frames++; cpu += c1 - c0; numbers(now);
    kit.ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
