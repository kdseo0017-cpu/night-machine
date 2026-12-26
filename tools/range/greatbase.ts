/**
 * The great base, three shapes of it, by day and in a battle at night (tools/range/greatbase/README.md): the look of the game and
 * the weapons on trial as they are (mounts.ts). Pictures only. `node tools/build.mjs greatbase`, then `node tools/range/greatbase.mjs`
 */
import type { GameEvent } from '../../src/sim/types';
import { KIT } from '../../src/ui/look/kit';
import { shelled } from '../../src/ui/look/kit/things';
import type { Guest, Stage } from '../../src/ui/look/fx';
import { scheme } from '../../src/ui/look/scheme';
import { LookPainter, PIXELS } from '../../src/ui/look/painter';
import type { Quality } from '../../src/ui/painter';
import { NO_SIGNS } from '../../src/ui/signs';
import { Show } from '../../src/ui/show';
import { Arena } from './arena';
import { boxOf } from './greatbase/build';
import { legal } from './greatbase/legal';
import { BASES, type Base } from './greatbase/plans';
import { PLANS, type Plan as BeamPlan } from './light/great';
import { ASH, mountOf, type Ground, type Id } from './mounts';
import { LightGuest } from './packs/light';
import { BOW, bowMeets } from './rail/bow';
import { RailTrial } from './rail/shot';

KIT.giant = shelled;
document.getElementById('panel')?.remove();
const view = document.getElementById('view') as HTMLElement;

const set = { base: 'ship', sky: 'night' as 'day' | 'night', crowd: 500, rooms: 1.8, keep: 1.7, quality: 'high' as Quality, pixels: PIXELS.high };
/** Seconds after which each kind fires first; two of a kind follow one another as their own files say. */
let at: Record<string, number> = { rockets: 0.6, autocannon: 0.2, thermite: 0.7, pulse: 3.1, rail: 3.5, light: 3 };
/** How much of the beam's darkening of the base is left: here all of it is to be seen. */
const DIMS = 0.25;
const show = new Show(() => {}, () => {});
const here = (): Base => BASES.find((b) => b.id === set.base) as Base;
// So many guns: their cables would lie across every room, and here across open ground between two arms.
Object.defineProperty(show.scene, 'lines', { get: () => [], set: () => {} });
// In a fight the rooms fall back to a faint cold light. Here a share of their own warm light stays, so that nine rooms can be told apart.
const glow = show.scene.glow.bind(show.scene);
show.scene.glow = (...of) => {
  const g = glow(...of);
  return set.sky === 'day' ? g : { warm: Math.max(g.warm, set.rooms), cold: g.cold * 0.4 };
};
const KEPT_AS = scheme.light.keep.light;
let paintr: LookPainter;
let arena: Arena;
let verdict: unknown;
let mounted: { ready(): boolean }[] = [];

const field: Ground = {
  strike(who) {
    const { b } = arena.session.board(), ids = new Set<number>();
    for (const { id, angle, thrown, heat } of who) {
      const m = b.monsters.find((x) => x.id === id), v = show.monsters.get(id);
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

function beam(stage: Stage): { guest: Guest; it: LightGuest } {
  const { at: [x, y], prisms, mark } = here().beam, was = PLANS[1] as BeamPlan, [dx, dy] = [x - was.at.x, y - was.at.y];
  // The lines and the bank stand beside the gun as they do in its own picture.
  Object.assign(PLANS[2] as object, { at: { x, y }, prisms: prisms.map(([px, py]) => ({ x: px, y: py })), runs: was.runs.map((r) => r.map(([a, b]) => [a + dx, b + dy] as const)), bank: { ...was.bank, x: was.bank.x + dx, y: was.bank.y + dy } });
  const it = new LightGuest({ ...stage, kill: (id, how) => field.strike([{ id, angle: how.angle, thrown: how.ash ? ASH : how.thrown, heat: how.heat }]), sound: () => {} });
  it.set(1, 2, 3);
  (it as unknown as { great: { mark: { x: number; y: number } } }).great.mark = { x: mark[0], y: mark[1] };
  // It charges for six seconds; here it is well on its way when the picture begins.
  (it as unknown as { great: { t: number } }).great.t = Math.max(0, 6 - (at.light as number));
  let late = Math.max(0, (at.light as number) - 6);
  const guest: Guest = {
    update(dt, board, s) {
      late -= dt;
      it.update(late > 0 || set.sky === 'day' ? 0 : dt, board, s);
    },
    light: (rig, calm) => it.light(rig, calm), draw: (s, where) => it.draw(s, where), over: () => it.over(), adapt: (tier) => it.adapt(tier), hotAir: () => it.heat,
    get ready() { return it.ready; }, get dim() { return it.dim * DIMS; }, dispose: () => it.dispose(),
  } as Guest;
  return { guest, it };
}

function begin(): void {
  scheme.light.keep.light = KEPT_AS * set.keep;
  const base = here(), day = set.sky === 'day', { plan, ...told } = legal(base, set.crowd, day);
  verdict = told;
  arena = new Arena(plan, () => (day ? 12 : 22));
  arena.launching = false;
  const { b, d, cfg } = arena.session.board(), { deck } = b;
  for (const [k, goods] of plan.stock) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    b.stock[String((deck.y + y) * d.width + deck.x + x)] = { ...goods };
  }
  let i = 0;
  for (const c of Object.values(b.crops)) Object.assign(c, { sown: true, grown: (cfg.day.crops[c.def]?.hours ?? 72) * (0.62 + 0.38 * ((i++ * 0.37) % 1)) });
  paintr.dismiss();
  mounted = [];
  show.settle(arena.session);
  paintr.settle(arena.session);
  for (const id of ['rockets', 'autocannon', 'thermite', 'pulse'] as const satisfies readonly Id[]) paintr.invite((stage) => {
    const it = mountOf(id).make(stage, field);
    it.set(base[id], deck);
    it.wind(day ? 1e6 : at[id] as number);
    mounted.push(it);
    return it.guest;
  });
  base.rails.forEach(({ of, guns }, n) => paintr.invite((stage) => {
    const it = new RailTrial(stage, field);
    it.empty = day;
    it.set(guns.map((g) => ({ x: g.x - of[0], y: g.y - of[1], angle: g.angle, ...(day ? { aim: g.angle } : {}) })), { x: deck.x + of[0], y: deck.y + of[1], size: 9 });
    it.wind(day ? 1e6 : (at.rail as number) - 1.1 + n * 0.12);
    mounted.push(it);
    return it;
  }));
  paintr.invite((stage) => {
    const { guest, it } = beam(stage);
    mounted.push({ ready: () => it.ready });
    return guest;
  });
  if (!day) arena.pull(true);
  look();
}
function look(across = 50, x?: number, y?: number): void {
  const { deck } = arena.session.board().b, box = boxOf(here()), [ex, ey] = here().eye ?? [0, 0];
  Object.assign(show.camera, { view: across, x: deck.x + (x ?? box.x + box.w / 2 + ex), y: deck.y + (y ?? box.y + box.h / 2 + ey) });
}

let unseen = 0;
function step(real: number, blind = false): void {
  const { session } = arena;
  show.camera.width = innerWidth;
  show.camera.height = innerHeight;
  paintr.resize(innerWidth, innerHeight);
  const events = real > 0 ? arena.frame(real) : [];
  show.handle(events as GameEvent[], session);
  show.update(session, real);
  // The weapons on trial begin with the first picture that is drawn: until then the crowd comes up.
  if (blind) return;
  unseen += real;
  paintr.draw(session, NO_SIGNS, unseen);
  unseen = 0;
}

/** For the tool that takes the pictures. */
(globalThis as Record<string, unknown>).range = {
  set(to: Partial<typeof set> & { at?: Record<string, number> }) {
    const { at: when, ...rest } = to;
    if (when) at = { ...at, ...when };
    Object.assign(set, rest);
    PIXELS[set.quality] = set.pixels;
    paintr ??= new LookPainter(view, show, set.quality, () => location.reload());
    show.cues = paintr.cues;
    paintr.options({ calmFlash: false, noShake: true, quality: set.quality, joinSteps: false });
    begin();
  },
  ready: () => mounted.every((m) => m.ready()) && paintr.counts().bakedMB > 5,
  look,
  /** How many pixels the picture has from now on. */
  pixels(n: number) {
    PIXELS[set.quality] = n;
    paintr.resize(1, 1);
  },
  film: step,
  painter: () => paintr.counts(),
  paint: () => paintr,
  legal: () => verdict,
  board: () => arena.session.board(),
  bases: BASES.map((b) => ({ id: b.id, name: b.name, modules: b.modules, near: b.near, box: boxOf(b), eye: b.eye ?? [0, 0] })),
};
