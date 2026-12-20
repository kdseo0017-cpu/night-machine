// Page controls: one button steps through the scenes; query string drives screenshots.
//   ?scene=<id>&breach=1&t=0&shot=1   (shot=1 hides the controls and renders one still frame)
(function () {
  'use strict';
  const NM = window.NM;
  const q = new URLSearchParams(location.search);
  const canvas = document.getElementById('c');
  const shot = q.get('shot') === '1';
  if (shot) document.body.classList.add('shot');
  let idx = Math.max(0, NM.SCENES.findIndex((s) => s.id === q.get('scene')));
  let breach = q.get('breach') === '1';
  let sc = null;
  let t0 = performance.now();
  const fixedT = q.has('t') ? parseFloat(q.get('t')) : null;
  const breachEl = document.getElementById('breach');
  const animEl = document.getElementById('anim');
  const sceneBox = document.getElementById('scenes');

  function load() {
    const def = NM.SCENES[idx];
    sc = def.build({ breach });
    document.getElementById('breachBox').style.display = def.hasBreach ? '' : 'none';
    breachEl.checked = breach;
    [...sceneBox.children].forEach((b, i) => b.classList.toggle('on', i === idx));
  }
  NM.SCENES.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = s.label;
    b.onclick = () => { idx = i; load(); frame(true); };
    sceneBox.appendChild(b);
  });
  document.getElementById('next').onclick = () => { idx = (idx + 1) % NM.SCENES.length; load(); frame(true); };
  breachEl.onchange = () => { breach = breachEl.checked; load(); frame(true); };
  animEl.onchange = () => { if (animEl.checked) requestAnimationFrame(loop); };

  let last = 0;
  function frame(force) {
    const t = fixedT !== null ? fixedT : animEl.checked ? (performance.now() - t0) / 1000 : 0;
    const a = performance.now();
    NM.render(canvas, sc, t);
    last = performance.now() - a;
    window.__frameMs = last;
  }
  function loop() {
    if (!animEl.checked || shot) return;
    frame();
    // keep it gentle on slow machines
    setTimeout(() => requestAnimationFrame(loop), Math.max(0, 50 - last));
  }
  load();
  try {
    frame(true);
    window.__ready = true;
  } catch (e) {
    window.__error = String(e && e.stack || e);
    throw e;
  }
  if (!shot) requestAnimationFrame(loop);
})();
