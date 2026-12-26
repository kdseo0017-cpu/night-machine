/**
 * All weapons on trial on one base (tools/range/TOGETHER.md): to see where they collide, and what they cost together. The base,
 * the crowd and the light are the game's own; no rule of the game is in it. `node tools/build.mjs together`
 */
import { hourTicks } from '../../src/sim/battle/calendar';
import type { GameEvent } from '../../src/sim/types';
import { KIT } from '../../src/ui/look/kit';
import { shelled } from '../../src/ui/look/kit/things';
import { unpacked } from '../../src/ui/look/gl/baked';
import { LookPainter } from '../../src/ui/look/painter';
import type { Quality } from '../../src/ui/painter';
import { NO_SIGNS } from '../../src/ui/signs';
import { Show } from '../../src/ui/show';
import { Arena, type Plan } from './arena';
import { ASH, mountOf, MOUNTS, type Id, type Mounted, type Ground } from './mounts';
import type { Place } from './pack';
import { BOW, bowMeets } from './rail/bow';

KIT.giant = shelled;
const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Two closed modules side by side; each weapon has places of its own. The railgun stands behind the eastern wall. */
const N = -Math.PI / 2;
const PLACES: Record<Id, readonly Place[]> = {
  rockets: [{ x: 2, y: 1.5, angle: N }, { x: 11, y: 1.5, angle: N }],
  autocannon: [{ x: 7, y: 1, angle: N }, { x: 14, y: 1, angle: N }],
  thermite: [{ x: 11, y: 1, angle: N }],
  pulse: [{ x: 16.5, y: 0.5, angle: N }],
  rail: [{ x: 16, y: 4, angle: 0 }],
  light: [{ x: 1.5, y: 6.5, angle: N }],
};
/** Which weapons, how many of each, and after how many seconds the first shot of each falls. */
interface Scene {
  name: string;
  weapons: Partial<Record<Id, { count?: number; at: number }>>;
  /** Seconds until all of it has been seen once. */
  long: number;
}
const late = { autocannon: { count: 2, at: 1 }, thermite: { at: 2 }, rockets: { at: 2.4 }, rail: { at: 3 }, pulse: { at: 3.6 } };
export const SCENES: Record<string, Scene> = {
  none: { name: '무기 없음', weapons: {}, long: 6 },
  ...Object.fromEntries(MOUNTS.map((m) => [m.id, { name: m.name, weapons: { [m.id]: { at: m.id === 'light' ? 6 : 1 } }, long: m.id === 'light' ? 13 : 9 }])),
  two: { name: '로켓 2대', weapons: { rockets: { count: 2, at: 1 } }, long: 9 },
  late: { name: '후반 기지', weapons: late, long: 10 },
  all: { name: '여섯 모두', weapons: { ...late, light: { at: 6 } }, long: 13 },
};
/** Seconds between two rounds of those that wait for somebody's word. */
const AGAIN = 14;

interface Settings {
  scene: string;
  sky: 'day' | 'night';
  quality: Quality;
  crowd: number;
}
const FILM = /[#&]film(?:&|$)/.test(location.hash);
const set: Settings = { scene: FILM ? 'none' : 'late', sky: 'night', quality: 'high', crowd: 200 };
let calm = false;
let age = 0;
const show = new Show(() => {}, () => {});
const view = byId('view');
const scene = (): Scene => SCENES[set.scene] ?? (SCENES.late as Scene);
const here = (): [Id, { count?: number; at: number }][] => Object.entries(scene().weapons) as [Id, { count?: number; at: number }][];
let paint = brush();
let mounted: { id: Id; at: number; it: Mounted }[] = [];
let arena = open();

function brush(): LookPainter {
  const made = new LookPainter(view, show, set.quality, () => location.reload());
  show.cues = made.cues;
  return made;
}
function spots(id: Id, count = 1): readonly Place[] {
  return PLACES[id].slice(0, count);
}

function open(): Arena {
  const block: [number, number][] = [];
  for (const [id, { count }] of here()) for (const p of spots(id, count)) {
    if (id === 'rail') for (const dx of [-2, -1, 0]) for (const dy of [-1, 0]) block.push([p.x + dx, p.y + dy]);
    else if (mountOf(id).tiles[0] === 2) for (const dx of [-1, 0]) for (let dy = 0; dy < mountOf(id).tiles[1]; dy++) block.push([p.x + dx, p.y - mountOf(id).tiles[1] / 2 + dy]);
  }
  const plan: Plan = {
    modules: [{ x: 9, y: 0, closed: true }], blocks: block, quiet: true, shove: 1,
    turrets: [], lamps: [[0, 0], [8, 0], [17, 0], [17, 8]], mortars: [], flames: [], shells: 5, steps: [], waves: 0,
    crowd: set.crowd, from: ['n'],
    heaps: [{ x: 4.5, y: -9, r: 4.5, share: 60 }, { x: 14, y: -9.5, r: 4.5, share: 60 }, { x: 27, y: 4, r: 4, share: 45 }, { x: -5, y: -7, r: 2.5, share: 18 }, { x: 22, y: -7, r: 2.5, share: 17 }],
    room: [{ def: 'heart', x: 3, y: 3, turned: false }, { def: 'fuelTank', x: 6, y: 4, turned: true }, { def: 'smelter', x: 6, y: 6, turned: false }, { def: 'materialRack', x: 10, y: 6, turned: false }, { def: 'materialRack', x: 12, y: 6, turned: false }, { def: 'bed', x: 11, y: 3, turned: false }],
    otters: [[4, 7], [10, 4], [13, 7]],
  };
  const made = new Arena(plan, () => (set.sky === 'day' ? 12 : 22));
  made.launching = false;
  return made;
}

const field: Ground = {
  strike(who) {
    const { b } = arena.session.board();
    const ids = new Set<number>();
    for (const { id, angle, thrown, heat } of who) {
      const m = b.monsters.find((x) => x.id === id);
      const v = show.monsters.get(id);
      if (!m) continue;
      ids.add(id);
      if (thrown !== ASH) show.cues?.monsterDied(id, m.def, v ? { x: v.x, y: v.y } : { x: m.x + 0.5, y: m.y + 0.5 }, angle, { after: 0, thrown, heat });
      show.monsters.delete(id);
    }
    if (ids.size > 0) arena.strike(ids);
  },
  shove(from, reach, far, seconds) {
    for (const p of arena.shove(from, reach, far, seconds)) {
      const v = show.monsters.get(p.id);
      if (!v) continue;
      v.shove = { x: v.x, y: v.y, age: -p.after };
      v.stun = Math.max(v.stun, p.after + seconds);
      v.driven = p.angle;
    }
  },
  stun: (who) => arena.stun(who),
  // The front of the slug: here they only stagger where they stand (its own range also throws them over, for the look). [Claude, for testing]
  sweep({ x, y, angle, long }) {
    const [c, d] = [Math.cos(angle), Math.sin(angle)];
    const met: { id: number; after: number; seconds: number }[] = [];
    for (const [id, v] of show.monsters) {
      const along = (v.x - x) * c + (v.y - y) * d, beside = -(v.x - x) * d + (v.y - y) * c;
      const after = along < -0.6 || along > long + 1 ? Infinity : bowMeets(along, beside);
      if (!Number.isFinite(after)) continue;
      const seconds = 0.5 + 0.6 * (1 - Math.abs(beside) / BOW.reach);
      met.push({ id, after, seconds });
      v.stun = Math.max(v.stun, after + seconds);
      v.driven = angle + (beside < 0 ? -1 : 1) * Math.PI / 2;
    }
    arena.stun(met);
  },
  kind: (id) => show.monsters.get(id)?.def,
  warm(id, degrees) {
    const m = arena.session.board().b.monsters.find((x) => x.id === id);
    if (m) m.heat = Math.round(degrees);
  },
  play: () => {},
};

/** Only what stands in the base comes into the picture, and with it its baked sheets. */
function arm(): void {
  paint.dismiss();
  mounted = here().map(([id, { at }]) => {
    let it!: Mounted;
    paint.invite((stage) => (it = mountOf(id).make(stage, field)).guest);
    return { id, at, it };
  });
}
function begin(): void {
  age = 0;
  arena = open();
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  show.settle(arena.session);
  paint.settle(arena.session);
  const { deck } = arena.session.board().b;
  for (const { id, at, it } of mounted) {
    it.set(spots(id, scene().weapons[id]?.count), deck);
    it.wind(at);
  }
  arena.pull(true);
  mark();
}
function look(across: number, x: number, y: number): void {
  const { deck } = arena.session.board().b;
  Object.assign(show.camera, { view: across, x: deck.x + x, y: deck.y + y });
}
function centre(): void {
  show.centre(arena.session);
  look(25 * Math.max(1, innerWidth / Math.max(1, innerHeight)), 10, -2);
}

function change(to: Partial<Settings>): void {
  const was = { ...set };
  Object.assign(set, to);
  const other = set.quality !== was.quality;
  if (other) {
    paint.dispose();
    paint = brush();
  }
  if (other || set.scene !== was.scene) arm();
  begin();
}

/** The marks that lie on the ground for good are left out: what do they cost? */
let bare = false;
let unseen = 0;
function step(real: number, blind = false): void {
  const { session } = arena;
  const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  show.camera.width = Math.round(innerWidth * scale);
  show.camera.height = Math.round(innerHeight * scale);
  paint.resize(show.camera.width, show.camera.height);
  const was = age;
  age += real;
  // Whoever waits for a word fires again with the round.
  if (Math.floor(age / AGAIN) > Math.floor(was / AGAIN)) for (const m of mounted) if (m.id === 'pulse' || m.id === 'light') m.it.wind(m.at);
  const events = real > 0 ? arena.frame(real) : [];
  show.handle(events as GameEvent[], session);
  const { width, height } = session.board().d;
  show.camera.keepOn(width, height);
  show.update(session, real);
  unseen += real;
  if (blind) return;
  paint.draw(session, NO_SIGNS, unseen);
  unseen = 0;
}

// ---- the page

function mark(): void {
  for (const e of document.querySelectorAll<HTMLButtonElement>('[data-set]')) e.classList.toggle('on', String(set[e.dataset.set as keyof Settings]) === e.dataset.to);
  byId('calm').classList.toggle('on', calm);
  byId('land').classList.toggle('on', bare);
  paint.fx.printed(!bare);
}
for (const [id, { name }] of Object.entries(SCENES)) {
  const e = document.createElement('button');
  Object.assign(e.dataset, { set: 'scene', to: id });
  e.textContent = name;
  byId('scenes').append(e);
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-set]');
  if (b) change({ [b.dataset.set as string]: b.dataset.to });
});
function quiet(on: boolean): void {
  calm = on;
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  mark();
}
byId('fold').addEventListener('click', () => byId('panel').classList.toggle('folded'));
byId('again').addEventListener('click', begin);
byId('calm').addEventListener('click', () => quiet(!calm));
byId('land').addEventListener('click', () => {
  bare = !bare;
  mark();
});
const ratio = (): number => show.camera.width / Math.max(1, innerWidth);
view.addEventListener('pointerdown', (e) => view.setPointerCapture(e.pointerId));
view.addEventListener('pointermove', (e) => {
  if (e.buttons > 0) show.camera.pan(e.movementX * ratio(), e.movementY * ratio());
});
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  const { camera } = show;
  const [x, y] = [camera.tileX(e.clientX * ratio()), camera.tileY(e.clientY * ratio())];
  camera.view = Math.max(5, Math.min(80, camera.view * Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015))));
  camera.x += x - camera.tileX(e.clientX * ratio());
  camera.y += y - camera.tileY(e.clientY * ratio());
}, { passive: false });

const ready = (): boolean => mounted.every((m) => m.it.ready()) && paint.counts().bakedMB > 5;

let last = performance.now();
let filming = false;
let gaps: number[] = [];
let costs: number[] = [];
function frame(at: number): void {
  if (filming) return;
  const gap = at - last;
  last = at;
  const from = performance.now();
  step(ready() ? Math.min(0.1, Math.max(0, gap / 1000)) : 0);
  costs.push(performance.now() - from);
  gaps.push(gap);
  if (gaps.length >= 60) {
    const mean = gaps.reduce((p, q) => p + q, 0) / gaps.length;
    byId('speed').textContent = `1초에 ${(1000 / mean).toFixed(0)}장, 가장 긴 한 장 ${Math.max(...gaps).toFixed(0)}ms, 계산 ${middle(costs).toFixed(1)}ms`;
    [gaps, costs] = [[], []];
  }
  requestAnimationFrame(frame);
}
const sorted = (all: readonly number[]): number[] => [...all].sort((p, q) => p - q);
const middle = (all: readonly number[]): number => sorted(all)[Math.floor(all.length / 2)] ?? 0;
const worst = (all: readonly number[]): number => sorted(all)[Math.max(0, Math.ceil(all.length * 0.99) - 1)] ?? 0;

const picture = (): Promise<number> => new Promise((done) => requestAnimationFrame(done));
/** Plays the scenes one after another in this window and says how fast they ran. */
async function measure(): Promise<void> {
  filming = true;
  byId('panel').hidden = true;
  const was = { ...set };
  const rows: string[] = [];
  for (const quality of ['high', 'low', 'light'] as const) for (const id of ['none', 'two', 'late', 'all']) {
    change({ quality, scene: id, sky: 'night' });
    while (!ready()) {
      step(0);
      await picture();
    }
    for (let i = 0; i < 30; i++) {
      step(0);
      await picture();
    }
    begin();
    paint.time(true, 1);
    const [all, script]: [number[], number[]] = [[], []];
    let then = await picture();
    for (const end = then + scene().long * 1000; then < end;) {
      const from = performance.now();
      step(Math.min(0.1, (all.at(-1) ?? 16) / 1000));
      script.push(performance.now() - from);
      const at = await picture();
      all.push(at - then);
      then = at;
    }
    const { cardMs, drawCalls, bakedMB } = paint.counts();
    paint.time(false);
    const f = (v: number): string => v.toFixed(1);
    rows.push(`<tr><td>${{ high: '높음', low: '보통', light: '가볍게' }[quality]}, ${scene().name}</td><td>${f(1000 / (all.reduce((p, q) => p + q, 0) / all.length))}</td><td>${f(worst(all))}</td><td>${f(Math.max(...all))}</td><td>${f(middle(script))}</td><td>${f(worst(script))}</td><td>${cardMs === null ? '-' : f(cardMs)}</td><td>${drawCalls}</td><td>${f(bakedMB)}</td></tr>`);
  }
  change(was);
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  byId('result').innerHTML = `<b>결과</b><p>${info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)).replace(/[<&]/g, '') : ''} · ${show.camera.width}×${show.camera.height}</p><table><tr><th>장면</th><th>1초에 몇 장</th><th>느린 1% (ms)</th><th>가장 긴 장 (ms)</th><th>계산 (ms)</th><th>계산 느린 1%</th><th>그래픽카드 (ms)</th><th>그리기 횟수</th><th>그림 (MB)</th></tr>${rows.join('')}</table><p>이 화면을 찍어 보내 주세요. 눌러서 닫습니다.</p>`;
  byId('result').hidden = false;
  byId('panel').hidden = false;
  filming = false;
  last = performance.now();
  requestAnimationFrame(frame);
}
byId('measure').addEventListener('click', () => void measure());
byId('result').addEventListener('click', () => (byId('result').hidden = true));

arm();
begin();
centre();
if (!FILM) requestAnimationFrame(frame);

/** For the tools. */
(globalThis as Record<string, unknown>).range = {
  // The hour changes, everything else goes on: the morning after a raid.
  sky: (sky: Settings['sky']) => void (set.sky = sky),
  /** So many hours go by at once. */
  hours: (n: number) => {
    const { clock, config } = arena.session.board();
    clock.colonyTick += Math.round(n * hourTicks(config));
  },
  scenes: Object.fromEntries(Object.entries(SCENES).map(([id, s]) => [id, s.long])),
  set: (to: Partial<Settings> & { calm?: boolean }) => {
    const { calm: on, ...rest } = to;
    if (on !== undefined) quiet(on);
    change(rest);
  },
  scene: () => set.scene,
  bare: (on: boolean) => {
    bare = on;
    mark();
  },
  /** Megabytes of every sheet on the graphics card. */
  sheets: () => [...unpacked].filter(([, n]) => n > 0).map(([name, n]) => [name, n / 1048576]),
  /** A scene of one's own: which weapons, and when each fires first. */
  plan: (weapons: Scene['weapons'], long = 30) => {
    SCENES.own = { name: '', weapons, long };
    set.scene = 'none';
    change({ scene: 'own' });
  },
  start: begin,
  ready,
  centre,
  look,
  film: (real: number, blind = false) => {
    filming = true;
    step(real, blind);
  },
  painter: () => paint.counts(),
  paint: () => paint,
  mounted: () => mounted,
  show: () => show,
  board: () => arena.session.board(),
};
