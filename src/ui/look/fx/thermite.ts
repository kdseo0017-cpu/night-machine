/**
 * The thermite gun, on trial: a heavy throw without a flame, a canister that comes apart high over the crowd, and burning
 * metal that rains down slowly on one slant, clings to what it hits, and burns there for seconds. No shockwave, no crater:
 * what it does is heat. For looking only (tools/range/packs/thermite.ts): every number here is about the picture.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import { FIRE, loadBake, type Bake } from '../gl/baked';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, pose, poseFlying, poseShard, TUBE } from '../models/kit/thermite.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Strokes } from '../strokes';
import { C } from '../tiers';
import { BEAD, catches, Embers, fallen, FLUNG, flung, landing, Veils, type Fall, type V3 } from './embers';
import { SHAPE } from '../gl/sprites';
import { Melts } from './melt';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import type { Post } from './rockets';
import { Roots } from './roots';
import { Soaks } from './soaks';
import { along, type P3, type Way } from './trails';

const TAU = Math.PI * 2;
export const LOAD = 9;
/** Seconds after the shot before the loading begins again. */
const REST = 2;

/** Which way the wind blows on the map, and tiles a second near the ground. */
const WIND = { angle: -0.42, speed: 1.05 };
const wind = [Math.cos(WIND.angle) * WIND.speed, Math.sin(WIND.angle) * WIND.speed] as const;
/** Burning lumps are heavy, but they boil: the gas that streams off them holds them up. */
const LUMP: Fall = { g: 8.6, drag: 0.42 };
const COURSE = {
  flight: 0.78,
  /** Where it comes apart: height over the ground, and tiles short of the target and upwind of it. */
  high: 9, short: 3.7, upwind: 4,
  /** Seconds in which the lumps come free, and tiles over which they lie at last. */
  free: 0.5, spread: [4.7, 3.5] as const,
  /** Seconds they burn, and how long the last few of them do. */
  burns: [3.3, 5] as const, last: 5.9,
};
/**
 * Where the lumps go: a few great heaps of several each, where the crowd is thickest; middle ones and small ones, so many
 * of them on somebody. `apart` = tiles between two heaps; `size` = the least, and how much more at most.
 */
const FIELD = {
  heaps: 6, loose: 2, each: 3, apart: 1.75, heap: [0.95, 0.5],
  middle: 12, hit: 8, size: [0.55, 0.3],
  small: 10, struck: 6, bit: [0.28, 0.18],
} as const;
/** Heaves: seconds between two of the great heaps and between two of one lump; sparks; tiles a second. */
const HEAVE = { great: [0.32, 0.8], own: [0.5, 1.9], sparks: [46, 12], speed: [5.2, 7.2], lasts: 0.42 } as const;
/**
 * Runs: the iron that finds a way out of a heap. How many, tiles they go, tiles a second at first, how thick and how wide
 * they lie, and how far they swerve.
 */
const RUN = { great: 2, long: [1.3, 1.9], short: [0.5, 0.8], speed: 1.9, thick: 0.048, wide: 0.105, swerve: 7, each: 0.2 } as const;
/** Iron that a lump gives in a second, in tiles of thickness, by its size; and what it brings when it lands. */
const POUR = { flows: 0.26, lands: 0.09, radius: 0.22, drips: 0.012 };
/** Tiles in front of the gun: nothing burning falls nearer than this, nor crosses the base on its way. */
const CLEAR = { lands: 2.6, starts: 2 };
/** The one colour of its light. */
const PALE = C('#ffefd0');
/** What is left of the propellant's fire in its gas. */
const GASLIGHT = C('#e9e2d6');
const LIGHT = { falls: 1.8, clings: 0.5, heaves: 1.1 };
/**
 * Degrees: what a lump gives to the shell it clings to in a second, what the ground gives, what is lost again, and where
 * it ends: for a heavy shell, and for the others, who would burn away from 600 on.
 */
const WARMS = { clings: 330, ground: 430, cools: 60, most: 420, light: 300 };
/** Cold gas: at the mouth, and where the canister comes apart. */
const GAS: PlumeLook = { ignite: 0, burn: [0, 0.01], thin: [0.7, 2.5], fire: 0, toe: [1, 1], inner: 0, calm: { fire: 0, shift: 0 }, soot: [0.5, 0.49, 0.47], pale: [0.52, 0.51, 0.49] };

export interface Heat {
  play(sound: string, at: { x: number; y: number }, power?: number): void;
  /** From now on this one is so hot, in degrees. */
  warm(id: number, degrees: number): void;
  /** They go down where they stand. */
  strike(who: readonly { id: number; angle: number; thrown: number; heat: number }[]): void;
}

interface Gun extends Post {
  clock: number;
  since: number;
  aim: number;
  next: number;
  target: { x: number; y: number };
}
interface Round {
  gun: Post;
  way: Way;
  age: number;
  angle: number;
  seed: number;
}
interface Aim {
  x: number;
  y: number;
  size: number;
  great: boolean;
  on: Walker | undefined;
}
interface Walker {
  id: number;
  x: number;
  y: number;
  heavy: boolean;
}
interface Run {
  x: number;
  y: number;
  head: number;
  bend: number;
  long: number;
  gone: number;
  after: number;
  /** Where it has been, for the fire that keeps it hot: place, and share of its length. */
  past: [number, number, number][];
}
interface Lump {
  from: V3;
  v: V3;
  /** Tiles the burst flings it aside, before it only falls. */
  aside: readonly [number, number];
  /** Seconds since it came free (below 0 = not yet), and seconds it falls. */
  age: number;
  falls: number;
  size: number;
  seed: number;
  burns: number;
  /** Where it lies, or on whom: then `at` is counted from the middle of the body. */
  at: V3;
  on: number;
  down: boolean;
  owed: number;
  /** On which map of the ground its iron runs; and part of a great heap. */
  map: number;
  great: boolean;
  /** Seconds until it heaves again, since it last did, and which way it threw. */
  rests: number;
  heaved: number;
  way: number;
  /** How strongly. */
  force: number;
  runs: Run[];
  /** Middle of the rain it came with, and seconds since whom it clings to has left it. */
  field: { x: number; y: number };
  away: number;
  /** One of its runs goes toward the wall. */
  leads: boolean;
}
interface Burst {
  x: number;
  y: number;
  z: number;
  age: number;
  angle: number;
  seed: number;
}

export class Thermite implements Guest {
  private readonly models: RigSet;
  private readonly melts: Melts;
  private readonly soaks: Soaks;
  private readonly embers: Embers;
  private readonly beads: Embers;
  private readonly veils: Veils;
  private roots: Roots | null = null;
  private gas: Plumes | null = null;
  private readonly bakes: Bake[] = [];
  private guns: Gun[];
  private rounds: Round[] = [];
  private bursts: Burst[] = [];
  private lumps: Lump[] = [];
  private readonly hot = new Map<number, number>();
  private readonly was = new Map<number, { x: number; y: number; vx: number; vy: number }>();
  private seeds = 1;
  private heaves = 0;
  private now = 0;
  private gone = false;
  private loading = 0;
  private wide = false;
  private random = 4711;
  private readonly spot: V3 = [0, 0, 0];
  private readonly tip: V3 = [0, 0, 0];

  constructor(private readonly stage: Stage, posts: readonly Post[], private readonly harm: Heat) {
    const { quality } = stage;
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.melts = new Melts(stage.over, stage.renderer, quality, posts.length + 1, wind);
    this.soaks = new Soaks(stage.over, 150, -2);
    this.embers = new Embers(stage.scene, quality === 'light' ? 3072 : 8192, 7, wind);
    this.beads = new Embers(stage.scene, quality === 'light' ? 1024 : 3072, 7, wind, BEAD);
    this.veils = new Veils(stage.scene, 150, 5, wind, [wind[0] * 0.5, wind[1] * 0.5], LUMP);
    this.guns = posts.map((p, i) => ({ ...p, clock: LOAD - 2 - i * 2.2, since: -1, aim: 0, next: 0, target: { x: p.x, y: p.y } }));
    void this.unpack('root', FIRE).then((b) => (this.roots = b && new Roots(stage.over, 150, b, 1, WIND.angle)));
    void this.unpack('puff').then((b) => (this.gas = b && new Plumes(stage.over, b, GAS, 10, 3)));
  }

  private async unpack(name: string, layout?: typeof FIRE): Promise<Bake | null> {
    this.loading++;
    const { stage } = this;
    const bake = await loadBake(stage.renderer, name, stage.quality, () => this.gone, layout);
    this.loading--;
    if (bake && this.gone) {
      bake.dispose();
      return null;
    }
    if (bake) this.bakes.push(bake);
    return bake;
  }

  ready(): boolean {
    return this.loading === 0;
  }
  over(): boolean {
    return this.wide;
  }
  fire(): void {
    for (const [i, g] of this.guns.entries()) if (g.since < 0) g.clock = LOAD - 0.6 * i;
  }
  /** The first one is loaded in so many seconds, the others one after the other. */
  wind(seconds: number): void {
    for (const [i, g] of this.guns.entries()) Object.assign(g, { since: -1, clock: LOAD - seconds - i * 1.1 });
  }

  /** Not `Math.random`: two films must show the same rain. */
  private chance(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 2 ** 32;
  }

  // ---- what happens

  update(dt: number, _board: unknown, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    this.watch(dt, show);
    for (const g of this.guns) this.serve(g, dt, show);
    for (const r of this.rounds) {
      r.age += dt;
      if (r.age >= r.way.seconds) this.open(r, show);
    }
    this.rounds = this.rounds.filter((r) => r.age < r.way.seconds);
    for (const b of this.bursts) b.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < 4);
    for (const l of this.lumps) this.burn(l, dt, show);
    this.lumps = this.lumps.filter((l) => l.age < l.falls + l.burns + 5);
    this.stir(dt);
    this.warm(dt, show);
    this.melts.update(dt);
  }

  /** Somewhere one of the great heaps heaves; never two at once, never in step. */
  private stir(dt: number): void {
    if ((this.heaves -= dt) > 0) return;
    this.heaves = HEAVE.great[0] + (HEAVE.great[1] - HEAVE.great[0]) * this.chance();
    const ready = this.lumps.filter((l) => l.great && l.down && l.heaved > 0.9 && this.heat(l) > 0.55);
    const l = ready[Math.floor(this.chance() * ready.length)];
    if (l) this.heave(l, 1);
  }
  private heave(l: Lump, force: number): void {
    Object.assign(l, { heaved: 0, force, way: this.chance() * TAU, rests: HEAVE.own[0] + (HEAVE.own[1] - HEAVE.own[0]) * this.chance() });
  }

  /** Where everyone will be so many seconds later. */
  private soon(show: Show, seconds: number): Walker[] {
    return [...show.monsters].map(([id, m]) => {
      const w = this.was.get(id);
      return { id, heavy: m.def === 'shelled', x: m.x + (w?.vx ?? 0) * seconds, y: m.y + (w?.vy ?? 0) * seconds };
    });
  }

  /** How fast everyone walks: the rain is meant for where they will be. */
  private watch(dt: number, show: Show): void {
    for (const [id, m] of show.monsters) {
      const w = this.was.get(id);
      if (!w) {
        this.was.set(id, { x: m.x, y: m.y, vx: 0, vy: 0 });
        continue;
      }
      const k = Math.min(1, dt * 3);
      w.vx += ((m.x - w.x) / dt - w.vx) * k;
      w.vy += ((m.y - w.y) / dt - w.vy) * k;
      w.x = m.x;
      w.y = m.y;
    }
    for (const id of this.was.keys()) if (!show.monsters.has(id)) this.was.delete(id);
  }

  private serve(g: Gun, dt: number, show: Show): void {
    if (g.since >= 0) {
      g.since += dt;
      if (g.since < REST) return;
      Object.assign(g, { since: -1, clock: 0, next: (g.next + 1) % 3 });
    }
    const was = g.clock;
    g.clock += dt;
    for (const [at, sound] of [[0.4, 'block'], [3.6, 'roll'], [7, 'block']] as const) if (was < at && g.clock >= at) this.harm.play(sound, g);
    if (g.clock > LOAD - 1.4) g.target = this.choose(show, g);
    const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
    const want = g.clock > LOAD - 1.4 ? Math.max(-0.5, Math.min(0.5, Math.atan2(Math.sin(to), Math.cos(to)))) : g.aim;
    g.aim += (want - g.aim) * Math.min(1, dt * 3);
    if (g.clock >= LOAD) this.shoot(g);
  }

  /** Where the crowd will be thickest when the rain comes down; a heavy shell counts for three. */
  private choose(show: Show, from: Post): { x: number; y: number } {
    const fx = Math.cos(from.angle);
    const fy = Math.sin(from.angle);
    const all = this.soon(show, COURSE.flight + 1.5);
    let best = { x: from.x + fx * 9, y: from.y + fy * 9 };
    let most = 0;
    for (let ahead = 5.6; ahead <= 11; ahead += 0.6) for (let side = -4; side <= 4; side += 0.8) {
      const x = from.x + fx * ahead - fy * side;
      const y = from.y + fy * ahead + fx * side;
      let n = -Math.abs(side) * 0.25;
      for (const m of all) n += (m.heavy ? 3 : 1) * Math.exp(-((m.x - x) ** 2 + (m.y - y) ** 2) / 7);
      if (n > most) [most, best] = [n, { x, y }];
    }
    return best;
  }

  private stand(g: Gun): Parameters<typeof pose>[1] {
    return { x: g.x, y: WALL_H, z: g.y, yaw: -g.angle, aim: -g.aim, load: g.since >= 0 ? 0 : Math.min(1, g.clock / LOAD), since: g.since, next: g.next, gone: [0, 1, 2].filter((i) => i < g.next) };
  }

  private shoot(g: Gun): void {
    g.since = 0;
    const angle = g.angle + g.aim;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const [tx, ty] = TUBE.at;
    const reach = (k: number): V3 => {
      const out = tx + Math.cos(TUBE.lean) * k;
      return [g.x + c * out, WALL_H + ty + Math.sin(TUBE.lean) * k, g.y + s * out];
    };
    const from = reach(TUBE.mouth);
    const { x, y } = g.target;
    const to: P3 = [x - c * COURSE.short - Math.cos(WIND.angle) * COURSE.upwind, GROUND_Y + COURSE.high, y - s * COURSE.short - Math.sin(WIND.angle) * COURSE.upwind];
    this.rounds.push({ gun: g, way: { a: from, b: reach(TUBE.mouth + 5), c: [to[0] - c * 2.6, to[1] + 0.9, to[2] - s * 2.6], d: to, seconds: COURSE.flight, ease: 0.9 }, age: 0, angle, seed: this.seeds++ });
    this.harm.play('throw', g);
    // A few sparks, no flame.
    for (let i = 0; i < 5; i++) this.embers.add(this.now, ...from, c * (3 + 3 * this.chance()) + this.chance() - 0.5, 4 + 3 * this.chance(), s * (3 + 3 * this.chance()) + this.chance() - 0.5, 0.35 + 0.3 * this.chance(), 0.9, 0.02, 0.4);
  }

  /** The canister comes apart. */
  private open(r: Round, show: Show): void {
    const [bx, by, bz] = r.way.d;
    this.bursts.push({ x: bx, y: by, z: bz, age: 0, angle: r.angle, seed: r.seed });
    this.harm.play('crack', { x: bx, y: bz });
    const c = Math.cos(r.angle);
    const s = Math.sin(r.angle);
    const at = { x: bx + c * COURSE.short + Math.cos(WIND.angle) * COURSE.upwind, y: bz + s * COURSE.short + Math.sin(WIND.angle) * COURSE.upwind };
    // It tears along its seams: a few ragged sheaves out of its two ends, not a ball.
    for (let i = 0; i < 90; i++) {
      const sheaf = Math.floor(this.chance() * 7) % 4;
      const a = r.angle + (sheaf < 3 ? 0 : Math.PI) + (hash2(sheaf, r.seed, 21) - 0.5) * 2 + (this.chance() + this.chance() - 1) * 1.5;
      const v = (0.4 + 11 * this.chance() ** 2.4) * (0.5 + 0.7 * hash2(sheaf, r.seed, 22));
      const off = (this.chance() - 0.5) * 0.7;
      this.embers.add(this.now - 0.05 * this.chance(), bx + c * off, by, bz + s * off, Math.cos(a) * v + c * 2, (this.chance() - 0.45) * 7, Math.sin(a) * v + s * 2, 0.08 + 0.34 * this.chance() ** 1.6, 0.6 + 0.4 * this.chance(), 0.006 + 0.016 * this.chance() ** 2, 0);
    }
    const map = this.melts.open(at.x, at.y);
    const slant = Math.atan2(at.y - bz, at.x - bx);
    for (const to of this.share(r, show, at, slant)) {
      // Most of them at once, the last ones a moment later.
      const free = COURSE.free * this.chance() ** 2.5;
      const vy = -2.6 + 4.2 * this.chance();
      const high = by + (this.chance() - 0.5) * 1.6 - free;
      const falls = landing(high, vy, LUMP, GROUND_Y + (to.on ? 0.5 : 0.05));
      const [x, y] = this.clear(r.gun, to.x, to.y, CLEAR.lands);
      // The burst flings each to its place in the rain; from there all of them come down on one slant, though never quite.
      const from: V3 = [bx + c * free * 4, high, bz + s * free * 4];
      const [fx, fz] = this.clear(r.gun, from[0] + (x - at.x) * 0.92, from[2] + (y - at.y) * 0.92, CLEAR.starts);
      const aside = [fx - from[0], fz - from[2]] as const;
      const e = (1 - Math.exp(-LUMP.drag * falls)) / LUMP.drag;
      const v: V3 = [(x - from[0] - aside[0] * flung(falls) - wind[0] * (falls - e)) / e, vy, (y - from[2] - aside[1] * flung(falls) - wind[1] * (falls - e)) / e];
      const burns = this.chance() < 0.14 ? COURSE.last : COURSE.burns[0] + (COURSE.burns[1] - COURSE.burns[0]) * this.chance();
      this.lumps.push({ from, v, aside, age: -free, falls, size: to.size, seed: this.chance(), burns, at: [0, 0, 0], on: -1, down: false, owed: 0, map, great: to.great, rests: this.chance(), heaved: 9, way: 0, force: 0, runs: [], field: at, away: 0, leads: false });
    }
  }

  /** Nothing that burns may come down on the base, or cross it. */
  private clear(gun: Post, x: number, y: number, least: number): [number, number] {
    const short = Math.max(0, least + 0.8 * this.chance() - (x - gun.x) * Math.cos(gun.angle) - (y - gun.y) * Math.sin(gun.angle));
    return [x + Math.cos(gun.angle) * short, y + Math.sin(gun.angle) * short];
  }

  /** Which lump goes where. */
  private share(r: Round, show: Show, at: { x: number; y: number }, slant: number): Aim[] {
    const [long, wide] = COURSE.spread;
    const inside = (x: number, y: number): number => {
      const u = (x - at.x) * Math.cos(slant) + (y - at.y) * Math.sin(slant);
      const w = (y - at.y) * Math.cos(slant) - (x - at.x) * Math.sin(slant);
      return Math.hypot(u / long, w / wide);
    };
    const place = (far: number): { x: number; y: number } => {
      const a = this.chance() * TAU;
      const u = Math.cos(a) * far * long;
      const w = Math.sin(a) * far * wide;
      return { x: at.x + Math.cos(slant) * u - Math.sin(slant) * w, y: at.y + Math.sin(slant) * u + Math.cos(slant) * w };
    };
    const near = (o: { x: number; y: number }) => (p: { x: number; y: number }): number => Math.hypot(p.x - o.x, p.y - o.y);
    const under = this.soon(show, 1.5).filter((m) => inside(m.x, m.y) < 1.05 && (m.x - r.gun.x) * Math.cos(r.gun.angle) + (m.y - r.gun.y) * Math.sin(r.gun.angle) > CLEAR.lands);
    const free = new Set(under);
    const take = (from: Walker[]): Walker | undefined => {
      const heavy = from.filter((m) => m.heavy);
      const list = heavy.length > 0 ? heavy : from;
      const m = list[Math.floor(this.chance() * list.length)];
      if (m) free.delete(m);
      return m;
    };
    const size = ([least, more]: readonly [number, number]): number => least + more * this.chance();
    const aims: Aim[] = [];
    const hearts: { x: number; y: number }[] = [];
    for (let i = 0; i < FIELD.heaps; i++) {
      // Beside those who stand closest together, but never two heaps in one place.
      let best = place(0.3 + 0.6 * this.chance());
      let most = -1;
      // Some of them by chance, in the middle: the rain is one field, not two bunches.
      if (i < FIELD.loose) for (let k = 0; k < 12 && (k === 0 || hearts.some((h) => near(h)(best) < FIELD.apart * 1.3)); k++) best = place(0.65 * Math.sqrt(this.chance()));
      else for (const m of [...under, ...Array.from({ length: 6 }, () => place(Math.sqrt(this.chance())))]) {
        if (hearts.some((h) => near(h)(m) < FIELD.apart)) continue;
        const n = under.reduce((sum, o) => sum + (near(m)(o) < 1.2 ? (o.heavy ? 3 : 1) : 0), 0) + 4 * this.chance();
        if (n > most) [most, best] = [n, m];
      }
      const heart = { x: best.x + (this.chance() - 0.5) * 0.5, y: best.y + (this.chance() - 0.5) * 0.5 };
      hearts.push(heart);
      for (let k = 0; k < FIELD.each; k++) {
        const on = k === 0 ? take([...free].filter((m) => near(heart)(m) < 1.3)) : undefined;
        const a = this.chance() * TAU;
        const off = 0.16 + 0.3 * this.chance();
        aims.push({ x: on?.x ?? heart.x + Math.cos(a) * off, y: on?.y ?? heart.y + Math.sin(a) * off, size: size(FIELD.heap), great: !on, on });
      }
    }
    for (const [many, hit, sizes] of [[FIELD.middle, FIELD.hit, FIELD.size], [FIELD.small, FIELD.struck, FIELD.bit]] as const) for (let i = 0; i < many; i++) {
      const on = i < hit ? take([...free]) : undefined;
      const { x, y } = on ?? place(Math.sqrt(this.chance()));
      aims.push({ x: x + (this.chance() - 0.5) * 0.3, y: y + (this.chance() - 0.5) * 0.3, size: size(sizes), great: false, on });
    }
    return aims;
  }

  /** Where it is `t` seconds after it came free. */
  private way(out: V3, l: Lump, t: number): V3 {
    fallen(out, l.from, l.v, wind, LUMP, Math.max(0, t));
    const k = flung(Math.max(0, t));
    out[0] += l.aside[0] * k;
    out[2] += l.aside[1] * k;
    return out;
  }

  private burn(l: Lump, dt: number, show: Show): void {
    l.age += dt;
    if (l.age <= 0) return;
    const { size } = l;
    if (!l.down) {
      const [x, , z] = this.way(this.spot, l, Math.min(l.age, l.falls));
      if (l.age < l.falls) {
        // Drops tear off and follow it down, like beads on a string; on the ground each ends in a few short sparks.
        const e = Math.exp(-LUMP.drag * l.age);
        const down = l.v[1] - (LUMP.g / LUMP.drag + l.v[1]) * (1 - e);
        const rush = (1 - flung(l.age)) * FLUNG;
        for (l.owed += dt * (20 + 20 * size) * this.heat(l); l.owed >= 1; l.owed--) {
          const back = this.chance() * dt;
          const k = 0.97 - 0.3 * this.chance() ** 1.5;
          const off = 0.1 + 0.8 * this.chance() ** 3;
          const [px, py, pz] = this.way(this.tip, l, l.age - back);
          const vx = (l.v[0] * e + wind[0] * (1 - e) + l.aside[0] * rush) * k + (this.chance() - 0.5) * off;
          const vy = down * k + (this.chance() - 0.4) * off;
          const vz = (l.v[2] * e + wind[1] * (1 - e) + l.aside[1] * rush) * k + (this.chance() - 0.5) * off;
          const life = Math.min(landing(py, vy, BEAD, GROUND_Y + 0.03), 0.35 + 1.5 * this.chance());
          this.beads.add(this.now - back, px, py, pz, vx, vy, vz, life, 0.75 + 0.25 * this.chance(), 0.015 + 0.024 * this.chance() ** 2, -0.3);
          const [gx, gy, gz] = fallen(this.tip, [px, py, pz], [vx, vy, vz], wind, BEAD, life);
          if (gy < GROUND_Y + 0.1) for (let i = 0; i < 2; i++) {
            const a = this.chance() * TAU;
            const v = 1.2 + 2.6 * this.chance();
            this.embers.add(this.now - back + life, gx, gy + 0.03, gz, Math.cos(a) * v, 1 + 2 * this.chance(), Math.sin(a) * v, 0.1 + 0.18 * this.chance(), 0.8, 0.008, 0);
          }
        }
        // And its smoke joins that of the others, high over the field.
        this.melts.gust(l.map, x, z, 0.5 + 0.35 * size, l.seed + l.age, 0, dt * 2.6 * this.heat(l) * (0.4 + 0.6 * size));
        return;
      }
      this.land(l, x, z, show);
      return;
    }
    const m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    if (l.on >= 0 && !m) {
      // Whom it clung to is gone: it drops where that one stood.
      const w = this.was.get(l.on);
      if (w) Object.assign(l.at, [w.x + l.at[0], GROUND_Y + 0.05, w.y + l.at[2]]);
      l.on = -1;
    }
    const [x, y, z] = this.place(l, show);
    const k = this.heat(l);
    const since = l.age - l.falls;
    if (l.on >= 0 && Math.hypot(x - l.field.x, z - l.field.y) > COURSE.spread[1]) l.away += dt;
    l.heaved += dt;
    if ((l.rests -= dt) <= 0 && k > 0.5) this.heave(l, l.great ? 0.45 : 0.35 + 0.3 * size);
    // The iron runs out of it; fire holds what lies under it hot.
    if (l.on < 0) {
      if (l.runs.length === 0 && since > 0.12 && since < 0.2) this.part(l);
      this.run(l, k, dt);
      this.melts.pour(l.map, x, z, POUR.radius * (0.55 + 0.6 * size), l.seed, dt * POUR.flows * size * k * (1 - 0.85 * smoothstep(0.6, 2, since)), 1.04, 0);
      this.melts.pour(l.map, x, z, 0.2 + 0.42 * size, l.seed + 3, 0, 0, dt * 7 * k * (0.75 + 0.5 * Math.exp(-l.heaved * 5) * l.force));
    } else if (k > 0.3) this.melts.pour(l.map, x + (this.chance() - 0.5) * 0.5, z + (this.chance() - 0.5) * 0.5, 0.09, this.chance(), POUR.drips * size * (this.chance() < dt * 7 ? 1 : 0), 1, 0);
    // It simmers low, and now and then throws up a fan of long sparks.
    for (l.owed += dt * 16 * size * k; l.owed >= 1; l.owed--) this.spit(x, y, z, 0.75, dt);
    if (k < 0.5 && since < l.burns + 2.4 && this.chance() < dt * 2.2 * size) for (let i = 0; i < 3; i++) this.spit(x, y, z, 0.6, dt);
    if (l.heaved < HEAVE.lasts) {
      const fresh = 1 - l.heaved / HEAVE.lasts;
      const n = (HEAVE.sparks[1] + HEAVE.sparks[0] * (l.great ? size : 0.5 * size) * l.force) * 2.2 * fresh * (dt / HEAVE.lasts);
      const light = this.stage.quality === 'light' ? 0.45 : 1;
      for (let i = Math.floor(n * light + this.chance()); i > 0; i--) {
        // To one side more than to the others: it is never a flower.
        const a = l.way + (this.chance() + this.chance() - 1) * (this.chance() < 0.75 ? 1 : 3);
        const up = 0.3 + 0.95 * this.chance();
        const v = (HEAVE.speed[0] + HEAVE.speed[1] * this.chance() ** 1.3) * (0.62 + 0.42 * l.force);
        const life = 0.35 + 0.65 * this.chance();
        const [vx, vy, vz] = [Math.cos(a) * Math.cos(up) * v, Math.sin(up) * v * 1.1, Math.sin(a) * Math.cos(up) * v];
        this.embers.add(this.now - this.chance() * dt, x, y + 0.08, z, vx, vy, vz, life, 0.85 + 0.15 * this.chance(), 0.008 + 0.012 * this.chance() ** 3, 2 + 0.6 * this.chance());
      }
      this.melts.gust(l.map, x + Math.cos(l.way) * 0.3 * l.heaved, z + Math.sin(l.way) * 0.3 * l.heaved, 0.42 + 0.5 * size, l.seed + l.heaved, dt * 7 * fresh * l.force * size, 0);
    }
  }

  /** Its iron finds ways out: most of them toward a neighbour, so that the runs meet. */
  private part(l: Lump): void {
    const [x, , z] = l.at;
    const near = this.lumps.filter((o) => o !== l && o.map === l.map && o.down && o.on < 0).map((o) => ({ far: Math.hypot(o.at[0] - x, o.at[2] - z), way: Math.atan2(o.at[2] - z, o.at[0] - x) })).filter((o) => o.far > 0.8 && o.far < 3.4).sort((p, q) => p.far - q.far);
    const many = l.great ? RUN.great : this.chance() < 0.75 ? 1 : 0;
    const [least, more] = l.great ? RUN.long : RUN.short;
    // Two or three of the great ones find the way toward the wall, past the feet of those who press there.
    const home = this.guns.map((g) => ({ g, far: Math.hypot(g.x - x, g.y - z) })).sort((p, q) => p.far - q.far)[0];
    if (home && l.great && this.lumps.filter((o) => o.map === l.map && o.leads).length < 3 && home.far < 8) {
      l.leads = true;
      l.runs.push({ x, y: z, head: Math.atan2(home.g.y - z, home.g.x - x) + (this.chance() - 0.5) * 0.7, bend: 0, long: Math.min(home.far - 2.2, 2.6 + 1.2 * this.chance()), gone: 0, after: 0.05, past: [] });
    }
    for (let i = 0; i < many; i++) {
      const to = this.chance() < 0.65 ? near[Math.floor(this.chance() * Math.min(4, near.length))] : undefined;
      const head = (to?.way ?? this.chance() * TAU) + (this.chance() - 0.5) * 0.9;
      l.runs.push({ x, y: z, head, bend: 0, long: least + more * this.chance(), gone: 0, after: 0.1 + 0.7 * this.chance(), past: [] });
    }
  }
  private run(l: Lump, k: number, dt: number): void {
    for (const r of l.runs) {
      if ((r.after -= dt) > 0) continue;
      const u = r.gone / r.long;
      if (u < 1) {
        // It feels its way: quick at first, slower as it cools, never straight.
        const step = RUN.speed * (0.12 + 0.88 * (1 - u) ** 1.2) * dt;
        r.bend += ((this.chance() - 0.5) * 2 * RUN.swerve - r.bend) * Math.min(1, dt * 9);
        r.head += r.bend * step;
        r.x += Math.cos(r.head) * step;
        r.y += Math.sin(r.head) * step;
        r.gone += step;
        const wide = RUN.wide * (1.25 - 0.6 * u) * (0.75 + 0.5 * this.chance());
        this.melts.pour(l.map, r.x, r.y, wide, this.chance(), ((RUN.thick * step) / wide) * (0.8 + 0.6 * this.chance()), 1.04 - 0.3 * u, 0);
        const last = r.past[r.past.length - 1];
        if (!last || Math.hypot(last[0] - r.x, last[1] - r.y) > RUN.each) r.past.push([r.x, r.y, u]);
      }
      // What feeds it from the heap keeps it hot, less and less the further out.
      for (const [x, y, far] of r.past) this.melts.pour(l.map, x, y, 0.2, far, dt * 0.02 * k, dt * 0.02 * k, dt * 4.5 * k * (1 - far) ** 0.8);
    }
  }

  /** One spark off a lump that lies and boils. */
  private spit(x: number, y: number, z: number, force: number, dt: number, onX = 0, onZ = 0): void {
    const a = this.chance() * TAU;
    const up = 0.25 + 1.15 * this.chance();
    const v = (2.2 + 7.2 * this.chance() ** 1.6) * force;
    this.embers.add(this.now - this.chance() * dt, x, y + 0.06, z, Math.cos(a) * Math.cos(up) * v + wind[0] * 0.4 + onX, Math.sin(up) * v * 1.15, Math.sin(a) * Math.cos(up) * v + wind[1] * 0.4 + onZ, 0.2 + 0.8 * this.chance() ** 1.6, 0.72 + 0.28 * this.chance(), 0.005 + 0.011 * this.chance() ** 3, 0.98 * this.chance());
  }

  private land(l: Lump, x: number, z: number, show: Show): void {
    l.down = true;
    l.owed = 0;
    let near = 0.66;
    for (const [id, m] of show.monsters) {
      const d = Math.hypot(m.x - x, m.y - z) / (m.def === 'shelled' ? 1.45 : 1);
      if (d < near) [near, l.on] = [d, id];
    }
    let m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    if (m && m.def !== 'shelled') {
      // A small one goes down at once, under the lump.
      this.stage.spared.add(l.on);
      this.harm.strike([{ id: l.on, angle: Math.atan2(l.v[2], l.v[0]), thrown: 0, heat: 0.1 }]);
      l.on = -1;
      m = undefined;
    }
    if (m) {
      const k = Math.min(1, 0.24 / Math.max(0.01, Math.hypot(x - m.x, z - m.y)));
      l.at = [(x - m.x) * k, GROUND_Y + (m.def === 'shelled' ? 0.62 : 0.46), (z - m.y) * k];
    } else l.at = [x, GROUND_Y + 0.05, z];
    const [px, py, pz] = this.place(l, show);
    if (l.on < 0) this.melts.pour(l.map, px, pz, POUR.radius * (0.6 + 0.7 * l.size), l.seed + 7, POUR.lands * (0.4 + 0.6 * l.size), 1.05, 1);
    this.melts.gust(l.map, px, pz, 0.4 + 0.3 * l.size, l.seed, 0.5 * l.size, 0);
    const n = Math.round(20 * l.size);
    // It splashes on, the way it came.
    for (let i = 0; i < n; i++) this.spit(px, py, pz, 0.7 + 0.8 * this.chance(), 0.16, l.v[0] * 0.75, l.v[2] * 0.75);
    this.harm.play('hiss', { x: px, y: pz }, 0.35 + 0.4 * l.size);
  }

  private place(l: Lump, show: Show): V3 {
    if (!l.down) return this.way([0, 0, 0], l, l.age);
    const m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    return m ? [m.x + l.at[0], l.at[1], m.y + l.at[2]] : [l.at[0], l.at[1], l.at[2]];
  }

  /** 0-1: how fiercely it burns. It ends as iron that cools. */
  private heat(l: Lump): number {
    if (l.age < l.falls) return smoothstep(0, 0.16, l.age - catches(l.seed));
    const u = (l.age - l.falls) / l.burns;
    return 1 - smoothstep(0.78, 1.1, u);
  }

  private warm(dt: number, show: Show): void {
    const give = new Map<number, number>();
    const pools: Lump[] = [];
    for (const l of this.lumps) if (l.down) {
      if (l.on >= 0) give.set(l.on, (give.get(l.on) ?? 0) + WARMS.clings * this.heat(l) * (0.6 + 0.5 * l.size));
      else if (this.heat(l) > 0.3) pools.push(l);
    }
    for (const [id, m] of show.monsters) for (const l of pools) if (Math.hypot(m.x - l.at[0], m.y - l.at[2]) < 0.45 + 0.55 * l.size) give.set(id, Math.max(give.get(id) ?? 0, WARMS.ground * this.heat(l)));
    for (const [id, k] of give) this.hot.set(id, Math.min(show.monsters.get(id)?.def === 'shelled' ? WARMS.most : WARMS.light, (this.hot.get(id) ?? 0) + k * dt));
    for (const [id, t] of this.hot) {
      const left = give.has(id) ? t : t - WARMS.cools * dt;
      if (left <= 0 || !show.monsters.has(id)) this.hot.delete(id);
      else {
        this.hot.set(id, left);
        this.stage.spared.add(id);
        this.harm.warm(id, left);
      }
    }
  }

  // ---- the picture

  /** Each boils in its own time: never all of them at once. */
  private beat(l: Lump, calm: boolean): number {
    const t = this.now * 5.5 + l.seed * 100;
    const n = hash2(Math.floor(t), Math.floor(l.seed * 1e6), 5) * (1 - (t % 1)) + hash2(Math.floor(t) + 1, Math.floor(l.seed * 1e6), 5) * (t % 1);
    return 1 + (n - 0.5) * (calm ? 0.1 : 0.34);
  }

  light(rig: LightRig, calm: boolean): void {
    const dim = calm ? 0.6 : 1;
    // No flame at the mouth; but the gas is hot enough to be seen by night, for a moment.
    for (const [i, g] of this.guns.entries()) if (g.since >= 0 && g.since < 1.1) {
      const out = TUBE.at[0] + Math.cos(TUBE.lean) * (TUBE.mouth + 0.1);
      rig.flash(g.x + Math.cos(g.angle + g.aim) * out, WALL_H + 1.7, g.y + Math.sin(g.angle + g.aim) * out, 6, GASLIGHT, 34 * Math.exp(-g.since * 6.5) * dim, 810 + i);
    }
    // The crack: small, sharp, and over at once.
    for (const [i, b] of this.bursts.entries()) if (b.age < 0.16) rig.flash(b.x, b.y, b.z, 12, PALE, 44 * (1 - b.age / 0.16) ** 2 * dim, 820 + i);
    // Smoke and bodies are lit by a few lamps, each for its neighbourhood; the ground by the iron itself (melt.ts).
    const groups = new Map<string, { x: number; y: number; z: number; k: number }>();
    for (const l of this.lumps) {
      if (l.age <= 0) continue;
      const k = this.heat(l) * l.size;
      if (k < 0.05) continue;
      const [x, y, z] = l.down && l.on >= 0 ? this.lies(l) : this.at(l);
      const key = l.down ? `${Math.round(x / 3.2)}:${Math.round(z / 3.2)}` : 'rain';
      const g = groups.get(key) ?? { x: 0, y: 0, z: 0, k: 0 };
      g.x += x * k;
      g.y += y * k;
      g.z += z * k;
      g.k += k;
      groups.set(key, g);
    }
    let i = 0;
    for (const [key, g] of [...groups].sort((p, q) => q[1].k - p[1].k).slice(0, 8)) {
      const high = Math.max(0.9, g.y / g.k + 0.7);
      rig.flash(g.x / g.k, high, g.z / g.k, key === 'rain' ? 10 : 4.6, PALE, (key === 'rain' ? 0.08 : 0.1) * Math.min(g.k, 9) ** 0.8 * dim, 830 + i++);
    }
  }

  /** Where it is while it falls or lies on the ground. */
  private at(l: Lump): V3 {
    return l.down ? l.at : this.way([0, 0, 0], l, l.age);
  }
  /** On whom it clings, as last seen. */
  private lies(l: Lump): V3 {
    const w = this.was.get(l.on);
    return w ? [w.x + l.at[0], l.at[1], w.y + l.at[2]] : l.at;
  }

  draw(s: Strokes, { calm, rig }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const { models, soaks, veils } = this;
    models.begin();
    for (const g of this.guns) pose(models, this.stand(g));
    s.from(false);
    for (const r of this.rounds) {
      const [x, y, z] = along(r.way, r.age, this.spot);
      const [bx, by, bz] = along(r.way, r.age + 0.02, this.tip);
      const flat = Math.hypot(bx - x, bz - z);
      // It tumbles a little: it is a can, not a shell.
      poseFlying(models, { x, y, z, yaw: -Math.atan2(bz - z, bx - x), roll: Math.atan2(by - y, flat) + 0.5 * Math.sin(r.age * 7), scale: 1.15 * (1 + 0.06 * Math.max(0, y - 1.5)) });
    }
    for (const b of this.bursts) {
      this.shards(b);
      this.crack(s, b, calm);
    }
    models.end();

    soaks.begin();
    veils.begin();
    this.roots?.begin();
    for (const l of this.lumps) this.lump(s, l, calm);
    this.wade();
    veils.end();
    this.embers.show(this.now);
    this.beads.show(this.now);
    let any = this.melts.light();
    any = soaks.end() || any;
    any = (this.roots?.end() ?? false) || any;
    any = this.puffs(rig, calm) || any;
    this.wide = any;
  }

  /** Whoever walks through the iron glows from the feet up. */
  private wade(): void {
    const stuck = new Set(this.lumps.filter((l) => l.down).map((l) => l.on));
    for (const [id, t] of this.hot) {
      const w = this.was.get(id);
      if (w && !stuck.has(id) && t > 40) this.soaks.put({ x: w.x, y: GROUND_Y + 0.05, z: w.y, far: 0.3 + 0.2 * smoothstep(40, 380, t), heat: 0.2 + 0.32 * smoothstep(40, 380, t), cooled: 0, seed: (id * 0.618) % 1, spot: 0 });
    }
  }

  /** A short hard spark that announces the rain, and a thin ring of smoke that tears at once. */
  private crack(s: Strokes, b: Burst, calm: boolean): void {
    const h = (i: number, k: number): number => hash2(i, b.seed, k);
    const flash = Math.max(0, 1 - b.age / 0.13) ** 1.5 * (calm ? 0.5 : 1);
    if (flash > 0) {
      s.streak(b.x - 0.6, b.y, b.z, b.x + 0.6, b.y, b.z, 0, 6 * flash, 5.5 * flash, 4.4 * flash, SHAPE.disc);
      for (let i = 0; i < 7; i++) {
        const a = b.angle + (i + 0.8 * (h(i, 31) - 0.5)) * (TAU / 7);
        const far = (0.8 + 1.9 * h(i, 32) ** 2) * (0.6 + 0.4 * smoothstep(0, 0.05, b.age));
        s.streak(b.x, b.y, b.z, b.x + Math.cos(a) * far, b.y, b.z + Math.sin(a) * far, 0.075, 4.4 * flash, 3.9 * flash, 2.9 * flash);
      }
    }
    const fade = smoothstep(0.02, 0.08, b.age) * (1 - smoothstep(0.16, 0.62, b.age));
    if (fade <= 0) return;
    const out = 0.35 + 1.5 * (1 - Math.exp(-b.age * 6));
    for (let i = 0; i < 64; i++) {
      // Whole at first; then one piece after the other is gone.
      const k = fade * (1 - smoothstep(0.05, 0.28, b.age - 0.35 * h(i >> 2, 34))) * (0.4 + 0.6 * h(i, 35)) * 0.09;
      if (k < 0.005) continue;
      const a = ((i + h(i, 36)) / 64) * TAU;
      const r = out * (1 + 0.2 * (h(i, 33) - 0.5) + 0.14 * Math.sin(a * 3 + b.seed));
      const [x, y, z] = [b.x + Math.cos(a) * r + wind[0] * b.age, b.y - 0.1, b.z + Math.sin(a) * r + wind[1] * b.age];
      // A disc is as wide as its line is long.
      const wide = 0.14 + 0.14 * h(i, 37) + 0.3 * b.age;
      s.streak(x - wide, y, z, x + wide, y, z, 0, k, 0.96 * k, 0.88 * k, SHAPE.disc);
    }
  }

  private shards(b: Burst): void {
    for (let i = 0; i < 7; i++) {
      const h = (k: number): number => hash2(i, b.seed, k);
      const a = b.angle + (h(1) - 0.5) * 4.4;
      const v = 2 + 4.5 * h(2);
      const [x, y, z] = fallen([0, 0, 0], [b.x, b.y, b.z], [Math.cos(a) * v, -1 + 4 * h(3), Math.sin(a) * v], wind, { g: 9, drag: 0.6 }, b.age);
      if (y < GROUND_Y + 0.05) continue;
      poseShard(this.models, { x, y, z, yaw: h(4) * TAU + b.age * 9 * (h(5) - 0.5), roll: b.age * 14 * (h(6) - 0.5), pitch: b.age * 11 * (h(7) - 0.5), scale: 0.8 + 0.4 * h(8) });
    }
  }

  private lump(s: Strokes, l: Lump, calm: boolean): void {
    if (l.age <= 0) return;
    const { size } = l;
    this.veils.put({ from: l.from, v: l.v, aside: l.aside, age: l.age, falls: l.falls, size: 0.7 + 0.4 * size, seed: l.seed });
    const [x, y, z] = l.on >= 0 ? this.lies(l) : this.at(l);
    const burning = this.heat(l) * this.beat(l, calm);
    if (!l.down) {
      if (burning < 0.02) return;
      const high = y - GROUND_Y;
      this.shine(l, x, z, 0.35 + high, LIGHT.falls * size * burning);
      // The head, and the light it drags: hard and thin, no halo.
      const t = [-0.012, 0, 0.026, 0.1].map((k) => this.way([0, 0, 0], l, l.age - k));
      const near = (0.86 + 0.42 * size) * (1 + 0.035 * high);
      s.streak(...(t[2] as V3), ...(t[0] as V3), 0.115 * near, 4.4 * burning, 3.3 * burning, 1.9 * burning, SHAPE.disc);
      s.streak(...(t[3] as V3), ...(t[1] as V3), 0.08 * near, 2.6 * burning, 1.8 * burning, 0.9 * burning);
      return;
    }
    const since = l.age - l.falls;
    const u = since / l.burns;
    const lit = burning * smoothstep(0, 0.06, since) * (1 + 0.55 * Math.exp(-since * 5) * (calm ? 0 : 1));
    const clings = l.on >= 0;
    const heaves = Math.exp(-l.heaved * 7) * l.force * (calm ? 0.3 : 1);
    if (clings) {
      this.shine(l, x, z, 0.75, LIGHT.clings * size * lit);
      // The heat creeps out from where it sits, plate by plate, and goes back when it is out.
      // Once it has walked out of the field it dulls, but for the spot under the lump.
      const dull = Math.max(smoothstep(0, 2.4, l.away), 0.7 * smoothstep(3.2, 6, since));
      this.soaks.put({ x, y, z, far: 0.25 + 0.6 * smoothstep(0, 3.4, since) * (0.65 + 0.35 * Math.min(1, size)), heat: 1.1 * smoothstep(0, 0.5, since) * (1 - 0.6 * dull), cooled: smoothstep(0.85, 1.75, u), seed: l.seed, spot: this.heat(l) * smoothstep(0, 0.3, since) });
    }
    if (heaves > 0.03) this.shine(l, x, z, 0.7, LIGHT.heaves * size * heaves);
    const smoke = smoothstep(0, 0.35, since) * (1 - smoothstep(0.85, 1.25, u));
    this.roots?.put({ x, y: y + 0.04, z, size: (clings ? 0.46 : 0.5) * (0.42 + 0.6 * size) * (1 + 0.35 * heaves), t: this.now * (0.92 + 0.16 * hash2(Math.floor(l.seed * 1e5), 1)) * 1.25 + l.seed * 50, mirrored: l.seed > 0.5, heat: burning * (0.72 + 0.4 * heaves), smoke: 0.8 * smoke });
  }

  private shine(l: Lump, x: number, z: number, high: number, k: number): void {
    this.melts.lamp(l.map, x, z, high, PALE.r * k, PALE.g * k, PALE.b * k);
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  private puffs(rig: LightRig, calm: boolean): boolean {
    if (!this.gas) return false;
    const { gas, put } = this;
    gas.begin();
    for (const [i, g] of this.guns.entries()) {
      if (g.since < 0) continue;
      const angle = g.angle + g.aim;
      const out = TUBE.at[0] + Math.cos(TUBE.lean) * TUBE.mouth;
      Object.assign(put, { x: g.x + Math.cos(angle) * out + wind[0] * 0.5 * g.since, y: WALL_H + 0.7, z: g.y + Math.sin(angle) * out + wind[1] * 0.5 * g.since, outside: false, scale: 0.3 + 0.16 * smoothstep(0, 0.4, g.since), turn: angle, mirrored: i % 2 === 1, t: 0.34 + g.since * 1.1, fade: 0.72 * smoothstep(0, 0.07, g.since), own: -1, calm });
      gas.put(put);
    }
    for (const [i, b] of this.bursts.entries()) {
      Object.assign(put, { x: b.x + wind[0] * 0.8 * b.age, y: b.y - 0.5, z: b.z + wind[1] * 0.8 * b.age, outside: true, scale: 0.4, turn: b.angle, mirrored: b.seed % 2 === 0, t: 0.1 + b.age * 1.1, fade: 0.8 * smoothstep(0.1, 0.3, b.age), own: rig.place(820 + i), calm });
      gas.put(put);
    }
    return gas.end();
  }

  dispose(): void {
    this.gone = true;
    this.models.removeFromParent();
    this.models.dispose();
    this.melts.dispose();
    this.soaks.dispose();
    this.embers.dispose();
    this.beads.dispose();
    this.stage.spared.clear();
    this.veils.dispose();
    this.roots?.dispose();
    this.gas?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
