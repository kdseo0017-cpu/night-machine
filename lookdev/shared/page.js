// Shared page harness: scene buttons + a 1280x720 canvas. Each approach supplies render(canvas, sceneName, patch).
import { SCENE_ORDER, SCENES } from './scene.js';

export function mountPage({ title, render, makeCanvas, extraScenes = {} }) {
  document.title = title;
  const bar = document.getElementById('bar');
  const host = document.getElementById('stage');
  const canvas = makeCanvas ? makeCanvas(host) : (() => {
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = 1280 * dpr; c.height = 720 * dpr;
    c.style.width = '1280px'; c.style.height = '720px';
    host.appendChild(c);
    return c;
  })();
  const names = [...SCENE_ORDER, ...Object.keys(extraScenes)];
  for (const n of names) {
    const b = document.createElement('button');
    b.textContent = (SCENES[n] ?? extraScenes[n]).title;
    b.onclick = () => go(n);
    bar.appendChild(b);
  }
  async function go(n, patch) {
    const ex = extraScenes[n];
    await render(canvas, ex ? ex.scene : n, { ...(ex ? ex.patch : {}), ...(patch || {}) });
    [...bar.children].forEach((b, i) => b.classList.toggle('on', names[i] === n));
  }
  window.renderScene = async (n, patch) => { await go(n, patch); return true; };
  const q = new URLSearchParams(location.search);
  go(q.get('scene') || 'raid').then(() => { window.__ready = true; });
}
