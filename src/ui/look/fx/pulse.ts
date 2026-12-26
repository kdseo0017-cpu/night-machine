/**
 * The pulse emitter at work: a will without a body takes hold of a place. While it waits its searchlight throws a thin cold cone into the
 * dark. Somebody points at a place; the turret whips round and the light holds it. Nothing flies there and nothing strikes: for a blink
 * space clenches, and every monster in it is plucked off its feet in the same moment. They hang in thick air, thrown out of step and out of
 * line, each tipped its own way, their shadows far below them on ground that nothing has touched. Now and then all of them are wrenched the
 * same way at once. Then the bending snaps back and they drop together. It acts on monsters and on the air, never on the ground (director,
 * 2026-12-26). For looking only (tools/range/packs/pulse.ts): the game has no rule for it yet.
 */
import * as THREE from 'three';
import type { Board } from '../../../sim/battle/battle';
import type { Show } from '../../show';
import type { Spot } from '../../session';
import { GROUND_Y, WALL_H } from '../dims';
import { wind } from '../gl/wind';
import type { Vec3 } from '../gl/geo';
import type { Dying, Stage } from '../fx';
import type { LightRig } from '../lights';
import { PLAN, build, pose } from '../models/kit/pulse';
import type { Rig } from '../models';
import { hash2, smoothstep } from '../noise';
import { buildModel } from '../stamp';
import type { Strokes } from '../strokes';
import { C, type LampDef } from '../tiers';
import { ASLANT, Press, PRESS, edgeAt } from './press';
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
export const HELD = { slows: 0.2, wakes: 0.3, big: 0.5, eyes: 0.8 };
/** Tiles that a body is lifted at the edge and in the middle of the field, how far chance moves that, and what a big one gets; seconds in which it is plucked up and in which it drops; how old a broken one gets before it hangs in pieces. [Claude, for testing; about 1 to 2 tiles and the seconds of the drop are the order of 2026-12-26] */
const LIFT = { edge: 1, middle: 1.8, chance: 0.5, big: 1, rises: 0.16, drops: 0.13, breaks: 0.17 };
/** They hang out of their ranks (look only: each drops back to where it stood): tiles they keep from each other and from a big one, and how far one goes for it at most. [Claude, for testing] */
const APART = { small: 1.3, big: 2.15, far: 0.75, most: 1.35 };
/** While space clenches the bodies alone are drawn toward the middle, before they are plucked up: tiles, how far out as a share of the radius, how far they lean that way, and seconds in which it lets go of them. Ground and rocks stay as they are. [Claude, for testing] */
const DRAWN = { by: 0.55, out: 1.4, leans: 0.5, fades: 0.09 };
/** Their shadows: tiles away for each tile of height, half as wide as they are. [Claude, for testing] */
const SHADOW = { away: 0.74, wide: 0.5, big: 1.1 };
/** The common jerk: seconds after the grip and how many tiles, for the short and the long field, the second the hardest; how much chance moves its time; in how many seconds it comes, and how long they swing after it. [Claude, for testing; about 0.4 tile, once or twice in 3 s and the hardest second are the order of 2026-12-26] */
const WRENCH = { short: [[0.95, 0.32], [2.2, 0.46]], long: [[0.95, 0.32], [2.5, 0.46], [4.05, 0.36]], chance: 0.3, snap: 0.06, trails: 0.75 } as const;
/** Dust that was in the air already stands still in it: specks for the smallest and the widest field. [Claude, for testing] */
const SPECKS = { few: 46, many: 90 };
/** Seconds from one breath of its hum to the next. */
const HUM = 0.6;
/** When it ends: seconds in which the smoke of others that it drew in spreads again, and in which it rises again. [Claude, for testing] */
const AFTER = { spreads: 1.4, rises: 1.1 } as const;
const HIT = PULSE.waves + PRESS.flight;
/** Seconds after the shot at which they are plucked up and the field stands. */
const OUT = HIT + PRESS.draw;
/** The glow of its wings: a pale cold violet. */
const PALE = C('#d9d6ff');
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
const SURGE = { down: 0.08, stay: 0.08, up: 0.3, by: 0.55, apart: 1.1 };
/** At the end its own light drops, stays down and comes back: seconds. */
const DROP = { down: 0.05, stay: 0.3, up: 0.7 };

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const near = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How high it hangs: the highest near the middle, no two next to each other alike. `out` = 0 in the middle, 1 at the edge. */
const heightOf = (id: number, out: number): number => mix(LIFT.middle, LIFT.edge, clamp01(out)) + LIFT.chance * (hash2(id, 89) - 0.5);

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
  /** How high it hangs, and where it drifts to while it does, in tiles from where it stood. */
  high: number;
  drift: [number, number];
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
  hums: number;
  /** When all are wrenched, in seconds after the shot, and which way. */
  jerks: { at: number; way: number; by: number }[];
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
  private readonly lean: boolean;
  /** How much light lies on the outlines of the held, and in the folds of the air: with none of it space only bends. */
  look = { rim: 1, folds: 1 };
  private surged = -9;
  private calm = false;
  private guns: Gun[] = [];
  private shots: Shot[] = [];
  private seeds = 1;
  private now = 0;
  private sun = 0;
  private show: Show | null = null;
  private board: Board | null = null;
  /** Those drawn toward a middle that no field holds yet. */
  private readonly drawn = new Set<number>();

  constructor(stage: Stage, private readonly hold: Hold) {
    const lean = (this.lean = stage.quality === 'light');
    this.model = buildModel(() => build({ cap: 4 }));
    stage.scene.add(this.model);
    this.press = new Press(stage.over, lean);
    this.rays = new Ribbons(stage.scene, 8);
  }

  set(stands: readonly Stand[]): void {
    this.guns = stands.map((p, i) => ({ ...p, i, aim: p.angle, from: p.angle, t: 99, over: 99, loaded: 1, lock: 0, look: { x: p.x + Math.cos(p.angle) * IDLE.far, y: p.y + Math.sin(p.angle) * IDLE.far } }));
    this.free();
    this.shots = [];
    this.surged = -9;
  }
  private free(): void {
    for (const id of this.drawn) { const v = this.show?.monsters.get(id); if (v) v.held = null; }
    this.drawn.clear();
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
    const seed = this.seeds++, jerks = (seconds > 4 ? WRENCH.long : WRENCH.short).map(([at, by], i) => ({ at: OUT + at + (hash2(i, seed, 31) - 0.5) * WRENCH.chance, by, way: (hash2(0, seed, 32) + i * 0.38 + 0.1 * hash2(i, seed, 33)) * TAU }));
    this.shots.push({ gun: g, x: at.x, y: at.y, way: Math.atan2(at.y - g.y, at.x - g.x), t: 0, seed, seconds, radius, end: OUT + seconds, caught: new Map(), surge: false, hums: 0, jerks });
    this.hold.play('charge', g);
    return true;
  }

  update(dt: number, board: Board, show: Show): void {
    this.show = show;
    this.board = board;
    this.now += dt;
    for (const s of this.shots) {
      for (const c of s.caught.values()) if (c.big && c.until < s.end && s.t < c.until && s.t + dt >= c.until && show.monsters.has(c.id)) this.hold.play('fall', { x: s.x, y: s.y }, 0.5);
      const was = s.t, passed = (at: number): boolean => was < at && s.t >= at;
      s.t += dt;
      if (passed(HIT)) {
        this.hold.play('draw', s);
        // Two that strike together darken the place once.
        s.surge = this.now - this.surged > SURGE.apart;
        if (s.surge) this.surged = this.now;
      }
      if (s.t >= OUT && s.t < s.end) {
        this.take(s, board, show);
        if (passed(OUT)) this.hold.play('seize', s);
        if (s.jerks.some((j) => passed(j.at))) this.hold.play('wrench', s);
        if (s.t >= OUT + s.hums * HUM && s.end - s.t > 0.2) {
          s.hums++;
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
      s.caught.set(m.id, { id: m.id, big, from: s.t, until, sees, wakes, high: big ? LIFT.big : heightOf(m.id, far / s.radius), drift: [0, 0] });
      fresh.push({ id: m.id, after: HELD.slows, seconds: wakes - 0.1 - s.t - HELD.slows });
    }
    if (fresh.length === 0) return;
    this.spread(s, show, new Set(fresh.map((f) => f.id)));
    this.hold.stun(fresh);
  }

  /** Finds a place in the air for those just caught: apart from each other, and clear of a big one. */
  private spread(s: Shot, show: Show, fresh: ReadonlySet<number>): void {
    const all = [...s.caught.values()].flatMap((c) => { const v = show.monsters.get(c.id); return v ? [{ c, x: v.x, y: v.y, dx: c.drift[0], dy: c.drift[1], most: APART.far as number }] : []; });
    const moves = all.filter((q) => fresh.has(q.c.id) && !q.c.big);
    for (const q of moves) [q.dx, q.dy] = [(hash2(q.c.id, s.seed, 7) - 0.5) * 0.5, (hash2(q.c.id, s.seed, 8) - 0.5) * 0.5];
    // Plain sums, for a hundred may be caught in one moment.
    for (let round = 0; round < 24; round++) for (const p of moves) {
      for (const q of all) {
        const want = q.c.big ? APART.big : APART.small, dx = p.x + p.dx - q.x - q.dx, dy = p.y + p.dy - q.y - q.dy, square = dx * dx + dy * dy;
        if (square >= want * want || q === p) continue;
        if (q.c.big) p.most = APART.most;
        const far = Math.max(0.05, Math.sqrt(square)), k = ((want - far) / far) * (q.c.big ? 0.5 : 0.35);
        p.dx += dx * k;
        p.dy += dy * k;
      }
      const long = Math.sqrt(p.dx * p.dx + p.dy * p.dy);
      if (long > p.most) {
        p.dx *= p.most / long;
        p.dy *= p.most / long;
      }
    }
    for (const q of moves) q.c.drift = [q.dx, q.dy];
    for (const { c, x, y } of all) if (this.aboard(x + c.drift[0], y + c.drift[1])) c.drift = [0, 0];
  }

  /** What the fields do to each of them now; where two hold the same one, the stronger has the word. */
  private bind(show: Show): void {
    const seen = new Set<number>();
    for (const id of this.drawn) { const v = show.monsters.get(id); if (v) v.held = null; }
    this.drawn.clear();
    for (const s of this.shots) for (const c of s.caught.values()) {
      const v = show.monsters.get(c.id);
      if (!v) continue;
      const first = !seen.has(c.id);
      seen.add(c.id);
      if (s.t >= c.wakes) {
        if (first) v.held = null;
        continue;
      }
      const since = s.t - c.from, slow = 1 - smoothstep(0, HELD.slows, since), free = smoothstep(c.wakes - 0.12, c.wakes, s.t);
      // All that stood there are plucked up in one moment; let go they drop, land hard and flat, and gather themselves.
      const up = this.hangs(s, c.from, c.until), lands = s.t - c.until - LIFT.drops, lift = Math.min(1, smoothstep(0, LIFT.rises, since)) * (1 - smoothstep(c.until + LIFT.drops * 0.5, c.wakes, s.t));
      const [gx, gy, leans, to] = this.gathers(s, v, c.big), [px, py, jerk, way] = this.wrench(s), [pull, pullTo] = leans > jerk * up ? [leans, to] : [jerk * up, way], high = c.high * up;
      const mine = {
        pace: Math.max(slow, free), press: lands > -0.02 ? smoothstep(-0.02, 0.01, lands) * (1 - smoothstep(0.07, 0.24, lands)) : 0, lift: c.big ? 0.55 * lift : lift, up: high,
        eyes: mix(mix(1, HELD.eyes, smoothstep(0, 0.12, since)), 1, smoothstep(c.sees - 0.03, c.sees, s.t)), sheen: 0.07 * this.look.rim * up,
        // It hangs over its place as seen from the camera, which looks down a little aslant, drifts out of its rank, and is wrenched with all the others; dropped, it comes down where it stood.
        dx: gx + (c.drift[0] + px) * up, dy: gy + (c.drift[1] + py) * up + high * ASLANT, pull, pullTo,
      };
      const other = first ? null : v.held;
      v.held = other ? { pace: Math.min(other.pace, mine.pace), press: Math.max(other.press, mine.press), lift: Math.max(other.lift, mine.lift), up: Math.max(other.up, mine.up), eyes: Math.min(other.eyes, mine.eyes), sheen: Math.max(other.sheen, mine.sheen), dx: other.dx, dy: other.dy, pull: other.pull, pullTo: other.pullTo } : mine;
    }
    for (const s of this.shots) {
      if (s.t <= HIT || s.t >= OUT + DRAWN.fades) continue;
      for (const [id, v] of show.monsters) {
        if (seen.has(id) || this.drawn.has(id) || this.aboard(v.x, v.y)) continue;
        const [dx, dy, pull, pullTo] = this.gathers(s, v, (this.board?.cfg.monsters[v.def]?.size ?? 1) >= 3);
        if (pull < 0.002) continue;
        this.drawn.add(id);
        v.held = { pace: 1, press: 0, lift: 0, up: 0, eyes: 1, sheen: 0, dx, dy, pull, pullTo };
      }
    }
  }

  /** How far space draws one toward the middle now: tiles along x and y, how far it leans, 0-1, and which way. */
  private gathers(s: Shot, v: Spot, big: boolean): [number, number, number, number] {
    const a = s.t - HIT, [dx, dy] = [s.x - v.x, s.y - v.y], far = Math.hypot(dx, dy), u = far / (s.radius * DRAWN.out);
    if (a <= 0 || a >= PRESS.draw + DRAWN.fades || u >= 1 || far < 0.01) return [0, 0, 0, 0];
    const k = smoothstep(0, PRESS.draw * 0.8, a) * (1 - smoothstep(PRESS.draw, PRESS.draw + DRAWN.fades, a)) * Math.sin(Math.PI * u ** 0.8) * (this.calm ? 0.5 : 1) * (big ? 0.4 : 1), by = Math.min(DRAWN.by, far * 0.5) * k;
    return [(dx / far) * by, (dy / far) * by, DRAWN.leans * k, Math.atan2(dy, dx)];
  }
  /** 0-1: how far what was plucked up at `from` hangs over the ground: it is there in a blink, a hair too high, stands, and drops at `until`. */
  private hangs(s: Shot, from: number, until: number): number {
    const u = clamp01((s.t - from) / LIFT.rises), down = clamp01((s.t - until) / LIFT.drops);
    return (1 - (1 - u) ** 3 + 0.16 * Math.sin(u * Math.PI) * u) * (1 - down * down);
  }
  /** What the common jerk does now: tiles along x and y, how hard it pulls, 0-1, and which way. They creep back to where they hung. */
  private wrench(s: Shot): [number, number, number, number] {
    let [x, y, pull, way] = [0, 0, 0, 0];
    for (const j of s.jerks) {
      const u = s.t - j.at;
      if (u < 0 || u > 1.6) continue;
      const by = j.by * (smoothstep(0, WRENCH.snap, u) + 0.18 * Math.sin(Math.PI * clamp01(u / 0.16))) * (1 - smoothstep(0.35, 1.5, u)), hard = smoothstep(0, WRENCH.snap * 0.7, u) * (1 - smoothstep(0.12, WRENCH.trails, u)) * Math.min(1, j.by / 0.42);
      x += Math.cos(j.way) * by;
      y += Math.sin(j.way) * by;
      if (hard > pull) [pull, way] = [hard, j.way];
    }
    return [x, y, pull, way];
  }
  /** One that breaks while it is held: its pieces hang where they are, and come down with all the rest. Says how fast its time goes. */
  halts(g: Dying): number {
    if (g.age < 0) return 1;
    for (const s of this.shots) {
      const [dx, dy] = [g.x - s.x, g.y - s.y], far = Math.hypot(dx, dy);
      if (s.t < OUT || far > s.radius * 1.15 || (g.loose === undefined && (s.t >= s.end || far > this.edge(s, Math.atan2(dy, dx))))) continue;
      g.loose = 1;
      const up = this.hangs(s, OUT, s.end), [px, py] = this.wrench(s);
      g.up = heightOf(g.id, far / s.radius) * up;
      g.pulled = [px * up, py * up];
      return s.t >= s.end ? 1 : g.age < LIFT.breaks ? 1 : 0;
    }
    g.up = 0;
    return 1;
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
      const { gun: g } = s, [x, h, y] = this.mouth(g), face = this.wings(s), since = s.t - s.end;
      if (face > 0.02) rig.flash(x + Math.cos(g.aim) * 0.5, h + 0.3, y + Math.sin(g.aim) * 0.5, 4.2, PALE, 3.2 * face);
      // It pushes nothing away: it draws the smoke of others in, beats it down and holds it there until it ends.
      if (s.t > HIT) wind.press(rig.owner, s.x, s.y, s.radius, smoothstep(HIT, OUT, s.t) * (1 - smoothstep(0, AFTER.spreads, since)), smoothstep(OUT - 0.03, OUT + 0.05, s.t) * (1 - smoothstep(0, AFTER.rises, since)));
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
    for (const s of this.shots) this.drawShot(s, brush, ground, sun);
    rays.end();
    press.end();
  }

  private drawShot(s: Shot, brush: Strokes, ground: number, sun: number): void {
    const { t } = s, a = t - HIT, b = t - OUT, f = t - s.end, h = (i: number, k: number): number => hash2(i, s.seed, k);
    if (a < 0) return;
    const dust = DUST.night.map((v, i) => mix(v, DUST.day[i] as number, sun)) as [number, number, number];
    const puff = (x: number, up: number, y: number, size: number, alpha: number, turn: number, seed: number): void => {
      size *= 1.4 - 0.3 * sun; // by night wide and thin: single puffs would be seen
      alpha *= 0.45 + 0.55 * sun;
      brush.smoke(x, up, y, size, dust, 1.05, alpha, turn, seed, 0.6);
      // In the black of night it has a faint grey of its own.
      if (sun < 0.9) brush.fire(x, up, y, size, ...(DUST.seen.map((v) => v * 0.6 * (1 - sun)) as [number, number, number]), alpha, turn, seed);
    };
    brush.from(true);
    // At the end the bending snaps back through nothing, once.
    const back = clamp01(f / PRESS.falls), hold = f < 0 ? smoothstep(-0.02, 0.12, b) : (1 - back) * Math.cos(back * 4.2), [wx, wy, pull] = this.wrench(s), up = this.hangs(s, OUT, s.end);
    // Whoever hangs near, in whichever field: where two overlap both show the same bodies and shadows.
    const held = this.shots.flatMap((q) => [...q.caught.values()].filter((c) => q === s || !s.caught.has(c.id))).flatMap((c) => { const v = this.show?.monsters.get(c.id); return v?.held && v.held.up > 0.1 && Math.hypot(v.x - s.x, v.y - s.y) < s.radius * 1.5 + 2 ? [{ x: v.x + v.held.dx, y: v.y + v.held.dy, wide: c.big ? 1.5 : 0.72, high: v.held.up, shade: c.big ? SHADOW.big : SHADOW.wide }] : []; });
    this.press.grip(s.x + wx * 0.8, ground + 0.4, s.y + wy * 0.8, s.radius, s.seed * 5.3, Math.max(0, b), hold * (1 + 0.7 * pull), this.look.rim * mix(0.8, 1, up) * (1 + 0.5 * pull), this.look.folds * (1 + 0.6 * pull), held, SHADOW.away);

    // Dust that was in the air anyway: drawn in a little, then it stands as if cut out of the moment, and sinks at the end.
    const specks = Math.round(mix(SPECKS.few, SPECKS.many, clamp01((s.radius - 3) / 1.5)) * (this.lean ? 0.4 : 1)), seen = smoothstep(0, 0.1, a) * (1 - smoothstep(0, 0.5, f));
    if (seen > 0.01) for (let i = 0; i < specks; i++) {
      const w = h(i, 2) * TAU, far = this.edge(s, w) * Math.sqrt(h(i, 3)) * (1.25 - 0.25 * smoothstep(0, PRESS.draw, a)), x = s.x + Math.cos(w) * far + wx, y = s.y + Math.sin(w) * far + wy;
      if (this.aboard(x, y)) continue;
      const high = ground + (0.25 + 1.5 * h(i, 4)) * (1 - 0.6 * clamp01(f / 0.5)), size = 0.05 + 0.09 * h(i, 5) ** 2;
      brush.smoke(x, high, y, size, dust, 1.5, 0.85 * seen, h(i, 6) * TAU, i, 0.6);
      if (sun < 0.9 && this.look.folds > 0) brush.fire(x, high, y, size, 0.1 * (1 - sun), 0.08 * (1 - sun), 0.19 * (1 - sun), 0.6 * seen, h(i, 6) * TAU, i);
    }
    // Each lands with one small puff, and nothing more.
    for (const c of s.caught.values()) {
      const v = this.show?.monsters.get(c.id), k = (t - c.until - LIFT.drops) / 0.55;
      if (!v || k <= 0 || k >= 1 || this.aboard(v.x, v.y)) continue;
      for (let j = 0; j < (this.lean ? 3 : 6); j++) {
        const w = (j + 0.8 * hash2(c.id, j, 50)) * 1.05, d = (c.big ? 0.95 : 0.36) + 0.5 * Math.sqrt(k) * (0.6 + 0.8 * hash2(c.id, j, 51));
        puff(v.x + Math.cos(w) * d, ground + 0.08, v.y + Math.sin(w) * d, (c.big ? 0.9 : 0.48) * (0.7 + 1.1 * Math.sqrt(k)), 0.7 * (1 - k) ** 1.4, w, c.id + j);
      }
    }
  }

  meshes(): THREE.Object3D[] {
    return [this.model, this.press.mesh, this.rays.mesh];
  }
  over(): boolean {
    return this.press.used;
  }
  dispose(): void {
    this.free();
    this.model.removeFromParent();
    this.model.dispose();
    this.press.dispose();
    this.rays.dispose();
  }
}
/** The widest field it is made for. */
export const WIDEST = 4.5;
