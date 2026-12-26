/**
 * All weapons on trial on one base (tools/range/TOGETHER.md): to see where they collide, and what they cost together. The base,
 * the crowd and the light are the game's own; no rule of the game is in it. `node tools/build.mjs together`
 */
import { hourTicks } from '../../src/sim/battle/calendar';
import type { GameEvent } from '../../src/sim/types';
import { KIT } from '../../src/ui/look/kit';
import { shelled } from '../../src/ui/look/kit/things';
import { unpacked } from '../../src/ui/look/gl/baked';
import { EVEN_OF } from '../../src/ui/look/gl/fire';
import { LookPainter } from '../../src/ui/look/painter';
import type { Quality } from '../../src/ui/painter';
import { NO_SIGNS } from '../../src/ui/signs';
import { Show } from '../../src/ui/show';
import { Arena, type Plan } from './arena';
import { FIVE, type Scene } from './five';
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
const late = { autocannon: { count: 2, at: 1 }, thermite: { at: 2 }, rockets: { at: 2.4 }, rail: { at: 3 }, pulse: { at: 3.6 } };
export const SCENES: Record<string, Scene> = {
  ...FIVE,
  near: { name: '불길, 가장 가까이', long: 8, near: true, look: [17.6, 8, -2.5], weapons: {}, guns: { turrets: [], mortars: [], flames: [[5, 0], [7, 0], [9, 0], [11, 0]] } },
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
/** The guard against flashes forgets what it saw when the picture moves. So the view stands still, but for one who asks: #free. */
const FREE = /[#&]free(?:&|$)/.test(location.hash);
const set: Settings = { scene: FILM ? 'none' : 'late', sky: 'night', quality: 'high', crowd: 200 };
let calm = false;
let age = 0;
const show = new Show(() => {}, () => {});
const view = byId('view');
const scene = (): Scene => SCENES[set.scene] ?? (SCENES.late as Scene);
type Armed = NonNullable<Scene['weapons'][Id]>;
const here = (): [Id, Armed][] => Object.entries(scene().weapons) as [Id, Armed][];
let paint = brush();
let mounted: { id: Id; at: number; it: Mounted }[] = [];
let arena = open();

function brush(): LookPainter {
  const made = new LookPainter(view, show, set.quality, () => location.reload());
  show.cues = made.cues;
  return made;
}
function spots(id: Id, { count = 1, places = PLACES[id] }: Partial<Armed> = {}): readonly Place[] {
  return places.slice(0, count);
}

function open(): Arena {
  const block: [number, number][] = [];
  for (const [id, armed] of here()) for (const p of spots(id, armed)) {
    if (id === 'rail') for (const dx of [-2, -1, 0]) for (const dy of [-1, 0]) block.push([p.x + dx, p.y + dy]);
    else if (mountOf(id).tiles[0] === 2) for (const dx of [-1, 0]) for (let dy = 0; dy < mountOf(id).tiles[1]; dy++) block.push([p.x + dx, p.y - mountOf(id).tiles[1] / 2 + dy]);
  }
  const plan: Plan = {
    modules: [{ x: 9, y: 0, closed: true }], blocks: block, quiet: !scene().guns, shove: 1,
    turrets: [], lamps: scene().guns ? [] : [[0, 0], [8, 0], [17, 0], [17, 8]], mortars: [], flames: [], ...scene().guns, shells: 5, steps: [], waves: 0,
    crowd: set.crowd, from: ['n'],
    heaps: scene().heaps ?? [{ x: 4.5, y: -9, r: 4.5, share: 60 }, { x: 14, y: -9.5, r: 4.5, share: 60 }, { x: 27, y: 4, r: 4, share: 45 }, { x: -5, y: -7, r: 2.5, share: 18 }, { x: 22, y: -7, r: 2.5, share: 17 }],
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
    const armed = scene().weapons[id];
    it.set(spots(id, armed), deck);
    it.wind(at);
    if (armed?.aim) it.aimFor?.(...armed.aim, deck);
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
  const across = innerWidth / Math.max(1, innerHeight);
  // As much is seen up and down in a narrow window as in a wide one.
  const [wide, x, y] = scene().look ?? [40, 10, -2];
  // As near as the game lets one go.
  if (scene().near) return look(11, x, y);
  look(wide * Math.max(0.625, across / 1.6), x, y);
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
  if (set.scene !== was.scene) centre();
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
for (const [id, { name, near }] of Object.entries(SCENES)) {
  if (near && !FREE) continue;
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
byId('moves').hidden = !FREE;
if (!FREE) view.style.pointerEvents = 'none';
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
const QUALITIES = { high: '높음', low: '보통', light: '가볍게' } as const;
const say = (text: string): void => {
  byId('what').textContent = text;
  byId('now').hidden = text === '';
};
/** One scene at real speed, in lines for a person. */
async function run(quality: Quality, id: string, name: string, stopped: () => boolean): Promise<string | null> {
  change({ quality, scene: id, sky: 'night' });
  // Every start builds the weapons anew: their sheets have to be there, and every shader has to be built, before the clock runs.
  for (let i = 0; !ready() || i < 40; i++) {
    if (stopped()) return null;
    step(0);
    await picture();
  }
  paint.time(true, 1);
  const [all, script]: [number[], number[]] = [[], []];
  let then = await picture();
  for (const end = then + scene().long * 1000; then < end && !stopped();) {
    const from = performance.now();
    step(Math.min(0.1, (all.at(-1) ?? 16) / 1000));
    const ms = performance.now() - from;
    script.push(ms);
    const at = await picture();
    all.push(at - then);
    paint.paced((at - then) / 1000, ms / 1000);
    then = at;
  }
  const { cardMs, drawCalls } = paint.counts();
  paint.time(false);
  if (stopped() || all.length < 2) return null;
  const canvas = [...view.querySelectorAll('canvas')].find((c) => c.getContext('webgl2'));
  const whole = (v: number): string => v.toFixed(0), one = (v: number): string => v.toFixed(1);
  const mean = all.reduce((p, q) => p + q, 0) / all.length;
  return `${QUALITIES[quality]} ${name}: 1초에 ${whole(1000 / mean)}장, 느린 1% ${whole(1000 / worst(all))}장, 가장 긴 장 ${whole(Math.max(...all))}ms, 계산 ${one(middle(script))}/${one(worst(script))}ms, 그래픽카드 ${cardMs === null ? '-' : `${one(cardMs)}ms`}, 그리기 ${drawCalls}번, 그림 ${canvas?.width}×${canvas?.height}`;
}
/** Plays the five scenes one after another in this window and says how fast they ran. */
async function measure(): Promise<void> {
  filming = true;
  let why = '';
  const stop = (e: Event): void => {
    if (e.type === 'visibilitychange' ? document.hidden : (e as KeyboardEvent).key === 'Escape') why ||= document.hidden ? '창이 가려져서 멈췄습니다. 처음부터 다시 재 주세요.' : '멈췄습니다.';
  };
  const halt = (): void => void (why ||= '멈췄습니다.');
  addEventListener('keydown', stop);
  byId('stop').addEventListener('click', halt);
  document.addEventListener('visibilitychange', stop);
  byId('panel').hidden = true;
  byId('result').hidden = true;
  const was = { ...set };
  const rows: string[] = [];
  type Job = readonly [Quality, string, string, number];
  const jobs: Job[] = (Object.keys(QUALITIES) as Quality[]).flatMap((quality) => Object.entries(FIVE).map(([id, s]): Job => [quality, id, s.name.slice(0, 1), 4]));
  // What the calmer fire of the flame turrets costs where it costs most. Only for one who asks: from so near it flashes 6 times a second.
  if (FREE) for (const n of [1, 2, 4]) jobs.push(['light', 'near', `불길 가까이 ${n}겹`, n]);
  const layers = EVEN_OF.value;
  for (const [i, [quality, id, name, n]] of jobs.entries()) {
    EVEN_OF.value = n;
    say(`${i + 1} / ${jobs.length} · 화질 ${QUALITIES[quality]} · ${SCENES[id]?.name} · 멈추려면 Esc`);
    const row = await run(quality, id, name, () => why !== '');
    if (row === null) break;
    rows.push(row);
  }
  removeEventListener('keydown', stop);
  byId('stop').removeEventListener('click', halt);
  document.removeEventListener('visibilitychange', stop);
  say('');
  EVEN_OF.value = layers;
  change(was);
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  byId<HTMLTextAreaElement>('lines').value = [
    `나이트머신 무기 다섯 장면 속도${why ? ` (${why})` : ''}`,
    `그래픽카드: ${info && gl ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '알 수 없음'}`,
    `창: ${innerWidth}×${innerHeight}, 배율 ${devicePixelRatio}`, ...rows,
  ].join('\n');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  byId('result').hidden = false;
  byId('panel').hidden = false;
  filming = false;
  last = performance.now();
  requestAnimationFrame(frame);
}
byId('measure').addEventListener('click', () => void measure());
byId('close').addEventListener('click', () => (byId('result').hidden = true));
byId('copy').addEventListener('click', () => {
  const lines = byId<HTMLTextAreaElement>('lines');
  lines.select();
  const done = (): void => void (byId('copy').textContent = '복사했습니다');
  navigator.clipboard.writeText(lines.value).then(done, () => document.execCommand('copy') && done());
});

arm();
begin();
centre();
// It flashes: nothing moves before the one who sits there has read so and chosen.
byId('start').hidden = FILM;
byId('panel').hidden = !FILM;
byId('go').addEventListener('click', () => {
  byId('start').hidden = true;
  void measure();
});
byId('watch').addEventListener('click', () => {
  byId('start').hidden = true;
  byId('panel').hidden = false;
  last = performance.now();
  requestAnimationFrame(frame);
});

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
  five: FIVE,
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
  layers: (n: number) => (EVEN_OF.value = n),
  /** The same moment under another sky; nothing starts again. */
  under: (sky: Settings['sky']) => {
    set.sky = sky;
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
