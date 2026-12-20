import { Pipeline } from './render.js';
import { SCENES, buildScene } from './scenes.js';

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
  const s = buildScene(state.scene, { breach: state.breach }, W, H);
  if (q.get('passes')) s.look.passes = Number(q.get('passes'));
  if (q.get('nobloom')) s.look.bloom = [0, 0, 1];
  const ms = pipe.render(s.scene, s.camera, s.look);
  // free the scene's geometry so switching scenes does not pile up memory
  s.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  note.textContent = `장면 ${state.scene} · 조명 ${s.look.passes}겹 · 만들기 ${(performance.now() - t0 - ms).toFixed(0)}ms · 그리기 ${ms.toFixed(0)}ms`;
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
