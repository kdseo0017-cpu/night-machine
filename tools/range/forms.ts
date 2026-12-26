/**
 * The firing range for weapons that the game does not have yet. The base, the crowd, the light and the rest of the picture
 * are the game's own; the weapons, their fire and what it does to the crowd come from the packs (pack.ts) and are for
 * looking only. A page of its own: `node tools/build.mjs forms`.
 */
import { packs } from 'packs';
import type { GameEvent } from '../../src/sim/types';
import type { Quality } from '../../src/ui/painter';
import { KIT } from '../../src/ui/look/kit';
import { shelled } from '../../src/ui/look/kit/things';
import { NO_SIGNS } from '../../src/ui/signs';
import { LookPainter } from '../../src/ui/look/painter';
import { Show } from '../../src/ui/show';
import { Arena, type Plan } from './arena';
import { Mixer } from './mixer';
import type { Field, Pack, Place, Trial } from './pack';

/** How much larger than the shelled one the giant is drawn. The game has no such monster yet. [Claude, for testing] */
const GIANT = 1.75;
KIT.giant = {
  ...shelled,
  say(s, w, one) {
    shelled.say(s, w, one);
    w.scale = GIANT * (typeof w.scale === 'number' ? w.scale : 1);
  },
};

const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
type Sky = 'day' | 'night' | 'dark';
interface Settings {
  weapon: string;
  form: string;
  count: 1 | 2 | 4 | 8;
  crowd: number;
  sky: Sky;
  quality: Quality;
  slow: number;
  /** Weapons of the game beside it, to compare. */
  beside: boolean;
  /** Turrets, a mortar and a flamethrower of the game fire as well. */
  melee: boolean;
  /** Rockets that strike into the field of a weapon that holds a place. */
  mate: boolean;
  /** Of a weapon that holds a place: for how long and how far. */
  seconds: number;
  radius: number;
}

const weapons = packs.flatMap((pack) => pack.weapons.map((weapon) => ({ pack, weapon })));
const first = weapons[0]!;
const set: Settings = { weapon: first.weapon.id, form: first.weapon.forms[0]!.id, count: 1, crowd: 40, sky: 'night', quality: 'high', slow: 1, beside: false, melee: false, mate: false, ...(first.weapon.forms[0]!.numbers ?? { seconds: 3, radius: 3 }) };
const chosen = (): { pack: Pack; weapon: Pack['weapons'][number] } => weapons.find((w) => w.weapon.id === set.weapon) ?? first;
const form = (): Pack['weapons'][number]['forms'][number] => {
  const { forms } = chosen().weapon;
  return forms.find((f) => f.id === set.form) ?? forms[0]!;
};

/**
 * Regular turrets of two by two tiles in a second row, right behind the outer wall with its small turrets (director,
 * 2026-12-26). There is place for three side by side; of four, one stands behind the west wall. Eight do not fit so: they
 * stand on the outer wall itself, two on either side, only to see what so many cost.
 */
const ROW = { 1: [3], 2: [2, 5], 4: [1, 3, 6], 8: [0, 2, 5, 7] } as const;
/** The small turrets on the outer wall in front of them: basic ones that only shine, and a flame turret that rests. */
const FRONT = { basic: [[1, 0], [3, 0], [6, 0]], flame: [[5, 0]] } as const;

/** The weapon that fires into what the chosen one holds: where it stands, and seconds from one shot to the other. [Claude, for testing] */
const MATE = { weapon: 'rockets', form: 'tubes', x: 7, y: 1, after: 1.3 } as const;
const partner = weapons.find((w) => w.weapon.id === MATE.weapon);
const paired = (): boolean => set.mate && partner !== undefined && form().numbers !== undefined && set.count === 1;
/** For one emitter: a thick mass in front of it, as it is used, and two smaller ones that press on past it. */
const THICK = [{ x: 4.5, y: -12, r: 4.6, share: 45 }, { x: -5, y: -12.5, r: 3.4, share: 22 }, { x: 14, y: -12.5, r: 3.4, share: 22 }];

let calm = false;
let loud = false;
const mixer = new Mixer(Object.assign({}, ...packs.map((p) => p.sounds)));
const show = new Show(() => {}, () => {});
const view = byId('view');
let paint = brush();
let trial: Trial;
let mate: Trial | null = null;
let arena = open();

function brush(): LookPainter {
  const made = new LookPainter(view, show, set.quality, () => location.reload());
  show.cues = made.cues;
  return made;
}

/** Tiles of the module, nine by nine: one weapon in the middle of the north wall, or two there and one on either side. */
function spots(): Place[] {
  const [wide, deep] = form().tiles;
  const beside = (from: number): number => from + wide / 2;
  const n = (from: number): Place => ({ x: beside(from), y: deep / 2, angle: -Math.PI / 2 });
  if (chosen().weapon.row && set.count < 8) return [...ROW[set.count].map((x) => ({ ...n(x), y: deep / 2 + 1 })), ...(set.count === 4 ? [{ x: deep / 2 + 1, y: beside(4), angle: Math.PI }] : [])];
  if (chosen().weapon.row) return [...ROW[8].map(n), ...[2, 5].flatMap((y): Place[] => [{ x: 9 - deep / 2, y: beside(y), angle: 0 }, { x: deep / 2, y: beside(y), angle: Math.PI }])];
  if (set.count === 1) return [n(wide > 1 ? 3 : 4)];
  const two = [n(wide > 1 ? 1 : 2), n(6)];
  return set.count === 2 ? two : [...two, { x: 9 - deep / 2, y: beside(4), angle: 0 }, { x: deep / 2, y: beside(4), angle: Math.PI }];
}

const HEAPS = [{ x: 5.5, y: -9.5, r: 4.1, share: 60 }, { x: -5.5, y: -6.5, r: 2.4, share: 21 }, { x: 14, y: -6, r: 2.2, share: 19 }, { x: -3.5, y: -12.5, r: 2.2, share: 17 }, { x: 13.5, y: -12.5, r: 2.4, share: 21 }];
/** What fires beside the one on trial in a melee; a weapon of one tile in the middle of the wall leaves these free. */
const MELEE = { turrets: [[0, 0], [2, 0], [6, 0], [8, 0]], mortars: [[7, 0]], flames: [[1, 0]] } as const;

function open(): Arena {
  const at = spots();
  const [wide, deep] = form().tiles;
  const taken = (x: number, y: number): boolean => at.some((p) => {
    const across = Math.abs(Math.sin(p.angle)) > 0.5;
    return Math.abs(x + 0.5 - p.x) < (across ? wide : deep) / 2 && Math.abs(y + 0.5 - p.y) < (across ? deep : wide) / 2;
  });
  // Two by two tiles stand wholly on wall (director, 2026-12-25).
  const blocks = Array.from({ length: 81 }, (_, i): [number, number] => [i % 9, Math.floor(i / 9)]).filter(([x, y]) => (wide * deep > 1 && taken(x, y)) || (paired() && Math.abs(x + 0.5 - MATE.x) < 1 && Math.abs(y + 0.5 - MATE.y) < 1));
  const row = chosen().weapon.row === true;
  // For one launcher: a thick mass before it and four smaller heaps around, out of which its rockets choose.
  const heaps = set.weapon === 'rockets' && set.count === 1 && set.crowd > 100 ? HEAPS : set.weapon === 'pulse' && set.count === 1 && set.crowd > 40 ? THICK : undefined;
  const behind = row && set.count < 8;
  const plan: Plan = {
    ...(heaps ? { heaps } : {}), blocks, ...(row ? { still: true } : {}),
    ...(set.weapon === 'pulse' ? { giant: [set.count === 1 ? 5 : 3, -7] as const } : {}),
    turrets: set.melee ? MELEE.turrets : set.beside && !row ? [[wide > 1 ? 2 : 3, 0]] : [], lamps: behind ? FRONT.basic : row || set.melee ? [] : paired() ? [[0, 0], [2, 0]] : [[0, 0], [8, 0]], mortars: set.melee ? MELEE.mortars : set.beside ? [[row ? 7 : 5, 0]] : [],
    flames: set.melee ? MELEE.flames : [], idle: behind ? FRONT.flame : [], racks: behind ? [[4, 7], [5, 7]] : [], shells: row ? 6 : chosen().weapon.shells ?? 0, steps: [], waves: [],
    crowd: set.crowd, from: set.count === 8 ? ['n', 'e', 'n', 'w'] : row || set.count === 1 ? ['n'] : ['n', 'e', 'n', 'w'],
    first: row || set.count === 1 ? [7, set.crowd > 100 ? 27 : 20] : [7, 19], later: [18, 23], wide: row || set.count === 1 ? 8 : 4,
    without: (o) => [0, 1].some((dx) => [0, 1].some((dy) => taken(o.x + dx, o.y + dy))),
  };
  const made = new Arena(plan, () => (set.sky === 'day' ? 12 : 22));
  made.launching = false;
  return made;
}

const field: Field = {
  strike(who) {
    const { b } = arena.session.board();
    const ids = new Set<number>();
    for (const { id, angle, thrown, heat } of who) {
      const m = b.monsters.find((x) => x.id === id);
      const v = show.monsters.get(id);
      if (!m) continue;
      ids.add(id);
      show.cues?.monsterDied(id, m.def, v ? { x: v.x, y: v.y } : { x: m.x + 0.5, y: m.y + 0.5 }, angle, { after: 0, thrown, heat });
      show.monsters.delete(id);
    }
    if (ids.size > 0) arena.strike(ids);
  },
  shove(from, reach, far, seconds) {
    for (const p of arena.shove(from, reach, far, seconds)) {
      const v = show.monsters.get(p.id);
      if (!v) continue;
      // Each is caught when the front is there.
      v.shove = { x: v.x, y: v.y, age: -p.after };
      v.stun = Math.max(v.stun, p.after + seconds);
      v.driven = p.angle;
    }
  },
  stun: (who) => arena.stun(who),
  kind: (id) => show.monsters.get(id)?.def,
  warm(id, degrees) {
    const m = arena.session.board().b.monsters.find((x) => x.id === id);
    if (m) m.heat = Math.round(degrees);
  },
  play: (sound, at, power = 1) => mixer.play(sound, at, power),
};

/** The weapon that is chosen comes into the picture. */
function arm(): void {
  const { pack } = chosen();
  paint.dismiss();
  paint.invite((stage) => (trial = pack.make(stage, field)));
  mate = null;
  if (paired()) paint.invite((stage) => (mate = partner!.pack.make(stage, field)));
  aim();
}
function aim(): void {
  const { deck } = arena.session.board().b;
  trial.set(set.weapon, form().id, spots().map((p) => ({ ...p, x: deck.x + p.x, y: deck.y + p.y })));
  if (form().numbers) trial.numbers?.(set);
  mate?.set(MATE.weapon, MATE.form, [{ x: deck.x + MATE.x, y: deck.y + MATE.y, angle: -Math.PI / 2 }]);
  mate?.wind?.(1000);
}
/** The partner fires a moment after the chosen one, at the same place. */
let follow = -1;
let due = -1;
function shoot(at?: { x: number; y: number }): void {
  const spot = at ?? trial.thick?.();
  if (at) trial.place?.(at);
  else trial.fire();
  if (mate && spot) {
    mate.aimFor?.(spot.x, spot.y);
    follow = MATE.after;
  }
}

function settle(): void {
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  show.settle(arena.session);
  paint.settle(arena.session);
}

function centre(): void {
  show.centre(arena.session);
  const { deck } = arena.session.board().b;
  const one = set.count === 1 || chosen().weapon.row;
  // The blows fall in front of it, what it throws out behind falls on the base: both must be seen.
  const across = innerWidth / Math.max(1, innerHeight);
  Object.assign(show.camera, { view: (one ? 23 : 29) * Math.max(1, across), x: deck.x + 4.5, y: deck.y + (one ? -2 : 1.5) });
}

function start(): void {
  arena = open();
  settle();
  aim();
  arena.pull(true);
  mark();
}

function mark(): void {
  for (const e of document.querySelectorAll<HTMLButtonElement>('[data-set]')) e.classList.toggle('on', String(set[e.dataset.set as keyof Settings]) === e.dataset.to);
  byId('idea').textContent = form().idea;
  byId('numbers').hidden = !form().numbers;
  byId('mate').hidden = !partner || !form().numbers;
  for (const key of ['seconds', 'radius'] as const) {
    byId<HTMLInputElement>(key).value = String(set[key]);
    byId(`${key}-now`).textContent = key === 'seconds' ? `${set.seconds}초` : `${set.radius}칸`;
  }
  byId('calm').classList.toggle('on', calm);
  byId('sound').classList.toggle('on', loud);
  byId('sound').textContent = loud ? '소리 끄기' : '소리 켜기';
}

function button(row: string, key: string, to: string, text: string): void {
  const e = document.createElement('button');
  Object.assign(e.dataset, { set: key, to });
  e.textContent = text;
  byId(row).append(e);
}
function offer(): void {
  byId('forms').replaceChildren();
  for (const f of chosen().weapon.forms) button('forms', 'form', f.id, f.name);
  const { row } = chosen().weapon;
  byId('counts').replaceChildren();
  for (const n of row ? [1, 2, 4, 8] : [1, 2, 4]) button('counts', 'count', String(n), `${n}대`);
  if (!row && set.count === 8) set.count = 4;
}
for (const { weapon } of weapons) button('weapons', 'weapon', weapon.id, weapon.name);

function change(to: Partial<Settings>): void {
  const was = { ...set };
  Object.assign(set, to);
  if (set.weapon !== was.weapon) {
    offer();
    if (!chosen().weapon.forms.some((f) => f.id === set.form)) set.form = chosen().weapon.forms[0]!.id;
  }
  // Another form brings its own numbers, unless they are asked for as well.
  if (set.form !== was.form) Object.assign(set, form().numbers, to);
  const other = set.quality !== was.quality;
  if (other) {
    paint.dispose();
    paint = brush();
  }
  if (other || set.weapon !== was.weapon || set.mate !== was.mate) {
    // Its place may be another one, so the base is opened anew before it comes.
    arena = open();
    settle();
    arm();
  }
  if ((['weapon', 'form', 'count', 'crowd', 'quality', 'beside', 'melee', 'mate'] as const).some((k) => set[k] !== was[k])) start();
  else if (form().numbers) trial.numbers?.(set);
  if (set.count !== was.count) centre();
  mark();
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-set]');
  if (!b) return;
  const key = b.dataset.set as keyof Settings;
  const to = b.dataset.to as string;
  change({ [key]: key === 'count' || key === 'crowd' || key === 'slow' ? Number(to) : to });
});
byId('fold').addEventListener('click', () => byId('panel').classList.toggle('folded'));
byId('compare').addEventListener('click', () => {
  change({ beside: !set.beside });
  byId('compare').classList.toggle('on', set.beside);
});
byId('melee').addEventListener('click', () => {
  change({ melee: !set.melee });
  byId('melee').classList.toggle('on', set.melee);
});
for (const key of ['seconds', 'radius'] as const) byId(key).addEventListener('input', () => change({ [key]: Number(byId<HTMLInputElement>(key).value) }));
byId('fire').addEventListener('click', () => shoot());
byId('mate').addEventListener('click', () => {
  change({ mate: !set.mate });
  byId('mate').classList.toggle('on', set.mate);
});
byId('again').addEventListener('click', start);
byId('calm').addEventListener('click', () => {
  calm = !calm;
  paint.options({ calmFlash: calm, noShake: false, quality: set.quality, joinSteps: false });
  mark();
});
byId('sound').addEventListener('click', () => {
  loud = !loud;
  mixer.on(loud);
  mark();
});
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());

const ratio = (): number => show.camera.width / Math.max(1, innerWidth);
let dragged = 0;
view.addEventListener('pointerdown', (e) => {
  dragged = 0;
  view.setPointerCapture(e.pointerId);
});
// Pointed at a place, or at a monster: that one is meant.
view.addEventListener('pointerup', (e) => {
  if (dragged > 6) return;
  const { camera } = show, x = camera.tileX(e.clientX * ratio()), y = camera.tileY(e.clientY * ratio());
  if (trial.place) return shoot({ x, y });
  trial.aimFor?.(x, y);
  let id = -1, best = 1.4;
  for (const [one, v] of show.monsters) {
    const far = Math.hypot(v.x - x, v.y - y);
    if (far < best) [id, best] = [one, far];
  }
  if (id >= 0) trial.point?.(id);
});
view.addEventListener('pointermove', (e) => {
  dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
  if (e.buttons > 0) show.camera.pan(e.movementX * ratio(), e.movementY * ratio());
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const { camera } = show;
    const x = camera.tileX(e.clientX * ratio());
    const y = camera.tileY(e.clientY * ratio());
    // Closer than the game lets one go: this page is for looking.
    camera.view = Math.max(5, Math.min(60, camera.view * Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015))));
    camera.x += x - camera.tileX(e.clientX * ratio());
    camera.y += y - camera.tileY(e.clientY * ratio());
  },
  { passive: false },
);

/** Time that passed without a picture: the next one makes up for it. */
let unseen = 0;
function step(real: number, blind = false): void {
  const { session } = arena;
  const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  show.camera.width = Math.round(innerWidth * scale);
  show.camera.height = Math.round(innerHeight * scale);
  paint.resize(show.camera.width, show.camera.height);
  // Slow motion slows everything down, the picture's own time too.
  const passed = real * set.slow;
  const { era } = session.board().b;
  era.dark = false;
  if (due >= 0 && (due -= passed) < 0) shoot();
  if (follow >= 0 && (follow -= passed) < 0) mate?.fire();
  const events = passed > 0 ? arena.frame(passed) : [];
  era.dark = set.sky === 'dark';
  show.handle(events as GameEvent[], session);
  const { width, height } = session.board().d;
  show.camera.keepOn(width, height);
  mixer.ear = { x: show.camera.x, half: show.camera.width / show.camera.scale / 2 };
  mixer.pass(passed, set.slow);
  show.update(session, passed);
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
document.addEventListener('visibilitychange', () => mixer.sleep(document.hidden));

offer();
settle();
arm();
centre();
start();
if (!/[#&]film(?:&|$)/.test(location.hash)) requestAnimationFrame(frame);

/** For the tools that film the page picture by picture. */
(globalThis as Record<string, unknown>).range = {
  weapons: weapons.map(({ weapon }) => ({ id: weapon.id, name: weapon.name, forms: weapon.forms.map((f) => f.id), names: weapon.forms.map((f) => f.name), ideas: weapon.forms.map((f) => f.idea), tiles: weapon.forms.map((f) => f.tiles) })),
  set: (to: Partial<Settings> & { calm?: boolean }) => {
    const { calm: quiet, ...rest } = to;
    change(rest);
    if (quiet !== undefined && quiet !== calm) byId('calm').click();
  },
  start,
  fire: () => shoot(),
  /** The lever: up = the guns go to sleep. */
  pull: (down: boolean) => arena.pull(down),
  load: (on: boolean) => trial.load?.(on),
  wind: (seconds: number, apart?: number) => {
    // Two that belong together: the page tells both.
    if (mate) due = seconds;
    else trial.wind?.(seconds, apart);
  },
  /** Where the next ones go that nobody points, in tiles of the base; without a place they choose. */
  mark: (x?: number, y?: number) => {
    const { deck } = arena.session.board().b;
    trial.mark?.(x === undefined || y === undefined ? null : { x: deck.x + x, y: deck.y + y });
  },
  /** Breaks every `nth` that stands there, as a blast would: to see what becomes of them. */
  smash: (x: number, y: number, reach: number, nth = 1) => {
    const { b } = arena.session.board();
    const at = [...show.monsters].filter(([, v]) => Math.hypot(v.x - b.deck.x - x, v.y - b.deck.y - y) < reach);
    field.strike(at.filter((_, i) => i % nth === 0).map(([id, v]) => ({ id, angle: Math.atan2(v.y - b.deck.y - y, v.x - b.deck.x - x), thrown: 0.5, heat: 0 })));
  },
  ready: () => trial.ready() && (mate?.ready() ?? true),
  film: (real: number, blind = false) => {
    filming = true;
    step(real, blind);
  },
  look: (across: number, x: number, y: number) => {
    const { deck } = arena.session.board().b;
    Object.assign(show.camera, { view: across, x: deck.x + x, y: deck.y + y });
  },
  centre,
  painter: () => paint.counts(),
  paint: () => paint,
  time: (on: boolean, every?: number) => paint.time(on, every),
  show: () => show,
  trial: () => trial,
  board: () => arena.session.board(),
  /** The sound of what was filmed since `hush`, as a wave file in base64. */
  hush: () => mixer.forget(),
  sound: (seconds: number) => mixer.record(seconds),
};
