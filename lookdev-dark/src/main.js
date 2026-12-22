// The page: reads the address values, runs the stage in fixed steps, hands each draw list to the view.
//
//   ?scene=come|run|lost|host|saved|dawn   which scene (default: come)
//   &t=6          frozen picture 6 s after the scene starts (without t the scene keeps moving)
//   &safe=1       reduce flashing: whatever brightens in a short time does so less, and more softly
//   &slow=0.25    play at a quarter speed (live only; a frozen picture is the same either way)
//   &zoom=1|0.75|0.6   how close the camera is (default 0.75)
//   &tilt=80      camera tilt in degrees
//   &way=sheet|plates|cloud   the three ways that were tried for the dark (default: sheet)
//   &fps=1        show frames per second and the structure numbers
//   &q=low|high   quality: low = no MSAA, smaller shadow maps and baked pictures, fewer beam and contact-shadow samples
//   &ss=2         render at twice the resolution
//
// Scenes switch without loading the page again: the stage is recreated, the view stays.
import { View } from './view/view.js';
import { SCENES } from './stage/scenes.js';
import { createSim, DT } from './stage/sim.js';
import { Measure, STEPS } from './measure.js';

const q = new URLSearchParams(location.search);
const num = (k) => (q.has(k) && q.get(k) !== '' && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
const WAYS = ['sheet', 'plates', 'cloud'];
const opt = {
  scene: SCENES[q.get('scene')] ? q.get('scene') : 'come',
  t: num('t') === null ? null : Math.max(0, num('t')),
  safe: q.get('safe') === '1',
  slow: num('slow') !== null && num('slow') > 0 && num('slow') < 1 ? Math.max(0.05, num('slow')) : 1,
  zoom: num('zoom') === null ? 0.75 : Math.min(1.5, Math.max(0.5, num('zoom'))),
  tilt: Math.min(90, Math.max(35, num('tilt') || 80)),
  way: WAYS.includes(q.get('way')) ? q.get('way') : 'sheet',
  fps: q.get('fps') === '1',
  q: q.get('q') === 'low' ? 'low' : 'high',
  ss: Math.min(3, Math.max(0.5, num('ss') || 1)),
};
let paused = false;

const lookdev = (window.__lookdev = { ready: false, info: () => ({}) });
const errBox = document.getElementById('err');
window.addEventListener('error', (e) => { errBox.textContent = String(e.message); });

const view = new View(document.getElementById('c'), { ss: opt.ss, quality: opt.q, way: opt.way });
const fit = () => view.resize(window.innerWidth, window.innerHeight);
fit();

let sim = null;
function start() {
  const cfg = SCENES[opt.scene].make();
  cfg.camera = { ...cfg.camera, zoom: opt.zoom };
  sim = createSim(cfg);
  Object.assign(lookdev, { sim, view, info: () => view.info() });
}
function draw() {
  const list = sim.drawList(opt.tilt);
  list.safe = opt.safe;
  view.sync(list);
  view.render();
}
/** One step of the stage; a scene that is over starts again. */
function step() {
  sim.step();
  if (sim.loop && sim.now >= sim.loop - 1e-6) start();
}
// for tools: step the stage n times and draw the picture of that moment
lookdev.advance = (n) => { for (let i = 0; i < n; i++) step(); draw(); return sim.now; };

// ---------------------------------------------------------------- buttons (hidden on frozen pictures)
const ui = document.getElementById('ui'), hud = document.getElementById('hud');
function address() {
  const p = new URLSearchParams();
  p.set('scene', opt.scene);
  if (opt.zoom !== 0.75) p.set('zoom', String(opt.zoom));
  if (opt.tilt !== 80) p.set('tilt', String(opt.tilt));
  if (opt.way !== 'sheet') p.set('way', opt.way);
  if (opt.safe) p.set('safe', '1');
  if (opt.slow !== 1) p.set('slow', String(opt.slow));
  if (opt.fps) p.set('fps', '1');
  if (opt.q !== 'high') p.set('q', opt.q);
  if (opt.ss !== 1) p.set('ss', String(opt.ss));
  try { history.replaceState(null, '', `?${p}`); } catch { /* some viewers forbid it; the buttons work all the same */ }
}
const measure = new Measure(view.renderer, document.getElementById('measure'));
lookdev.measure = measure;
function measureNow() {
  if (measure.on) return;
  const was = { scene: opt.scene, slow: opt.slow };
  opt.slow = 1; paused = false;
  measure.start(
    (s) => { opt.scene = s.scene; start(); warmUp(); },
    (s) => { start(); for (let i = 0; i < Math.round(s.from / DT); i++) sim.step(); },
    () => { Object.assign(opt, was); restart(); });
  buttons();
}
let folded = false;
function buttons() {
  ui.textContent = '';
  const add = (label, on, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (on) b.className = 'on';
    b.onclick = fn;
    ui.appendChild(b);
  };
  const gap = () => { const s = document.createElement('span'); s.className = 'gap'; ui.appendChild(s); };
  const row = () => { const s = document.createElement('span'); s.className = 'row'; ui.appendChild(s); };
  add(folded ? '☰ 버튼 펼치기' : '✕ 접기', false, () => { folded = !folded; buttons(); });
  if (folded) return;
  for (const [id, sc] of Object.entries(SCENES)) add(sc.label, id === opt.scene, () => { opt.scene = id; restart(); });
  row();
  for (const [label, z] of [['가까이', 1], ['보통', 0.75], ['멀리', 0.6]]) add(`카메라 ${label}`, opt.zoom === z, () => { opt.zoom = z; sim.zoom(z); address(); buttons(); });
  gap();
  add('느린 재생', opt.slow !== 1, () => { opt.slow = opt.slow === 1 ? 0.25 : 1; address(); buttons(); });
  add(paused ? '▶ 계속' : '❚❚ 멈춤', paused, () => { paused = !paused; buttons(); });
  add('처음부터', false, () => restart());
  gap();
  add('점멸 줄이기', opt.safe, () => { opt.safe = !opt.safe; address(); buttons(); });
  add(`성능 재기 (${Math.round(STEPS.length * 9)}초)`, measure.on, measureNow);
  add('숫자 표시', opt.fps, () => { opt.fps = !opt.fps; address(); buttons(); showNumbers(0); });
}
function restart() { paused = false; start(); address(); buttons(); warmUp(); }
// build every shader the scene can reach now, so that nothing stutters later
function warmUp() { const l = sim.drawList(opt.tilt); l.safe = opt.safe; view.sync(l); view.warm(); }

function showNumbers(fps) {
  hud.style.display = opt.fps ? 'block' : 'none';
  if (!opt.fps) return;
  const i = view.info();
  hud.textContent = `${fps === null ? 'frozen' : fps.toFixed(0) + ' fps'}  t ${sim.now.toFixed(1)}\ndraw calls ${i.drawCalls}\ntriangles ${i.triangles}\n` +
    `lights ${i.lights} (on ${i.activeLights}, shadow ${i.shadowLights})\nbaked ${i.bakedMB} MB\ntextures ${i.textures}  programs ${i.programs}` + (i.warnings.length ? `\n! ${i.warnings.join('\n! ')}` : '');
}

async function run() {
  await view.load();
  start();
  if (opt.t !== null) {
    // frozen picture: advance the stage to exactly t, draw once
    document.body.classList.add('fixed');
    for (let i = 0, n = Math.round(opt.t / DT); i < n; i++) step();
    draw();
    draw(); // second pass so every shadow map and buffer upload has settled
    showNumbers(null);
    lookdev.ready = true;
    return;
  }
  buttons();
  warmUp();
  window.addEventListener('resize', fit);
  let last = performance.now(), acc = 0, frames = 0, since = last;
  const loop = (now) => {
    // slow motion and pause only change how fast the stage is stepped; the picture at a given t is the same
    acc += paused ? 0 : Math.min(0.1, (now - last) / 1000) * opt.slow;
    const before = last;
    last = now;
    let n = 0;
    while (acc >= DT && n < 6) { step(); acc -= DT; n++; }
    if (n === 6) acc = 0;
    measure.before();
    draw();
    measure.after(now, before);
    frames++;
    if (now - since >= 500) { showNumbers((frames * 1000) / (now - since)); frames = 0; since = now; }
    lookdev.ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
run().catch((e) => { errBox.textContent = String(e && e.message); throw e; });
