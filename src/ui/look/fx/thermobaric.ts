/**
 * The thermobaric gun, on trial: its loading, the shot, the great shell on its way, and the blast: the shell bursts, a
 * pale mist of fuel spreads, fire runs through it and stands up as a dome, the air strikes out and tears the dust off the
 * ground in front of it, the dust breaks on the base and parts, heavy black smoke hangs over ground that glows on. Three forms, each with a course of its own. For looking only (tools/range/packs/fire.ts): every number here is
 * about the picture. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import { DUST as DUST_ALONE, loadBake } from '../gl/baked';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, GUN, pose, POT, poseFlying, RAMP, type GunForm } from '../models/kit/thermobaric.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { FLASH, type Tier } from '../tiers';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import { Rings } from './ring';
import { thickest, type Harm, type Post } from './rockets';
import { along, Trails, type P3, type Way } from './trails';

const TAU = Math.PI * 2;
export const LOAD = 10;

interface Course {
  /** Seconds between two rounds, after the shot, before the loading begins again. */
  after: number;
  flight: number;
  ease: number;
  burns: number;
  /** The great shell's size on its way, and whether it is the rocket. */
  shell: { kind: 'shell' | 'rocket'; size: number };
  /** The bake of the fire at the gun: where (tiles ahead of its middle), its size, which way it goes: 1 = ahead, -1 = behind. */
  muzzle: { bake: string; ahead: number; up: number; scale: number; way: 1 | -1 };
  lamp: { ahead: number; up: number; reach: number; k: number; seconds: number };
  /** The bake of the blast, its size, how much longer the mist hangs than in the simulation, and how high it bursts. */
  blast: { bake: string; scale: number; mist: number; up: number };
  /** Seconds in which what it drops falls from where it opens. */
  drop: number;
  /** Tiles from its middle, along the shot and across it, in which nobody is left. */
  kill: readonly [number, number];
  kick: number;
  /** Tiles ahead of the gun, from and to, between which it looks for the thickest crowd, and how far to the side. */
  range: readonly [number, number, number];
}
const COURSES: Record<GunForm, Course> = {
  // A high lob: the shell hangs for a moment, falls steeply, and one round dome stands up.
  pot: {
    after: 2.6, flight: 1.65, ease: 1, burns: 0, shell: { kind: 'shell', size: 0.98 },
    // Its fire leaves over the wall, not over the rooms.
    muzzle: { bake: 'ahead', ahead: 0.75, up: 1.9, scale: 0.62, way: 1 }, lamp: { ahead: 1.4, up: 2.6, reach: 9, k: 34, seconds: 0.42 },
    blast: { bake: 'dome', scale: 0.84, mist: 1.15, up: 0 }, drop: 0, kill: [6.8, 6.8], kick: 0.14, range: [11, 12.5, 1.5],
  },
  // Flat and fast: the mist is thrown out along the shot, and the fire runs through it from the near end to the far one.
  long: {
    after: 2.2, flight: 0.34, ease: 1, burns: 0, shell: { kind: 'shell', size: 0.62 },
    muzzle: { bake: 'ahead', ahead: 2.15, up: 0.5, scale: 0.8, way: 1 }, lamp: { ahead: 2.6, up: 1.8, reach: 8, k: 32, seconds: 0.42 },
    blast: { bake: 'lane', scale: 0.58, mist: 1.05, up: 0 }, drop: 0, kill: [5.6, 3.6], kick: 0.2, range: [6, 7.5, 3],
  },
  // It leaves slowly on its own fire, opens over the place, and drops seven cans: a wide low carpet.
  ramp: {
    after: 4.4, flight: 1.75, ease: 1.9, burns: 0.72, shell: { kind: 'rocket', size: 1 },
    muzzle: { bake: 'back', ahead: -0.75, up: 0, scale: 0.72, way: -1 }, lamp: { ahead: -1.4, up: 1, reach: 8, k: 24, seconds: 1.1 },
    blast: { bake: 'carpet', scale: 0.62, mist: 1.15, up: 2.6 }, drop: 0.34, kill: [5, 5], kick: 0.1, range: [7.2, 9.5, 3],
  },
};
/** The simulation lights its mist after so many seconds. */
const IGNITE = 0.9;
const BLAST: PlumeLook = { ignite: IGNITE, burn: [3.4, 8.6], thin: [6.6, 10.4], fire: 0.34, toe: [15, 4], even: [2.4, 6], inner: 0.6, calm: { fire: 0.2, shift: 0.14 }, soot: [0.05, 0.045, 0.041], pale: [0.4, 0.375, 0.335], shift: -0.1 };
/** The dust the air drives before it: torn off the ground, brown, thick; its bake begins with the fire. It was computed with the base's wall ten tiles away. */
const DUST: PlumeLook = { ignite: 1.4, burn: [9, 10], thin: [3.2, 5.6], fire: 0, toe: [1, 1], inner: 0, calm: { fire: 0, shift: 0 }, soot: [0.1, 0.09, 0.08], pale: [0.66, 0.47, 0.3] };
const WALL_AWAY = 10;
const DUST_AT_NIGHT = 0.9;
const MUZZLE: PlumeLook = { ignite: 0, burn: [0.4, 0.95], thin: [0.75, 2.1], fire: 0.3, toe: [2.4, 0.9], inner: 0.5, calm: { fire: 0.25, shift: 0.12 }, soot: [0.12, 0.114, 0.107], pale: [0.46, 0.44, 0.41] };
/** Of the ramp the fire behind it lasts as long as the rocket is near: the bake is let go early. */
const LEAVING: PlumeLook = { ...MUZZLE, burn: [0.7, 1.25], thin: [1.2, 2.9], fire: 0.3, toe: [2, 1], soot: [0.085, 0.081, 0.077], pale: [0.4, 0.383, 0.36] };
/** The ring: how far it runs and in how many seconds; what it does to a crowd and to the camera. */
export const RING = { reach: 20, seconds: 1, push: 3, stun: 1.8, jolt: 0.25 };
/** The sparks of the shell that tears open show the mist for a moment; after that it is seen only in what light there is. */
const POP = { reach: 8, up: 2.4, k: 24, seconds: 0.5 };
const LAMP = { k: 150, reach: 25, up: 3.6, weak: 0.25, calm: 0.22 };
/** The burnt ground: how long it glows and lies there, and how strongly it lights what hangs over it. */
const SCAR = { glows: 9, from: 22, gone: 29, light: 42, reach: 12 };
/** What burns on around it: so many fires, seconds, and their light. They show the black smoke from the side. */
const FIRES = { n: 7, from: 0.7, seconds: 11, reach: 9, k: 13 };
/** An eye that is dazzled: how much darker the picture gets and how much of the searchlights is left; seconds in which it comes back. */
const DAZZLE = { dark: 0.24, lamps: 0.3, holds: 0.9, back: 2.1 };

/** Tiles of the bake from the middle to each of the six outer cans. */
const CANS = 3.6;
const CLODS: Burst = { out: [3, 13], up: [3, 11], size: [0.08, 0.36], life: 3, hot: 0.3, glow: 0.9, color: [0.07, 0.058, 0.048], tone: [0.6, 1.5], from: 1.6 };
const GRIT: Burst = { out: [1.5, 5], up: [0.5, 2.2], size: [0.03, 0.09], life: 1.5, hot: 0, color: [0.16, 0.14, 0.12], tone: [0.7, 1.3], from: 0.3 };

interface Gun extends Post {
  clock: number;
  since: number;
  aim: number;
  seed: number;
  target: { x: number; y: number };
}
interface Round {
  way: Way;
  age: number;
  seed: number;
  angle: number;
  wall: Blast['wall'];
  burst: boolean;
}
interface Blast {
  x: number;
  y: number;
  angle: number;
  /** Seconds since the shell burst, and since the fire (below 0 = not yet). */
  age: number;
  fire: number;
  lit: boolean;
  felt: boolean;
  seed: number;
  strong: boolean;
  /** The way the wall it lies before looks, and how many tiles away that is. */
  wall: { angle: number; away: number };
}

/** Tiles the ring has come `t` seconds after the fire: the same course as that of the push (tools/range/arena.ts). */
const front = (t: number): number => (t <= 0 ? 0 : RING.reach * Math.min(1, t / RING.seconds) ** (1 / 1.3));

export class Thermobaric implements Guest {
  private readonly models: RigSet;
  private readonly trails: Trails;
  private readonly rings: Rings;
  private blasts: Plumes | null = null;
  private muzzle: Plumes | null = null;
  private dust: Plumes | null = null;
  /** 0-1, how dazzled the eye is. */
  private dazzled = 0;
  private readonly bakes: { dispose(): void }[] = [];
  private guns: Gun[];
  private rounds: Round[] = [];
  private burnt: Blast[] = [];
  private seeds = 1;
  private now = 0;
  private gone = false;
  private loading = 0;
  private wide = false;
  private readonly spot: [number, number, number] = [0, 0, 0];
  private readonly tip: [number, number, number] = [0, 0, 0];

  constructor(private readonly stage: Stage, private readonly form: GunForm, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.trails = new Trails(stage.scene, 8, 5);
    this.rings = new Rings(stage.over);
    this.guns = posts.map((p, i) => ({ ...p, clock: LOAD - 2.2 - i * 2.4, since: -1, aim: 0, seed: i * 5 + 1, target: { x: p.x, y: p.y } }));
    const course = COURSES[form];
    void this.unpack(course.blast.bake, BLAST, 6, 2).then((p) => (this.blasts = p));
    void this.unpack('front', DUST, 6, 1).then((p) => (this.dust = p));
    void this.unpack(course.muzzle.bake, form === 'ramp' ? LEAVING : MUZZLE, 4, 3).then((p) => (this.muzzle = p));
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

  ready(): boolean {
    return this.loading === 0;
  }
  over(): boolean {
    return this.wide;
  }
  fire(): void {
    for (const [i, g] of this.guns.entries()) if (g.since < 0) g.clock = LOAD - 1.3 * i;
  }

  /** The first one is loaded in so many seconds, the others one after the other. */
  wind(seconds: number): void {
    for (const [i, g] of this.guns.entries()) Object.assign(g, { since: -1, clock: LOAD - seconds - i * 1.3 });
  }

  // ---- what happens

  update(dt: number, _board: unknown, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    const course = COURSES[this.form];
    for (const g of this.guns) {
      if (g.since >= 0) {
        g.since += dt;
        if (g.since < course.after) continue;
        Object.assign(g, { since: -1, clock: 0 });
      }
      const was = g.clock;
      g.clock += dt;
      const steps = this.form === 'long' ? [0.2, 4.4, 7.6, 9] : [0.2, 9.4];
      for (const at of steps) if (was < at && g.clock >= at) this.harm.play(at > 7 ? 'ram' : 'hoist', g);
      if (g.clock > LOAD - 1.2) g.target = this.seek(show, g);
      const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
      const want = this.form === 'long' && g.clock > LOAD - 1.2 ? Math.max(-0.3, Math.min(0.3, Math.atan2(Math.sin(to), Math.cos(to)))) : 0;
      g.aim += (want - g.aim) * Math.min(1, dt * 4);
      if (g.clock >= LOAD) this.shoot(g);
    }
    for (const r of this.rounds) {
      r.age += dt;
      if (!r.burst && r.age >= r.way.seconds + course.drop) this.burst(r);
    }
    this.rounds = this.rounds.filter((r) => r.age < r.way.seconds + (course.burns > 0 ? 4 : 0.01));
    for (const b of this.burnt) this.burn(b, dt, show);
    // Pressed down at once by the fire, it comes back slowly.
    let to = 0;
    for (const b of this.burnt) if (b.fire > 0 && b.strong) to = Math.max(to, b.fire < DAZZLE.holds ? 1 : Math.exp(-(b.fire - DAZZLE.holds) / DAZZLE.back));
    this.dazzled += (to - this.dazzled) * Math.min(1, dt * (to > this.dazzled ? 14 : 4));
    this.burnt = this.burnt.filter((b) => b.age < 32);
    for (const b of this.burnt) {
      b.x -= show.passed.x;
      b.y -= show.passed.y;
      const [long, wide] = COURSES[this.form].kill;
      const far = Math.max(0, long - wide);
      const [c, n] = [Math.cos(b.angle) * far, Math.sin(b.angle) * far];
      if (b.fire > 0) this.stage.soil.glows(b.x - c, b.y - n, b.x + c, b.y + n, wide, Math.max(0, this.glow(b)), b.fire);
    }
  }

  /** The thickest crowd within its range. */
  private seek(show: Show, g: Gun): { x: number; y: number } {
    const [near, far, aside] = COURSES[this.form].range;
    const { x, y } = thickest(show, g, near, far, 4.4);
    const c = Math.cos(g.angle);
    const s = Math.sin(g.angle);
    const ahead = (x - g.x) * c + (y - g.y) * s;
    const side = Math.max(-aside, Math.min(aside, (y - g.y) * c - (x - g.x) * s));
    return { x: g.x + c * ahead - s * side, y: g.y + s * ahead + c * side };
  }

  private stand(g: Gun): Parameters<typeof pose>[2] {
    return { x: g.x, y: WALL_H, z: g.y, yaw: -g.angle, aim: -g.aim, load: g.since >= 0 ? (this.form === 'ramp' && g.since < 0.05 ? 1 : 0) : g.clock / LOAD, since: g.since };
  }

  private shoot(g: Gun): void {
    const course = COURSES[this.form];
    g.since = 0;
    const angle = g.angle + g.aim;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.models.begin();
    const rig = pose(this.models, this.form, { ...this.stand(g), load: 1, since: -1 });
    const [part, at, on] = ({
      pot: ['barrel', [POT.foot[0], POT.foot[1] + 0.35, 0], [0, 1, 0]],
      long: ['barrel', [Math.cos(GUN.lean) * 1.6, GUN.axis + Math.sin(GUN.lean) * 1.6, 0], [Math.cos(GUN.lean), Math.sin(GUN.lean), 0]],
      ramp: ['rocket', [RAMP.hinge[0] + RAMP.tail, RAMP.hinge[1] + RAMP.high, 0], [1, 0, 0]],
    } as const)[this.form];
    rig.spot(this.spot, part, ...at);
    rig.spot(this.tip, part, at[0] + on[0], at[1] + on[1], at[2] + on[2]);
    const from: P3 = [...this.spot];
    const way: P3 = [this.tip[0] - from[0], this.tip[1] - from[1], this.tip[2] - from[2]];
    const { x, y } = this.form === 'long' ? { x: g.x + c * Math.hypot(g.target.x - g.x, g.target.y - g.y), y: g.y + s * Math.hypot(g.target.x - g.x, g.target.y - g.y) } : g.target;
    const land: P3 = [x, GROUND_Y + 0.3 + course.blast.up, y];
    const out = { pot: 10, long: 3, ramp: 5 }[this.form];
    const over: P3 = { pot: [x, 10, y], long: [x - c * 3, land[1] + 0.4, y - s * 3], ramp: [x - c * 3.5, land[1] + 2.8, y - s * 3.5] }[this.form] as unknown as P3;
    this.rounds.push({ way: { a: from, b: [from[0] + way[0] * out, from[1] + way[1] * out, from[2] + way[2] * out], c: over, d: land, seconds: course.flight, ease: course.ease }, age: 0, seed: this.seeds++, angle: Math.atan2(y - g.y, x - g.x), wall: { angle: g.angle, away: (x - g.x) * Math.cos(g.angle) + (y - g.y) * Math.sin(g.angle) - 1 }, burst: false });
    this.stage.jolt.hit(course.kick, -c, -s);
    this.harm.play(this.form === 'ramp' ? 'rise' : 'cannon', g);
  }

  private burst(r: Round): void {
    r.burst = true;
    const [x, , y] = r.way.d;
    // The bake of the long one starts at its near end; the middle of the crowd is the middle of the lane.
    this.burnt.push({ x, y, angle: r.angle, age: 0, fire: -1, lit: false, felt: false, seed: r.seed, strong: true, wall: r.wall });
    this.harm.play('burst', { x, y });
  }

  private burn(b: Blast, dt: number, show: Show): void {
    const course = COURSES[this.form];
    b.age += dt;
    b.fire = b.age - IGNITE * course.blast.mist;
    if (b.fire < 0) return;
    if (!b.lit) {
      b.lit = true;
      b.strong = this.stage.flash() === 'new';
      this.harm.play('inferno', b);
      // It digs no crater: what lies there is burnt black.
      this.stage.soil.struck({ x: b.x, y: b.y, wide: course.kill[1], deep: 0, covers: 0.8, throws: 0, seed: b.seed % 97 });
      // Whoever stands beyond the fire is met by the ring.
      this.harm.shove(b, RING.reach, RING.push, RING.stun);
    }
    // The fire needs a moment to get to them.
    const run = this.form === 'long' ? 0.42 : 0.16;
    if (b.fire - dt < run) {
      const share = Math.min(1, b.fire / run);
      const c = Math.cos(b.angle);
      const s = Math.sin(b.angle);
      const [long, wide] = course.kill;
      const hit: { id: number; angle: number; thrown: number; heat: number }[] = [];
      for (const [id, m] of show.monsters) {
        const dx = m.x - b.x;
        const dy = m.y - b.y;
        const u = (dx * c + dy * s) / long;
        const v = (-dx * s + dy * c) / wide;
        const r = Math.hypot(u, v);
        const reached = this.form === 'long' ? (u + 1) / 2 < share : r < share;
        if (r < 1 && reached) hit.push({ id, angle: Math.atan2(dy, dx), thrown: 0.35 + 0.65 * r, heat: 1 });
      }
      if (hit.length > 0) this.harm.strike(hit);
    }
    if (!b.felt) {
      const near = this.guns.reduce((p, g) => Math.min(p, Math.hypot(g.x - b.x, g.y - b.y)), 1000);
      if (front(b.fire) >= Math.min(near, RING.reach * 0.95)) {
        b.felt = true;
        const g = this.guns.reduce((p, q) => (Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(p.x - b.x, p.y - b.y) ? q : p));
        this.stage.jolt.hit(RING.jolt, g.x - b.x, g.y - b.y);
      }
    }
  }

  // ---- the picture

  /** The simulation's second `age` seconds after the shell burst. */
  private time(b: Blast): number {
    const { mist } = COURSES[this.form].blast;
    return b.fire < 0 ? b.age / mist : IGNITE + b.fire * (1.12 - 0.12 * smoothstep(0, 0.6, b.fire));
  }

  /** The middle of the fire: in the lane it runs from the near end toward the far one. */
  private heart(b: Blast): readonly [number, number] {
    if (this.form !== 'long') return [b.x, b.y];
    const at = COURSES.long.kill[0] * (-0.62 + 0.75 * smoothstep(0, 0.9, b.fire));
    return [b.x + Math.cos(b.angle) * at, b.y + Math.sin(b.angle) * at];
  }

  /** 0-1, how much the burnt ground still glows. */
  private glow(b: Blast): number {
    return b.fire <= 0 ? 0 : smoothstep(0.05, 0.5, b.fire) * Math.exp(-((b.fire / SCAR.glows) ** 1.4));
  }

  /** One of the fires around it: where, and how strongly it burns, 0-1. */
  private ember(b: Blast, i: number): readonly [number, number, number] {
    const h = (k: number): number => hash2(i, b.seed, k);
    const [long, wide] = COURSES[this.form].kill;
    const a = ((i + 0.7 * h(41)) / FIRES.n) * TAU;
    const out = 1.12 + 0.28 * h(42);
    const u = Math.cos(a) * long * out;
    const v = Math.sin(a) * wide * out;
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const lasts = FIRES.seconds * (0.6 + 0.4 * h(43));
    return [b.x + u * c - v * s, b.y + u * s + v * c, smoothstep(FIRES.from, FIRES.from + 0.8, b.fire) * (1 - smoothstep(lasts * 0.5, lasts, b.fire)) * (0.7 + 0.3 * h(44))];
  }

  adapt(tier: Tier): void {
    const k = this.dazzled;
    if (k < 0.004) return;
    tier.exposure *= 1 - DAZZLE.dark * k;
    const lamps = 1 - (1 - DAZZLE.lamps) * k;
    tier.beam *= lamps;
    tier.eyes /= Math.sqrt(lamps);
  }

  light(rig: LightRig, calm: boolean): void {
    const course = COURSES[this.form];
    const dim = calm ? LAMP.calm : 1;
    for (const [i, g] of this.guns.entries()) {
      const { lamp } = course;
      if (g.since < 0 || g.since > Math.max(2, lamp.seconds * 3)) continue;
      const k = smoothstep(0, this.form === 'ramp' ? 0.22 : 0.02, g.since) * Math.exp(-((g.since / lamp.seconds) ** 2)) * dim;
      const x = g.x + Math.cos(g.angle + g.aim) * lamp.ahead;
      const y = g.y + Math.sin(g.angle + g.aim) * lamp.ahead;
      rig.blast(x, lamp.up, y, lamp.reach, FLASH.blast, lamp.k * k);
      rig.flash(x, lamp.up, y, lamp.reach * 0.8, FLASH.blast, lamp.k * 0.3 * k, 740 + i);
      // What still glows in the barrel lights its own smoke from below, long after the flash.
      rig.flash(x, 1.5, y, 5, FLASH.ember, 5 * smoothstep(0.05, 0.3, g.since) * (1 - smoothstep(0.6, 2, g.since)) * dim);
    }
    for (const [i, b] of this.burnt.entries()) {
      const pop = Math.exp(-b.age / POP.seconds);
      if (b.fire < 0) rig.flash(b.x, POP.up, b.y, POP.reach, FLASH.muzzle, POP.k * pop * (calm ? 0.6 : 1));
      if (b.fire < 0 || !this.blasts || i > 5) continue;
      // The hot ground lights the smoke over it from below.
      rig.flash(b.x, 0.5, b.y, SCAR.reach, FLASH.ember, SCAR.light * this.glow(b) * smoothstep(0.5, 1.6, b.fire));
      if (b.fire > FIRES.from && i < 3) for (let n = 0; n < FIRES.n; n++) {
        const [x, y, burns] = this.ember(b, n);
        rig.flash(x, 1.6, y, FIRES.reach, FLASH.ember, FIRES.k * burns * (0.9 + 0.1 * Math.sin(b.fire * (7 + n) + n * 2)));
      }
      const k = this.blasts.light(this.time(b)) * dim * (b.strong ? 1 : LAMP.weak);
      const [x, y] = this.heart(b);
      rig.blast(x, LAMP.up, y, LAMP.reach, FLASH.blast, LAMP.k * k);
      rig.flash(x, 2.4, y, LAMP.reach * 0.8, k > 0.25 ? FLASH.blast : FLASH.ember, LAMP.k * 0.42 * k, 760 + i);
    }
    for (const r of this.rounds) if (!r.burst && course.burns > 0 && r.age / r.way.seconds < course.burns) {
      const [x, y, z] = along(r.way, r.age, this.spot);
      rig.flash(x, y, z, 4.5, FLASH.blast, 6 * dim);
    }
  }

  draw(s: Strokes, { sun, calm, rig }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const course = COURSES[this.form];
    const { models } = this;
    models.begin();
    for (const g of this.guns) pose(models, this.form, this.stand(g));
    this.trails.begin();
    s.from(false);
    for (const r of this.rounds) {
      if (course.burns > 0) this.trails.put({ way: r.way, age: r.age, seed: (r.seed % 97) / 97, burns: course.burns, wide: 0.62, life: 1.3, thick: 0.72 });
      if (r.burst) continue;
      const [x, y, z] = along(r.way, r.age, this.spot);
      const [bx, by, bz] = along(r.way, r.age + 0.02, this.tip);
      const long = Math.hypot(bx - x, by - y, bz - z) || 1;
      const [dx, dy, dz] = [(bx - x) / long, (by - y) / long, (bz - z) / long];
      const open = r.age - r.way.seconds;
      if (open >= 0) {
        this.cans(s, r, open / course.drop);
        continue;
      }
      const near = course.shell.size * (1 + 0.075 * Math.max(0, y - 1.5));
      poseFlying(models, course.shell.kind, { x, y, z, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale: near });
      if (this.form === 'long') s.streak(x - dx * 1.6, y - dy * 1.6, z - dz * 1.6, x, y, z, 0.2, 1.1, 0.6, 0.25);
      if (r.age / r.way.seconds >= course.burns) continue;
      const beat = 0.92 + 0.08 * Math.sin(this.now * 55);
      const dim = calm ? 0.5 : 1;
      const flat = dim * (1 - smoothstep(0.78, 0.95, Math.abs(dy * 0.985 + dz * 0.174)));
      if (flat > 0.02) s.streak(x, y, z, x - dx * 2.1 * beat, y - dy * 2.1 * beat, z - dz * 2.1 * beat, 0.6 * near, 5 * flat, 2.7 * flat, 0.9 * flat);
      s.disc(x - dx * 0.2, y - dy * 0.2, z - dz * 0.2, 0.85 * near, 4 * dim, 2.6 * dim, 1.3 * dim);
    }
    this.trails.end();
    models.end();
    this.ground(s, calm);
    this.dust?.brighten(1 + DUST_AT_NIGHT * (1 - sun));
    this.clouds(calm, rig);
  }

  /** The great rocket has opened: seven cans fall to where the mist will rise, one in the middle and six around it. */
  private cans(s: Strokes, r: Round, u: number): void {
    const { scale } = COURSES[this.form].blast;
    const [x, y, z] = r.way.d;
    const at = (i: number, k: number): P3 => {
      const a = (i / 6) * TAU + 0.3 + h1(r.seed) * TAU;
      const out = i === 6 ? 0 : CANS * scale * k * (2 - k);
      return [x + Math.cos(a) * out, y + (0.1 + GROUND_Y - y) * k * k, z + Math.sin(a) * out];
    };
    for (let i = 0; i < 7; i++) s.shell(...at(i, Math.max(0, u - 0.05)), ...at(i, u), 0.72);
    if (u < 0.4) s.disc(x, y, z, 0.9, 2.4 * (1 - u / 0.4), 1.8 * (1 - u / 0.4), 1.1 * (1 - u / 0.4));
  }

  private ground(s: Strokes, calm: boolean): void {
    const course = COURSES[this.form];
    s.from(true);
    for (const b of this.burnt) {
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      if (b.age < 0.35) for (let i = 0; i < 10; i++) s.spark(b.x, 0.4, b.y, h(i, 1) * TAU, 3 + 5 * h(i, 2), 1 + 4 * h(i, 3), b.age, 0.2 + 0.15 * h(i, 4), GROUND_Y, 0.05, 3, 1.7, 0.7);
      if (b.age < 0.08 && !calm) s.disc(b.x, 0.5, b.y, 1.3, 3, 2.3, 1.5);
      if (b.fire < 0) continue;
      const [long, wide] = course.kill;
      const c = Math.cos(b.angle);
      const n = Math.sin(b.angle);
      this.stage.scars.put(b, b.fire, b.x, b.y, long * 1.02, wide * 1.02, b.angle, 0.96 * smoothstep(0.05, 0.45, b.fire) * (1 - smoothstep(SCAR.from, SCAR.gone, b.fire)), this.glow(b), h(1, 6));
      if (b.fire > FIRES.from) for (let n = 0; n < FIRES.n; n++) {
        const [x, y, burns] = this.ember(b, n);
        if (burns > 0.02) for (let i = 0; i < 12; i++) {
          const age = (b.fire * (0.9 + 0.3 * h(i, 51 + n)) + h(i, 61 + n)) % 1;
          const k = 1.5 * burns * (1 - age) * smoothstep(0, 0.15, age);
          s.fire(x + (h(i, 71 + n) - 0.5) * 1.5, GROUND_Y + 0.15 + 1.1 * age, y + (h(i, 81 + n) - 0.5) * 1.1 - 0.25 * age, (0.62 - 0.42 * age) * (0.6 + 0.4 * burns), 1.7 * k, 0.62 * k, 0.1 * k, 0.4 * k, h(i, 91 + n) * TAU + age, i * 7 + n);
        }
      }
      // Clods fly where the fire is: along the lane one after the other.
      const lane = this.form === 'long' ? long : 0;
      for (let i = 0; i < 90; i++) {
        const along = lane * (1.3 * h(i, 31) - 0.65);
        s.fragment(b.x + c * along, 0.2, b.y + n * along, GROUND_Y, b.seed, i, b.fire - (lane > 0 ? 0.42 * (along / lane + 0.65) : 0), CLODS);
      }
      if (b.fire < 1.3) for (let i = 0; i < 26; i++) s.spark(b.x + (h(i, 21) - 0.5) * 3, 0.4, b.y + (h(i, 22) - 0.5) * 3, h(i, 23) * TAU, 5 + 9 * h(i, 24), 4 + 8 * h(i, 25), b.fire, 0.5 + 0.8 * h(i, 26), GROUND_Y, 0.06, 3.6, 1.6, 0.45);
      // Grit leaps up along the front as it passes.
      if (b.fire < 2.2) for (let i = 0; i < 70; i++) {
        const a = ((i + 0.5) / 70) * TAU + h(i, 13) * 0.1;
        const at = 5.4 + (RING.reach - 6.5) * h(i, 14);
        const age = b.fire - RING.seconds * (at / RING.reach) ** 1.3;
        if (age > 0) s.fragment(b.x + Math.cos(a) * at, GROUND_Y, b.y + Math.sin(a) * at, GROUND_Y, b.seed, 100 + i, age, GRIT, { angle: a, spread: 0.5 });
      }
    }
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  private clouds(calm: boolean, rig: LightRig): void {
    const course = COURSES[this.form];
    const { put } = this;
    let any = false;
    this.rings.begin();
    for (const b of this.burnt) if (b.fire > 0 && b.fire < RING.seconds) this.rings.put(b.x, GROUND_Y + 0.4, b.y, front(b.fire), RING.reach, h1(b.seed));
    any = this.rings.end() || any;
    if (this.dust) {
      this.dust.begin();
      for (const b of this.burnt) if (b.fire > 0) {
        // In the bake the wall stands at the lower edge of the map; mirrored, left and right of it change places.
        const mirrored = b.seed % 2 === 1;
        Object.assign(put, { x: b.x, y: GROUND_Y, z: b.y, outside: 1, scale: Math.max(0.6, Math.min(1.15, b.wall.away / WALL_AWAY)), turn: b.wall.angle + Math.PI / 2 - (mirrored ? Math.PI : 0), mirrored, t: DUST.ignite + b.fire, fade: b.strong ? 1 : 0.85, bright: 1, own: -1, calm });
        this.dust.put(put);
      }
      any = this.dust.end() || any;
    }
    if (this.blasts) {
      this.blasts.begin();
      for (const [i, b] of this.burnt.entries()) {
        const t = this.time(b);
        if (t > 13) continue;
        // Its smoke drifts away from the base.
        const turned = this.form === 'long' ? b.angle : b.wall.angle + Math.PI;
        Object.assign(put, { x: b.x, y: GROUND_Y, z: b.y, outside: 3, scale: course.blast.scale, turn: turned, mirrored: b.seed % 2 === 0, t, fade: 1, bright: b.strong ? 1 : 0.5, own: i > 5 ? -1 : rig.place(760 + i), calm });
        this.blasts.put(put);
      }
      any = this.blasts.end() || any;
    }
    if (this.muzzle) {
      this.muzzle.begin();
      const { muzzle } = course;
      for (const [i, g] of this.guns.entries()) {
        if (g.since < 0 || g.since > 4) continue;
        const angle = g.angle + g.aim;
        // The bakes lie on their own ground, which here is the deck or, for what leaves over the wall, a little above it.
        Object.assign(put, { x: g.x + Math.cos(angle) * muzzle.ahead, y: muzzle.up, z: g.y + Math.sin(angle) * muzzle.ahead, outside: false, scale: muzzle.scale, turn: muzzle.way > 0 ? angle : angle + Math.PI, mirrored: i % 2 === 1, t: g.since, fade: 0.8, bright: 1, own: rig.place(740 + i), calm });
        this.muzzle.put(put);
      }
      any = this.muzzle.end() || any;
    }
    this.wide = any;
  }

  dispose(): void {
    this.gone = true;
    this.models.removeFromParent();
    this.models.dispose();
    this.trails.dispose();
    this.rings.dispose();
    this.blasts?.dispose();
    this.muzzle?.dispose();
    this.dust?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
const h1 = (seed: number): number => hash2(seed, 7, 77);
