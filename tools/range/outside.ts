/**
 * The mining outside, to look at: a rig that pumps on the hull, rock, ore and shale with the amount one chooses, and
 * otters with their hand drills. The rules here do not know any of it yet, so this page makes it up; the base behind it
 * is the game's own. A page for looking, not a part of the game.
 */
import { battleConfig } from '../../src/config';
import { digsFrom, joinsOf, type Digger, type GroundKind, type GroundTile, type Yard } from '../../src/ui/look/outside';
import { LookPainter } from '../../src/ui/look/painter';
import { SIMS, Session } from '../../src/ui/session';
import { Show } from '../../src/ui/show';
import { NO_SIGNS } from '../../src/ui/signs';
import { createGameSim } from '../../src/sim';

type Spot = readonly [number, number];

/** Tiles from the corner of the deck; its lower edge is at 9. */
const LIES: Record<GroundKind, readonly Spot[]> = {
  rock: [[-1, 13], [0, 13], [1, 13], [-1, 14], [0, 14], [1, 14], [-2, 14], [-1, 15], [0, 15], [-2, 15]],
  ore: [[4, 13], [5, 13], [5, 12], [6, 13], [4, 14], [5, 14], [6, 14], [5, 15]],
  shale: [[9, -14, 3], [10, -14, 4], [11, -13, 4], [12, -9, -3], [12, 0, 3]].flatMap(([y, from, to]) => Array.from({ length: (to as number) - (from as number) + 1 }, (_, i): Spot => [(from as number) + i, y as number])),
};
/** Rock and ore that are to be dug. */
const MARKED = new Set(['-1,13', '0,13', '1,13', '1,14', '4,13', '4,14', '5,14', '6,13', '6,14']);
const RIG = { along: 2.5, field: 3 };
/** Tiles in a second, seconds of digging, and seconds the rig needs to come down. */
const [PACE, DIGS, LOWERS] = [2, 6, 5];
/** The way from the hull to the last piece of ore, and back. */
const WAY: readonly Spot[] = [[8.4, 9.5], [8.4, 12.6], [7.75, 13.5]];
/** This page's own rocks may not stand among what it shows. */
const CLEARED = { x0: -16, x1: 12, y0: 9, y1: 17 };

(SIMS as Record<string, unknown>).beginning = createGameSim({
  ...battleConfig,
  battle: { ...battleConfig.battle, era: { ...battleConfig.battle.era, on: false }, raids: { ...battleConfig.battle.raids, on: false } },
});
const session = new Session({ seed: 5, start: 'beginning' });
const real = session.sky;
const set = { day: 1, down: 1, field: 1, power: 1, left: 1 };
Object.defineProperty(session, 'sky', { get: () => ({ ...real, hour: set.day ? 12 : 22 }) });

const show = new Show(() => {}, () => {});
const painter = new LookPainter(document.getElementById('view') as HTMLElement, show, 'high', () => location.reload());
painter.options({ calmFlash: false, noShake: false, quality: 'high', joinSteps: false });
show.settle(session);
painter.settle(session);

const { b, d } = session.board();
const corner = { x: b.deck.x, y: b.deck.y };
for (let y = CLEARED.y0; y <= CLEARED.y1; y++) for (let x = CLEARED.x0; x <= CLEARED.x1; x++) d.rock[(corner.y + y) * d.width + corner.x + x] = 0;
Object.assign(show.camera, { view: 14, x: corner.x + 2.6, y: corner.y + 11.4 });

let lowered = 1;
let pumped = 0;

function ground(): GroundTile[] {
  return (Object.keys(LIES) as GroundKind[]).flatMap((kind) => {
    if (kind === 'shale' && !set.field) return [];
    const has = new Set(LIES[kind].map(([x, y]) => `${x},${y}`));
    return LIES[kind].map(([x, y]) => ({
      kind,
      x: corner.x + x,
      y: corner.y + y,
      column: corner.x + x,
      left: kind === 'shale' ? 1 : set.left,
      joins: joinsOf((dx, dy) => has.has(`${x + dx},${y + dy}`)),
      marked: MARKED.has(`${x},${y}`),
    }));
  });
}

/** Out with the drill on the back, dig, and home with ore in the paws, over and over. */
function walker(t: number): Digger {
  const parts = WAY.slice(1).map((to, i) => ({ from: WAY[i] as Spot, to, long: Math.hypot(to[0] - (WAY[i] as Spot)[0], to[1] - (WAY[i] as Spot)[1]) }));
  const long = parts.reduce((sum, p) => sum + p.long, 0);
  const at = t % ((2 * long) / PACE + DIGS);
  const end = WAY.at(-1) as Spot;
  if (at > long / PACE && at < long / PACE + DIGS) return { who: 4, x: corner.x + end[0], y: corner.y + end[1], face: Math.PI, digs: true, walked: null, load: null };
  const home = at > long / PACE;
  const walked = home ? (at - DIGS) * PACE - long : at * PACE;
  let rest = home ? long - walked : walked;
  for (const { from, to, long: l } of parts) {
    if (rest > l) {
      rest -= l;
      continue;
    }
    const [dx, dy] = [(to[0] - from[0]) / l, (to[1] - from[1]) / l];
    return { who: 4, x: corner.x + from[0] + dx * rest, y: corner.y + from[1] + dy * rest, face: home ? Math.atan2(-dy, -dx) : Math.atan2(dy, dx), digs: false, walked: at * PACE, load: home ? 'ore' : null };
  }
  return { who: 4, x: corner.x + end[0], y: corner.y + end[1], face: Math.PI, digs: false, walked: null, load: null };
}

function yard(): Yard {
  const digging = (who: number, from: Spot, to: Spot): Digger => ({ who, ...digsFrom({ x: corner.x + from[0] + 0.5, y: corner.y + from[1] + 0.5 }, { x: corner.x + to[0] + 0.5, y: corner.y + to[1] + 0.5 }), digs: true, walked: null, load: null });
  return {
    rig: { x: corner.x + RIG.along, y: corner.y + b.deck.size, out: Math.PI / 2, down: lowered, pumped, works: lowered === 1 && set.power === 1, off: !set.power },
    ground: ground(),
    diggers: set.down ? [digging(1, [0, 12], [0, 13]), digging(2, [3, 14], [4, 14]), digging(3, [2, 12], [1, 13]), walker(show.now)] : [],
  };
}

function step(real: number, blind = false): void {
  const scale = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  const [w, h] = [Math.round(innerWidth * scale), Math.round(innerHeight * scale)];
  Object.assign(show.camera, { width: w, height: h });
  painter.resize(w, h);
  show.handle(session.frame(real), session);
  show.update(session, real);
  lowered += Math.max(-real / LOWERS, Math.min(real / LOWERS, set.down - lowered));
  if (lowered === 1 && set.power) pumped += real * (set.field ? RIG.field : 1);
  painter.yard = yard();
  if (!blind) painter.draw(session, NO_SIGNS, real);
}

function mark(): void {
  for (const e of document.querySelectorAll<HTMLElement>('[data-set]')) e.classList.toggle('on', String(set[e.dataset.set as keyof typeof set]) === e.dataset.to);
}
for (const e of document.querySelectorAll<HTMLElement>('[data-set]')) {
  e.addEventListener('click', () => {
    set[e.dataset.set as keyof typeof set] = Number(e.dataset.to);
    mark();
  });
}
mark();

const view = document.getElementById('view') as HTMLElement;
const ratio = (): number => show.camera.width / Math.max(1, innerWidth);
view.addEventListener('pointerdown', (e) => view.setPointerCapture(e.pointerId));
view.addEventListener('pointermove', (e) => {
  if (e.buttons > 0) show.camera.pan(e.movementX * ratio(), e.movementY * ratio());
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    show.camera.view = Math.max(5, Math.min(40, show.camera.view * Math.exp(Math.sign(e.deltaY) * 0.12)));
  },
  { passive: false },
);

let last = performance.now();
let filming = false;
function frame(at: number): void {
  if (filming) return;
  step(Math.min(0.1, Math.max(0, (at - last) / 1000)));
  last = at;
  requestAnimationFrame(frame);
}
if (!/[#&]film(?:&|$)/.test(location.hash)) requestAnimationFrame(frame);

/** For the tools that film the page picture by picture. */
(globalThis as Record<string, unknown>).outside = {
  set: (to: Partial<typeof set>) => {
    Object.assign(set, to);
    mark();
  },
  film: (real: number, blind = false) => {
    filming = true;
    step(real, blind);
  },
  look: (v: number, x: number, y: number) => Object.assign(show.camera, { view: v, x: corner.x + x, y: corner.y + y }),
  painter: () => painter.counts(),
};
