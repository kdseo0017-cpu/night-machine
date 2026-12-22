// The page: reads the address values, runs the stage in fixed steps, hands each draw list to the view.
//
//   ?scene=blast      round 7: one perfected blast, ten seconds, over and over (the default of this folder)
//   &fire=0 &air=0 &cam=0 &shake=0 &dirt=0   switch one stage of round 7 off: baked fire and smoke, bending air,
//                     shake and exposure, the shake alone, relief of the outside ground (all off = the round 6 way)
//
//   ?scene=day|night|peace|dark|lever|start|anchor|range|placeA|placeB|chase   (small = start)
//
//   the firing range (round 6), ?scene=range:
//   &weapon=mlrs|thermo|rail|beam|rotary|basic|mortar|all   which weapon fires (default mlrs)
//   &ripple=0.1|0.2   rocket artillery: seconds between rockets (default 0.2)
//   &aim=spread|focus rocket artillery: carpet, or guided onto what a rocket did not kill (default spread)
//   &core=orange|white thermobaric round: the heart of the dome of fire (default orange)
//   &rail=1|2         railgun: seconds between shots (default 1)
//   &sweep=3          white beam: seconds one sweep lasts (default 3)
//   &charge=9         white beam: seconds it charges between sweeps (default 9; the button offers 3)
//   &sky=day          the range under the thin sun instead of at night
//   &zoom=0.75        how close the camera is (1 = round 5's game camera; the range defaults to 0.75)
//   &event=grandA|grandB|horror   a background event (scenes range, night, peace, dark); looks only
//   &safe=1           reduce flashes: every flash changes less and the big ones rise and fall softly
//   &slow=0.25        play at a quarter speed (live only; a frozen picture at &t= is the same either way)
//
//   &breach=1     night raid: outer wall (23,9) is knocked down
//   &t=12         frozen picture 12 s after the scene starts (without t the scene keeps moving)
//   &count=200    raid with exactly 200 monsters (structure-number test)
//   &tilt=80      camera tilt in degrees (default 80, the director's first choice; 90 = straight down as in round 5)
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
import { SCENES, WEAPON_KINDS } from './stage/scenes.js';
import { EVENT_KINDS } from './stage/events.js';
import { createSim, DT } from './stage/sim.js';
import { Measure } from './measure.js';
import { MAX_FLASH } from './view/lit.js';

const q = new URLSearchParams(location.search);
const num = (k) => (q.has(k) && q.get(k) !== '' && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
const opt = {
  scene: q.get('scene') === 'small' ? 'start' : SCENES[q.get('scene')] ? q.get('scene') : 'blast',
  fire: q.get('fire') !== '0', air: q.get('air') !== '0', cam: q.get('cam') !== '0', shake: q.get('shake') !== '0', dirt: q.get('dirt') !== '0',
  breach: q.get('breach') === '1',
  count: num('count') || 0,
  tilt: Math.min(90, Math.max(35, num('tilt') || 80)),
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
  weapon: WEAPON_KINDS.includes(q.get('weapon')) ? q.get('weapon') : 'mlrs',
  ripple: num('ripple') === 0.1 ? 0.1 : 0.2,
  aim: q.get('aim') === 'focus' ? 'focus' : 'spread',
  core: q.get('core') === 'white' ? 'white' : 'orange',
  rail: num('rail') === 2 ? 2 : 1,
  sweep: num('sweep') === null ? 3 : Math.min(12, Math.max(1, num('sweep'))),
  charge: num('charge') === null ? 9 : Math.min(20, Math.max(1.5, num('charge'))),
  sky: q.get('sky') === 'day' ? 'day' : 'night',
  zoom: num('zoom') === null ? null : Math.min(1.5, Math.max(0.5, num('zoom'))),
  event: EVENT_KINDS.includes(q.get('event')) ? q.get('event') : null,
  safe: q.get('safe') === '1',
  slow: num('slow') !== null && num('slow') > 0 && num('slow') < 1 ? Math.max(0.05, num('slow')) : 1,
};
const EVENT_SCENES = new Set(['range', 'night', 'peace', 'dark']);
let paused = false;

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
  const cfg = SCENES[opt.scene].make({
    breach: opt.breach, count: opt.count, home: opt.home === null ? undefined : opt.home / 100, stall: opt.stall, attach: opt.attach,
    weapon: opt.weapon, ripple: opt.ripple, aim: opt.aim, core: opt.core, rail: opt.rail, sweep: opt.sweep, charge: opt.charge, sky: opt.sky,
  });
  // looks only: which ground, how much life on it, which way the machine travels, how close the camera is, a background event
  Object.assign(cfg, { ground: opt.ground, life: opt.life, dir: (opt.dir * Math.PI) / 180, event: EVENT_SCENES.has(opt.scene) ? opt.event : cfg.event || null, safe: opt.safe });
  if (opt.zoom !== null) cfg.camera = { ...cfg.camera, zoom: opt.zoom };
  sim = createSim(cfg);
  lookdev.sim = sim;
  // live only: a scripted attach starts at 8 s; skip the wait so the button shows it at once
  if (opt.t === null && cfg.attach) for (let i = 0, n = Math.round((cfg.attach.at - 0.6) / DT); i < n; i++) sim.step();
}
const stages = { fire: true, air: true, cam: true, shake: true, dirt: true };
function listNow() {
  for (const k in stages) stages[k] = opt[k] && !(k === 'shake' && !opt.cam);
  const list = sim.drawList(opt.tilt);
  list.safe = opt.safe;
  list.stages = opt.scene === 'blast' ? stages : null;
  return list;
}
function draw() {
  view.sync(listNow());
  view.render();
}
// for tools (flashcheck): step the stage n times and draw the picture of that moment
lookdev.advance = (n) => { for (let i = 0; i < n; i++) sim.step(); draw(); return sim.state.time; };

// ---------------------------------------------------------------- buttons (hidden on frozen pictures)
const ui = document.getElementById('ui'), hud = document.getElementById('hud');
function address() {
  const p = new URLSearchParams();
  p.set('scene', opt.scene);
  if (opt.breach) p.set('breach', '1');
  if (opt.count) p.set('count', String(opt.count));
  if (opt.tilt !== 80) p.set('tilt', String(opt.tilt));
  if (opt.home !== null) p.set('home', String(opt.home));
  if (opt.stall) p.set('stall', '1');
  if (opt.fps) p.set('fps', '1');
  if (opt.ss !== 1) p.set('ss', String(opt.ss));
  if (opt.q !== 'high') p.set('q', opt.q);
  if (opt.life !== 1) p.set('life', String(opt.life));
  if (opt.ground !== 'waste') p.set('ground', opt.ground);
  if (opt.dir) p.set('dir', String(opt.dir));
  if (opt.attach && opt.scene === 'start') p.set('attach', '1');
  if (opt.scene === 'range') {
    p.set('weapon', opt.weapon);
    if (opt.ripple !== 0.2) p.set('ripple', String(opt.ripple));
    if (opt.aim !== 'spread') p.set('aim', opt.aim);
    if (opt.core !== 'orange') p.set('core', opt.core);
    if (opt.rail !== 1) p.set('rail', String(opt.rail));
    if (opt.sweep !== 3) p.set('sweep', String(opt.sweep));
    if (opt.charge !== 9) p.set('charge', String(opt.charge));
    if (opt.sky !== 'night') p.set('sky', opt.sky);
  }
  if (opt.zoom !== null) p.set('zoom', String(opt.zoom));
  if (opt.event && EVENT_SCENES.has(opt.scene)) p.set('event', opt.event);
  if (opt.scene === 'blast') for (const k of ['fire', 'air', 'cam', 'shake', 'dirt']) if (!opt[k]) p.set(k, '0');
  if (opt.safe) p.set('safe', '1');
  if (opt.slow !== 1) p.set('slow', String(opt.slow));
  history.replaceState(null, '', `?${p}`);
}
// ---------------------------------------------------------------- how fast it runs, stage by stage
const box = document.getElementById('measure'), measure = new Measure(view.renderer, box);
lookdev.measure = measure;
box.onclick = () => { if (!measure.on) box.style.display = 'none'; };
async function measureNow() {
  if (measure.on) return;
  const keys = Object.keys(stages), was = { slow: opt.slow, ...Object.fromEntries(keys.map((k) => [k, opt[k]])) };
  if (opt.scene !== 'blast') { opt.scene = 'blast'; opt.zoom = null; }
  opt.slow = 1; paused = false;
  await view.loadBakes();
  measure.start(
    (flags) => { for (const k of keys) opt[k] = !!flags[k]; },
    (again) => { start(); if (!again) warmUp(); },
    () => { Object.assign(opt, was); address(); buttons(); });
  folded = true;
  buttons();
}
const RAIDS = new Set(['day', 'night']);
let folded = opt.scene === 'blast'; // the panel starts folded where it would cover the base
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
  const note = (text) => { const s = document.createElement('span'); s.className = 'note'; s.textContent = text; ui.appendChild(s); };
  const W = opt.weapon, has = (k) => opt.scene === 'range' && (W === k || W === 'all');
  add(folded ? '☰ 조작 버튼 펼치기' : '✕ 접기', false, () => { folded = !folded; buttons(); });
  if (folded) {
    add('점멸 줄이기', opt.safe, () => { opt.safe = !opt.safe; sim.setSafe(opt.safe); address(); buttons(); });
    add('성능 재기 (50초)', measure.on, measureNow);
    return;
  }
  row();
  for (const [id, sc] of Object.entries(SCENES)) add(sc.label, id === opt.scene, () => { opt.scene = id; opt.breach = false; opt.stall = false; opt.home = null; opt.attach = false; opt.zoom = null; restart(); });
  gap();
  if (opt.scene === 'night') add('벽 1칸 파손', sim.breached, () => { opt.breach = !sim.breached; sim.setBreach(opt.breach); address(); buttons(); });
  if (RAIDS.has(opt.scene)) add('괴물 200', opt.count === 200, () => { opt.count = opt.count === 200 ? 0 : 200; restart(); });
  if (opt.scene === 'dark' || opt.scene === 'chase') {
    for (const h of [100, 70, 40, 0]) add(`집 전력 ${h}%`, (opt.home ?? (opt.scene === 'chase' ? 60 : 100)) === h, () => { opt.home = h; restart(); });
  }
  if (opt.scene === 'dark') add('멈춤(유예 15초)', opt.stall, () => { opt.stall = !opt.stall; restart(); });
  if (opt.scene === 'start') add('2번째 모듈 붙이기 (1칸 접촉)', opt.attach, () => { opt.attach = !opt.attach; restart(); });
  if (opt.scene === 'blast') {
    row(); note('7차 단계');
    const flip = (k) => () => { opt[k] = !opt[k]; address(); buttons(); };
    add('① 구운 불·연기', opt.fire, flip('fire'));
    add('② 휘는 공기', opt.air, flip('air'));
    add('③ 흔들림·노출', opt.cam, flip('cam'));
    add('흔들림만', opt.cam && opt.shake, flip('shake'));
    add('④ 바깥 땅 요철', opt.dirt, flip('dirt'));
    gap();
    const on = opt.fire || opt.air || opt.cam || opt.dirt;
    add(on ? '전부 끄기 (6차 방식)' : '전부 켜기', false, () => { for (const k of ['fire', 'air', 'cam', 'shake', 'dirt']) opt[k] = !on; address(); buttons(); });
  }
  if (opt.scene === 'range') {
    // ---- the firing range: which weapon, and under each weapon its comparison buttons
    row(); note('무기');
    const NAMES = { mlrs: '다연장 로켓', thermo: '열압력탄', rail: '레일건', beam: '백색 광선', rotary: '회전포', basic: '기준: 기본 포탑', mortar: '기준: 곡사포', all: '전부 같이' };
    for (const k of WEAPON_KINDS) add(NAMES[k], W === k, () => { opt.weapon = k; restart(); });
    gap();
    add('낮에 보기', opt.sky === 'day', () => { opt.sky = opt.sky === 'day' ? 'night' : 'day'; restart(); });
    row(); note('비교');
    if (has('mlrs')) {
      for (const r of [0.2, 0.1]) add(`로켓 간격 ${r}초`, opt.ripple === r, () => { opt.ripple = r; restart(); });
      add('흩뿌리기', opt.aim === 'spread', () => { opt.aim = 'spread'; restart(); });
      add('몰아 맞히기', opt.aim === 'focus', () => { opt.aim = 'focus'; restart(); });
      gap();
    }
    if (has('thermo')) {
      add('주황 심', opt.core === 'orange', () => { opt.core = 'orange'; restart(); });
      add('흰 심(백열)', opt.core === 'white', () => { opt.core = 'white'; restart(); });
      gap();
    }
    if (has('rail')) { for (const r of [1, 2]) add(`레일건 ${r}초 리듬`, opt.rail === r, () => { opt.rail = r; restart(); }); gap(); }
    if (has('beam')) {
      for (const sw of [3, 5, 8]) add(`훑기 ${sw}초`, opt.sweep === sw, () => { opt.sweep = sw; restart(); });
      add('충전 짧게(3초)', opt.charge === 3, () => { opt.charge = opt.charge === 3 ? 9 : 3; restart(); });
    }
  }
  if (EVENT_SCENES.has(opt.scene)) {
    row(); note('배경 사건');
    const EV = { grandA: '장엄 A: 먼 섬광과 충격파', grandB: '장엄 B: 깜빡임과 정적', horror: '거대한 그림자' };
    for (const k of EVENT_KINDS) add(EV[k], opt.event === k, () => { opt.event = opt.event === k ? null : k; restart(); });
  }
  row();
  // how much grass and moss the start terrain carries
  ['풀 드묾', '풀 중간', '풀 많음'].forEach((label, i) => add(label, opt.life === i && opt.ground === 'waste', () => { opt.life = i; opt.ground = 'waste'; restart(); }));
  add('4차 땅(균열)', opt.ground === 'crack', () => { opt.ground = opt.ground === 'crack' ? 'waste' : 'crack'; restart(); });
  gap();
  for (const deg of [80, 90]) add(`기울기 ${deg}°`, opt.tilt === deg, () => { opt.tilt = deg; address(); buttons(); });
  const zoomNow = opt.zoom ?? (opt.scene === 'range' || opt.scene === 'blast' ? 0.75 : 1);
  for (const [label, z] of [['가까이', 1], ['보통', 0.75], ['멀리', 0.6]]) add(`카메라 ${label}`, zoomNow === z, () => { opt.zoom = z; restart(); });
  gap();
  add('느린 재생 0.25배', opt.slow !== 1, () => { opt.slow = opt.slow === 1 ? 0.25 : 1; address(); buttons(); });
  add(paused ? '▶ 계속' : '❚❚ 일시정지', paused, () => { paused = !paused; buttons(); });
  add('점멸 줄이기', opt.safe, () => { opt.safe = !opt.safe; sim.setSafe(opt.safe); address(); buttons(); });
  gap();
  add('숫자 표시', opt.fps, () => { opt.fps = !opt.fps; address(); buttons(); });
  add('성능 재기 (50초)', measure.on, measureNow);
  add('다시 시작', false, restart);
}
async function restart() {
  if (opt.scene === 'blast') await view.loadBakes();
  start();
  address();
  buttons();
  warmUp();
}
// Build the shaders for every lamp count the scene can reach now, so the first lever pull does not stutter.
function warmUp() {
  view.sync(listNow());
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
    `flashes ${i.flashes}/${MAX_FLASH}  cones ${i.cones}/4\n` +
    `textures ${i.textures}  programs ${i.programs}\npost passes ${i.postPasses}  msaa ${i.msaa}\n` +
    `monsters ${i.monsters}` +
    (i.warnings.length ? `\n! ${i.warnings.join('\n! ')}` : '');
}

async function run() {
if (opt.scene === 'blast') await view.loadBakes(); // the picture is not "ready" before the baked fire is on the card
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
    // slow motion and pause only change how fast the stage is stepped; the picture at a given t is the same
    acc += paused ? 0 : Math.min(0.1, (now - last) / 1000) * opt.slow;
    const before = last;
    last = now;
    let n = 0;
    while (acc >= DT && n < 6) { sim.step(); acc -= DT; n++; }
    if (n === 6) acc = 0;
    measure.before();
    draw();
    measure.after(now, before);
    frames++;
    if (now - since >= 500) { fps = (frames * 1000) / (now - since); frames = 0; since = now; showNumbers(fps); }
    lookdev.ready = true;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
}
run().catch((e) => { errBox.textContent = String(e && e.message); throw e; });
