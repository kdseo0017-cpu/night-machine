/**
 * The fire of the guns that send out a stream of rounds (`KitThing.stream`): each round on its way, what it does to whom it
 * strikes or to the ground beside it, the flame and the light at the muzzle, the empty cases, the smoke of hot barrels
 * (docs/DECISIONS.md, 2026-12-26, addenda 47, 49 and 52). When a gun fires, at whom and whether it hits is the simulation's
 * alone; this draws one round for each of its words (`Cues.streamed`). Everything is made of the pooled strokes of ../strokes.ts.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { Cues } from '../../painter';
import { turretSpot } from '../../parts';
import { lookOf } from '../../looks';
import type { MountView, Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Vec3 } from '../gl/geo';
import { SHAPE } from '../gl/sprites';
import type { KitModule } from '../kit/types';
import type { LightRig } from '../lights';
import type { StreamPlan } from '../models';
import { hash2, smoothstep } from '../noise';
import type { Burst, Strokes } from '../strokes';

const TAU = Math.PI * 2;
/**
 * A curtain of fire: every shot of the rule is seen as `parts` streaks, the first of them the one that counts, the others
 * `gap` seconds behind one another (uneven) and spread over a cone of `cone` radians to either side. They
 * leave `apart` tiles to either side of the axis (how fast they fly: ../../show.ts, STREAM_FIRE). Each is a short thin
 * tracer, nearly white, the added ones `others` times as bright; in the closest view the first keeps `closest` of its light,
 * the others none (`CLOSE`). Each ends in the first body on its way, or in the ground. [director 2026-12-26, from an outside draft; for testing]
 */
const ROUND = { parts: 4, gap: [0.012, 0.029] as const, cone: 0.061, apart: 0.17, head: [0.7, 1.35] as const, wide: [0.05, 0.08] as const, others: 0.5, closest: 0.12 };
/**
 * The body of the stream. A blink for every round is more than the three large flashes a second that are allowed, so most of
 * the light is one stream that stands as long as the gun fires: a wide amber glow and in it a few `strands` that wind round
 * one another (`turns` radians a second, `apart` tiles at its end). It comes and goes within `up` and `down` seconds, and its
 * length follows the fire from target to target in `follows` seconds. It lies along the barrel; while that swings to another
 * target, nothing of it is left (half at `swings` radians beside the target; it is `back` seconds later); `thick` = how much
 * wider it is close by, `calm` = what is left of it with flashes reduced. The tracers in it are thin and bright: seen one by
 * one, they light up too little to make a place blink. [for testing: measured with tools/flash-check.mjs]
 */
const BODY = { up: 0.25, down: 0.25, follows: 0.45, swings: 0.08, back: 0.5, wide: 0.8, color: [0.154, 0.067, 0.012] as Vec3, strands: 3, strand: 0.22, bright: [0.336, 0.175, 0.046] as Vec3, turns: 2.2, apart: 0.32, thick: 0.25, closest: 0.7, calm: 0.7 };
/** Tiles from the top to the bottom of the picture between which a view is close. */
const CLOSE = [11, 20] as const;
/**
 * A round that hits is gone: it ends on the near side of the body, `near` tiles before its middle. One that misses goes
 * into the ground beside its target, `aside` tiles from it and never more than `past` tiles on; a row of misses walks along
 * with the fire [director 2026-12-26]. It passes nobody: where another body (`body` = half its width) stands in its line, it
 * falls on the other side, or `short` tiles before that one. `loose` = the share of the added streaks that go wide between the
 * bodies.
 */
const ENDS = { near: 0.26, body: 0.3, aside: [0.56, 0.76] as const, past: 0.85, row: 6, short: 0.45, bounce: 0.14, loose: 0.22 };
/**
 * The fire at the muzzle: large and torn. Each shot throws one great tongue that leans to a side, a few shorter ones, burning
 * gas along them, and jets through the holes of the clamp, mostly on one side. Never the same twice; never a star or a cross. The flames of
 * three shots lie over one another, each comes and goes softly, so that the fire is torn but always as bright. `k` = how bright.
 */
const FLAME = { life: 0.25, k: 0.48, great: [1.5, 2.3] as const, lean: [0.04, 0.42] as const, broad: [0.55, 0.95] as const, tongues: [2, 4] as const, long: [0.6, 1.6] as const, fan: 1.6, wide: [0.22, 0.46] as const, color: [2.5, 1.12, 0.26] as const, jets: [2, 4] as const, side: [0.5, 1.25] as const, gas: 5 };
/** Grey smoke of the powder, pressed out to both sides: it gathers over the first seconds of fire and drifts off. Thin enough that nobody is lost behind it. */
const GAS = { life: 2.7, out: [0.7, 1.7] as const, size: [0.4, 1.5] as const, alpha: 0.26, wind: [0.24, -0.12] as const };
/**
 * The light on wall, ground and monsters: one glow for guns that stand together, before their mouths, so that it reaches out
 * over the desert. It comes up with the first shots and then stays; it breathes and does not blink; it sinks slowly, so that
 * a change of target does not show in it, and turns after the barrel in `turns` seconds. `halo` = the glow at the mouth itself.
 */
const GLOW = { near: 4.2, up: 0.25, down: 0.75, reach: 15, k: 25, more: 0.2, breath: 0.1, ahead: 1.6, over: 2.4, turns: 0.6, swing: 0.14, closest: 0.5, color: new THREE.Color('#ffdfb4'), halo: { size: 2.4, core: 0.75 } };
/** Hot barrels smoke: from this heat on, how long after the last shot, seconds between two wisps and how long each lives. */
const HEAT = { from: 0.2, after: 0.2, until: 3.5, every: 0.08, life: 2.4, firing: 0.12 };
/**
 * The empty cases stay for a while: some on the block of wall round the gun, the others on the deck at its foot. `near` and
 * `far` = how hard they are thrown for that. Up to `few` guns pour out two with every shot, more than `many` one with every
 * other: the whole base shares the pool.
 */
const CASE = { size: 0.17, life: 5, floor: 0.02, few: 2, many: 4, stays: 0.4, near: 0.55, far: 2.3, most: 330 };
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
/** The spark on whoever is struck: small, sharp, short; and the thick splinters that leave it to the sides and back toward the gun; only close by do they go on behind it (`NEAR`). */
const SPARK = { size: 0.48, life: 0.09 };
const SPLINTER = { n: [5, 8] as const, fan: 3.3, out: [4.5, 11] as const, up: [1.2, 3.8] as const, life: [0.14, 0.32] as const, wide: 0.17 };
/**
 * Close to the muzzle there is no room for a round to fly, so its fire becomes a jet that is driven into the body [director
 * 2026-12-26]. All of it blends with how close the target is (`Cues.streamed`, near), nothing switches. The body of
 * the stream (`BODY`) then lies from the mouth to the monster and goes `deep` tiles further into it, and the tracers in it
 * are `dull`. What it knocks out leaves behind the body along the shot, in a cone of `cone` radians: `few`
 * of the sparks, each `long` tiles. The flame leans to the sides and is `short`, the glow at the mouth sinks by `dim`, so
 * that one sees who is torn. Where it struck an ember glows for `ember.life` seconds. [for testing]
 */
const NEAR = { dull: 0.5, deep: 0.12, least: 0.8, through: 0.3, cone: 0.5, few: 0.5, long: [0.7, 1.5] as const, fast: [9, 15] as const, life: [0.1, 0.2] as const, wide: 0.13, lean: [0.75, 1.35] as const, short: 0.45, dim: 0.65, ember: { life: 0.4, size: 0.2 } };
/**
 * So many tiles before the middle of a body its rounds end: on its near side. Right before the mouth they go so deep that
 * there is `least` of a jet to see, at most `through` tiles behind its middle.
 */
const before = (tiles: number, near: number): number => Math.max(-NEAR.through, Math.min(ENDS.near - NEAR.deep * near, tiles - NEAR.least));
/** What a jet tears out: low and fast along the shot, so that nothing hops. */
const TORN: Burst = { out: [2.5, 6.5], up: [0.2, 1], size: [0.06, 0.18], life: 1.1, hot: 0.25, glow: 0.6, color: [0.09, 0.087, 0.085], tone: [0.6, 1.6] };
const KICKED: Burst = { out: [1.8, 5], up: [0.6, 1.8], size: [0.05, 0.15], life: 1.1, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.1 };
/** Where the fire falls the ground is ploughed up: how high the spouts leap, in tiles, and the low haze that hangs over the place for a while, thin enough to see everyone in it. */
const SPOUT = { life: 0.95, high: [0.5, 1.05] as const };
const HAZE = { life: 1.9, size: [0.6, 1.7] as const, alpha: 0.13, high: 0.22 };
/** How far the added streaks shake whom they strike, in tiles. */
const JERK = { push: 0.05, aside: 0.1 };
/** Seconds a round is kept after it has struck; the shot itself until its smoke is gone. */
const LIFE = 1.4;
const LASTS = GAS.life;

/** Rounds that are kept, the wisps, and how many times its normal speed the game may run at before less is drawn; up to `all` times every streak is. */
const MOST = { rounds: 1000, wisps: 160, rush: 3, all: 1.5 };

type Word = Parameters<NonNullable<Cues['streamed']>>[0];
interface Round {
  x0: number; y0: number; h0: number;
  x1: number; y1: number; h1: number;
  angle: number;
  /** Where the barrel pointed: flame and gas leave along it. */
  bore: number;
  age: number;
  flight: number;
  seed: number;
  /** -1 = nobody: the ground. */
  target: number;
  /** Where it ends, seen from the middle of its target: that one walks on while the round is on its way. */
  off: { x: number; y: number };
  hit: boolean;
  /** 0-1: how much of a jet its shot is (`NEAR`). */
  near: number;
  /** 0 = the shot itself, that counts; the others are only seen. */
  part: number;
  gun: number;
  /** Is it seen as a tracer of its own? */
  shown: boolean;
  /** Every other one of many guns gives no smoke and no haze. */
  smokes: boolean;
  skips: boolean;
  kills: boolean;
  there: boolean;
  /** Where the place it struck is by now. */
  lit?: Spot;
  outside: boolean;
  plan: StreamPlan;
}
interface Gun {
  plan: StreamPlan;
  glow: number;
  wisp: number;
  shots: number;
  /** How close its target is, and the same eased, for the glow at the mouth. */
  near: number;
  dims: number;
  /** Where its fire goes: the last round's end, and the same eased, as tiles before the mouth and its height; how much of the body of the stream stands, and how much of that is left while it sweeps. */
  to: { x: number; y: number; h: number };
  end: { far: number; h: number };
  /** The way its light stands before it: it follows the barrel slowly. */
  way: Spot;
  jet: number;
  holds: number;
}
interface Case { x: number; y: number; h: number; turn: number; floor: number; far: number; seed: number; age: number }
interface Wisp { x: number; y: number; h: number; age: number; seed: number; k: number }
/** One that stands until the round that kills it is there. */
interface Doomed { id: number; x: number; y: number; age: number; worn: number }
interface Spot { x: number; y: number }
/** One in the way of a round, so many tiles on. */
interface Met extends Spot { id: number; on: number; shell: boolean }

const reached = (v: MountView, ahead: number, side: number): Spot => {
  const [c, s] = [Math.cos(v.angle), Math.sin(v.angle)];
  return { x: v.at.x + c * ahead - s * side, y: v.at.y + s * ahead + c * side };
};

export class Streams {
  private readonly guns = new Map<number, Gun>();
  private rounds: Round[] = [];
  private wisps: Wisp[] = [];
  private cases: Case[] = [];
  private missed = 0;
  private seeds = 1;
  private now = 0;
  private show: Show | null = null;

  constructor(
    private readonly kitOf: (def: string) => KitModule,
    private readonly aboard: (x: number, y: number) => boolean,
  ) {}

  clear(): void {
    this.guns.clear();
    this.rounds = [];
    this.wisps = [];
    this.cases = [];
  }

  /** The simulation says: one more round. */
  fired(w: Word, rush: number): void {
    const { stream: plan } = this.kitOf(w.weapon);
    if (!plan) return;
    let g = this.guns.get(w.gun);
    if (!g) this.guns.set(w.gun, (g = { plan, glow: 0, wisp: 0, shots: 0, near: 0, dims: 0, to: { x: 0, y: 0, h: 0 }, end: { far: 0, h: 0 }, way: { x: Math.cos(w.angle), y: Math.sin(w.angle) }, jet: 0, holds: 1 }));
    const { rise } = this.show?.mounts.get(w.gun) ?? { rise: 0 };
    const parts = rush <= MOST.all ? ROUND.parts : rush <= MOST.rush ? 2 : 1;
    const seed = this.seeds;
    this.seeds += ROUND.parts;
    const h = (k: number): number => hash2(seed, k, 11);
    const [c, s] = [Math.cos(w.angle), Math.sin(w.angle)];
    const at = (ahead: number, side: number): Spot => ({ x: w.from.x + c * ahead - s * side, y: w.from.y + s * ahead + c * side });
    const from = at(plan.mouth, 0);
    // Whoever stands under the muzzle is hit along the barrel: seen from the mouth it would be backwards, into the base.
    const under = Math.hypot(w.to.x - w.from.x, w.to.y - w.from.y) < plan.mouth + 0.7;
    const a = under ? Math.atan2(w.to.y - w.from.y, w.to.x - w.from.x) : Math.atan2(w.to.y - from.y, w.to.x - from.x);
    g.near = w.near;
    const short = before((w.to.x - from.x) * Math.cos(a) + (w.to.y - from.y) * Math.sin(a), w.near);
    const off = w.hit ? turned(a, -short, (h(1) - 0.5) * 0.3) : this.beside(from, w, a, h);
    const to = { x: w.to.x + off.x, y: w.to.y + off.y };
    const outside = !this.aboard(to.x, to.y);
    g.to = { x: w.to.x - Math.cos(a) * short, y: w.to.y - Math.sin(a) * short, h: (outside ? GROUND_Y : 0) + 0.35 };
    if (g.jet < 0.02) [g.end, g.holds] = [{ far: Math.hypot(g.to.x - from.x, g.to.y - from.y), h: g.to.h }, 0];
    const smokes = this.guns.size <= CASE.many || g.shots % 2 === 0;
    let wait = 0;
    for (let i = 0; i < parts; i++) {
      const end = i === 0 ? { ...to, target: w.target, off, hit: w.hit, skips: w.glances > 0.5 } : this.other(from, to, a, w, seed + i, under, short);
      const lands = i === 0 ? outside : !this.aboard(end.x, end.y);
      // None of the added ones falls into the base while the fire goes out over the wall.
      if (outside && !lands) continue;
      const wide = i > 0 ? (hash2(seed + i, 5, 43) * 2 - 1) * ROUND.apart : 0;
      this.rounds.push({
        x0: from.x - s * wide, y0: from.y + c * wide, h0: WALL_H + plan.up + rise, x1: end.x, y1: end.y, h1: (lands ? GROUND_Y : 0) + (end.hit ? 0.3 + 0.16 * hash2(seed + i, 4, 11) : 0.02),
        angle: under ? a : Math.atan2(end.y - from.y, end.x - from.x), bore: w.angle, age: -wait, flight: Math.max(0.03, w.flight), seed: seed + i, target: end.target, off: end.off, hit: end.hit, near: w.near, part: i, gun: w.gun, shown: rush <= MOST.all || (i === 0 && g.shots % Math.ceil(rush) === 0), smokes,
        skips: end.skips, kills: false, there: false, outside: lands, plan,
      });
      wait += (ROUND.gap[0] + (ROUND.gap[1] - ROUND.gap[0]) * hash2(seed + i, 12, 11)) / Math.max(1, rush);
    }
    if (this.rounds.length > MOST.rounds) this.rounds.splice(0, this.rounds.length - MOST.rounds);
    // The cases: none in a fast game, where they would be a cloud.
    if (rush <= MOST.rush) for (let i = this.guns.size <= CASE.few ? 2 : smokes || this.guns.size <= CASE.many ? 1 : 0; i > 0; i--) {
      const out = at(plan.port.ahead, plan.port.side);
      const stays = hash2(seed, 9 + 50 * i, 11) < CASE.stays;
      this.cases.push({ x: out.x, y: out.y, h: WALL_H + plan.port.up + rise, turn: w.angle + Math.PI - 0.75, floor: stays ? WALL_H + 0.02 : CASE.floor, far: stays ? CASE.near : CASE.far, seed: seed + 70000 * i, age: -0.04 * i });
      if (this.cases.length > CASE.most) this.cases.shift();
    }
    g.shots++;
  }

  /**
   * Where one of the added streaks ends: in the first body on its way, `short` tiles before its middle, or in the ground,
   * spread round the shot that counts; from afar some go wide between the bodies.
   */
  private other(from: Spot, to: Spot, a: number, w: Word, seed: number, under: boolean, short: number): { x: number; y: number; target: number; off: Spot; hit: boolean; skips: boolean } {
    const u = (q: number): number => hash2(seed, q, 43);
    const strikes = (m: Met): ReturnType<Streams['other']> => {
      const off = turned(a, -short, (u(13) - 0.5) * 0.3);
      return { x: m.x + off.x, y: m.y + off.y, target: m.id, off, hit: true, skips: m.shell };
    };
    const ground = (p: Spot): ReturnType<Streams['other']> => ({ ...p, target: -1, off: { x: 0, y: 0 }, hit: false, skips: false });
    if (under) {
      const p = turned(a, 0, (u(1) - 0.5) * 0.5);
      const met = this.at({ x: to.x + p.x, y: to.y + p.y }, 0.42);
      return met ? strikes(met) : ground({ x: to.x + p.x, y: to.y + p.y });
    }
    const free = u(6) < ENDS.loose * (1 - w.near) ? this.gap(from, to, a, u) : null;
    if (free) return ground(free);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const aside = (u(1) * 2 - 1) * ROUND.cone * (0.75 + 0.25 * u(2)) * (far + (this.kitOf(w.weapon).stream?.mouth ?? 0));
    const p = turned(a, (u(3) - 0.25) * 0.9, aside);
    const end = { x: to.x + p.x, y: to.y + p.y };
    const met = this.inLine(from, end);
    return met ? strikes(met) : ground(end);
  }

  /** Bare ground beside `to`, for a round that goes wide between the bodies: nobody stands there, or in the way to it. */
  private gap(from: Spot, to: Spot, a: number, u: (q: number) => number): Spot | null {
    for (let k = 0; k < 4; k++) {
      const o = turned(a, 1.2 * u(20 + k) - 0.3, (k % 2 === (u(10) > 0.5 ? 1 : 0) ? 1 : -1) * (0.45 + 0.8 * u(11 + k)));
      const p = { x: to.x + o.x, y: to.y + o.y };
      if (!this.at(p, 0.42) && !this.inLine(from, p)) return p;
    }
    return null;
  }

  /** Whoever stands there, or so close to it. */
  private at(p: Spot, near: number): Met | null {
    for (const [id, m] of this.show?.monsters ?? []) if (Math.hypot(m.x - p.x, m.y - p.y) < near) return { id, x: m.x, y: m.y, on: 0, shell: lookOf(m.def).shell === true };
    return null;
  }

  /** Where one that misses goes, seen from its target: beside it, on one side for a while, each a little further on. */
  private beside(from: Spot, w: Word, a: number, h: (k: number) => number): Spot {
    const step = this.missed++;
    const side = hash2(Math.floor(step / ENDS.row), 1, 37) > 0.5 ? 1 : -1;
    const wide = ENDS.aside[0] + (ENDS.aside[1] - ENDS.aside[0]) * h(2);
    const deep = ENDS.past * Math.min(1, (step % ENDS.row) / ENDS.row + 0.16 * h(3));
    const ways = [side, -side].map((k) => turned(a, deep, k * wide));
    for (const o of ways) if (this.inLine(from, { x: w.to.x + o.x, y: w.to.y + o.y }) === null) return o;
    const [first] = ways as [Spot];
    const far = Math.hypot(w.to.x + first.x - from.x, w.to.y + first.y - from.y) || 1;
    const until = Math.max(0.3, (this.inLine(from, { x: w.to.x + first.x, y: w.to.y + first.y })?.on ?? far) - ENDS.short) / far;
    return { x: from.x + (w.to.x + first.x - from.x) * until - w.to.x, y: from.y + (w.to.y + first.y - from.y) * until - w.to.y };
  }

  /** The first body on that line; null = the way is free. */
  private inLine(from: Spot, to: Spot): Met | null {
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const [c, n] = [(to.x - from.x) / far, (to.y - from.y) / far];
    let first = far + ENDS.body;
    let who: Met | null = null;
    for (const [id, m] of this.show?.monsters ?? []) {
      const on = (m.x - from.x) * c + (m.y - from.y) * n;
      if (on <= 0 || on >= first || Math.abs((m.y - from.y) * c - (m.x - from.x) * n) >= ENDS.body) continue;
      first = on;
      who = { id, x: m.x, y: m.y, on, shell: lookOf(m.def).shell === true };
    }
    return who;
  }

  /** `dt` = seconds of the picture's time; `doomed` = who is dead in the world, but not yet in the picture. */
  update(board: Board, show: Show, dt: number, rush: number, doomed: Doomed[]): void {
    this.show = show;
    this.now += dt;
    for (const r of this.rounds) {
      r.age += dt;
      const m = show.monsters.get(r.target) ?? doomed.find((d) => d.id === r.target);
      if (r.there) {
        // The place that glows goes with the body.
        if (r.hit && r.near > 0 && m) r.lit = { x: m.x + r.off.x, y: m.y + r.off.y };
        continue;
      }
      if (m) {
        r.x1 = m.x + r.off.x;
        r.y1 = m.y + r.off.y;
      }
      if (r.age < r.flight) continue;
      r.there = true;
      if (!r.hit) continue;
      if (!m) {
        // It has fallen to pieces meanwhile: the ground takes the round.
        r.hit = r.skips = false;
        r.h1 = (r.outside ? GROUND_Y : 0) + 0.02;
      } else if ('age' in m) {
        r.kills = r.part === 0 && Math.abs(m.age) < 0.06;
        if (m.age < 0) {
          m.x += Math.cos(r.angle) * 0.05;
          m.y += Math.sin(r.angle) * 0.05;
        }
      } else if (r.part > 0) {
        // The shot that counts jerks its target by the word of the show (`Show.bullets`); the others only shake it.
        const [push, jerk] = [JERK.push * (r.skips ? 0.4 : 1), (hash2(r.seed, 8, 11) - 0.5) * JERK.aside * (1 - 0.8 * r.near)];
        m.kx += Math.cos(r.angle) * push - Math.sin(r.angle) * jerk;
        m.ky += Math.sin(r.angle) * push + Math.cos(r.angle) * jerk;
      }
    }
    const life = rush > MOST.rush ? LIFE / 3 : LIFE;
    this.rounds = this.rounds.filter((r) => r.age - r.flight < (r.part === 0 ? LASTS / LIFE : 1) * life);
    for (const c of this.cases) c.age += dt;
    this.cases = this.cases.filter((c) => c.age < CASE.life);
    for (const w of this.wisps) w.age += dt;
    this.wisps = this.wisps.filter((w) => w.age < HEAT.life);
    for (const [tile, g] of this.guns) {
      const mount = board.map.mount[String(tile)];
      const v = show.mounts.get(tile);
      if (!v || !mount || mount.wrecked || !this.kitOf(mount.def).stream) {
        this.guns.delete(tile);
        continue;
      }
      v.at = turretSpot(board, tile);
      const fires = v.fired < Math.max(0.4, 0.4 * rush);
      g.glow += ((fires ? 1 : 0) - g.glow) * (1 - Math.exp(-dt / (fires ? GLOW.up : GLOW.down)));
      g.jet += ((fires ? 1 : 0) - g.jet) * (1 - Math.exp(-dt / (fires ? BODY.up : BODY.down)));
      const on = 1 - Math.exp(-dt / (BODY.follows * Math.min(2, Math.max(1, rush))));
      // It lies along the barrel. While that swings it is gone: a bright stream that sweeps over the ground is a flash for every place it passes.
      const p = reached(v, g.plan.mouth, 0);
      const [dx, dy] = [g.to.x - v.at.x, g.to.y - v.at.y];
      const off = Math.acos(Math.max(-1, Math.min(1, (dx * Math.cos(v.angle) + dy * Math.sin(v.angle)) / (Math.hypot(dx, dy) || 1))));
      const holds = 1 / (1 + (off / BODY.swings) ** 2);
      g.holds += (holds - g.holds) * (1 - Math.exp(-dt / (holds < g.holds ? 0.03 : BODY.back)));
      g.end.far += (Math.hypot(g.to.x - p.x, g.to.y - p.y) - g.end.far) * on;
      g.end.h += (g.to.h - g.end.h) * on;
      const slow = 1 - Math.exp(-dt / GLOW.turns);
      g.way.x += (Math.cos(v.angle) - g.way.x) * slow;
      g.way.y += (Math.sin(v.angle) - g.way.y) * slow;
      g.dims += (g.near - g.dims) * slow;
      // A hot barrel smokes once it rests.
      g.wisp -= dt;
      const firing = v.fired <= HEAT.after;
      if (v.fired >= HEAT.until || v.heat <= (firing ? 2 : 1) * HEAT.from || g.wisp > 0) continue;
      g.wisp = firing ? HEAT.firing : HEAT.every;
      this.wisps.push({ ...reached(v, g.plan.mouth - 0.05, 0), h: WALL_H + g.plan.up + v.rise + 0.1, age: 0, seed: this.seeds++, k: Math.min(1, v.heat * 1.5) * Math.exp(-Math.max(0, v.fired - HEAT.after) / 1.6) });
      if (this.wisps.length > MOST.wisps) this.wisps.shift();
    }
  }

  /** The ground goes by under a machine that drives, and takes along what lies on it. */
  slide(passed: Spot): void {
    for (const r of this.rounds) if (r.outside) {
      r.x1 -= passed.x;
      r.y1 -= passed.y;
    }
  }

  // ---- its light

  /** Two slow swells that never quite meet: it breathes, about once a second. */
  private breath(key: number, calm: boolean): number {
    return calm ? 1 : 1 + GLOW.breath * (0.6 * Math.sin(this.now * 6.1 + key) + 0.4 * Math.sin(this.now * 9.7 + key * 2));
  }

  /** The guns that glow now, and where. */
  private lit(show: Show): { key: number; glow: number; dims: number; holds: number; way: Spot; plan: StreamPlan; v: MountView }[] {
    return [...this.guns].flatMap(([key, { glow, dims, holds, way, plan }]) => {
      const v = show.mounts.get(key);
      return glow > 0.01 && v ? [{ key, glow, dims, holds, way, plan, v }] : [];
    });
  }

  light(rig: LightRig, show: Show, calm: boolean): void {
    // Guns that stand together light the ground together: one lamp for all of them, in their middle.
    const left = this.lit(show);
    while (left.length > 0) {
      const first = left.shift() as (typeof left)[number];
      const group = [first];
      for (let i = left.length - 1; i >= 0; i--) {
        const { at } = (left[i] as typeof first).v;
        if (Math.hypot(at.x - first.v.at.x, at.y - first.v.at.y) < GLOW.near) group.push(...left.splice(i, 1));
      }
      let [sum, x, y, dim] = [0, 0, 0, 0];
      for (const g of group) {
        const ahead = g.plan.mouth + GLOW.ahead;
        const p = { x: g.v.at.x + g.way.x * ahead, y: g.v.at.y + g.way.y * ahead };
        sum += g.glow;
        x += p.x * g.glow;
        y += p.y * g.glow;
        dim += g.dims * g.glow;
      }
      const k = GLOW.k * (1 - 0.5 * NEAR.dim * (dim / sum)) * Math.min(1, sum) * (1 + GLOW.more * (Math.max(1, sum) - 1));
      const waver = this.breath(first.key, calm);
      rig.flash(x / sum, WALL_H + first.plan.up + GLOW.over, y / sum, GLOW.reach + 0.4 * (group.length - 1), GLOW.color, k * waver * (calm ? 0.7 : 1));
    }
  }

  // ---- the picture of it

  draw(s: Strokes, show: Show, ground: number, sun: number, calm: boolean): void {
    // The closer the view, the more of the screen each spark and each tracer lights up: then the body of the stream carries the fire.
    const far = smoothstep(CLOSE[0], CLOSE[1], show.camera.view);
    // The fire at the mouth: less of it while the barrel swings, and in a close view.
    const muzzle = (holds: number): number => {
      const swing = GLOW.swing * (0.1 + 0.9 * far);
      return (swing + (1 - swing) * holds) * (GLOW.closest + (1 - GLOW.closest) * far);
    };
    const lit = (0.22 + 0.78 * far) * (calm ? 0.5 : 1);
    for (const r of this.rounds) {
      if (r.part === 0) this.leaves(s, r, sun, calm, show.mounts.get(r.gun), muzzle(this.guns.get(r.gun)?.holds ?? 0));
      this.flies(s, r, calm, far);
      if (r.there) this.arrives(s, r, r.age - r.flight, r.outside ? ground : 0, sun, lit);
    }
    s.from(false);
    for (const [key, g] of this.guns) {
      const v = show.mounts.get(key);
      if (v && g.jet > 0.01) this.body(s, g, v, (calm ? BODY.calm : 1) * (BODY.closest + (1 - BODY.closest) * far));
    }
    for (const g of this.lit(show)) {
      const k = g.glow * this.breath(g.key, calm) * (calm ? 0.5 : 1) * muzzle(g.holds);
      const p = reached(g.v, g.plan.mouth + 0.12, 0);
      const { size, core } = GLOW.halo;
      const dim = 1 - NEAR.dim * g.dims;
      s.disc(p.x, WALL_H + g.plan.up + g.v.rise + 0.05, p.y, size, 0.32 * k * dim, 0.15 * k * dim, 0.03 * k * dim);
      s.disc(p.x, WALL_H + g.plan.up + g.v.rise + 0.06, p.y, core, 1.3 * k * dim, 0.78 * k * dim, 0.26 * k * dim);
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
      if (sun < 0.9) s.fire(x, y, z, size, 0.05 * (1 - sun), 0.047 * (1 - sun), 0.043 * (1 - sun), alpha, h(3) * TAU, w.seed);
    }
  }

  /** At the gun: the flame, a breath of gas. */
  private leaves(s: Strokes, r: Round, sun: number, calm: boolean, v: MountView | undefined, bright: number): void {
    const a = r.age;
    // The flame sits on the mouth and turns with the barrel; its smoke stays where it was.
    const bore = v ? v.angle : r.bore;
    const mouth = v ? reached(v, r.plan.mouth, 0) : { x: r.x0, y: r.y0 };
    const c = Math.cos(bore);
    const n = Math.sin(bore);
    const h = (k: number): number => hash2(r.seed, k, 19);
    s.from(false);
    if (a < FLAME.life) {
      // The next shot takes over before this one is out.
      const age = a / FLAME.life;
      // Three at a time, each coming and going softly: together they are always as bright.
      const k = Math.sin(Math.PI * age) ** 2 * FLAME.k * bright * (calm ? 0.45 : 1);
      const [red, green, blue] = FLAME.color;
      const some = (o: readonly [number, number], u: number): number => o[0] + (o[1] - o[0]) * u;
      const g = (i: number, q: number): number => hash2(r.seed, q, 31 + 100 * i);
      // The barrel that has just fired, and the side to which this one leans.
      const turn = h(1) * TAU;
      const [off, up] = [Math.sin(turn) * r.plan.ring, Math.cos(turn) * r.plan.ring];
      const side = h(5) > 0.5 ? 1 : -1;
      const [x, y] = [mouth.x - c * 0.05 - n * off, mouth.y - n * 0.05 + c * off];
      const tongue = (w: number, far: number, rise: number, wide: number, m: number, green1: number): void =>
        s.streak(x, r.h0 + up, y, x + Math.cos(w) * far, r.h0 + up + rise * far, y + Math.sin(w) * far, wide, red * m, green * m * green1, blue * m, SHAPE.flame);
      const lean = bore + side * (some(FLAME.lean, h(2)) * (1 - r.near) + some(NEAR.lean, h(2)) * r.near);
      const short = 1 - NEAR.short * r.near;
      const great = some(FLAME.great, h(9)) * (1 - 0.25 * age) * short;
      tongue(lean, great, 0.24 * (h(10) - 0.4), some(FLAME.broad, h(11)) * short, k, 1);
      const tongues = Math.floor(some(FLAME.tongues, h(3)) + 0.5);
      for (let i = 0; i < tongues; i++) tongue(bore + (i % 2 ? -1 : 1) * r.near * (0.6 + 0.8 * g(i, 1)) + side * (g(i, 1) - 0.3) * FLAME.fan * (1 - r.near), short * some(FLAME.long, g(i, 2) ** 1.5) * (1 - (0.2 + 0.5 * g(i, 3)) * age), 0.5 * (g(i, 6) - 0.4), some(FLAME.wide, g(i, 7)), k * (0.5 + 0.4 * g(i, 5)), 0.7 + 0.3 * g(i, 8));
      // Burning gas along the great one: its edge is torn.
      for (let i = 0; i < FLAME.gas; i++) {
        const d = great * (0.1 + 0.1 * i + 0.06 * g(i, 9)) * (1 + 0.2 * age);
        const q = (g(i, 10) - 0.5) * 0.4;
        const m = k * (1 - 0.22 * i);
        s.fire(x + Math.cos(lean) * d - n * q, r.h0 + up + 0.1 * i * g(i, 11), y + Math.sin(lean) * d + c * q, (0.56 + 0.3 * g(i, 12)) * short * (1 - 0.1 * i) * (1 + 0.35 * age), 3 * m, 1.15 * m, 0.2 * m, 0.9, g(i, 13) * TAU, r.seed + i);
      }
      const jets = Math.floor(some(FLAME.jets, h(4)) + 0.5);
      for (let i = 0; i < jets; i++) {
        const q = (o: number): number => hash2(r.seed, o, 29 + 100 * i);
        const at = (q(1) < 0.8 ? 1 : -1) * side;
        const w = bore + at * (0.6 + 0.8 * q(7));
        const far = some(FLAME.side, q(3) ** 1.4) * (1 - 0.4 * age);
        const ahead = r.plan.clamp - r.plan.mouth + 0.14 * (q(4) - 0.5);
        const wide = at * (0.35 + 0.65 * q(2)) * r.plan.wide;
        const [u, v] = [mouth.x + c * ahead - n * wide, mouth.y + n * ahead + c * wide];
        const m = k * (0.4 + 0.4 * q(5));
        s.streak(u, r.h0 + 0.12, v, u + Math.cos(w) * far, r.h0 + 0.12, v + Math.sin(w) * far, 0.12 + 0.12 * q(6), red * m, green * m * 0.8, blue * m * 0.6, SHAPE.flame);
      }
    }
    // Smoke: more than a few guns give it with every other shot only.
    if (a < GAS.life && r.smokes) {
      const [c, n] = [Math.cos(r.bore), Math.sin(r.bore)];
      const k = a / GAS.life;
      const way = 1 - (1 - k) ** 3;
      const w = r.bore + (h(12) > 0.5 ? 1 : -1) * (1.05 + 0.75 * h(6));
      const d = 0.15 + (GAS.out[0] + (GAS.out[1] - GAS.out[0]) * h(13)) * way;
      const ahead = -0.1 + 0.5 * h(14);
      s.smoke(r.x0 + c * ahead + Math.cos(w) * d + GAS.wind[0] * a * k, r.h0 + 0.05 + 0.5 * k, r.y0 + n * ahead + Math.sin(w) * d + GAS.wind[1] * a * k, (GAS.size[0] + (GAS.size[1] - GAS.size[0]) * way) * (0.8 + 0.4 * h(7)), SMOKE, 1.25, GAS.alpha * (1 - k) ** 1.3 * smoothstep(0, 0.1, a), h(8) * TAU + a * (h(7) - 0.5) * 0.6, r.seed, 1);
    }
  }

  /** The body of the stream: it stands as long as the gun fires and only its brightness breathes, so that nothing of it blinks. */
  private body(s: Strokes, g: Gun, v: MountView, bright: number): void {
    const p = reached(v, g.plan.mouth, 0);
    const h0 = WALL_H + g.plan.up + v.rise;
    const k = g.jet * g.holds * bright;
    const [c, n] = [Math.cos(v.angle), Math.sin(v.angle)];
    const far = g.end.far * 1.06;
    // Two lengths over one another, one from each end: a streak swells along its way, two of them are even.
    const line = (turn: number, off: number, wide: number, [red, green, blue]: Vec3): void => {
      const side = Math.sin(turn) * off;
      const [x, y, h] = [p.x + c * far - n * side, p.y + n * far + c * side, g.end.h + Math.cos(turn) * off * 0.5];
      s.streak(p.x, h0, p.y, x, h, y, wide, red * k, green * k, blue * k);
      s.streak(x, h, y, p.x, h0, p.y, wide, red * k, green * k, blue * k);
    };
    line(0, 0, BODY.wide * (1 + BODY.thick * g.dims), BODY.color);
    for (let i = 0; i < BODY.strands; i++) line(this.now * BODY.turns + (i * TAU) / BODY.strands + v.at.x, BODY.apart * (1 - g.dims), BODY.strand * (1 + BODY.thick * g.dims), BODY.bright);
  }

  /** A tracer on its way in the stream: short, sharp and nearly white. It ends where the round ends. */
  private flies(s: Strokes, r: Round, calm: boolean, far: number): void {
    if (r.age < 0 || !r.shown || (r.part > 0 && calm)) return;
    const [dx, dy, dz] = [r.x1 - r.x0, r.h1 - r.h0, r.y1 - r.y0];
    const way = Math.hypot(dx, dy, dz) || 1;
    const h = (k: number): number => hash2(r.seed, k, 41);
    const some = (o: readonly [number, number], u: number): number => o[0] + (o[1] - o[0]) * u;
    // Tiles from the muzzle.
    const now = (way * r.age) / r.flight + 0.3;
    const head = some(ROUND.head, h(2));
    const m = (0.75 + 0.45 * h(1)) * (calm ? 0.3 : 1) * (1 - NEAR.dull * r.near) * (r.part === 0 ? ROUND.closest + (1 - ROUND.closest) * far : ROUND.others * far);
    if (m < 0.02 || now - head > way) return;
    const [a, b] = [Math.max(0, now - head) / way, Math.min(way, now) / way];
    s.from(true);
    if (b > a) s.streak(r.x0 + dx * a, r.h0 + dy * a, r.y0 + dz * a, r.x0 + dx * b, r.h0 + dy * b, r.y0 + dz * b, some(ROUND.wide, h(4)), 5.6 * m, 4.3 * m, 2.2 * m);
  }

  private arrives(s: Strokes, r: Round, b: number, ground: number, sun: number, lit: number): void {
    const h = (k: number, i = 0): number => hash2(r.seed, k, 23 + 100 * i);
    const [x, z] = [r.x1, r.y1];
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    s.from(true);
    const main = r.part === 0;
    // Whatever it strikes: low dust that hangs over the place and drifts.
    if (main && b < HAZE.life && r.smokes) {
      const k = b / HAZE.life;
      const wide = HAZE.size[0] + (HAZE.size[1] - HAZE.size[0]) * (1 - (1 - k) ** 2);
      s.smoke(x + (h(30) - 0.5) * 0.7 + GAS.wind[0] * b, ground + HAZE.high + 0.15 * k, z + (h(31) - 0.5) * 0.7 + GAS.wind[1] * b, wide, SOIL, 0.85 + 0.2 * h(32), HAZE.alpha * (1 - 0.5 * r.near) * (1 - k) ** 1.2 * smoothstep(0, 0.15, b), h(33) * TAU, r.seed, 0.3);
    }
    if (!r.hit) {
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
        const k = (1 - b / life) * lit;
        const w = r.angle + (h(11, i) - 0.5) * NEAR.cone;
        const far = 0.25 + (NEAR.fast[0] + (NEAR.fast[1] - NEAR.fast[0]) * h(12, i)) * (b + 0.02);
        const first = Math.max(0.15, far - (NEAR.long[0] + (NEAR.long[1] - NEAR.long[0]) * h(13, i)));
        const low = (d: number): number => Math.max(ground + 0.03, y + 0.1 * h(18, i) - 0.12 * d);
        s.streak(x + Math.cos(w) * first, low(first), z + Math.sin(w) * first, x + Math.cos(w) * far, low(far), z + Math.sin(w) * far, NEAR.wide * (0.7 + 0.6 * h(18, i)), 5.2 * k, (3.2 + 0.6 * white) * k, (1.1 + white) * k);
      } else s.spark(x, y, z, back + (h(11, i) - 0.5) * SPLINTER.fan, SPLINTER.out[0] + (SPLINTER.out[1] - SPLINTER.out[0]) * h(12, i), SPLINTER.up[0] + (SPLINTER.up[1] - SPLINTER.up[0]) * h(13, i), b, SPLINTER.life[0] + (SPLINTER.life[1] - SPLINTER.life[0]) * h(14, i), ground, SPLINTER.wide * (0.7 + 0.5 * h(18, i)), 5.2 * lit, (3.5 + 0.6 * white) * lit, (1.3 + white) * lit);
    };
    const n1 = Math.round(SPLINTER.n[0] + (SPLINTER.n[1] - SPLINTER.n[0]) * h(19));
    if (r.skips) {
      this.glances(s, r, x, y, z, b, 1);
      splinters(main ? n1 : 1, 1);
      if (main && b < SPARK.life * 0.7) {
        const k = (1 - b / SPARK.life / 0.7) * lit;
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
      s.disc(x, y, z, SPARK.size * (0.6 + 0.4 * k), 4.2 * k * lit, 2.6 * k * lit, 1 * k * lit);
    }
    bit(1, r.seed, CHIPS, r.angle, 1.6);
    bit(0, r.seed + 700001, HOT, back, 2.8);
    for (let i = 0; i < (r.kills ? 6 : 1); i++) bit(i, r.seed + 900001, PIECES, i % 2 ? r.angle : back, 3.6);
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
}

/** So far on along that way, and so far aside. */
function turned(a: number, on: number, aside: number): Spot {
  return { x: Math.cos(a) * on - Math.sin(a) * aside, y: Math.sin(a) * on + Math.cos(a) * aside };
}
