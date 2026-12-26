/**
 * The pulse emitter at work: a field that stops things. While it waits its searchlight throws a thin cold cone into the dark. Somebody
 * points at a place; the turret whips round, the light holds the place, and for a few seconds a strong pulse is poured along it. The air
 * over the place turns heavy and bends in slow swells, the sand lifts and hangs in it, and whoever is inside slows down, is pressed to the
 * ground and stands. It ends at once: light and wings drop, the sand falls, and they come to themselves, eyes first. For looking only
 * (tools/range/packs/pulse.ts): the game has no rule for it yet.
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { Show } from '../../show';
import type { Spot } from '../../session';
import { GROUND_Y, WALL_H } from '../dims';
import type { Vec3 } from '../gl/geo';
import type { Stage } from '../fx';
import type { LightRig } from '../lights';
import { PLAN, build, pose } from '../models/kit/pulse';
import type { Rig } from '../models';
import { hash2, smoothstep } from '../noise';
import { buildModel } from '../stamp';
import type { Strokes } from '../strokes';
import { C, type LampDef } from '../tiers';
import { Press, PRESS, SWELL, crestAt, edgeAt } from './press';
import { LINE, Ribbons } from './ribbon';
import { SAND, Sand } from './sand';

const TAU = Math.PI * 2;
/** Seconds of its course and tiles of its reach. How long and how wide the field is, is asked for with the shot. [Claude, for testing] */
export const PULSE = {
  swing: 0.15, reach: 12,
  /** When it leaves; it is at the place `PRESS.flight` later. */
  waves: 0.15,
  /** A new chip is pushed in so long after the end, and is home a little later. The game will have an otter do it. */
  chip: 1.3, push: 0.45,
};
/** They slow down in `slows` seconds and come to themselves within `wakes`, eyes first; a big body stands for this share of the time. [Claude, for testing] */
export const HELD = { slows: 0.2, wakes: 0.3, big: 0.5, eyes: 0.07 };
const HIT = PULSE.waves + PRESS.flight;
/** Seconds after the shot at which the field stands. */
const OUT = HIT + PRESS.draw;
/** The glow of air under high voltage: a pale cold violet. What it lends to the things round the place is almost white: pale rock stays pale. */
const PALE = C('#d9d6ff'), STAY = C('#e6e4f6');
/** While the field stands the searchlight of the gun goes down to this share: the place is lit by what hangs in it. [Claude, for testing] */
const DIMMED = 0.1;
const DUST = { night: [0.2, 0.17, 0.14] as Vec3, day: [0.52, 0.42, 0.31] as Vec3, seen: [0.11, 0.1, 0.12] as Vec3 };

/**
 * Its searchlight: cold white, thinner and crisper than the lamps of the base. While it waits it is a drawn shaft of lit air and one of the
 * short line lights (gl/lit.ts), which lies on ground and bodies and throws no shadow; only while it holds a place it is a searchlight like
 * theirs. [Claude, for testing]
 */
const COLD = C('#d3e2ff');
const LOCK: LampDef = { color: COLD, intensity: 380, angle: 0.125, penumbra: 0.5, range: 16, focus: 1.2, air: 0.004 };
const IDLE = { far: 6.2, high: 1.5, spot: 1.95, k: 80 };
/** The lamps of the base sink once when the field takes the place: seconds down, how long they stay there, seconds up, how far. Two within `apart` seconds are one. [Claude, for testing] */
const SURGE = { down: 0.07, stay: 0.1, up: 0.28, by: 0.45, apart: 1.1 };
/** At the end its own light drops, stays down and comes back: seconds. */
const DROP = { down: 0.05, stay: 0.3, up: 0.7 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const near = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Half the width of the cone where it ends, by its length. */
const halfOf = (long: number): number => Math.min(2, 0.5 + PRESS.spread * long * 0.45);

/** What the range does for it. */
export interface Hold {
  /** They stop where they are: each from `after` seconds on, for so many seconds. */
  stun(who: readonly { id: number; after: number; seconds: number }[]): void;
  play(sound: string, at: Spot, power?: number): void;
}
export interface Stand extends Spot {
  angle: number;
}
/** How long the field stands, and how far it goes. */
export interface Size {
  seconds: number;
  radius: number;
}
interface Caught {
  id: number;
  big: boolean;
  /** Seconds after the shot at which it was caught, at which it is let go, and at which it is itself again. */
  from: number;
  until: number;
  wakes: number;
  /** When its eyes are back. */
  sees: number;
}
interface Shot extends Size {
  gun: Gun;
  x: number;
  y: number;
  /** Which way it was poured. */
  way: number;
  t: number;
  seed: number;
  end: number;
  caught: Map<number, Caught>;
  /** The lamps of the base answer this one. */
  surge: boolean;
  swells: number;
}
interface Gun extends Stand {
  i: number;
  aim: number;
  from: number;
  /** Seconds since it was told to fire, and since its field ended. */
  t: number;
  over: number;
  loaded: number;
  /** Where its light lies, and how much of it holds a place, 0-1. */
  look: { x: number; y: number };
  lock: number;
}

export class Pulse {
  private readonly model: Rig;
  private readonly press: Press;
  private readonly rays: Ribbons;
  private readonly sand: Sand;
  private surged = -9;
  private calm = false;
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private seeds = 1;
  private now = 0;
  private sun = 0;
  private show: Show | null = null;
  private board: Board | null = null;

  constructor(private readonly stage: Stage, private readonly hold: Hold) {
    const lean = stage.quality === 'light';
    this.model = buildModel(() => build({ cap: 4 }));
    stage.scene.add(this.model);
    this.press = new Press(stage.over, lean);
    this.rays = new Ribbons(stage.scene, 8);
    this.sand = new Sand(stage.scene, lean ? 0.5 : 1);
  }

  set(stands: readonly Stand[]): void {
    this.guns = stands.map((p, i) => ({ ...p, i, aim: p.angle, from: p.angle, t: 99, over: 99, loaded: 1, lock: 0, look: { x: p.x + Math.cos(p.angle) * IDLE.far, y: p.y + Math.sin(p.angle) * IDLE.far } }));
    this.free();
    this.shots = [];
    this.sand.clear();
    this.surged = -9;
  }
  private free(): void {
    for (const s of this.shots) for (const id of s.caught.keys()) {
      const v = this.show?.monsters.get(id);
      if (v) v.held = null;
    }
  }
  /** Takes the chips out, or puts them in. */
  load(on: boolean): void {
    for (const g of this.guns) Object.assign(g, { loaded: on ? 1 : 0, t: on ? 99 : -1, over: 99 });
  }
  get ready(): boolean {
    return this.guns.some((g) => g.loaded >= 1);
  }

  /** The gun nearest to that place that has a chip pours its pulse there. */
  fire(at: Spot, { seconds, radius }: Size, gun?: number): boolean {
    const far = (g: Gun): number => Math.hypot(g.x - at.x, g.y - at.y);
    const [g] = this.guns.filter((q) => q.loaded >= 1 && (gun === undefined || q.i === gun) && far(q) < PULSE.reach).sort((p, q) => far(p) - far(q));
    if (!g) return false;
    Object.assign(g, { t: 0, over: -1, from: g.aim, loaded: 0 });
    this.shots.push({ gun: g, x: at.x, y: at.y, way: Math.atan2(at.y - g.y, at.x - g.x), t: 0, seed: this.seeds++, seconds, radius, end: OUT + seconds, caught: new Map(), surge: false, swells: 0 });
    this.hold.play('charge', g);
    return true;
  }

  update(dt: number, board: Board, show: Show): void {
    this.show = show;
    this.board = board;
    this.now += dt;
    for (const s of this.shots) {
      const was = s.t, passed = (at: number): boolean => was < at && s.t >= at;
      s.t += dt;
      if (passed(PULSE.waves)) {
        this.hold.play('thump', s.gun);
        this.stage.shove('mortar', Math.cos(s.way), Math.sin(s.way));
      }
      if (passed(HIT)) this.hold.play('draw', s);
      if (s.t >= OUT && s.t < s.end) {
        this.take(s, board, show);
        if (passed(OUT)) this.stand(s);
        if (s.t >= OUT + s.swells * SWELL.every && s.end - s.t > 0.2) {
          s.swells++;
          this.hold.play('swell', s);
        }
      }
      if (passed(s.end)) {
        s.gun.over = 0;
        this.hold.play('fall', s);
      }
    }
    this.bind(show);
    this.shots = this.shots.filter((s) => s.t < s.end + 1.6);
    for (const g of this.guns) this.turn(g, dt);
  }

  private turn(g: Gun, dt: number): void {
    const s = this.shots.find((q) => q.gun === g && q.t < q.end), was = g.over;
    if (g.t >= 0) g.t += dt;
    if (g.over >= 0) g.over += dt;
    if (s) {
      // It overshoots by a hair and stands.
      const u = clamp01(g.t / PULSE.swing), k = 1 - (1 - u) ** 3 + 0.12 * Math.sin(u * Math.PI) * u;
      g.aim = g.from + near(g.from, s.way) * k;
    } else if (g.over > DROP.stay) g.aim += near(g.aim, g.angle) * (1 - Math.exp(-dt * 2.4));
    // The light holds the place as long as the field stands, then goes back to its watch.
    const ease = s ? 1 - Math.exp(-dt * 26) : g.over > DROP.stay ? 1 - Math.exp(-dt * 2.4) : 0;
    const far = s ? Math.hypot(s.x - g.x, s.y - g.y) : IDLE.far, now = mix(Math.hypot(g.look.x - g.x, g.look.y - g.y), far, ease);
    g.look = { x: g.x + Math.cos(g.aim) * now, y: g.y + Math.sin(g.aim) * now };
    g.lock += ((s ? 1 : 0) - g.lock) * ease;
    if (g.over >= 0 && g.t >= 0) g.loaded = Math.max(g.loaded, clamp01((g.over - PULSE.chip) / PULSE.push));
    if (was >= 0 && was < PULSE.chip + PULSE.push && g.over >= PULSE.chip + PULSE.push) this.hold.play('click', g);
  }

  /** The field is there at once: the sand rises, the lamps of the base sink. */
  private stand(s: Shot): void {
    if (this.now - this.surged > SURGE.apart) {
      s.surge = true;
      this.surged = this.now;
    }
    const start = this.now - s.t;
    // Few grains hang over the bodies: they must stay readable.
    const bodies = [...s.caught.values()].flatMap((c) => { const v = this.show?.monsters.get(c.id); return v ? [{ x: v.x, y: v.y, r: c.big ? 1.3 : 0.62 }] : []; });
    const bare = (x: number, y: number): boolean => !bodies.some((b) => Math.abs(b.x - x) < b.r && Math.hypot(b.x - x, b.y - y) < b.r) || hash2(Math.floor(x * 31), Math.floor(y * 31), 5) < 0.12;
    this.sand.raise(s, s.way, s.radius, s.seed * 31, s.seed * 5.3, start + OUT, start + s.end, (x, y) => !this.aboard(x, y) && !this.rock(Math.floor(x), Math.floor(y)) && bare(x, y));
  }
  private edge(s: Shot, angle: number): number {
    return s.radius * edgeAt(angle, s.seed * 5.3);
  }

  /** Whoever is inside is caught, and whoever steps in later as well. One that has woken in this field is not caught by it again. */
  private take(s: Shot, board: Board, show: Show): void {
    const fresh: { id: number; after: number; seconds: number }[] = [];
    for (const m of board.b.monsters) {
      const v = show.monsters.get(m.id);
      if (!v || s.caught.has(m.id)) continue;
      const [dx, dy] = [v.x - s.x, v.y - s.y], far = Math.hypot(dx, dy);
      if (far > s.radius * 1.15 || far > this.edge(s, Math.atan2(dy, dx))) continue;
      const big = (board.cfg.monsters[m.def]?.size ?? 1) >= 3, until = big ? Math.min(s.end, s.t + s.seconds * HELD.big) : s.end, own = (k: number): number => hash2(m.id, s.seed, k);
      const sees = until + 0.03 + 0.12 * own(1), wakes = Math.max(sees + 0.06, until + HELD.wakes * (0.5 + 0.5 * own(2)));
      s.caught.set(m.id, { id: m.id, big, from: s.t, until, sees, wakes });
      fresh.push({ id: m.id, after: HELD.slows, seconds: wakes - 0.1 - s.t - HELD.slows });
    }
    if (fresh.length > 0) this.hold.stun(fresh);
  }

  /** What the fields do to each of them now; where two hold the same one, the stronger has the word. */
  private bind(show: Show): void {
    const seen = new Set<number>();
    for (const s of this.shots) for (const c of s.caught.values()) {
      const v = show.monsters.get(c.id);
      if (!v) continue;
      const first = !seen.has(c.id);
      seen.add(c.id);
      if (s.t >= c.wakes) {
        if (first) v.held = null;
        continue;
      }
      const slow = 1 - smoothstep(0, HELD.slows, s.t - c.from), free = smoothstep(c.wakes - 0.12, c.wakes, s.t), press = smoothstep(0.05, HELD.slows + 0.08, s.t - c.from) * (1 - smoothstep(c.until, c.wakes, s.t));
      const [dx, dy] = [v.x - s.x, v.y - s.y], [cw, sw] = [Math.cos(s.way), Math.sin(s.way)];
      const mine = {
        pace: Math.max(slow, free), press, eyes: mix(mix(1, HELD.eyes, smoothstep(0, 0.12, s.t - c.from)), 1, smoothstep(c.sees - 0.03, c.sees, s.t)),
        sheen: (c.big ? 0.4 : 1) * mix(0.3, 0.4, this.sun) * press * (s.t < s.end ? 1 : 0) * crestAt(dx * cw + dy * sw, dy * cw - dx * sw, s.t - OUT),
      };
      const other = first ? null : v.held;
      v.held = other ? { pace: Math.min(other.pace, mine.pace), press: Math.max(other.press, mine.press), eyes: Math.min(other.eyes, mine.eyes), sheen: Math.max(other.sheen, mine.sheen) } : mine;
    }
  }

  private rock(x: number, y: number): boolean {
    const board = this.board, kind = board?.d.land[y * board.d.width + x] ?? 0;
    return kind > 0 && Object.values(board?.cfg.terrain ?? {})[kind - 1]?.blocksMove === true;
  }
  private aboard(x: number, y: number): boolean {
    const d = this.board?.d;
    return d !== undefined && d.deck[Math.floor(y) * d.width + Math.floor(x)] === 1;
  }
  /** Its own light: it drops when the field ends, and comes back softly. */
  private power(g: Gun): number {
    return g.over < 0 ? 1 : 1 - 0.92 * smoothstep(0, DROP.down, g.over) * (1 - smoothstep(DROP.stay, DROP.stay + DROP.up, g.over));
  }
  /** 0-1: how far the lamps of the base sink. Once, softly down and up. The calm picture leaves it out. */
  get sag(): number {
    if (this.calm) return 0;
    const sink = (t: number): number => SURGE.by * smoothstep(0, SURGE.down, t) * (1 - smoothstep(SURGE.down + SURGE.stay, SURGE.down + SURGE.stay + SURGE.up, t));
    return this.shots.reduce((most, s) => (s.surge ? Math.max(most, sink(s.t - OUT)) : most), 0);
  }
  /** 0-1: how strongly the field of a shot stands. It is there at once and gone at once. */
  private stands(s: Shot): number {
    return smoothstep(OUT - 0.02, OUT + 0.14, s.t) * (1 - smoothstep(s.end - 0.02, s.end + 0.06, s.t));
  }
  /** 0-1: how much of its searchlight is left while the field of its shot shines by itself. */
  private given(g: Gun): number {
    return this.shots.reduce((least, s) => (s.gun === g ? Math.min(least, 1 - (1 - DIMMED) * smoothstep(OUT - 0.05, OUT + 0.25, s.t) * (1 - smoothstep(s.end, s.end + 0.06, s.t))) : least), 1);
  }
  private glass(g: Gun): [number, number, number] {
    const { ahead, side, up } = PLAN.lamp, [c, s] = [Math.cos(g.aim), Math.sin(g.aim)];
    return [g.x + c * ahead - s * side, WALL_H + up, g.y + s * ahead + c * side];
  }
  private mouth(g: Gun): [number, number, number] {
    return [g.x + Math.cos(g.aim) * (PLAN.ahead + 0.12), WALL_H + PLAN.up, g.y + Math.sin(g.aim) * (PLAN.ahead + 0.12)];
  }
  /** 0-1: how bright the wings are: full when it lets go, less while it pours, dark at once when it ends. */
  private wings(s: Shot | undefined): number {
    if (!s) return 0;
    return smoothstep(0.02, 0.15, s.t) * mix(1, 0.62, smoothstep(OUT, OUT + 0.3, s.t)) * (1 - smoothstep(s.end - 0.02, s.end + 0.05, s.t));
  }

  light(rig: LightRig, calm: boolean): void {
    this.calm = calm;
    const dark = 1 - this.sun;
    for (const g of this.guns) {
      const k = this.power(g) * this.given(g) * dark, [x, h, y] = this.glass(g), { look, lock } = g;
      if (k < 0.02) continue;
      // It weighs more than the lamps of the base only while it holds a place: then it throws a shadow.
      rig.cone(9000 + g.i, x + Math.cos(g.aim) * 0.5, h, y + Math.sin(g.aim) * 0.5, look.x, GROUND_Y + 0.35, look.y, LOCK, k * lock, 3);
      const idle = k * (1 - lock), [c, s] = [Math.cos(g.aim) * 0.45, Math.sin(g.aim) * 0.45];
      if (idle > 0.02) rig.line(look.x - c, GROUND_Y + IDLE.high, look.y - s, look.x + c, GROUND_Y + IDLE.high, look.y + s, IDLE.spot, COLD, IDLE.k * idle);
      // What the lens scatters lies on its own wings.
      rig.flash(x + Math.cos(g.aim) * 0.12, h + 0.42, y + Math.sin(g.aim) * 0.12, 1.1, COLD, 0.85 * k);
    }
    for (const s of this.shots) {
      const { gun: g } = s, [x, h, y] = this.mouth(g), face = this.wings(s);
      if (face > 0.02) rig.flash(x + Math.cos(g.aim) * 0.5, h + 0.3, y + Math.sin(g.aim) * 0.5, 4.2, PALE, 3.2 * face);
      // Its air glows by night (sand.ts); a little of that lies on what stands round it, and the bodies in it stay dark before it.
      const k = this.stands(s) * dark, [c, d] = [Math.cos(s.way + 0.9) * s.radius * 0.42, Math.sin(s.way + 0.9) * s.radius * 0.42];
      if (k > 0.02) for (const side of [-1, 1]) rig.flash(s.x + c * side, GROUND_Y + 2.2, s.y + d * side, s.radius * 1.6, STAY, 0.55 * s.radius * k);
    }
  }

  draw(brush: Strokes, { ground, sun, calm }: { ground: number; sun: number; calm: boolean }): void {
    const { model, press, rays } = this;
    this.sun = sun;
    model.begin();
    rays.begin();
    for (const g of this.guns) {
      const s = this.shots.find((q) => q.gun === g && q.t < q.end + 0.1), t = s?.t ?? 99, breath = 0.62 + 0.38 * Math.sin(this.now * 1.5 + g.i);
      const full = this.wings(s), white = s ? 1 - smoothstep(OUT, OUT + 0.5, t) : 0, pours = s !== undefined && t > OUT;
      // While it pours, each swell leaves the middle of the wings a little brighter.
      const lit = [0, 1, 2].map((i) => full * (pours && !calm ? 0.86 + 0.14 * crestAt(-i * 0.5, 0, t) : 1) * smoothstep(0.02 + i * 0.03, 0.08 + i * 0.04, t));
      const kick = t < PULSE.waves ? 0 : t < 3 ? Math.exp(-(t - PULSE.waves) * 7) * Math.cos((t - PULSE.waves) * 15) : 0;
      // The chip is drained while it pours; burnt it lies there dark until another one is pushed in.
      const drained = s ? clamp01((t - OUT) / s.seconds) : 1, waits = g.t < 0 || g.over < 0 || g.over < PULSE.chip - 0.4, spent = g.over >= 0 && g.t < 90;
      pose(model, {
        x: g.x, y: WALL_H, z: g.y, out: g.angle, aim: g.aim, lit, hot: mix(0.18, 1, white),
        chip: g.t < 0 ? 0 : g.t > 90 || waits ? 1 : g.over < PULSE.chip ? 1 - smoothstep(PULSE.chip - 0.4, PULSE.chip - 0.1, g.over) : g.loaded,
        charge: g.t < 0 ? 0 : g.loaded >= 1 ? breath : s ? 1.5 * (1 - drained) : spent && g.over > PULSE.chip ? 0.4 * g.loaded : 0,
        kick, lamp: this.power(g) * (0.72 + 0.28 * g.lock),
      });
      // The thin shaft of its light in the air, by night only.
      const beam = (1 - sun) * this.power(g) * this.given(g) * (1 - 0.55 * g.lock) * 0.17, [x, h, y] = this.glass(g), wide = mix(0.95, 1.5, g.lock);
      if (beam > 0.004) rays.put(LINE.shaft, x, h, y, g.look.x + Math.cos(g.aim) * 0.5 * (1 - g.lock), ground + 0.15, g.look.y + Math.sin(g.aim) * 0.5 * (1 - g.lock), 0.13, wide, COLD.r * beam, COLD.g * beam, COLD.b * beam, 0, 0, g.i, 0.2);
      const halo = this.power(g) * mix(0.16, 0.05 + 0.16 * g.lock, sun);
      brush.disc(x, h + 0.02, y, 0.62, COLD.r * halo, COLD.g * halo, COLD.b * halo);
      // The faint light of the chip on the iron round it.
      if (g.loaded >= 1) brush.disc(g.x - Math.cos(g.aim) * PLAN.socket.back, WALL_H + PLAN.socket.up + 0.08, g.y - Math.sin(g.aim) * PLAN.socket.back, 0.62, 0.055 * breath, 0.034 * breath, 0.16 * breath);
    }
    model.end();
    rays.end();
    this.sand.draw(this.now, ground, sun, calm ? 0.35 : 1);
    press.begin(mix(0.012, 0.016, sun) * (calm ? 0.5 : 1));
    for (const s of this.shots) this.drawShot(s, brush, ground, sun);
    press.end();
  }

  private drawShot(s: Shot, brush: Strokes, ground: number, sun: number): void {
    const { press } = this;
    const { gun: g, t } = s;
    const h = (i: number, k: number): number => hash2(i, s.seed, k);
    const [x0, h0, y0] = this.mouth(g), long = Math.max(0.6, Math.hypot(s.x - x0, s.y - y0)), way = Math.atan2(s.y - y0, s.x - x0);
    const [ca, sa] = [Math.cos(way), Math.sin(way)], half = halfOf(long);
    const dust = DUST.night.map((v, i) => mix(v, DUST.day[i] as number, sun)) as [number, number, number];
    const puff = (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number): void => {
      brush.smoke(x, up, y, size, dust, 1.05, alpha, turn, seed, 0.6);
      // In the black of night it has a faint grey of its own, or nobody would see where the air went.
      if (sun < 0.9) brush.fire(x, up, y, size, DUST.seen[0] * (1 - sun), DUST.seen[1] * (1 - sun), DUST.seen[2] * (1 - sun), alpha, turn, seed);
    };
    const run = t - PULSE.waves, seed = s.seed * 5.3, stands = this.stands(s), edge = Math.max(0.5, long - s.radius * 0.75);
    // It takes hold: the air in the beam trembles. Then the pulse is poured along it, up to the field and into it.
    press.tremble(x0, h0, y0, way, long, ground + 0.45, half * 0.6, this.now, seed, smoothstep(0.02, 0.1, t) * (1 - smoothstep(HIT, OUT + 0.1, t)));
    press.pour(x0, h0, y0, way, edge, mix(h0, ground + 0.45, edge / long), halfOf(edge), t - OUT - (long - edge) / SWELL.apart * -SWELL.every, seed, smoothstep(0, PRESS.flight, run) * (1 - smoothstep(s.end - 0.02, s.end + 0.06, t)));
    // What it blows off the top of its own wall.
    if (run > 0 && run < 0.7) {
      brush.from(false);
      const k = run / 0.7;
      for (let i = 0; i < 7; i++) {
        const side = (h(i, 11) - 0.5) * 1.1, d = 0.3 + 0.5 * (1 - (1 - k) ** 3) * (0.6 + h(i, 12));
        puff(g.x + ca * d - sa * side, WALL_H + 0.1 + 0.2 * k, g.y + sa * d + ca * side, 0.18 + 0.42 * k, 0.4 * (1 - k) ** 1.6, i, i + s.seed);
      }
    }
    brush.from(true);
    // Dust that is dragged along through the light, low over the heads.
    if (run > 0 && run < 0.6) for (let i = 0; i < 26; i++) {
      const b = run - 0.1 * h(i, 61), k = b / 0.5;
      if (b < 0 || k >= 1) continue;
      const go = 1 - (1 - Math.min(1, b / (PRESS.flight * 1.5))) ** 1.8, far = Math.min(long, (0.25 + 0.95 * h(i, 62)) * long * go + 0.2), side = (h(i, 63) + h(i, 64) - 1) * 1.1 * mix(PRESS.mouth, half, far / long);
      puff(x0 + ca * far - sa * side, ground + 0.5 + 0.25 * h(i, 65), y0 + sa * far + ca * side, 0.16 + 0.2 * h(i, 66) + 0.4 * k, 0.4 * smoothstep(0, 0.04, b) * (1 - k) ** 1.6, i + b * 2, i * 3 + s.seed);
    }
    const a = t - HIT, b = t - OUT, f = t - s.end;
    if (a < 0) return;
    // Air and dust are drawn in for a blink.
    press.draw(s.x, ground + 0.4, s.y, s.radius * 0.95, seed, smoothstep(0, 0.07, a) * (1 - smoothstep(0, 0.08, b)));
    if (b < 0.12) for (let i = 0; i < 46; i++) {
      const w = h(i, 21) * TAU, k = clamp01(a / PRESS.draw), d = s.radius * (0.3 + 0.62 * h(i, 22)) * (1 - 0.3 * k * k);
      if (!this.aboard(s.x + Math.cos(w) * d, s.y + Math.sin(w) * d)) puff(s.x + Math.cos(w) * d, ground + 0.12 + 0.1 * k, s.y + Math.sin(w) * d, 0.2 + 0.25 * h(i, 23), 0.45 * smoothstep(0, 0.5, k) * (1 - smoothstep(0, 0.12, b)), w, i + s.seed);
    }
    press.field(s.x, ground + 0.4, s.y, way, s.radius, b, seed, stands);
    // All of it strikes the ground at one moment: a thud of dust that stands up where it fell and thins out; nothing runs outward.
    const down = f - SAND.falls;
    if (down > 0 && down < 1) for (let i = 0, n = Math.round(9 * s.radius ** 2); i < n; i++) {
      const w = h(i, 33) * TAU, d = h(i, 34) ** 0.6 * this.edge(s, w) * 0.95, k = down / (0.55 + 0.45 * h(i, 35)), [x, y] = [s.x + Math.cos(w) * d, s.y + Math.sin(w) * d];
      if (k < 1 && !this.aboard(x, y)) puff(x, ground + 0.08 + 0.3 * k * h(i, 36), y, (0.28 + 0.8 * Math.sqrt(k)) * (0.6 + 0.8 * h(i, 37)), 0.42 * (0.5 + h(i, 38)) * smoothstep(0, 0.05, k) * (1 - k) ** 1.5, w + k * 0.4, i + s.seed);
    }
  }

  meshes(): THREE.Object3D[] {
    return [this.model, this.press.mesh, this.rays.mesh, this.sand.mesh];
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
    this.rays.dispose();
  }
}
/** The widest field the sand has grains for. */
export const WIDEST = SAND.widest;
