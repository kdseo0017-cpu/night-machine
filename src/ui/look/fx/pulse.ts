/**
 * The pulse emitter at work. While it waits its searchlight throws a thin cold cone into the dark. The turret whips round to the one
 * monster that was pointed at, the light catches that one, the mesh of both wings lights up from its middle, waves of
 * pressed air run along the light one behind the other, and round that one the pulse bursts: a ring of bent air that beats dust, grit and grass
 * off the ground, and a net of small discharges that leaps from monster to monster. Whoever was caught stands stunned while arcs crawl
 * over them. For looking only (tools/range/packs/pulse.ts): the game has no rule for it yet.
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
import { Press, PRESS, ringAt, ringWhen } from './press';
import { LINE, Ribbons } from './ribbon';

const TAU = Math.PI * 2;
/** Seconds of its course, tiles of its reach, and for how long a monster stands stunned. [Claude, for testing] */
export const PULSE = {
  swing: 0.15, reach: 11, radius: 3.6,
  /** The first wave leaves then, and is at the target `PRESS.flight` later. */
  waves: 0.16, ring: 0.5,
  net: 1.0, stun: [1.2, 1.8] as const,
  /** A new chip is pushed in so long after the shot, and is home a little later. The game will have an otter do it. */
  chip: 2.6, push: 0.45,
};
const HIT = PULSE.waves + PRESS.flight;
/** Guns that go off within so many seconds of one another share one light. */
const NEIGHBOUR = 0.6;
const VIOLET = C('#a99aff'), PALE = C('#d5d4ff');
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
/** After the burst the surge takes the lamp down once: when it begins, how long it sinks and how long it comes back, how far. */
const SURGE = { from: 0.18, down: 0.25, up: 0.5, by: 0.72 };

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
  after: number;
  seconds: number;
  seed: number;
  size: number;
}
interface Link {
  /** Monsters that it hangs on; null = a place on the ground. */
  a: Caught | null;
  b: Caught | null;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  from: number;
  seconds: number;
  seed: number;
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
  links: Link[];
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
  }

  set(stands: readonly Stand[]): void {
    this.guns = stands.map((p, i) => ({ ...p, i, aim: p.angle, from: p.angle, t: 99, loaded: 1, lock: 0, look: { x: p.x + Math.cos(p.angle) * IDLE.far, y: p.y + Math.sin(p.angle) * IDLE.far } }));
    this.shots = [];
    this.last = -9;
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
    this.shots.push({ gun: g, target: id, x: at.x, y: at.y, t: 0, seed: this.seeds++, light, struck: false, caught: [], links: [], met: new Set() });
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
      for (const c of s.caught) {
        const v = show.monsters.get(c.id);
        if (!v) continue;
        [c.x, c.y] = [v.x, v.y];
        // Its limbs are cramped: a tremble so small that it only shows that it cannot move.
        const a = s.t - HIT - c.after;
        if (a > 0 && a < c.seconds && dt > 0) {
          const k = 0.03 * (1 - 0.6 * (a / c.seconds)), n = Math.floor(this.now * 22);
          v.kx = (hash2(n, c.id, 1) - 0.5) * k * 2;
          v.ky = (hash2(n, c.id, 2) - 0.5) * k * 2;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.t < HIT + PULSE.ring + PULSE.stun[1] + 0.3);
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
    const h = (i: number, k: number): number => hash2(i, s.seed, k);
    const seen: { m: { id: number; def: string }; v: MonsterView; far: number }[] = [];
    for (const m of board.b.monsters) {
      const v = show.monsters.get(m.id), far = v ? Math.hypot(v.x - s.x, v.y - s.y) : 99;
      if (v && far < PULSE.radius) seen.push({ m, v, far });
    }
    const great = (def: string): boolean => (board.cfg.monsters[def]?.size ?? 1) >= 3;
    s.caught = seen.sort((a, b) => a.far - b.far).map(({ m, v, far }, i) => ({
      id: m.id, x: v.x, y: v.y, after: ringWhen(far / PULSE.radius) * PULSE.ring, seed: Math.floor(h(i, 1) * 900),
      // The great one that was meant is the last to come to.
      seconds: mix(...PULSE.stun, great(m.def) ? 1 : h(i, 2)), size: great(m.def) ? 2 : 1,
    }));
    this.hold.stun(s.caught);
    this.hold.play('burst', s, s.light < 1 ? 0.6 : 1);
    // The net: every place hangs on the nearest one that lies further in. Between the monsters it takes to the ground.
    const nodes: { x: number; y: number; c: Caught | null; far: number }[] = s.caught.map((c) => ({ x: c.x, y: c.y, c, far: Math.hypot(c.x - s.x, c.y - s.y) }));
    for (let i = 0; i < 26; i++) {
      const a = h(i, 3) * TAU, d = PULSE.radius * Math.sqrt(0.04 + 0.92 * h(i, 4)), x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (this.aboard(x, y) || nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 0.7)) continue;
      nodes.push({ x, y, c: null, far: d });
    }
    nodes.sort((p, q) => p.far - q.far);
    s.links = [];
    nodes.forEach((n, i) => {
      let to = -1, best = 2.3;
      for (let j = 0; j < i; j++) {
        const q = nodes[j] as (typeof nodes)[number], d = Math.hypot(q.x - n.x, q.y - n.y) * (0.8 + 0.4 * h(i * 40 + j, 5));
        if (d < best) [to, best] = [j, d];
      }
      const p = nodes[to];
      // Where they stand shoulder to shoulder not every one hangs on its neighbour: that would be a tangle.
      if (p?.c && n.c && best < 1.4 && h(i, 8) < 0.5) return;
      if (!p || s.links.length >= 60) return;
      s.links.push({ a: p.c, b: n.c, ax: p.x, ay: p.y, bx: n.x, by: n.y, from: ringWhen(Math.max(p.far, n.far * 0.8) / PULSE.radius) * PULSE.ring, seconds: 0.16 + (PULSE.net - 0.2) * h(i, 6) ** 1.7, seed: Math.floor(h(i, 7) * 900) });
    });
  }

  private aboard(x: number, y: number): boolean {
    const d = this.board?.d;
    return d !== undefined && d.deck[Math.floor(y) * d.width + Math.floor(x)] === 1;
  }
  /** 0-1: how much power is left for its lamp. It sinks once after the burst, softly, and comes back. */
  private power(g: Gun): number {
    const t = g.t < 0 ? 99 : g.t - HIT - SURGE.from;
    return 1 - SURGE.by * smoothstep(0, SURGE.down, t) * (1 - smoothstep(SURGE.down, SURGE.down + SURGE.up, t));
  }
  private glass(g: Gun): [number, number, number] {
    const { ahead, side, up } = PLAN.lamp, [c, s] = [Math.cos(g.aim), Math.sin(g.aim)];
    return [g.x + c * ahead - s * side, WALL_H + up, g.y + s * ahead + c * side];
  }
  private mouth(g: Gun): [number, number, number] {
    return [g.x + Math.cos(g.aim) * (PLAN.ahead + 0.12), WALL_H + PLAN.up, g.y + Math.sin(g.aim) * (PLAN.ahead + 0.12)];
  }

  light(rig: LightRig, calm: boolean): void {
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
      const { gun: g, t } = s, [x, h, y] = this.mouth(g), a = t - HIT;
      const face = smoothstep(0.03, 0.17, t) * (1 - smoothstep(0.3, 0.5, t));
      rig.flash(x + Math.cos(g.aim) * 0.5, h + 0.3, y + Math.sin(g.aim) * 0.5, 4.2, PALE, 5 * face * mix(0.4, 1, s.light) * soft);
      if (a < 0) continue;
      const up = smoothstep(0, calm ? 0.2 : 0.04, a);
      rig.flash(s.x, GROUND_Y + 1.7, s.y, mix(2.2, PULSE.radius * 2.6, ringAt(a / 0.3)), VIOLET, up * (mix(46, 24, this.sun) * Math.exp(-a / 0.2) * s.light + 11 * (1 - smoothstep(0.15, 1.9, a))) * soft);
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
    for (const s of this.shots) this.drawShot(s, brush, ground, sun, calm);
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
    const run = t - PULSE.waves;
    press.cone(x0, h0, y0, way, long, ground + 0.45, half, run, s.seed * 3.7, 1, 0.6 * glint);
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
      const b = run - (i % PRESS.waves) * PRESS.apart - 0.03 * h(i, 61);
      if (b < 0) continue;
      const go = 1 - (1 - Math.min(1, b / (PRESS.flight * 1.5))) ** 1.8, far = Math.min(long, (0.25 + 0.95 * h(i, 62)) * long * go + 0.2), c = (h(i, 63) + h(i, 64) - 1) * 1.1;
      const side = c * mix(PRESS.mouth, half, far / long), k = b / 0.7;
      if (k >= 1) continue;
      puff(x0 + ca * far - sa * side, ground + 0.5 + 0.25 * h(i, 65), y0 + sa * far + ca * side, 0.16 + 0.2 * h(i, 66) + 0.5 * k, 0.42 * smoothstep(0, 0.04, b) * (1 - k) ** 1.6, i + b * 2, i * 3 + s.seed);
    }
    const a = t - HIT;
    if (a < 0) return;
    const u = a / PULSE.ring;
    if (u < 1) press.ring(s.x, ground + 0.3, s.y, PULSE.radius, ringAt(u), s.seed * 5.3, smoothstep(0, 0.1, u) * (1 - smoothstep(0.68, 1, u)), mix(0.09, 0.2, sun) * glint);
    // The ring beats the dust up: broken arcs, thick here and missing there, that stand a moment and thin.
    if (a < 1.5) for (let i = 0; i < 120; i++) {
      const w = (i / 120) * TAU + h(i, 21) * 0.16, whole = 0.5 + 0.5 * Math.sin(w * 3 + s.seed * 2.1) * Math.sin(w * 5.3 + s.seed);
      if (whole < 0.4) continue;
      const stop = PULSE.radius * (0.45 + 0.5 * h(i, 22)), born = ringWhen(stop / PULSE.radius) * PULSE.ring;
      const front = Math.min(stop, PULSE.radius * ringAt(u)), over = Math.max(0, a - born), k = over / 0.9;
      if (k >= 1) continue;
      const d = front * (0.8 + 0.2 * h(i, 23)) + 0.55 * (1 - Math.exp(-over * 5));
      puff(s.x + Math.cos(w) * d, ground + 0.14 + 0.45 * k, s.y + Math.sin(w) * d, (0.15 + 0.32 * h(i, 24) ** 2) * (1 + 0.6 * Math.min(1, u)) + 0.55 * k, (0.4 + 0.45 * h(i, 25)) * whole * smoothstep(0.22, 0.5, u) * (1 - k) ** 1.8, w + a, i + s.seed);
    }
    // Small stones and tufts of grass jump where it passes.
    for (let i = 0; i < 64; i++) {
      const w = h(i, 31) * TAU, d = PULSE.radius * Math.sqrt(h(i, 32)) * 0.96, x = s.x + Math.cos(w) * d, y = s.y + Math.sin(w) * d;
      if (this.aboard(x, y)) continue;
      brush.fragment(x, ground + 0.03, y, ground, s.seed, i, a - ringWhen(d / PULSE.radius) * PULSE.ring, i % 4 === 0 ? GRASS : GRIT, { angle: w, spread: 1.6 });
    }
    // The net.
    for (const l of s.links) {
      const b = a - l.from;
      if (b < 0 || b > l.seconds) continue;
      // Each jumps at a pace of its own, and is gone for a blink now and then.
      const beat = Math.floor(b * (10 + (l.seed % 5)) + l.seed), on = hash2(beat, l.seed, 41);
      if (b > 0.09 && on < 0.3) continue;
      const k = (1 - b / l.seconds) ** 0.6 * (0.6 + 0.4 * on), [ax, ay] = l.a ? [l.a.x, l.a.y] : [l.ax, l.ay], [bx, by] = l.b ? [l.b.x, l.b.y] : [l.bx, l.by];
      const [ha, hb] = [l.a ? ground + 0.42 : ground + 0.05, l.b ? ground + 0.42 : ground + 0.05];
      arcs.put(ax, ha, ay, bx, hb, by, 0.16 + 0.05 * Math.hypot(bx - ax, by - ay), k * 0.85, hash2(beat, l.seed, 42) * 9, 0.0135, 0, b < 0.08 ? 0.9 : 0.28 * on);
    }
    for (const c of s.caught) this.crawl(c, a - c.after, ground, brush, sun);
  }

  /** Over one that stands stunned: threads that run over its back and down its limbs into the ground, for as long as it lasts. */
  private crawl(c: Caught, age: number, ground: number, brush: Strokes, sun: number): void {
    if (age < 0 || age > c.seconds) return;
    const end = smoothstep(c.seconds, c.seconds - 0.25, age), many = c.size > 1 ? (age < 0.16 ? 9 : 5) : 2, r = 0.36 * c.size;
    for (let i = 0; i < many; i++) {
      const beat = Math.floor(age * (7.5 + ((c.seed + i * 3) % 4)) + i * 0.37), h = (k: number): number => hash2(beat * 7 + i, c.seed, k);
      const a = h(51) * TAU, b = a + 0.9 + h(52) * 1.1, foot = h(58) < 0.3;
      const [p, q] = [r * (0.55 + 0.5 * h(53)), r * (foot ? 1.75 : 0.6 + 0.6 * h(54))];
      const top = ground + 0.5 * c.size;
      this.arcs.put(c.x + Math.cos(a) * p, top, c.y + Math.sin(a) * p, c.x + Math.cos(foot ? a + 0.4 : b) * q, foot ? ground + 0.04 : top, c.y + Math.sin(foot ? a + 0.4 : b) * q, 0.13 * c.size, (0.6 + 0.3 * h(55)) * end, h(56) * 9, 0.01 + 0.003 * c.size, foot ? 0 : 0.12, age < (c.size > 1 ? 0.16 : 0.1) ? 1 : 0.4 * h(57) ** 2);
    }
    // What stays between the threads, so that no picture shows it without: a dim violet on the stone.
    const k = end * (1 - 0.45 * (age / c.seconds)) * mix(1, 0.6, sun);
    brush.disc(c.x, ground + 0.5 * c.size, c.y, 1.5 * c.size, 0.075 * k, 0.045 * k, 0.21 * k);
  }

  meshes(): THREE.Object3D[] {
    return [this.model, this.press.mesh, this.arcs.mesh, this.rays.mesh];
  }
  over(): boolean {
    return this.press.used;
  }
  dispose(): void {
    this.model.removeFromParent();
    this.model.dispose();
    this.press.dispose();
    this.arcs.dispose();
    this.rays.dispose();
  }
}
