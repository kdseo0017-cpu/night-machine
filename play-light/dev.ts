
import { Arena } from './field';
import { NO_SIGNS } from '@REPO@/src/ui/signs';
import { Show } from '@REPO@/src/ui/show';
import { LookPainter } from '@REPO@/src/ui/look/painter';
import { make, weapons } from '@REPO@/tools/range/packs/light';
const host = document.getElementById('view') as HTMLElement;
let arena: Arena, show: Show, painter: LookPainter, guest: ReturnType<typeof make>, hour = 22, dark = false;
const sounds: [number, string][] = [];
let clock = 0, age = 0, one = false;
const open = (q: 'light' | 'medium' | 'high') => {
  show = new Show(() => {}, () => {});
  painter = new LookPainter(host, show, q, () => console.error('lost'));
  show.cues = painter.cues;
  guest = painter.invite((stage) => make({ ...stage, sound: (name) => sounds.push([clock, name]), kill: (id, how) => {
    const v = show.monsters.get(id); const m = arena.kill(id); if (!m || (how as { ash?: boolean }).ash) return;
    painter.cues.monsterDied(id, m.def, v ? { x: v.x, y: v.y } : { x: m.x + 0.5, y: m.y + 0.5 }, how.angle, how);
  } })) as ReturnType<typeof make>;
};
const api = {
  weapons, sounds,
  open,
  set(o: { w: number; f: number; n: number; swarm: number; hour: number; dark?: boolean; calm?: boolean; lever?: boolean; q?: string; tower?: string; to?: string; drive?: string; nth?: string }) {
    age = 0; one = o.w === 1; hour = o.hour; dark = !!o.dark;
    arena = new Arena({ weapon: 'all', count: 1, swarm: o.swarm, form: o.w === 1 ? o.f : -1 } as never, () => hour);
    painter.options({ calmFlash: !!o.calm, noShake: false, quality: 'high', joinSteps: false } as never);
    show.settle(arena.session); painter.settle(arena.session);
    if (o.lever !== false) arena.pull(true);
    guest.set(o.w, o.f, o.n); (guest as unknown as { great: { mark: unknown } }).great.mark = o.f === 2 ? { x: 4.2, y: -23.4 } : { x: 7.8, y: -5.7 };
    (guest as unknown as { great: { nth: number } }).great.nth = Number(o.nth ?? 1);
    if (o.drive) { const v = Number(o.drive); Object.defineProperty(arena.session, 'ground', { configurable: true, get: () => ({ x: v * Math.max(0, age - 8), y: 0, gone: Math.abs(v) * Math.max(0, age - 8) }) }); }
    if (o.tower) { const [d, h] = o.tower.split(':').map(Number); (guest as unknown as { raise(d: number, h: number): void }).raise(d - 1, h); }
    if (o.to) { const g = (guest as unknown as { great: { mark: unknown; plan: { prisms: unknown } } }).great; const [px, py, tx, ty] = ({ n: [4.5, 0.5, 5.2, -7], e: [8.5, 4.5, 16.5, 5.2], s: [4.5, 8.5, 5.2, 16.5], E: [18, -4.5, 27.5, -6], S: [4.5, 8.5, 5.2, 16.5], W: [-9, -4.5, -18, -6], w: [0.5, 4.5, -7.5, 5.2] } as Record<string, number[]>)[o.to]; g.plan = { ...g.plan, prisms: [{ x: px, y: py }] }; g.mark = { x: tx, y: ty }; }
    const { deck } = arena.session.board().b;
    show.centre(arena.session);
    Object.assign(show.camera, { x: deck.x + 4.5, y: deck.y + 1.2, view: 21 });
  },
  look(view: number, x: number, y: number) { const { deck } = arena.session.board().b; Object.assign(show.camera, { view, x: deck.x + x, y: deck.y + y }); },
  step(dt: number, blind = false) {
    clock += dt; age += dt; if (one && age > 5) arena.enough = true;
    painter.resize(innerWidth * devicePixelRatio, innerHeight * devicePixelRatio);
    show.camera.width = innerWidth * devicePixelRatio; show.camera.height = innerHeight * devicePixelRatio;
    const events = arena.frame(dt);
    const { b } = arena.session.board();
    show.handle(events as never, arena.session);
    const was = b.era.dark; b.era.dark = dark;
    show.update(arena.session, dt);
    (painter as unknown as { blind: boolean }).blind = blind;
    painter.draw(arena.session, NO_SIGNS, dt);
    b.era.dark = was;
  },
  ready: () => (guest as unknown as { ready: boolean }).ready,
  guest: () => guest,
  fire: () => guest.fire(),
  guns: () => (guest as unknown as { guns: { t: number }[] }).guns,
  counts: () => painter.counts(),
  board: () => arena.session.board(), painter: () => painter, show: () => show,
};
(globalThis as Record<string, unknown>).dev = api;
