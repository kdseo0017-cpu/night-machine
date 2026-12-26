/**
 * The great base: a battleship and three smaller shapes, by day, in a calm night and in a battle at night (tools/range/greatbase/README.md): the look of the game and
 * the weapons on trial as they are (mounts.ts). Pictures only. `node tools/build.mjs greatbase`, then `node tools/range/greatbase.mjs`
 */
import * as THREE from 'three';
import type { Board } from '../../src/sim/battle/battle';
import type { GameEvent } from '../../src/sim/types';
import { KIT } from '../../src/ui/look/kit';
import { shelled } from '../../src/ui/look/kit/things';
import type { Guest, Stage } from '../../src/ui/look/fx';
import { scheme } from '../../src/ui/look/scheme';
import { WALL_H } from '../../src/ui/look/dims';
import { CLOUD_FRAME } from '../../src/ui/look/gl/post';
import { SUN_DIR } from '../../src/ui/look/tiers';
import { LookPainter, PIXELS } from '../../src/ui/look/painter';
import type { Quality } from '../../src/ui/painter';
import { NO_SIGNS } from '../../src/ui/signs';
import { makeMonster } from '../../src/sim/battle/monsters';
import { wreckTile } from '../../src/sim/map/edit';
import { Show } from '../../src/ui/show';
import { Arena } from './arena';
import { away, boxOf } from './greatbase/build';
import { legal } from './greatbase/legal';
import { BURNT, startPlan, tear } from './greatbase/start';
import { BASES, type Base, type Room } from './greatbase/plans';
import { PLANS, type Plan as BeamPlan } from './light/great';
import { ASH, mountOf, type Ground, type Id } from './mounts';
import { LightGuest } from './packs/light';
import { BOW, bowMeets } from './rail/bow';
import { RailTrial } from './rail/shot';

KIT.giant = shelled;
// Late in the afternoon: longer shadows than the game's sun throws, so that one sees how high things are.
SUN_DIR.set(-0.66, 0.44, -0.6).normalize();
document.getElementById('panel')?.remove();
const view = document.getElementById('view') as HTMLElement;

const set = { base: 'battleship', /** `calm`: a night without monsters, every gun at rest. */
  sky: 'night' as 'day' | 'calm' | 'night', crowd: 500, /** `breach`: the wall of the growing room is broken; `dark`: the stern has lost its light and its guns are silent; `start`: the game's own start among wrecks; `drive`: it is under way; `before`: eyes all round, and no shot yet. */ scene: '' as '' | 'breach' | 'dark' | 'start' | 'drive' | 'before', /** Middle of the picture in tiles of the base; null = as its plan says. */ mid: null as readonly [number, number] | null, rooms: 1.7, keep: 1.7, quality: 'high' as Quality, pixels: PIXELS.high };
/** Seconds after which each kind fires first; two of a kind follow one another as their own files say. */
let at: Record<string, number> = { rockets: 0.6, autocannon: 0.2, thermite: 0.7, pulse: 3.1, rail: 3.8, light: 2.4 };
/** How much of the beam's darkening of the base is left: here all of it is to be seen. */
const DIMS = 0.12;
const show = new Show(() => {}, () => {});
const here = (): Base => BASES.find((b) => b.id === set.base) as Base;
// So many guns: their cables would lie across every room, and here across open ground between two arms.
Object.defineProperty(show.scene, 'lines', { get: () => [], set: () => {} });
// In a fight the rooms fall back to a faint cold light. Here they keep a light of their own, each as strong as what is done in it
// asks for: warm where one lives, cooks and smelts, cold at the benches and the racks of ammunition.
const ROOMS: Record<Room, { warm: number; cold: number }> = {
  living: { warm: 1.7, cold: 0 }, generator: { warm: 1.5, cold: 0 }, smelting: { warm: 1.6, cold: 0 }, crops: { warm: 0.75, cold: 1.5 },
  workshop: { warm: 0.3, cold: 4.5 }, racks: { warm: 0.2, cold: 3.5 }, beam: { warm: 0.3, cold: 3 }, fuel: { warm: 0.7, cold: 0 }, cargo: { warm: 0.8, cold: 0 },
  bunks: { warm: 1, cold: 0 }, mess: { warm: 1.9, cold: 0 }, ward: { warm: 0.3, cold: 5 },
};
/** Worked out once for each lamp of a scene: every picture asks for all of them, several times. */
const rooms = new Map<number, Room>();
const roomAt = (l: { x: number; y: number }): Room => {
  const key = l.y * 4096 + l.x, known = rooms.get(key);
  if (known) return known;
  const room = roomOf(l);
  rooms.set(key, room);
  return room;
};
const roomOf = (l: { x: number; y: number }): Room => {
  const { deck } = arena.session.board().b, [x, y] = [l.x - deck.x, l.y - deck.y];
  return here().modules.find(({ at: [mx, my] }) => x >= mx && y >= my && x < mx + 9 && y < my + 9)?.room ?? 'cargo';
};
/** The dark end of the ship: tiles west of this one. */
const DARK = -9;
const isDark = (l: { x: number }): boolean => set.scene === 'dark' && l.x - arena.session.board().b.deck.x < DARK;
const glow = show.scene.glow.bind(show.scene);
show.scene.glow = (l, calm) => {
  const g = glow(l, calm);
  if (set.sky === 'day') return g;
  if (isDark(l)) return { warm: 0, cold: 0 };
  const { warm, cold } = ROOMS[roomAt(l)];
  return { warm: warm * set.rooms, cold };
};
// The look has eight circuits of light and gives them out by the place of a lamp in the list. So that rooms of one kind share
// a circuit and no two kinds do, the list is laid out anew: eight stretches of the same length, the short ones filled up.
const CIRCUITS: readonly (readonly Room[])[] = [['living', 'mess'], ['generator', 'smelting'], ['crops'], ['workshop', 'ward'], ['racks'], ['beam'], ['fuel', 'cargo'], ['bunks']];
type Lamps = typeof show.scene.lamps;
let lamps: Lamps = [], laid: Lamps = [];
Object.defineProperty(show.scene, 'lamps', {
  get: () => laid,
  set(list: Lamps) {
    lamps = list;
    const lit = lamps.filter((l) => !isDark(l)), out = lamps.filter(isDark), all = out.length > 0 ? [...CIRCUITS.filter((c) => c[0] !== 'racks' && c[0] !== 'beam'), ['racks', 'beam'] as const] : CIRCUITS;
    const each = [...all.map((rooms) => lit.filter((l) => rooms.includes(roomAt(l)))), ...(out.length > 0 ? [out] : [])];
    const most = Math.max(1, ...each.map((c) => c.length)), any = lamps[0];
    laid = any ? each.flatMap((c) => Array.from({ length: most }, (_, i) => c[i] ?? c[0] ?? any)) : [];
  },
});
const KEPT_AS = scheme.light.keep.light;
/** Lamps of a deeper amber than the game's, or by night warm and cold rooms look the same. */
scheme.light.warm.lerp(scheme.light.deep, 0.45);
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
  (it as unknown as { great: { t: number } }).great.t = set.sky !== 'night' ? 0 : Math.max(0, 6 - (at.light as number));
  let late = Math.max(0, (at.light as number) - 6);
  const guest: Guest = {
    update(dt, board, s) {
      late -= dt;
      it.update(late > 0 || set.sky !== 'night' ? 0 : dt, board, s);
    },
    light: (rig, calm) => it.light(rig, calm), draw: (s, where) => it.draw(s, where), over: () => it.over(), adapt: (tier) => it.adapt(tier), hotAir: () => it.heat,
    get ready() { return it.ready; }, get dim() { return it.dim * DIMS; }, dispose: () => it.dispose(),
  } as Guest;
  return { guest, it };
}

/**
 * The last guest. A crowd at a wall stands tile beside tile, which from so high up looks like a grid: here each stands a little
 * aside, and some of those behind climb onto the ones before them. The blow of the beam gun pushes bodies back as if the base
 * were one square: here nobody is pushed through a wall, whatever the shape.
 */
const walls = {
  update(_dt: number, { b, d }: Board, s: Show) {
    const aboard = (x: number, y: number): boolean => [-0.3, 0.3].some((i) => [-0.3, 0.3].some((j) => d.deck[Math.floor(y + j) * d.width + Math.floor(x + i)] === 1));
    const some = (id: number, k: number): number => ((Math.imul(id * 7 + k, 2654435761) >>> 8) % 1000) / 1000;
    for (const m of b.monsters) {
      const v = s.monsters.get(m.id), [ox, oy] = [m.x + 0.5, m.y + 0.5];
      if (!v) continue;
      const a = some(m.id, 1) * 2 * Math.PI, r = 0.62 * Math.sqrt(some(m.id, 2));
      v.x += Math.cos(a) * r;
      v.y += Math.sin(a) * r;
      if (m.role === 'push' && some(m.id, 3) < 0.35) v.up += 0.3 + 0.35 * some(m.id, 4);
      if (b.crops[String(m.y * d.width + m.x)]) v.up += 0.45; // on the plants, not under their leaves
      if (!aboard(v.x, v.y)) continue;
      let k = 1;
      while (k > 0 && aboard(ox + (v.x - ox) * k, oy + (v.y - oy) * k)) k = Math.max(0, k - 0.1);
      [v.x, v.y] = [ox + (v.x - ox) * k, oy + (v.y - oy) * k];
    }
  },
  light: () => {}, draw: () => {}, over: () => false, dispose: () => {},
} satisfies Guest;

/**
 * A base does not bend. The waves of the weapons see to that themselves (`firm` in src/ui/look/gl/firm.ts); smoke, dust and the
 * shimmer of heat still show the picture beneath them from aside, floors and walls as well. For this page they get a map of the deck too.
 */
const still = { uDeckMap: { value: null as THREE.DataTexture | null }, uDeckAt: { value: new THREE.Vector4() }, uDeckTop: { value: 0 } };
const STILL = /* glsl */ `
  uniform sampler2D uDeckMap; uniform vec4 uDeckAt; uniform float uDeckTop; uniform vec2 uDeckWide;
  float deckAt(vec2 uv) { vec2 m = uDeckAt.xy + vec2(uv.x, 1.0 - uv.y) * uDeckAt.zw; return max(texture2D(uDeckMap, m).r, texture2D(uDeckMap, m + vec2(0.0, uDeckTop)).r); }
  vec4 unbent(sampler2D under, vec2 to) { vec2 from = gl_FragCoord.xy / uDeckWide; return texture2D(under, mix(to, from, smoothstep(0.05, 0.6, max(deckAt(from), deckAt(to))))); }
`;
const done = new WeakSet<THREE.Material>();
function stiffen(): void {
  const { d } = arena.session.board(), own = paintr as unknown as { fx: { over: THREE.Scene }; scene: THREE.Scene; post: Record<string, unknown> }, { camera } = show;
  still.uDeckMap.value ??= new THREE.DataTexture(new Uint8Array(d.width * d.height), d.width, d.height, THREE.RedFormat);
  const map = still.uDeckMap.value, data = map.image.data as Uint8Array;
  for (let i = 0; i < data.length; i++) data[i] = d.deck[i] === 1 ? 255 : 0;
  Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  const [x0, x1, y0, y1, top] = [camera.tileX(0), camera.tileX(innerWidth), camera.tileY(0, 0), camera.tileY(innerHeight, 0), camera.tileY(0, WALL_H)];
  still.uDeckAt.value.set(x0 / d.width, y0 / d.height, (x1 - x0) / d.width, (y1 - y0) / d.height);
  still.uDeckTop.value = (top - y0) / d.height;
  const mend = (m: unknown): void => {
    if (!(m instanceof THREE.ShaderMaterial) || done.has(m)) return;
    done.add(m);
    if (/texture2D\(tUnder, /.test(m.fragmentShader)) m.fragmentShader = STILL + m.fragmentShader.replace(/texture2D\(tUnder, /g, 'unbent(tUnder, ');
    else if (m.fragmentShader.includes('return vUv + k * ')) m.fragmentShader = STILL + m.fragmentShader.replace('return vUv + k * ', 'return vUv + k * (1.0 - deckAt(vUv)) * ');
    else return;
    Object.assign(m.uniforms, still, { uDeckWide: CLOUD_FRAME.uScreen });
    m.needsUpdate = true;
  };
  for (const scene of [own.scene, own.fx.over]) scene.traverse((o) => { const { material } = o as THREE.Mesh; for (const m of Array.isArray(material) ? material : [material]) mend(m); });
  for (const m of Object.values(own.post)) mend(m);
}

function begin(): void {
  scheme.light.keep.light = KEPT_AS * set.keep;
  const base = here(), day = set.sky === 'day', rest = set.sky !== 'night', { plan, ...told } = legal(base, set.crowd, rest);
  verdict = told;
  // A firing step stands wherever one could be needed; the arena would put an otter on each. A crew of eight mans a few in a fight and none at rest.
  const manned = new Set(rest ? [] : base.steps.map(String)), crew = base.draft
    ? { ...plan, steps: plan.steps.filter((s) => manned.has(String(s))), otters: rest ? plan.otters! : [], room: [...plan.room!, ...plan.steps.filter((s) => !manned.has(String(s))).map(([x, y]) => ({ def: 'firingStep', x, y, turned: false }))] }
    : plan;
  if (set.scene === 'breach') {
    const { crowdAt } = crew;
    crew.crowdAt = (chance, first) => (chance() < 0.5 ? [chance() * 8, 18 + chance() ** 1.5 * 6] : crowdAt!(chance, first));
  }
  if (set.scene === 'start') return begun();
  if (set.scene === 'before') {
    crew.quiet = true;
    const box = boxOf(base);
    crew.crowdAt = (chance) => {
      for (;;) {
        const x = box.x - 16 + chance() * (box.w + 32), y = box.y - 11 + chance() * (box.h + 22), d = away(base, x + 0.5, y + 0.5);
        if (d > 3 && d < 12 && chance() < 1.15 - Math.abs(d - 6) / 7) return [x, y];
      }
    };
  }
  passed = 0;
  rooms.clear();
  arena = new Arena(crew, () => (day ? 12 : 22));
  arena.launching = false;
  const { b, d, cfg } = arena.session.board(), { deck } = b;
  for (const [k, goods] of plan.stock) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    b.stock[String((deck.y + y) * d.width + deck.x + x)] = { ...goods };
  }
  if (set.scene === 'breach') for (let x = 2; x <= 5; x++) wreckTile(arena.session.board().map, null, (deck.y + 17) * d.width + deck.x + x);
  let i = 0;
  for (const c of Object.values(b.crops)) Object.assign(c, { sown: true, grown: (cfg.day.crops[c.def]?.hours ?? 72) * (0.62 + 0.38 * ((i++ * 0.37) % 1)) });
  paintr.dismiss();
  mounted = [];
  show.settle(arena.session);
  paintr.settle(arena.session);
  for (const id of ['rockets', 'autocannon', 'thermite', 'pulse'] as const satisfies readonly Id[]) for (const silent of set.scene === 'dark' ? [false, true] : [false]) paintr.invite((stage) => {
    const it = mountOf(id).make(stage, field);
    it.set(set.scene === 'dark' ? base[id].filter((g) => g.x < DARK === silent) : base[id], deck);
    it.wind(rest || silent ? 1e6 : at[id] as number);
    mounted.push(it);
    return it.guest;
  });
  base.rails.forEach(({ of, guns }, n) => paintr.invite((stage) => {
    const it = new RailTrial(stage, field);
    const still = rest || (set.scene === 'dark' && of[0] < DARK);
    it.empty = still;
    it.set(guns.map((g) => ({ x: g.x - of[0], y: g.y - of[1], angle: g.angle, ...(still ? { aim: g.angle } : {}) })), { x: deck.x + of[0], y: deck.y + of[1], size: 9 });
    it.wind(still ? 1e6 : (at.rail as number) - 1.1 + n * 0.12);
    mounted.push(it);
    return it;
  }));
  paintr.invite((stage) => {
    const { guest, it } = beam(stage);
    mounted.push({ ready: () => it.ready });
    return guest;
  });
  paintr.invite(() => walls);
  if (!rest && set.scene !== 'before') arena.pull(true);
  if (set.scene === 'drive') arena.session.send({ type: 'travel.go', x: 200, y: 0 });
  look();
}
/** The start of the game, at first light. */
function begun(): void {
  const plan = startPlan();
  arena = new Arena(plan, () => 6.4);
  arena.launching = false;
  const board = arena.session.board();
  tear(board);
  for (const [k, goods] of plan.stock) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    board.b.stock[String((board.b.deck.y + y) * board.d.width + board.b.deck.x + x)] = { ...goods };
  }
  paintr.dismiss();
  mounted = [];
  show.settle(arena.session);
  paintr.settle(arena.session);
  paintr.invite((stage) => ({
    update: () => {}, light: () => {}, over: () => false, dispose: () => {},
    draw: () => BURNT.forEach((m, i) => stage.scars.put(m, i + 9, board.b.deck.x + m[0], board.b.deck.y + m[1], m[2], m[3], m[4], m[5], m[6], i * 7.3)),
  }));
  Object.assign(show.camera, { view: 30, x: board.b.deck.x, y: board.b.deck.y + 4.5 });
}
/** The whole base, or its best corner from near; `across` = other tiles from top to bottom than its plan says. */
function look(near = false, across = 0): void {
  if (set.scene === 'start') return;
  const { deck } = arena.session.board().b, base = here(), box = boxOf(base), [ex, ey] = base.eye ?? [0, 0], [nx, ny, few] = base.near;
  if (set.mid) { Object.assign(show.camera, { view: across || few, x: deck.x + set.mid[0], y: deck.y + set.mid[1] }); return; }
  Object.assign(show.camera, { view: across || (near ? few : base.wide), x: deck.x + (near ? nx : box.x + box.w / 2 + ex), y: deck.y + (near ? ny : box.y + box.h / 2 + ey) });
}

/** Seconds since the scene began, and the one at which the first come through the broken wall. */
let passed = 0;
const COMES = 9.7;
/** The arena puts nobody on the deck: these come in through the hole, and more behind them as long as it lasts. */
function enter(first: boolean): void {
  const { b, d, config } = arena.session.board();
  const put = (x: number, y: number): void => {
    const t = y * d.width + x;
    if (d.deck[t] === 1 && !b.monsters.some((m) => m.x === x && m.y === y)) b.monsters.push(makeMonster(config, b.nextId++, config.battle.raids.monster, x, y));
  };
  for (let i = 2; i <= 5; i++) for (const y of first ? [17, 16, 15] : [17]) put(b.deck.x + i, b.deck.y + y);
}
function giveWay(): void {
  const { b, d } = arena.session.board();
  // Four of the crew were at the wall that broke. They give way toward the two doors and fire as they go; one holds till the others are out.
  RETREAT.forEach(([n, x, y, to, up]) => {
    const o = b.otters[n];
    if (!o) return;
    Object.assign(o, { x: b.deck.x + x, y: b.deck.y + y });
    o.order = o.post = (b.deck.y + up) * d.width + b.deck.x + to;
  });
}
/** Which of the crew, where it stands when they come in, and where it goes. */
const RETREAT = [[0, 4, 11, 4, 11], [1, 4, 12, 4, 9], [2, 6, 12, 9, 12], [3, 2, 12, -2, 12]] as const;

let unseen = 0;
function step(real: number, blind = false): void {
  const { session } = arena;
  show.camera.width = innerWidth;
  show.camera.height = innerHeight;
  paintr.resize(innerWidth, innerHeight);
  if (set.scene === 'breach' && passed + real >= COMES) {
    const first = passed < COMES;
    if (first || Math.floor(passed / 0.3) !== Math.floor((passed + real) / 0.3)) enter(first);
    if (first) giveWay();
  }
  passed += real;
  const events = real > 0 ? arena.frame(real) : [];
  show.handle(events as GameEvent[], session);
  show.update(session, real);
  // The weapons on trial begin with the first picture that is drawn: until then the crowd comes up.
  if (blind) return;
  unseen += real;
  stiffen();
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
  bases: BASES.map((b) => ({ id: b.id, name: b.name, modules: b.modules, near: b.near, wide: b.wide, box: boxOf(b), eye: b.eye ?? [0, 0] })),
};
