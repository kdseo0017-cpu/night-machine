/**
 * The multiple rocket launcher, on trial: its loading, its salvo, the fire that its shield throws out to both sides, the
 * rockets on their way and where they strike. For looking only (tools/range/packs/fire.ts):
 * every number here is about the picture. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import { DUST as DUST_ALONE, loadBake } from '../gl/baked';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, HATCH, LONG, pose, poseRim, poseRocket, SEATS } from '../models/kit/rockets.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { FLASH, type Tier } from '../tiers';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import { Rings } from './ring';
import { Scars } from './scars';
import { Spikes } from './spikes';
import { along, Trails, type P3, type Way } from './trails';

const TAU = Math.PI * 2;
const ROCKETS = 12;
const EACH = 1;
const APART = 0.2;
const SALVO = ROCKETS * APART;

/** What a weapon on trial does to those around it. */
export interface Harm {
  strike(who: readonly { id: number; angle: number; thrown: number; heat: number }[]): void;
  shove(from: { x: number; y: number }, reach: number, far: number, seconds: number): void;
  play(sound: string, at: { x: number; y: number }, power?: number): void;
}
export interface Post {
  x: number;
  y: number;
  angle: number;
}

/** Which tube fires when: to and fro across the bundle. */
const ORDER = [8, 5, 10, 7, 1, 11, 6, 9, 4, 3, 0, 2] as const;
/** The last so many come down almost together, deepest in the crowd: the peak of the salvo. */
const PEAK = 3;
const COURSE = {
  /** Seconds in which the bundle rises before the first shot, and from the last shot until it sinks. */
  before: 1.05, after: 3.2, rises: 1, sinks: 1.3,
  /** Over 1 = a rocket starts slowly; the share of its way on which its motor burns. */
  ease: 1.4, burns: 0.8,
  /** Tiles: how far its way reaches out along the tube, and how it comes down: back toward the launcher, and up. */
  out: 3.6, back: 2, high: 2.2, trail: { wide: 0.34, life: 0.95, thick: 0.6 },
  /** Seconds on the way: the last ones, and the others from, to. */
  late: [1.1, 0.98, 0.86], flight: [0.78, 1.02],
  /** Half the field, along the aim and across it, and where the last three strike in it. */
  field: [3.7, 8.6], deep: [[2.2, -3.9], [-2.6, -0.2], [2.6, 3.7]],
} as const;
const GOLDEN = 2.39996;
/** Where rocket i strikes, from the middle of the field: tiles along the aim and across it. An uneven oval, neighbours in time far apart. */
function strikes(i: number, seed: number): readonly [number, number] {
  const late = i - (ROCKETS - PEAK);
  if (late >= 0) return COURSE.deep[late as 0 | 1 | 2];
  const a = i * GOLDEN + seed;
  const r = 0.58 + 0.42 * hash2(i, seed, 3);
  return [Math.cos(a) * r * COURSE.field[0], Math.sin(a) * r * COURSE.field[1]];
}
/** The fire and smoke of the launch, thrown aside by the shield; it may lie on the top of the wall (`over`, tiles), never on the rooms. Its lamp stands over the launcher. */
const JETS = { bake: 'shield', over: -0.8, scale: 1, lamp: { ahead: 0.2, up: 2.7, reach: 9.5, k: 20 } };
/** Seconds a rim glows after its shot, and those of the flame at its mouth. */
const RIM = 0.45;
const TONGUE = 0.1;

const EXHAUST: PlumeLook = { carried: 0.6, ignite: 0, burn: [2.75, 3.3], thin: [2.7, 4.9], fire: 0.26, toe: [3, 1.5], inner: 0.5, calm: { fire: 0.4, shift: 0.1 }, soot: [0.085, 0.079, 0.071], pale: [0.31, 0.25, 0.185] };
/**
 * Each strikes like the great fire of the thermobaric gun, less than half as wide, but at a slant: `slant`, `slantb` and
 * `slantc` are three computations of it, in which the fire goes ahead and aside in uneven tongues. Seconds here are those of the bake; its smoke thins in real seconds (`STRIKES.clears`), so `thin` never comes.
 */
const STRIKE: PlumeLook = { ignite: 0.9, burn: [1.1, 3], thin: [50, 60], fire: 0.36, toe: [15, 46], even: [0.8, 2.2], inner: 0.13, calm: { fire: 0.17, shift: 0.14 }, soot: [0.05, 0.045, 0.041], pale: [0.17, 0.125, 0.085], shift: -0.1, late: { from: 1.9, to: 3.4, ember: 0.12, grey: 1.3 } };
const STRIKES = { bakes: ['slant', 'slantb', 'slantc'], scale: [0.29, 0.37], peak: 1.2, pace: 1.3, rush: 0.4, clears: [0.9, 5.1], kill: 2.3, shove: 3.6, atNight: 3.6, askew: 0.45 } as const;
/** Tiles a second: what the smoke drifts with once it hangs, and the second from which it does. */
const WIND = { x: 0.5, y: -0.22, from: 0.7 } as const;
const drift = (age: number): number => { const t = Math.max(0, age - WIND.from); return (t * t) / (t + 0.8); };
/** How far the bake has come `age` seconds after the blow; no two run alike. */
const elapsed = (age: number, seed: number): number => STRIKES.pace * (0.88 + 0.28 * hash2(seed, 4, 21)) * (age + STRIKES.rush * (1 - Math.exp(-age / STRIKES.rush)));
/** One front of dust, torn off the ground by the last ones and driven against the base: seconds after their blow, how fast its bake runs, when it is there, and how hard it pushes. */
const DUST: PlumeLook = { ignite: 1.4, burn: [9, 10], thin: [2.8, 5], fire: 0, toe: [1, 1], inner: 0, calm: { fire: 0, shift: 0 }, soot: [0.1, 0.09, 0.08], pale: [0.5, 0.33, 0.2] };
const FRONT = { after: 0.05, pace: 0.85, there: 0.75, wall: 10, atNight: 1.2, push: 0.2, reach: 15, seconds: 0.8 };
/** The light of the whole field: so many full fires make all of it; seconds in which it grows and sinks. It never follows a single blow. */
const FIELD = { fires: 3, grows: 0.5, sinks: 0.6, k: 190, reach: 23, dazzle: 0.13 };
/** The soft light of one blow: low, so that the smoke beside it is lit from the side and from below. */
const OWN = { up: 1.3, reach: 10, k: 38, seconds: 1.5 };
/** The searchlights of the base go over the field when the last one has struck: seconds after the first shot, how long, how far they swing (tiles) and how strong they are. */
const SWEEP = { from: 4.2, lasts: 6.5, wide: 6.5, k: 1.75 } as const;
/** What stays: embers in the craters and scraps that burn on, going out one by one; thin smoke that drifts away from the base. */
const LEFT = { embers: 6, scraps: 2, from: 1.2, ember: [2.5, 9], scrap: [2, 6.5], puffs: 3, puff: [1.8, 9], light: { up: 0.7, reach: 5.5, k: 5 } } as const;
/** The earth that each blow throws out along the ground. */
const EARTH = { jets: 9, spikes: [5, 8] as const, stand: 0.32, seconds: 1.1, far: 3.4, color: [0.2, 0.148, 0.1] as [number, number, number] };
const CRATER = { size: [1.5, 2.1], from: 24, gone: 32 } as const;

const CLODS: Burst = { out: [2, 7.5], up: [3, 8.5], size: [0.06, 0.26], life: 2.4, hot: 0, glow: 0, color: [0.075, 0.06, 0.047], tone: [0.6, 1.5], from: 0.4 };
const HOT = new THREE.Color('#ffc98a');
const SMOKE: [number, number, number] = [0.24, 0.225, 0.2];

interface Flight {
  /** Its place in the salvo. */
  shot: number;
  gun: number;
  age: number;
  seed: number;
  way: Way;
  size: number;
  long: number;
  struck: boolean;
}
interface Strike {
  /** Which way the rocket flew. */
  turn: number;
  /** How great, 1 = as most of them. */
  great: number;
  gun: number;
  x: number;
  y: number;
  age: number;
  seed: number;
}
interface Launcher extends Post {
  /** Seconds since the loading began, or, while it fires, since the first shot. */
  clock: number;
  state: 'load' | 'ready' | 'fire';
  shot: number;
  target: { x: number; y: number };
  up: number;
  aim: number;
  /** Seconds since the first shot of the last salvo; its fire and smoke go on while the next rockets come in. */
  blown: number;
  seed: number;
  /** How brightly the ground burns where they strike: one slow glow instead of twelve flashes. */
  glow: number;
  struck: { x: number; y: number; n: number };
  /** Its front of dust: where it began, seconds since then, and how many tiles away the wall is. */
  front: { x: number; y: number; age: number; away: number };
}

/** The middle of the thickest crowd in front of a gun, between `near` and `far` tiles ahead of it. */
export function thickest(show: Show, from: Post, near: number, far: number, reach: number): { x: number; y: number } {
  const fx = Math.cos(from.angle);
  const fy = Math.sin(from.angle);
  let best = { x: from.x + fx * (near + 1), y: from.y + fy * (near + 1) };
  let most = 0;
  for (let ahead = near; ahead <= far; ahead += 0.75) {
    for (let side = -3; side <= 3; side += 1.5) {
      const x = from.x + fx * ahead - fy * side;
      const y = from.y + fy * ahead + fx * side;
      let n = 0;
      for (const m of show.monsters.values()) if ((m.x - x) ** 2 + (m.y - y) ** 2 < reach * reach) n++;
      const worth = n - Math.abs(side) * 0.4;
      if (worth > most) {
        most = worth;
        best = { x, y };
      }
    }
  }
  return best;
}

export class Rockets implements Guest {
  private readonly models: RigSet;
  private readonly trails: Trails;
  private readonly strikes: (Plumes | null)[] = STRIKES.bakes.map(() => null);
  private dust: Plumes | null = null;
  private readonly scars: Scars;
  private readonly rings: Rings;
  private readonly spikes: Spikes;
  private exhaust: Plumes | null = null;
  private guns: Launcher[] = [];
  private flights: Flight[] = [];
  private fallen: Strike[] = [];
  private seeds = 1;
  private now = 0;
  private gone = false;
  private loading = 0;
  private wide = false;
  private readonly most: number;
  private readonly spot: [number, number, number] = [0, 0, 0];
  private readonly tip: [number, number, number] = [0, 0, 0];

  constructor(private readonly stage: Stage, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.trails = new Trails(stage.scene, 64, 5);
    this.rings = new Rings(stage.over);
    this.spikes = new Spikes(stage.over, 2.5);
    this.scars = new Scars(stage.scene);
    this.most = stage.quality === 'light' ? 18 : 48;
    // They do not all fire at the same moment: one salvo follows the other.
    this.guns = posts.map((p, i) => ({ ...p, clock: ROCKETS * EACH - 2 - i * 3.1, state: 'load', shot: 0, target: { x: p.x, y: p.y }, up: 0, aim: 0, blown: 1000, seed: i * 7 + 1, glow: 0, struck: { x: 0, y: 0, n: 0 }, front: { x: 0, y: 0, age: 1000, away: 1 } }));
    for (const [i, name] of STRIKES.bakes.entries()) void this.unpack(name, STRIKE, this.most, 2).then((p) => (this.strikes[i] = p));
    void this.unpack('dustfront', DUST, 4, 1).then((p) => (this.dust = p));
    void this.unpack(JETS.bake, EXHAUST, 4, 1.5).then((p) => (this.exhaust = p));
  }

  private async unpack(name: string, look: PlumeLook, room: number, order: number): Promise<Plumes | null> {
    this.loading++;
    const { stage } = this;
    const bake = await loadBake(stage.renderer, name, stage.quality, () => this.gone, ...(look.fire > 0 ? [] : [DUST_ALONE]));
    this.loading--;
    if (!bake) return null;
    if (this.gone) {
      bake.dispose();
      return null;
    }
    this.bakes.push(bake);
    return new Plumes(stage.over, bake, look, room, order);
  }
  private readonly bakes: { dispose(): void }[] = [];

  ready(): boolean {
    return this.loading === 0;
  }
  over(): boolean {
    return this.wide;
  }

  fire(): void {
    for (const [i, g] of this.guns.entries()) if (g.state !== 'fire') Object.assign(g, { state: 'ready', clock: -0.55 * i });
  }

  /** The first one is loaded in so many seconds, the others one after the other. */
  wind(seconds: number): void {
    for (const [i, g] of this.guns.entries()) Object.assign(g, { state: 'load', up: 0, clock: ROCKETS * EACH - seconds - i * 0.55 });
  }

  // ---- what happens

  update(dt: number, _board: unknown, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    for (const [i, g] of this.guns.entries()) {
      this.turn(g, i, dt, show);
      // How much burns now, followed slowly: the field swells and sinks, and no single blow shows in it.
      let burning = 0;
      for (const b of this.fallen) if (b.gun === i && b.age < 3) burning += this.strikes[0]?.light(STRIKE.ignite + elapsed(b.age, b.seed)) ?? 0;
      const to = Math.min(1, burning / FIELD.fires);
      g.glow += (to - g.glow) * (1 - Math.exp(-dt / (to > g.glow ? FIELD.grows : FIELD.sinks)));
      const { front } = g;
      const was = front.age;
      front.age += dt;
      // One push for all twelve, when their wave is there.
      if (was < FRONT.there && front.age >= FRONT.there) this.stage.jolt.hit(FRONT.push, g.x - front.x, g.y - front.y);
    }
    for (const f of this.flights) {
      f.age += dt;
      if (!f.struck && f.age >= f.way.seconds) this.land(f, show);
    }
    this.flights = this.flights.filter((f) => f.age < f.way.seconds + COURSE.trail.life * 3.2);
    for (const s of this.fallen) s.age += dt;
    this.fallen = this.fallen.filter((s) => s.age < CRATER.gone);
    if (this.fallen.length > 60) this.fallen.splice(0, this.fallen.length - 60);
  }

  private turn(g: Launcher, i: number, dt: number, show: Show): void {
    const was = g.clock;
    g.clock += dt;
    g.blown += dt;
    if (g.state === 'load') {
      g.up = Math.max(0, g.up - dt / COURSE.sinks);
      g.aim *= Math.exp(-2.5 * dt);
      if (g.clock > 0 && Math.floor(g.clock / EACH) > Math.floor(Math.max(0, was) / EACH)) this.harm.play('seat', g);
      if (g.clock >= ROCKETS * EACH) Object.assign(g, { state: 'ready', clock: 0 });
      return;
    }
    if (g.state === 'ready') {
      if (g.clock <= 0) return;
      if (was <= 0) this.harm.play('hoist', g);
      g.up = Math.min(1, g.up + dt / COURSE.rises);
      g.target = thickest(show, g, 8.5, 10.5, 4.4);
      g.aim = this.aimAt(g, dt);
      if (g.clock < COURSE.before) return;
      Object.assign(g, { state: 'fire', clock: 0, shot: 0, blown: 0, struck: { x: g.target.x, y: g.target.y, n: 0 } });
      this.stage.jolt.hit(0.1, -Math.cos(g.angle), -Math.sin(g.angle));
      this.harm.play('salvo', g);
    }
    if (g.state === 'fire') {
      g.aim = this.aimAt(g, dt);
      while (g.shot < ROCKETS && g.clock >= g.shot * APART) this.launch(g, i, g.shot++);
      if (g.clock > SALVO + COURSE.after) Object.assign(g, { state: 'load', clock: 0 });
    }
  }

  /** Which way the launcher is turned against its place on the wall. */
  private aimAt(g: Launcher, dt: number): number {
    const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
    const want = Math.max(-0.3, Math.min(0.3, Math.atan2(Math.sin(to), Math.cos(to))));
    return g.aim + (want - g.aim) * Math.min(1, dt * 6);
  }

  private launch(g: Launcher, gun: number, i: number): void {
    const seed = this.seeds++;
    const seat = ORDER[i] as number;
    const { way, from } = this.seat(g, seat);
    const aim = g.angle + g.aim;
    const [ahead, across] = strikes(i, g.seed);
    const c = Math.cos(aim);
    const s = Math.sin(aim);
    const x = g.target.x + c * ahead - s * across;
    const y = g.target.y + s * ahead + c * across;
    const land: P3 = [x, GROUND_Y + 0.1, y];
    const flat = Math.hypot(x - from[0], y - from[2]) || 1;
    const bx = (from[0] - x) / flat;
    const by = (from[2] - y) / flat;
    const curve: Way = {
      a: from, b: [from[0] + way.x * COURSE.out, from[1] + way.y * COURSE.out, from[2] + way.z * COURSE.out],
      c: [x + bx * COURSE.back, land[1] + COURSE.high, y + by * COURSE.back], d: land,
      seconds: i >= ROCKETS - PEAK ? (COURSE.late[(i - ROCKETS + PEAK) as 0 | 1 | 2]) : COURSE.flight[0] + (COURSE.flight[1] - COURSE.flight[0]) * hash2(i, seed, 5), ease: COURSE.ease,
    };
    const { size, long } = SEATS[seat] as (typeof SEATS)[number];
    this.flights.push({ shot: i, gun, age: 0, seed: seed % 97, way: curve, size, long, struck: false });
    this.harm.play('launch', g, 0.8 + 0.4 * hash2(i, seed, 6));
  }

  /** Where a rocket lies now and which way it points. */
  private seat(g: Launcher, i: number): { from: P3; way: { x: number; y: number; z: number } } {
    const s = SEATS[i] as (typeof SEATS)[number];
    this.models.begin();
    const rig = pose(this.models, this.stand(g));
    rig.spot(this.spot, s.part, ...s.at);
    rig.spot(this.tip, s.part, s.at[0] + s.way[0], s.at[1] + s.way[1], s.at[2] + s.way[2]);
    const [x, y, z] = this.spot;
    return { from: [x, y, z], way: { x: this.tip[0] - x, y: this.tip[1] - y, z: this.tip[2] - z } };
  }
  private stand(g: Launcher): Parameters<typeof pose>[1] {
    const kick = g.state === 'fire' ? Math.exp(-((g.clock % APART) / 0.06)) * (g.clock < SALVO ? 1 : 0) : 0;
    const shake = kick * 0.012 * Math.sin(this.now * 90);
    return { x: g.x + shake, y: WALL_H, z: g.y - shake, yaw: -g.angle, aim: -g.aim, up: g.up, kick };
  }

  private course(f: Flight, x: number, y: number): number {
    const g = this.guns[f.gun];
    return g ? Math.atan2(y - g.y, x - g.x) : 0;
  }

  private land(f: Flight, show: Show): void {
    f.struck = true;
    const [x, , y] = f.way.d;
    const late = f.shot >= ROCKETS - PEAK;
    this.fallen.push({ x, y, age: 0, seed: f.seed, gun: f.gun, great: late ? STRIKES.peak : 1, turn: this.course(f, x, y) + (hash2(f.seed, 2, 17) - 0.5) * 2 * STRIKES.askew });
    const g = this.guns[f.gun];
    if (g) {
      const { struck } = g;
      if (f.shot === ROCKETS - 1) g.front = { x, y, age: -FRONT.after, away: (x - g.x) * Math.cos(g.angle) + (y - g.y) * Math.sin(g.angle) - 1 };
      struck.n++;
      struck.x += (x - struck.x) / (struck.n + 1);
      struck.y += (y - struck.y) / (struck.n + 1);
    }
    const hit: Parameters<Harm['strike']>[0][number][] = [];
    for (const [id, m] of show.monsters) {
      const far = Math.hypot(m.x - x, m.y - y);
      if (far < STRIKES.kill) hit.push({ id, angle: Math.atan2(m.y - y, m.x - x), thrown: 1 - 0.5 * (far / STRIKES.kill), heat: 0 });
    }
    this.harm.strike(hit);
    this.harm.shove({ x, y }, STRIKES.shove * (late ? 1.7 : 1), late ? 1.8 : 1, late ? 1.2 : 0.5);
    this.harm.play('crump', { x, y }, 0.8 + 0.3 * hash2(f.seed, 1, 8));
    this.stage.jolt.hit(f.shot === 0 ? 0.09 : 0.035, x - (g?.x ?? x), y - (g?.y ?? y));
  }

  // ---- the picture

  /** 0-1: how strongly the fire behind a launcher shines. One glow that swells, holds and dies; it never flickers. */
  private static blaze(t: number): number {
    if (t > SALVO + 1) return 0;
    return smoothstep(0, 0.28, t) * (1 - smoothstep(SALVO - 0.05, SALVO + 0.75, t)) * (0.95 + 0.05 * Math.sin(t * 5));
  }

  adapt(tier: Tier): void {
    // By night the smoke must be read by far less light than by day or in the grey of the dark era.
    this.black = 1 - Math.min(1, tier.hemiSky.b / 0.35);
    // The eye is dazzled for a moment, only by the last ones.
    for (const { front } of this.guns) if (front.age > 0 && front.age < 0.5) tier.exposure *= 1 - (FIELD.dazzle * smoothstep(0, 0.08, front.age) * (1 - smoothstep(0.12, 0.45, front.age))) / this.guns.length;
  }

  sweep(x: number, y: number): { x: number; y: number; k: number } | null {
    for (const g of this.guns) {
      const t = g.blown - SWEEP.from;
      if (t <= 0 || t >= SWEEP.lasts) continue;
      const c = Math.cos(g.angle);
      const n = Math.sin(g.angle);
      // Each swings over its own half and beyond the middle.
      const side = (y - g.y) * c - (x - g.x) * n < 0 ? -1 : 1;
      const u = side * SWEEP.wide * Math.cos((t / SWEEP.lasts) * Math.PI * 1.1 + 0.2);
      return { x: g.struck.x - n * u, y: g.struck.y + c * u, k: 1 + (SWEEP.k - 1) * smoothstep(0, 0.8, t) * (1 - smoothstep(SWEEP.lasts - 1, SWEEP.lasts, t)) };
    }
    return null;
  }

  light(rig: LightRig, calm: boolean): void {
    const { lamp } = JETS;
    const dim = calm ? 0.35 : 1;
    for (const [i, g] of this.guns.entries()) {
      const k = Rockets.blaze(g.blown) * dim * (this.guns.length > 1 ? 0.6 : 1);
      if (k > 0.002) {
        const x = g.x + Math.cos(g.angle) * lamp.ahead;
        const y = g.y + Math.sin(g.angle) * lamp.ahead;
        rig.blast(x, lamp.up, y, lamp.reach, FLASH.blast, lamp.k * k);
        rig.flash(x, lamp.up, y, lamp.reach * 0.8, FLASH.blast, lamp.k * 0.3 * k, 700 + i);
      }
      // Where they strike: one light for all of them.
      if (g.glow > 0.01) {
        const all = g.glow * dim;
        // High over the smoke: a lamp inside it would show as a white spot.
        rig.flash(g.struck.x, 7, g.struck.y, FIELD.reach, FLASH.blast, FIELD.k * 0.4 * all, 720 + i);
        // The one lamp that throws shadows goes over from the launcher to them as its own fire dies.
        rig.blast(g.struck.x, 13, g.struck.y, FIELD.reach, FLASH.blast, FIELD.k * all * (1 - 0.7 * Rockets.blaze(g.blown)));
      }
    }
    // Each has a soft light of its own, that reaches the smoke of its neighbours.
    for (const b of this.fallen) if (b.age < OWN.seconds) rig.flash(b.x, OWN.up, b.y, OWN.reach, FLASH.blast, OWN.k * b.great * smoothstep(0, 0.12, b.age) * (1 - b.age / OWN.seconds) ** 1.3 * dim);
    // What still burns there lights the craters from the side and the thin smoke from below.
    for (const [i, b] of this.fallen.entries()) {
      const { light, from, scrap } = LEFT;
      const lasts = scrap[1] * (0.8 + 0.4 * hash2(i, b.seed, 91));
      if (b.age < from || b.age > lasts) continue;
      const a = hash2(0, b.seed, 72) * TAU;
      rig.flash(b.x + Math.cos(a) * 1.5, light.up, b.y + Math.sin(a) * 1.5, light.reach, FLASH.blast, light.k * smoothstep(from, from + 1.2, b.age) * (1 - smoothstep(lasts * 0.55, lasts, b.age)) * (0.92 + 0.08 * Math.sin(b.age * 5 + i * 2)) * dim, 740 + i);
    }
    for (const f of this.flights) {
      const u = f.age / f.way.seconds;
      if (u > COURSE.burns || f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      // Its light sits in the flame, a little behind it: else the fins shine more than the fire does.
      const [bx, by, bz] = along(f.way, Math.max(0, f.age - 0.05), this.tip);
      const back = 0.7 / (Math.hypot(x - bx, y - by, z - bz) || 1);
      rig.flash(x + (bx - x) * back, y + (by - y) * back, z + (bz - z) * back, 2.8, HOT, 2.4 * dim);
    }
  }

  draw(s: Strokes, { sun, calm, rig }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const { models } = this;
    models.begin();
    for (const g of this.guns) {
      const body = pose(models, this.stand(g));
      for (const [i, seat] of SEATS.entries()) {
        const share = this.filled(g, i);
        const fired = g.blown - ORDER.indexOf(i as 0) * APART;
        const hot = fired > 0 && fired < RIM ? (1 - fired / RIM) ** 1.6 : 0;
        if (share <= 0 && hot <= 0) continue;
        body.spot(this.spot, seat.part, ...seat.at);
        body.spot(this.tip, seat.part, seat.at[0] + seat.way[0], seat.at[1] + seat.way[1], seat.at[2] + seat.way[2]);
        const [x, y, z] = this.spot;
        const dx = this.tip[0] - x;
        const dy = this.tip[1] - y;
        const dz = this.tip[2] - z;
        // It comes up through the hatch behind the bundle, nose first, and lies down as it slides into its tube.
        if (share >= 1) this.rocket(x, y, z, dx, dy, dz, seat.size, seat.long);
        else if (share > 0) {
          // Shorter while it is still half in the hatch: there is less room there than a rocket is long.
          const long = seat.long * (0.62 + 0.38 * share);
          const out = LONG * long * seat.size * (1 - share);
          const rise = HATCH * Math.max(0, 1 - 2.6 * share);
          const c = Math.cos(rise);
          const n = Math.sin(rise);
          this.rocket(x - dx * out * c, y - out * n, z - dz * out * c, dx * c, n, dz * c, seat.size, long);
        }
        if (hot <= 0) continue;
        const far = seat.mouth[0] - seat.at[0];
        poseRim(models, { x: x + dx * far, y: y + dy * far, z: z + dz * far, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale: 1, heat: hot * (calm ? 0.5 : 1) });
        if (fired > TONGUE) continue;
        // The flame that follows the rocket out of its tube: cream at the mouth, then gold.
        const k = (1 - fired / TONGUE) * (calm ? 0.4 : 1);
        const [a, b] = [far + 0.05, far + 0.7 + 2.3 * Math.min(1, fired / 0.06)];
        s.streak(x + dx * a, y + dy * a, z + dz * a, x + dx * b, y + dy * b, z + dz * b, 0.4, 3.4 * k, 1.6 * k, 0.42 * k);
        s.streak(x + dx * a, y + dy * a, z + dz * a, x + dx * (a + (b - a) * 0.55), y + dy * (a + (b - a) * 0.55), z + dz * (a + (b - a) * 0.55), 0.2, 4.4 * k, 3.4 * k, 1.9 * k);
      }
    }
    // At both ends of the shield the fire comes out from behind the bundle, one steady stream.
    s.from(false);
    for (const g of this.guns) {
      const k = Rockets.blaze(g.blown) * (calm ? 0.4 : 1);
      if (k < 0.02) continue;
      for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
        const u = (g.blown * 5.5 + i / 9) % 1;
        // Along the wall only, and out over it: never back over the rooms.
        const ahead = 0.5 + 0.35 * u;
        const aside = side * (0.8 + 1.5 * u);
        const c = Math.cos(g.angle);
        const n = Math.sin(g.angle);
        const f = k * (1 - u) ** 1.2 * smoothstep(0, 0.12, u);
        s.fire(g.x + c * ahead - n * aside, WALL_H + 0.45 + 0.25 * u, g.y + n * ahead + c * aside, 0.32 + 0.5 * u, 3.4 * f, 1.75 * f, 0.55 * f, 0.6 * f, u * 2 + i * 2.4, i);
      }
    }
    this.trails.begin();
    for (const f of this.flights) {
      this.trails.put({ way: f.way, age: f.age, seed: f.seed / 97, burns: COURSE.burns, ...COURSE.trail });
      if (f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      const [bx, by, bz] = along(f.way, f.age + 0.02, this.tip);
      const long = Math.hypot(bx - x, by - y, bz - z) || 1;
      const [dx, dy, dz] = f.age < 0.02 ? [f.way.b[0] - f.way.a[0], f.way.b[1] - f.way.a[1], f.way.b[2] - f.way.a[2]].map((v) => v / COURSE.out) as [number, number, number] : [(bx - x) / long, (by - y) / long, (bz - z) / long];
      // The higher, the nearer to the eye.
      const near = f.size * (1 + 0.06 * Math.max(0, y - 1.5));
      this.rocket(x, y, z, dx, dy, dz, near, f.long);
      const u = f.age / f.way.seconds;
      if (u >= COURSE.burns) continue;
      const beat = 0.9 + 0.1 * Math.sin(this.now * 60 + f.seed);
      const dim = calm ? 0.5 : 1;
      // Seen from behind or from the front, the flame is a round light and no stroke.
      const flat = dim * (1 - smoothstep(0.78, 0.95, Math.abs(dy * 0.985 + dz * 0.174)));
      if (flat > 0.02) s.streak(x, y, z, x - dx * 1.05 * beat, y - dy * 1.05 * beat, z - dz * 1.05 * beat, 0.3 * near, 4.6 * flat, 2.4 * flat, 0.75 * flat);
      s.disc(x - dx * 0.12, y - dy * 0.12, z - dz * 0.12, 0.42 * near, 3.6 * dim, 2.3 * dim, 1.1 * dim);
    }
    this.trails.end();
    models.end();
    this.ground(s);
    this.dust?.brighten(1 + FRONT.atNight * this.black);
    for (const p of this.strikes) p?.brighten(1 + STRIKES.atNight * this.black);
    this.clouds(calm, rig);
  }

  /** 0-1: how far rocket i is in its place. */
  private filled(g: Launcher, i: number): number {
    if (g.state === 'ready') return 1;
    if (g.state === 'fire') {
      return ORDER.indexOf(i as 0) >= g.shot ? 1 : 0;
    }
    const t = g.clock / EACH - i;
    if (t <= 0) return 0;
    const k = Math.min(1, t / 0.72);
    return k * k * (3 - 2 * k);
  }

  private rocket(x: number, y: number, z: number, dx: number, dy: number, dz: number, scale: number, long: number): void {
    poseRocket(this.models, { x, y, z, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale, long });
  }

  private ground(s: Strokes): void {
    s.from(true);
    this.scars.begin();
    for (const b of this.fallen) {
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const size = CRATER.size[0] + (CRATER.size[1] - CRATER.size[0]) * h(3, 1);
      this.scars.put(b.x, b.y, size, size * (0.82 + 0.18 * h(4, 1)), h(5, 1) * TAU, 0.94 * smoothstep(0.03, 0.2, b.age) * (1 - smoothstep(CRATER.from, CRATER.gone, b.age)), -1, h(6, 1));
      for (let i = 0; i < 20; i++) s.fragment(b.x, GROUND_Y, b.y, GROUND_Y, b.seed, i, b.age, CLODS);
      if (b.age < 0.7) for (let i = 0; i < 5; i++) s.spark(b.x, 0, b.y, h(i, 11) * TAU, 4 + 5 * h(i, 12), 3 + 4 * h(i, 13), b.age, 0.35 + 0.35 * h(i, 14), GROUND_Y, 0.05, 3, 1.5, 0.4);
      const u = b.age / EARTH.seconds;
      if (u < 1) for (let i = 0; i < EARTH.jets; i++) {
        // Low jets of earth, unevenly long: fast at first, then they stand and sink.
        const a = ((i + 0.8 * h(i, 31)) / EARTH.jets) * TAU;
        const far = 0.5 + EARTH.far * (0.55 + 0.45 * h(i, 32)) * (1 - Math.exp(-3.4 * u));
        for (let n = 0; n < 2; n++) s.smoke(b.x + Math.cos(a) * far * (1 - 0.33 * n), GROUND_Y + 0.3 + (0.5 + 0.7 * h(i, 33)) * Math.sin(Math.PI * Math.min(1, u * 1.2)) * 0.7, b.y + Math.sin(a) * far * (1 - 0.33 * n), 0.5 + 1.1 * Math.sqrt(u) + 0.3 * h(i, 34), EARTH.color, 0.8 + 0.5 * h(i, 35), 0.72 * smoothstep(0, 0.06, u) * (1 - u) ** 1.4, a + n + u, i * 5 + n + b.seed, 0.4);
      }
    }
    this.scars.end();
    this.left(s);
  }

  /** Jets of dark earth through the fire: most of them ahead and aside, as the rocket came; they stand for a moment and fall apart. */
  private thrown(): boolean {
    const { spikes } = this;
    spikes.begin();
    for (const b of this.fallen) {
      if (b.age > EARTH.stand) continue;
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const many = EARTH.spikes[0] + Math.floor((EARTH.spikes[1] - EARTH.spikes[0] + 1) * h(0, 40));
      for (let i = 0; i < many; i++) {
        // Most to where the rocket flew, none like the other, and not all from one point.
        const aside = (h(i, 41) + h(i, 42) - 1) * 1.9;
        const a = b.turn + aside;
        const far = b.great * (1.1 + 3.1 * h(i, 43)) * (0.55 + 0.45 * Math.cos(aside));
        const tip = far * (1 - Math.exp(-10 * b.age));
        const foot = tip * (0.12 + 0.5 * smoothstep(0.06, EARTH.stand, b.age));
        const beside = (h(i, 44) - 0.5) * 1.1;
        const x = b.x - Math.sin(a) * beside;
        const y = b.y + Math.cos(a) * beside;
        // It rises steeply and its tip already falls: a bow.
        const fall = 7 * b.age * b.age;
        spikes.put(
          x + Math.cos(a) * foot, GROUND_Y + 0.15, y + Math.sin(a) * foot, x + Math.cos(a) * tip, GROUND_Y + Math.max(0.1, tip * (0.15 + 0.5 * h(i, 45)) - fall), y + Math.sin(a) * tip,
          b.great * (0.24 + 0.34 * h(i, 46)) * (1 + 1.4 * b.age), smoothstep(0.1, EARTH.stand * (0.7 + 0.3 * h(i, 47)), b.age), 1 - smoothstep(0.04, 0.3, b.age), h(i, 48), tip * (0.12 + 0.22 * h(i, 49)),
        );
      }
    }
    return spikes.end();
  }

  private black = 1;

  private left(s: Strokes): void {
    for (const b of this.fallen) {
      if (b.age < LEFT.from) continue;
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const lives = (i: number, k: number, of: readonly [number, number]): number => {
        const lasts = of[0] + (of[1] - of[0]) * h(i, k);
        return smoothstep(LEFT.from, LEFT.from + 0.5, b.age) * (1 - smoothstep(lasts * 0.75, lasts, b.age));
      };
      for (let i = 0; i < LEFT.embers; i++) {
        const k = lives(i, 61, LEFT.ember) * (0.75 + 0.25 * Math.sin(b.age * (3 + 3 * h(i, 62)) + i));
        const a = h(i, 63) * TAU;
        const r = 0.25 + 1.5 * h(i, 64);
        if (k > 0.02) s.disc(b.x + Math.cos(a) * r, GROUND_Y + 0.06, b.y + Math.sin(a) * r, 0.1 + 0.1 * h(i, 65), 2.2 * k, 0.75 * k, 0.12 * k);
      }
      for (let i = 0; i < LEFT.scraps; i++) {
        const k = lives(i, 71, LEFT.scrap);
        if (k < 0.02) continue;
        const a = h(i, 72) * TAU;
        const r = 0.8 + 1.4 * h(i, 73);
        for (let n = 0; n < 4; n++) {
          const u = (b.age * 1.1 + n / 4 + h(i, 74)) % 1;
          const f = 1.4 * k * (1 - u) * smoothstep(0, 0.2, u);
          s.fire(b.x + Math.cos(a) * r + 0.1 * Math.sin(n * 3 + b.age * 2), GROUND_Y + 0.12 + 0.6 * u, b.y + Math.sin(a) * r - 0.12 * u, 0.36 - 0.2 * u, 1.9 * f, 0.72 * f, 0.12 * f, 0.4 * f, h(n, 75) * TAU + u, n + i * 4);
        }
      }
      for (let i = 0; i < LEFT.puffs; i++) {
        const [from, to] = LEFT.puff;
        const u = (b.age - from - 0.8 * h(i, 81)) / ((to - from) * (0.6 + 0.4 * h(i, 82)));
        if (u <= 0 || u >= 1) continue;
        const far = drift(b.age) * (0.6 + 0.5 * h(i, 83));
        s.smoke(b.x + (h(i, 84) - 0.5) * 2.4 + WIND.x * far, GROUND_Y + 0.5 + 0.8 * u, b.y + (h(i, 85) - 0.5) * 2.4 + WIND.y * far, 1.5 + 2.2 * u, SMOKE, 0.8, 0.34 * smoothstep(0, 0.18, u) * (1 - u), h(i, 86) * TAU + 0.15 * b.age, i + b.seed, 0.7);
      }
    }
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  private clouds(calm: boolean, rig: LightRig): void {
    const { put } = this;
    let any = false;
    // One weak wave of bent air, where the last ones struck.
    this.rings.begin();
    for (const { front } of this.guns) if (front.age > 0 && front.age < FRONT.seconds) this.rings.put(front.x, GROUND_Y + 0.4, front.y, FRONT.reach * (front.age / FRONT.seconds) ** 0.85, FRONT.reach, 0.3);
    any = this.rings.end() || any;
    if (this.dust) {
      this.dust.begin();
      for (const [i, { front, angle }] of this.guns.entries()) if (front.age > 0) {
        const mirrored = i % 2 === 1;
        Object.assign(put, { x: front.x, y: GROUND_Y, z: front.y, outside: true, scale: Math.max(0.6, Math.min(1.15, front.away / FRONT.wall)), turn: angle + Math.PI / 2 - (mirrored ? Math.PI : 0), mirrored, t: DUST.ignite + front.age * FRONT.pace, fade: 0.5, bright: 1, own: -1, calm });
        this.dust.put(put);
      }
      any = this.dust.end() || any;
    }
    for (const [k, strikes] of this.strikes.entries()) {
      if (!strikes) continue;
      strikes.begin();
      // The newest ones, the oldest of them first: later smoke lies over earlier.
      const from = Math.max(0, this.fallen.length - this.most);
      for (let i = from; i < this.fallen.length; i++) {
        const b = this.fallen[i] as Strike;
        const h = (n: number): number => hash2(b.seed, n, 21);
        const fade = smoothstep(0, 0.07, b.age) * (1 - smoothstep(STRIKES.clears[0], STRIKES.clears[1], b.age));
        if (b.seed % this.strikes.length !== k || fade < 0.01) continue;
        Object.assign(put, { x: b.x + WIND.x * drift(b.age), y: GROUND_Y, z: b.y + WIND.y * drift(b.age), outside: 2, scale: b.great * (STRIKES.scale[0] + (STRIKES.scale[1] - STRIKES.scale[0]) * h(2)), turn: b.turn, mirrored: h(3) > 0.5, t: STRIKE.ignite + elapsed(b.age, b.seed), fade, bright: (0.85 + 0.3 * h(5)) * smoothstep(0, 0.14, b.age), own: -1, calm });
        strikes.put(put);
      }
      any = strikes.end() || any;
    }
    any = this.thrown() || any;
    if (this.exhaust) {
      this.exhaust.begin();
      // Where several fire at once, each throws out less: the crowd before the wall must stay readable.
      const several = this.guns.length > 1;
      for (const [i, g] of this.guns.entries()) {
        if (g.blown > 5.4) continue;
        Object.assign(put, { x: g.x, y: GROUND_Y, z: g.y, outside: JETS.over, scale: JETS.scale * (several ? 0.7 : 1), turn: g.angle, mirrored: i % 2 === 1, t: g.blown, bright: 1, own: rig.place(700 + i), calm, fade: several ? 0.6 : 0.92 });
        this.exhaust.put(put);
      }
      any = this.exhaust.end() || any;
    }
    this.wide = any;
  }

  dispose(): void {
    this.gone = true;
    this.models.removeFromParent();
    this.models.dispose();
    this.trails.dispose();
    for (const p of this.strikes) p?.dispose();
    this.dust?.dispose();
    this.scars.dispose();
    this.rings.dispose();
    this.spikes.dispose();
    this.exhaust?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
