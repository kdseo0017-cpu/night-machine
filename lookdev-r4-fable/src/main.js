// The page: reads the address values, runs the stage in fixed steps, hands each draw list to the view.
//
//   ?scene=day|night|dark|small|placeA|placeB|chase
//   &breach=1     night raid: outer wall (23,9) is knocked down
//   &t=12         frozen picture 12 s after the scene starts (without t the scene keeps moving)
//   &count=200    night raid with 200 monsters (structure-number test)
//   &tilt=75      camera tilt in degrees (default 90 = straight down)
//   &fps=1        show frames per second and the structure numbers
//   &ss=2         render at twice the resolution
import { View } from './view/view.js';
import { SCENES } from './stage/scenes.js';
import { createSim, DT } from './stage/sim.js';

const q = new URLSearchParams(location.search);
const opt = {
  scene: SCENES[q.get('scene')] ? q.get('scene') : 'night',
  breach: q.get('breach') === '1',
  count: Number(q.get('count')) || 0,
  tilt: Math.min(90, Math.max(35, Number(q.get('tilt')) || 90)),
  t: q.has('t') ? Math.max(0, Number(q.get('t')) || 0) : null,
  fps: q.get('fps') === '1',
  ss: Math.min(3, Math.max(0.5, Number(q.get('ss')) || 1)),
};

const lookdev = (window.__lookdev = { ready: false, info: () => ({}) });
const errBox = document.getElementById('err');
window.addEventListener('error', (e) => { errBox.textContent = String(e.message); });

const view = new View(document.getElementById('c'), { ss: opt.ss });
lookdev.info = () => view.info();
lookdev.renderer = view.renderer;
lookdev.scene = view.scene;
lookdev.camera = view.camera;

let sim = null;
function start() {
  sim = createSim(SCENES[opt.scene].make({ breach: opt.breach, count: opt.count }));
  lookdev.sim = sim;
}
function draw() {
  view.sync(sim.drawList(opt.tilt));
  view.render();
}

// ---------------------------------------------------------------- buttons (hidden on frozen pictures)
const ui = document.getElementById('ui'), hud = document.getElementById('hud');
function address() {
  const p = new URLSearchParams();
  p.set('scene', opt.scene);
  if (opt.breach) p.set('breach', '1');
  if (opt.count) p.set('count', String(opt.count));
  if (opt.tilt !== 90) p.set('tilt', String(opt.tilt));
  if (opt.fps) p.set('fps', '1');
  if (opt.ss !== 1) p.set('ss', String(opt.ss));
  history.replaceState(null, '', `?${p}`);
}
function buttons() {
  ui.textContent = '';
  const add = (label, on, fn) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (on) b.className = 'on';
    b.onclick = fn;
    ui.appendChild(b);
  };
  for (const [id, sc] of Object.entries(SCENES)) add(sc.label, id === opt.scene, () => { opt.scene = id; opt.breach = false; restart(); });
  const gap = document.createElement('span');
  gap.className = 'gap';
  ui.appendChild(gap);
  if (opt.scene === 'night') add('벽 1칸 파손', sim.breached, () => { opt.breach = !sim.breached; sim.setBreach(opt.breach); address(); buttons(); });
  if (opt.scene === 'night') add('괴물 200', opt.count === 200, () => { opt.count = opt.count === 200 ? 0 : 200; restart(); });
  add('기울기 75°', opt.tilt === 75, () => { opt.tilt = opt.tilt === 75 ? 90 : 75; address(); buttons(); });
  add('숫자 표시', opt.fps, () => { opt.fps = !opt.fps; address(); buttons(); });
}
function restart() {
  start();
  address();
  buttons();
}

function showNumbers(fps) {
  hud.style.display = opt.fps ? 'block' : 'none';
  if (!opt.fps) return;
  const i = view.info();
  hud.textContent = `${fps === null ? 'frozen' : fps.toFixed(0) + ' fps'}\ndraw calls ${i.drawCalls}\ntriangles ${i.triangles}\nlights ${i.lights} (shadow ${i.shadowLights}, point shadow ${i.pointShadows})\ntextures ${i.textures}  programs ${i.programs}\npost stages ${i.postStages}\nmonsters ${sim.state.monsters.length}`;
}

start();
if (opt.t !== null) {
  // frozen picture: advance the stage to exactly t, draw once
  document.body.classList.add('fixed');
  const steps = Math.round(opt.t / DT);
  for (let i = 0; i < steps; i++) sim.step();
  draw();
  draw(); // second pass so every shadow map and texture upload has settled
  showNumbers(null);
  lookdev.ready = true;
} else {
  buttons();
  let last = performance.now(), acc = 0, frames = 0, since = last, fps = 0;
  const loop = (now) => {
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    let n = 0;
    while (acc >= DT && n < 6) { sim.step(); acc -= DT; n++; }
    if (n === 6) acc = 0;
    draw();
    frames++;
    if (now - since >= 500) { fps = (frames * 1000) / (now - since); frames = 0; since = now; showNumbers(fps); }
    lookdev.ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
