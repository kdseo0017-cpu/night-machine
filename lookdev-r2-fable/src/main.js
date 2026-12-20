import { Pipeline } from './render.js';
import { SCENES, buildScene } from './scenes.js';
import { counts } from './actors.js';

const q = new URLSearchParams(location.search);
const W = 1920, H = 1080;
const ss = Number(q.get('ss') || 1.5);
const state = { scene: q.get('scene') || 'night', breach: q.get('breach') === '1' };
if (q.get('shot') === '1') document.body.classList.add('shot');

const canvas = document.getElementById('c');
const ui = document.getElementById('ui');
const note = document.getElementById('note');
let pipe;
try {
  pipe = new Pipeline(canvas, W, H, ss);
} catch (e) {
  note.textContent = 'WebGL을 열지 못했습니다: ' + e.message;
  throw e;
}

function draw() {
  const t0 = performance.now();
  counts.monsters = 0; counts.otters = 0;
  const s = buildScene(state.scene, { breach: state.breach }, W, H);
  if (q.get('passes')) s.look.passes = Number(q.get('passes'));
  if (q.get('nobloom')) s.look.bloom = [0, 0, 1];
  pipe.renderer.info.autoReset = false;
  pipe.renderer.info.reset();
  const ms = pipe.render(s.scene, s.camera, s.look);
  const inf = pipe.renderer.info.render;
  // free the scene's geometry so switching scenes does not pile up memory
  s.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  note.textContent = `장면 ${state.scene} · 수달 ${counts.otters} · 괴물 ${counts.monsters} · 조명 ${s.look.passes}겹 · 그리기 호출 ${inf.calls}번 · 삼각형 ${(inf.triangles / 1000).toFixed(0)}천 개 · 만들기 ${(performance.now() - t0 - ms).toFixed(0)}ms · 그리기 ${ms.toFixed(0)}ms`;
  window.__ready = true;
}

function buildUi() {
  ui.innerHTML = '';
  for (const sc of SCENES) {
    const b = document.createElement('button');
    b.textContent = sc.label;
    if (sc.id === state.scene) b.className = 'on';
    b.onclick = () => { state.scene = sc.id; refresh(); };
    ui.appendChild(b);
  }
  const b = document.createElement('button');
  b.textContent = state.breach ? '벽 1칸 파손: 켜짐' : '벽 1칸 파손: 꺼짐';
  if (state.breach) b.className = 'on';
  b.disabled = state.scene !== 'night';
  b.style.opacity = b.disabled ? 0.4 : 1;
  b.onclick = () => { state.breach = !state.breach; refresh(); };
  ui.appendChild(b);
}

function refresh() {
  window.__ready = false;
  buildUi();
  requestAnimationFrame(draw);
}
window.__set = (scene, breach) => { state.scene = scene; state.breach = !!breach; refresh(); };
refresh();
