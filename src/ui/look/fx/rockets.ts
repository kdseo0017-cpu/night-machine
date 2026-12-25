/**
 * The multiple rocket launcher, on trial: its loading, its salvo, the fire it throws out behind it, the rockets on their
 * way and where they strike. Three forms, each with a course of its own. For looking only (tools/range/packs/fire.ts):
 * every number here is about the picture. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import { loadBake } from '../gl/baked';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, pose, poseRocket, SEATS, type LauncherForm } from '../models/kit/rockets.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { FLASH } from '../tiers';
import { Plumes, type Plume, type PlumeLook } from './plumes';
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

interface Course {
  /** Seconds from the last rocket's loading to the first shot, and from the last shot to the next loading. */
  before: number;
  after: number;
  /** Seconds a rocket is on its way; over 1 = it starts slowly; the share of the way on which its motor burns. */
  flight: number;
  ease: number;
  burns: number;
  /** Tiles: how far its way reaches out along the launcher, and how it comes down: back toward the launcher, and up. */
  out: number;
  back: number;
  high: number;
  trail: { wide: number; life: number; thick: number };
  /** The bake of what it throws out behind: from where (tiles ahead of the launcher's middle, over the deck), and its size. */
  exhaust: { bake: string; ahead: number; up: number; scale: number };
  /** Where the lamp of that fire stands. */
  lamp: { ahead: number; up: number; reach: number; k: number };
  /** Where rocket i strikes, from the middle of the crowd: tiles along the aim and across it. */
  strikes(i: number, seed: number): readonly [number, number];
}

const GOLDEN = 2.39996;
const COURSES: Record<LauncherForm, Course> = {
  // High arcs, struck at random over a long oval.
  box: {
    before: 0.95, after: 1.2, flight: 1.3, ease: 1.35, burns: 0.55, out: 4.6, back: 1.6, high: 4.2, trail: { wide: 0.36, life: 1.1, thick: 0.6 },
    exhaust: { bake: 'back', ahead: -0.3, up: 0, scale: 1.15 }, lamp: { ahead: -1.5, up: 1.1, reach: 8, k: 26 },
    strikes: (i, seed) => {
      const at = (i * 5) % ROCKETS;
      const r = Math.sqrt((at + 0.5) / ROCKETS);
      return [Math.cos(at * GOLDEN + seed) * r * 2.7, Math.sin(at * GOLDEN + seed) * r * 4];
    },
  },
  // Flat over the wall, from one side to the other.
  rack: {
    before: 0.35, after: 0.8, flight: 0.78, ease: 1.45, burns: 0.86, out: 3.4, back: 2.2, high: 0.9, trail: { wide: 0.26, life: 0.75, thick: 0.62 },
    exhaust: { bake: 'curtain', ahead: -0.62, up: 0, scale: 0.95 }, lamp: { ahead: -1.9, up: 1, reach: 8, k: 26 },
    strikes: (i, seed) => [(hash2(i, seed, 3) - 0.5) * 2.4, ((i + 0.5) / ROCKETS - 0.5) * 10],
  },
  // Straight up, over, and down like hail, from the middle outward.
  ring: {
    before: 0.35, after: 0.8, flight: 1.95, ease: 1, burns: 0.5, out: 9.5, back: 0, high: 9.5, trail: { wide: 0.34, life: 0.95, thick: 0.6 },
    exhaust: { bake: 'pit', ahead: -0.95, up: 0, scale: 0.92 }, lamp: { ahead: -1.9, up: 0.7, reach: 8, k: 24 },
    strikes: (i, seed) => {
      const r = Math.sqrt((i + 0.25) / ROCKETS) * 3.9;
      return [Math.cos(i * GOLDEN + seed) * r * 0.85, Math.sin(i * GOLDEN + seed) * r];
    },
  },
};
/** The rack turns so far to either side while it fires. */
const SWEEP = 0.4;

const EXHAUST: PlumeLook = { ignite: 0, burn: [2.75, 3.3], thin: [2.4, 4.1], fire: 0.22, toe: [2.6, 1], inner: 0.55, calm: { fire: 0.4, shift: 0.1 }, soot: [0.085, 0.081, 0.077], pale: [0.4, 0.383, 0.36] };
/** The bake of a mortar shell, as gl/clouds.ts plays it, only shorter: twelve of them lie close together. */
const STRIKE: PlumeLook = { ignite: 0.9, burn: [0.36, 1.05], thin: [1.15, 2.5], fire: 0.5, toe: [2.4, 0.3], inner: 0.5, calm: { fire: 0.17, shift: 0.14 }, soot: [0.034, 0.031, 0.029], pale: [0.3, 0.262, 0.215] };
const STRIKES = { scale: 0.185, pace: 1.1, rush: 0.5, kill: 1.55, shove: 2.6, seconds: 2.6 };
const elapsed = (age: number): number => STRIKES.pace * (age + STRIKES.rush * (1 - Math.exp(-age / STRIKES.rush)));

const CLODS: Burst = { out: [1.2, 4.2], up: [2.6, 7], size: [0.06, 0.2], life: 1.9, hot: 0.16, glow: 0.8, color: [0.075, 0.062, 0.05], tone: [0.6, 1.5], from: 0.3 };
const HOT = new THREE.Color('#ffc98a');

interface Flight {
  gun: number;
  age: number;
  seed: number;
  way: Way;
  form: LauncherForm;
  size: number;
  long: number;
  struck: boolean;
}
interface Strike {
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
  private strikes: Plumes | null = null;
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

  constructor(private readonly stage: Stage, private readonly form: LauncherForm, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.trails = new Trails(stage.scene, 64, 5);
    this.most = stage.quality === 'light' ? 18 : 48;
    // They do not all fire at the same moment: one salvo follows the other.
    this.guns = posts.map((p, i) => ({ ...p, clock: ROCKETS * EACH - 2 - i * 3.1, state: 'load', shot: 0, target: { x: p.x, y: p.y }, up: 0, aim: 0, blown: 1000, seed: i * 7 + 1, glow: 0, struck: { x: 0, y: 0, n: 0 } }));
    void this.unpack('blast', STRIKE, this.most, 2).then((p) => (this.strikes = p));
    void this.unpack(COURSES[form].exhaust.bake, EXHAUST, 4, 3).then((p) => (this.exhaust = p));
  }

  private async unpack(name: string, look: PlumeLook, room: number, order: number): Promise<Plumes | null> {
    this.loading++;
    const { stage } = this;
    const bake = await loadBake(stage.renderer, name, stage.quality, () => this.gone);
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
      // How many burn now, followed slowly.
      let burning = 0;
      for (const f of this.flights) if (f.gun === i && f.struck && f.age - f.way.seconds < 0.6) burning++;
      g.glow += (Math.min(1, burning / 3) - g.glow) * (1 - Math.exp(-dt / 0.28));
    }
    for (const f of this.flights) {
      f.age += dt;
      if (!f.struck && f.age >= f.way.seconds) this.land(f, show);
    }
    this.flights = this.flights.filter((f) => f.age < f.way.seconds + COURSES[f.form].trail.life * 3.2);
    for (const s of this.fallen) s.age += dt;
    this.fallen = this.fallen.filter((s) => s.age < 16);
    if (this.fallen.length > 72) this.fallen.splice(0, this.fallen.length - 72);
  }

  private turn(g: Launcher, i: number, dt: number, show: Show): void {
    const course = COURSES[this.form];
    const was = g.clock;
    g.clock += dt;
    g.blown += dt;
    if (g.state === 'load') {
      g.up = Math.max(0, g.up - dt / 1.1);
      g.aim *= Math.exp(-2.5 * dt);
      if (g.clock > 0 && Math.floor(g.clock / EACH) > Math.floor(Math.max(0, was) / EACH)) this.harm.play('seat', g);
      if (g.clock >= ROCKETS * EACH) Object.assign(g, { state: 'ready', clock: 0 });
      return;
    }
    if (g.state === 'ready') {
      if (g.clock <= 0) return;
      if (was <= 0) this.harm.play('hoist', g);
      g.up = Math.min(1, g.up + dt / (course.before - 0.05));
      g.target = thickest(show, g, 6, 10.5, 3.4);
      g.aim = this.aimAt(g, 0, dt);
      if (g.clock < course.before) return;
      Object.assign(g, { state: 'fire', clock: 0, shot: 0, blown: 0, struck: { x: g.target.x, y: g.target.y, n: 0 } });
      this.stage.jolt.hit(0.1, -Math.cos(g.angle), -Math.sin(g.angle));
      this.harm.play('salvo', g);
    }
    if (g.state === 'fire') {
      g.aim = this.aimAt(g, g.clock, dt);
      while (g.shot < ROCKETS && g.clock >= g.shot * APART) this.launch(g, i, g.shot++);
      if (g.clock > SALVO + course.after) Object.assign(g, { state: 'load', clock: 0 });
    }
  }

  /** Which way the launcher is turned against its place on the wall. */
  private aimAt(g: Launcher, into: number, dt: number): number {
    const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
    const straight = Math.atan2(Math.sin(to), Math.cos(to));
    const want = Math.max(-0.35, Math.min(0.35, straight)) + (this.form === 'rack' ? SWEEP * (2 * Math.min(1, into / (SALVO - APART)) - 1) : 0);
    return this.form === 'ring' ? 0 : g.aim + (want - g.aim) * Math.min(1, dt * (g.state === 'fire' ? 30 : 9));
  }

  private launch(g: Launcher, gun: number, i: number): void {
    const course = COURSES[this.form];
    const seed = this.seeds++;
    // Loaded in order; fired so that the weight stays even: from both ends toward the middle, but along the rack and round the ring.
    const seat = this.form === 'box' ? [0, 11, 3, 8, 5, 6, 1, 10, 2, 9, 4, 7][i] as number : i;
    const { way, from } = this.seat(g, seat);
    const aim = g.angle + (this.form === 'ring' ? 0 : g.aim);
    const [ahead, across] = course.strikes(i, g.seed);
    const c = Math.cos(aim);
    const s = Math.sin(aim);
    let x = g.target.x + c * ahead - s * across;
    let y = g.target.y + s * ahead + c * across;
    if (this.form === 'rack') {
      // It falls where the rack looks at that moment.
      const far = Math.hypot(g.target.x - g.x, g.target.y - g.y) + ahead;
      x = g.x + c * far - s * way.side * 1.6;
      y = g.y + s * far + c * way.side * 1.6;
    }
    const land: P3 = [x, GROUND_Y + 0.1, y];
    const flat = Math.hypot(x - from[0], y - from[2]) || 1;
    const bx = (from[0] - x) / flat;
    const by = (from[2] - y) / flat;
    const curve: Way = {
      a: from, b: [from[0] + way.x * course.out, from[1] + way.y * course.out, from[2] + way.z * course.out],
      c: [x + bx * course.back, land[1] + course.high, y + by * course.back], d: land,
      seconds: course.flight * (0.94 + 0.12 * hash2(i, seed, 5)), ease: course.ease,
    };
    const { size, long = 1 } = SEATS[this.form][seat] as (typeof SEATS)['box'][number];
    this.flights.push({ gun, age: 0, seed: seed % 97, way: curve, form: this.form, size, long, struck: false });
    this.harm.play('launch', g, 0.8 + 0.4 * hash2(i, seed, 6));
  }

  /** Where a rocket lies now and which way it points; `side` = how far it lies from the launcher's middle. */
  private seat(g: Launcher, i: number): { from: P3; way: { x: number; y: number; z: number; side: number } } {
    const s = SEATS[this.form][i] as (typeof SEATS)['box'][number];
    this.models.begin();
    const rig = pose(this.models, this.form, this.stand(g));
    rig.spot(this.spot, s.part, ...s.at);
    rig.spot(this.tip, s.part, s.at[0] + s.way[0], s.at[1] + s.way[1], s.at[2] + s.way[2]);
    const [x, y, z] = this.spot;
    return { from: [x, y, z], way: { x: this.tip[0] - x, y: this.tip[1] - y, z: this.tip[2] - z, side: s.at[2] } };
  }
  private stand(g: Launcher): Parameters<typeof pose>[2] {
    const kick = g.state === 'fire' ? Math.exp(-((g.clock % APART) / 0.06)) * (g.clock < SALVO ? 1 : 0) : 0;
    const shake = kick * 0.012 * Math.sin(this.now * 90);
    return { x: g.x + shake, y: WALL_H, z: g.y - shake, yaw: -g.angle, aim: -g.aim, up: g.up, kick };
  }

  private land(f: Flight, show: Show): void {
    f.struck = true;
    const [x, , y] = f.way.d;
    this.fallen.push({ x, y, age: 0, seed: f.seed });
    const g = this.guns[f.gun];
    if (g) {
      const { struck } = g;
      struck.n++;
      struck.x += (x - struck.x) / (struck.n + 1);
      struck.y += (y - struck.y) / (struck.n + 1);
    }
    const hit: Parameters<Harm['strike']>[0][number][] = [];
    for (const [id, m] of show.monsters) {
      const far = Math.hypot(m.x - x, m.y - y);
      if (far < STRIKES.kill) hit.push({ id, angle: Math.atan2(m.y - y, m.x - x), thrown: 1 - 0.7 * (far / STRIKES.kill), heat: far < 0.8 ? 0.7 : 0.2 });
    }
    this.harm.strike(hit);
    this.harm.shove({ x, y }, STRIKES.shove, 1, 0.5);
    this.harm.play('crump', { x, y }, 0.8 + 0.3 * hash2(f.seed, 1, 8));
    this.stage.jolt.hit(0.075, x - (g?.x ?? x), y - (g?.y ?? y));
  }

  // ---- the picture

  /** 0-1: how strongly the fire behind a launcher shines. One glow that swells, holds and dies; it never flickers. */
  private static blaze(t: number): number {
    if (t > SALVO + 1) return 0;
    return smoothstep(0, 0.28, t) * (1 - smoothstep(SALVO - 0.05, SALVO + 0.75, t)) * (0.95 + 0.05 * Math.sin(t * 5));
  }

  light(rig: LightRig, calm: boolean): void {
    const { lamp } = COURSES[this.form];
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
        rig.flash(g.struck.x, 1.5, g.struck.y, 10.5, FLASH.blast, 40 * g.glow * dim, 720 + i);
        // The one lamp that throws shadows goes over from the launcher to them as its own fire dies.
        rig.blast(g.struck.x, 2, g.struck.y, 11, FLASH.blast, 36 * g.glow * dim * (1 - Rockets.blaze(g.blown)));
      }
    }
    // Each has a small light of its own, that reaches no further than its own fire.
    for (const s of this.fallen) if (s.age < 0.6) rig.flash(s.x, 0.7, s.y, 4.5, HOT, 18 * (1 - s.age / 0.6) ** 2 * dim);
    for (const f of this.flights) {
      const u = f.age / f.way.seconds;
      if (u > COURSES[f.form].burns || f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      // Its light sits in the flame, a little behind it: else the fins shine more than the fire does.
      const [bx, by, bz] = along(f.way, Math.max(0, f.age - 0.05), this.tip);
      const back = 0.7 / (Math.hypot(x - bx, y - by, z - bz) || 1);
      rig.flash(x + (bx - x) * back, y + (by - y) * back, z + (bz - z) * back, 2.8, HOT, 2.4 * dim);
    }
  }

  draw(s: Strokes, { calm, rig }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const { models, form } = this;
    const course = COURSES[form];
    models.begin();
    for (const g of this.guns) {
      const body = pose(models, form, this.stand(g));
      const seats = SEATS[form];
      for (let i = 0; i < ROCKETS; i++) {
        const seat = seats[i] as (typeof seats)[number];
        const share = this.filled(g, i);
        if (share <= 0) continue;
        body.spot(this.spot, seat.part, ...seat.at);
        body.spot(this.tip, seat.part, seat.at[0] + seat.way[0], seat.at[1] + seat.way[1], seat.at[2] + seat.way[2]);
        const [x, y, z] = this.spot;
        const dx = this.tip[0] - x;
        const dy = this.tip[1] - y;
        const dz = this.tip[2] - z;
        // It comes up from below: along the tube, or out of the pit under the rails.
        const low = (1 - share) * (form === 'rack' ? 0.42 : 0.55);
        const [px, py, pz] = form === 'rack' ? [x, y - low, z] : [x - dx * low, y - dy * low, z - dz * low];
        this.rocket(px, py, pz, dx, dy, dz, seat.size, seat.long ?? 1);
      }
    }
    this.trails.begin();
    s.from(false);
    for (const f of this.flights) {
      this.trails.put({ way: f.way, age: f.age, seed: f.seed / 97, burns: course.burns, ...course.trail });
      if (f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      const [bx, by, bz] = along(f.way, f.age + 0.02, this.tip);
      const long = Math.hypot(bx - x, by - y, bz - z) || 1;
      const [dx, dy, dz] = f.age < 0.02 ? [f.way.b[0] - f.way.a[0], f.way.b[1] - f.way.a[1], f.way.b[2] - f.way.a[2]].map((v) => v / course.out) as [number, number, number] : [(bx - x) / long, (by - y) / long, (bz - z) / long];
      // The higher, the nearer to the eye.
      const near = f.size * (1 + 0.06 * Math.max(0, y - 1.5));
      this.rocket(x, y, z, dx, dy, dz, near, f.long);
      const u = f.age / f.way.seconds;
      if (u >= course.burns) continue;
      const beat = 0.9 + 0.1 * Math.sin(this.now * 60 + f.seed);
      const dim = calm ? 0.5 : 1;
      // Seen from behind or from the front, the flame is a round light and no stroke.
      const flat = dim * (1 - smoothstep(0.78, 0.95, Math.abs(dy * 0.985 + dz * 0.174)));
      if (flat > 0.02) s.streak(x, y, z, x - dx * 1.05 * beat, y - dy * 1.05 * beat, z - dz * 1.05 * beat, 0.3 * near, 4.6 * flat, 2.4 * flat, 0.75 * flat);
      s.disc(x - dx * 0.12, y - dy * 0.12, z - dz * 0.12, 0.42 * near, 3.6 * dim, 2.3 * dim, 1.1 * dim);
    }
    this.trails.end();
    models.end();
    this.ground(s, calm);
    this.clouds(calm, rig);
  }

  /** 0-1: how far rocket i is in its place. */
  private filled(g: Launcher, i: number): number {
    if (g.state === 'ready') return 1;
    if (g.state === 'fire') {
      const order = this.form === 'box' ? [0, 6, 8, 2, 10, 4, 5, 11, 3, 9, 7, 1][i] as number : i;
      return order >= g.shot ? 1 : 0;
    }
    const t = g.clock / EACH - i;
    if (t <= 0) return 0;
    const k = Math.min(1, t / 0.72);
    return k * k * (3 - 2 * k);
  }

  private rocket(x: number, y: number, z: number, dx: number, dy: number, dz: number, scale: number, long: number): void {
    poseRocket(this.models, { x, y, z, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale, long });
  }

  private ground(s: Strokes, calm: boolean): void {
    s.from(true);
    for (const b of this.fallen) {
      s.mark(b.x, GROUND_Y, b.y, 1.5 + 0.5 * hash2(b.seed, 3, 1), 0.72 * (1 - smoothstep(11, 16, b.age)), b.seed / 97);
      for (let i = 0; i < 7; i++) s.fragment(b.x, GROUND_Y, b.y, GROUND_Y, b.seed, i, b.age, CLODS);
      if (b.age < 0.75) for (let i = 0; i < 6; i++) s.spark(b.x, 0, b.y, hash2(i, b.seed, 11) * TAU, 3 + 5 * hash2(i, b.seed, 12), 3 + 4 * hash2(i, b.seed, 13), b.age, 0.4 + 0.35 * hash2(i, b.seed, 14), GROUND_Y, 0.05, 3.2, 1.5, 0.45);
      if (b.age < 0.09 && !calm) s.disc(b.x, 0.3, b.y, 1.5, 3.4, 2.4, 1.3);
    }
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  private clouds(calm: boolean, rig: LightRig): void {
    const { put } = this;
    let any = false;
    if (this.strikes) {
      this.strikes.begin();
      // The newest ones, the oldest of them first: later smoke lies over earlier.
      const from = Math.max(0, this.fallen.length - this.most);
      for (let i = from; i < this.fallen.length; i++) {
        const b = this.fallen[i] as Strike;
        if (b.age > STRIKES.seconds) continue;
        Object.assign(put, { x: b.x, y: GROUND_Y, z: b.y, outside: true, scale: STRIKES.scale * (0.88 + 0.3 * hash2(b.seed, 2, 21)), turn: hash2(b.seed, 1, 21) * TAU, mirrored: b.seed % 2 === 1, t: STRIKE.ignite + elapsed(b.age), fade: 1, bright: 1, own: -1, calm });
        this.strikes.put(put);
      }
      any = this.strikes.end() || any;
    }
    if (this.exhaust) {
      const { exhaust } = COURSES[this.form];
      this.exhaust.begin();
      // Where several fire over the same floor, each throws out less: the base must stay readable under it.
      const several = this.guns.length > 1;
      for (const [i, g] of this.guns.entries()) {
        if (g.blown > 5) continue;
        const aim = g.angle + (this.form === 'rack' ? g.aim * 0.35 : 0);
        Object.assign(put, { x: g.x + Math.cos(aim) * exhaust.ahead, y: exhaust.up, z: g.y + Math.sin(aim) * exhaust.ahead, outside: false, scale: exhaust.scale * (several ? 0.68 : 1), turn: aim + Math.PI, mirrored: this.form === 'rack' ? true : i % 2 === 1, t: g.blown, bright: 1, own: rig.place(700 + i), calm, fade: several ? 0.6 : 0.86 });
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
    this.strikes?.dispose();
    this.exhaust?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
