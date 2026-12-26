/**
 * The autocannon, on trial: a rotary gun of six barrels (docs/DECISIONS.md, addendum 47). How it follows a target, spins up
 * and settles, and what its fire does to the gun, the air and whoever is hit. For looking only (tools/range/packs/autocannon.ts):
 * every number here is about the picture. It is a regular turret and stands on a wall in numbers: one instanced body,
 * everything else out of the game's own pooled strokes. [All numbers but the shots a second: Claude, for testing]
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { MonsterView, Show } from '../../show';
import { PLOUGHED } from './scars';
import { GROUND_Y, WALL_H } from '../dims';
import { wind } from '../gl/wind';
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
const WAKES = 0.5;
/**
 * A curtain of fire: every shot of the rule is seen as `parts` streaks, the first of them the one that counts, the others
 * `gap` seconds behind one another (uneven) and spread over a cone of `cone` radians to either side. Tiles a second they fly;
 * they leave `apart` tiles to either side of the axis; from afar they fly faster, so that no strike is seen later than `most` seconds after its shot. Each is short and thick:
 * a core nearly white, a tail of amber. Each ends in the first body on its way, or in the ground. [director 2026-12-26, from an outside draft; for testing]
 */
const ROUND = { speed: 23, most: 0.3, parts: 4, gap: [0.012, 0.029] as const, cone: 0.061, apart: 0.17, head: [0.45, 0.85] as const, tail: [0.85, 1.5] as const, wide: [0.24, 0.36] as const };
/**
 * A round that hits is gone: it ends on the near side of the body, `near` tiles before its middle. One that misses goes
 * into the ground beside its target or just behind it, never more than `past` tiles on, and never through another body:
 * whoever stands in its line, so close to it, takes it; it rather picks one it has a free line to. `loose` = the share of the added streaks that go wide between the bodies [ops]. A row of misses walks along with the fire. [director, 2026-12-26; numbers: Claude, for testing]
 */
const ENDS = { loose: 0.22, near: 0.26, body: 0.3, aside: [0.56, 0.76] as const, past: 0.85, row: 6, on: 0.9, bounce: 0.14, blocked: 4 };
/**
 * The fire at the muzzle: large and torn. Each shot throws one great tongue that leans to a side, a few shorter ones, burning
 * gas along them, and jets through the holes of the clamp, mostly on one side. Never the same twice; never a star or a cross.
 */
const FLAME = { life: 0.12, great: [1.5, 2.3] as const, lean: [0.04, 0.42] as const, broad: [0.55, 0.95] as const, tongues: [2, 4] as const, long: [0.6, 1.6] as const, fan: 1.6, wide: [0.22, 0.46] as const, color: [2.5, 1.12, 0.26] as const, jets: [2, 4] as const, side: [0.5, 1.25] as const, gas: 5, steady: 0.62 };
/** Grey smoke of the powder, pressed out to both sides: it gathers over the first seconds of fire and drifts off. Thin enough that nobody is lost behind it. */
const GAS = { life: 2.7, out: [0.7, 1.7] as const, size: [0.4, 1.5] as const, alpha: 0.26, wind: [0.24, -0.12] as const };
/**
 * The light on wall, ground and monsters: one glow for guns that stand together, before their mouths, so that it reaches out
 * over the desert. It comes up with the first shots and then stays; it breathes and does not blink; it sinks slowly, so that
 * a change of target does not show in it. `halo` = the glow at the mouth itself.
 */
const GLOW = { near: 4.2, up: 0.25, down: 0.75, reach: 15, k: 62, more: 0.2, breath: 0.1, ahead: 1.6, over: 2.4, color: new THREE.Color('#ffdfb4'), halo: { size: 4, core: 0.75 } };
/** How hot the barrels get with each shot and how fast they cool: seen by the smoke, and by a dull glow after long fire. Wisps: seconds between two and how long each lives. */
const HEAT = { shot: 0.034, cools: 7, from: 0.2, after: 0.2, until: 3.5, every: 0.08, life: 2.4, firing: 0.12 };
/**
 * The empty cases stay for a while: some on the block of wall round the gun, the others on the deck at its foot. `near` and
 * `far` = how hard they are thrown for that. Up to `few` guns pour out two with every shot, more than `many` one with every
 * other: the whole base shares the pool.
 */
const CASE = { size: 0.17, life: 5, floor: 0.02, few: 2, many: 4, stays: 0.4, near: 0.55, far: 2.3 };
/** What a round knocks out of a black shell, and out of a bare body. */
const CHIPS: Burst = { out: [1.2, 3.4], up: [1.4, 3.4], size: [0.06, 0.15], life: 1.1, hot: 0, color: [0.085, 0.085, 0.09], tone: [0.6, 1.6] };
const HOT: Burst = { out: [2, 5], up: [1.6, 4], size: [0.035, 0.075], life: 0.8, hot: 1, glow: 0.75, color: [0.1, 0.095, 0.09], tone: [0.8, 1.2] };
const PIECES: Burst = { out: [0.9, 3], up: [1.6, 3.6], size: [0.09, 0.22], life: 1.5, hot: 0, color: [0.1, 0.094, 0.088], tone: [0.7, 1.6] };
const CLODS: Burst = { out: [0.6, 2.6], up: [2.4, 5], size: [0.06, 0.19], life: 1.4, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.1 };
const SOIL: Vec3 = [0.27, 0.195, 0.13];
const ASH: Vec3 = [0.1, 0.096, 0.09];
const SMOKE: Vec3 = [0.3, 0.29, 0.28];
/** A round that glances off, in a short bright line: tiles a second, seconds, how long the streak is. */
const SKIP = { speed: 17, life: 0.11, long: 0.7, up: 0.5 };
/** The spark on whoever is struck: small, sharp, short; and the thick splinters that leave it to the sides and back toward the gun, never on past the body. */
const SPARK = { size: 0.48, life: 0.09 };
const SPLINTER = { n: [5, 8] as const, fan: 3.3, out: [4.5, 11] as const, up: [1.2, 3.8] as const, life: [0.14, 0.32] as const, wide: 0.17 };
/**
 * Close to the muzzle there is no room for a round to fly, so its fire becomes a jet that is driven into the body [director
 * 2026-12-26]. All of it blends in between `from` and `to` tiles from the mouth, nothing switches. Every streak then lies
 * from the mouth to the body for `hold` seconds, `root` of its width at the mouth and `tip` at the body, and goes `deep`
 * tiles further into it. What it knocks out leaves behind the body along the shot, in a cone of `cone` radians: `few` of the
 * sparks, each `long` tiles. The flame leans to the sides and is `short`, the glow at the mouth sinks by `dim`, so that one
 * sees who is torn. Whoever is struck is pushed `push` times as hard, never more than `most` tiles in all, and goes down `thrown` along the shot; where it was
 * struck an ember glows for `ember.life` seconds. [for testing]
 */
const NEAR = { from: 5, to: 1, hold: 0.05, root: 0.3, tip: 0.95, bright: 0.6, deep: 0.12, least: 0.8, through: 0.3, cone: 0.5, few: 0.5, long: [0.7, 1.5] as const, fast: [9, 15] as const, life: [0.1, 0.2] as const, wide: 0.13, lean: [0.75, 1.35] as const, short: 0.45, dim: 0.65, push: 1.4, most: 0.42, thrown: 0.3, ember: { life: 0.4, size: 0.2 } };
/** 0-1: how much of a jet it is at that distance from the mouth. */
export const nearness = (tiles: number): number => 1 - smoothstep(NEAR.to, NEAR.from, tiles);
/** So many tiles before the middle of a body its rounds end: on its near side; right before the mouth so deep in it that there is `least` of a jet to see, but never behind it. */
const before = (tiles: number, near: number): number => Math.max(-NEAR.through, Math.min(ENDS.near - NEAR.deep * near, tiles - NEAR.least));
/** What a jet tears out: low and fast along the shot, so that nothing hops. */
const TORN: Burst = { out: [2.5, 6.5], up: [0.2, 1], size: [0.06, 0.18], life: 1.1, hot: 0.25, glow: 0.6, color: [0.09, 0.087, 0.085], tone: [0.6, 1.6] };
const KICKED: Burst = { out: [1.8, 5], up: [0.6, 1.8], size: [0.05, 0.15], life: 1.1, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.1 };
/** Where the fire falls the ground is ploughed up: how high the spouts leap, in tiles, and the low haze that hangs over the place for a while, thin enough to see everyone in it. */
const SPOUT = { life: 0.95, high: [0.5, 1.05] as const };
const HAZE = { life: 1.9, size: [0.6, 1.7] as const, alpha: 0.13, high: 0.22 };
/** How the gun takes it: tiles it is pushed back on its ring, and how far it trembles. */
const SHAKE = { back: 0.055, tremble: 0.022 };
/** Seconds a round is kept after it has struck; the shot itself until its smoke is gone. */
const LIFE = 1.4;
const LASTS = GAS.life;
/** Tiles before the mouth and tiles wide that its gas pushes the smoke of others, and seconds after the last shot when that is over. [Claude, for testing] */
const BREATH = { ahead: 0.7, wide: 0.42, over: 0.7 } as const;

/** What becomes of a round that strikes: the firing range says so, by the game's numbers. */
export type Outcome = 'bites' | 'skips' | 'kills' | 'gone';
export interface Harm {
  /** Whether this round hits at all, asked when it leaves. */
  hits(): boolean;
  /** It is there: what it does to that one. */
  strikes(id: number, angle: number, thrown: number): Outcome;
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
  /** How close its target is (`NEAR`), and the same eased, for the glow at the mouth. */
  near: number;
  dims: number;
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
  /** 0-1: how much of a jet its shot is (`NEAR`). */
  near: number;
  /** Tiles before the middle of whom it strikes at which it ends. */
  short: number;
  /** 0 = the shot itself, that counts; the others are only seen. */
  part: number;
  outcome: Outcome | 'missed' | null;
  /** Where it struck, seen from the middle of its target; and where that is by now. */
  spot?: { x: number; y: number };
  lit?: { x: number; y: number };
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

  constructor(private readonly stage: Stage, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 8 }), (rig) => litRig(rig));
    this.models.name = 'autocannon';
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.on = { models: this.models, bakes: [] };
    // Neighbours are out of step, as men and machines are.
    this.guns = posts.map((p, i) => ({
      ...p, key: 5000 + i, aim: p.angle, turning: 0, wake: 0, target: -1, look: 0, at: { x: p.x + Math.cos(p.angle) * 7, y: p.y + Math.sin(p.angle) * 7 },
      beat: EVERY * hash2(i, 7, 3), since: 100, speed: 0, spin: 0, rest: 100, fed: 0, heat: 0, glow: 0, wisp: 0, beam: { angle: p.angle, reach: SWING.idle, level: 0 }, shots: 0, near: 0, dims: 0,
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
      else if (r.spot && r.near > 0) {
        // The place that glows goes with the body.
        const m = show.monsters.get(r.target);
        if (m) r.lit = { x: m.x + r.spot.x, y: m.y + r.spot.y };
      }
    }
    this.rounds = this.rounds.filter((r) => r.age - r.flight < (r.part === 0 ? LASTS : LIFE));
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
      const others = this.guns.reduce((n, o) => n + (o !== g && o.target === id ? 1 : 0), 0) + this.rounds.reduce((n, r) => n + (r.part === 0 && r.target === id && r.outcome === null ? 1 : 0), 0);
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
    g.dims += (g.near - g.dims) * (1 - Math.exp(-dt / 0.12));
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

  /** Whoever stands there, or so close to it. */
  private at(show: Show, p: { x: number; y: number }, near: number): { id: number; x: number; y: number } | null {
    for (const [id, m] of show.monsters) if (Math.hypot(m.x - p.x, m.y - p.y) < near) return { id, x: m.x, y: m.y };
    return null;
  }
  /** Bare ground beside `to`, for a round that goes wide between the bodies: nobody stands there, or in the way to it. */
  private gap(show: Show, from: { x: number; y: number }, to: { x: number; y: number }, a: number, u: (q: number) => number): { x: number; y: number } | null {
    for (let k = 0; k < 4; k++) {
      const wide = (k % 2 === (u(10) > 0.5 ? 1 : 0) ? 1 : -1) * (0.45 + 0.8 * u(11 + k));
      const deep = 1.2 * u(20 + k) - 0.3;
      const p = { x: to.x + Math.cos(a) * deep - Math.sin(a) * wide, y: to.y + Math.sin(a) * deep + Math.cos(a) * wide };
      if (!this.at(show, p, 0.42) && !this.inLine(show, from, p, -1)) return p;
    }
    return null;
  }

  private shoot(g: Gun, late: number, show: Show): void {
    const { mouth, up, port } = BODY;
    const seed = this.seeds;
    this.seeds += ROUND.parts;
    const h = (k: number): number => hash2(seed, k, 11);
    const hit = this.harm.hits();
    const from = this.place(g, mouth, 0);
    // Misses fall on one side for a while, each a little further on: a row that walks along with the fire.
    const step = hit ? 0 : this.missed++;
    const side = hash2(Math.floor(step / ENDS.row), 1, 37) > 0.5 ? 1 : -1;
    const wide = hit ? (h(1) - 0.5) * 0.24 : side * (ENDS.aside[0] + (ENDS.aside[1] - ENDS.aside[0]) * h(2));
    // Whoever stands under the muzzle is hit along the barrel: seen from the mouth it would be backwards, into the base.
    const under = Math.hypot(g.at.x - g.x, g.at.y - g.y) < mouth + 0.7;
    const a = under ? g.aim : Math.atan2(g.at.y - from.y, g.at.x - from.x);
    const near = under ? 1 : nearness(Math.hypot(g.at.x - from.x, g.at.y - from.y));
    g.near = near;
    const short = before((g.at.x - from.x) * Math.cos(a) + (g.at.y - from.y) * Math.sin(a), near);
    const deep = hit ? -short : ENDS.past * Math.min(1, (step % ENDS.row) / ENDS.row + 0.16 * h(3));
    let to = { x: g.at.x + Math.cos(a) * deep - Math.sin(a) * wide, y: g.at.y + Math.sin(a) * deep + Math.cos(a) * wide };
    let target = hit ? g.target : -1;
    const between = under ? null : this.inLine(show, from, to, target);
    if (between) {
      target = between.id;
      to = { x: between.x - Math.cos(a) * short, y: between.y - Math.sin(a) * short };
    }
    const out = this.place(g, port.ahead, port.side);
    const many = this.guns.length;
    for (let i = many <= CASE.few ? 2 : many <= CASE.many || g.shots % 2 === 0 ? 1 : 0; i > 0; i--) {
      const stays = hash2(seed, 9 + 50 * i, 11) < CASE.stays;
      this.cases.push({ x: out.x, y: out.y, h: WALL_H + port.up, turn: g.angle + Math.PI - 0.75, floor: stays ? WALL_H + 0.02 : CASE.floor, far: stays ? CASE.near : CASE.far, seed: seed + 70000 * i, age: late - 0.04 * i });
    }
    let wait = 0;
    for (let i = 0; i < ROUND.parts; i++) {
      let [end, whom] = [to, target];
      const u = (q: number): number => hash2(seed + i, q, 43);
      const far = Math.hypot(to.x - from.x, to.y - from.y);
      const loose = i > 0 && !under && u(6) < ENDS.loose * (1 - near) ? this.gap(show, from, to, a, u) : null;
      if (loose) [end, whom] = [loose, -1];
      else if (i > 0 && under) {
        const wide = (u(1) - 0.5) * 0.5;
        end = { x: to.x - Math.sin(a) * wide, y: to.y + Math.cos(a) * wide };
      } else if (i > 0) {
        // The others spread round the first one; whoever stands in the way of one takes it.
        const off = (u(1) * 2 - 1) * ROUND.cone * (0.75 + 0.25 * u(2)) * (far + mouth);
        const deep = (u(3) - 0.25) * 0.9;
        end = { x: to.x + Math.cos(a) * deep - Math.sin(a) * off, y: to.y + Math.sin(a) * deep + Math.cos(a) * off };
        const met = this.inLine(show, from, end, -1);
        whom = met?.id ?? -1;
        if (met) end = { x: met.x - Math.cos(a) * short, y: met.y - Math.sin(a) * short };
      }
      const way = Math.hypot(end.x - from.x, end.y - from.y);
      const wideAt = i > 0 ? (hash2(seed + i, 5, 43) * 2 - 1) * ROUND.apart : 0;
      this.rounds.push({
        x0: from.x - Math.sin(g.aim) * wideAt, y0: from.y + Math.cos(g.aim) * wideAt, h0: WALL_H + up, x1: end.x, y1: end.y, h1: GROUND_Y + (whom >= 0 ? 0.3 + 0.16 * hash2(seed + i, 4, 11) : 0.02), angle: under ? g.aim : Math.atan2(end.y - from.y, end.x - from.x),
        bore: g.aim, age: late - wait, flight: Math.max(0.03, Math.min(ROUND.most - wait, way / ROUND.speed)), seed: seed + i, target: whom, near, short, part: i, outcome: null,
      });
      wait += ROUND.gap[0] + (ROUND.gap[1] - ROUND.gap[0]) * hash2(seed + i, 12, 11);
    }
    while (this.rounds.length > 1600) this.rounds.shift();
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
    r.outcome = !m ? 'missed' : r.part === 0 ? this.harm.strikes(r.target, r.angle, NEAR.thrown * r.near) : m.def === 'shelled' ? 'skips' : 'bites';
    if (!m || r.outcome === 'gone') {
      r.outcome = 'missed';
      r.h1 = GROUND_Y + 0.02;
      if (r.part === 0) this.harm.play('earth', { x: r.x1, y: r.y1 }, 0.6);
      return;
    }
    const wide = (hash2(r.seed, 6, 11) - 0.5) * 0.3;
    const { short } = r;
    r.x1 = m.x - c * short - n * wide;
    r.y1 = m.y - n * short + c * wide;
    r.spot = { x: r.x1 - m.x, y: r.y1 - m.y };
    // The blow is seen in whoever takes it: driven back, and jerked aside; and piece by piece it is knocked away.
    const part = (r.part === 0 ? 1 : 0.3) * (1 + (NEAR.push - 1) * r.near);
    const push = part * (r.outcome === 'skips' ? 0.06 : r.outcome === 'bites' ? 0.16 : 0.26);
    const jerk = part * (1 - 0.8 * r.near) * (hash2(r.seed, 8, 11) - 0.5) * (r.outcome === 'skips' ? 0.12 : 0.34);
    if (r.part === 0) {
      // Close by, less and less often the whole of it: there only the places glow that were struck.
      if (hash2(r.seed, 9, 11) >= r.near) m.flash = r.outcome === 'skips' ? 0.15 : 0.42;
      m.worn = this.harm.worn(r.target);
    }
    m.kx += c * push - n * jerk;
    m.ky += n * push + c * jerk;
    const off = Math.hypot(m.kx, m.ky);
    if (r.near > 0 && off > NEAR.most) {
      m.kx *= NEAR.most / off;
      m.ky *= NEAR.most / off;
    }
    m.driven = r.angle;
    if (r.part === 0) this.harm.play(r.outcome === 'skips' ? 'skip' : 'bite', { x: r.x1, y: r.y1 }, 0.7);
  }

  // ---- its light

  /** Two slow swells that never quite meet: it breathes, about once a second. */
  private breath(key: number, calm: boolean): number {
    return calm ? 1 : 1 + GLOW.breath * (0.6 * Math.sin(this.now * 6.1 + key) + 0.4 * Math.sin(this.now * 9.7 + key * 2));
  }

  light(rig: LightRig, calm: boolean): void {
    // The gas from the mouth pushes the air there a very little, for as long as it fires.
    for (const g of this.guns) if (g.since < BREATH.over) {
      const p = this.place(g, BODY.mouth + BREATH.ahead, 0);
      wind.blows(rig.owner, p.x, p.y, BREATH.wide * (1 - smoothstep(0.08, BREATH.over, g.since)), WALL_H + BODY.up);
    }
    // Guns that stand together light the ground together: one lamp for all of them, in their middle.
    const left = this.guns.filter((g) => g.glow > 0.01);
    while (left.length > 0) {
      const first = left.shift() as Gun;
      const group = [first];
      for (let i = left.length - 1; i >= 0; i--) if (Math.hypot((left[i] as Gun).x - first.x, (left[i] as Gun).y - first.y) < GLOW.near) group.push(...left.splice(i, 1));
      let [sum, x, y, dim] = [0, 0, 0, 0];
      for (const g of group) {
        const p = this.place(g, BODY.mouth + GLOW.ahead, 0);
        sum += g.glow;
        x += p.x * g.glow;
        y += p.y * g.glow;
        dim += g.dims * g.glow;
      }
      const k = GLOW.k * (1 - 0.5 * NEAR.dim * (dim / sum)) * Math.min(1, sum) * (1 + GLOW.more * (Math.max(1, sum) - 1));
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
      const shake = (q: number): number => (hash2(g.shots, g.key, q) - 0.5) * 2 * SHAKE.tremble * Math.exp(-g.since / 0.06);
      pose(this.models, { x: g.x, y: WALL_H + 0.01, z: g.y, out: g.angle, aim: g.aim, wake: g.wake, beam: g.beam.angle, lit: g.beam.level, spin: g.spin, kick, back: SHAKE.back * g.glow + 0.5 * SHAKE.tremble * kick, aside: shake(6), nod: shake(7), fed: g.fed, heat: g.heat, dark: 1 - at.sun }, this.now);
    }
    this.models.end();
    for (const r of this.rounds) {
      if (r.part === 0) this.leaves(s, r, at.sun, at.calm);
      this.flies(s, r);
      if (r.outcome !== null) this.arrives(s, r, r.age - r.flight, at.ground, at.sun);
    }
    s.from(false);
    for (const g of this.guns) if (g.glow > 0.01) {
      const k = g.glow * this.breath(g.key, at.calm) * (at.calm ? 0.5 : 1);
      const p = this.place(g, BODY.mouth + 0.12, 0);
      const { size, core } = GLOW.halo;
      const dim = 1 - NEAR.dim * g.dims;
      s.disc(p.x, WALL_H + BODY.up + 0.05, p.y, size, 0.5 * k * dim, 0.23 * k * dim, 0.05 * k * dim);
      s.disc(p.x, WALL_H + BODY.up + 0.06, p.y, core, 2 * k * dim, 1.2 * k * dim, 0.4 * k * dim);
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
      const g = (i: number, q: number): number => hash2(r.seed, q, 31 + 100 * i);
      // The barrel that has just fired, and the side to which this one leans.
      const turn = h(1) * TAU;
      const [off, up] = [Math.sin(turn) * BODY.ring, Math.cos(turn) * BODY.ring];
      const side = h(5) > 0.5 ? 1 : -1;
      const [x, y] = [r.x0 - c * 0.05 - n * off, r.y0 - n * 0.05 + c * off];
      const tongue = (w: number, far: number, rise: number, wide: number, m: number, green1: number): void =>
        s.streak(x, r.h0 + up, y, x + Math.cos(w) * far, r.h0 + up + rise * far, y + Math.sin(w) * far, wide, red * m, green * m * green1, blue * m, SHAPE.flame);
      const lean = r.bore + side * (some(FLAME.lean, h(2)) * (1 - r.near) + some(NEAR.lean, h(2)) * r.near);
      const short = 1 - NEAR.short * r.near;
      const great = some(FLAME.great, h(9)) * (1 - 0.25 * age) * short;
      tongue(lean, great, 0.24 * (h(10) - 0.4), some(FLAME.broad, h(11)) * short, k, 1);
      const tongues = Math.floor(some(FLAME.tongues, h(3)) + 0.5);
      for (let i = 0; i < tongues; i++) tongue(r.bore + (i % 2 ? -1 : 1) * r.near * (0.6 + 0.8 * g(i, 1)) + side * (g(i, 1) - 0.3) * FLAME.fan * (1 - r.near), short * some(FLAME.long, g(i, 2) ** 1.5) * (1 - (0.2 + 0.5 * g(i, 3)) * age), 0.5 * (g(i, 6) - 0.4), some(FLAME.wide, g(i, 7)), k * (0.5 + 0.4 * g(i, 5)), 0.7 + 0.3 * g(i, 8));
      // Burning gas along the great one: its edge is torn.
      for (let i = 0; i < FLAME.gas; i++) {
        const d = great * (0.1 + 0.1 * i + 0.06 * g(i, 9)) * (1 + 0.2 * age);
        const q = (g(i, 10) - 0.5) * 0.4;
        const m = k * (1 - age) * (1 - 0.22 * i);
        s.fire(x + Math.cos(lean) * d - n * q, r.h0 + up + 0.1 * i * g(i, 11), y + Math.sin(lean) * d + c * q, (0.56 + 0.3 * g(i, 12)) * short * (1 - 0.1 * i) * (1 + 0.35 * age), 3 * m, 1.15 * m, 0.2 * m, 0.9, g(i, 13) * TAU, r.seed + i);
      }
      const jets = Math.floor(some(FLAME.jets, h(4)) + 0.5);
      for (let i = 0; i < jets; i++) {
        const q = (o: number): number => hash2(r.seed, o, 29 + 100 * i);
        const at = (q(1) < 0.8 ? 1 : -1) * side;
        const w = r.bore + at * (0.6 + 0.8 * q(7));
        const far = some(FLAME.side, q(3) ** 1.4) * (1 - 0.4 * age);
        const ahead = BODY.clamp - BODY.mouth + 0.14 * (q(4) - 0.5);
        const wide = at * (0.35 + 0.65 * q(2)) * BODY.wide;
        const [u, v] = [r.x0 + c * ahead - n * wide, r.y0 + n * ahead + c * wide];
        const m = k * (0.4 + 0.4 * q(5));
        s.streak(u, r.h0 + 0.12, v, u + Math.cos(w) * far, r.h0 + 0.12, v + Math.sin(w) * far, 0.12 + 0.12 * q(6), red * m, green * m * 0.8, blue * m * 0.6, SHAPE.flame);
      }
    }
    // Smoke: more than a few guns give it with every other shot only.
    if (a < GAS.life && (this.guns.length <= CASE.many || (r.seed / ROUND.parts) % 2 < 1)) {
      const k = a / GAS.life;
      const way = 1 - (1 - k) ** 3;
      const w = r.bore + (h(12) > 0.5 ? 1 : -1) * (1.05 + 0.75 * h(6));
      const d = 0.15 + (GAS.out[0] + (GAS.out[1] - GAS.out[0]) * h(13)) * way;
      const ahead = -0.1 + 0.5 * h(14);
      s.smoke(r.x0 + c * ahead + Math.cos(w) * d + GAS.wind[0] * a * k, r.h0 + 0.05 + 0.5 * k, r.y0 + n * ahead + Math.sin(w) * d + GAS.wind[1] * a * k, (GAS.size[0] + (GAS.size[1] - GAS.size[0]) * way) * (0.8 + 0.4 * h(7)), SMOKE, 1.25, GAS.alpha * (1 - k) ** 1.3 * smoothstep(0, 0.1, a), h(8) * TAU + a * (h(7) - 0.5) * 0.6, r.seed, 1);
    }
  }

  /** On its way: a short thick core, nearly white, and a tail of amber. All of it ends where the round ends. */
  private flies(s: Strokes, r: Round): void {
    if (r.age < 0) return;
    const [dx, dy, dz] = [r.x1 - r.x0, r.h1 - r.h0, r.y1 - r.y0];
    const way = Math.hypot(dx, dy, dz) || 1;
    const h = (k: number): number => hash2(r.seed, k, 41);
    const some = (o: readonly [number, number], u: number): number => o[0] + (o[1] - o[0]) * u;
    // Tiles from the muzzle.
    const now = (way * r.age) / r.flight + 0.3;
    // Close by it is as long as the way itself, and stays for a blink.
    const whole = way + 0.3 + (way * NEAR.hold * (0.7 + 0.6 * h(5))) / r.flight;
    const [head, tail] = [some(ROUND.head, h(2)), some(ROUND.tail, h(3))].map((q, i) => q + (Math.max(q, whole * (i === 0 ? 0.75 : 1)) - q) * r.near) as [number, number];
    if (now - tail > way) return;
    const line = (from: number, to: number, wide: number, red: number, green: number, blue: number): void => {
      const [a, b] = [Math.max(0, from) / way, Math.min(way, to) / way];
      if (b > a) s.streak(r.x0 + dx * a, r.h0 + dy * a, r.y0 + dz * a, r.x0 + dx * b, r.h0 + dy * b, r.y0 + dz * b, wide, red, green, blue);
    };
    s.from(true);
    const wide = some(ROUND.wide, h(4)) * (r.part === 0 ? 1.1 : 0.9);
    const m = 0.75 + 0.45 * h(1);
    // Thin at the mouth and thick where it strikes: three lengths over one another, each shorter and wider than the last.
    const steps = r.near > 0.02 ? 3 : 1;
    for (let i = 0; i < steps; i++) {
      const [f, k] = [i / steps, (1 - r.near) * (i === 0 ? 1 : 0) + r.near * NEAR.bright * (i === 0 ? 1 : 0.7)];
      const w = wide * (1 + (NEAR.root + (NEAR.tip - NEAR.root) * (i / 2) - 1) * r.near);
      line(Math.max(now - tail, way * f), now, w * (1.15 + 0.5 * r.near), 2.3 * m * k, 1.02 * m * k, 0.2 * m * k);
      // Its core is hot, but not white all the way: it is a jet of fire and no beam.
      line(Math.max(now - head, way * f), now, w * (1 - 0.25 * r.near), 5.6 * m * k, 4.3 * m * k * (1 - 0.18 * r.near), 2.2 * m * k * (1 - 0.6 * r.near));
    }
  }

  private arrives(s: Strokes, r: Round, b: number, ground: number, sun: number): void {
    const h = (k: number, i = 0): number => hash2(r.seed, k, 23 + 100 * i);
    const [x, z] = [r.x1, r.y1];
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    s.from(true);
    const main = r.part === 0;
    // Whatever it strikes: low dust that hangs over the place and drifts.
    if (main && b < HAZE.life && (this.guns.length <= CASE.many || (r.seed / ROUND.parts) % 2 < 1)) {
      const k = b / HAZE.life;
      const wide = HAZE.size[0] + (HAZE.size[1] - HAZE.size[0]) * (1 - (1 - k) ** 2);
      s.smoke(x + (h(30) - 0.5) * 0.7 + GAS.wind[0] * b, ground + HAZE.high + 0.15 * k, z + (h(31) - 0.5) * 0.7 + GAS.wind[1] * b, wide, SOIL, 0.85 + 0.2 * h(32), HAZE.alpha * (1 - 0.5 * r.near) * (1 - k) ** 1.2 * smoothstep(0, 0.15, b), h(33) * TAU, r.seed, 0.3);
    }
    if (r.outcome === 'missed') {
      if (main) this.stage.scars.put(r, b, x + c * 0.25, z + n * 0.25, 0.24 + 0.85 * h(21) ** 3, 0.2 + 0.4 * h(22) ** 2, r.angle + (h(23) - 0.5) * 0.9, (0.25 + 0.7 * h(24)) * smoothstep(0, 0.08, b), PLOUGHED, r.seed % 1);
      // Earth leaps up in a spout, leaning on along the way of the round.
      const life = SPOUT.life * (main ? 1 : 0.7);
      const high = (SPOUT.high[0] + (SPOUT.high[1] - SPOUT.high[0]) * h(21)) * (main ? 1 : 0.55);
      const puffs = main ? 4 : 2;
      if (b < life) for (let i = 0; i < puffs; i++) {
        const k = b / life;
        // Up fast, and sinking back.
        const up = high * ((i + 1) / puffs) * (1 - (1 - Math.min(1, k * 1.8)) ** 2.4) * (1 - 0.35 * k * k);
        s.smoke(x + c * up * 0.4 + (h(1, i) - 0.5) * 0.16, ground + 0.08 + up, z + n * up * 0.4 + (h(2, i) - 0.5) * 0.16, 0.26 - 0.025 * i + 0.3 * k, SOIL, 0.75 + 0.4 * h(3, i), 0.72 * (1 - k) ** 1.3 * smoothstep(0, 0.03, b), h(4, i) * TAU, r.seed + i, 0.3);
      }
      for (let i = 0; i < (main ? 6 : 2); i++) s.fragment(x, ground + 0.05, z, ground, r.seed, i, b, h(40, i) < r.near ? KICKED : CLODS, { angle: r.angle, spread: h(40, i) < r.near ? NEAR.cone * 1.4 : 2.2 });
      // Now and then one strikes a stone and jumps.
      if (main && h(20) < ENDS.bounce * (1 - r.near)) this.glances(s, r, x, ground + 0.08, z, b, 1.6);
      return;
    }
    const y = r.h1 + 0.12;
    const back = r.angle + Math.PI;
    // Close by most of it leaves behind the body, along the shot.
    const on = (i: number): boolean => h(41, i) < r.near;
    const splinters = (many: number, white: number): void => {
      for (let i = 0; i < many; i++) if (on(i)) {
        const life = NEAR.life[0] + (NEAR.life[1] - NEAR.life[0]) * h(14, i);
        if (h(42, i) > NEAR.few || b > life) continue;
        const k = 1 - b / life;
        const w = r.angle + (h(11, i) - 0.5) * NEAR.cone;
        const far = 0.25 + (NEAR.fast[0] + (NEAR.fast[1] - NEAR.fast[0]) * h(12, i)) * (b + 0.02);
        const first = Math.max(0.15, far - (NEAR.long[0] + (NEAR.long[1] - NEAR.long[0]) * h(13, i)));
        const low = (d: number): number => Math.max(ground + 0.03, y + 0.1 * h(18, i) - 0.12 * d);
        s.streak(x + Math.cos(w) * first, low(first), z + Math.sin(w) * first, x + Math.cos(w) * far, low(far), z + Math.sin(w) * far, NEAR.wide * (0.7 + 0.6 * h(18, i)), 5.2 * k, (3.2 + 0.6 * white) * k, (1.1 + white) * k);
      } else s.spark(x, y, z, back + (h(11, i) - 0.5) * SPLINTER.fan, SPLINTER.out[0] + (SPLINTER.out[1] - SPLINTER.out[0]) * h(12, i), SPLINTER.up[0] + (SPLINTER.up[1] - SPLINTER.up[0]) * h(13, i), b, SPLINTER.life[0] + (SPLINTER.life[1] - SPLINTER.life[0]) * h(14, i), ground, SPLINTER.wide * (0.7 + 0.5 * h(18, i)), 5.2, 3.5 + 0.6 * white, 1.3 + white);
    };
    const n1 = Math.round(SPLINTER.n[0] + (SPLINTER.n[1] - SPLINTER.n[0]) * h(19));
    if (r.outcome === 'skips') {
      this.glances(s, r, x, y, z, b, 1);
      splinters(main ? n1 : 1, 1);
      if (main && b < SPARK.life * 0.7) {
        const k = 1 - b / SPARK.life / 0.7;
        s.disc(x, y, z, SPARK.size * 0.8, 3 * k, 2.2 * k, 1.2 * k);
      }
      return;
    }
    splinters(main ? n1 : 2, 0);
    const bit = (i: number, seed: number, o: Burst, angle: number, spread: number): void => {
      if (on(50 + i)) s.fragment(x, y, z, ground, seed, i, b, TORN, { angle: r.angle, spread: NEAR.cone });
      else s.fragment(x, y, z, ground, seed, i, b, o, { angle, spread });
    };
    bit(0, r.seed, CHIPS, back, 3.4);
    this.glows(s, r, b, y);
    if (!main) return;
    // A small sharp spark at the spot; pieces of the body, some still hot, to all sides; what goes on past it is dark.
    if (b < SPARK.life) {
      const k = (1 - b / SPARK.life) ** 1.4;
      s.disc(x, y, z, SPARK.size * (0.6 + 0.4 * k), 4.2 * k, 2.6 * k, 1 * k);
    }
    bit(1, r.seed, CHIPS, r.angle, 1.6);
    bit(0, r.seed + 700001, HOT, back, 2.8);
    for (let i = 0; i < (r.outcome === 'kills' ? 6 : 1); i++) bit(i, r.seed + 900001, PIECES, i % 2 ? r.angle : back, 3.6);
    if (b < 0.5) for (let i = 0; i < 2; i++) {
      const k = b / 0.5;
      const way = i === 0 || on(60) ? 0.6 + 1.2 * r.near : -0.5;
      s.smoke(x + c * b * way + (h(15, i) - 0.5) * 0.24, y + k * 0.3, z + n * b * way + (h(16, i) - 0.5) * 0.24, 0.22 + k * 0.45, ASH, 1 + 0.5 * sun, 0.42 * (1 - k), h(17, i) * TAU, r.seed + i, 0.5);
    }
  }

  /** Where it was struck the stone glows for a moment, and moves on with whoever it is. Only the spot, never the whole body. */
  private glows(s: Strokes, r: Round, b: number, y: number): void {
    const { life, size } = NEAR.ember;
    if (r.near < 0.02 || b >= life) return;
    const k = r.near * (1 - b / life) ** 1.6;
    const { x, y: z } = r.lit ?? { x: r.x1, y: r.y1 };
    s.disc(x, y + 0.05, z, size * (0.8 + 0.5 * hash2(r.seed, 51, 23)), 2.6 * k, 1.15 * k, 0.22 * k);
  }

  /** One short bright line, up and aside. */
  private glances(s: Strokes, r: Round, x: number, y: number, z: number, b: number, far: number): void {
    const life = SKIP.life * far;
    if (b >= life) return;
    const k = 1 - b / life;
    const a = r.angle + (hash2(r.seed, 5, 23) > 0.5 ? 1 : -1) * (0.7 + 1 * hash2(r.seed, 6, 23)) * (1 - 0.8 * r.near);
    const [from, to] = [Math.max(0, b * SKIP.speed - SKIP.long), b * SKIP.speed + 0.1];
    s.streak(x + Math.cos(a) * from, y + from * SKIP.up, z + Math.sin(a) * from, x + Math.cos(a) * to, y + to * SKIP.up, z + Math.sin(a) * to, 0.09, 4 * k, 2.5 * k, 1 * k);
  }

  dispose(): void {
    this.models.removeFromParent();
    this.models.dispose();
  }
}
