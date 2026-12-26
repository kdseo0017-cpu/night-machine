/**
 * The firing range: the game's own picture and sound round a base that never falls, to look at the guns with many of
 * them at work, next to how they looked before. A page for looking, not a part of the game.
 */
import * as before from './before';
import type { GameEvent } from '../../src/sim/types';
import type { Painter } from '../../src/ui/painter';
import { NO_SIGNS } from '../../src/ui/signs';
import { Arena, type Order } from './arena';
import * as after from './side';

const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;

/** One of the two looks: its own picture, its own way to show the state, its own sound. */
class Side {
  readonly sound: after.Sound;
  readonly show: after.Show;
  private painter: Painter | null = null;
  constructor(
    private readonly from: typeof after,
    readonly view: HTMLElement,
  ) {
    this.sound = new from.Sound();
    this.show = new from.Show((name, at, power) => this.sound.play(name, at, power), () => {});
  }
  get paint(): Painter {
    if (!this.painter) {
      this.painter = new this.from.LookPainter(this.view, this.show, 'high', () => location.reload());
      this.show.cues = this.painter.cues;
    }
    return this.painter;
  }
}

const set = { weapon: 'turret', count: 4, day: 0, slow: 1, after: 1 } as { weapon: Order['weapon']; count: Order['count']; day: 0 | 1; slow: number; after: 0 | 1 };
/** These have no look from before. */
const NEW: readonly Order['weapon'][] = ['wave', 'flame'];
const now = new Side(after, byId('after'));
const then = new Side(before, byId('before'));
let side = now;
let short = false;
let loud = false;
let speed = 1;
let calm = false;
let arena = open();

function open(): Arena {
  const made = new Arena({ weapon: set.weapon, count: set.count }, () => (set.day ? 12 : 22));
  made.setShort(short);
  return made;
}

/** The present look takes the battle over from where it stands. */
function settle(): void {
  side = set.after ? now : then;
  now.view.hidden = side !== now;
  then.view.hidden = side !== then;
  const { camera } = side === now ? then.show : now.show;
  Object.assign(side.show.camera, { x: camera.x, y: camera.y, view: camera.view });
  const { paint, show } = side;
  paint.options({ calmFlash: calm, noShake: false, quality: 'high', joinSteps: false });
  show.settle(arena.session);
  paint.settle(arena.session);
  arena.launching = side === now;
  volumes();
}

/** Only the look that is shown is heard. The range has no music. */
function volumes(): void {
  now.sound.setVolume({ volume: 0.7, music: 0, effects: 1, muted: !loud || side !== now });
  // The older look brings its own sound, from before music and effects had volumes of their own.
  (then.sound as unknown as { setVolume(volume: number, muted: boolean): void }).setVolume(0.7, !loud || side !== then);
}

function centre(): void {
  for (const { show } of [now, then]) {
    show.centre(arena.session);
    // Its one panel leaves the middle free.
    const { deck } = arena.session.board().b;
    show.camera.x = deck.x + deck.size / 2;
    // The crowd comes from above.
    show.camera.y -= 1.4;
  }
}

function start(): void {
  arena = open();
  settle();
  arena.pull(true);
  mark();
}

function mark(): void {
  if (NEW.includes(set.weapon) && !set.after) {
    set.after = 1;
    settle();
  }
  for (const e of document.querySelectorAll<HTMLButtonElement>('[data-set]')) {
    const key = e.dataset.set as keyof typeof set;
    e.classList.toggle('on', String(set[key]) === e.dataset.to);
    if (key === 'after' && e.dataset.to === '0') e.disabled = NEW.includes(set.weapon);
  }
  const armed = set.weapon !== 'rifle' && set.weapon !== 'wave';
  (byId('short') as HTMLButtonElement).disabled = !armed;
  byId('short').classList.toggle('on', short);
  byId('lever').textContent = arena.session.board().b.leverDown || arena.starting ? '포탑 재우기' : '포탑 깨우기';
  byId('sound').textContent = loud ? '소리 끄기' : '소리 켜기';
  byId('sound').classList.toggle('on', loud);
  byId('note').textContent = NEW.includes(set.weapon) ? '새 무기라 전 모습이 없습니다' : set.weapon === 'turret' || set.weapon === 'all' ? '휠로 확대, 끌어서 이동' : '맨 위의 포탑 둘은 불만 비춥니다';
}

for (const e of document.querySelectorAll<HTMLElement>('[data-set]')) {
  e.addEventListener('click', () => {
    const key = e.dataset.set as keyof typeof set;
    const to = e.dataset.to as string;
    (set as Record<string, unknown>)[key] = key === 'weapon' ? to : Number(to);
    if (key === 'weapon' || key === 'count') return start();
    if (key === 'after') settle();
    mark();
  });
}
byId('fold').addEventListener('click', () => byId('panel').classList.toggle('folded'));
byId('short').addEventListener('click', () => {
  short = !short;
  arena.setShort(short);
  mark();
});
byId('lever').addEventListener('click', () => {
  arena.pull(!arena.session.board().b.leverDown);
  setTimeout(mark, 120);
});
byId('again').addEventListener('click', start);
byId('sound').addEventListener('click', () => {
  loud = !loud;
  now.sound.start();
  then.sound.start();
  volumes();
  mark();
});
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());

const ratio = (): number => side.show.camera.width / Math.max(1, innerWidth);
for (const { view, show } of [now, then]) {
  view.addEventListener('pointerdown', (e) => view.setPointerCapture(e.pointerId));
  view.addEventListener('pointermove', (e) => {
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
      camera.view = Math.max(5, Math.min(40, camera.view * Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015))));
      camera.x += x - camera.tileX(e.clientX * ratio());
      camera.y += y - camera.tileY(e.clientY * ratio());
    },
    { passive: false },
  );
}

/** Time that passed without a picture: the next one makes up for it. */
let unseen = 0;
function step(real: number, blind = false): void {
  const { show, sound } = side;
  const { session } = arena;
  const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  const w = Math.round(innerWidth * scale);
  const h = Math.round(innerHeight * scale);
  show.camera.width = w;
  show.camera.height = h;
  const { paint } = side;
  paint.resize(w, h);
  session.speed = speed;
  // Slow motion slows everything down, the picture's own time too.
  const passed = real * set.slow;
  const events = arena.frame(passed);
  show.handle(events as GameEvent[], session);
  if (side === now) for (const wave of arena.waves) show.wave(wave);
  const { width, height } = session.board().d;
  // The one from before had no such edge: it borrows this one.
  now.show.camera.keepOn.call(show.camera, width, height);
  show.update(session, passed);
  unseen += passed;
  if (!blind) {
    paint.draw(session, NO_SIGNS, unseen);
    unseen = 0;
  }
  if (side === now) now.sound.pace = set.slow;
  sound.ear = { x: show.camera.x, y: show.camera.y, half: show.camera.width / show.camera.scale / 2, high: show.camera.view / 2 };
  now.sound.speed = speed;
  sound.follow(show.scene.combat, false, false);
  if (side === now) now.sound.run(now.show.running);
}

let last = performance.now();
let filming = false;
function frame(at: number): void {
  if (filming) return;
  step(Math.min(0.1, Math.max(0, (at - last) / 1000)));
  last = at;
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  for (const s of [now, then]) s.sound.sleep(document.hidden);
});

settle();
centre();
start();
if (!/[#&]film(?:&|$)/.test(location.hash)) requestAnimationFrame(frame);

/** For the tools that film the page picture by picture (tools/flash-check.mjs). */
(globalThis as Record<string, unknown>).range = {
  set: (to: Partial<typeof set> & { short?: boolean; speed?: number; calm?: boolean }) => {
    const { short: scarce, speed: fast, calm: quiet, ...rest } = to;
    Object.assign(set, rest);
    short = scarce ?? short;
    speed = fast ?? speed;
    calm = quiet ?? calm;
    start();
  },
  side: (to: 0 | 1) => {
    set.after = to;
    settle();
    mark();
  },
  film: (real: number, blind = false) => {
    filming = true;
    step(real, blind);
  },
  look: (view: number, x: number, y: number) => {
    const { deck } = arena.session.board().b;
    Object.assign(side.show.camera, { view, x: deck.x + x, y: deck.y + y });
  },
  pull: (down: boolean) => arena.pull(down),
  /** The state itself, to set up a picture. */
  board: () => arena.session.board(),
  portraits: (things: Parameters<Painter['portraits']>[0], size: number) => side.paint.portraits(things, size),
  painter: () => side.paint.counts(),
  world: () => arena.session.world,
  show: () => side.show,
};
