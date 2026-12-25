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
import { catches, Embers, fallen, FLUNG, flung, landing, Veils, type Fall, type V3 } from './embers';
import { SHAPE } from '../gl/sprites';
import { Lamps, SHADE } from './lamps';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import type { Post } from './rockets';
import { Roots } from './roots';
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
  lumps: 40,
  /** Seconds in which the lumps come free, and tiles over which they lie at last. */
  free: 0.5, spread: [4.5, 3.3] as const,
  /** Seconds they burn. */
  burns: [5.6, 7.6] as const,
};
/** Tiles in front of the gun: nothing burning falls nearer than this, nor crosses the base on its way. */
const CLEAR = { lands: 2.6, starts: 2 };
/** The one colour of its light. */
const PALE = C('#ffefd0');
/** What is left of the propellant's fire in its gas. */
const GASLIGHT = C('#e9e2d6');
const LIGHT = { lump: 1.7, lies: 0.8, near: 2.6, far: 6.2 };
/**
 * Degrees: what a lump gives to the shell it clings to in a second, what the ground gives, what is lost again, and where
 * it ends: for a heavy shell, and for the others, who would burn away from 600 on.
 */
const WARMS = { clings: 330, ground: 430, cools: 26, most: 840, light: 430 };
/** Cold gas: at the mouth, and where the canister comes apart. */
const GAS: PlumeLook = { ignite: 0, burn: [0, 0.01], thin: [0.7, 2.5], fire: 0, toe: [1, 1], inner: 0, calm: { fire: 0, shift: 0 }, soot: [0.5, 0.49, 0.47], pale: [0.52, 0.51, 0.49] };

export interface Heat {
  play(sound: string, at: { x: number; y: number }, power?: number): void;
  /** From now on this one is so hot, in degrees. */
  warm(id: number, degrees: number): void;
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
  private readonly lamps: Lamps;
  private readonly embers: Embers;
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
    this.lamps = new Lamps(stage.over, 150, -3, SHADE[quality], PALE);
    this.embers = new Embers(stage.scene, quality === 'light' ? 3072 : 8192, 7, wind);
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
    this.warm(dt, show);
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

  /** Where the most heavy shells stand in the crowd. */
  private choose(show: Show, from: Post): { x: number; y: number } {
    const fx = Math.cos(from.angle);
    const fy = Math.sin(from.angle);
    let best = { x: from.x + fx * 9, y: from.y + fy * 9 };
    let most = 0;
    for (let ahead = 7; ahead <= 11.8; ahead += 0.8) for (let side = -4; side <= 4; side += 1) {
      const x = from.x + fx * ahead - fy * side;
      const y = from.y + fy * ahead + fx * side;
      let n = -Math.abs(side) * 0.25;
      for (const m of show.monsters.values()) if ((m.x - x) ** 2 + (m.y - y) ** 2 < 9) n += m.def === 'shelled' ? 3 : 1;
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
    this.stage.jolt.hit(0.11, -c, -s);
    this.harm.play('throw', g);
    // Two or three sparks, no flame.
    for (let i = 0; i < 3; i++) this.embers.add(this.now, ...from, c * (3 + 3 * this.chance()) + this.chance() - 0.5, 4 + 3 * this.chance(), s * (3 + 3 * this.chance()) + this.chance() - 0.5, 0.35 + 0.3 * this.chance(), 0.9, 0.02, 0.4);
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
    // Whoever will stand under it; the heavy shells first.
    const under = [...show.monsters].map(([id, m]) => ({ id, m, w: this.was.get(id) })).filter(({ m }) => Math.hypot((m.x - at.x) / COURSE.spread[0], (m.y - at.y) / COURSE.spread[1]) < 1.05);
    under.sort((p, q) => Number(q.m.def === 'shelled') - Number(p.m.def === 'shelled') || p.id - q.id);
    const slant = Math.atan2(at.y - bz, at.x - bx);
    const taken: [number, number][] = [];
    for (let i = 0; i < COURSE.lumps; i++) {
      // Even over the place, but on no pattern.
      const a = this.chance() * TAU;
      const far = Math.sqrt((i + this.chance()) / COURSE.lumps);
      // Most of them at once, the last ones a moment later.
      const free = COURSE.free * this.chance() ** 2.5;
      let off: [number, number] = [0, 0];
      let room = -1;
      for (let k = 0; k < 5; k++) {
        const b = a + (k ? this.chance() * TAU : 0);
        const u = Math.cos(b) * far * COURSE.spread[0];
        const w = Math.sin(b) * far * COURSE.spread[1];
        const o: [number, number] = [Math.cos(slant) * u - Math.sin(slant) * w, Math.sin(slant) * u + Math.cos(slant) * w];
        const alone = Math.min(9, ...taken.map((q) => Math.hypot(q[0] - o[0], q[1] - o[1])));
        if (alone > room) [room, off] = [alone, o];
      }
      const vy = -2.6 + 4.2 * this.chance();
      const high = by + (this.chance() - 0.5) * 1.6 - free;
      const big = this.chance();
      const size = 0.55 + 0.75 * big * big * big + 0.25 * this.chance();
      const victim = i % 5 < 3 ? under[Math.floor(i * 0.6)] : undefined;
      const falls = landing(high, vy, LUMP, GROUND_Y + (victim ? 0.5 : 0.05));
      if (victim) {
        off[0] = victim.m.x + (victim.w?.vx ?? 0) * (falls + free) + (this.chance() - 0.5) * 0.4 - at.x;
        off[1] = victim.m.y + (victim.w?.vy ?? 0) * (falls + free) + (this.chance() - 0.5) * 0.4 - at.y;
      }
      taken.push(off);
      // Nothing that burns may come down on the base, or cross it.
      const ahead = (x: number, y: number): number => (x - r.gun.x) * Math.cos(r.gun.angle) + (y - r.gun.y) * Math.sin(r.gun.angle);
      const clear = (x: number, y: number, least: number): [number, number] => {
        const short = Math.max(0, least + 0.8 * this.chance() - ahead(x, y));
        return [x + Math.cos(r.gun.angle) * short, y + Math.sin(r.gun.angle) * short];
      };
      const to = clear(at.x + off[0], at.y + off[1], CLEAR.lands);
      // The burst flings each to its place in the rain; from there all of them come down on one slant, though never quite.
      const from: V3 = [bx + c * free * 4, high, bz + s * free * 4];
      const [fx, fz] = clear(from[0] + off[0] * 0.74, from[2] + off[1] * 0.74, CLEAR.starts);
      const aside = [fx - from[0], fz - from[2]] as const;
      const e = (1 - Math.exp(-LUMP.drag * falls)) / LUMP.drag;
      const v: V3 = [(to[0] - from[0] - aside[0] * flung(falls) - wind[0] * (falls - e)) / e, vy, (to[1] - from[2] - aside[1] * flung(falls) - wind[1] * (falls - e)) / e];
      this.lumps.push({ from, v, aside, age: -free, falls, size, seed: this.chance(), burns: COURSE.burns[0] + (COURSE.burns[1] - COURSE.burns[0]) * this.chance(), at: [0, 0, 0], on: -1, down: false, owed: 0 });
    }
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
        // Drops tear off and fall behind: the tail is made of beads, most of them close to the way it came.
        const e = Math.exp(-LUMP.drag * l.age);
        const down = l.v[1] - (LUMP.g / LUMP.drag + l.v[1]) * (1 - e);
        const rush = (1 - flung(l.age)) * FLUNG;
        for (l.owed += dt * 70 * size * this.heat(l); l.owed >= 1; l.owed--) {
          const back = this.chance() * dt;
          const k = 0.98 - 0.6 * this.chance() ** 1.5;
          const off = 0.22 + 0.9 * this.chance() ** 3;
          const [px, py, pz] = this.way(this.tip, l, l.age - back);
          this.embers.add(this.now - back, px, py, pz, (l.v[0] * e + wind[0] * (1 - e) + l.aside[0] * rush) * k + (this.chance() - 0.5) * off, down * k + (this.chance() - 0.4) * off, (l.v[2] * e + wind[1] * (1 - e) + l.aside[1] * rush) * k + (this.chance() - 0.5) * off, 0.1 + 0.6 * this.chance() ** 1.8, 0.55 + 0.45 * this.chance(), 0.007 + 0.016 * this.chance() ** 2, -0.3);
        }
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
    // It hisses up when it lands, and later in fits and starts.
    const fit = hash2(Math.floor(this.now * 4 + l.seed * 50), Math.floor(l.seed * 1e6), 9);
    const hiss = 0.25 + 1.5 * fit * fit + 3 * Math.exp(-(l.age - l.falls) * 2.2);
    for (l.owed += dt * 58 * size * hiss * k * k; l.owed >= 1; l.owed--) this.spit(x, y, z, 0.8 + 0.25 * hiss, dt);
  }

  /** One spark off a lump that lies and boils. */
  private spit(x: number, y: number, z: number, force: number, dt: number, onX = 0, onZ = 0): void {
    const a = this.chance() * TAU;
    const up = 0.25 + 1.15 * this.chance();
    const v = (2.2 + 7.2 * this.chance() ** 1.6) * force;
    this.embers.add(this.now - this.chance() * dt, x, y + 0.06, z, Math.cos(a) * Math.cos(up) * v + wind[0] * 0.4 + onX, Math.sin(up) * v * 1.15, Math.sin(a) * Math.cos(up) * v + wind[1] * 0.4 + onZ, 0.2 + 0.8 * this.chance() ** 1.6, 0.72 + 0.28 * this.chance(), 0.005 + 0.011 * this.chance() ** 3, this.chance());
  }

  private land(l: Lump, x: number, z: number, show: Show): void {
    l.down = true;
    l.owed = 0;
    let near = 0.66;
    for (const [id, m] of show.monsters) {
      const d = Math.hypot(m.x - x, m.y - z) / (m.def === 'shelled' ? 1.45 : 1);
      if (d < near) [near, l.on] = [d, id];
    }
    const m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    if (m) {
      const k = Math.min(1, 0.24 / Math.max(0.01, Math.hypot(x - m.x, z - m.y)));
      l.at = [(x - m.x) * k, GROUND_Y + (m.def === 'shelled' ? 0.62 : 0.46), (z - m.y) * k];
    } else l.at = [x, GROUND_Y + 0.05, z];
    const [px, py, pz] = this.place(l, show);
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
    return (1 - 0.35 * smoothstep(0.15, 0.75, u)) * (1 - smoothstep(0.72, 1.12, u));
  }

  private warm(dt: number, show: Show): void {
    const give = new Map<number, number>();
    const pools: Lump[] = [];
    for (const l of this.lumps) if (l.down) {
      if (l.on >= 0) give.set(l.on, (give.get(l.on) ?? 0) + WARMS.clings * this.heat(l) * (0.6 + 0.5 * l.size));
      else if (this.heat(l) > 0.3) pools.push(l);
    }
    for (const [id, m] of show.monsters) for (const l of pools) if (Math.abs(m.x - l.at[0]) < 0.7 && Math.abs(m.y - l.at[2]) < 0.7) give.set(id, Math.max(give.get(id) ?? 0, WARMS.ground * this.heat(l)));
    for (const [id, k] of give) this.hot.set(id, Math.min(show.monsters.get(id)?.def === 'shelled' ? WARMS.most : WARMS.light, (this.hot.get(id) ?? 0) + k * dt));
    for (const [id, t] of this.hot) {
      const left = give.has(id) ? t : t - WARMS.cools * dt;
      if (left <= 0 || !show.monsters.has(id)) this.hot.delete(id);
      else {
        this.hot.set(id, left);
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
      const out = TUBE.at[0] + Math.cos(TUBE.lean) * (TUBE.mouth + 0.5);
      rig.flash(g.x + Math.cos(g.angle + g.aim) * out, WALL_H + 2.3, g.y + Math.sin(g.angle + g.aim) * out, 3.2, GASLIGHT, 2.6 * Math.exp(-g.since * 2.6) * dim, 810 + i);
    }
    // The crack: small, sharp, and over at once.
    for (const [i, b] of this.bursts.entries()) if (b.age < 0.16) rig.flash(b.x, b.y, b.z, 12, PALE, 44 * (1 - b.age / 0.16) ** 2 * dim, 820 + i);
    // Smoke and bodies are lit by a few lamps, each for its neighbourhood; one of them throws the shadows of the crowd.
    const groups = new Map<string, { x: number; y: number; z: number; k: number }>();
    const rain = { x: 0, y: 0, z: 0, k: 0 };
    for (const l of this.lumps) {
      if (l.age <= 0) continue;
      const k = this.heat(l) * l.size;
      if (k < 0.05) continue;
      const [x, y, z] = l.down && l.on >= 0 ? this.lies(l) : this.at(l);
      const key = l.down ? `${Math.round(x / 3.2)}:${Math.round(z / 3.2)}` : 'rain';
      const g = groups.get(key) ?? { x: 0, y: 0, z: 0, k: 0 };
      for (const to of l.down ? [g] : [g, rain]) {
        to.x += x * k;
        to.y += y * k;
        to.z += z * k;
        to.k += k;
      }
      groups.set(key, g);
    }
    let i = 0;
    for (const [key, g] of [...groups].sort((p, q) => q[1].k - p[1].k).slice(0, 8)) {
      const high = Math.max(0.9, g.y / g.k + 0.7);
      rig.flash(g.x / g.k, high, g.z / g.k, key === 'rain' ? 10 : 4.6, PALE, (key === 'rain' ? 0.08 : 0.1) * Math.min(g.k, 9) ** 0.8 * dim, 830 + i++);
    }
    if (rain.k > 0.5) rig.blast(rain.x / rain.k, Math.max(1.6, rain.y / rain.k + 0.4), rain.z / rain.k, 13, PALE, 0.2 * rain.k ** 0.8 * dim);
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
    const { models, lamps, veils } = this;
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
    for (const b of this.bursts) this.shards(b);
    models.end();

    lamps.begin();
    veils.begin();
    this.roots?.begin();
    for (const l of this.lumps) this.lump(s, l, calm);
    veils.end();
    this.embers.show(this.now);
    let any = lamps.end();
    any = (this.roots?.end() ?? false) || any;
    any = this.puffs(rig, calm) || any;
    this.wide = any;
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
      this.lamps.put({ x, y, z, k: LIGHT.lump * size * burning * (1 - 0.62 * smoothstep(1.5, 7, high)), reach: Math.min(LIGHT.far, LIGHT.near + high * 0.55), pool: 0, heat: 0, seed: l.seed, soaked: 0 });
      // The head, and the light it drags: hard and thin, no halo.
      const t = [-0.012, 0, 0.026, 0.1].map((k) => this.way([0, 0, 0], l, l.age - k));
      const near = (0.62 + 0.48 * size) * (1 + 0.035 * high);
      s.streak(...(t[2] as V3), ...(t[0] as V3), 0.115 * near, 4.4 * burning, 2.8 * burning, 1.25 * burning, SHAPE.disc);
      s.streak(...(t[3] as V3), ...(t[1] as V3), 0.08 * near, 2.6 * burning, 1.55 * burning, 0.6 * burning);
      return;
    }
    const since = l.age - l.falls;
    const u = since / l.burns;
    const lit = burning * smoothstep(0, 0.06, since) * (1 + 0.55 * Math.exp(-since * 5) * (calm ? 0 : 1));
    const clings = l.on >= 0;
    const cooling = u < 0.72 ? 1 - 0.12 * u : Math.max(0, 0.914 - (u - 0.72) * 1.35);
    this.lamps.put({
      x, y: clings ? y + 0.12 : GROUND_Y + 0.26, z, k: LIGHT.lies * size * lit, reach: LIGHT.near * (0.75 + 0.3 * size),
      pool: (clings ? 0.1 : 0.17) * (0.7 + 0.5 * size) * (clings ? 1 : 0.45 + 0.55 * smoothstep(0, 0.7, since)), heat: cooling, seed: l.seed, soaked: clings ? 0.12 + 0.5 * smoothstep(0, 3, since) * (1 - 0.5 * smoothstep(2.5, 6, since)) : 0,
    });
    const smoke = smoothstep(0, 0.35, since) * (1 - smoothstep(0.85, 1.25, u));
    this.roots?.put({ x, y: y + 0.04, z, size: (clings ? 0.44 : 0.56) * (0.62 + 0.42 * size), t: this.now * (0.92 + 0.16 * hash2(Math.floor(l.seed * 1e5), 1)) * 1.25 + l.seed * 50, mirrored: l.seed > 0.5, heat: burning, smoke: 0.92 * smoke });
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
      Object.assign(put, { x: b.x + wind[0] * 0.8 * b.age, y: b.y - 0.5, z: b.z + wind[1] * 0.8 * b.age, outside: true, scale: 0.4, turn: b.angle, mirrored: b.seed % 2 === 0, t: 0.1 + b.age * 1.1, fade: 0.8, own: rig.place(820 + i), calm });
      gas.put(put);
    }
    return gas.end();
  }

  dispose(): void {
    this.gone = true;
    this.models.removeFromParent();
    this.models.dispose();
    this.lamps.dispose();
    this.embers.dispose();
    this.veils.dispose();
    this.roots?.dispose();
    this.gas?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
