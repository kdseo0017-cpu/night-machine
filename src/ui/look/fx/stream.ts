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
import { type MountView, type Show, STREAM_FIRE } from '../../show';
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
 * Each shot is seen as two streaks: a bright one with its tail,
 * and `gap` tiles behind it a thin one, a little beside it. What they flew through glows on for a moment, `trace` tiles
 * long, so that the eye sees one stream.
 */
const ROUND = { head: 0.7, tail: 1.9, wide: 0.13, gap: [0.75, 1.25] as const, aside: 0.07, trace: 6 };
/**
 * A round that hits is gone: it ends on the near side of the body, `near` tiles before its middle. One that misses goes
 * into the ground beside its target, `aside` tiles from it and never more than `past` tiles on; a row of misses walks along
 * with the fire [director 2026-12-26]. It passes nobody: where another body (`body` = half its width) stands in its line, it
 * falls on the other side, or `short` tiles before that one.
 */
const ENDS = { near: 0.26, body: 0.3, aside: [0.56, 0.76] as const, past: 0.85, row: 6, short: 0.45, bounce: 0.14 };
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
/** Hot barrels smoke: from this heat on, how long after the last shot, seconds between two wisps and how long each lives. */
const HEAT = { from: 0.2, after: 0.2, until: 1.5, every: 0.09, life: 2.2, firing: 0.2 };
/**
 * The empty cases stay for a while: some on the block of wall round the gun, the others on the deck at its foot. `near` and
 * `far` = how hard they are thrown for that. From five guns on every other one is enough: the whole base shares the pool.
 */
const CASE = { size: 0.15, life: 5, floor: 0.02, many: 4, stays: 0.4, near: 0.55, far: 2.3, most: 330 };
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

/** Rounds that are kept, the wisps, and how many times its normal speed the game may run at before less is drawn. */
const MOST = { rounds: 260, wisps: 160, rush: 3 };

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
  skips: boolean;
  there: boolean;
  outside: boolean;
  plan: StreamPlan;
}
interface Gun {
  plan: StreamPlan;
  glow: number;
  wisp: number;
  shots: number;
}
interface Case { x: number; y: number; h: number; turn: number; floor: number; far: number; seed: number; age: number }
interface Wisp { x: number; y: number; h: number; age: number; seed: number; k: number }
/** One that stands until the round that kills it is there. */
interface Doomed { id: number; x: number; y: number; age: number; worn: number }
interface Spot { x: number; y: number }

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
    if (!g) this.guns.set(w.gun, (g = { plan, glow: 0, wisp: 0, shots: 0 }));
    const { rise } = this.show?.mounts.get(w.gun) ?? { rise: 0 };
    const seed = this.seeds++;
    const h = (k: number): number => hash2(seed, k, 11);
    const [c, s] = [Math.cos(w.angle), Math.sin(w.angle)];
    const at = (ahead: number, side: number): Spot => ({ x: w.from.x + c * ahead - s * side, y: w.from.y + s * ahead + c * side });
    const from = at(plan.mouth, 0);
    // Whoever stands under the muzzle is hit along the barrel: seen from the mouth it would be backwards, into the base.
    const under = Math.hypot(w.to.x - w.from.x, w.to.y - w.from.y) < plan.mouth + 0.7;
    const a = under ? Math.atan2(w.to.y - w.from.y, w.to.x - w.from.x) : Math.atan2(w.to.y - from.y, w.to.x - from.x);
    const off = w.hit ? turned(a, -ENDS.near, (h(1) - 0.5) * 0.3) : this.beside(from, w, a, h);
    const to = { x: w.to.x + off.x, y: w.to.y + off.y };
    const outside = !this.aboard(to.x, to.y);
    const floor = outside ? GROUND_Y : 0;
    this.rounds.push({
      x0: from.x, y0: from.y, h0: WALL_H + plan.up + rise, x1: to.x, y1: to.y, h1: floor + (w.hit ? 0.3 + 0.16 * h(4) : 0.02), angle: under ? a : Math.atan2(to.y - from.y, to.x - from.x),
      bore: w.angle, age: 0, flight: Math.max(0.02, w.flight), seed, target: w.target, off, hit: w.hit, skips: w.glances > 0.5, there: false, outside, plan,
    });
    if (this.rounds.length > MOST.rounds) this.rounds.shift();
    // The cases: every one of a few guns, every other one of many, none in a fast game, where they would be a cloud.
    if (rush <= MOST.rush && (this.guns.size <= CASE.many || g.shots % 2 === 0)) {
      const out = at(plan.port.ahead, plan.port.side);
      const stays = h(9) < CASE.stays;
      this.cases.push({ x: out.x, y: out.y, h: WALL_H + plan.port.up + rise, turn: w.angle + Math.PI - 0.75, floor: stays ? WALL_H + 0.02 : CASE.floor, far: stays ? CASE.near : CASE.far, seed, age: -0.04 });
      if (this.cases.length > CASE.most) this.cases.shift();
    }
    g.shots++;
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
    const until = Math.max(0.3, (this.inLine(from, { x: w.to.x + first.x, y: w.to.y + first.y }) ?? far) - ENDS.short) / far;
    return { x: from.x + (w.to.x + first.x - from.x) * until - w.to.x, y: from.y + (w.to.y + first.y - from.y) * until - w.to.y };
  }

  /** Tiles to the first body on that line; null = the way is free. */
  private inLine(from: Spot, to: Spot): number | null {
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const [c, n] = [(to.x - from.x) / far, (to.y - from.y) / far];
    let first = Infinity;
    for (const m of this.show?.monsters.values() ?? []) {
      const on = (m.x - from.x) * c + (m.y - from.y) * n;
      if (on > 0 && on < Math.min(first, far + ENDS.body) && Math.abs((m.y - from.y) * c - (m.x - from.x) * n) < ENDS.body) first = on;
    }
    return first === Infinity ? null : first;
  }

  /** `dt` = seconds of the picture's time; `doomed` = who is dead in the world, but not yet in the picture. */
  update(board: Board, show: Show, dt: number, rush: number, doomed: Doomed[]): void {
    this.show = show;
    this.now += dt;
    for (const r of this.rounds) {
      r.age += dt;
      if (r.there) continue;
      const m = show.monsters.get(r.target) ?? doomed.find((d) => d.id === r.target);
      if (m) {
        r.x1 = m.x + r.off.x;
        r.y1 = m.y + r.off.y;
      }
      if (r.age < r.flight) continue;
      r.there = true;
      // Those that live are jerked by the show (`Show.bullets`).
      if (r.hit && m && 'age' in m && m.age < 0) {
        m.x += Math.cos(r.angle) * 0.05;
        m.y += Math.sin(r.angle) * 0.05;
      }
    }
    const life = rush > MOST.rush ? LIFE / 3 : LIFE;
    this.rounds = this.rounds.filter((r) => r.age - r.flight < life);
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
  private lit(show: Show): { key: number; glow: number; plan: StreamPlan; v: MountView }[] {
    return [...this.guns].flatMap(([key, { glow, plan }]) => {
      const v = show.mounts.get(key);
      return glow > 0.01 && v ? [{ key, glow, plan, v }] : [];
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
      let [sum, x, y] = [0, 0, 0];
      for (const g of group) {
        const p = reached(g.v, g.plan.mouth + GLOW.ahead, 0);
        sum += g.glow;
        x += p.x * g.glow;
        y += p.y * g.glow;
      }
      const k = GLOW.k * Math.min(1, sum) * (1 + GLOW.more * (Math.max(1, sum) - 1));
      const waver = this.breath(first.key, calm);
      rig.flash(x / sum, WALL_H + first.plan.up + GLOW.over, y / sum, GLOW.reach + 0.4 * (group.length - 1), GLOW.color, k * waver * (calm ? 0.7 : 1));
    }
  }

  // ---- the picture of it

  draw(s: Strokes, show: Show, ground: number, sun: number, calm: boolean): void {
    for (const r of this.rounds) {
      this.leaves(s, r, sun, calm);
      this.flies(s, r);
      if (r.there) this.arrives(s, r, r.age - r.flight, r.outside ? ground : 0, sun);
    }
    s.from(false);
    for (const g of this.lit(show)) {
      const k = g.glow * this.breath(g.key, calm) * (calm ? 0.5 : 1);
      const p = reached(g.v, g.plan.mouth + 0.12, 0);
      const { size, core } = GLOW.halo;
      s.disc(p.x, WALL_H + g.plan.up + g.v.rise + 0.05, p.y, size, 0.62 * k, 0.3 * k, 0.07 * k);
      s.disc(p.x, WALL_H + g.plan.up + g.v.rise + 0.06, p.y, core, 1.9 * k, 1.05 * k, 0.32 * k);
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
      const [off, up] = [Math.sin(turn) * r.plan.ring, Math.cos(turn) * r.plan.ring];
      const drift = (h(2) - 0.5) * 0.7;
      const tongues = Math.floor(some(FLAME.tongues, h(3)) + 0.5);
      for (let i = 0; i < tongues; i++) {
        const g = (q: number): number => hash2(r.seed, q, 31 + 100 * i);
        const w = r.bore + drift + (g(1) - 0.5) * FLAME.lean;
        // Most are short, now and then one licks out; each sinks back at its own pace.
        const far = some(FLAME.long, g(2) ** 1.8) * (1 - (0.2 + 0.5 * g(3)) * age);
        const [x, y] = [r.x0 - c * 0.03 - n * (off + (g(4) - 0.5) * 0.1), r.y0 - n * 0.03 + c * (off + (g(4) - 0.5) * 0.1)];
        const m = k * (0.55 + 0.45 * g(5));
        s.streak(x, r.h0 + up, y, x + Math.cos(w) * far, r.h0 + up + 0.2 * (g(6) - 0.4) * far, y + Math.sin(w) * far, some(FLAME.wide, g(7)), red * m, green * m * (0.7 + 0.3 * g(8)), blue * m, SHAPE.flame);
      }
      const jets = Math.floor(some(FLAME.jets, h(4)) + 0.5);
      for (let i = 0; i < jets; i++) {
        const g = (q: number): number => hash2(r.seed, q, 29 + 100 * i);
        const side = (g(1) < 0.75 ? 1 : -1) * (h(5) > 0.5 ? 1 : -1);
        const at = side * (0.35 + 0.65 * g(2));
        const w = r.bore + side * (0.5 + 1 * g(7));
        const far = some(FLAME.side, g(3) ** 1.6) * (1 - 0.4 * age);
        const ahead = r.plan.clamp - r.plan.mouth + 0.14 * (g(4) - 0.5);
        const [x, y] = [r.x0 + c * ahead - n * at * r.plan.wide, r.y0 + n * ahead + c * at * r.plan.wide];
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
    const h = (k: number, i = 0): number => hash2(r.seed, k, 23 + 100 * i);
    const [x, z] = [r.x1, r.y1];
    const c = Math.cos(r.angle);
    const n = Math.sin(r.angle);
    s.from(true);
    if (!r.hit) {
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
    if (r.skips) {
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
    s.fragment(x, y, z, ground, r.seed + 700001, 0, b, HOT, { angle: back, spread: 2.8 });
    // One larger piece with every round that bites.
    s.fragment(x, y, z, ground, r.seed + 900001, 0, b, PIECES, { angle: back, spread: 3.6 });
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
}

/** So far on along that way, and so far aside. */
function turned(a: number, on: number, aside: number): Spot {
  return { x: Math.cos(a) * on - Math.sin(a) * aside, y: Math.sin(a) * on + Math.cos(a) * aside };
}
