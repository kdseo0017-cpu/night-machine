/**
 * The pulse emitter at work: what a very strong electromagnetic pulse would do to air, dust and bodies. While it waits its searchlight
 * throws a thin cold cone into the dark. The turret whips round to the one monster that was pointed at and the light holds it, the air in
 * the beam trembles; along the beam the air bends like glass and drags the dust after it. Round that one everything is drawn in for a
 * blink, then one great swell of bent air runs out. The iron in the sand stands up along the lines of the field and trembles for as long
 * as it holds; the eyes of all who were caught are out, and their limbs are locked. Then the needles fall and the eyes come back one by
 * one. For looking only (tools/range/packs/pulse.ts): the game has no rule for it yet.
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { MonsterView, Show } from '../../show';
import type { Spot } from '../../session';
import { GROUND_Y, WALL_H } from '../dims';
import type { Vec3 } from '../gl/geo';
import type { Stage } from '../fx';
import type { LightRig } from '../lights';
import { PLAN, build, pose } from '../models/kit/pulse';
import type { Rig } from '../models';
import { hash2, smoothstep } from '../noise';
import { buildModel } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { C, type LampDef } from '../tiers';
import { Arcs } from './arcs';
import { Filings, type Lump } from './filings';
import { Press, PRESS, edgeAt, ringAt, ringWhen } from './press';
import { LINE, Ribbons } from './ribbon';

const TAU = Math.PI * 2;
/** Seconds of its course, tiles of its reach, and for how long a monster stands stunned. [Claude, for testing] */
export const PULSE = {
  swing: 0.15, reach: 11, radius: 3.6,
  /** When it leaves; it is at the target `PRESS.flight` later. */
  waves: 0.15, swell: 0.45,
  /** From the swell on the field holds for so long; after it they come to one by one, the last so much later. Together 1.2 to 1.8 s. */
  holds: 1.35, wakes: 0.45,
  /** A new chip is pushed in so long after the shot, and is home a little later. The game will have an otter do it. */
  chip: 2.6, push: 0.45,
};
const HIT = PULSE.waves + PRESS.flight;
/** Seconds after the shot at which the swell begins and all eyes go out, and at which the field falls. */
const OUT = HIT + PRESS.draw, FALL = OUT + PULSE.holds;
/** Guns that go off within so many seconds of one another share one light. */
const NEIGHBOUR = 0.6;
/** The glow of air under high voltage: a pale cold violet. */
const VIOLET = C('#bdb2ff'), PALE = C('#d9d6ff');
/** What stays over the place lies on orange sand, which eats the blue: a little bluer, so that it is seen as the same. */
const STAY = C('#a7a5ff');
/** Hair-thin sparks between a body and the ground: seconds between two of one body, how many there may be at once of all, how long one lives. [Claude, for testing] */
const SPARKS = { every: [0.3, 0.8] as const, most: 5, life: 0.07 };
const DUST = { night: [0.2, 0.17, 0.14] as Vec3, day: [0.52, 0.42, 0.31] as Vec3, seen: [0.11, 0.1, 0.12] as Vec3 };
const GRIT: Burst = { out: [0.3, 1.5], up: [1.3, 3.6], size: [0.09, 0.25], life: 1.7, hot: 0, color: [0.25, 0.175, 0.115], tone: [0.5, 1.25], from: 0.1 };
const GRASS: Burst = { out: [0.3, 1.3], up: [1.2, 2.8], size: [0.1, 0.22], life: 1.4, hot: 0, color: [0.11, 0.125, 0.06], tone: [0.7, 1.2], from: 0.12 };

/**
 * Its searchlight: cold white, thinner and crisper than the lamps of the base. While it waits it is a drawn shaft of lit air and one of the
 * short line lights (gl/lit.ts), which lies on ground and bodies and throws no shadow; only for the lock it is a searchlight like theirs.
 * [Claude, for testing]
 */
const COLD = C('#d3e2ff');
const LOCK: LampDef = { color: COLD, intensity: 380, angle: 0.125, penumbra: 0.5, range: 16, focus: 1.2, air: 0.004 };
const IDLE = { far: 6.2, high: 1.5, spot: 1.95, k: 80 };
/** The base answers the swell: its lamps and this one sink once: seconds down, how long they stay there, seconds up, how far. Two within `apart` seconds are one. [Claude, for testing] */
const SURGE = { down: 0.07, stay: 0.13, up: 0.28, by: 0.68, apart: 1.1 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const near = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Half the width of the cone where it ends, by its length. */
const halfOf = (long: number): number => Math.min(2, 0.5 + PRESS.spread * long * 0.45);

/** What the range does for it. */
export interface Hold {
  /** They stand stunned: each from `after` seconds on, for so many seconds. */
  stun(who: readonly { id: number; after: number; seconds: number }[]): void;
  play(sound: string, at: Spot, power?: number): void;
}
export interface Stand extends Spot {
  angle: number;
}
interface Caught {
  id: number;
  x: number;
  y: number;
  /** Seconds after the shot at which it comes to. */
  wakes: number;
  seed: number;
  size: number;
  /** Seconds until its next spark. */
  next: number;
}
interface Shot {
  gun: Gun;
  target: number;
  /** Where the target is; from the blow on it stays where that was. */
  x: number;
  y: number;
  t: number;
  seed: number;
  /** 0-1: how much of its light falls on the ground. */
  light: number;
  struck: boolean;
  caught: Caught[];
  /** The lamps of the base answer this one. */
  surge: boolean;
  fell: boolean;
  /** Those that the waves have met on their way. */
  met: Set<number>;
}
interface Gun extends Stand {
  i: number;
  aim: number;
  from: number;
  /** Seconds since it was told to fire. */
  t: number;
  loaded: number;
  /** Where its light lies, and how much of it is the lock, 0-1. */
  look: { x: number; y: number };
  lock: number;
}

export class Pulse {
  private readonly model: Rig;
  private readonly press: Press;
  private readonly arcs: Arcs;
  private readonly rays: Ribbons;
  private readonly sand: Filings;
  private sparks: { c: Caught; age: number; seed: number }[] = [];
  private surged = -9;
  private calm = false;
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private seeds = 1;
  private now = 0;
  private last = -9;
  private sun = 0;
  private show: Show | null = null;
  private board: Board | null = null;

  constructor(private readonly stage: Stage, private readonly hold: Hold) {
    this.model = buildModel(() => build({ cap: 4 }));
    stage.scene.add(this.model);
    this.press = new Press(stage.over);
    this.arcs = new Arcs(stage.scene);
    this.rays = new Ribbons(stage.scene, 8);
    this.sand = new Filings(stage.scene, stage.quality === 'light' ? 0.55 : 1);
  }

  set(stands: readonly Stand[]): void {
    this.guns = stands.map((p, i) => ({ ...p, i, aim: p.angle, from: p.angle, t: 99, loaded: 1, lock: 0, look: { x: p.x + Math.cos(p.angle) * IDLE.far, y: p.y + Math.sin(p.angle) * IDLE.far } }));
    this.free();
    this.shots = [];
    this.sparks = [];
    this.sand.clear();
    this.last = this.surged = -9;
  }
  private free(): void {
    for (const s of this.shots) for (const c of s.caught) {
      const v = this.show?.monsters.get(c.id);
      if (v) v.jam = null;
    }
  }
  /** Takes the chips out, or puts them in. */
  load(on: boolean): void {
    for (const g of this.guns) Object.assign(g, { loaded: on ? 1 : 0, t: on ? 99 : -1 });
  }
  get ready(): boolean {
    return this.guns.some((g) => g.loaded >= 1);
  }

  /** The gun nearest to that monster that has a chip fires at it. */
  fire(id: number, gun?: number): boolean {
    const at = this.show?.monsters.get(id);
    if (!at) return false;
    const [g] = this.guns.filter((q) => q.loaded >= 1 && (gun === undefined || q.i === gun) && Math.hypot(q.x - at.x, q.y - at.y) < PULSE.reach).sort((p, q) => Math.hypot(p.x - at.x, p.y - at.y) - Math.hypot(q.x - at.x, q.y - at.y));
    if (!g) return false;
    g.t = 0;
    g.from = g.aim;
    g.loaded = 0;
    const light = this.now - this.last < NEIGHBOUR ? 0.15 : 1;
    if (light === 1) this.last = this.now;
    this.shots.push({ gun: g, target: id, x: at.x, y: at.y, t: 0, seed: this.seeds++, light, struck: false, caught: [], surge: false, fell: false, met: new Set() });
    this.hold.play('charge', g);
    return true;
  }

  update(dt: number, board: Board, show: Show): void {
    this.show = show;
    this.board = board;
    this.now += dt;
    for (const g of this.guns) {
      const was = g.t;
      if (g.t >= 0) g.t += dt;
      const own = this.shots.find((s) => s.gun === g), shot = own && own.t < HIT ? own : undefined;
      if (shot) {
        // It overshoots by a hair and stands.
        const u = clamp01(g.t / PULSE.swing), k = 1 - (1 - u) ** 3 + 0.12 * Math.sin(u * Math.PI) * u;
        g.aim = g.from + near(g.from, Math.atan2(shot.y - g.y, shot.x - g.x)) * k;
      } else if (g.t > 2.2) g.aim += near(g.aim, g.angle) * (1 - Math.exp(-dt * 2.4));
      // The light holds that one as long as it stands stunned, then goes back to its watch.
      const held = own !== undefined && own.t < 2.1, ease = 1 - Math.exp(-dt * (held ? 26 : 2.4));
      const far = held ? Math.hypot(own.x - g.x, own.y - g.y) : IDLE.far, was2 = Math.hypot(g.look.x - g.x, g.look.y - g.y), now = was2 + (far - was2) * ease;
      g.look = { x: g.x + Math.cos(g.aim) * now, y: g.y + Math.sin(g.aim) * now };
      g.lock += ((held ? 1 : 0) - g.lock) * ease;
      if (g.t >= 0) g.loaded = Math.max(g.loaded, clamp01((g.t - PULSE.chip) / PULSE.push));
      if (was < PULSE.chip + PULSE.push && g.t >= PULSE.chip + PULSE.push && was >= 0) this.hold.play('click', g);
    }
    for (const s of this.shots) {
      const was = s.t;
      s.t += dt;
      if (!s.struck) {
        const v = show.monsters.get(s.target);
        if (v) [s.x, s.y] = [v.x, v.y];
        if (was < PULSE.waves && s.t >= PULSE.waves) {
          this.hold.play('thump', s.gun, s.light < 1 ? 0.6 : 1);
          this.stage.shove('mortar', Math.cos(s.gun.aim), Math.sin(s.gun.aim));
        }
        if (s.t >= HIT) this.strike(s, board, show);
      }
      if (s.t > PULSE.waves && was < HIT + 0.05) this.jolt(s, show);
      if (was < OUT && s.t >= OUT && this.now - this.surged > SURGE.apart) {
        s.surge = true;
        this.surged = this.now;
      }
      if (!s.fell && s.t >= FALL) {
        s.fell = true;
        this.hold.play('fall', s, s.light < 1 ? 0.6 : 1);
      }
      for (const c of s.caught) this.lock(c, s, dt, show);
    }
    this.sparks = this.sparks.filter((p) => (p.age += dt) < SPARKS.life);
    this.shots = this.shots.filter((s) => s.t < FALL + PULSE.wakes + 0.5);
  }

  /** One that is caught: its eyes, and now and then a spark into the ground. */
  private lock(c: Caught, s: Shot, dt: number, show: Show): void {
    const v = show.monsters.get(c.id), age = s.t - OUT, late = s.t - c.wakes;
    if (!v || age < 0) return;
    [c.x, c.y] = [v.x, v.y];
    // They come back in two or three starts, each in its own way.
    const starts = late > 0 ? 1 : late > -0.34 && hash2(Math.floor(late / 0.055), c.seed, 71) < 0.42 ? 0.75 : 0;
    // Another pulse may hold it longer: that one has the word.
    const held = this.shots.some((o) => o !== s && o.t >= OUT && o.caught.some((q) => q.id === c.id && q.wakes - o.t > c.wakes - s.t));
    if (!held) v.jam = late > 0.02 ? null : { age, eyes: starts };
    c.next -= dt;
    if (c.next > 0 || s.t > FALL) return;
    c.next = mix(...SPARKS.every, Math.random());
    if (this.sparks.length < SPARKS.most) this.sparks.push({ c, age: 0, seed: Math.floor(Math.random() * 1e6) });
  }

  /** Whoever stands in the way of the waves is knocked aside and forward a little when the first of them is there. */
  private jolt(s: Shot, show: Show): void {
    const { gun: g } = s, [dx, dy] = [s.x - g.x, s.y - g.y], long = Math.max(0.5, Math.hypot(dx, dy)), [c, d] = [dx / long, dy / long];
    const front = long * clamp01((s.t - PULSE.waves) / PRESS.flight);
    for (const [id, v] of show.monsters) {
      const ahead = (v.x - g.x) * c + (v.y - g.y) * d, side = (v.y - g.y) * c - (v.x - g.x) * d;
      if (ahead < 0.3 || ahead > front || Math.abs(side) > halfOf(long) * (0.35 + 0.65 * (ahead / long)) || s.met.has(id)) continue;
      s.met.add(id);
      const k = id === s.target ? 0.1 : 0.26, aside = Math.sign(side || 1) * 0.45;
      v.kx += (c - d * aside) * k;
      v.ky += (d + c * aside) * k;
    }
  }

  private strike(s: Shot, board: Board, show: Show): void {
    s.struck = true;
    const h = (i: number, k: number): number => hash2(i, s.seed, k), turn = s.seed * 5.3;
    const edge = (angle: number): number => PULSE.radius * edgeAt(angle, turn);
    const great = (def: string): boolean => (board.cfg.monsters[def]?.size ?? 1) >= 3;
    s.caught = [];
    for (const m of board.b.monsters) {
      const v = show.monsters.get(m.id);
      if (!v || Math.hypot(v.x - s.x, v.y - s.y) > edge(Math.atan2(v.y - s.y, v.x - s.x))) continue;
      const i = s.caught.length, big = great(m.def);
      // The great one that was meant is the last to come to.
      s.caught.push({ id: m.id, x: v.x, y: v.y, wakes: FALL + PULSE.wakes * (big ? 1 : h(i, 2)), seed: Math.floor(h(i, 1) * 900), size: big ? 2 : 1, next: SPARKS.every[1] * h(i, 3) });
    }
    this.hold.stun(s.caught.map((c) => ({ id: c.id, after: PRESS.draw, seconds: c.wakes - OUT })));
    this.hold.play('burst', s, s.light < 1 ? 0.6 : 1);
    // Bodies and rocks gather the iron round them.
    const { d } = board, lumps: Lump[] = s.caught.map((c) => ({ x: c.x, y: c.y, r: c.size > 1 ? 0.85 : 0.36 }));
    for (let y = Math.floor(s.y - PULSE.radius); y <= s.y + PULSE.radius; y++) for (let x = Math.floor(s.x - PULSE.radius); x <= s.x + PULSE.radius; x++) if (this.rock(x, y)) lumps.push({ x: x + 0.5, y: y + 0.5, r: 0.55 });
    const start = this.now - s.t + OUT;
    this.sand.raise(s, s.gun.aim, s.seed * 31, edge, (far) => start + ringWhen(far / PULSE.radius) * PULSE.swell * 0.9, this.now - s.t + FALL, lumps, (x, y) => !this.aboard(x, y) && !this.rock(Math.floor(x), Math.floor(y)) && x > 0 && y > 0 && x < d.width);
  }

  private rock(x: number, y: number): boolean {
    const board = this.board, kind = board?.d.land[y * board.d.width + x] ?? 0;
    return kind > 0 && Object.values(board?.cfg.terrain ?? {})[kind - 1]?.blocksMove === true;
  }
  private aboard(x: number, y: number): boolean {
    const d = this.board?.d;
    return d !== undefined && d.deck[Math.floor(y) * d.width + Math.floor(x)] === 1;
  }
  /** 0-1: how far the lamps sink, so many seconds after the swell began. Once, softly down and up. The calm picture leaves it out. */
  private sink(t: number): number {
    return this.calm ? 0 : SURGE.by * smoothstep(0, SURGE.down, t) * (1 - smoothstep(SURGE.down + SURGE.stay, SURGE.down + SURGE.stay + SURGE.up, t));
  }
  private power(g: Gun): number {
    return 1 - this.sink(g.t < 0 ? -1 : g.t - OUT);
  }
  /** The same for the lamps of the base. */
  get sag(): number {
    return this.shots.reduce((most, s) => (s.surge ? Math.max(most, this.sink(s.t - OUT)) : most), 0);
  }
  private glass(g: Gun): [number, number, number] {
    const { ahead, side, up } = PLAN.lamp, [c, s] = [Math.cos(g.aim), Math.sin(g.aim)];
    return [g.x + c * ahead - s * side, WALL_H + up, g.y + s * ahead + c * side];
  }
  private mouth(g: Gun): [number, number, number] {
    return [g.x + Math.cos(g.aim) * (PLAN.ahead + 0.12), WALL_H + PLAN.up, g.y + Math.sin(g.aim) * (PLAN.ahead + 0.12)];
  }

  light(rig: LightRig, calm: boolean): void {
    this.calm = calm;
    const soft = calm ? 0.35 : 1, dark = 1 - this.sun;
    for (const g of this.guns) {
      const k = this.power(g) * dark, [x, h, y] = this.glass(g), { look, lock } = g;
      if (k < 0.02) continue;
      // It weighs more than the lamps of the base only while it holds somebody: then it throws a shadow.
      rig.cone(9000 + g.i, x + Math.cos(g.aim) * 0.5, h, y + Math.sin(g.aim) * 0.5, look.x, GROUND_Y + 0.35, look.y, LOCK, k * lock, 3);
      const idle = k * (1 - lock), [c, s] = [Math.cos(g.aim) * 0.45, Math.sin(g.aim) * 0.45];
      if (idle > 0.02) rig.line(look.x - c, GROUND_Y + IDLE.high, look.y - s, look.x + c, GROUND_Y + IDLE.high, look.y + s, IDLE.spot, COLD, IDLE.k * idle);
      // What the lens scatters lies on its own wings.
      rig.flash(x + Math.cos(g.aim) * 0.12, h + 0.42, y + Math.sin(g.aim) * 0.12, 1.1, COLD, 0.85 * k);
    }
    for (const s of this.shots) {
      const { gun: g, t } = s, [x, h, y] = this.mouth(g);
      const face = smoothstep(0.03, 0.17, t) * (1 - smoothstep(0.3, 0.5, t));
      rig.flash(x + Math.cos(g.aim) * 0.5, h + 0.3, y + Math.sin(g.aim) * 0.5, 4.2, PALE, 5 * face * mix(0.4, 1, s.light) * soft);
      const b = t - OUT;
      if (b < 0) continue;
      // The swell carries a short pale light; what stays is the glow of the air over the place, until the field falls.
      const up = smoothstep(0, calm ? 0.2 : 0.05, b), stay = 1 - smoothstep(FALL - OUT - 0.1, FALL - OUT + 0.15, b), dim = this.sun > 0.5 ? 0 : 1;
      rig.flash(s.x, GROUND_Y + 1.8, s.y, mix(3, PULSE.radius * 2.6, ringAt(b / 0.35)), VIOLET, up * mix(20, 5, this.sun) * Math.exp(-b / 0.16) * s.light * soft);
      const two = Math.cos(s.seed) * 1.2, three = Math.sin(s.seed) * 1.2;
      for (const side of [-1, 1]) rig.flash(s.x + two * side, GROUND_Y + 2.1, s.y + three * side, PULSE.radius * 2, STAY, 8.5 * smoothstep(0, 0.3, b) * stay * dim);
    }
  }

  draw(brush: Strokes, { ground, sun, calm }: { ground: number; sun: number; calm: boolean }): void {
    const { model, press, arcs, rays } = this;
    this.sun = sun;
    model.begin();
    rays.begin();
    for (const g of this.guns) {
      const t = g.t < 0 ? 99 : g.t, breath = 0.62 + 0.38 * Math.sin(this.now * 1.5 + g.i);
      const lit = [0, 1, 2].map((i) => smoothstep(0.02 + i * 0.04, 0.07 + i * 0.045, t) * (1 - smoothstep(0.34, 0.46 + i * 0.03, t)));
      const kick = t < PULSE.waves ? 0 : Math.exp(-(t - PULSE.waves) * 7) * Math.cos((t - PULSE.waves) * 15);
      pose(model, {
        x: g.x, y: WALL_H, z: g.y, out: g.angle, aim: g.aim, lit, hot: smoothstep(0.1, 0.18, t) * (1 - smoothstep(0.32, 0.45, t)),
        // The chip gives all it has and is burnt; it lies there dark until another one is pushed in.
        chip: g.t < 0 ? 0 : t < PULSE.chip - 0.4 ? 1 : t < PULSE.chip ? 1 - smoothstep(PULSE.chip - 0.4, PULSE.chip - 0.1, t) : g.loaded,
        charge: g.t < 0 ? 0 : t < PULSE.chip - 0.4 ? 2.2 * (1 - smoothstep(0.1, 0.5, t)) : g.loaded >= 1 ? breath : 0.4 * g.loaded,
        kick, lamp: this.power(g) * (0.72 + 0.28 * g.lock),
      });
      // The thin shaft of its light in the air, by night only.
      const beam = (1 - sun) * this.power(g) * (1 - 0.55 * g.lock) * 0.17, [x, h, y] = this.glass(g), wide = mix(0.95, 1.5, g.lock);
      if (beam > 0.004) rays.put(LINE.shaft, x, h, y, g.look.x + Math.cos(g.aim) * 0.5 * (1 - g.lock), ground + 0.15, g.look.y + Math.sin(g.aim) * 0.5 * (1 - g.lock), 0.13, wide, COLD.r * beam, COLD.g * beam, COLD.b * beam, 0, 0, g.i, 0.2);
      const halo = this.power(g) * mix(0.16, 0.05 + 0.16 * g.lock, sun);
      brush.disc(x, h + 0.02, y, 0.62, COLD.r * halo, COLD.g * halo, COLD.b * halo);
      // The faint light of the chip on the iron round it.
      if (g.loaded >= 1) brush.disc(g.x - Math.cos(g.aim) * PLAN.socket.back, WALL_H + PLAN.socket.up + 0.08, g.y - Math.sin(g.aim) * PLAN.socket.back, 0.62, 0.055 * breath, 0.034 * breath, 0.16 * breath);
    }
    model.end();
    rays.end();
    press.begin();
    arcs.begin(sun);
    this.sand.draw(this.now, ground, sun);
    for (const s of this.shots) this.drawShot(s, brush, ground, sun, calm);
    for (const { c, age, seed } of this.sparks) {
      const h = (k: number): number => hash2(seed, k), a = h(1) * TAU, r = 0.3 * c.size, far = r + 0.18 + 0.25 * h(2);
      arcs.put(c.x + Math.cos(a) * r, ground + 0.3 * c.size, c.y + Math.sin(a) * r, c.x + Math.cos(a + 0.5 * (h(3) - 0.5)) * far, ground + 0.03, c.y + Math.sin(a + 0.5 * (h(3) - 0.5)) * far, 0.07, 1 - 0.5 * (age / SPARKS.life), h(4) * 9, 0.006, 0, 0.55);
    }
    press.end();
    arcs.end();
  }

  private drawShot(s: Shot, brush: Strokes, ground: number, sun: number, calm: boolean): void {
    const { press, arcs } = this;
    const { gun: g, t } = s;
    const h = (i: number, k: number): number => hash2(i, s.seed, k);
    const [x0, h0, y0] = this.mouth(g), long = Math.max(0.6, Math.hypot(s.x - x0, s.y - y0)), way = Math.atan2(s.y - y0, s.x - x0);
    const [ca, sa] = [Math.cos(way), Math.sin(way)], half = halfOf(long);
    const dust = DUST.night.map((v, i) => mix(v, DUST.day[i] as number, sun)) as [number, number, number], glint = calm ? 0.5 : 1;
    const puff = (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number): void => {
      brush.smoke(x, up, y, size, dust, 1.05, alpha, turn, seed, 0.6);
      // In the black of night it has a faint grey of its own, or nobody would see where the air went.
      if (sun < 0.9) brush.fire(x, up, y, size, DUST.seen[0] * (1 - sun), DUST.seen[1] * (1 - sun), DUST.seen[2] * (1 - sun), alpha, turn, seed);
    };
    const run = t - PULSE.waves, seed = s.seed * 5.3;
    // Locked: the air in the beam trembles, and so it stays, more faintly, while the light holds that one.
    press.tremble(x0, h0, y0, way, long, ground + 0.45, half * 0.6, this.now, seed, smoothstep(0.02, 0.1, t) * mix(0.35, 1, 1 - smoothstep(OUT, OUT + 0.3, t)) * (1 - smoothstep(FALL - 0.2, FALL, t)));
    press.way(x0, h0, y0, way, long, ground + 0.45, half, run / PRESS.flight, seed, 1, 0.05 * glint);
    // What it blows off the top of its own wall.
    if (run > 0 && run < 0.7) {
      brush.from(false);
      const k = run / 0.7;
      for (let i = 0; i < 7; i++) {
        const side = (h(i, 11) - 0.5) * 1.1, d = 0.3 + 0.5 * (1 - (1 - k) ** 3) * (0.6 + h(i, 12));
        puff(g.x + ca * d - sa * side, WALL_H + 0.1 + 0.2 * k, g.y + sa * d + ca * side, 0.18 + 0.42 * k, 0.4 * (1 - k) ** 1.6, i, i + s.seed);
      }
      // Two or three sparks at the post, when the panels go dark.
      for (let i = 0; i < 3; i++) if (run > 0.2 + 0.12 * i) brush.spark(g.x - ca * 0.05 + (i - 1) * 0.12 * -sa, WALL_H + 0.62, g.y - sa * 0.05 + (i - 1) * 0.12 * ca, h(i, 13) * TAU, 0.8 + h(i, 14), 1 + h(i, 15), run - 0.2 - 0.12 * i, 0.3, WALL_H, 0.045, 2.4, 1.9, 4.2);
    }
    brush.from(true);
    // Under the cone: where its waves touch the ground they press the dust off it, in pieces of arcs that rush on a little.
    if (run > 0 && run < 1.1) for (let i = 0; i < 30; i++) {
      const row = Math.floor(i / 5), far = (0.34 + 0.13 * row) * long, b = run - PRESS.flight * (far / long) * 0.9 - 0.02 * h(row, 16);
      if (b < 0 || b > 0.75 || h(i, 17) < 0.22) continue;
      const k = b / 0.75, r = mix(PRESS.mouth, half, far / long), c = (((i % 5) + h(i, 18)) / 5) * 2 - 1;
      const d = far - 0.4 * r * (1 - Math.sqrt(1 - c * c * 0.9)) + (0.9 + 0.7 * h(i, 19)) * (1 - (1 - k) ** 3), side = c * r * (1 + 0.35 * k);
      if (far + d * 0 > long) continue;
      puff(x0 + ca * d - sa * side, ground + 0.14 + 0.3 * k, y0 + sa * d + ca * side, 0.26 + 0.6 * k, 0.8 * smoothstep(0, 0.05, b) * (1 - k) ** 1.7, i + b, i + s.seed);
    }
    // Dust that the waves drag along through the light, low over the heads.
    if (run > 0 && run < 0.75) for (let i = 0; i < 34; i++) {
      const b = run - 0.12 * h(i, 61);
      if (b < 0) continue;
      const go = 1 - (1 - Math.min(1, b / (PRESS.flight * 1.5))) ** 1.8, far = Math.min(long, (0.25 + 0.95 * h(i, 62)) * long * go + 0.2), c = (h(i, 63) + h(i, 64) - 1) * 1.1;
      const side = c * mix(PRESS.mouth, half, far / long), k = b / 0.7;
      if (k >= 1) continue;
      puff(x0 + ca * far - sa * side, ground + 0.5 + 0.25 * h(i, 65), y0 + sa * far + ca * side, 0.16 + 0.2 * h(i, 66) + 0.5 * k, 0.42 * smoothstep(0, 0.04, b) * (1 - k) ** 1.6, i + b * 2, i * 3 + s.seed);
    }
    const a = t - HIT, b = t - OUT;
    if (a < 0) return;
    // Everything is drawn in for a blink: air, light and the dust that lay round it.
    press.draw(s.x, ground + 0.4, s.y, PULSE.radius * 0.75, seed, smoothstep(0, 0.07, a) * (1 - smoothstep(0, 0.04, b)));
    if (b < 0.05) for (let i = 0; i < 46; i++) {
      const w = h(i, 21) * TAU, k = clamp01(a / PRESS.draw), d = (0.9 + 1.7 * h(i, 22)) * (1 - 0.62 * k * k);
      puff(s.x + Math.cos(w) * d, ground + 0.12 + 0.1 * k, s.y + Math.sin(w) * d, 0.2 + 0.25 * h(i, 23), 0.5 * smoothstep(0, 0.5, k) * (1 - smoothstep(0, 0.05, b)), w, i + s.seed);
    }
    if (b < 0) return;
    const u = b / PULSE.swell;
    // The one great swell, and the dust that it sweeps before it: a torn front, thick here and missing there.
    if (u < 1) press.swell(s.x, ground + 0.3, s.y, PULSE.radius, ringAt(u), seed, smoothstep(0, 0.08, u) * (1 - smoothstep(0.6, 1, u)), 0.045 * glint);
    if (b < 1.5) for (let i = 0; i < 170; i++) {
      const w = (i / 170) * TAU + h(i, 24) * 0.2, whole = 0.5 + 0.5 * Math.sin(w * 3 + s.seed * 2.1) * Math.sin(w * 5.3 + s.seed);
      if (whole < 0.3) continue;
      const share = (0.35 + 0.65 * h(i, 25) ** 0.6) * edgeAt(w, seed), born = ringWhen(share) * PULSE.swell, over = Math.max(0, b - born), k = over / (0.55 + 0.5 * h(i, 26));
      if (k >= 1) continue;
      const d = PULSE.radius * Math.min(share, ringAt(u) * edgeAt(w, seed)) * (0.86 + 0.14 * h(i, 27)) + 0.4 * (1 - Math.exp(-over * 5));
      puff(s.x + Math.cos(w) * d, ground + 0.12 + 0.4 * k, s.y + Math.sin(w) * d, (0.14 + 0.4 * h(i, 28) ** 2) * (1 + 0.5 * Math.min(1, u)) + 0.5 * k, (0.35 + 0.45 * h(i, 29)) * whole * smoothstep(0.03, 0.2, u) * (1 - k) ** 1.7, w + b, i + s.seed);
    }
    // Small stones and tufts of grass jump where it passes.
    for (let i = 0; i < 44; i++) {
      const w = h(i, 31) * TAU, d = PULSE.radius * Math.sqrt(h(i, 32)) * 0.92, x = s.x + Math.cos(w) * d, y = s.y + Math.sin(w) * d;
      if (this.aboard(x, y)) continue;
      brush.fragment(x, ground + 0.03, y, ground, s.seed, i, b - ringWhen(d / PULSE.radius) * PULSE.swell, i % 4 === 0 ? GRASS : GRIT, { angle: w, spread: 1.6 });
    }
    // The needles strike the ground all at once: a thin breath of dust where they stood.
    const f = t - FALL;
    if (f > 0.05 && f < 0.6) for (let i = 0; i < 40; i++) {
      const w = h(i, 33) * TAU, d = PULSE.radius * Math.sqrt(h(i, 34)) * edgeAt(w, seed) * 0.95, k = (f - 0.05) / 0.55;
      if (!this.aboard(s.x + Math.cos(w) * d, s.y + Math.sin(w) * d)) puff(s.x + Math.cos(w) * d, ground + 0.1 + 0.15 * k, s.y + Math.sin(w) * d, 0.3 + 0.5 * k, 0.26 * smoothstep(0, 0.1, k) * (1 - k), w, i + s.seed);
    }
    // Over the whole place the air shimmers until the field falls.
    press.shimmer(s.x, ground + 0.5, s.y, PULSE.radius * 1.04, this.now, seed, smoothstep(0.1, 0.45, b) * (1 - smoothstep(-0.05, 0.12, f)), mix(0.075, 0.045, sun) * glint);
    // At the blow a few dry hairs of light leap from the one that was struck into the ground.
    if (b < 0.11) for (let i = 0; i < 5; i++) {
      const w = (i + 0.8 * h(i, 41)) * (TAU / 5), r = 0.55, to = r + 0.45 + 0.6 * h(i, 42);
      if (b > 0.04 + 0.07 * h(i, 43)) continue;
      arcs.put(s.x + Math.cos(w) * r, ground + 0.5, s.y + Math.sin(w) * r, s.x + Math.cos(w + 0.3) * to, ground + 0.03, s.y + Math.sin(w + 0.3) * to, 0.09, 0.95, h(i, 44) * 9, 0.005, 0, 0.6 * glint);
    }
  }

  meshes(): THREE.Object3D[] {
    return [this.model, this.press.mesh, this.arcs.mesh, this.rays.mesh, this.sand.mesh];
  }
  over(): boolean {
    return this.press.used;
  }
  dispose(): void {
    this.free();
    this.sand.dispose();
    this.model.removeFromParent();
    this.model.dispose();
    this.press.dispose();
    this.arcs.dispose();
    this.rays.dispose();
  }
}
