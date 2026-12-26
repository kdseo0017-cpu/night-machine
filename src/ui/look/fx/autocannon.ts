/**
 * The autocannon, on trial: a rotary gun of six barrels (docs/DECISIONS.md, addendum 47). How it follows a target, spins up
 * and settles, and what its fire does to the gun, the air and whoever is hit. For looking only (tools/range/packs/autocannon.ts):
 * every number here is about the picture. It is a regular turret and stands on a wall in numbers: one instanced body,
 * everything else out of the game's own pooled strokes. [All numbers but the shots a second: Claude, for testing]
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
import { BODY, build, pose } from '../models/kit/autocannon.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { LAMPS, SWING, type Tier } from '../tiers';

const TAU = Math.PI * 2;
/** Seconds between two shots: twelve a second, and how far it reaches in tiles. [for testing] */
export const EVERY = 1 / 12;
const RANGE = 15;
/** It stands in the second row, high up: whoever is closer than this is under its barrels, and left to the small turrets as long as there is another. */
const UNDER = 3.4;
/** The spring it turns on: heavier than the basic turret's (show.ts, GUN). It fires only when it has settled this closely. */
const AIM = { turn: 9.5, damp: 0.86, most: 3, settled: 0.15, still: 2.2, look: 0.1 };
/** The bundle: seconds to come up to speed and to run down; it fires from `ready` of its full speed on. A barrel passes for each shot. */
const SPIN = { up: 0.25, down: 0.5, ready: 0.99, stays: 0.4 };
/** Half the cone in which the rounds leave, in radians. */
const SPREAD = 0.022;
const WAKES = 0.5;
/**
 * Tiles a second a round flies: fast, but a thing that flies. Each shot is seen as two streaks: a bright one with its tail,
 * and `gap` tiles behind it a thin one, a little beside it. What they flew through glows on for a moment, `trace` tiles
 * long, so that the eye sees one stream.
 */
const ROUND = { speed: 23, head: 0.7, tail: 1.9, wide: 0.13, gap: [0.75, 1.25] as const, aside: 0.07, trace: 6 };
/**
 * A round that hits is gone: it ends on the near side of the body, `near` tiles before its middle. One that misses goes
 * into the ground beside its target or just behind it, never more than `past` tiles on, and never through another body:
 * whoever stands in its line, so close to it, takes it; it rather picks one it has a free line to. A row of misses walks along with the fire. [director, 2026-12-26; numbers: Claude, for testing]
 */
const ENDS = { near: 0.26, body: 0.3, aside: [0.56, 0.76] as const, past: 0.85, row: 6, on: 0.9, bounce: 0.14, blocked: 4 };
/**
 * The fire at the muzzle, ragged and small: each round leaves another barrel, with a few tongues of its own that differ in
 * length, side and heat, and a few more through the holes of the clamp, mostly on one side. Never the same twice, never a star.
 */
const FLAME = { life: 0.1, tongues: [2, 4] as const, long: [0.18, 0.95] as const, lean: 1, wide: [0.1, 0.24] as const, color: [3.6, 2.05, 0.7] as const, jets: [2, 4] as const, side: [0.14, 0.5] as const, steady: 0.6 };
const GAS = { life: 0.7, size: 0.24, alpha: 0.13 };
/**
 * The light on wall, ground and monsters: one glow for guns that stand together, before their mouths, so that it reaches out
 * over the desert. It comes up with the first shots and then stays; it breathes and does not blink; it sinks slowly, so that
 * a change of target does not show in it. `halo` = the glow at the mouth itself.
 */
const GLOW = { near: 4.2, up: 0.25, down: 0.75, reach: 11, k: 30, more: 0.25, breath: 0.14, ahead: 1.5, over: 1.8, color: new THREE.Color('#ffd9a0'), halo: { size: 1.9, core: 0.62 } };
/** How hot the barrels get with each shot and how fast they cool: seen by the smoke, and by a dull glow after long fire. Wisps: seconds between two and how long each lives. */
const HEAT = { shot: 0.026, cools: 6, from: 0.2, after: 0.2, until: 1.5, every: 0.09, life: 2.2, firing: 0.2 };
/**
 * The empty cases stay for a while: some on the block of wall round the gun, the others on the deck at its foot. `near` and
 * `far` = how hard they are thrown for that. From five guns on every other one is enough: the whole base shares the pool.
 */
const CASE = { size: 0.15, life: 5, floor: 0.02, many: 4, stays: 0.4, near: 0.55, far: 2.3 };
/** What a round knocks out of a black shell, and out of a bare body. */
const CHIPS: Burst = { out: [1.2, 3.4], up: [1.4, 3.4], size: [0.06, 0.15], life: 1.1, hot: 0, color: [0.085, 0.085, 0.09], tone: [0.6, 1.6] };
const HOT: Burst = { out: [2, 5], up: [1.6, 4], size: [0.035, 0.075], life: 0.8, hot: 1, glow: 0.75, color: [0.1, 0.095, 0.09], tone: [0.8, 1.2] };
const PIECES: Burst = { out: [0.9, 3], up: [1.6, 3.6], size: [0.09, 0.22], life: 1.5, hot: 0, color: [0.1, 0.094, 0.088], tone: [0.7, 1.6] };
const CLODS: Burst = { out: [0.6, 2.4], up: [1.6, 3.8], size: [0.05, 0.16], life: 1.3, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.1 };
const SOIL: Vec3 = [0.27, 0.195, 0.13];
const ASH: Vec3 = [0.1, 0.096, 0.09];
const SMOKE: Vec3 = [0.3, 0.29, 0.28];
/** A round that glances off, in a short bright line: tiles a second, seconds, how long the streak is. */
const SKIP = { speed: 17, life: 0.11, long: 0.7, up: 0.5 };
/** The spark on whoever is struck: small, sharp, short. */
const SPARK = { size: 0.46, life: 0.1 };
const LIFE = 1.4;

/** What becomes of a round that strikes: the firing range says so, by the game's numbers. */
export type Outcome = 'bites' | 'skips' | 'kills' | 'gone';
export interface Harm {
  /** Whether this round hits at all, asked when it leaves. */
  hits(): boolean;
  /** It is there: what it does to that one. */
  strikes(id: number, angle: number): Outcome;
  /** How many more rounds it takes, for whoever looks for the next target. */
  left(id: number): number;
  /** 0-1: how much of it has been knocked off. */
  worn(id: number): number;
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
  /** Seconds since the last shot; the bundle: share of its full speed, and turns so far. */
  since: number;
  speed: number;
  spin: number;
  rest: number;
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
  outcome: Outcome | 'missed' | null;
}
interface Case { x: number; y: number; h: number; turn: number; floor: number; far: number; seed: number; age: number }
interface Wisp { x: number; y: number; h: number; age: number; seed: number; k: number }

const turnTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Autocannon implements Guest {
  private readonly models: RigSet;
  private guns: Gun[] = [];
  private rounds: Round[] = [];
  private wisps: Wisp[] = [];
  private cases: Case[] = [];
  private missed = 0;
  private seeds = 1;
  private now = 0;
  private hold = 0;
  private beam = 1;
  /** For tools/range/cost.mjs. */
  readonly on: { models: RigSet; bakes: readonly { bytes: number }[] };

  constructor(stage: Stage, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 8 }), (rig) => litRig(rig));
    this.models.name = 'autocannon';
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.on = { models: this.models, bakes: [] };
    // Neighbours are out of step, as men and machines are.
    this.guns = posts.map((p, i) => ({
      ...p, key: 5000 + i, aim: p.angle, turning: 0, wake: 0, target: -1, look: 0, at: { x: p.x + Math.cos(p.angle) * 7, y: p.y + Math.sin(p.angle) * 7 },
      beat: EVERY * hash2(i, 7, 3), since: 100, speed: 0, spin: 0, rest: 100, fed: 0, heat: 0, glow: 0, wisp: 0, beam: { angle: p.angle, reach: SWING.idle, level: 0 }, shots: 0,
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
    for (const r of this.rounds) {
      r.age += dt;
      if (r.outcome === null && r.age >= r.flight) this.land(r, show);
    }
    this.rounds = this.rounds.filter((r) => r.age - r.flight < LIFE);
    // After the rounds that are under way, so that a new one is as old as its shot and its flame takes over in time.
    for (const g of this.guns) this.serve(g, dt, board.b.leverDown, show);
    for (const c of this.cases) c.age += dt;
    this.cases = this.cases.filter((c) => c.age < CASE.life);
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
      const cost = far + (far < UNDER ? 5 : 0) + 3.5 * Math.abs(turnTo(g.aim, a)) + 3 * Math.abs(turnTo(g.angle, a)) + (others >= this.harm.left(id) ? 30 : 2.5 * others) - (id === g.target ? 5 : 0);
      if (cost >= least) continue;
      const whole = cost + (this.inLine(show, this.place(g, BODY.mouth, 0), m, id) ? ENDS.blocked : 0);
      if (whole < least) {
        least = whole;
        best = id;
      }
    }
    return best;
  }

  private serve(g: Gun, dt: number, awake: boolean, show: Show): void {
    g.wake = Math.max(0, Math.min(1, g.wake + (awake ? dt : -dt) / WAKES));
    g.since += dt;
    const last = g.since;
    g.heat *= Math.exp(-dt / HEAT.cools);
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
    // It keeps turning for a while between two targets.
    g.rest = m && this.hold <= SPIN.up && g.wake >= 1 ? 0 : g.rest + dt;
    if (g.rest < SPIN.stays) g.speed = Math.min(1, g.speed + dt / SPIN.up);
    else g.speed *= Math.exp(-dt / SPIN.down);
    g.spin += (g.speed * dt) / EVERY / BODY.barrels;
    // The rounds in the trough run on as long as it fires.
    if (last < EVERY * 1.5) g.fed += dt / EVERY;
    g.beat -= dt;
    while (g.beat <= 0) {
      const late = -g.beat;
      g.beat += EVERY;
      const settled = Math.abs(turnTo(g.aim, want)) < AIM.settled && Math.abs(g.turning) < AIM.still;
      if (m && g.wake >= 1 && this.hold <= 0 && settled && g.speed > SPIN.ready) this.shoot(g, Math.max(0, Math.min(dt, late)), show);
    }
    const fires = last < 0.4;
    g.glow += ((fires ? 1 : 0) - g.glow) * (1 - Math.exp(-dt / (fires ? GLOW.up : GLOW.down)));
    // A hot barrel smokes once it rests.
    g.wisp -= dt;
    const firing = last <= HEAT.after;
    if (last < HEAT.until && g.heat > (firing ? 2 : 1) * HEAT.from && g.wisp <= 0) {
      g.wisp = firing ? HEAT.firing : HEAT.every;
      this.wisps.push({ ...this.place(g, BODY.mouth - 0.05, 0), h: WALL_H + BODY.up + 0.1, age: 0, seed: this.seeds++, k: Math.min(1, g.heat * 1.5) * Math.exp(-Math.max(0, last - HEAT.after) / 1.6) });
      if (this.wisps.length > 160) this.wisps.shift();
    }
    this.follow(g, m, dt);
  }

  private follow(g: Gun, m: MonsterView | undefined, dt: number): void {
    const { beam } = g;
    const ease = Math.min(1, dt * SWING.ease);
    // The lamp sits on the turret and goes where the gun goes, a little behind it.
    beam.angle += turnTo(beam.angle, g.aim) * (1 - Math.exp(-dt * 9));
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

  /** The first body on that line, not counting `but`: rounds go through nobody. */
  private inLine(show: Show, from: { x: number; y: number }, to: { x: number; y: number }, but: number): { id: number; x: number; y: number } | null {
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const c = (to.x - from.x) / far;
    const n = (to.y - from.y) / far;
    let first = far;
    let who: { id: number; x: number; y: number } | null = null;
    for (const [id, m] of show.monsters) {
      if (id === but) continue;
      const on = (m.x - from.x) * c + (m.y - from.y) * n;
      if (on <= 0 || on >= first || Math.abs((m.y - from.y) * c - (m.x - from.x) * n) > ENDS.body) continue;
      first = on;
      who = { id, x: m.x, y: m.y };
    }
    return who;
  }

  private shoot(g: Gun, late: number, show: Show): void {
    const { mouth, up, port } = BODY;
    const seed = this.seeds++;
    const h = (k: number): number => hash2(seed, k, 11);
    const hit = this.harm.hits();
    const from = this.place(g, mouth, 0);
    // Misses fall on one side for a while, each a little further on: a row that walks along with the fire.
    const step = hit ? 0 : this.missed++;
    const side = hash2(Math.floor(step / ENDS.row), 1, 37) > 0.5 ? 1 : -1;
    const wide = hit ? (h(1) - 0.5) * 0.24 : side * (ENDS.aside[0] + (ENDS.aside[1] - ENDS.aside[0]) * h(2));
    const deep = hit ? -ENDS.near : ENDS.past * Math.min(1, (step % ENDS.row) / ENDS.row + 0.16 * h(3));
    const a = Math.atan2(g.at.y - from.y, g.at.x - from.x);
    const cone = (h(7) + h(8) - 1) * SPREAD * (hit ? 0.4 : 0) * Math.hypot(g.at.x - from.x, g.at.y - from.y);
    let to = { x: g.at.x + Math.cos(a) * deep - Math.sin(a) * (wide + cone), y: g.at.y + Math.sin(a) * deep + Math.cos(a) * (wide + cone) };
    // Whoever stands under the muzzle is hit along the barrel: seen from the mouth it would be backwards, into the base.
    const under = Math.hypot(g.at.x - g.x, g.at.y - g.y) < mouth + 0.7;
    let target = hit ? g.target : -1;
    const between = under ? null : this.inLine(show, from, to, target);
    if (between) {
      target = between.id;
      to = { x: between.x - Math.cos(a) * ENDS.near, y: between.y - Math.sin(a) * ENDS.near };
    }
    const out = this.place(g, port.ahead, port.side);
    const falls = this.guns.length <= CASE.many || g.shots % 2 === 0;
    if (falls) {
      const stays = h(9) < CASE.stays;
      this.cases.push({ x: out.x, y: out.y, h: WALL_H + port.up, turn: g.angle + Math.PI - 0.75, floor: stays ? WALL_H + 0.02 : CASE.floor, far: stays ? CASE.near : CASE.far, seed, age: late - 0.04 });
    }
    this.rounds.push({
      x0: from.x, y0: from.y, h0: WALL_H + up, x1: to.x, y1: to.y, h1: GROUND_Y + (target >= 0 ? 0.3 + 0.16 * h(4) : 0.02), angle: under ? g.aim : Math.atan2(to.y - from.y, to.x - from.x),
      bore: g.aim, age: late, flight: Math.max(0.03, Math.hypot(to.x - from.x, to.y - from.y) / ROUND.speed), seed, target, outcome: null,
    });
    if (this.rounds.length > 260) this.rounds.shift();
    g.since = late;
    g.shots++;
    g.heat = Math.min(1, g.heat + HEAT.shot);
    this.harm.play('burst', g, 0.8 + 0.2 * h(5));
  }

  private land(r: Round, show: Show): void {
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    // Its target has died meanwhile: the next body on the line takes it, or the ground there.
    if (r.target >= 0 && !show.monsters.has(r.target)) {
      const next = this.inLine(show, { x: r.x1 - c * 0.3, y: r.y1 - n * 0.3 }, { x: r.x1 + c * ENDS.on, y: r.y1 + n * ENDS.on }, r.target);
      r.target = next?.id ?? -1;
    }
    const m = show.monsters.get(r.target);
    r.outcome = m ? this.harm.strikes(r.target, r.angle) : 'missed';
    if (!m || r.outcome === 'gone') {
      r.outcome = 'missed';
      r.h1 = GROUND_Y + 0.02;
      this.harm.play('earth', { x: r.x1, y: r.y1 }, 0.6);
      return;
    }
    const wide = (hash2(r.seed, 6, 11) - 0.5) * 0.3;
    r.x1 = m.x - c * ENDS.near - n * wide;
    r.y1 = m.y - n * ENDS.near + c * wide;
    // The blow is seen in whoever takes it: driven back, and jerked aside; and piece by piece it is knocked away.
    const push = r.outcome === 'skips' ? 0.045 : r.outcome === 'bites' ? 0.13 : 0.24;
    const jerk = (hash2(r.seed, 8, 11) - 0.5) * (r.outcome === 'skips' ? 0.07 : 0.2);
    m.flash = r.outcome === 'skips' ? 0.15 : 0.42;
    m.worn = this.harm.worn(r.target);
    m.kx += c * push - n * jerk;
    m.ky += n * push + c * jerk;
    m.driven = r.angle;
    this.harm.play(r.outcome === 'skips' ? 'skip' : 'bite', { x: r.x1, y: r.y1 }, 0.7);
  }

  // ---- its light

  /** Two slow swells that never quite meet: it breathes, about once a second. */
  private breath(key: number, calm: boolean): number {
    return calm ? 1 : 1 + GLOW.breath * (0.6 * Math.sin(this.now * 6.1 + key) + 0.4 * Math.sin(this.now * 9.7 + key * 2));
  }

  light(rig: LightRig, calm: boolean): void {
    // Guns that stand together light the ground together: one lamp for all of them, in their middle.
    const left = this.guns.filter((g) => g.glow > 0.01);
    while (left.length > 0) {
      const first = left.shift() as Gun;
      const group = [first];
      for (let i = left.length - 1; i >= 0; i--) if (Math.hypot((left[i] as Gun).x - first.x, (left[i] as Gun).y - first.y) < GLOW.near) group.push(...left.splice(i, 1));
      let [sum, x, y] = [0, 0, 0];
      for (const g of group) {
        const p = this.place(g, BODY.mouth + GLOW.ahead, 0);
        sum += g.glow;
        x += p.x * g.glow;
        y += p.y * g.glow;
      }
      const k = GLOW.k * Math.min(1, sum) * (1 + GLOW.more * (Math.max(1, sum) - 1));
      const waver = this.breath(first.key, calm);
      rig.flash(x / sum, WALL_H + BODY.up + GLOW.over, y / sum, GLOW.reach + 0.4 * (group.length - 1), GLOW.color, k * waver * (calm ? 0.7 : 1));
    }
    const { lamp } = BODY;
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
    for (const g of this.guns) {
      const kick = Math.exp(-g.since / 0.05) * (0.7 + 0.6 * hash2(g.shots, g.key, 5));
      pose(this.models, { x: g.x, y: WALL_H + 0.01, z: g.y, out: g.angle, aim: g.aim, wake: g.wake, beam: g.beam.angle, lit: g.beam.level, spin: g.spin, kick, fed: g.fed, heat: g.heat, dark: 1 - at.sun }, this.now);
    }
    this.models.end();
    for (const r of this.rounds) {
      this.leaves(s, r, at.sun, at.calm);
      this.flies(s, r);
      if (r.outcome !== null) this.arrives(s, r, r.age - r.flight, at.ground, at.sun);
    }
    s.from(false);
    for (const g of this.guns) if (g.glow > 0.01) {
      const k = g.glow * this.breath(g.key, at.calm) * (at.calm ? 0.5 : 1);
      const p = this.place(g, BODY.mouth + 0.12, 0);
      const { size, core } = GLOW.halo;
      s.disc(p.x, WALL_H + BODY.up + 0.05, p.y, size, 0.62 * k, 0.3 * k, 0.07 * k);
      s.disc(p.x, WALL_H + BODY.up + 0.06, p.y, core, 1.9 * k, 1.05 * k, 0.32 * k);
    }
    for (const c of this.cases) s.casing(c.x, c.h, c.y, c.floor, c.turn, c.seed, c.age, CASE.life, CASE.size, c.far);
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

  /** At the gun: the flame, a breath of gas. */
  private leaves(s: Strokes, r: Round, sun: number, calm: boolean): void {
    const a = r.age;
    const c = Math.cos(r.bore);
    const n = Math.sin(r.bore);
    const h = (k: number): number => hash2(r.seed, k, 19);
    s.from(false);
    if (a < FLAME.life) {
      // The next shot takes over before this one is out.
      const age = a / FLAME.life;
      const k = (FLAME.steady + (1 - FLAME.steady) * (1 - age)) * (calm ? 0.45 : 1);
      const [red, green, blue] = FLAME.color;
      const some = (o: readonly [number, number], u: number): number => o[0] + (o[1] - o[0]) * u;
      // The barrel that has just fired.
      const turn = h(1) * TAU;
      const [off, up] = [Math.sin(turn) * BODY.ring, Math.cos(turn) * BODY.ring];
      const drift = (h(2) - 0.5) * 0.7;
      const tongues = Math.floor(some(FLAME.tongues, h(3)) + 0.5);
      for (let i = 0; i < tongues; i++) {
        const g = (q: number): number => hash2(r.seed + i * 0.41, q, 31);
        const w = r.bore + drift + (g(1) - 0.5) * FLAME.lean;
        // Most are short, now and then one licks out; each sinks back at its own pace.
        const far = some(FLAME.long, g(2) ** 1.8) * (1 - (0.2 + 0.5 * g(3)) * age);
        const [x, y] = [r.x0 - c * 0.03 - n * (off + (g(4) - 0.5) * 0.1), r.y0 - n * 0.03 + c * (off + (g(4) - 0.5) * 0.1)];
        const m = k * (0.55 + 0.45 * g(5));
        s.streak(x, r.h0 + up, y, x + Math.cos(w) * far, r.h0 + up + 0.2 * (g(6) - 0.4) * far, y + Math.sin(w) * far, some(FLAME.wide, g(7)), red * m, green * m * (0.7 + 0.3 * g(8)), blue * m, SHAPE.flame);
      }
      const jets = Math.floor(some(FLAME.jets, h(4)) + 0.5);
      for (let i = 0; i < jets; i++) {
        const g = (q: number): number => hash2(r.seed + i * 0.37, q, 29);
        const side = (g(1) < 0.75 ? 1 : -1) * (h(5) > 0.5 ? 1 : -1);
        const at = side * (0.35 + 0.65 * g(2));
        const w = r.bore + side * (0.5 + 1 * g(7));
        const far = some(FLAME.side, g(3) ** 1.6) * (1 - 0.4 * age);
        const ahead = BODY.clamp - BODY.mouth + 0.14 * (g(4) - 0.5);
        const [x, y] = [r.x0 + c * ahead - n * at * BODY.wide, r.y0 + n * ahead + c * at * BODY.wide];
        const m = k * (0.3 + 0.35 * g(5));
        s.streak(x, r.h0 + 0.12, y, x + Math.cos(w) * far, r.h0 + 0.12, y + Math.sin(w) * far, 0.07 + 0.08 * g(6), red * m, green * m * 0.8, blue * m * 0.6, SHAPE.flame);
      }
    }
    if (a < GAS.life) {
      const k = a / GAS.life;
      const w = r.bore + (h(6) - 0.5) * 1.5;
      const d = 0.2 + 0.75 * (1 - (1 - k) ** 3);
      s.smoke(r.x0 + Math.cos(w) * d, r.h0 + 0.04 + 0.35 * k, r.y0 + Math.sin(w) * d, GAS.size * (0.7 + 2.1 * k), SMOKE, 0.55 + 0.45 * sun, GAS.alpha * (1 - k) ** 1.6 * smoothstep(0, 0.05, a), h(8) * TAU, r.seed, 1);
    }
  }

  /** On its way: a short bright head with its tail, a thin one close behind, and the air they went through. All of it ends where the round ends. */
  private flies(s: Strokes, r: Round): void {
    const dx = r.x1 - r.x0;
    const dy = r.h1 - r.h0;
    const dz = r.y1 - r.y0;
    const way = Math.hypot(dx, dy, dz) || 1;
    const h = (k: number): number => hash2(r.seed, k, 41);
    // Tiles from the muzzle.
    const now = (way * r.age) / r.flight + 0.35;
    if (now - ROUND.trace > way) return;
    const line = (from: number, to: number, aside: number, wide: number, red: number, green: number, blue: number): void => {
      const [a, b] = [Math.max(0, from) / way, Math.min(way, to) / way];
      if (b <= a) return;
      // Beside the first one at the muzzle, and at the same spot in the end.
      const [p, q] = [aside * (1 - a), aside * (1 - b)];
      s.streak(r.x0 + dx * a - (dz / way) * p, r.h0 + dy * a, r.y0 + dz * a + (dx / way) * p, r.x0 + dx * b - (dz / way) * q, r.h0 + dy * b, r.y0 + dz * b + (dx / way) * q, wide, red, green, blue);
    };
    s.from(true);
    // The trace fades from its far end on.
    for (const [k, share] of [[1, 0.5], [0.55, 0.8]] as const) line(now - ROUND.trace * k, now, 0, ROUND.wide * 0.75, 0.34 * share, 0.135 * share, 0.03 * share);
    const m = 0.8 + 0.4 * h(1);
    line(now - ROUND.tail, now, 0, ROUND.wide * 0.95, 1.6 * m, 0.76 * m, 0.2 * m);
    line(now - ROUND.head, now, 0, ROUND.wide * 1.15, 4.8 * m, 3.35 * m, 1.45 * m);
    const second = now - ROUND.gap[0] - (ROUND.gap[1] - ROUND.gap[0]) * h(2);
    const n = 0.65 + 0.5 * h(3);
    line(second - ROUND.tail * (0.5 + 0.4 * h(4)), second, (h(5) - 0.5) * 2 * ROUND.aside, ROUND.wide * 0.6, 2.3 * n, 1.2 * n, 0.32 * n);
  }

  private arrives(s: Strokes, r: Round, b: number, ground: number, sun: number): void {
    const h = (k: number, i = 0): number => hash2(r.seed + i * 0.37, k, 23);
    const [x, z] = [r.x1, r.y1];
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    s.from(true);
    if (r.outcome === 'missed') {
      // Earth leaps up, leaning on along the way of the round.
      if (b < 0.9) for (let i = 0; i < 3; i++) {
        const k = b / 0.9;
        const up = (0.32 + 0.24 * i) * (1 - (1 - k) ** 2.4);
        s.smoke(x + c * up * 0.5 + (h(1, i) - 0.5) * 0.16, ground + 0.1 + up, z + n * up * 0.5 + (h(2, i) - 0.5) * 0.16, 0.2 + 0.09 * i + 0.36 * k, SOIL, 0.75 + 0.35 * h(3, i), 0.65 * (1 - k) ** 1.4 * smoothstep(0, 0.04, b), h(4, i) * TAU, r.seed + i, 0.3);
      }
      for (let i = 0; i < 4; i++) s.fragment(x, ground + 0.05, z, ground, r.seed, i, b, CLODS, { angle: r.angle, spread: 2.2 });
      // Now and then one strikes a stone and jumps.
      if (h(20) < ENDS.bounce) this.glances(s, r, x, ground + 0.08, z, b, 1.6);
      return;
    }
    const y = r.h1 + 0.12;
    const back = r.angle + Math.PI;
    if (r.outcome === 'skips') {
      this.glances(s, r, x, y, z, b, 1);
      for (let i = 0; i < 3; i++) s.spark(x, y, z, back + (h(7, i) - 0.5) * 3.4, 2 + 3 * h(8, i), 1.4 + 1.6 * h(9, i), b, 0.1 + 0.12 * h(10, i), ground, 0.05, 4, 2.6, 1.1);
      if (b < SPARK.life * 0.7) {
        const k = 1 - b / SPARK.life / 0.7;
        s.disc(x, y, z, SPARK.size * 0.8, 3 * k, 2.2 * k, 1.2 * k);
      }
      return;
    }
    // A small sharp spark at the spot; splinters, still hot, back toward the gun and to the sides; dark pieces of the body.
    if (b < SPARK.life) {
      const k = (1 - b / SPARK.life) ** 1.4;
      s.disc(x, y, z, SPARK.size * (0.6 + 0.4 * k), 4.2 * k, 2.6 * k, 1 * k);
    }
    for (let i = 0; i < 4; i++) s.spark(x, y, z, back + (h(11, i) - 0.5) * 3, 2.4 + 3.6 * h(12, i), 1.6 + 2 * h(13, i), b, 0.12 + 0.18 * h(14, i), ground, 0.055, 3.8, 2, 0.6);
    for (let i = 0; i < 2; i++) s.fragment(x, y, z, ground, r.seed, i, b, CHIPS, { angle: back, spread: 3.4 });
    s.fragment(x, y, z, ground, r.seed + 0.5, 0, b, HOT, { angle: back, spread: 2.8 });
    // One larger piece with every round that bites; more when it breaks.
    for (let i = 0; i < (r.outcome === 'kills' ? 5 : 1); i++) s.fragment(x, y, z, ground, r.seed + 0.25, i, b, PIECES, { angle: i % 2 ? r.angle : back, spread: 3.6 });
    if (b < 0.45) for (let i = 0; i < 2; i++) {
      const k = b / 0.45;
      s.smoke(x - c * b * 0.5 + (h(15, i) - 0.5) * 0.24, y + k * 0.3, z - n * b * 0.5 + (h(16, i) - 0.5) * 0.24, 0.2 + k * 0.4, ASH, 1 + 0.5 * sun, 0.45 * (1 - k), h(17, i) * TAU, r.seed + i, 0.5);
    }
  }

  /** One short bright line, up and aside. */
  private glances(s: Strokes, r: Round, x: number, y: number, z: number, b: number, far: number): void {
    const life = SKIP.life * far;
    if (b >= life) return;
    const k = 1 - b / life;
    const a = r.angle + (hash2(r.seed, 5, 23) > 0.5 ? 1 : -1) * (0.7 + 1 * hash2(r.seed, 6, 23));
    const [from, to] = [Math.max(0, b * SKIP.speed - SKIP.long), b * SKIP.speed + 0.1];
    s.streak(x + Math.cos(a) * from, y + from * SKIP.up, z + Math.sin(a) * from, x + Math.cos(a) * to, y + to * SKIP.up, z + Math.sin(a) * to, 0.09, 4 * k, 2.5 * k, 1 * k);
  }

  dispose(): void {
    this.models.removeFromParent();
    this.models.dispose();
  }
}
