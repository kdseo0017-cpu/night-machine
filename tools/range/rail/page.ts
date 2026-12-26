/**
 * The firing range of the railgun: the game's own base, light and crowd, and a gun, its shot and its target that are
 * for looking only (shot.ts). `node tools/range/rail/build.mjs` -> dist/rail.html
 */
import type { GameEvent } from '../../../src/sim/types';
import type { Quality } from '../../../src/ui/painter';
import { NO_SIGNS } from '../../../src/ui/signs';
import { LookPainter } from '../../../src/ui/look/painter';
import { hash2 } from '../../../src/ui/look/noise';
import { Show } from '../../../src/ui/show';
import { Arena, type Plan } from '../arena';
import { lookOf } from '../../../src/ui/looks';
import { bowMeets, BOW } from './bow';
import { RailTrial, type Field, type Place } from './shot';

const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
interface Settings {
  /** It fires at what comes; or it only stands there, pointing out, along the wall, or back over its own deck. */
  pose: 'fire' | 'out' | 'side' | 'back';
  count: 1 | 2;
  sky: 'day' | 'night';
  quality: Quality;
  slow: number;
  crowd: number;
  target: boolean;
  /** Seconds between the shots of two guns. */
  gap: number;
  /** The first shot already goes at the big one. */
  big: boolean;
}
const set: Settings = { pose: 'fire', count: 1, sky: 'night', quality: 'high', slow: 1, crowd: 330, target: true, gap: 0.75, big: false };

let calm = false;
const show = new Show(() => {}, () => {});
const view = byId('view');
let paint = brush();
let trial: RailTrial;
let arena = open();

function brush(): LookPainter {
  const made = new LookPainter(view, show, set.quality, () => location.reload());
  show.cues = made.cues;
  return made;
}
/**
 * Its place: right behind the outer wall, which stays one tile thick in front of it. The ring stands on the two tiles next
 * to that wall, the deck on the third, toward the room.
 */
const AIM = { out: 0, side: -Math.PI / 2, back: Math.PI } as const;
function spots(): Place[] {
  const aim = set.pose === 'fire' ? {} : { aim: AIM[set.pose] };
  return set.count === 1 ? [{ x: 7, y: 4, angle: 0, ...aim }] : [{ x: 7, y: 3, angle: 0, ...aim }, { x: 7, y: 6, angle: 0, ...aim }];
}
function open(): Arena {
  const at = spots();
  const block = at.flatMap(({ x, y }) => [-2, -1, 0].flatMap((dx) => [-1, 0].map((dy) => [x + dx, y + dy] as const)));
  const top = (at[0] as Place).y - 1;
  const posing = set.pose !== 'fire';
  const plan: Plan = {
    // A turret and a flame turret on the wall before it. Where it only poses, a stub of wall beside it carries a turret
    // and a mortar as well: they stand right under the rails when it is turned.
    turrets: posing ? [[7, top - 1]] : [],
    lamps: [[8, 0], [8, 8], [8, top]],
    mortars: posing ? [[6, top - 1]] : [],
    flames: [[8, top + 1]],
    walls: posing ? [...block, [7, top - 1], [6, top - 1]] : block,
    quiet: true, shove: 0.8,
    room: [
      { def: 'heart', x: 1, y: 3, turned: false },
      { def: 'gearRack', x: 1, y: 7, turned: false },
      { def: 'bed', x: 1, y: 1, turned: false },
      { def: 'bed', x: 2, y: 1, turned: false },
      { def: 'fuelTank', x: 3, y: 1, turned: false },
      { def: 'materialRack', x: 5, y: 7, turned: false },
      { def: 'materialRack', x: 6, y: 7, turned: false },
      { def: 'materialRack', x: 7, y: 7, turned: false },
    ],
    otters: [[4, top], [4, top + 2], [3, 2]],
    shells: 6, steps: [], waves: [], crowd: posing ? 0 : set.crowd, from: ['e'], first: [7, 31], later: [19, 25], wide: 3,
    without: (o) => o.def !== 'heart' && block.some(([x, y]) => x === o.x && y === o.y),
  };
  const made = new Arena(plan, () => (set.sky === 'day' ? 12 : 22));
  made.launching = false;
  return made;
}
const field: Field = {
  strike(who) {
    const { b } = arena.session.board();
    const ids = new Set<number>();
    for (const { id, angle, after, thrown, heat } of who) {
      const m = b.monsters.find((x) => x.id === id);
      const v = show.monsters.get(id);
      if (!m || !v) continue;
      ids.add(id);
      show.cues?.monsterDied(id, m.def, { x: v.x, y: v.y }, angle, { after, thrown, heat });
      show.monsters.delete(id);
    }
    if (ids.size > 0) arena.strike(ids);
  },
  sweep({ x, y, angle, long }) {
    const c = Math.cos(angle);
    const d = Math.sin(angle);
    for (const [id, v] of show.monsters) {
      const along = (v.x - x) * c + (v.y - y) * d;
      const beside = -(v.x - x) * d + (v.y - y) * c;
      const wait = along < -0.6 || along > long + 1 ? Infinity : bowMeets(along, beside);
      if (!Number.isFinite(wait)) continue;
      const near = 1 - Math.abs(beside) / BOW.reach;
      const side = beside < 0 ? -1 : 1;
      // The heavy ones only stagger; the small ones are thrown over, lie for a while and get up.
      const heavy = lookOf(v.def).shell === true;
      const far = (0.35 + 1.5 * near) * (heavy ? 0.3 : 1) * (0.75 + 0.5 * hash2(id, 6, 5));
      const turn = 0.5 * hash2(id, 7, 5);
      swept.set(id, { age: -wait, x: 0, y: 0, dx: (-d * side + c * turn) * far, dy: (c * side + d * turn) * far, up: heavy ? 0.04 : 0.2 + 0.5 * near, lies: heavy ? 0.35 : 0.55 + 0.7 * near + 0.35 * hash2(id, 8, 5) });
    }
  },
};
function arm(): void {
  paint.invite((stage) => (trial = new RailTrial(stage, field)));
  aim();
}
function aim(): void {
  trial.empty = !set.target || set.pose !== 'fire';
  trial.night = set.sky === 'night';
  trial.gap = set.gap;
  trial.hearth = { x: 2, y: 4 };
  trial.first = set.big;
  trial.set(spots(), arena.session.board().b.deck);
}
function settle(): void {
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  show.settle(arena.session);
  paint.settle(arena.session);
}
function look(across: number, x: number, y: number): void {
  const { deck } = arena.session.board().b;
  Object.assign(show.camera, { view: across, x: deck.x + x, y: deck.y + y });
}
const centre = (): void => look(23 * Math.max(1, innerWidth / Math.max(1, innerHeight) / 1.4), 16.2, 4.3);
function start(): void {
  arena = open();
  aside.clear();
  swept.clear();
  settle();
  aim();
  arena.pull(true);
  mark();
}
function mark(): void {
  for (const e of document.querySelectorAll<HTMLButtonElement>('[data-set]')) e.classList.toggle('on', String(set[e.dataset.set as keyof Settings]) === e.dataset.to);
  byId('calm').classList.toggle('on', calm);
}
function change(to: Partial<Settings>): void {
  const was = { ...set };
  Object.assign(set, to);
  if (set.quality !== was.quality) {
    paint.dispose();
    paint = brush();
    settle();
    arm();
  }
  if ((['pose', 'count', 'crowd', 'quality', 'target', 'gap', 'big'] as const).some((k) => set[k] !== was[k])) start();
  trial.night = set.sky === 'night';
  mark();
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-set]');
  if (!b) return;
  const key = b.dataset.set as keyof Settings;
  const to = b.dataset.to as string;
  change({ [key]: key === 'count' || key === 'slow' ? Number(to) : to });
});
byId('fold').addEventListener('click', () => byId('panel').classList.toggle('folded'));
byId('again').addEventListener('click', start);
byId('calm').addEventListener('click', () => {
  calm = !calm;
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  mark();
});
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());
const ratio = (): number => show.camera.width / Math.max(1, innerWidth);
view.addEventListener('pointerdown', (e) => view.setPointerCapture(e.pointerId));
view.addEventListener('pointermove', (e) => {
  if (e.buttons > 0) show.camera.pan(e.movementX * ratio(), e.movementY * ratio());
});
view.addEventListener('wheel', (e) => {
  e.preventDefault();
  const { camera } = show;
  const x = camera.tileX(e.clientX * ratio());
  const y = camera.tileY(e.clientY * ratio());
  camera.view = Math.max(5, Math.min(60, camera.view * Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015))));
  camera.x += x - camera.tileX(e.clientX * ratio());
  camera.y += y - camera.tileY(e.clientY * ratio());
}, { passive: false });

let unseen = 0;
/** Whom the front knocked aside: where it stood, how far it is thrown, how long it lies. In the rules it walks on. */
const swept = new Map<number, { age: number; x: number; y: number; dx: number; dy: number; up: number; lies: number }>();
const THROWN = 0.32;
const RISES = 0.9;
/** Moves one that was knocked aside from where the rules have it to where one sees it. */
function reel(id: number, m: { x: number; y: number; up: number; stun: number }, dt: number): void {
  const w = swept.get(id);
  if (!w) return;
  if (w.age < 0 && w.age + dt >= 0) [w.x, w.y] = [m.x, m.y];
  w.age += dt;
  if (w.age < 0) return;
  const t = Math.min(1, w.age / THROWN);
  const out = 1 - (1 - t) ** 2.4;
  // Then it gets up and catches up with its place.
  const back = Math.max(0, Math.min(1, (w.age - w.lies) / RISES));
  const e = back * back * (3 - 2 * back);
  m.x = (w.x + w.dx * out) * (1 - e) + m.x * e;
  m.y = (w.y + w.dy * out) * (1 - e) + m.y * e;
  m.up += w.up * 4 * t * (1 - t) * 0.6;
  if (w.age < w.lies) m.stun = Math.max(m.stun, 0.05);
  if (back >= 1) swept.delete(id);
}
/** They walk from tile to tile; here each keeps a place of its own beside that, or they would come in rows. */
const beside = (id: number): [number, number] => [0.45 * hash2(id, 1, 5), 0.9 * (hash2(id, 2, 5) - 0.5)];
const aside = new Map<number, [number, number]>();
function stray(way: 1 | -1, dt: number): void {
  if (way < 0) {
    for (const [id, [x, y]] of aside) {
      const m = show.monsters.get(id);
      if (m) [m.x, m.y] = [m.x - x, m.y - y];
    }
    aside.clear();
    return;
  }
  for (const [id, m] of show.monsters) {
    const [x0, y0] = [m.x, m.y];
    const [x, y] = beside(id);
    m.x += x;
    m.y += y;
    const [rx, ry] = trial.round(m.x, m.y);
    m.x += rx;
    m.y += ry;
    reel(id, m, dt);
    aside.set(id, [m.x - x0, m.y - y0]);
  }
  for (const id of swept.keys()) if (!show.monsters.has(id)) swept.delete(id);
}
function step(real: number, blind = false): void {
  const { session } = arena;
  const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  show.camera.width = Math.round(innerWidth * scale);
  show.camera.height = Math.round(innerHeight * scale);
  paint.resize(show.camera.width, show.camera.height);
  const passed = real * set.slow;
  const events = passed > 0 ? arena.frame(passed) : [];

  show.handle(events as GameEvent[], session);
  const { width, height } = session.board().d;
  show.camera.keepOn(width, height);
  stray(-1, 0);
  show.update(session, passed);
  stray(1, passed);
  unseen += passed;
  if (blind) return;
  paint.draw(session, NO_SIGNS, unseen);
  unseen = 0;
}
let last = performance.now();
let filming = false;
function frame(at: number): void {
  if (filming) return;
  step(Math.min(0.1, Math.max(0, (at - last) / 1000)));
  last = at;
  requestAnimationFrame(frame);
}

settle();
arm();
centre();
start();
if (!/[#&]film(?:&|$)/.test(location.hash)) requestAnimationFrame(frame);

/** For the tools that film the page picture by picture. */
(globalThis as Record<string, unknown>).range = {
  set: (to: Partial<Settings> & { calm?: boolean }) => {
    const { calm: quiet, ...rest } = to;
    change(rest);
    if (quiet !== undefined && quiet !== calm) byId('calm').click();
  },
  start,
  wind: (seconds: number) => trial.wind(seconds),
  hold: (to: RailTrial['hold']) => (trial.hold = to),
  ready: () => trial.ready(),
  fired: () => trial.fired,
  film: (real: number, blind = false) => {
    filming = true;
    step(real, blind);
  },
  look,
  centre,
  stamp: (text: string) => Object.assign(byId('stamp'), { textContent: text, hidden: !text }),
  painter: () => paint.counts(),
};
