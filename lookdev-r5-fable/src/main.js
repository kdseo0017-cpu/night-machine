// The page: reads the address values, runs the stage in fixed steps, hands each draw list to the view.
//
//   ?scene=day|night|peace|dark|lever|start|anchor|placeA|placeB|chase   (small = start)
//   &breach=1     night raid: outer wall (23,9) is knocked down
//   &t=12         frozen picture 12 s after the scene starts (without t the scene keeps moving)
//   &count=200    raid with exactly 200 monsters (structure-number test)
//   &tilt=80      camera tilt in degrees (default 90 = straight down; the buttons offer 90, 80, 70)
//   &home=40      share of power the home gets, 0-100 (dark era and chase: the rooms dim like starved bulbs)
//   &stall=1      dark era: the machine stops at 4 s and its 15 s of grace start
//   &fps=1        show frames per second and the structure numbers
//   &ss=2         render at twice the resolution
//   &q=low|high   quality: low = no MSAA, smaller shadow maps, fewer beam and contact-shadow samples
//   &life=0|1|2   how much grass and moss the start terrain carries: sparse / medium / plenty (default 1)
//   &ground=crack round 4's cracked bedrock instead of the start terrain (kept for comparison)
//   &dir=45       travel direction in degrees, 0 = top of the screen, clockwise (a viewing check, not a game rule)
//   &attach=1     start scene: a second module is assembled on the east side from 8 s to 11 s
//
// Scenes switch without loading the page again: the stage is recreated, the view stays.
import { View } from './view/view.js';
import { SCENES } from './stage/scenes.js';
import { createSim, DT } from './stage/sim.js';

const q = new URLSearchParams(location.search);
const num = (k) => (q.has(k) && q.get(k) !== '' && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
const opt = {
  scene: q.get('scene') === 'small' ? 'start' : SCENES[q.get('scene')] ? q.get('scene') : 'night',
  breach: q.get('breach') === '1',
  count: num('count') || 0,
  tilt: Math.min(90, Math.max(35, num('tilt') || 90)),
  home: num('home') === null ? null : Math.min(100, Math.max(0, num('home'))),
  stall: q.get('stall') === '1',
  t: num('t') === null ? null : Math.max(0, num('t')),
  fps: q.get('fps') === '1',
  ss: Math.min(3, Math.max(0.5, num('ss') || 1)),
  q: q.get('q') === 'low' ? 'low' : 'high',
  life: [0, 1, 2].includes(num('life')) ? num('life') : 1,
  ground: q.get('ground') === 'crack' ? 'crack' : 'waste',
  dir: num('dir') === null ? 0 : ((num('dir') % 360) + 360) % 360,
  attach: q.get('attach') === '1',
};

const lookdev = (window.__lookdev = { ready: false, info: () => ({}) });
const errBox = document.getElementById('err');
window.addEventListener('error', (e) => { errBox.textContent = String(e.message); });

const canvas = document.getElementById('c');
const view = new View(canvas, { ss: opt.ss, quality: opt.q });
lookdev.info = () => view.info();
lookdev.renderer = view.renderer;
lookdev.scene = view.scene;
lookdev.camera = view.camera;
lookdev.view = view;

const fit = () => view.resize(window.innerWidth, window.innerHeight);
fit();

let sim = null;
function start() {
  const cfg = SCENES[opt.scene].make({ breach: opt.breach, count: opt.count, home: opt.home === null ? undefined : opt.home / 100, stall: opt.stall, attach: opt.attach });
  // looks only: which ground, how much life on it, which way the machine travels
  Object.assign(cfg, { ground: opt.ground, life: opt.life, dir: (opt.dir * Math.PI) / 180 });
  sim = createSim(cfg);
  lookdev.sim = sim;
  // live only: a scripted attach starts at 8 s; skip the wait so the button shows it at once
  if (opt.t === null && cfg.attach) for (let i = 0, n = Math.round((cfg.attach.at - 0.6) / DT); i < n; i++) sim.step();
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
  if (opt.home !== null) p.set('home', String(opt.home));
  if (opt.stall) p.set('stall', '1');
  if (opt.fps) p.set('fps', '1');
  if (opt.ss !== 1) p.set('ss', String(opt.ss));
  if (opt.q !== 'high') p.set('q', opt.q);
  if (opt.life !== 1) p.set('life', String(opt.life));
  if (opt.ground !== 'waste') p.set('ground', opt.ground);
  if (opt.dir) p.set('dir', String(opt.dir));
  if (opt.attach && opt.scene === 'start') p.set('attach', '1');
  history.replaceState(null, '', `?${p}`);
}
const RAIDS = new Set(['day', 'night']);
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
  for (const [id, sc] of Object.entries(SCENES)) add(sc.label, id === opt.scene, () => { opt.scene = id; opt.breach = false; opt.stall = false; opt.home = null; opt.attach = false; restart(); });
  gap();
  if (opt.scene === 'night') add('벽 1칸 파손', sim.breached, () => { opt.breach = !sim.breached; sim.setBreach(opt.breach); address(); buttons(); });
  if (RAIDS.has(opt.scene)) add('괴물 200', opt.count === 200, () => { opt.count = opt.count === 200 ? 0 : 200; restart(); });
  if (opt.scene === 'dark' || opt.scene === 'chase') {
    for (const h of [100, 70, 40, 0]) add(`집 전력 ${h}%`, (opt.home ?? (opt.scene === 'chase' ? 60 : 100)) === h, () => { opt.home = h; restart(); });
  }
  if (opt.scene === 'dark') add('멈춤(유예 15초)', opt.stall, () => { opt.stall = !opt.stall; restart(); });
  if (opt.scene === 'start') add('2번째 모듈 붙이기 (1칸 접촉)', opt.attach, () => { opt.attach = !opt.attach; restart(); });
  gap();
  // how much grass and moss the start terrain carries
  ['풀 드묾', '풀 중간', '풀 많음'].forEach((label, i) => add(label, opt.life === i && opt.ground === 'waste', () => { opt.life = i; opt.ground = 'waste'; restart(); }));
  add('4차 땅(균열)', opt.ground === 'crack', () => { opt.ground = opt.ground === 'crack' ? 'waste' : 'crack'; restart(); });
  gap();
  for (const deg of [90, 80, 70]) add(`기울기 ${deg}°`, opt.tilt === deg, () => { opt.tilt = deg; address(); buttons(); });
  add('숫자 표시', opt.fps, () => { opt.fps = !opt.fps; address(); buttons(); });
  add('다시 시작', false, restart);
}
function restart() {
  start();
  address();
  buttons();
  warmUp();
}
// Build the shaders for every lamp count the scene can reach now, so the first lever pull does not stutter.
function warmUp() {
  view.sync(sim.drawList(opt.tilt));
  view.warm();
}

function showNumbers(fps) {
  hud.style.display = opt.fps ? 'block' : 'none';
  if (!opt.fps) return;
  const i = view.info(), g = sim.state.grace ?? -1;
  hud.textContent =
    `${fps === null ? 'frozen' : fps.toFixed(0) + ' fps'}  t ${sim.state.time.toFixed(1)}\n` +
    `draw calls ${i.drawCalls}\ntriangles ${i.triangles}\n` +
    `lights ${i.lights} (on ${i.activeLights}, shadow ${i.shadowLights})\n` +
    `flashes ${i.flashes}/12  cones ${i.cones}/4\n` +
    `textures ${i.textures}  programs ${i.programs}\npost passes ${i.postPasses}  msaa ${i.msaa}\n` +
    `monsters ${i.monsters}` +
    (i.warnings.length ? `\n! ${i.warnings.join('\n! ')}` : '');
}

start();
if (opt.t !== null) {
  // frozen picture: advance the stage to exactly t, draw once
  document.body.classList.add('fixed');
  const steps = Math.round(opt.t / DT);
  for (let i = 0; i < steps; i++) sim.step();
  draw();
  draw(); // second pass so every shadow map and buffer upload has settled
  showNumbers(null);
  lookdev.ready = true;
} else {
  buttons();
  warmUp();
  window.addEventListener('resize', fit);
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
