/**
 * The autocannon, on trial: how it follows a target and settles on it, and what each shot does to the gun, the air and
 * whoever is hit. For looking only (tools/range/packs/autocannon.ts): every number here is about the picture.
 * It is meant to stand on a wall in numbers: one instanced body, everything else out of the game's own pooled strokes.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { MonsterView, Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import type { Vec3 } from '../gl/geo';
import { SHAPE } from '../gl/sprites';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { BODIES, build, pose, type CannonForm } from '../models/kit/autocannon.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { LAMPS, SWING, type Tier } from '../tiers';

const TAU = Math.PI * 2;
/** Seconds between two shots, and how far it reaches in tiles. [director, for testing] */
const EVERY = 0.25;
const RANGE = 15;
/** The spring it turns on: heavier than the basic turret's (show.ts, GUN). It fires only when it has settled this closely. */
const AIM = { turn: 13, damp: 0.78, most: 3.4, settled: 0.045, still: 0.5, look: 0.1 };
const WAKES = 0.5;
/** Tiles a second a round flies: fast, but a thing that flies. */
const ROUND = { speed: 44, head: 0.45, tail: 1.8, wide: 0.105 };
/** The flame: short and sharp; the ones to both sides come from a muzzle brake. */
const FLAME = { life: 0.05, long: 0.78, wide: 0.3, color: [4.4, 2.75, 1.05] as const, side: 0.34 };
const GAS = { life: 0.55, puffs: 3, size: 0.17, alpha: 0.2 };
/**
 * The light on wall and ground: one glow for guns that stand together. It comes up with the first shots, hardly moves
 * with the later ones (`beat`), and sinks slowly, so that a change of target does not show in it.
 */
const GLOW = { near: 3.2, up: 0.3, down: 0.75, reach: 4.6, k: 2.1, more: 0.35, beat: 0.1, ahead: 0.75, color: new THREE.Color('#ffd9a0') };
/** How hot the barrel gets with each shot and how fast it cools: it is seen by the smoke alone. Wisps: seconds between two and how long each lives. */
const HEAT = { shot: 0.055, cools: 5, from: 0.25, after: 0.32, every: 0.11, life: 1.7 };
const CASE = { size: 0.17, life: 1.5, floor: 0.02 };
/** What a round knocks out of a black shell, and out of a bare body. */
const CHIPS: Burst = { out: [1.2, 3.4], up: [1.4, 3.4], size: [0.06, 0.15], life: 1.1, hot: 0, color: [0.085, 0.085, 0.09], tone: [0.6, 1.6] };
const HOT: Burst = { out: [2, 5], up: [1.6, 4], size: [0.035, 0.075], life: 0.8, hot: 1, glow: 0.75, color: [0.1, 0.095, 0.09], tone: [0.8, 1.2] };
const SPLINTERS: Burst = { out: [1.2, 3.6], up: [1.2, 3], size: [0.05, 0.14], life: 0.9, hot: 0, color: [0.1, 0.094, 0.088], tone: [0.7, 1.6] };
const CLODS: Burst = { out: [0.6, 2.4], up: [1.6, 3.8], size: [0.05, 0.16], life: 1.3, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.1 };
const SOIL: Vec3 = [0.27, 0.195, 0.13];
const ASH: Vec3 = [0.1, 0.096, 0.09];
const SMOKE: Vec3 = [0.3, 0.29, 0.28];
/** A round that skips off: tiles a second, seconds, how long the streak is. */
const SKIP = { speed: 26, life: 0.24, long: 1.5, up: 0.32 };
const LIFE = 1.7;

/** What becomes of a round that strikes: the firing range says so, by the game's numbers. */
export type Outcome = 'bites' | 'skips' | 'kills' | 'gone';
export interface Harm {
  /** Whether this round hits at all, asked when it leaves. */
  hits(): boolean;
  /** It is there: what it does to that one. */
  strikes(id: number, angle: number): Outcome;
  /** How many more rounds it takes, for whoever looks for the next target. */
  left(id: number): number;
  play(sound: string, at: { x: number; y: number }, power?: number): void;
}
export interface Post {
  x: number;
  y: number;
  /** Outward. */
  angle: number;
}

interface Gun extends Post {
  key: number;
  aim: number;
  turning: number;
  wake: number;
  target: number;
  look: number;
  at: { x: number; y: number };
  /** Seconds until the next beat: it fires on the beat or lets it pass, so that the hammering never stutters. */
  beat: number;
  /** Seconds since the last shot of each barrel, and which one is next. */
  since: number[];
  next: number;
  fed: number;
  heat: number;
  glow: number;
  wisp: number;
  beam: { angle: number; reach: number; level: number };
  shots: number;
}
interface Round {
  x0: number; y0: number; h0: number;
  x1: number; y1: number; h1: number;
  angle: number;
  /** Where the barrel pointed: flame and gas leave along it. */
  bore: number;
  age: number;
  flight: number;
  seed: number;
  target: number;
  inward: number;
  gun: number;
  /** Where the empty case leaves the gun. */
  port: readonly [number, number, number];
  outcome: Outcome | 'missed' | null;
}
interface Wisp { x: number; y: number; h: number; age: number; seed: number; k: number }

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Autocannon implements Guest {
  private readonly models: RigSet;
  private guns: Gun[] = [];
  private rounds: Round[] = [];
  private wisps: Wisp[] = [];
  private seeds = 1;
  private now = 0;
  private hold = 0;
  private beam = 1;
  /** For tools/range/cost.mjs. */
  readonly on: { models: RigSet; bakes: readonly { bytes: number }[] };

  constructor(stage: Stage, private readonly form: CannonForm, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 8, form }), (rig) => litRig(rig, { edge: true }));
    this.models.name = 'autocannon';
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.on = { models: this.models, bakes: [] };
    const { mouths } = BODIES[form];
    // Neighbours are out of step, as men and machines are.
    this.guns = posts.map((p, i) => ({
      ...p, key: 5000 + i, aim: p.angle, turning: 0, wake: 0, target: -1, look: 0, at: { x: p.x + Math.cos(p.angle) * 7, y: p.y + Math.sin(p.angle) * 7 },
      beat: EVERY * hash2(i, 7, 3), since: mouths.map(() => 100), next: 0, fed: 0, heat: 0, glow: 0, wisp: 0, beam: { angle: p.angle, reach: SWING.idle, level: 0 }, shots: 0,
    }));
  }

  ready(): boolean {
    return true;
  }
  over(): boolean {
    return false;
  }
  fire(): void {
    this.hold = 0;
  }
  /** They hold their fire for so many seconds. */
  wind(seconds: number): void {
    this.hold = seconds;
  }
  adapt(tier: Tier): void {
    this.beam = tier.beam;
  }

  // ---- what happens

  update(dt: number, board: Board, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    this.hold -= dt;
    for (const g of this.guns) this.serve(g, dt, board.b.leverDown, show);
    for (const r of this.rounds) {
      r.age += dt;
      if (r.outcome === null && r.age >= r.flight) this.land(r, show);
    }
    this.rounds = this.rounds.filter((r) => r.age < LIFE);
    for (const w of this.wisps) w.age += dt;
    this.wisps = this.wisps.filter((w) => w.age < HEAT.life);
  }

  /** Whom it takes next: the nearest, but rather one it need not turn far for, and not one that the others are done with. */
  private choose(g: Gun, show: Show): number {
    let best = -1;
    let least = Infinity;
    for (const [id, m] of show.monsters) {
      const far = Math.hypot(m.x - g.x, m.y - g.y);
      if (far > RANGE || far < 1) continue;
      const a = Math.atan2(m.y - g.y, m.x - g.x);
      if (Math.abs(turnTo(g.angle, a)) > 1.75) continue;
      const others = this.guns.reduce((n, o) => n + (o !== g && o.target === id ? 1 : 0), 0) + this.rounds.reduce((n, r) => n + (r.target === id && r.outcome === null ? 1 : 0), 0);
      const cost = far + 3.5 * Math.abs(turnTo(g.aim, a)) + (others >= this.harm.left(id) ? 30 : 2.5 * others) - (id === g.target ? 3 : 0);
      if (cost < least) {
        least = cost;
        best = id;
      }
    }
    return best;
  }

  private serve(g: Gun, dt: number, awake: boolean, show: Show): void {
    g.wake = Math.max(0, Math.min(1, g.wake + (awake ? dt : -dt) / WAKES));
    g.since = g.since.map((s) => s + dt);
    const last = Math.min(...g.since);
    g.heat *= Math.exp(-dt / HEAT.cools);
    // The feed steps on once for each shot, right after it.
    g.fed = g.shots === 0 ? 0 : g.shots - 1 + smoothstep(0.03, 0.14, last);
    g.look -= dt;
    if (g.look <= 0 || !show.monsters.has(g.target)) {
      g.look = AIM.look;
      g.target = awake ? this.choose(g, show) : -1;
    }
    const m = show.monsters.get(g.target);
    if (m) g.at = this.lead(g, m);
    const want = m ? Math.atan2(g.at.y - g.y, g.at.x - g.x) : awake ? g.aim : g.angle;
    const parts = Math.max(1, Math.ceil(dt * 120));
    for (let i = 0; i < parts; i++) {
      const h = dt / parts;
      g.turning += (AIM.turn * AIM.turn * turnTo(g.aim, want) - 2 * AIM.damp * AIM.turn * g.turning) * h;
      g.turning = Math.max(-AIM.most, Math.min(AIM.most, g.turning));
      g.aim += g.turning * h;
    }
    g.beat -= dt;
    if (g.beat <= 0) {
      const late = -g.beat;
      g.beat += EVERY;
      const settled = Math.abs(turnTo(g.aim, want)) < AIM.settled && Math.abs(g.turning) < AIM.still;
      if (m && g.wake >= 1 && this.hold <= 0 && settled) this.shoot(g, Math.max(0, Math.min(dt, late)));
    }
    const fires = last < EVERY * 1.6;
    g.glow += ((fires ? 1 : 0) - g.glow) * (1 - Math.exp(-dt / (fires ? GLOW.up : GLOW.down)));
    // A hot barrel smokes once it rests.
    g.wisp -= dt;
    if (last > HEAT.after && g.heat > HEAT.from && g.wisp <= 0) {
      g.wisp = HEAT.every;
      const { mouths, up } = BODIES[this.form];
      const mouth = mouths[(this.seeds + 1) % mouths.length] as { ahead: number; side: number };
      this.wisps.push({ ...this.place(g, mouth.ahead - 0.03, mouth.side), h: WALL_H + up + 0.03, age: 0, seed: this.seeds++, k: Math.min(1, g.heat * 1.5) * Math.exp(-(last - HEAT.after) / 1.6) });
      if (this.wisps.length > 160) this.wisps.shift();
    }
    this.follow(g, m, dt);
  }

  private follow(g: Gun, m: MonsterView | undefined, dt: number): void {
    const { beam } = g;
    const ease = Math.min(1, dt * SWING.ease);
    beam.angle += Math.max(-SWING.turn * 1.6 * dt, Math.min(SWING.turn * 1.6 * dt, turnTo(beam.angle, m ? Math.atan2(m.y - g.y, m.x - g.x) : g.aim)));
    beam.reach += ((m ? Math.max(SWING.near, Math.hypot(m.x - g.x, m.y - g.y)) : SWING.idle) - beam.reach) * ease;
    beam.level += ((m ? 1 : 0) * g.wake - beam.level) * ease;
  }

  /** Where it will be when the round is there. */
  private lead(g: Gun, m: MonsterView): { x: number; y: number } {
    const t = Math.hypot(m.x - g.x, m.y - g.y) / ROUND.speed;
    const v = m.act === 'walk' ? 2.4 : 0;
    return { x: m.x + Math.cos(m.want) * v * t, y: m.y + Math.sin(m.want) * v * t };
  }
  /** A place on the gun, on the map. */
  private place(g: Gun, ahead: number, side: number): { x: number; y: number } {
    const c = Math.cos(g.aim);
    const s = Math.sin(g.aim);
    return { x: g.x + c * ahead - s * side, y: g.y + s * ahead + c * side };
  }

  private shoot(g: Gun, late: number): void {
    const { mouths, up, port } = BODIES[this.form];
    const mouth = mouths[g.next] as { ahead: number; side: number };
    const seed = this.seeds++;
    const h = (k: number): number => hash2(seed, k, 11);
    const hit = this.harm.hits();
    const from = this.place(g, mouth.ahead, mouth.side);
    // A miss goes wide or short, and into the ground.
    const wide = hit ? (h(1) - 0.5) * 0.22 : (h(1) > 0.5 ? 1 : -1) * (0.35 + 0.6 * h(2));
    const deep = hit ? 0 : (h(3) - 0.35) * 2.2;
    const a = Math.atan2(g.at.y - from.y, g.at.x - from.x);
    const to = { x: g.at.x + Math.cos(a) * deep - Math.sin(a) * wide, y: g.at.y + Math.sin(a) * deep + Math.cos(a) * wide };
    const side = port.side * (mouths.length > 1 ? Math.sign(mouth.side) : 1);
    const out = this.place(g, port.ahead, side);
    this.rounds.push({
      x0: from.x, y0: from.y, h0: WALL_H + up, x1: to.x, y1: to.y, h1: GROUND_Y + (hit ? 0.34 + 0.16 * h(4) : 0.02), angle: Math.atan2(to.y - from.y, to.x - from.x),
      bore: g.aim, age: late, flight: Math.max(0.03, Math.hypot(to.x - from.x, to.y - from.y) / ROUND.speed), seed, target: hit ? g.target : -1, inward: g.angle + Math.PI, gun: this.guns.indexOf(g), port: [out.x, out.y, WALL_H + port.up], outcome: null,
    });
    if (this.rounds.length > 200) this.rounds.shift();
    g.since[g.next] = late;
    g.next = (g.next + 1) % mouths.length;
    g.shots++;
    g.heat = Math.min(1, g.heat + HEAT.shot);
    this.harm.play(`${this.form}`, g, 0.8 + 0.2 * h(5));
  }

  private land(r: Round, show: Show): void {
    if (r.target < 0) {
      r.outcome = 'missed';
      this.harm.play('earth', { x: r.x1, y: r.y1 }, 0.6);
      return;
    }
    const m = show.monsters.get(r.target);
    r.outcome = m ? this.harm.strikes(r.target, r.angle) : 'gone';
    if (!m || r.outcome === 'gone') {
      r.outcome = 'missed';
      r.h1 = GROUND_Y + 0.02;
      return;
    }
    r.x1 = m.x + (hash2(r.seed, 6, 11) - 0.5) * 0.2;
    r.y1 = m.y + (hash2(r.seed, 7, 11) - 0.5) * 0.2;
    // The blow is seen in whoever takes it.
    const push = r.outcome === 'skips' ? 0.05 : r.outcome === 'bites' ? 0.17 : 0.3;
    m.flash = r.outcome === 'skips' ? 0.2 : 0.6;
    m.kx += Math.cos(r.angle) * push;
    m.ky += Math.sin(r.angle) * push;
    m.driven = r.angle;
    this.harm.play(r.outcome === 'skips' ? 'skip' : 'bite', { x: r.x1, y: r.y1 }, 0.7);
  }

  // ---- its light

  light(rig: LightRig, calm: boolean): void {
    // Guns that stand together light the ground together: one lamp for all of them, in their middle.
    const left = this.guns.filter((g) => g.glow > 0.01);
    while (left.length > 0) {
      const first = left.shift() as Gun;
      const group = [first];
      for (let i = left.length - 1; i >= 0; i--) if (Math.hypot((left[i] as Gun).x - first.x, (left[i] as Gun).y - first.y) < GLOW.near) group.push(...left.splice(i, 1));
      let [sum, x, y, beat] = [0, 0, 0, 0];
      for (const g of group) {
        const p = this.place(g, BODIES[this.form].mouths[0]!.ahead + GLOW.ahead, 0);
        sum += g.glow;
        x += p.x * g.glow;
        y += p.y * g.glow;
        beat += Math.exp(-Math.min(...g.since) / 0.06);
      }
      // The more guns, the smaller the share of one beat in their light.
      const k = GLOW.k * Math.min(1, sum) * (1 + GLOW.more * (Math.max(1, sum) - 1)) * (1 + (calm ? 0 : GLOW.beat) * (beat / group.length));
      rig.flash(x / sum, WALL_H + 0.35, y / sum, GLOW.reach + 0.5 * (group.length - 1), GLOW.color, k * (calm ? 0.7 : 1));
    }
    const { lamp } = BODIES[this.form];
    for (const g of this.guns) {
      const { beam } = g;
      const level = beam.level * (SWING.day + (1 - SWING.day) * this.beam);
      if (level < 0.02) continue;
      const at = this.place(g, lamp[0], lamp[2]);
      const c = Math.cos(beam.angle);
      const s = Math.sin(beam.angle);
      rig.cone(g.key, at.x + c * SWING.out, WALL_H + lamp[1], at.y + s * SWING.out, g.x + c * beam.reach, GROUND_Y + 0.2, g.y + s * beam.reach, LAMPS.search, level, 2);
    }
  }

  // ---- the picture of it

  draw(s: Strokes, at: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    this.models.begin();
    for (const g of this.guns) pose(this.models, this.form, { x: g.x, y: WALL_H + 0.01, z: g.y, aim: g.aim, wake: g.wake, beam: g.beam.angle, lit: g.beam.level, since: g.since, fed: g.fed }, this.now);
    this.models.end();
    for (const r of this.rounds) {
      this.leaves(s, r, at.sun, at.calm);
      if (r.outcome === null) this.flies(s, r);
      else this.arrives(s, r, r.age - r.flight, at.ground, at.sun);
    }
    s.from(false);
    for (const w of this.wisps) {
      const k = w.age / HEAT.life;
      const h = (n: number): number => hash2(w.seed, n, 17);
      const curl = 0.05 * Math.sin(w.age * 4 + w.seed) * k;
      // A thread that widens as it rises and goes with the wind.
      const alpha = 0.3 * w.k * smoothstep(0, 0.08, k) * (1 - k) ** 1.5;
      const [x, y, z, size] = [w.x + 0.42 * w.age * k + curl, w.h + 0.6 * w.age, w.y - 0.22 * w.age * k + curl * h(2), 0.09 + 0.42 * k];
      s.smoke(x, y, z, size, SMOKE, 1, alpha, h(3) * TAU, w.seed, 0.8);
      if (at.sun < 0.9) s.fire(x, y, z, size, 0.05 * (1 - at.sun), 0.047 * (1 - at.sun), 0.043 * (1 - at.sun), alpha, h(3) * TAU, w.seed);
    }
  }

  /** At the gun: the flame, a breath of gas, the empty case. */
  private leaves(s: Strokes, r: Round, sun: number, calm: boolean): void {
    const a = r.age;
    const c = Math.cos(r.bore);
    const n = Math.sin(r.bore);
    const h = (k: number): number => hash2(r.seed, k, 19);
    const { brake } = BODIES[this.form];
    s.from(false);
    if (a < FLAME.life) {
      const k = (1 - smoothstep(0.4, 1, a / FLAME.life)) * (calm ? 0.45 : 1) * (0.85 + 0.3 * h(1));
      const long = FLAME.long * (0.7 + 0.5 * h(2)) * (brake ? 0.8 : 1);
      const [red, green, blue] = FLAME.color;
      s.streak(r.x0 - c * 0.05, r.h0, r.y0 - n * 0.05, r.x0 + c * long, r.h0, r.y0 + n * long, FLAME.wide, red * k, green * k, blue * k, SHAPE.flame);
      if (brake) for (const side of [-1, 1]) {
        const w = r.bore + side * (1.75 + 0.35 * h(3 + side));
        const far = FLAME.side * (0.8 + 0.4 * h(4 + side));
        s.streak(r.x0 - c * 0.09, r.h0, r.y0 - n * 0.09, r.x0 - c * 0.09 + Math.cos(w) * far, r.h0, r.y0 - n * 0.09 + Math.sin(w) * far, 0.2, red * k * 0.42, green * k * 0.32, blue * k * 0.2, SHAPE.flame);
      }
    }
    if (a < GAS.life) for (let i = 0; i < GAS.puffs; i++) {
      const k = a / GAS.life;
      const side = brake && i > 0 ? (i === 1 ? 1 : -1) : 0;
      const w = side ? r.bore + side * 1.3 : r.bore + (h(6) - 0.5) * 0.3;
      const d = (side ? 0.1 : 0.22 + 0.16 * i) + (side ? 0.34 : 0.62) * (1 - (1 - k) ** 3);
      s.smoke(r.x0 + Math.cos(w) * d, r.h0 + 0.04 + 0.25 * k, r.y0 + Math.sin(w) * d, GAS.size * (0.7 + 1.9 * k), SMOKE, 0.55 + 0.45 * sun, GAS.alpha * (1 - k) ** 1.6 * smoothstep(0, 0.05, a), h(8 + i) * TAU, r.seed + i, 1);
    }
    // It falls to the inside, down on the deck.
    s.casing(r.port[0], r.port[2], r.port[1], CASE.floor, r.inward, r.seed, a - 0.04, CASE.life, CASE.size, 1.15);
  }

  /** On its way: a short bright head, and behind it a longer, darker tail that thins out. */
  private flies(s: Strokes, r: Round): void {
    const dx = r.x1 - r.x0;
    const dy = r.h1 - r.h0;
    const dz = r.y1 - r.y0;
    const way = Math.hypot(dx, dy, dz) || 1;
    const u = Math.min(1, r.age / r.flight + 0.35 / way);
    const at = (v: number): [number, number, number] => [r.x0 + dx * v, r.h0 + dy * v, r.y0 + dz * v];
    s.from(true);
    s.streak(...at(Math.max(0, u - ROUND.tail / way)), ...at(u), ROUND.wide * 0.9, 1.5, 0.72, 0.2);
    s.streak(...at(Math.max(0, u - ROUND.head / way)), ...at(u), ROUND.wide * 1.5, 4.6, 3.3, 1.55);
  }

  private arrives(s: Strokes, r: Round, b: number, ground: number, sun: number): void {
    const h = (k: number, i = 0): number => hash2(r.seed + i * 0.37, k, 23);
    const [x, z] = [r.x1, r.y1];
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    s.from(true);
    if (r.outcome === 'missed') {
      // Earth leaps up, leaning on along the way of the round.
      if (b < 0.75) for (let i = 0; i < 4; i++) {
        const k = b / 0.75;
        const up = (0.35 + 0.28 * i) * (1 - (1 - k) ** 2.4);
        s.smoke(x + c * up * 0.7 + (h(1, i) - 0.5) * 0.16, ground + 0.1 + up, z + n * up * 0.7 + (h(2, i) - 0.5) * 0.16, 0.2 + 0.1 * i + 0.4 * k, SOIL, 0.75 + 0.35 * h(3, i), 0.6 * (1 - k) ** 1.4 * smoothstep(0, 0.04, b), h(4, i) * TAU, r.seed + i, 0.3);
      }
      for (let i = 0; i < 5; i++) s.fragment(x, ground + 0.05, z, ground, r.seed, i, b, CLODS, { angle: r.angle, spread: 1.8 });
      return;
    }
    const y = r.h1 + 0.12;
    if (r.outcome === 'skips') {
      // It glances off and flies on, up and aside: a line that one can follow.
      const side = h(5) > 0.5 ? 1 : -1;
      if (b < SKIP.life) {
        const k = 1 - b / SKIP.life;
        const a = r.angle + side * (0.35 + 0.55 * h(6));
        const [from, to] = [Math.max(0, b * SKIP.speed - SKIP.long * (0.5 + 0.5 * k)), b * SKIP.speed + 0.1];
        s.streak(x + Math.cos(a) * from, y + from * SKIP.up, z + Math.sin(a) * from, x + Math.cos(a) * to, y + to * SKIP.up, z + Math.sin(a) * to, 0.1, 3.6 * k, 2.1 * k, 0.75 * k);
      }
      for (let i = 0; i < 4; i++) s.spark(x, y, z, r.angle + side * (0.2 + 1.1 * h(7, i)), 3 + 4 * h(8, i), 1.4 + 1.6 * h(9, i), b, 0.16 + 0.16 * h(10, i), ground, 0.045, 3.4, 2, 0.8);
      s.fragment(x, y, z, ground, r.seed, 0, b, CHIPS, { angle: r.angle - side * 1.8, spread: 1 });
      return;
    }
    if (r.outcome === 'bites') {
      if (b < 0.045) s.disc(x, y + 0.05, z, 0.17, 3.2 * (1 - b / 0.045), 1.9 * (1 - b / 0.045), 0.7 * (1 - b / 0.045));
      // Black pieces of the shell, and splinters of the round that are still hot, thrown back and to the sides.
      for (let i = 0; i < 5; i++) s.fragment(x, y, z, ground, r.seed, i, b, CHIPS, { angle: r.angle + Math.PI, spread: 3.4 });
      for (let i = 0; i < 4; i++) s.fragment(x, y, z, ground, r.seed + 0.5, i, b, HOT, { angle: r.angle + Math.PI, spread: 2.6 });
      for (let i = 0; i < 5; i++) s.spark(x, y, z, r.angle + Math.PI + (h(11, i) - 0.5) * 2.6, 2.4 + 4 * h(12, i), 1.6 + 2 * h(13, i), b, 0.16 + 0.2 * h(14, i), ground, 0.05, 3.6, 1.8, 0.5);
    } else for (let i = 0; i < 5; i++) s.fragment(x, y, z, ground, r.seed, i, b, SPLINTERS, { angle: r.angle, spread: 1.5 });
    if (b < 0.45) for (let i = 0; i < 2; i++) {
      const k = b / 0.45;
      s.smoke(x + c * b * 0.9 + (h(15, i) - 0.5) * 0.24, y + k * 0.3, z + n * b * 0.9 + (h(16, i) - 0.5) * 0.24, 0.22 + k * 0.45, ASH, 1 + 0.5 * sun, 0.5 * (1 - k), h(17, i) * TAU, r.seed + i, 0.5);
    }
  }

  dispose(): void {
    this.models.removeFromParent();
    this.models.dispose();
  }
}
