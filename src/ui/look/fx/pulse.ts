/**
 * The pulse emitter at work: something invisible and enormous puts its hand on a place. While it waits its searchlight throws a thin cold
 * cone into the dark. Somebody points at a place; the turret whips round and the light holds it. Then the blow: for a blink all rushes to
 * the middle and the light goes, and it is slammed down, one front of bent air runs out and the ground is pressed in. After it everything
 * stands: the ground is seen as through heavy glass, torn-out stones hang in the air, light bodies hang with them, heavy ones lie pressed
 * into the ground, and what breaks meanwhile hangs in pieces. It does not fade: the bend collapses and all of it drops at once. For looking
 * only (tools/range/packs/pulse.ts): the game has no rule for it yet.
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { Show } from '../../show';
import type { Spot } from '../../session';
import { GROUND_Y, WALL_H } from '../dims';
import type { Vec3 } from '../gl/geo';
import type { Dying, Stage } from '../fx';
import type { LightRig } from '../lights';
import { PLAN, build, pose } from '../models/kit/pulse';
import type { Rig } from '../models';
import { hash2, smoothstep } from '../noise';
import { buildModel } from '../stamp';
import type { Strokes } from '../strokes';
import { C, type LampDef } from '../tiers';
import { Dents } from './dent';
import { Hang, SHAPES } from './hang';
import { Press, PRESS, edgeAt } from './press';
import { LINE, Ribbons } from './ribbon';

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
export const HELD = { slows: 0.2, wakes: 0.3, big: 0.5, eyes: 0.22 };
/** Tiles that a light body is lifted, and how far at most it drifts out of its rank (look only); seconds in which it and the stones shoot up and drop; how old a broken one gets before it hangs in pieces. [How far apart and the seconds: orders of 2026-12-26; the rest: Claude, for testing] */
const LIFT = { low: 0.95, high: 1.35, apart: 0.25, rises: 0.25, drops: 0.12, breaks: 0.17 };
/** The slam: seconds in which all bodies are driven down before they rise, seconds of its light, how bright that is by night and by day; tiles that the wall of earth is thrown out, and seconds it takes. [Claude, for testing; how far is the order of 2026-12-26] */
const SLAM = { down: 0.1, light: 0.17, night: 1.15, day: 0.75, wall: 1.5, falls: 0.55, clods: 23 };
/** Stones for the smallest and the widest field, how large and how high they hang, one in how many is a block; ribbons of dust. [Claude, for testing; how many is the order of 2026-12-26] */
const STONES = { few: 17, many: 25, size: [0.18, 0.34] as const, block: [0.5, 0.78] as const, blocks: 5, high: [0.3, 0.8, 1.45] as const, ribbons: 5, turns: 0.07 };
/** Tiles from which dust and loose stones are dragged in; how dark the place gets. [Claude, for testing; the reach is the order of 2026-12-26] */
const RUSH = { from: 6, streaks: 46, pebbles: 12, dark: 0.8 };
/** Seconds from one breath of its hum to the next. */
const HUM = 0.6;
const HIT = PULSE.waves + PRESS.flight;
/** Seconds after the shot at which it is slammed down and the field stands. */
const OUT = HIT + PRESS.draw;
/** The glow of air under high voltage: a pale cold violet. What it lends to the things round the place is almost white: pale rock stays pale. */
const PALE = C('#d9d6ff'), STAY = C('#e6e4f6');
/** While the field stands the searchlight of the gun goes down to this share: the place is lit by what hangs in it. [Claude, for testing] */
const DIMMED = 0.1;
const DUST = { night: [0.2, 0.17, 0.14] as Vec3, day: [0.52, 0.42, 0.31] as Vec3, seen: [0.11, 0.1, 0.12] as Vec3 };
/** What hangs and what rushes, by night and by day. */
const AIR = { night: [0.17, 0.155, 0.2] as Vec3, day: [0.58, 0.44, 0.3] as Vec3 };
const VIOLET = C('#a58cff');

/**
 * Its searchlight: cold white, thinner and crisper than the lamps of the base. While it waits it is a drawn shaft of lit air and one of the
 * short line lights (gl/lit.ts), which lies on ground and bodies and throws no shadow; only while it holds a place it is a searchlight like
 * theirs. [Claude, for testing]
 */
const COLD = C('#d3e2ff');
const LOCK: LampDef = { color: COLD, intensity: 380, angle: 0.125, penumbra: 0.5, range: 16, focus: 1.2, air: 0.004 };
const IDLE = { far: 6.2, high: 1.5, spot: 1.95, k: 80 };
/** The lamps of the base sink once when the field takes the place: seconds down, how long they stay there, seconds up, how far. Two within `apart` seconds are one. [Claude, for testing] */
const SURGE = { down: 0.08, stay: 0.08, up: 0.3, by: 0.55, apart: 1.1 };
/** At the end its own light drops, stays down and comes back: seconds. */
const DROP = { down: 0.05, stay: 0.3, up: 0.7 };

/** What lies a tile higher is seen so many tiles farther up in the picture. */
const ASLANT = Math.tan((10 * Math.PI) / 180);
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
  /** Where it drifts to while it hangs, in tiles from where it stood. */
  drift: readonly [number, number];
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
  /** 0-1: how bright the light of its slam may be. */
  lit: number;
  hums: number;
  stones: Hung[];
  ribbons: { x: number; y: number; h: number; long: number; wide: number; turn: number; seed: number }[];
}
/** A stone that hangs: its middle, how high over the ground. */
interface Hung {
  x: number; y: number; h: number;
  size: number;
  kind: number;
  turn: readonly [number, number, number];
  spin: number;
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
  private readonly hang: Hang;
  private readonly dents: Dents;
  private readonly lean: boolean;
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
    const lean = (this.lean = stage.quality === 'light');
    this.model = buildModel(() => build({ cap: 4 }));
    stage.scene.add(this.model);
    this.press = new Press(stage.over, lean);
    this.rays = new Ribbons(stage.scene, 8);
    this.hang = new Hang(stage.scene);
    this.dents = new Dents(stage.scene, stage.soil);
  }

  set(stands: readonly Stand[]): void {
    this.guns = stands.map((p, i) => ({ ...p, i, aim: p.angle, from: p.angle, t: 99, over: 99, loaded: 1, lock: 0, look: { x: p.x + Math.cos(p.angle) * IDLE.far, y: p.y + Math.sin(p.angle) * IDLE.far } }));
    this.free();
    this.shots = [];
    this.dents.clear();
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
    this.shots.push({ gun: g, x: at.x, y: at.y, way: Math.atan2(at.y - g.y, at.x - g.x), t: 0, seed: this.seeds++, seconds, radius, end: OUT + seconds, caught: new Map(), surge: false, lit: 0, hums: 0, stones: [], ribbons: [] });
    this.hold.play('charge', g);
    return true;
  }

  update(dt: number, board: Board, show: Show): void {
    this.show = show;
    this.board = board;
    this.now += dt;
    this.dents.update(this.now, show.ground);
    for (const s of this.shots) {
      for (const c of s.caught.values()) if (c.big && c.until < s.end && s.t < c.until && s.t + dt >= c.until && show.monsters.has(c.id)) this.hold.play('rip', { x: s.x, y: s.y });
      const was = s.t, passed = (at: number): boolean => was < at && s.t >= at;
      s.t += dt;
      if (passed(PULSE.waves)) this.hold.play('thump', s.gun);
      if (passed(HIT)) {
        this.hold.play('draw', s);
        // Two that strike together darken the place once.
        s.surge = this.now - this.surged > SURGE.apart;
        if (s.surge) this.surged = this.now;
      }
      if (s.t >= OUT && s.t < s.end) {
        this.take(s, board, show);
        if (passed(OUT)) {
          this.stand(s);
          this.hold.play('slam', s);
        }
        if (s.t >= OUT + s.hums * HUM && s.end - s.t > 0.2) {
          s.hums++;
          this.hold.play('swell', s);
        }
      }
      if (passed(s.end)) {
        s.gun.over = 0;
        this.hold.play('fall', s);
      }
      if (passed(s.end + LIFT.drops)) {
        // It strikes the ground as one: that breaks once more, wider and shallow.
        this.dents.press(s.x, s.y, s.radius * 1.2, 0.4, s.seed * 3.17 + 9);
        if (!this.calm) this.stage.shove('strike', 0, 1);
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

  /** It is slammed down: the ground is pressed in, the camera is pushed once, and stones are torn out. */
  private stand(s: Shot): void {
    this.dents.press(s.x, s.y, s.radius, 1.25, s.seed * 7.31);
    s.lit = this.stage.flash() === 'none' ? 0.25 : this.calm ? 0.3 : 1;
    if (!this.calm) this.stage.shove('wall', Math.cos(s.way) * 0.4, 1);
    const bodies = [...s.caught.values()].flatMap((c) => { const v = this.show?.monsters.get(c.id); return v ? [{ x: v.x, y: v.y, r: c.big ? 1 : 0.45 }] : []; });
    const h = (i: number, k: number): number => hash2(i, s.seed * 31, k), many = Math.round(mix(STONES.few, STONES.many, clamp01((s.radius - 3) / 1.5)));
    // Each looks for the emptiest of a few places: they are spread unevenly, and hang between the bodies, not over them.
    const place = (i: number, tries: number, size: number): Spot | null => {
      let best: Spot | null = null, most = -9;
      for (let j = 0; j < tries; j++) {
        const a = h(i * 40 + j, 2) * TAU, far = this.edge(s, a) * (0.74 + 0.26 * h(i * 40 + j, 3)), x = s.x + Math.cos(a) * far, y = s.y + Math.sin(a) * far;
        if (this.aboard(x, y) || this.rock(Math.floor(x), Math.floor(y))) continue;
        const room = Math.min(1.2, ...bodies.map((b) => Math.hypot(b.x - x, b.y - y) - b.r - size * 0.5), ...s.stones.map((q) => Math.hypot(q.x - x, q.y - y) - (q.size + size) * 0.5));
        if (room > most) [best, most] = [{ x, y }, room];
      }
      return best;
    };
    for (let i = 0; i < many; i++) {
      const block = i < Math.round(many / STONES.blocks), [low, high] = block ? STONES.block : STONES.size, size = mix(low, high, h(i, 5)), at = place(i, 14, size);
      if (at) s.stones.push({ ...at, h: (STONES.high[block ? i % 2 : i % 3] as number) + 0.1 * h(i, 4), size: size * (block ? 1 : 0.85 + 0.2 * (i % 3)), kind: Math.floor(h(i, 6) * SHAPES), turn: [h(i, 7) * TAU, h(i, 8) * TAU, h(i, 9) * TAU], spin: (h(i, 10) - 0.5) * 2 * STONES.turns });
    }
    if (!this.lean) for (let i = 0; i < STONES.ribbons - 2 + (many > 20 ? 2 : 0); i++) {
      const at = place(900 + i, 4, 0.5);
      if (at) s.ribbons.push({ ...at, h: 0.35 + 0.4 * h(i, 41), long: s.radius * (0.4 + 0.3 * h(i, 42)), wide: 0.5 + 0.5 * h(i, 43), turn: Math.atan2(at.y - s.y, at.x - s.x) + 1.55 + (h(i, 44) - 0.5) * 0.5, seed: h(i, 45) });
    }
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
      s.caught.set(m.id, { id: m.id, big, from: s.t, until, sees, wakes, drift: this.drift(m.id, v, s, show, board) });
      // What is too heavy to be lifted is pressed into the ground.
      if (big && !this.aboard(v.x, v.y)) this.dents.press(v.x, v.y, 1.25, 0.9, m.id * 3.7 + s.seed, true);
      fresh.push({ id: m.id, after: HELD.slows, seconds: wakes - 0.1 - s.t - HELD.slows });
    }
    if (fresh.length > 0) this.hold.stun(fresh);
  }

  /** Away from those next to it, and a little anywhere: the ranks break up in the air. */
  private drift(id: number, at: Spot, s: Shot, show: Show, board: Board): [number, number] {
    let [x, y] = [(hash2(id, s.seed, 7) - 0.5) * 1.1, (hash2(id, s.seed, 8) - 0.5) * 1.1];
    for (const [other, o] of show.monsters) {
      const [dx, dy] = [at.x - o.x, at.y - o.y], far = Math.hypot(dx, dy), reach = (board.cfg.monsters[o.def]?.size ?? 1) >= 3 ? 2.2 : 1.3;
      if (other === id || far > reach || far < 0.01) continue;
      // Two that stand in one line slip past each other to either side.
      const side = hash2(Math.min(id, other), Math.max(id, other), 9) > 0.5 ? 1 : -1;
      x += ((dx - side * dy * 1.4) / far) * (reach - far);
      y += ((dy + side * dx * 1.4) / far) * (reach - far);
    }
    const far = Math.max(1, Math.hypot(x, y));
    return [(x / far) * LIFT.apart, (y / far) * LIFT.apart];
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
      // Whoever stood there when it was slammed down is driven into the ground first, all in one moment, and only then lifted.
      const since = s.t - c.from, struck = c.from < OUT + 0.05, jolt = struck ? smoothstep(0, 0.025, since) * (1 - smoothstep(SLAM.down, SLAM.down + 0.12, since)) : 0, lift = press * (struck ? smoothstep(SLAM.down, SLAM.down + 0.15, since) : 1);
      const mine = {
        pace: Math.max(slow, free), press: c.big ? Math.max(press, jolt) : 0.8 * jolt, lift: c.big ? 0 : lift, up: c.big ? 0.14 * press : mix(LIFT.low, LIFT.high, hash2(c.id, s.seed, 6)) * this.hangs(s, c.from + (struck ? SLAM.down : 0)),
        eyes: mix(mix(1, HELD.eyes, smoothstep(0, 0.12, s.t - c.from)), 1, smoothstep(c.sees - 0.03, c.sees, s.t)), sheen: 0.12 * press * (s.t < s.end ? 1 : 0),
        dx: 0, dy: 0,
      };
      // It hangs over its place as seen from the camera, which looks down a little aslant, and drifts out of its rank.
      if (!c.big) Object.assign(mine, { dx: c.drift[0] * lift, dy: c.drift[1] * lift + mine.up * ASLANT });
      const other = first ? null : v.held;
      v.held = other ? { pace: Math.min(other.pace, mine.pace), press: Math.max(other.press, mine.press), lift: Math.max(other.lift, mine.lift), up: Math.max(other.up, mine.up), eyes: Math.min(other.eyes, mine.eyes), sheen: Math.max(other.sheen, mine.sheen), dx: other.dx, dy: other.dy } : mine;
    }
  }

  /** 0-1: how far what was torn up at `from` hangs over the ground: it shoots up, stands, and drops with all the rest. */
  private hangs(s: Shot, from: number): number {
    const up = clamp01((s.t - from) / LIFT.rises), down = clamp01((s.t - s.end) / LIFT.drops);
    return (1 - (1 - up) ** 3) * (1 - down * down);
  }
  /** One that breaks while it is held: its pieces hang where they are, and come down with all the rest. Says how fast its time goes. */
  halts(g: Dying): number {
    if (g.age < 0) return 1;
    for (const s of this.shots) {
      const [dx, dy] = [g.x - s.x, g.y - s.y], far = Math.hypot(dx, dy);
      if (s.t < OUT || far > s.radius * 1.15 || (g.loose === undefined && (s.t >= s.end || far > this.edge(s, Math.atan2(dy, dx))))) continue;
      g.loose = 1;
      g.up = LIFT.high * this.hangs(s, OUT);
      return s.t >= s.end ? 1 : g.age < LIFT.breaks ? 1 : 0;
    }
    g.up = 0;
    return 1;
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
    return this.shots.reduce((most, s) => (s.surge ? Math.max(most, sink(s.t - HIT)) : most), 0);
  }
  /** 0-1: the light of the slam: there in one picture, gone in a few. */
  private slam(s: Shot): number {
    const b = s.t - OUT;
    return b < 0 || b > SLAM.light ? 0 : s.lit * (1 - smoothstep(0.035, SLAM.light, b));
  }
  /** 0-1: how strongly the field of a shot stands. It is there at once and gone at once. */
  private stands(s: Shot): number {
    return smoothstep(OUT - 0.01, OUT + 0.06, s.t) * (1 - smoothstep(s.end + PRESS.falls * 0.75, s.end + PRESS.falls, s.t));
  }
  /** 0-1: how much of its searchlight is left: sucked into the place it goes out, and stays low while the field stands. */
  private given(g: Gun): number {
    return this.shots.reduce((least, s) => {
      if (s.gun !== g || s.t < HIT) return least;
      const out = this.calm ? mix(1, DIMMED, smoothstep(HIT, OUT + 0.3, s.t)) : s.t < OUT ? 1 - smoothstep(HIT + 0.07, OUT, s.t) : DIMMED * smoothstep(OUT + 0.05, OUT + 0.5, s.t);
      return Math.min(least, mix(out, 1, smoothstep(s.end, s.end + 0.06, s.t)));
    }, 1);
  }
  /** 0-1: how wide its light is: it is drawn together before it goes out. */
  private narrows(g: Gun): number {
    return this.calm ? 1 : this.shots.reduce((least, s) => (s.gun === g && s.t >= HIT && s.t < OUT ? Math.min(least, 1 - 0.85 * smoothstep(HIT, OUT - 0.02, s.t)) : least), 1);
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
      rig.cone(9000 + g.i, x + Math.cos(g.aim) * 0.5, h, y + Math.sin(g.aim) * 0.5, look.x, GROUND_Y + 0.35, look.y, this.narrows(g) < 1 ? { ...LOCK, angle: LOCK.angle * this.narrows(g) } : LOCK, k * lock, 3);
      const idle = k * (1 - lock), [c, s] = [Math.cos(g.aim) * 0.45, Math.sin(g.aim) * 0.45];
      if (idle > 0.02) rig.line(look.x - c, GROUND_Y + IDLE.high, look.y - s, look.x + c, GROUND_Y + IDLE.high, look.y + s, IDLE.spot, COLD, IDLE.k * idle);
      // What the lens scatters lies on its own wings.
      rig.flash(x + Math.cos(g.aim) * 0.12, h + 0.42, y + Math.sin(g.aim) * 0.12, 1.1, COLD, 0.85 * k);
    }
    for (const s of this.shots) {
      const { gun: g } = s, [x, h, y] = this.mouth(g), face = this.wings(s);
      if (face > 0.02) rig.flash(x + Math.cos(g.aim) * 0.5, h + 0.3, y + Math.sin(g.aim) * 0.5, 4.2, PALE, 3.2 * face);
      const light = this.slam(s);
      if (light > 0.02) rig.flash(s.x, GROUND_Y + 1.1, s.y, s.radius * 2.6, STAY, (3 + 5 * dark) * s.radius * light);
      // Its air glows by night (hang.ts); a little of that lies on what stands round it, and the bodies in it stay dark before it.
      const k = this.stands(s) * dark;
      if (k > 0.02) rig.flash(s.x, GROUND_Y + 0.45, s.y, s.radius * 1.5, VIOLET, 0.55 * s.radius * k);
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
      const lit = [0, 1, 2].map((i) => full * (pours && !calm ? 0.9 + 0.1 * Math.sin(t * 5 - i) : 1) * smoothstep(0.02 + i * 0.03, 0.08 + i * 0.04, t));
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
      if (beam > 0.004) rays.put(LINE.shaft, x, h, y, g.look.x + Math.cos(g.aim) * 0.5 * (1 - g.lock), ground + 0.15, g.look.y + Math.sin(g.aim) * 0.5 * (1 - g.lock), 0.13, wide * this.narrows(g), COLD.r * beam, COLD.g * beam, COLD.b * beam, 0, 0, g.i, 0.2);
      const halo = this.power(g) * mix(0.16, 0.05 + 0.16 * g.lock, sun);
      brush.disc(x, h + 0.02, y, 0.62, COLD.r * halo, COLD.g * halo, COLD.b * halo);
      // The faint light of the chip on the iron round it.
      if (g.loaded >= 1) brush.disc(g.x - Math.cos(g.aim) * PLAN.socket.back, WALL_H + PLAN.socket.up + 0.08, g.y - Math.sin(g.aim) * PLAN.socket.back, 0.62, 0.055 * breath, 0.034 * breath, 0.16 * breath);
    }
    model.end();
    press.begin(sun);
    this.hang.begin(sun);
    for (const s of this.shots) this.drawShot(s, brush, ground, sun);
    rays.end();
    this.hang.end();
    press.end();
  }

  private drawShot(s: Shot, brush: Strokes, ground: number, sun: number): void {
    const { press, hang } = this;
    const { gun: g, t } = s;
    const h = (i: number, k: number): number => hash2(i, s.seed, k);
    const [x0, h0, y0] = this.mouth(g), long = Math.max(0.6, Math.hypot(s.x - x0, s.y - y0)), way = Math.atan2(s.y - y0, s.x - x0), [ca, sa] = [Math.cos(way), Math.sin(way)];
    const by = ({ night, day }: { night: Vec3; day: Vec3 }): Vec3 => night.map((v, i) => mix(v, day[i] as number, sun)) as [number, number, number];
    const dust = by(DUST), air = by(AIR);
    const puff = (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number): void => {
      size *= 1.55 - 0.4 * sun; // by night wide and thin: single puffs would be seen
      alpha *= 0.45 + 0.55 * sun;
      brush.smoke(x, up, y, size, dust, 1.05, alpha, turn, seed, 0.6);
      // In the black of night it has a faint grey of its own, or nobody would see where the air went.
      if (sun < 0.9) brush.fire(x, up, y, size, DUST.seen[0] * (1 - sun), DUST.seen[1] * (1 - sun), DUST.seen[2] * (1 - sun), alpha, turn, seed);
    };
    const run = t - PULSE.waves, seed = s.seed * 5.3, a = t - HIT, b = t - OUT, f = t - s.end;
    // It takes hold: the air in the beam trembles, up to the blow.
    press.tremble(x0, h0, y0, way, long, ground + 0.45, halfOf(long) * 0.6, this.now, seed, smoothstep(0.02, 0.1, t) * (1 - smoothstep(HIT + 0.04, OUT, t)));
    // What it blows off the top of its own wall.
    if (run > 0 && run < 0.7) {
      brush.from(false);
      const k = run / 0.7;
      for (let i = 0; i < 7; i++) {
        const side = (h(i, 11) - 0.5) * 1.1, d = 0.3 + 0.5 * (1 - (1 - k) ** 3) * (0.6 + h(i, 12));
        puff(g.x + ca * d - sa * side, WALL_H + 0.1 + 0.2 * k, g.y + sa * d + ca * side, 0.18 + 0.42 * k, 0.4 * (1 - k) ** 1.6, i, i + s.seed);
      }
    }
    if (a < 0) return;
    brush.from(true);
    if (b < 0.05) this.rush(s, brush, ground, a, air);
    if (b < 0) return;
    this.blow(s, brush, ground, b, puff);
    // The one hard light of the slam lies on the ground, under all that stand there: they are black shapes before it.
    const light = this.slam(s);
    if (light > 0.01) hang.blaze(s.x, ground + 0.04, s.y, s.radius, seed, h(3, 2), light * mix(SLAM.night, SLAM.day, sun), clamp01(b / SLAM.light));

    // The bend collapses inward at the end, as strong as before.
    const falls = clamp01(f / PRESS.falls), size = (0.9 + 0.1 * smoothstep(0, 0.1, b)) * (1 - falls * falls);
    press.field(s.x, ground + 0.4, s.y, s.radius, size, seed, b, this.stands(s));
    if (f < LIFT.drops + 0.02) {
      const up = this.hangs(s, OUT), dark = mix(0.55, 0.5, sun) * smoothstep(0, 0.1, b), pose = Math.min(b, s.seconds);
      for (const q of s.stones) {
        const [yaw, pitch, roll] = q.turn, spin = q.spin * pose + (1 - up) * 1.2;
        hang.stone({ kind: q.kind, x: q.x, y: ground + q.size * 0.2 + q.h * up, z: q.y, yaw: yaw + spin, pitch: pitch + spin * 0.6, roll, scale: q.size }, ground, dark);
      }
      for (const c of s.caught.values()) {
        const v = c.big ? undefined : this.show?.monsters.get(c.id);
        if (v?.held && v.held.up > 0.02) hang.shade(v.x + v.held.dx, v.held.up * 1.15, v.y + v.held.dy, 0.7, 0.55, v.want, ground, dark * sun * clamp01(v.held.up / 0.3), hash2(c.id, 1));
      }
      const still = smoothstep(0.02, 0.3, b) * (1 - smoothstep(0, LIFT.drops, f));
      for (const q of s.ribbons) hang.ribbon(q.x, ground + q.h * up, q.y, q.long, q.wide, q.turn, q.seed, air, mix(0.4, 0.5, sun) * still);
      hang.air(s.x, ground + 0.05, s.y, s.radius, 0, seed, h(1, 2), (1 - sun) * smoothstep(0, 0.07, b) * (1 - smoothstep(0, PRESS.falls * 0.7, f)));
      if (!this.lean && f < 0) this.sparks(s, ground, b, sun);
    }
    // All of it strikes the ground at one moment: low dust under each, no two alike; nothing runs outward.
    const down = f - LIFT.drops;
    if (down > 0 && down < 1.1) {
      const thud = (x: number, y: number, wide: number, i: number): void => {
        for (let j = 0; j < (this.lean ? 1 : 3); j++) {
          const k = down / (0.5 + 0.55 * h(i, 35 + j)), w = h(i, 50 + j) * TAU, d = wide * (0.25 + 0.75 * Math.sqrt(k)) * h(i, 55 + j);
          if (k < 1) puff(x + Math.cos(w) * d, ground + 0.08 + 0.22 * k * h(i, 60), y + Math.sin(w) * d, wide * (0.75 + 1.3 * Math.sqrt(k)) * (0.6 + 0.8 * h(i, 65 + j)), 0.85 * smoothstep(0, 0.02, k) * (1 - k) ** 1.3, w + k * 0.4, i * 3 + j);
        }
        // Clods spring from under it, each its own way.
        if (down < 0.32) for (let j = 0; j < (this.lean ? 1 : 1 + (i % 2)); j++) {
          const k = down / 0.32, w = h(i, 110 + j) * TAU, d = wide * 0.5 + 0.75 * (1 - (1 - k) ** 2) * h(i, 113 + j), long = 0.3 + 0.5 * h(i, 116 + j);
          hang.stone({ kind: j, x: x + Math.cos(w) * d, y: ground + 0.06 + 1.6 * k * (1 - k) * long, z: y + Math.sin(w) * d, yaw: k * 5 + i, pitch: k * 4 + j, roll: i, scale: 0.05 + 0.14 * long * h(i, 119 + j) }, ground, 0);
        }
      };
      s.stones.forEach((q, i) => thud(q.x, q.y, 0.3 + q.size * 1.1, i));
      [...s.caught.values()].forEach((c, i) => { const v = this.show?.monsters.get(c.id); if (v && !c.big && !this.aboard(v.x, v.y)) thud(v.x, v.y, 0.5, 100 + i); });
    }
    for (const c of s.caught.values()) if (c.big && c.until < s.end) this.rip(c, brush, ground, t - c.until, sun, puff);
  }

  /** Everything loose rushes to the middle in bent, uneven streaks, and the light goes. */
  private rush(s: Shot, brush: Strokes, ground: number, a: number, air: Vec3): void {
    const h = (i: number, k: number): number => hash2(i, s.seed, k), k = clamp01(a / PRESS.draw), gone = 1 - smoothstep(PRESS.draw, PRESS.draw + 0.05, a), night = 1 - this.sun;
    this.press.draw(s.x, ground + 0.4, s.y, Math.max(RUSH.from, s.radius * 1.6), s.seed * 5.3, smoothstep(0, 0.05, a) * gone, this.calm || !s.surge ? 0 : RUSH.dark);
    const most = RUSH.streaks * (this.lean ? 0.4 : 1);
    for (let i = 0; i < most + RUSH.pebbles; i++) {
      // The later it starts the nearer it was.
      const w = h(i, 21) * TAU, from = Math.max(RUSH.from, s.radius * 1.5) * (0.35 + 0.65 * h(i, 22)), go = clamp01((k - 0.25 * h(i, 23)) / 0.75) ** 1.7, d = from * (1 - 0.93 * go), turn = w + (1 - go) * (h(i, 24) - 0.5) * 0.9;
      const [x, y] = [s.x + Math.cos(turn) * d, s.y + Math.sin(turn) * d];
      if (this.aboard(x, y) || go <= 0) continue;
      if (i >= most) {
        this.hang.stone({ kind: i % SHAPES, x, y: ground + 0.16 + 0.2 * go, z: y, yaw: a * 30 + i, pitch: a * 22, roll: i, scale: 0.1 + 0.1 * h(i, 25) }, ground, 0.35 * gone);
        continue;
      }
      const long = (0.5 + 1.5 * h(i, 26)) * smoothstep(0, 0.3, go) * Math.min(1, d / 1.2 + 0.2), dim = (0.55 + 0.45 * h(i, 27)) * gone;
      this.hang.streak(x + Math.cos(turn) * long * 0.5, ground + 0.3, y + Math.sin(turn) * long * 0.5, long, 0.3 + 0.55 * h(i, 28), turn + Math.PI, h(i, 29), air, dim * smoothstep(0, 0.15, go));
      // A few sparks among them, pale, by night.
      if (i % 6 === 0 && night > 0.1) brush.streak(x, ground + 0.4, y, x + Math.cos(turn) * long * 0.5, ground + 0.4, y + Math.sin(turn) * long * 0.5, 0.045, VIOLET.r * 1.6 * night * dim, VIOLET.g * 1.6 * night * dim, VIOLET.b * 1.6 * night * dim);
    }
  }

  /** It is slammed down: one front runs out, and what lay loose at the rim jumps. */
  private blow(s: Shot, brush: Strokes, ground: number, b: number, puff: (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number) => void): void {
    const h = (i: number, k: number): number => hash2(i, s.seed, k), u = b / PRESS.shock;
    if (u < 1) this.press.shock(s.x, ground + 0.45, s.y, s.radius * 2.1, s.radius * (0.35 + 1.6 * (1 - (1 - u) ** 1.7)), s.seed * 3.1, (1 - u) ** 0.7, 0.008 * (1 - this.sun));
    if (b > 0.9) return;
    // A low wall of earth goes up at the rim and is thrown outward: thick in some places, missing in others; clods fly ahead of it.
    const earth: Vec3 = [mix(0.1, 0.44, this.sun), mix(0.085, 0.32, this.sun), mix(0.085, 0.21, this.sun)], many = this.lean ? 26 : 70;
    const strong = (w: number): number => smoothstep(0.3, 0.62, 0.5 + 0.3 * Math.sin(w * 2 + s.seed * 2.1) + 0.28 * Math.sin(w * 5 - s.seed * 1.3) + 0.12 * Math.sin(w * 11 + s.seed));
    for (let i = 0; i < many; i++) {
      const w = (i + 0.9 * h(i, 71)) / many * TAU, much = strong(w), k = b / (SLAM.falls * (0.7 + 0.6 * h(i, 72)));
      if (k >= 1 || much < 0.05) continue;
      const far = 1 - (1 - k) ** 2.6, at = this.edge(s, w) * (0.82 + 0.16 * h(i, 73)) + SLAM.wall * far * (0.45 + 0.65 * h(i, 74)) * (0.5 + 0.5 * much), [x, y] = [s.x + Math.cos(w) * at, s.y + Math.sin(w) * at];
      if (this.aboard(x, y)) continue;
      const cover = much * smoothstep(0, 0.04, k) * (1 - k) ** 1.1;
      if (i % 3 === 0) this.hang.streak(x - Math.cos(w) * 0.25, ground + 0.12 + 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.3)), y - Math.sin(w) * 0.25, 0.7 + 1.1 * h(i, 75) * (1 - 0.5 * k), 0.4 + 0.4 * h(i, 76), w + (h(i, 77) - 0.5) * 0.5, h(i, 78), earth, 0.95 * cover);
      else {
        const size = (0.5 + 0.7 * Math.sqrt(k)) * (0.6 + 0.8 * h(i, 79));
        // What tells that it stands high is the shadow it throws.
        if (this.sun > 0.1) this.hang.shade(x, 0.25 + 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.2)), y, size * 1.1, size * 0.9, w, ground, 0.5 * cover * this.sun, h(i, 80));
        brush.smoke(x, ground + 0.15, y, size, earth, 1.1, 0.95 * cover, w + k * 0.5, i + s.seed, 0.6);
        if (this.sun < 0.9) brush.fire(x, ground + 0.15, y, size, ...(DUST.seen.map((v) => v * 0.8 * (1 - this.sun)) as [number, number, number]), 0.8 * cover, w + k * 0.5, i + s.seed);
      }
    }
    for (let i = 0; i < SLAM.clods * (this.lean ? 0.4 : 1); i++) {
      const w = h(i, 101) * TAU, much = strong(w), k = b / (0.3 + 0.35 * h(i, 102));
      if (k >= 1 || much < 0.2) continue;
      const at = this.edge(s, w) * 0.9 + (0.4 + SLAM.wall * 1.1 * h(i, 103)) * (1 - (1 - k) ** 1.6), [x, y] = [s.x + Math.cos(w) * at, s.y + Math.sin(w) * at];
      if (!this.aboard(x, y)) this.hang.stone({ kind: i % SHAPES, x, y: ground + 0.08 + 1.1 * h(i, 104) * 4 * k * (1 - k), z: y, yaw: b * 14 + i, pitch: b * 11 + i, roll: i, scale: 0.09 + 0.17 * h(i, 105) ** 2 }, ground, 0.45);
    }
  }

  /** Hair-thin discharges between what hangs there: one or two at a time, never in step. */
  private sparks(s: Shot, ground: number, b: number, sun: number): void {
    const h = (i: number, k: number): number => hash2(i, s.seed, k);
    const all = [...s.stones.map((q) => ({ x: q.x, y: q.y, h: q.h + 0.05 })), ...[...s.caught.values()].flatMap((c) => { const v = this.show?.monsters.get(c.id); return v ? [{ x: v.x, y: v.y, h: (v.held?.up ?? 0) + 0.35 }] : []; })];
    for (const [lane, every] of [0.23, 0.37].entries()) {
      const n = Math.floor(b / every), age = b - n * every - 0.12 * h(n, 81 + lane), life = 0.05 + 0.05 * h(n, 83 + lane);
      if (b < 0.3 || h(n, 85 + lane) > 0.6 || age < 0 || age > life) continue;
      const p = all[Math.floor(h(n, 87 + lane) * all.length)], near = p ? all.filter((q) => { const d = Math.hypot(q.x - p.x, q.y - p.y); return d > 0.5 && d < 2; }) : [], q = near[Math.floor(h(n, 89 + lane) * near.length)];
      if (!p || !q) continue;
      this.hang.thread(p.x, ground + Math.max(p.h, q.h) + 0.5, p.y, q.x, q.y, h(n, 91 + lane), mix(0.9, 1.3, sun) * (1 - 0.6 * (age / life)));
    }
  }

  /** A big one tears itself out: a small pale violet rip around it, so that nobody takes it for a fault. */
  private rip(c: Caught, brush: Strokes, ground: number, a: number, sun: number, puff: (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number) => void): void {
    const v = this.show?.monsters.get(c.id), h = (i: number, k: number): number => hash2(i, c.id, k);
    if (!v || a < 0 || a > 0.7) return;
    const u = a / 0.15;
    if (u < 1) {
      this.press.shock(v.x, ground + 0.45, v.y, 2.1, 0.5 + 1.1 * u, h(1, 1) * 40, 0.8 - 0.5 * u, 0.03);
      for (let i = 0; i < 16; i++) {
        const w = (i + h(i, 2)) / 16 * TAU, r = 0.7 + 0.55 * u * h(i, 3), long = 0.2 + 0.65 * h(i, 4) ** 2, k = (1 - u) ** 0.6 * mix(1.5, 2.4, sun) * (0.5 + 0.5 * h(i, 9)), side = w + (h(i, 5) - 0.5) * 2.4;
        this.rays.put(LINE.rail, v.x + Math.cos(w) * r, ground + 0.5, v.y + Math.sin(w) * r, v.x + Math.cos(w) * r + Math.cos(side) * long, ground + 0.6, v.y + Math.sin(w) * r + Math.sin(side) * long, 0.5, 0.2, (VIOLET.r + 0.25) * k, (VIOLET.g + 0.25) * k, (VIOLET.b + 0.1) * k, 0.4 * sun, 0, h(i, 6));
      }
    }
    if (!this.aboard(v.x, v.y)) for (let i = 0; i < 7; i++) {
      const w = h(i, 7) * TAU, k = a / (0.4 + 0.3 * h(i, 8)), r = 0.7 + 0.5 * Math.sqrt(k);
      if (k < 1) puff(v.x + Math.cos(w) * r, ground + 0.1, v.y + Math.sin(w) * r, 0.35 + 0.6 * Math.sqrt(k), 0.4 * (1 - k) ** 1.5, w, i + c.id);
    }
  }

  meshes(): THREE.Object3D[] {
    return [this.model, this.press.mesh, this.rays.mesh, this.dents.mesh, ...this.hang.meshes];
  }
  over(): boolean {
    return this.press.used;
  }
  dispose(): void {
    this.free();
    this.hang.dispose();
    this.dents.dispose();
    this.model.removeFromParent();
    this.model.dispose();
    this.press.dispose();
    this.rays.dispose();
  }
}
/** The widest field there are stones for. */
export const WIDEST = 4.5;
