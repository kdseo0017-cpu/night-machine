/**
 * A base with the guns one wants to see and a crowd that never ends. The simulation is the game's own, with the game's
 * own numbers for every gun; only what would end the show is changed: the walls hold, no other raid comes, the
 * generator gives what is asked of it. The shockwave launcher has no rules yet, so its push is made here.
 */
import { style } from '../../src/ui/look/gl/lit';
import { battleConfig, type GameConfig, type StartId } from '../../src/config';
import type { ShockWave } from '../../src/ui/show';
import { SIMS, Session } from '../../src/ui/session';
import { createGameSim } from '../../src/sim';
import { placeBuilding } from '../../src/sim/map/edit';
import { makeMonster } from '../../src/sim/battle/monsters';
import type { Monster } from '../../src/sim/battle/types';
import type { GameEvent } from '../../src/sim/types';
import type { Sim } from '../../src/core/types';

style.lines = true; // the weapons on trial shine as lines, too (gl/lit.ts)

export type Weapon = 'turret' | 'mortar' | 'rifle' | 'wave' | 'flame' | 'all';
export interface Order {
  weapon: Weapon;
  count: 1 | 4 | 12;
}
type Side = 'n' | 'e' | 'w';
type Spot = readonly [number, number];
export interface Plan {
  turrets: readonly Spot[];
  /** Objects of the room that stand in the way of what is looked at. */
  without?: (thing: { def: string; x: number; y: number }) => boolean;
  /** Racks elsewhere for the goods of those that had to go. */
  racks?: readonly Spot[];
  /** Tiles inside the wall that are wall as well: a heavy gun stands on a block of it. */
  blocks?: readonly Spot[];
  /** Turrets that only shine: in a real raid no weapon stands in the dark by itself. */
  lamps: readonly Spot[];
  mortars: readonly Spot[];
  flames: readonly Spot[];
  /** Flame turrets that only stand there, to compare. */
  idle?: readonly Spot[];
  /** The mortars hold their fire as well. */
  still?: boolean;
  /** Every so many-th monster has a shell; 0 = none. */
  shells: number;
  /** Firing steps with an otter each; the first `waves` of them hold a launcher instead of a rifle. */
  steps: readonly Spot[];
  waves: number;
  crowd: number;
  from: readonly Side[];
  /** Tiles from the middle at which the first ones stand and the later ones appear, and how wide they come beside the base. */
  first?: Spot;
  later?: Spot;
  wide?: number;
  /** The crowd comes in heaps, not in an even stream: middle of each in tiles of the base, how wide, and its share. Later ones come from further out toward the same heap. */
  heaps?: readonly { x: number; y: number; r: number; share: number }[];
  /** Tiles of wall inside the base, for a gun that stands behind the outer wall. */
  walls?: readonly Spot[];
  /** Another room than the usual one, and where its otters stand. */
  room?: readonly { def: string; x: number; y: number; turned: boolean; flipped?: boolean }[];
  otters?: readonly Spot[];
  /** No weapon of the game fires: one wants to see the one on trial. */
  quiet?: boolean;
  /** Closed modules beside the first one, by their corners. */
  modules?: readonly { x: number; y: number; closed: boolean }[];
  /** Seconds in which the ring of a great blast runs out, if not `SHOVE`. */
  shove?: number;
  /** For the great base (greatbase.ts): walls and doors by their names, which wall stands around it, its doors, its crops, and where the crowd stands. */
  built?: readonly { x: number; y: number; def: string }[];
  outer?: string;
  doors?: readonly { def: string; x: number; y: number }[];
  crops?: readonly { x: number; y: number; def: string }[];
  crowdAt?: (chance: () => number, first: boolean) => Spot;
  /** Nobody comes. */
  peace?: boolean;
  /** One much larger than the rest, slow, that comes from there (tiles from the corner of the base). The game has none yet. */
  giant?: Spot;
}

const GUNS: readonly Spot[] = [[4, 0], [0, 0], [8, 0], [8, 4], [2, 0], [6, 0], [0, 4], [8, 2], [0, 2], [8, 6], [0, 6], [8, 8]];
const STEPS: readonly Spot[] = [[4, 1], [6, 1], [2, 1], [7, 4], [5, 1], [3, 1], [1, 4], [7, 2], [1, 2], [7, 6], [1, 6], [7, 3]];
const LAMPS: readonly Spot[] = [[0, 0], [8, 0]];
const FIRES: readonly Spot[] = [[4, 0], [1, 0], [7, 0], [8, 3], [0, 3], [8, 7], [0, 6], [5, 0]];
const AT: readonly Spot[] = [[3, 0], [7, 0], [8, 5]];

function planOf({ weapon, count }: Order): Plan {
  const from: readonly Side[] = count === 1 ? ['n'] : count === 4 ? ['n', 'n', 'e'] : ['n', 'n', 'e', 'w'];
  const crowd = { 1: 14, 4: 30, 12: 64 }[count];
  const none = { turrets: [], lamps: LAMPS, mortars: [], flames: [], shells: 0, steps: [], waves: 0, from };
  if (weapon === 'turret') return { ...none, lamps: [], turrets: GUNS.slice(0, count), crowd };
  if (weapon === 'mortar') return { ...none, lamps: [[1, 0], [7, 0]], mortars: GUNS.slice(0, count), crowd: crowd + 10 };
  if (weapon === 'rifle') return { ...none, steps: STEPS.slice(0, count), crowd };
  if (weapon === 'wave') return { ...none, steps: STEPS.slice(0, count), waves: count, crowd: crowd + 14 };
  if (weapon === 'flame') return { ...none, lamps: [], flames: FIRES.slice(0, count === 12 ? 8 : count), turrets: count === 1 ? [[2, 0]] : [[2, 0], [6, 0], [8, 5]], shells: 2, crowd: { 1: 16, 4: 40, 12: 70 }[count] };
  const share = { 1: 1, 4: 2, 12: 3 }[count];
  return { ...none, lamps: [], turrets: GUNS.slice(0, count), mortars: AT.slice(0, { 1: 1, 4: 1, 12: 3 }[count]), steps: STEPS.slice(0, share + 1), waves: 1, crowd: crowd + 6 };
}

/** The room of the game's own late base, as far as the firing steps leave place for it. */
const ROOM = [
  { def: 'heart', x: 3, y: 3, turned: false },
  { def: 'gearRack', x: 2, y: 7, turned: false },
  { def: 'fuelTank', x: 6, y: 4, turned: true },
  { def: 'smelter', x: 6, y: 6, turned: false },
  // On their two tiles beside the generator.
  { def: 'bed', x: 2, y: 2, turned: false },
  { def: 'bed', x: 2, y: 5, turned: false },
  { def: 'materialRack', x: 4, y: 2, turned: false },
  { def: 'materialRack', x: 5, y: 2, turned: false },
  { def: 'materialRack', x: 3, y: 6, turned: false },
];
const PLENTY = 100_000;
/** With the switch for too little power on: a third of what the turrets ask for. */
const SCARCE = 0.4;

/** Seconds in which the ring of a great blast runs out. [Claude, for testing] */
export const SHOVE = 1;
export const WAVE = { reach: 3, wide: 5, push: 2, still: 2 };
/** Seconds between two waves of one launcher. In the game the charges set the pace; here one wants to see it again. */
const WAVE_PAUSE = 6;

/** What the look from before asks for, and the rules have since named another way: every stone outside was a rock. */
const OLD_WORDS = { rocks: { def: 'rock' } };

const STILL = 100_000;

let made = 0;

export class Arena {
  readonly session: Session;
  /** Waves let off since the last frame. */
  waves: ShockWave[] = [];
  /** Off in the picture from before: it has no launcher. */
  launching = true;
  /** The lever is about to go down. */
  starting = false;
  private readonly plan: Plan;
  private readonly config: GameConfig;
  private readonly launchers: number[];
  private readonly ready: number[];
  private short = false;
  private spawned = 0;
  private random = 12345;

  constructor(order: Order | Plan, hour: () => number) {
    const plan = (this.plan = 'weapon' in order ? planOf(order) : order);
    const { battle } = battleConfig;
    this.config = {
      ...battleConfig,
      battle: {
        ...battle,
        ...OLD_WORDS,
        // [Claude, for testing]
        monsters: { ...battle.monsters, giant: { ...battle.monsters.shelled!, size: 3, speed: 0.4 } },
        era: { ...battle.era, on: false },
        raids: { ...battle.raids, on: false, stuckSeconds: PLENTY },
        structures: { ...battle.structures, ...Object.fromEntries(battle.walls.steps.flatMap(({ wall, door }) => [wall, door]).map((id) => [id, { ...battle.structures[id]!, hp: 1e9 }])) },
        growth: { ...battle.growth, tiers: [{ ...battle.growth.tiers[0]!, output: PLENTY }] },
        start: {
          ...battle.start,
          // One closed module.
          modules: [...(plan.modules ?? [])],
          gaps: [],
          wrecks: [],
          ...(plan.outer ? { outerWall: plan.outer } : {}),
          doors: [...(plan.doors ?? [{ def: 'door', x: 6, y: 8 }])],
          crops: [...(plan.crops ?? [])],
          piles: [],
          turrets: plan.built ? [] : [...(plan.walls ?? []).map(([x, y]) => ({ def: battle.start.outerWall, x, y })), ...[...plan.turrets, ...plan.lamps].map(([x, y]) => ({ def: 'turret', x, y })), ...plan.mortars.map(([x, y]) => ({ def: 'mortar', x, y })), ...[...plan.flames, ...(plan.idle ?? [])].map(([x, y]) => ({ def: 'flame', x, y }))],
          objects: [...(plan.room ?? ROOM).filter((o) => !plan.without?.(o)), ...(plan.racks ?? []).map(([x, y]) => ({ def: 'materialRack', x, y, turned: false })), ...plan.steps.map(([x, y]) => ({ def: 'firingStep', x, y, turned: false }))],
          otters: (plan.crowdAt ? [...plan.steps, ...(plan.otters ?? [])] : plan.steps.length > 0 ? plan.steps : plan.otters ?? ([[2, 4], [6, 3], [4, 6]] as const)).map(([x, y], i) => ({ name: `otter.name.${i}`, x, y })),
          goods: plan.crowdAt ? {} : { stone: 60, steel: 90, ore: 20 },
          fuel: 200,
        },
      },
    };
    const id = `range${made++}` as StartId;
    (SIMS as Record<string, Sim>)[id] = createGameSim(this.config);
    this.session = new Session({ seed: 8, start: id });
    // The hour of the day is the visitor's choice.
    const real = this.session.sky;
    Object.defineProperty(this.session, 'sky', { get: () => ({ ...real, hour: hour() }) });

    const { session } = this;
    const { map: ground, d: at } = session.board();
    const home = session.board().b.deck;
    for (const [x, y] of plan.blocks ?? []) {
      const tile = (home.y + y) * at.width + home.x + x;
      if (!ground.base[String(tile)]) placeBuilding(ground, this.config, null, tile, this.config.battle.start.outerWall);
    }
    for (const { x, y, def } of plan.built ?? []) {
      const tile = (home.y + y) * at.width + home.x + x;
      const there = ground.base[String(tile)];
      if (there) there.def = def;
      else placeBuilding(ground, this.config, null, tile, def);
    }
    // Here the walls under the guns stand only now.
    if (plan.built) for (const [def, list] of Object.entries({ turret: plan.turrets, mortar: plan.mortars, flame: plan.flames })) for (const [x, y] of list) placeBuilding(ground, this.config, null, (home.y + y) * at.width + home.x + x, def);
    if (plan.peace) {
      session.frame(0.04);
      this.launchers = [];
      this.ready = [];
      return;
    }
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(0.04);
    const { b, d } = session.board();
    b.monsters.length = 0;
    if (b.raid) Object.assign(b.raid, { dirX: 0, dirY: -1000 });
    b.otters.forEach((o, i) => {
      if (i >= plan.steps.length) return;
      o.outfit = 'gear';
      o.swapping = 0;
      o.order = o.post = o.y * d.width + o.x;
    });
    this.launchers = b.otters.slice(0, plan.waves).map((o) => o.id);
    this.ready = this.launchers.map((_, i) => 1.2 + i * (WAVE_PAUSE / Math.max(1, plan.waves)));
    // The first ones are close enough not to be waited for, and far enough for the guns to be seen waking.
    const [near, far] = plan.first ?? [11, 17];
    if (plan.giant) this.giant();
    for (let i = 0; i < plan.crowd; i++) if (plan.crowdAt) this.placed(true); else if (plan.heaps) this.heap(true); else this.spawn(near + this.chance() * (far - near));
  }

  private giant(): void {
    const { b } = this.session.board();
    const [x, y] = this.plan.giant!;
    b.monsters.push(makeMonster(this.config, b.nextId++, 'giant', b.deck.x + x, b.deck.y + y));
  }

  /** Not `Math.random`: two measurements must see the same crowd. */
  private chance(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 2 ** 32;
  }

  /** One more for the heap that has the fewest of its share. */
  private heap(first: boolean): void {
    const { b, d } = this.session.board();
    const heaps = this.plan.heaps ?? [];
    let k = 0;
    heaps.forEach((h, i) => {
      if ((this.heaped[i] ?? 0) / h.share < (this.heaped[k] ?? 0) / (heaps[k]?.share ?? 1)) k = i;
    });
    const h = heaps[k];
    if (!h) return;
    this.heaped[k] = (this.heaped[k] ?? 0) + 1;
    const mid = (b.deck.size - 1) / 2;
    const out = first ? 1 : 20 / Math.max(1, Math.hypot(h.x - mid, h.y - mid));
    for (let i = 0; i < 40; i++) {
      const a = this.chance() * Math.PI * 2;
      const r = h.r * Math.sqrt(this.chance()) * (1 + i / 40);
      const x = Math.round(b.deck.x + mid + (h.x - mid) * out + Math.cos(a) * r);
      const y = Math.round(b.deck.y + mid + (h.y - mid) * out + Math.sin(a) * r);
      const tile = y * d.width + x;
      if (x < 0 || y < 0 || x >= d.width || b.monsters.some((m) => m.x === x && m.y === y) || d.land[tile] !== 0 || d.deck[tile] === 1) continue;
      this.add(x, y);
      return;
    }
  }
  private placed(first: boolean): void {
    const { b, d } = this.session.board();
    for (let i = 0; i < 60; i++) {
      const [px, py] = this.plan.crowdAt!(() => this.chance(), first);
      const [x, y] = [Math.round(b.deck.x + px), Math.round(b.deck.y + py)], tile = y * d.width + x;
      if (x < 0 || y < 0 || x >= d.width || y >= d.height || b.monsters.some((m) => m.x === x && m.y === y) || d.land[tile] !== 0 || d.deck[tile] === 1) continue;
      this.add(x, y);
      return;
    }
  }
  private readonly heaped: number[] = [];

  private add(x: number, y: number): void {
    const { b } = this.session.board();
    this.spawned++;
    const m = makeMonster(this.config, b.nextId++, this.plan.shells > 0 && this.spawned % this.plan.shells === 0 ? 'shelled' : this.config.battle.raids.monster, x, y);
    m.pace = Math.round(m.pace * (0.85 + this.chance() * 0.15));
    b.monsters.push(m);
  }

  private spawn(far: number): void {
    const { b, d } = this.session.board();
    const { deck } = b;
    for (let i = 0; i < 20; i++) {
      const side = this.plan.from[this.spawned % this.plan.from.length] as Side;
      const along = Math.round((this.chance() - 0.5) * (deck.size + (this.plan.wide ?? 5)));
      const mid = (deck.size - 1) / 2;
      const away = Math.round(mid + far);
      const x = deck.x + mid + (side === 'n' ? along : side === 'e' ? away : -away);
      const y = deck.y + mid + (side === 'n' ? -away : along);
      const tile = y * d.width + x;
      if (this.plan.first && b.monsters.some((m) => m.x === x && m.y === y)) continue;
      if (d.land[tile] !== 0 || d.deck[tile] === 1) continue;
      this.add(x, y);
      return;
    }
  }

  setShort(on: boolean): void {
    this.short = on;
    const { weapons, growth } = this.config.battle;
    const asked = [...this.plan.turrets.map(() => 'turret'), ...this.plan.mortars.map(() => 'mortar'), ...this.plan.flames.map(() => 'flame')].reduce((n, def) => n + (weapons[def]?.draw ?? 0), 0);
    growth.tiers[0]!.output = on ? Math.max(100, Math.round(asked * SCARCE)) : PLENTY;
  }
  get scarce(): boolean {
    return this.short;
  }

  pull(down: boolean): void {
    this.session.send({ type: 'lever.set', down });
    this.starting = down;
  }

  /** `seconds` = of the visitor's time, already slowed down. */
  frame(seconds: number): GameEvent[] {
    const { session } = this;
    const { b } = session.board();
    const [near, far] = this.plan.later ?? [11, 15];
    for (let n = 0; n < 2 && b.monsters.length < this.plan.crowd; n++) if (this.plan.crowdAt) this.placed(false); else if (this.plan.heaps) this.heap(false); else this.spawn(near + this.chance() * (far - near));
    // Nobody tires of it.
    for (const o of b.otters) {
      Object.assign(o, { hp: this.config.battle.otter.hp, hunger: 100, rest: 100, mood: 50 });
      if (this.launchers.includes(o.id)) o.reload = 1000;
    }
    const { deck } = b;
    const { d } = session.board();
    if (!this.launching) Object.assign(d, { rock: d.land.map((kind) => (kind > 0 ? 1 : 0)) });
    for (const [x, y] of [...this.plan.lamps, ...(this.plan.idle ?? []), ...(this.plan.still ? this.plan.mortars : [])]) {
      const aim = b.aiming[String((deck.y + y) * d.width + deck.x + x)];
      if (aim) aim.reload = 1000;
    }
    if (this.plan.quiet) for (const aim of Object.values(b.aiming)) aim.reload = 1000;
    this.holdStill(seconds * session.speed);
    const events = session.frame(seconds).filter((e) => e.type !== 'raid.alarm');
    this.waves = [];
    if (b.leverDown) this.starting = false;
    if (b.leverDown && this.launching) this.launchers.forEach((id, i) => {
      this.ready[i] = (this.ready[i] as number) - seconds * session.speed;
      if ((this.ready[i] as number) > 0) return;
      const wave = this.push(id);
      this.ready[i] = wave ? WAVE_PAUSE : 0.3;
      if (wave) this.waves.push(wave);
    });
    return events;
  }

  /** Out over the nearest wall. */
  private outward(o: { x: number; y: number }): readonly [number, number] {
    const { deck } = this.session.board().b;
    const x = o.x - deck.x;
    const y = o.y - deck.y;
    const last = deck.size - 1;
    const [dx, dy] = ([[0, -1, y], [1, 0, last - x], [-1, 0, x], [0, 1, last - y]] as const).reduce((p, q) => (q[2] < p[2] ? q : p));
    return [dx, dy];
  }

  /** Who holds a launcher, and which way. */
  holds(): [number, number][] {
    return this.session.board().b.otters.filter((o) => this.launchers.includes(o.id)).map((o) => {
      const [dx, dy] = this.outward(o);
      return [o.id, Math.atan2(dy, dx)];
    });
  }

  /** The rule as it is decided (docs/DECISIONS.md): a cone; all in it go back together and stand still. */
  private push(id: number): ShockWave | null {
    const board = this.session.board();
    const { b, d } = board;
    const o = b.otters.find((x) => x.id === id);
    if (!o || o.cost > 0) return null;
    const [dx, dy] = this.outward(o);
    const from = { x: o.x + 0.5, y: o.y + 0.5 };
    const pushed: ShockWave['pushed'] = [];
    const hit = b.monsters.filter((m) => {
      const ahead = (m.x - o.x) * dx + (m.y - o.y) * dy - 1;
      const side = Math.abs((m.x - o.x) * dy + (m.y - o.y) * dx);
      return ahead > 0 && ahead <= WAVE.reach + 0.5 && side <= 0.6 + ((WAVE.wide / 2 - 0.6) * ahead) / WAVE.reach;
    });
    if (hit.length < 3) return null;
    for (const m of hit) {
      this.free(m);
      let far = WAVE.push;
      while (far > 0 && d.land[(m.y + dy * far) * d.width + m.x + dx * far] !== 0) far--;
      m.x = m.toX = m.x + dx * far;
      m.y = m.toY = m.y + dy * far;
      m.wake = this.session.world.clock.tick + Math.round(WAVE.still * this.config.tickRate);
      pushed.push({ id: m.id, dx: dx * far, dy: dy * far });
    }
    d.outStale = true;
    return { otter: id, from, angle: Math.atan2(dy, dx), reach: WAVE.reach + 1.5, wide: WAVE.wide, still: WAVE.still, pushed };
  }

  /** A shockwave all round: whoever it meets goes back, the further the nearer it stood, and stands still for a while. */
  shove(from: { x: number; y: number }, reach: number, most: number, still: number): { id: number; angle: number; after: number }[] {
    const { b, d } = this.session.board();
    const { deck } = b;
    const aboard = (x: number, y: number): boolean => (d.deck[y * d.width + x] === 1) || x >= deck.x - 1 && y >= deck.y - 1 && x <= deck.x + deck.size && y <= deck.y + deck.size;
    const met: { id: number; angle: number; after: number }[] = [];
    for (const m of b.monsters) {
      const dx = m.x + 0.5 - from.x;
      const dy = m.y + 0.5 - from.y;
      const away = Math.hypot(dx, dy);
      if (away > reach || away < 0.01) continue;
      this.free(m);
      let far = Math.round(most * (1 - (0.75 * away) / reach));
      const to = (n: number): [number, number] => [Math.round(m.x + (dx / away) * n), Math.round(m.y + (dy / away) * n)];
      while (far > 0 && (d.land[to(far)[1] * d.width + to(far)[0]] !== 0 || aboard(...to(far)))) far--;
      const [x, y] = to(far);
      m.x = m.toX = x;
      m.y = m.toY = y;
      const after = (away / reach) ** 1.3 * (this.plan.shove ?? SHOVE);
      m.wake = this.session.world.clock.tick + Math.round((still + after) * this.config.tickRate);
      met.push({ id: m.id, angle: Math.atan2(dy, dx), after });
    }
    d.outStale = true;
    return met;
  }

  private held: { id: number; after: number; left: number; slow: boolean }[] = [];
  /** They stop where they are, each after its own time, and go on after so many seconds. */
  stun(who: readonly { id: number; after: number; seconds: number }[]): void {
    for (const { id, after, seconds } of who) {
      const was = this.held.find((h) => h.id === id);
      if (was && was.after <= 0) was.left = Math.max(was.left, after + seconds);
      else if (!was) this.held.push({ id, after, left: seconds, slow: false });
    }
  }
  private holdStill(seconds: number): void {
    const { b } = this.session.board();
    for (const h of this.held) {
      const m = b.monsters.find((x) => x.id === h.id);
      if (!m) h.left = 0;
      const waits = h.after > 0;
      h.after -= seconds;
      if (!m || h.after > 0) continue;
      if (waits) {
        m.wake = this.session.world.clock.tick + Math.round(h.left * this.config.tickRate);
        // In the middle of a step it stays there: the rest of the step takes for ever, until it is let go.
        if (m.cost > 0) h.slow = true;
        else this.free(m);
        if (h.slow) [m.cost, m.progress] = [m.cost * STILL, m.progress * STILL];
      }
      h.left -= seconds;
      this.block(m);
      if (h.left <= 0 && h.slow) [m.cost, m.progress] = [Math.round(m.cost / STILL), Math.floor(m.progress / STILL)];
    }
    this.held = this.held.filter((h) => h.left > 0);
    this.unblock();
  }

  /** Tiles on which one stands still: the others walk round them. The game's own crowd walks through one another. */
  private readonly shut = new Set<number>();
  private readonly shutNow = new Set<number>();
  private block(m: Monster): void {
    const { d } = this.session.board();
    for (const t of [m.y * d.width + m.x, m.toY * d.width + m.toX]) if (this.shut.has(t) || d.outWalk[t] === 1) this.shutNow.add(t);
  }
  private unblock(): void {
    const { d } = this.session.board();
    for (const t of this.shut) if (!this.shutNow.has(t)) {
      d.outWalk[t] = 1;
      d.outStale = true;
    }
    for (const t of this.shutNow) if (d.outWalk[t] === 1) {
      d.outWalk[t] = 0;
      d.outStale = true;
    }
    this.shut.clear();
    for (const t of this.shutNow) this.shut.add(t);
    this.shutNow.clear();
  }

  /** Takes these off the map: what killed them has no rules yet. */
  strike(ids: ReadonlySet<number>): void {
    const { b, d } = this.session.board();
    for (const m of b.monsters) if (ids.has(m.id)) {
      this.free(m);
      d.standing[m.y * d.width + m.x] = -1;
    }
    b.monsters = b.monsters.filter((m) => !ids.has(m.id));
    d.outStale = true;
  }

  /** Takes a monster out of the crowd at the wall. */
  private free(m: Monster): void {
    const { b, d } = this.session.board();
    const loose = (one: Monster): void => {
      d.standing[one.y * d.width + one.x] = -1;
      Object.assign(one, { role: 'walk', place: '', slot: -1, crowdTile: -1, target: -1, waiting: false, cost: 0, progress: 0, toX: one.x, toY: one.y });
    };
    const place = b.places.find((p) => p.id === m.place);
    loose(m);
    if (!place) return;
    if (place.striker !== m.id) {
      place.pushers = place.pushers.filter((id) => id !== m.id);
      return;
    }
    b.places.splice(b.places.indexOf(place), 1);
    for (const id of place.pushers) {
      const one = b.monsters.find((x) => x.id === id);
      if (one) loose(one);
    }
  }
}
