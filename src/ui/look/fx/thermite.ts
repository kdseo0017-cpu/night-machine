/**
 * The thermite gun, on trial: a charge burns up in its crucible, pressed gas throws it out as one lump of liquid iron, the lump
 * tears itself apart high over the crowd, and burning metal rains down slowly on one slant, clings to what it hits, and burns there for seconds. No shockwave, no crater:
 * what it does is heat. For looking only (tools/range/packs/thermite.ts): every number here is about the picture.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import { wind as air } from '../gl/wind';
import type { Guest, Stage } from '../fx';
import { FIRE, loadBake, type Bake } from '../gl/baked';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, burning, iron, PLAN, pose, poseLump, raised, SHOT as TURN } from '../models/kit/thermite.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Strokes } from '../strokes';
import { C } from '../tiers';
import { BEAD, catches, Embers, fallen, FLUNG, flung, landing, Veils, type Fall, type V3 } from './embers';
import { SHAPE } from '../gl/sprites';
import { Crusts } from './crusts';
import { Melts } from './iron';
import type { Blow as Struck } from './soil';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import type { Post } from './rockets';
import { Roots } from './roots';
import { Soaks } from './soaks';
import { Rings } from './ring';
import { along, type P3, type Way } from './trails';

const TAU = Math.PI * 2;
export const LOAD = 9;
/** Seconds after the shot before the loading begins again. */
const REST = 2;

/** Which way the wind blows on the map, and tiles a second near the ground. */
const WIND = { angle: -0.42, speed: 1.05 };
const wind = [Math.cos(WIND.angle) * WIND.speed, Math.sin(WIND.angle) * WIND.speed] as const;
/** Burning lumps are heavy, but they boil: the gas that streams off them holds them up. */
const LUMP: Fall = { g: 8.6, drag: 0.42 };
const COURSE = {
  flight: 0.36,
  /** Where it comes apart, on the line from the gun to the field: height over the ground, and tiles short of the target. */
  high: 6.8, short: 1.3,
  /** From where the lumps then come down, all on one slant: tiles short of their places and upwind of them. */
  fan: { short: 1.6, upwind: 0.8 },
  /** Seconds in which the lumps come free, and tiles over which they lie at last. */
  free: 0.15, spread: [5.4, 4.1] as const,
  /** Seconds they burn, and how long the last few of them do. */
  burns: [3.3, 5] as const, last: 5.9,
};
/**
 * Where the lumps go: a few great heaps of several each, where the crowd is thickest; middle ones and small ones, so many
 * of them on somebody. `apart` = tiles between two heaps; `size` = the least, and how much more at most.
 */
const FIELD = {
  heaps: 9, loose: 3, each: 2, apart: 2, heap: [0.85, 0.85],
  middle: 13, hit: 8, size: [0.45, 0.2],
  small: 41, struck: 12, bit: [0.2, 0.14],
  /** The last so many of the small ones close the widest gaps that are left. */
  fills: 14,
  /** The share of the middle and small ones in the light quality: there the hot ground covers more. */
  light: 0.68,
  /** The outer ones (from this share of the way out on) lie up to so much further in or out: no neat oval. */
  outer: 0.76, ragged: 0.2,
  /** Stragglers beyond the rim, most of them down the wind: tiles from it. Small, soon cold, and they heat nobody. */
  strays: 5, off: [1.5, 0.5], stray: 0.24, dies: 1.1,
} as const;
/** With many fields at once each lump throws fewer sparks and less smoke: lumps on the screen from which on, and the least share. Never fewer lumps. */
const EASE = { from: { high: 150, low: 150, light: 110 }, least: 0.35 } as const;
/**
 * What a landing does to the ground around it, so that the whole field burns and not only the places that were hit: tiles it
 * bakes, for a great, a middle and a small one; seconds until it is hot; how much wider in the light quality; tiles further that the sand is scorched. And splashes of
 * iron it throws around itself, and how far.
 */
const BAKE = { great: 2.1, middle: 1.55, small: 1.34, runs: 0.4, heat: 0.75, light: 1.46, chars: 2 } as const;
const SPLASH = { great: 15, middle: 9, small: 5, far: [0.3, 1.15] } as const;
/** Heaves: seconds between two of the great heaps and between two of one lump; sparks; tiles a second. */
const HEAVE = { great: [0.32, 0.8], own: [0.5, 1.9], sparks: [60, 16], speed: [6.2, 8.4], lasts: 0.42 } as const;
/**
 * Runs: the iron that finds a way out of a heap. How many, tiles they go, tiles a second at first, how thick and how wide
 * they lie, and how far they swerve.
 */
const RUN = { great: 3, long: [2, 2.4], short: [0.6, 0.9], parts: 5, speed: 1.9, thick: 0.048, wide: 0.105, swerve: 7, each: 0.2 } as const;
/** Iron that a lump gives in a second, in tiles of thickness, by its size; and what it brings when it lands. */
const POUR = { flows: 0.26, lands: 0.09, radius: 0.22, drips: 0.012 };
/** Tiles in front of the gun: nothing burning falls nearer than this, nor crosses the base on its way. */
const CLEAR = { lands: 2.6, starts: 2 };
/** The one colour of its light. */
const PALE = C('#ffefd0');
/** Muzzle and crack. */
const HOT = C('#ffeab8');
const LIGHT = { falls: 1.8, clings: 0.5, heaves: 1.1 };
/**
 * Degrees: what a lump gives to the shell it clings to in a second, what the iron gives, what the hot field gives to all in it, what is lost again, and where
 * it ends: for a heavy shell, and for the others, who would burn away from 600 on.
 */
const WARMS = { clings: 330, ground: 430, field: 130, cools: 60, most: 420, light: 300 };
/**
 * The throw: puffs of the pressed gas, seconds it stands and tiles it runs; wisps of smoke off the lip, and seconds after the
 * throw in which they rise; push of the camera in tiles; seconds in which the light of the open mouth falls off.
 */
const THROW = { gush: 8, vents: 0.8, far: 0.6, wisps: 7, smokes: [0.25, 3.6], jolt: 0.08, flash: 0.16, sparks: 16 } as const;
/** What the tanks hold, in charges; and when in the loading they are filled up again once they are empty, in seconds. For looking only: the game has no number for it yet. */
const TANKS = { charges: 6, filled: [1, 4] } as const;
/**
 * Several guns at once: the first shot and its burst are bright, those of the others in the seconds after it so much of that.
 * It leaves room for the flashes of other weapons: no more than three large ones a second.
 */
const AFTER = { seconds: 2.5, bright: 0.16 } as const;
/** Seconds until the marks under burning iron have become old ones. */
const BURIES = 2;
/** The burst: tiles of its tear in the air, and in how many seconds; seconds of its light, tiles of its body. */
const BURST = { ring: 2.6, runs: 0.12, flash: 0.1, wide: 0.8, scraps: 30, flames: 9, tears: 0.3, shoves: 0.6 } as const;
/** The lump on its way: its size, sparks and drops it loses in a second; rags of haze behind it, how bright, and seconds until they are gone. */
const FLIES = { size: 1.05, sparks: 150, drops: 60, rags: 16, haze: 0.12, gone: 0.5 } as const;
/**
 * When they strike, in seconds after the crack: the great ones first, one after the other from the middle outward, then the
 * middle ones, then the small ones; `out` = how much later at the edge of the field; `lean` = tiles they all drift the way of
 * the shot while they fall. The burst throws them down as well as aside.
 */
const FALLS = {
  great: { first: 0.36, out: 0.34, by: 0.14, lean: [0.7, 1.1] },
  middle: { first: 0.56, out: 0.3, by: 0.12, lean: [1.2, 0.4] },
  small: { first: 0.62, out: 0.32, by: 0.16, lean: [1.6, 0.6] },
} as const;
/** Size of a lump in the air, against its size on the ground. */
const BULK = { great: 2.9, middle: 0.9, small: 0.42 } as const;
/** The blow of a great lump: seconds its dust stands, puffs, tiles it is kicked, sparks and heavy drops that splash out. */
const BLOW = { lasts: 0.7, puffs: 13, jets: 9, far: 1.15, sparks: 46, drops: 16 } as const;
/** How strongly the air wavers over the field, against burning oil: this is a far larger fire. */
const WAVERS = 2.6;
/** Dust that the heat draws in: seconds after the burst, how long until the last begins, how long each runs, how many. */
const DRAWN = { from: 0.75, over: 1.1, lasts: 1.2, many: 30 } as const;
/** The air its burst drives outward (ring.ts): thinner and darker than a great blast's, with some mist. */
const FRONT = { thick: 0.62, shift: 0.62, shade: 0.42, mist: 0.2, home: 0.35 };
/** The ways the pressed gas leaves the back of the gun, as (back, aside) for 0..1: from square to it to aslant behind it. */
const fan = (k: number): [number, number] => [Math.sin(0.05 + 0.9 * k), Math.cos(0.05 + 0.9 * k)];
/** Gas where the lump tears itself apart. */
const GAS: PlumeLook = { ignite: 0, burn: [0, 0.01], thin: [0.7, 2.5], fire: 0, toe: [1, 1], inner: 0, calm: { fire: 0, shift: 0 }, soot: [0.5, 0.49, 0.47], pale: [0.52, 0.51, 0.49] };
/** The pressed gas, and the smoke of the lip: paler still. By night it lies in the light of the rooms, or it would be black: `lit` by day and by night. */
const VENTED = { look: { ...GAS, soot: [0.6, 0.56, 0.51], pale: [0.62, 0.58, 0.53] }, lit: [0.4, 2.8] } as const;

export interface Heat {
  play(sound: string, at: { x: number; y: number }, power?: number): void;
  /** From now on this one is so hot, in degrees. */
  warm(id: number, degrees: number): void;
  /** They go down where they stand. */
  strike(who: readonly { id: number; angle: number; thrown: number; heat: number }[]): void;
}

interface Gun extends Post {
  clock: number;
  since: number;
  aim: number;
  next: number;
  target: { x: number; y: number };
  /** How bright its last flash may be: all share one budget. */
  bright: number;
  /** Seconds since it last threw; charges left in its tanks; crusts of slag on its lip. */
  cools: number;
  left: number;
  slag: number;
}
interface Round {
  gun: Post;
  way: Way;
  age: number;
  angle: number;
  seed: number;
  /** The first of several guns: only its flashes are bright. */
  first: boolean;
}
interface Aim {
  x: number;
  y: number;
  size: number;
  /** How large it is while it falls: a few great ones, some middle ones, and splinters. */
  bulk: number;
  great: boolean;
  on: Walker | undefined;
  /** Fell beyond the rim: only a glint. */
  stray?: boolean;
}
interface Walker {
  id: number;
  x: number;
  y: number;
  heavy: boolean;
}
interface Run {
  x: number;
  y: number;
  head: number;
  bend: number;
  long: number;
  gone: number;
  after: number;
  /** Where it has been, for the fire that keeps it hot: place, and share of its length. */
  past: [number, number, number][];
}
interface Lump {
  from: V3;
  v: V3;
  /** Tiles the burst flings it aside, before it only falls. */
  aside: readonly [number, number];
  /** Seconds since it came free (below 0 = not yet), and seconds it falls. */
  age: number;
  falls: number;
  size: number;
  bulk: number;
  seed: number;
  burns: number;
  /** Where it lies, or on whom: then `at` is counted from the middle of the body. */
  at: V3;
  on: number;
  down: boolean;
  owed: number;
  /** On which map of the ground its iron runs; and part of a great heap. */
  map: number;
  great: boolean;
  /** Seconds until it heaves again, since it last did, and which way it threw. */
  rests: number;
  heaved: number;
  way: number;
  /** How strongly. */
  force: number;
  runs: Run[];
  /** Middle of the rain it came with, and seconds since whom it clings to has left it. */
  field: Ground;
  stray: boolean;
  away: number;
  /** One of its runs goes toward the wall. */
  leads: boolean;
  /** Where it struck. */
  hits: readonly [number, number];
}
/** Where the ground burns: the middle of the field, which way it lies, its age, and how much each of its lumps may throw, 0-1. */
interface Ground {
  x: number;
  y: number;
  slant: number;
  age: number;
  ease: number;
  seed: number;
}
/** A great lump that has just struck: the dust it kicks up, and which way. */
interface Blow {
  x: number;
  z: number;
  age: number;
  seed: number;
  way: number;
}
interface Burst {
  bright: number;
  x: number;
  y: number;
  z: number;
  age: number;
  angle: number;
  seed: number;
}

/** A point of a way: so far along it on the map, and so far up. Even steps on the map are an even speed to the eye. */
const along3 = (a: Readonly<V3>, b: Readonly<P3>, far: number, up: number): V3 => [a[0] + (b[0] - a[0]) * far, a[1] + (b[1] - a[1]) * up, a[2] + (b[2] - a[2]) * far];

export class Thermite implements Guest {
  private readonly models: RigSet;
  private readonly melts: Melts;
  private readonly soaks: Soaks;
  private readonly embers: Embers;
  private readonly beads: Embers;
  private readonly veils: Veils;
  private roots: Roots | null = null;
  private gas: Plumes | null = null;
  private vented: Plumes | null = null;
  private readonly lamplight = { from: 0, to: 0.01, ember: 0, grey: 0 };
  private readonly bakes: Bake[] = [];
  private guns: Gun[];
  private rounds: Round[] = [];
  /** Ways that still smoke, the lump itself long gone. */
  private threads: Round[] = [];
  private readonly rings: Rings;
  /** Pieces of it that a blow tears out. */
  private readonly crusts: Crusts;
  private readonly deaf: () => void;
  private bursts: Burst[] = [];
  private blows: Blow[] = [];
  private grounds: Ground[] = [];
  private lumps: Lump[] = [];
  private readonly hot = new Map<number, number>();
  private readonly was = new Map<number, { x: number; y: number; vx: number; vy: number }>();
  private seeds = 1;
  private heaves = 0;
  /** When the last bright shot went off. */
  private flared = -9;
  private now = 0;
  private gone = false;
  private loading = 0;
  private wide = false;
  private random = 4711;
  /** Sparks thrown off by the guns and by what flies, and the share of the next one. */
  private thrown = 0;
  private owed = 0;
  private readonly shade = new THREE.Color();
  /** 0 = day .. 1 = night. */
  private black = 0;
  private readonly spot: V3 = [0, 0, 0];
  private readonly tip: V3 = [0, 0, 0];

  constructor(private readonly stage: Stage, posts: readonly Post[], private readonly harm: Heat) {
    const { quality } = stage;
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.melts = new Melts(stage.over, stage.renderer, quality, posts.length + 1, wind, stage.soil);
    this.soaks = new Soaks(stage.over, 100 + 60 * posts.length, -2, 2.5);
    // Sparks fly above the smoke. In the light quality what lies over the picture is drawn at half the size: too coarse for them.
    const above = quality === 'light' ? stage.scene : stage.over;
    this.embers = new Embers(above, quality === 'light' ? 3072 : 8192, 7, wind);
    this.beads = new Embers(above, quality === 'light' ? 1024 : 3072, 7, wind, BEAD);
    this.veils = new Veils(stage.scene, 80 + 90 * posts.length, 5, wind, [wind[0] * 0.5, wind[1] * 0.5], LUMP);
    this.rings = new Rings(stage.over, -30, FRONT);
    this.crusts = new Crusts(stage.over, 9);
    this.deaf = stage.soil.onStruck((b) => this.torn(b));
    this.guns = posts.map((p, i) => ({ ...p, clock: LOAD - 2 - i * 2.2, since: -1, aim: 0, next: 0, target: { x: p.x, y: p.y }, bright: 1, cools: 99, left: TANKS.charges - 1, slag: 1 }));
    void this.unpack('root', FIRE).then((b) => (this.roots = b && new Roots(stage.over, 80 + 160 * posts.length, b, 1, WIND.angle)));
    void this.unpack('puff').then((b) => {
      this.gas = b && new Plumes(stage.over, b, GAS, 4 + posts.length, 3);
      this.vented = b && new Plumes(stage.over, b, { ...VENTED.look, late: this.lamplight }, posts.length * (THROW.gush + THROW.wisps), 2);
    });
  }

  private async unpack(name: string, layout?: typeof FIRE): Promise<Bake | null> {
    this.loading++;
    const { stage } = this;
    const bake = await loadBake(stage.renderer, name, stage.quality, () => this.gone, layout);
    this.loading--;
    if (bake && this.gone) {
      bake.dispose();
      return null;
    }
    if (bake) this.bakes.push(bake);
    return bake;
  }

  ready(): boolean {
    return this.loading === 0;
  }
  over(): boolean {
    return this.wide;
  }
  fire(): void {
    for (const [i, g] of this.guns.entries()) if (g.since < 0) g.clock = LOAD - 0.6 * i;
  }
  /** The first one is loaded in so many seconds, the others one after the other. */
  wind(seconds: number): void {
    for (const [i, g] of this.guns.entries()) Object.assign(g, { since: -1, clock: LOAD - seconds - i * 1.1 });
  }

  /** Not `Math.random`: two films must show the same rain. */
  private chance(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 2 ** 32;
  }

  // ---- what happens

  update(dt: number, _board: unknown, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    if (show.passed.gone !== 0) this.slide(show.passed);
    this.watch(dt, show);
    for (const g of this.guns) this.serve(g, dt, show);
    for (const r of this.rounds) {
      this.drip(r, dt);
      r.age += dt;
      if (r.age >= r.way.seconds) this.open(r, show);
    }
    this.threads = [...this.threads, ...this.rounds.filter((r) => r.age >= r.way.seconds)].filter((r) => r.age < r.way.seconds + 0.2);
    for (const r of this.threads) if (!this.rounds.includes(r)) r.age += dt;
    this.rounds = this.rounds.filter((r) => r.age < r.way.seconds);
    for (const b of this.bursts) b.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < 4);
    for (const b of this.blows) b.age += dt;
    this.blows = this.blows.filter((b) => b.age < BLOW.lasts);
    for (const f of this.grounds) {
      f.age += dt;
      // Embers go in with it, and up over the middle.
      if (f.age > DRAWN.from && f.age < DRAWN.from + DRAWN.over + DRAWN.lasts) for (let n = Math.floor(dt * (this.stage.quality === 'light' ? 35 : 75) + this.chance()); n > 0; n--) {
        const a = this.chance() * TAU;
        const far = 0.7 + 0.5 * this.chance();
        const [p, q] = [Math.cos(a) * COURSE.spread[0] * far, Math.sin(a) * COURSE.spread[1] * far];
        const v = 2.4 + 2.2 * this.chance();
        const to = Math.atan2(-q, -p) + f.slant + (this.chance() - 0.5) * 0.5;
        this.embers.add(this.now, f.x + Math.cos(f.slant) * p - Math.sin(f.slant) * q, GROUND_Y + 0.15, f.y + Math.sin(f.slant) * p + Math.cos(f.slant) * q, Math.cos(to) * v, 2 + 3 * (1.2 - far) * 2, Math.sin(to) * v, 0.5 + 0.5 * this.chance(), 0.55 + 0.2 * this.chance(), 0.007 + 0.006 * this.chance(), 0);
      }
    }
    this.grounds = this.grounds.filter((f) => f.age < 8);
    // One budget for the whole screen, and fields that lie over each other share the air above them.
    const all = this.lumps.filter((l) => this.heat(l) > 0.2).length;
    const wide = COURSE.spread[0] + COURSE.spread[1];
    for (const f of this.grounds) {
      const over = this.grounds.reduce((n, o) => n + Math.max(0, 1 - Math.hypot(o.x - f.x, o.y - f.y) / wide) * (1 - smoothstep(3, 6, o.age)), 0);
      const want = Math.max(EASE.least, Math.min(1 / Math.max(1, over), EASE.from[this.stage.quality] / Math.max(1, all)));
      f.ease += (want - f.ease) * Math.min(1, dt * 6);
    }
    for (const l of this.lumps) this.burn(l, dt, show);
    this.lumps = this.lumps.filter((l) => l.age < l.falls + l.burns + 5);
    this.stir(dt);
    this.warm(dt, show);
    this.melts.update(dt);
    this.crusts.update(dt, show.passed, (x, y, size, heat, seed) => {
      const l = this.nearest(x, y, 6);
      if (l) this.melts.pour(l.map, x, y, size * 0.9, seed, 0.05, heat, heat > 0.4 ? 1.5 : 0);
    });
  }

  /** The lump of iron that lies nearest to a place, no farther than so many tiles. */
  private nearest(x: number, y: number, far: number): Lump | undefined {
    let best: Lump | undefined;
    for (const l of this.lumps) {
      if (!l.down || l.stray) continue;
      const away = Math.hypot(l.hits[0] - x, l.hits[1] - y);
      if (away < far) [best, far] = [l, away];
    }
    return best;
  }
  /** Something strikes into the field: pieces of its crust fly. */
  private torn(b: Struck): void {
    if (b.deep < 0.3 || !b.throws || b.to) return;
    const l = this.nearest(b.x, b.y, b.wide + 0.9);
    if (l) this.crusts.fling(b.x, b.y, b.wide, b.throws * (1 - smoothstep(4, 9, l.age - l.falls)), b.seed, b.deep > 0.7 ? 2 : 1);
  }

  /** The machine drives: what lies on the ground goes by with it. */
  private slide({ x, y }: { x: number; y: number }): void {
    this.melts.slide(x, y);
    for (const l of this.lumps) {
      if (l.on < 0) l.at = [l.at[0] - x, l.at[1], l.at[2] - y];
      l.from = [l.from[0] - x, l.from[1], l.from[2] - y];
      l.hits = [l.hits[0] - x, l.hits[1] - y];
      for (const r of l.runs) {
        r.x -= x;
        r.y -= y;
        r.past = r.past.map(([px, py, far]) => [px - x, py - y, far]);
      }
    }
    for (const f of this.grounds) {
      f.x -= x;
      f.y -= y;
    }
    for (const b of this.blows) {
      b.x -= x;
      b.z -= y;
    }
  }

  /** Somewhere one of the great heaps heaves; never two at once, never in step. */
  private stir(dt: number): void {
    if ((this.heaves -= dt) > 0) return;
    this.heaves = HEAVE.great[0] + (HEAVE.great[1] - HEAVE.great[0]) * this.chance();
    const ready = this.lumps.filter((l) => l.great && l.down && l.heaved > 0.9 && this.heat(l) > 0.55);
    const l = ready[Math.floor(this.chance() * ready.length)];
    if (l) this.heave(l, 1);
  }
  private heave(l: Lump, force: number): void {
    Object.assign(l, { heaved: 0, force, way: this.chance() * TAU, rests: HEAVE.own[0] + (HEAVE.own[1] - HEAVE.own[0]) * this.chance() });
  }

  /** Where everyone will be so many seconds later. */
  private soon(show: Show, seconds: number): Walker[] {
    return [...show.monsters].map(([id, m]) => {
      const w = this.was.get(id);
      return { id, heavy: m.def === 'shelled', x: m.x + (w?.vx ?? 0) * seconds, y: m.y + (w?.vy ?? 0) * seconds };
    });
  }

  /** How fast everyone walks: the rain is meant for where they will be. */
  private watch(dt: number, show: Show): void {
    for (const [id, m] of show.monsters) {
      const w = this.was.get(id);
      if (!w) {
        this.was.set(id, { x: m.x, y: m.y, vx: 0, vy: 0 });
        continue;
      }
      const k = Math.min(1, dt * 3);
      w.vx += ((m.x - w.x) / dt - w.vx) * k;
      w.vy += ((m.y - w.y) / dt - w.vy) * k;
      w.x = m.x;
      w.y = m.y;
    }
    for (const id of this.was.keys()) if (!show.monsters.has(id)) this.was.delete(id);
  }

  /** A number of its own for what the gun and the lump throw off: the rain must fall as it always did. */
  private scatter(k: number): number {
    return hash2(this.thrown, k, 211);
  }
  /** Sparks and drops that fall off the lump on its way, and stay behind. */
  private drip(r: Round, dt: number): void {
    const n = (FLIES.sparks + FLIES.drops) * dt;
    for (this.owed += n; this.owed >= 1; this.owed--) {
      this.thrown++;
      const back = this.scatter(1) * Math.min(dt, r.age);
      const [x, y, z] = along(r.way, r.age - back, this.spot);
      const [a, v] = [this.scatter(2) * TAU, 0.3 + 1.5 * this.scatter(3) ** 2];
      const on = 2 + 5 * this.scatter(4);
      const [vx, vy, vz] = [Math.cos(r.angle) * on + Math.cos(a) * v, 0.6 - 2.2 * this.scatter(5), Math.sin(r.angle) * on + Math.sin(a) * v];
      if (this.scatter(6) < FLIES.drops / (FLIES.sparks + FLIES.drops)) this.beads.add(this.now - back, x, y - 0.1, z, vx, vy - 0.6, vz, 0.35 + 0.5 * this.scatter(7), 0.9, 0.014 + 0.016 * this.scatter(8), -0.3);
      else this.embers.add(this.now - back, x, y, z, vx, vy, vz, 0.16 + 0.4 * this.scatter(7), 0.8 + 0.2 * this.scatter(8), 0.006 + 0.007 * this.scatter(9), 0);
    }
  }
  /** The last of it dribbles over the lip as the shutter falls. */
  private dribble(g: Gun, dt: number): void {
    if (g.since < 0.14 || g.since > TURN.shuts[1] + 0.12) return;
    for (this.owed += 55 * dt; this.owed >= 1; this.owed--) {
      this.thrown++;
      const [x, y, z] = this.out(g, [PLAN.lip[0] + 0.04, PLAN.lip[1] - 0.04, (this.scatter(1) - 0.5) * 0.36]);
      const angle = g.angle + g.aim + (this.scatter(2) - 0.5) * 0.9;
      const v = 0.3 + 0.7 * this.scatter(3);
      this.beads.add(this.now, x, y, z, Math.cos(angle) * v, -0.2 * this.scatter(4), Math.sin(angle) * v, 0.4 + 0.5 * this.scatter(5), 0.85, 0.014 + 0.014 * this.scatter(6), -0.3);
    }
  }

  private serve(g: Gun, dt: number, show: Show): void {
    g.cools += dt;
    if (g.since >= 0) {
      const before = g.since;
      g.since += dt;
      this.dribble(g, dt);
      if (before < TURN.shuts[1] && g.since >= TURN.shuts[1]) this.harm.play('block', g, 0.8);
      if (g.since < REST) return;
      Object.assign(g, { since: -1, clock: 0, next: (g.next + 1) % 3 });
    }
    const was = g.clock;
    g.clock += dt;
    // The valve, then the charge as it burns up.
    for (const [at, sound, power] of [[LOAD * TURN.sinks[0], 'block', 0.7], [LOAD * TURN.lit, 'roll', 1.6]] as const) if (was < at && g.clock >= at) this.harm.play(sound, g, power);
    if (g.left <= 0 && g.clock >= TANKS.filled[1]) g.left = TANKS.charges;
    if (g.clock > LOAD - 1.4) g.target = this.choose(show, g);
    const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
    const want = g.clock > LOAD - 1.4 ? Math.max(-0.65, Math.min(0.65, Math.atan2(Math.sin(to), Math.cos(to)))) : g.aim;
    g.aim += (want - g.aim) * Math.min(1, dt * 3);
    if (g.clock >= LOAD) this.shoot(g);
  }

  /** Where the crowd will be thickest when the rain comes down; a heavy shell counts for three. */
  private choose(show: Show, from: Post): { x: number; y: number } {
    const fx = Math.cos(from.angle);
    const fy = Math.sin(from.angle);
    const all = this.soon(show, COURSE.flight + 1.5);
    let best = { x: from.x + fx * 9, y: from.y + fy * 9 };
    let most = 0;
    for (let ahead = 5.6; ahead <= 11; ahead += 0.6) for (let side = -4; side <= 4; side += 0.8) {
      const x = from.x + fx * ahead - fy * side;
      const y = from.y + fy * ahead + fx * side;
      let n = -Math.abs(side) * 0.25;
      for (const m of all) n += (m.heavy ? 3 : 1) * Math.exp(-((m.x - x) ** 2 + (m.y - y) ** 2) / 7);
      if (n > most) [most, best] = [n, { x, y }];
    }
    return best;
  }

  /** The air wavers over the burning field, less and less until it has cooled. */
  hotAir(): number {
    return WAVERS * Math.max(0, ...this.grounds.map((f) => smoothstep(0.7, 1.5, f.age) * (1 - smoothstep(5, 8, f.age))));
  }

  private stand(g: Gun): Parameters<typeof pose>[1] {
    return { x: g.x, y: WALL_H, z: g.y, yaw: -g.angle, aim: -g.aim, load: g.since >= 0 ? 0 : Math.min(1, g.clock / LOAD), since: g.since, now: this.now, cools: g.cools, fuel: this.fuel(g), slag: g.slag, dark: this.black };
  }
  /** 0..1, how full its tanks are: a charge less with each throw, as it runs into the crucible. */
  private fuel(g: Gun): number {
    const load = g.since >= 0 ? 0 : g.clock / LOAD;
    if (g.left <= 0) return smoothstep(TANKS.filled[0], TANKS.filled[1], load * LOAD);
    return (g.left - smoothstep(TURN.sinks[0], TURN.sinks[1], load)) / TANKS.charges;
  }

  private shoot(g: Gun): void {
    g.since = 0;
    const angle = g.angle + g.aim;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const from = this.out(g, PLAN.mouth);
    // The field lies where the throat points: seen from above, gun, burst and field stand on one line.
    const ahead = (g.target.x - g.x) * c + (g.target.y - g.y) * s;
    Object.assign(g, { target: { x: g.x + c * ahead, y: g.y + s * ahead } });
    const far = ahead - COURSE.short;
    const to: P3 = [g.x + c * far, GROUND_Y + COURSE.high, g.y + s * far];
    const first = this.now - this.flared > AFTER.seconds;
    if (first) this.flared = this.now;
    this.rounds.push({ gun: g, way: { a: from, b: along3(from, to, 1 / 3, 0.38), c: along3(from, to, 2 / 3, 0.74), d: to, seconds: COURSE.flight, ease: 0.94 }, age: 0, angle, seed: this.seeds++, first });
    this.harm.play('throw', g);
    g.bright = first ? this.flare() : AFTER.bright;
    this.stage.jolt.hit(THROW.jolt, -c, -s);
    Object.assign(g, { cools: 0, left: g.left - 1, slag: Math.min(PLAN.crusts, g.slag + 1) });
    // What the gas tears off the iron as it goes.
    for (let i = 0; i < THROW.sparks; i++) {
      this.thrown++;
      const a = angle + (this.scatter(1) + this.scatter(2) - 1) * 0.5;
      const v = 4 + 8 * this.scatter(3);
      this.embers.add(this.now, from[0], from[1], from[2], Math.cos(a) * v, 1 + 4 * this.scatter(4), Math.sin(a) * v, 0.12 + 0.25 * this.scatter(5), 0.9, 0.007 + 0.007 * this.scatter(6), 0.5);
    }
  }

  /** How bright a large flash may be now: all weapons share one budget. */
  private flare(): number {
    return this.stage.flash() === 'new' ? 1 : 0.35;
  }

  /** The lump comes apart. */
  private open(r: Round, show: Show): void {
    const [bx, by, bz] = r.way.d;
    this.bursts.push({ x: bx, y: by, z: bz, age: 0, bright: r.first ? this.flare() : AFTER.bright, angle: r.angle, seed: r.seed });
    this.harm.play('crack', { x: bx, y: bz });
    const c = Math.cos(r.angle);
    const s = Math.sin(r.angle);
    const at = { x: bx + c * COURSE.short, y: bz + s * COURSE.short };
    // The middle of the rain once it is fanned out: from here on wind and weight have it.
    const sky = { x: at.x - c * COURSE.fan.short - Math.cos(WIND.angle) * COURSE.fan.upwind, y: at.y - s * COURSE.fan.short - Math.sin(WIND.angle) * COURSE.fan.upwind };
    // Splinters of light along its seams, over before the eye could follow one of them back.
    for (let i = 0; i < 16; i++) {
      const a = r.angle + (this.chance() < 0.7 ? 0 : Math.PI) + (this.chance() + this.chance() - 1) * 1.7;
      const v = 3 + 10 * this.chance() ** 2;
      const off = (this.chance() - 0.5) * 1.8;
      this.embers.add(this.now + 0.04 * this.chance(), bx + c * off, by, bz + s * off, Math.cos(a) * v, (this.chance() - 0.45) * 7, Math.sin(a) * v, 0.05 + 0.08 * this.chance(), 0.7 + 0.3 * this.chance(), 0.006 + 0.014 * this.chance() ** 2, 0);
    }
    // It never opens evenly: the lumps are thrown out in a few sheaves, with empty sky between them.
    const first = this.chance() * TAU;
    const sheaves = [0, 0.75, 2.2, 4.1].map((a) => first + a + 0.3 * this.chance());
    const map = this.melts.open(at.x, at.y);
    const slant = Math.atan2(at.y - sky.y, at.x - sky.x);
    const ground: Ground = { ...at, slant, age: 0, ease: 1, seed: Math.floor(at.x * 97 + at.y * 13) };
    this.grounds.push(ground);
    const rain = this.share(r, show, at, slant);
    const away = (o: Aim): number => Math.hypot(o.x - at.x, o.y - at.y);
    const great = rain.filter((o) => o.bulk > 1).sort((p, q) => away(p) - away(q));
    for (const to of rain) {
      const kind = to.bulk > 1 ? FALLS.great : to.bulk < 0.6 ? FALLS.small : FALLS.middle;
      const [x, y] = this.clear(r.gun, to.x, to.y, CLEAR.lands);
      // The great ones strike one by one, evenly enough to be felt as a drumming.
      const outer = to.bulk > 1 ? great.indexOf(to) / Math.max(1, great.length - 1) : Math.min(1, away(to) / COURSE.spread[0]);
      const lands = kind.first + kind.out * outer + kind.by * this.chance();
      // The great ones tear loose one after another, some of them late: at no moment do they stand in a ring about the burst.
      const free = to.bulk > 1 ? 0.02 + 0.42 * lands * this.chance() : 0.02 + COURSE.free * this.chance();
      const falls = lands - free;
      const high = by + (this.chance() - 0.5) * (to.bulk > 1 ? 1.6 : 0.4);
      const e = (1 - Math.exp(-LUMP.drag * falls)) / LUMP.drag;
      const vy = (GROUND_Y + (to.on ? 0.5 : 0.05) - high + (LUMP.g / LUMP.drag) * (falls - e)) / e;
      // The burst flings each nearly over its place; from there all of them come down on one slant, the way of the shot.
      const lean = kind.lean[0] + kind.lean[1] * this.chance();
      const [fx, fz] = this.clear(r.gun, x - c * lean, y - s * lean, CLEAR.starts);
      const even = Math.atan2(fz - bz, fx - bx);
      const off = sheaves.map((a) => Math.atan2(Math.sin(a - even), Math.cos(a - even))).reduce((p, q) => (Math.abs(q) < Math.abs(p) ? q : p));
      const flies = even + off * (to.bulk > 1 ? 0.62 : 0.45);
      // It is first seen where it leaves the edge of the burning scraps.
      const edge = Math.min(0.2 + (to.bulk > 1 ? 1.5 : 1.9) * this.chance(), Math.hypot(fx - bx, fz - bz));
      const from: V3 = [bx + Math.cos(flies) * edge + (this.chance() - 0.5) * 0.7, high, bz + Math.sin(flies) * edge + (this.chance() - 0.5) * 0.7];
      const far = Math.max(0, Math.hypot(fx - bx, fz - bz) - edge);
      const aside = [Math.cos(flies) * far, Math.sin(flies) * far] as const;
      const v: V3 = [(x - from[0] - aside[0] * flung(falls) - wind[0] * (falls - e)) / e, vy, (y - from[2] - aside[1] * flung(falls) - wind[1] * (falls - e)) / e];
      const burns = to.stray ? FIELD.dies : this.chance() < 0.14 ? COURSE.last : COURSE.burns[0] + (COURSE.burns[1] - COURSE.burns[0]) * this.chance();
      this.lumps.push({ from, v, aside, age: -free, falls, size: to.size, bulk: to.bulk, seed: this.chance(), burns, at: [0, 0, 0], on: -1, down: false, owed: 0, map, great: to.great, rests: this.chance(), heaved: 9, way: 0, force: 0, runs: [], field: ground, stray: to.stray ?? false, away: 0, leads: false, hits: [x, y] });
    }
  }

  /** Nothing that burns may come down on the base, or cross it. */
  private clear(gun: Post, x: number, y: number, least: number): [number, number] {
    const short = Math.max(0, least + 0.8 * this.chance() - (x - gun.x) * Math.cos(gun.angle) - (y - gun.y) * Math.sin(gun.angle));
    return [x + Math.cos(gun.angle) * short, y + Math.sin(gun.angle) * short];
  }

  /** Which lump goes where. */
  private share(r: Round, show: Show, at: { x: number; y: number }, slant: number): Aim[] {
    const [long, wide] = COURSE.spread;
    const inside = (x: number, y: number): number => {
      const u = (x - at.x) * Math.cos(slant) + (y - at.y) * Math.sin(slant);
      const w = (y - at.y) * Math.cos(slant) - (x - at.x) * Math.sin(slant);
      return Math.hypot(u / long, w / wide);
    };
    const place = (far: number): { x: number; y: number } => {
      const a = this.chance() * TAU;
      const u = Math.cos(a) * far * long;
      const w = Math.sin(a) * far * wide;
      return { x: at.x + Math.cos(slant) * u - Math.sin(slant) * w, y: at.y + Math.sin(slant) * u + Math.cos(slant) * w };
    };
    const near = (o: { x: number; y: number }) => (p: { x: number; y: number }): number => Math.sqrt((p.x - o.x) ** 2 + (p.y - o.y) ** 2);
    const under = this.soon(show, 0.7).filter((m) => inside(m.x, m.y) < 1.05 && (m.x - r.gun.x) * Math.cos(r.gun.angle) + (m.y - r.gun.y) * Math.sin(r.gun.angle) > CLEAR.lands);
    const free = new Set(under);
    const take = (from: Walker[]): Walker | undefined => {
      const heavy = from.filter((m) => m.heavy);
      const list = heavy.length > 0 ? heavy : from;
      const m = list[Math.floor(this.chance() * list.length)];
      if (m) free.delete(m);
      return m;
    };
    // As far as possible from all the others: no gap stays open.
    const even = (tries = 14): { x: number; y: number } => {
      let best = place(Math.sqrt(this.chance()));
      let most = -1;
      for (let k = 0; k < tries; k++) {
        const p = place(0.98 * Math.sqrt(this.chance()));
        // A gap at the rim is open to one side and counts a little more. What would be moved out of the way of the base closes no gap.
        if ((p.x - r.gun.x) * Math.cos(r.gun.angle) + (p.y - r.gun.y) * Math.sin(r.gun.angle) < CLEAR.lands + 0.3) continue;
        // Asked thousands of times in the one picture of the burst: no lists, and no further than it can still win.
        const rim = 1 + 0.25 * smoothstep(0.7, 0.95, inside(p.x, p.y));
        let gap = Infinity;
        for (let i = 0; i < aims.length && gap * rim > most; i++) {
          const o = aims[i] as Aim;
          gap = Math.min(gap, Math.sqrt((o.x - p.x) ** 2 + (o.y - p.y) ** 2) - 0.25 * o.size);
        }
        const n = gap * rim;
        if (n > most) [most, best] = [n, p];
      }
      return best;
    };
    const size = ([least, more]: readonly [number, number]): number => least + more * this.chance();
    const aims: Aim[] = [];
    const hearts: { x: number; y: number }[] = [];
    for (let i = 0; i < FIELD.heaps; i++) {
      // Beside those who stand closest together, but never two heaps in one place.
      let best = place(0.3 + 0.6 * this.chance());
      let most = -1;
      // Some of them by chance, in the middle: the rain is one field, not two bunches.
      if (i < FIELD.loose) for (let k = 0; k < 12 && (k === 0 || hearts.some((h) => near(h)(best) < FIELD.apart * 1.3)); k++) best = place(0.65 * Math.sqrt(this.chance()));
      else for (const m of [...under, ...Array.from({ length: 6 }, () => place(Math.sqrt(this.chance())))]) {
        if (hearts.some((h) => near(h)(m) < FIELD.apart)) continue;
        let n = 0;
        for (const o of under) if ((o.x - m.x) ** 2 + (o.y - m.y) ** 2 < 1.44) n += o.heavy ? 3 : 1;
        n += 4 * this.chance();
        if (n > most) [most, best] = [n, m];
      }
      const heart = { x: best.x + (this.chance() - 0.5) * 0.5, y: best.y + (this.chance() - 0.5) * 0.5 };
      hearts.push(heart);
      for (let k = 0; k < FIELD.each; k++) {
        const on = k === 0 ? take([...free].filter((m) => near(heart)(m) < 1.3)) : undefined;
        const a = this.chance() * TAU;
        const off = 0.16 + 0.3 * this.chance();
        aims.push({ x: on?.x ?? heart.x + Math.cos(a) * off, y: on?.y ?? heart.y + Math.sin(a) * off, size: size(FIELD.heap), bulk: k === 1 ? BULK.great : BULK.small, great: !on, on });
      }
    }
    for (const [part, hit, sizes] of [[FIELD.middle, FIELD.hit, FIELD.size], [FIELD.small, FIELD.struck, FIELD.bit]] as const) for (let i = 0, many = Math.round(part * (this.stage.quality === 'light' ? FIELD.light : 1)); i < many; i++) {
      const fills = sizes === FIELD.bit && i >= many - FIELD.fills;
      const on = i < hit ? take([...free]) : undefined;
      let { x, y } = on ?? even(fills ? 90 : 14);
      const out = inside(x, y);
      if (!on && !fills && out > FIELD.outer) {
        const k = 1 + FIELD.ragged * (2 * this.chance() - 1);
        [x, y] = [at.x + (x - at.x) * k, at.y + (y - at.y) * k];
      }
      aims.push({ x: x + (this.chance() - 0.5) * 0.3, y: y + (this.chance() - 0.5) * 0.3, size: size(sizes), bulk: sizes === FIELD.size ? BULK.middle : BULK.small, great: false, on });
    }
    for (let i = 0; i < FIELD.strays; i++) {
      const a = i === 0 ? this.chance() * TAU : WIND.angle + (this.chance() + this.chance() - 1) * 1.2;
      const rim = 1 / inside(at.x + Math.cos(a), at.y + Math.sin(a));
      const far = rim + FIELD.off[0] + FIELD.off[1] * this.chance();
      aims.push({ x: at.x + Math.cos(a) * far, y: at.y + Math.sin(a) * far, size: FIELD.stray, bulk: BULK.small, great: false, on: undefined, stray: true });
    }
    return aims;
  }

  /** Where it is `t` seconds after it came free. */
  private way(out: V3, l: Lump, t: number): V3 {
    fallen(out, l.from, l.v, wind, LUMP, Math.max(0, t));
    const k = flung(Math.max(0, t));
    out[0] += l.aside[0] * k;
    out[2] += l.aside[1] * k;
    return out;
  }

  private burn(l: Lump, dt: number, show: Show): void {
    l.age += dt;
    if (l.age <= 0) return;
    const { size, field: { ease } } = l;
    if (!l.down) {
      const [x, , z] = this.way(this.spot, l, Math.min(l.age, l.falls));
      if (l.age < l.falls) {
        // Drops tear off and follow it down, like beads on a string; on the ground each ends in a few short sparks.
        const e = Math.exp(-LUMP.drag * l.age);
        const down = l.v[1] - (LUMP.g / LUMP.drag + l.v[1]) * (1 - e);
        // The burst throws the lump, not what it loses: its drops stay behind and fall.
        const rush = 0.2 * (1 - flung(l.age)) * FLUNG;
        for (l.owed += dt * (14 + 26 * l.bulk) * ease * smoothstep(0.02, 0.3, l.age) * this.heat(l); l.owed >= 1; l.owed--) {
          const back = this.chance() * dt;
          const k = 0.97 - 0.3 * this.chance() ** 1.5;
          const off = 0.1 + 0.8 * this.chance() ** 3;
          const [px, py, pz] = this.way(this.tip, l, l.age - back);
          const vx = (l.v[0] * e + wind[0] * (1 - e) + l.aside[0] * rush) * k + (this.chance() - 0.5) * off;
          const vy = down * k + (this.chance() - 0.4) * off;
          const vz = (l.v[2] * e + wind[1] * (1 - e) + l.aside[1] * rush) * k + (this.chance() - 0.5) * off;
          const life = Math.min(landing(py, vy, BEAD, GROUND_Y + 0.03), 0.35 + 1.5 * this.chance());
          this.beads.add(this.now - back, px, py, pz, vx, vy, vz, life, 0.75 + 0.25 * this.chance(), 0.015 + 0.024 * this.chance() ** 2, -0.3);
          const [gx, gy, gz] = fallen(this.tip, [px, py, pz], [vx, vy, vz], wind, BEAD, life);
          if (gy < GROUND_Y + 0.1) for (let i = 0; i < 2; i++) {
            const a = this.chance() * TAU;
            const v = 1.2 + 2.6 * this.chance();
            this.embers.add(this.now - back + life, gx, gy + 0.03, gz, Math.cos(a) * v, 1 + 2 * this.chance(), Math.sin(a) * v, 0.1 + 0.18 * this.chance(), 0.8, 0.008, 0);
          }
        }
        // And its smoke joins that of the others, high over the field.
        this.melts.gust(l.map, x, z, 0.5 + 0.35 * size, l.seed + l.age, 0, dt * 2.6 * ease * this.heat(l) * (0.4 + 0.6 * size));
        return;
      }
      this.land(l, x, z, show);
      return;
    }
    const m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    if (l.on >= 0 && !m) {
      // Whom it clung to is gone: it drops where that one stood.
      const w = this.was.get(l.on);
      if (w) Object.assign(l.at, [w.x + l.at[0], GROUND_Y + 0.05, w.y + l.at[2]]);
      l.on = -1;
    }
    const [x, y, z] = this.place(l, show);
    const k = this.heat(l);
    const since = l.age - l.falls;
    if (l.on >= 0 && Math.hypot(x - l.field.x, z - l.field.y) > COURSE.spread[1]) {
      l.away += dt;
      // Out there it loses a drop now and then: it glows where it fell.
      if (k > 0.2 && this.chance() < dt * 1.3) this.melts.pour(l.map, x + (this.chance() - 0.5) * 0.5, z + (this.chance() - 0.5) * 0.5, 0.11 + 0.05 * this.chance(), this.chance(), 0.07, 1.05, 1);
    }
    l.heaved += dt;
    // The ground around it catches: hot within a moment, and kept hot while it burns.
    const light = this.stage.quality === 'light';
    const reach = (l.bulk > 1 ? BAKE.great : l.bulk < 0.6 ? BAKE.small : BAKE.middle) * (light ? BAKE.light : 1);
    if (!l.stray) {
      // whatever lies under it is old when the iron is gone
      if (since < BURIES) this.stage.soil.burns(l.hits[0], l.hits[1], reach + BAKE.chars, dt / BURIES);
      if (since < BAKE.runs) this.melts.gust(l.map, l.hits[0], l.hits[1], reach + BAKE.chars, l.seed + 23, 0, 0, 0, (0.55 * dt) / BAKE.runs);
      if (since < BAKE.runs) this.melts.gust(l.map, l.on < 0 ? x : l.hits[0], l.on < 0 ? z : l.hits[1], reach * (0.55 + (0.45 * since) / BAKE.runs), l.seed + 11, 0, 0, (BAKE.heat * dt) / BAKE.runs);
      else if (k > 0.2) this.melts.gust(l.map, l.hits[0], l.hits[1], reach * 0.8, l.seed + 11, 0, 0, dt * 0.07 * k);
    }
    if ((l.rests -= dt) <= 0 && k > 0.5) this.heave(l, l.great ? 0.45 : 0.35 + 0.3 * size);
    // The iron runs out of it; fire holds what lies under it hot.
    if (l.on < 0) {
      if (!l.stray && l.runs.length === 0 && since > 0.12 && since < 0.2) this.part(l);
      this.run(l, k, dt);
      this.melts.pour(l.map, x, z, POUR.radius * (0.55 + 0.6 * size), l.seed, dt * POUR.flows * (l.bulk > 1 ? 1.7 : 1) * size * k * (1 - 0.85 * smoothstep(0.6, 2, since)), 1.04, 0);
      this.melts.pour(l.map, x, z, 0.2 + 0.42 * size, l.seed + 3, 0, 0, dt * 7 * k * (0.75 + 0.5 * Math.exp(-l.heaved * 5) * l.force));
    } else if (k > 0.3) this.melts.pour(l.map, x + (this.chance() - 0.5) * 0.5, z + (this.chance() - 0.5) * 0.5, 0.09, this.chance(), POUR.drips * size * (this.chance() < dt * 7 ? 1 : 0), 1, 0);
    // It simmers low, and now and then throws up a fan of long sparks.
    for (l.owed += dt * 16 * ease * size * k; l.owed >= 1; l.owed--) this.spit(x, y, z, 0.75, dt);
    if (k < 0.5 && since < l.burns + 2.4 && this.chance() < dt * 2.2 * ease * size) for (let i = 0; i < 3; i++) this.spit(x, y, z, 0.6, dt);
    if (l.heaved < HEAVE.lasts) {
      const fresh = 1 - l.heaved / HEAVE.lasts;
      const n = (HEAVE.sparks[1] + HEAVE.sparks[0] * (l.great ? size : 0.5 * size) * l.force) * 2.2 * fresh * (dt / HEAVE.lasts);
      for (let i = Math.floor(n * ease * (light ? 0.45 : 1) + this.chance()); i > 0; i--) {
        // To one side more than to the others: it is never a flower.
        const a = l.way + (this.chance() + this.chance() - 1) * (this.chance() < 0.75 ? 1 : 3);
        const up = 0.3 + 0.95 * this.chance();
        const v = (HEAVE.speed[0] + HEAVE.speed[1] * this.chance() ** 1.3) * (0.62 + 0.42 * l.force);
        const life = 0.35 + 0.65 * this.chance();
        const [vx, vy, vz] = [Math.cos(a) * Math.cos(up) * v, Math.sin(up) * v * 1.1, Math.sin(a) * Math.cos(up) * v];
        this.embers.add(this.now - this.chance() * dt, x, y + 0.08, z, vx, vy, vz, life, 0.85 + 0.15 * this.chance(), 0.008 + 0.012 * this.chance() ** 3, 2 + 0.6 * this.chance());
      }
      this.melts.gust(l.map, x + Math.cos(l.way) * 0.3 * l.heaved, z + Math.sin(l.way) * 0.3 * l.heaved, 0.42 + 0.5 * size, l.seed + l.heaved, dt * 7 * ease * fresh * l.force * size, 0);
    }
  }

  /** Its iron finds ways out: most of them toward a neighbour, so that the runs meet. */
  private part(l: Lump): void {
    const [x, , z] = l.at;
    const near = this.lumps.filter((o) => o !== l && !o.stray && o.map === l.map && o.down && o.on < 0).map((o) => ({ far: Math.hypot(o.at[0] - x, o.at[2] - z), way: Math.atan2(o.at[2] - z, o.at[0] - x) })).filter((o) => o.far > 0.8 && o.far < 3.4).sort((p, q) => p.far - q.far);
    const many = l.great ? RUN.great : l.bulk < 0.6 ? 1 : this.chance() < 0.5 ? 2 : 1;
    const [least, more] = l.great ? RUN.long : RUN.short;
    // Two or three of the great ones find the way toward the wall, past the feet of those who press there.
    const home = this.guns.map((g) => ({ g, far: Math.hypot(g.x - x, g.y - z) })).sort((p, q) => p.far - q.far)[0];
    if (home && l.great && this.lumps.filter((o) => o.map === l.map && o.leads).length < 3 && home.far < 8) {
      l.leads = true;
      l.runs.push({ x, y: z, head: Math.atan2(home.g.y - z, home.g.x - x) + (this.chance() - 0.5) * 0.7, bend: 0, long: Math.min(home.far - 2.2, 2.6 + 1.2 * this.chance()), gone: 0, after: 0.05, past: [] });
    }
    for (let i = 0; i < many; i++) {
      const to = this.chance() < 0.65 ? near[Math.floor(this.chance() * Math.min(4, near.length))] : undefined;
      const head = (to?.way ?? this.chance() * TAU) + (this.chance() - 0.5) * 0.9;
      l.runs.push({ x, y: z, head, bend: 0, long: least + more * this.chance(), gone: 0, after: 0.1 + 0.7 * this.chance(), past: [] });
    }
  }
  private run(l: Lump, k: number, dt: number): void {
    for (const r of l.runs) {
      if ((r.after -= dt) > 0) continue;
      const u = r.gone / r.long;
      if (u < 1) {
        // Now and then it parts in two: what runs meets what others sent, and all of it becomes one net.
        if (u > 0.2 && u < 0.7 && l.runs.length < (l.great ? RUN.parts : 3) && this.chance() < dt * 2.4) l.runs.push({ x: r.x, y: r.y, head: r.head + (this.chance() < 0.5 ? -1 : 1) * (0.7 + 0.6 * this.chance()), bend: 0, long: 0.4 + (r.long - r.gone) * 0.9, gone: 0, after: 0, past: [] });
        // It feels its way: quick at first, slower as it cools, never straight.
        const step = RUN.speed * (0.12 + 0.88 * (1 - u) ** 1.2) * dt;
        r.bend += ((this.chance() - 0.5) * 2 * RUN.swerve - r.bend) * Math.min(1, dt * 9);
        r.head += r.bend * step;
        r.x += Math.cos(r.head) * step;
        r.y += Math.sin(r.head) * step;
        r.gone += step;
        const wide = RUN.wide * (l.bulk > 1 ? 1.5 : 0.85) * (1.25 - 0.6 * u) * (0.75 + 0.5 * this.chance());
        this.melts.pour(l.map, r.x, r.y, wide, this.chance(), ((RUN.thick * step) / wide) * (0.8 + 0.6 * this.chance()), 1.04 - 0.3 * u, 0);
        const last = r.past[r.past.length - 1];
        if (!last || Math.hypot(last[0] - r.x, last[1] - r.y) > RUN.each) r.past.push([r.x, r.y, u]);
      }
      // What feeds it from the heap keeps it hot, less and less the further out.
      const turn = Math.floor(this.now * 30) % 2;
      for (const [i, [x, y, far]] of r.past.entries()) if (i % 2 === turn) this.melts.pour(l.map, x, y, 0.2, far, dt * 0.04 * k, dt * 0.04 * k, dt * 9 * k * (1 - far) ** 0.8);
    }
  }

  /** One spark off a lump that lies and boils. */
  private spit(x: number, y: number, z: number, force: number, dt: number, onX = 0, onZ = 0): void {
    const a = this.chance() * TAU;
    const up = 0.25 + 1.15 * this.chance();
    const v = (2.2 + 7.2 * this.chance() ** 1.6) * force;
    this.embers.add(this.now - this.chance() * dt, x, y + 0.06, z, Math.cos(a) * Math.cos(up) * v + wind[0] * 0.4 + onX, Math.sin(up) * v * 1.15, Math.sin(a) * Math.cos(up) * v + wind[1] * 0.4 + onZ, 0.2 + 0.8 * this.chance() ** 1.6, 0.72 + 0.28 * this.chance(), 0.005 + 0.011 * this.chance() ** 3, 0.98 * this.chance());
  }

  private land(l: Lump, x: number, z: number, show: Show): void {
    l.down = true;
    l.owed = 0;
    l.hits = [x, z];
    let near = 0.66;
    if (!l.stray) for (const [id, m] of show.monsters) {
      const d = Math.hypot(m.x - x, m.y - z) / (m.def === 'shelled' ? 1.45 : 1);
      if (d < near) [near, l.on] = [d, id];
    }
    let m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    if (m && m.def !== 'shelled') {
      // A small one goes down at once, under the lump.
      this.stage.spared.add(l.on);
      this.harm.strike([{ id: l.on, angle: Math.atan2(l.v[2], l.v[0]), thrown: 0, heat: 0.1 }]);
      l.on = -1;
      m = undefined;
    }
    if (m) {
      const k = Math.min(1, 0.24 / Math.max(0.01, Math.hypot(x - m.x, z - m.y)));
      l.at = [(x - m.x) * k, GROUND_Y + (m.def === 'shelled' ? 0.62 : 0.46), (z - m.y) * k];
    } else l.at = [x, GROUND_Y + 0.05, z];
    const [px, py, pz] = this.place(l, show);
    if (l.on < 0) this.melts.pour(l.map, px, pz, POUR.radius * (0.6 + 0.7 * l.size), l.seed + 7, POUR.lands * (l.bulk > 1 ? 1.8 : 1) * (0.4 + 0.6 * l.size), 1.05, 1);
    this.melts.gust(l.map, px, pz, 0.4 + 0.3 * l.size, l.seed, 0.5 * l.size * l.field.ease, 0);
    // Fine splashes of iron around it, further on the way it came: they lie between the lumps and set first.
    const flew = Math.atan2(l.v[2], l.v[0]);
    for (let i = l.bulk > 1 ? SPLASH.great : l.bulk < 0.6 ? SPLASH.small : SPLASH.middle; i > 0; i--) {
      const a = this.chance() * TAU;
      const far = (SPLASH.far[0] + SPLASH.far[1] * this.chance()) * (1 + 0.35 * Math.cos(a - flew));
      this.melts.pour(l.map, x + Math.cos(a) * far, z + Math.sin(a) * far, 0.05 + 0.1 * this.chance() ** 2, this.chance(), 0.03 + 0.05 * this.chance(), 1.05, 0.6);
    }
    const n = Math.round((l.bulk > 1 ? 24 : 12) * l.size * l.field.ease);
    // It splashes on, the way it came.
    for (let i = 0; i < n; i++) this.spit(px, py, pz, 0.7 + 0.8 * this.chance(), 0.16, l.v[0] * 0.75, l.v[2] * 0.75);
    if (l.bulk > 1) {
      const way = Math.atan2(l.v[2], l.v[0]);
      this.blows.push({ x: px, z: pz, age: 0, seed: this.seeds++, way });
      const many = (this.stage.quality === 'light' ? 0.5 : 1) * l.field.ease;
      for (let i = 0; i < BLOW.sparks * many; i++) this.spit(px, py, pz, 1.1 + 0.9 * this.chance(), 0.03, l.v[0] * 0.6, l.v[2] * 0.6);
      // The iron itself splashes: heavy drops, low and wide, more of them on the way it came.
      for (let i = 0; i < BLOW.drops * many; i++) {
        const a = way + (this.chance() + this.chance() - 1) * Math.PI;
        const v = 2.5 + 4.5 * this.chance();
        const vy = 1.2 + 2.4 * this.chance();
        this.beads.add(this.now, px, py + 0.05, pz, Math.cos(a) * v, vy, Math.sin(a) * v, landing(py + 0.05, vy, BEAD, GROUND_Y + 0.03), 1, 0.022 + 0.03 * this.chance(), -0.3);
      }
    }
    this.harm.play('hiss', { x: px, y: pz }, 0.35 + 0.4 * l.size);
  }

  private place(l: Lump, show: Show): V3 {
    if (!l.down) return this.way([0, 0, 0], l, l.age);
    const m = l.on >= 0 ? show.monsters.get(l.on) : undefined;
    return m ? [m.x + l.at[0], l.at[1], m.y + l.at[2]] : [l.at[0], l.at[1], l.at[2]];
  }

  /** 0-1: how fiercely it burns. It ends as iron that cools. */
  private heat(l: Lump): number {
    if (l.age < l.falls) return smoothstep(0, 0.05, l.age - catches(l.seed));
    const u = (l.age - l.falls) / l.burns;
    return 1 - smoothstep(0.78, 1.1, u);
  }

  private warm(dt: number, show: Show): void {
    const give = new Map<number, number>();
    const pools: Lump[] = [];
    for (const l of this.lumps) if (l.down) {
      if (l.on >= 0) give.set(l.on, (give.get(l.on) ?? 0) + WARMS.clings * this.heat(l) * (0.6 + 0.5 * l.size));
      else if (this.heat(l) > 0.3 && !l.stray) pools.push(l);
    }
    for (const [id, m] of show.monsters) for (const l of pools) if (Math.hypot(m.x - l.at[0], m.y - l.at[2]) < 0.45 + 0.55 * l.size) give.set(id, Math.max(give.get(id) ?? 0, WARMS.ground * this.heat(l)));
    // The whole field is hot: whoever stands in it is heated, less than those who were hit.
    for (const f of this.grounds) if (f.age > 0.6) for (const [id, m] of show.monsters) {
      const u = (m.x - f.x) * Math.cos(f.slant) + (m.y - f.y) * Math.sin(f.slant);
      const w = (m.y - f.y) * Math.cos(f.slant) - (m.x - f.x) * Math.sin(f.slant);
      if (Math.hypot(u / COURSE.spread[0], w / COURSE.spread[1]) < 1) give.set(id, Math.max(give.get(id) ?? 0, WARMS.field * (1 - smoothstep(5, 8, f.age))));
    }
    for (const [id, k] of give) this.hot.set(id, Math.min(show.monsters.get(id)?.def === 'shelled' ? WARMS.most : WARMS.light, (this.hot.get(id) ?? 0) + k * dt));
    for (const [id, t] of this.hot) {
      const left = give.has(id) ? t : t - WARMS.cools * dt;
      if (left <= 0 || !show.monsters.has(id)) this.hot.delete(id);
      else {
        this.hot.set(id, left);
        this.stage.spared.add(id);
        this.harm.warm(id, left);
      }
    }
  }

  // ---- the picture

  /** Each boils in its own time: never all of them at once. */
  private beat(l: Lump, calm: boolean): number {
    const t = this.now * 5.5 + l.seed * 100;
    const n = hash2(Math.floor(t), Math.floor(l.seed * 1e6), 5) * (1 - (t % 1)) + hash2(Math.floor(t) + 1, Math.floor(l.seed * 1e6), 5) * (t % 1);
    return 1 + (n - 0.5) * (calm ? 0.1 : 0.34);
  }

  light(rig: LightRig, calm: boolean): void {
    // It hardly pushes: a burst high over the ground, and it is short.
    for (const b of this.bursts) air.burst(rig.owner, b.x, b.z, BURST.shoves * (1 - Math.exp(-b.age / 0.09)), b.age, { h: b.y, back: [0.5, 3.5], front: 0.5 });
    const dim = calm ? 0.6 : 1;
    // One light for each gun: what leaks from the crucible, then the iron in the open throat, then the lip as it cools.
    for (const [i, g] of this.guns.entries()) {
      const lit = g.since >= 0 ? 0 : burning(g.clock / LOAD);
      const open = this.opened(g);
      if (open > 0) {
        const [x, y, z] = this.out(g, PLAN.mouth);
        rig.flash(x, y + 0.55, z, 5, HOT, 15 * open * g.bright * dim, 810 + i);
      } else if (lit > 0) {
        const [x, y, z] = this.on(g, PLAN.lid);
        rig.flash(x, y + 0.5, z, 2.8, PALE, 3 * lit ** 1.6 * (calm ? 0.7 : 0.82 + 0.18 * Math.sin(this.now * 17 + i) * Math.sin(this.now * 6.1)), 810 + i);
      } else if (g.cools < 7) {
        const [x, y, z] = this.out(g, [PLAN.lip[0] + 0.3, PLAN.lip[1], 0]);
        const [cr, cg, cb] = iron(0.94 * Math.exp(-g.cools / 5.4));
        this.shade.setRGB(cr / 3.35, cg / 3.35, cb / 3.35);
        rig.flash(x, y, z, 1.6, this.shade, 1.1 * dim, 810 + i);
      }
    }
    // The crack: one hard light over the field that only falls, until the rain itself is bright enough.
    for (const [i, b] of this.bursts.entries()) if (b.age < 0.8) rig.flash(b.x, b.y, b.z, 17, HOT, (230 * (1 - smoothstep(0.04, BURST.flash, b.age)) + 34 * Math.exp(-b.age * 5)) * b.bright * dim, 820 + i);
    for (const [i, r] of this.rounds.entries()) {
      const [x, y, z] = along(r.way, r.age, this.spot);
      rig.flash(x, y, z, 5, PALE, 7 * dim, 825 + i);
    }
    // Smoke and bodies are lit by a few lamps, each for its neighbourhood; the ground by the iron itself (melt.ts).
    const groups = new Map<string, { x: number; y: number; z: number; k: number }>();
    for (const l of this.lumps) {
      if (l.age <= 0) continue;
      const k = this.heat(l) * l.size;
      if (k < 0.05) continue;
      const [x, y, z] = l.down && l.on >= 0 ? this.lies(l) : this.at(l);
      const key = l.down ? `${Math.round(x / 3.2)}:${Math.round(z / 3.2)}` : 'rain';
      const g = groups.get(key) ?? { x: 0, y: 0, z: 0, k: 0 };
      g.x += x * k;
      g.y += y * k;
      g.z += z * k;
      g.k += k;
      groups.set(key, g);
    }
    let i = 0;
    for (const [key, g] of [...groups].sort((p, q) => q[1].k - p[1].k).slice(0, 8)) {
      const high = Math.max(0.9, g.y / g.k + 0.7);
      rig.flash(g.x / g.k, high, g.z / g.k, key === 'rain' ? 10 : 4.6, PALE, (key === 'rain' ? 0.08 : 0.1) * Math.min(g.k, 9) ** 0.8 * dim, 830 + i++);
    }
  }

  /** Where it is while it falls or lies on the ground. */
  private at(l: Lump): V3 {
    return l.down ? l.at : this.way([0, 0, 0], l, l.age);
  }
  /** On whom it clings, as last seen. */
  private lies(l: Lump): V3 {
    const w = this.was.get(l.on);
    return w ? [w.x + l.at[0], l.at[1], w.y + l.at[2]] : l.at;
  }

  draw(s: Strokes, { calm, rig, sun }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const { models, soaks, veils } = this;
    this.black = 1 - Math.min(1, sun);
    models.begin();
    for (const g of this.guns) pose(models, this.stand(g));
    s.from(false);
    for (const r of this.rounds) {
      const [x, y, z] = along(r.way, r.age, this.spot);
      // It points the way it flies, and does not tumble.
      const [ax, ay, az] = along(r.way, Math.max(0, r.age - 0.03), [0, 0, 0]);
      const [bx, by, bz] = along(r.way, Math.max(0, r.age - 0.03) + 0.03, this.tip);
      const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
      const long = Math.hypot(dx, dy, dz) || 1;
      // It stretches and draws together again; a skin sets on it in patches, until the gas in it tears it open.
      const u = r.age / r.way.seconds;
      const drawn = 1.35 + 0.3 * Math.sin(r.age * 41 + r.seed) + 0.45 * smoothstep(0.75, 1, u);
      const wide = FLIES.size * (1 + 0.25 * smoothstep(0.8, 1, u));
      poseLump(models, { x, y, z, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale: wide, heat: 1 - 0.14 * u, long: drawn, spin: r.age * 30 + r.seed });
      // The heat about it, and a short ragged tail that it loses.
      const tail = (k: number): V3 => [x - (dx / long) * k, y - (dy / long) * k, z - (dz / long) * k];
      const flown = Math.hypot(x - r.way.a[0], y - r.way.a[1], z - r.way.a[2]);
      const reach = Math.min(0.85 + 0.2 * Math.sin(r.age * 57 + r.seed), flown);
      const k = calm ? 0.55 : 1;
      s.streak(...tail(0.75), ...tail(-0.75), 0, 0.4 * k, 0.24 * k, 0.08 * k, SHAPE.disc);
      if (reach > 0.2) s.streak(...tail(reach), ...tail(0.05), 0.22, 1.5 * k, 0.72 * k, 0.2 * k);
    }
    this.muzzle(s, calm);
    for (const r of [...this.rounds, ...this.threads]) this.haze(s, r);
    for (const b of this.bursts) this.crack(s, b, calm);
    models.end();

    soaks.begin();
    veils.begin();
    this.roots?.begin();
    for (const b of this.bursts) this.tears(b, calm);
    for (const f of this.grounds) this.drawn(f);
    for (const b of this.blows) this.dust(s, b, sun);
    for (const l of this.lumps) this.lump(s, l, calm, sun);
    this.wade();
    veils.end();
    this.embers.show(this.now);
    this.beads.show(this.now);
    let any = this.melts.light();
    any = this.crusts.draw() || any;
    any = soaks.end() || any;
    any = (this.roots?.end() ?? false) || any;
    any = this.vent(calm, sun) || any;
    any = this.puffs(rig, calm) || any;
    any = this.presses() || any;
    this.wide = any;
  }

  /** The heat pulls the air in: dust runs low over the ground from outside the rim toward the middle, for a moment, and is gone. */
  private drawn(f: Ground): void {
    for (let i = 0; i < DRAWN.many; i++) {
      const h = (k: number): number => hash2(i, f.seed, k);
      const since = f.age - DRAWN.from - DRAWN.over * h(111);
      const u = since / DRAWN.lasts;
      if (u <= 0 || u >= 1) continue;
      const a = ((i + h(112)) / DRAWN.many) * TAU;
      const far = 1 + (0.32 + 0.12 * h(113)) * (1 - u) - 0.35 * u * u;
      const [p, q] = [Math.cos(a) * COURSE.spread[0] * far, Math.sin(a) * COURSE.spread[1] * far];
      const x = f.x + Math.cos(f.slant) * p - Math.sin(f.slant) * q;
      const z = f.y + Math.sin(f.slant) * p + Math.cos(f.slant) * q;
      this.roots?.put({
        x, y: GROUND_Y + 0.05, z, size: 0.65 + 0.5 * h(114), t: h(115) * 40 + since * 1.6, mirrored: h(116) > 0.5,
        turn: Math.atan2(z - f.y, x - f.x) - WIND.angle + (h(117) - 0.5) * 0.5, heat: 0.02, smoke: 1.25 * smoothstep(0, 0.3, u) * (1 - smoothstep(0.55, 1, u)), earth: 0.75,
      });
    }
  }

  /** Whoever walks through the iron glows from the feet up. */
  private wade(): void {
    const stuck = new Set(this.lumps.filter((l) => l.down).map((l) => l.on));
    for (const [id, t] of this.hot) {
      const w = this.was.get(id);
      if (w && !stuck.has(id) && t > 40) this.soaks.put({ x: w.x, y: GROUND_Y + 0.05, z: w.y, far: 0.3 + 0.2 * smoothstep(40, 380, t), heat: 0.2 + 0.32 * smoothstep(40, 380, t), cooled: 0, seed: (id * 0.618) % 1, spot: 0 });
      // Whoever has come out of the field smokes, thin and white.
      if (w && t > 90 && !this.grounds.some((f) => Math.hypot(w.x - f.x, w.y - f.y) < COURSE.spread[1])) this.roots?.put({ x: w.x, y: GROUND_Y + 0.6, z: w.y, size: 0.34, t: this.now * 1.1 + id * 3.7, mirrored: id % 2 === 0, heat: 0, smoke: 0.4 * smoothstep(90, 200, t) });
    }
  }

  /** What hangs in the air behind it: a few torn rags of haze, dim, and gone a moment after the burst. */
  private haze(s: Strokes, r: Round): void {
    const left = 1 - smoothstep(0, 0.2, r.age - r.way.seconds);
    for (let i = 0; i < FLIES.rags; i++) {
      const h = (k: number): number => hash2(i, r.seed, k);
      const born = r.way.seconds * (0.06 + 0.9 * ((i + h(51)) / FLIES.rags));
      const since = r.age - born;
      if (since < 0 || h(52) < 0.3) continue;
      const k = FLIES.haze * h(53) * smoothstep(0, 0.05, since) * (1 - smoothstep(0.1, FLIES.gone, since)) * left;
      if (k < 0.004) continue;
      const [x, y, z] = along(r.way, born, this.spot);
      const wide = 0.16 + 0.3 * h(54) + 0.7 * since;
      const [ax, az] = [(h(55) - 0.5) * 0.3 + wind[0] * since, (h(56) - 0.5) * 0.3 + wind[1] * since];
      s.streak(x + ax - wide, y, z + az, x + ax + wide, y, z + az, 0, k, 0.95 * k, 0.86 * k, SHAPE.disc);
    }
  }

  /** Where a place of the gun (thermite.js) is on the map now. */
  private on(g: Gun, [ahead, up, aside]: Readonly<V3>): V3 {
    const angle = g.angle + g.aim;
    const [c, n] = [Math.cos(angle), Math.sin(angle)];
    return [g.x + c * ahead - n * aside, WALL_H + up, g.y + n * ahead + c * aside];
  }
  /** The same of a place on the throat, which rises when the gun looks far aside. */
  private out(g: Gun, spot: Readonly<V3>): V3 {
    return this.on(g, raised(spot, g.aim));
  }
  /** 0..1, the light of the open throat: all at once, and it falls off as the iron leaves. */
  private opened(g: Gun): number {
    const { opens } = TURN;
    if (g.since < 0) return smoothstep(opens, 1, g.clock / LOAD);
    return g.since > 0.6 ? 0 : Math.exp(-g.since / THROW.flash) * (1 - smoothstep(0.4, 0.6, g.since));
  }

  /** The glare over the open throat. */
  private muzzle(s: Strokes, calm: boolean): void {
    for (const g of this.guns) {
      const k = this.opened(g) * g.bright * (calm ? 0.4 : 1);
      if (k <= 0.01) continue;
      const [ahead, up] = PLAN.mouth;
      const [a, b] = [this.out(g, [ahead, up + 0.1, -0.55]), this.out(g, [ahead, up + 0.1, 0.55])];
      s.streak(...a, ...b, 0, 0.9 * k, 0.62 * k, 0.28 * k, SHAPE.disc);
    }
  }

  /** The short tear in the air at the burst. */
  private presses(): boolean {
    const { rings } = this;
    rings.begin();
    for (const b of this.bursts) if (b.age < BURST.runs) rings.put(b.x, b.y, b.z, 1.2 + (BURST.ring - 1.2) * (b.age / BURST.runs) ** 0.7, BURST.ring * 1.15, hash2(b.seed, 4));
    return rings.end();
  }

  /**
   * It tears open: a body of burning gas, white only in a small core. It does not go out, it comes apart: scraps that
   * drive outward and cool from yellow to orange, holes between them, dark smoke in the holes.
   */
  private crack(s: Strokes, b: Burst, calm: boolean): void {
    if (b.age >= 0.6) return;
    const h = (i: number, k: number): number => hash2(i, b.seed, k);
    const dim = b.bright * (calm ? 0.4 : 1);
    const [c, n] = [Math.cos(b.angle), Math.sin(b.angle)];
    const grown = 0.7 + 0.45 * (1 - Math.exp(-b.age * 30)) + 1.9 * b.age;
    const place = (on: number, off: number): readonly [number, number] => [b.x + c * on - n * off + wind[0] * b.age, b.z + n * on + c * off + wind[1] * b.age];
    for (let i = 0; i < BURST.scraps; i++) {
      const mass = i >= BURST.scraps - 9;
      const on = (h(i, 31) - 0.5) * (mass ? 2.1 : 3.3);
      const off = (h(i, 32) - 0.5) * (mass ? 1.5 : 2.6);
      // The middle opens first.
      const u = b.age / (BURST.tears * (0.3 + 0.35 * Math.min(1, Math.hypot(on, off)) + 0.35 * h(i, 39)));
      if (u >= 1) continue;
      const [x, z] = place(on * grown, off * grown);
      const size = BURST.wide * (mass ? 0.55 + 0.7 * h(i, 33) : 0.3 + 0.7 * h(i, 33) ** 2) * (1 + 0.5 * u - 0.7 * u * u);
      const m = dim * (0.75 + 0.5 * h(i, 38)) * (1 - 0.6 * smoothstep(0.02, 0.12, b.age));
      s.fire(x, b.y - 0.15 * h(i, 34), z, size, (mass ? 3 : 2.3) * m, (mass ? 1.7 : 1) * m * (1 - 0.45 * u), (mass ? 0.55 : 0.24) * m * (1 - 0.7 * u), 1 - u * u, h(i, 36) * TAU + b.age * 4 * (h(i, 37) - 0.5), i + b.seed);
    }
    for (let i = 0; i < 11; i++) {
      const since = b.age - 0.03 - 0.1 * h(i, 61);
      const left = smoothstep(0, 0.06, since) * (1 - smoothstep(0.12, 0.42, since));
      if (left <= 0) continue;
      const [x, z] = place((h(i, 62) - 0.5) * 2 * grown, (h(i, 63) - 0.5) * 1.6 * grown);
      s.smoke(x, b.y + 0.2, z, 0.4 + 0.5 * h(i, 64) + 1.4 * b.age, [0.3, 0.27, 0.24], 1, 0.6 * left * (0.5 + 0.5 * h(i, 65)), h(i, 66) * TAU, i + b.seed, 0.4);
    }
    if (b.age >= BURST.flash) return;
    // The white core: small, and beside the middle.
    const k = (1 - smoothstep(0.035, BURST.flash, b.age)) * dim;
    const [x, z] = place(0.45 * (h(0, 41) - 0.5) + 0.25, 0.7 * (h(0, 42) - 0.5));
    s.streak(x - 0.42, b.y, z, x + 0.42, b.y, z, 0, 5 * k, 4.2 * k, 2.7 * k, SHAPE.disc);
    s.streak(x - 1.3, b.y, z, x + 1.3, b.y, z, 0, 0.9 * k, 0.5 * k, 0.16 * k, SHAPE.disc);
  }

  /** The same scraps, as real burning gas (the bake of the iron's own flame): they stream every which way and leave smoke. */
  private tears(b: Burst, calm: boolean): void {
    if (b.age >= 0.5) return;
    for (let i = 0; i < BURST.flames; i++) {
      const h = (k: number): number => hash2(i, b.seed, k);
      const u = b.age / (0.22 + 0.2 * h(71));
      if (u >= 1) continue;
      const a = (i * 0.382 + 0.16 * h(72)) * TAU;
      const far = (0.15 + 0.6 * h(73)) * (1 + 3.4 * b.age);
      this.roots?.put({
        x: b.x + Math.cos(a) * far + wind[0] * b.age, y: b.y + 0.1, z: b.z + Math.sin(a) * far + wind[1] * b.age, size: (0.6 + 0.6 * h(74)) * (0.8 + 0.5 * u), t: b.age * 1.8 + h(75) * 40, mirrored: h(76) > 0.5,
        turn: a - WIND.angle + (h(77) - 0.5) * 1.6, heat: 1.5 * (1 - u) ** 0.8 * b.bright * (calm ? 0.5 : 1), smoke: 0.42 * smoothstep(0.1, 0.4, u) * (1 - smoothstep(0.6, 1, u)),
      });
    }
  }

  /** Earth that a great lump kicks up: low, brown, torn, further on the way it came. */
  private dust(s: Strokes, b: Blow, sun: number): void {
    const u = b.age / BLOW.lasts;
    s.from(true);
    // Jets of earth, low and flat, over the light on the ground; the lump lights them from where they start.
    for (let i = 0; i < BLOW.jets; i++) {
      const h = (k: number): number => hash2(i, b.seed, k);
      const a = b.way + ((i + 0.2 + 0.6 * h(101)) / BLOW.jets - 0.5) * TAU;
      const grown = 1 - Math.exp(-b.age * 11);
      const left = smoothstep(0, 0.03, b.age) * (1 - smoothstep(0.3 + 0.25 * h(102), 0.7 + 0.3 * h(102), u));
      const out = 0.12 + 0.3 * grown;
      this.roots?.put({
        x: b.x + Math.cos(a) * out, y: GROUND_Y + 0.05, z: b.z + Math.sin(a) * out, size: (0.4 + 0.34 * h(103)) * (1 + 0.3 * Math.cos(a - b.way)) * (0.3 + 0.7 * grown), t: h(104) * 40 + b.age * 2.2, mirrored: h(105) > 0.5,
        turn: a - WIND.angle + (h(106) - 0.5) * 0.5, heat: 0.2 * Math.exp(-b.age * 5), smoke: 1.5 * left, earth: 1,
      });
    }
    for (let i = 0; i < BLOW.puffs; i++) {
      const h = (k: number): number => hash2(i, b.seed, k);
      const a = b.way + ((i + h(91)) / BLOW.puffs - 0.5) * TAU;
      const run = BLOW.far * (0.35 + 0.65 * h(92)) * (1 + 0.45 * Math.cos(a - b.way)) * (1 - Math.exp(-b.age * 9));
      const left = smoothstep(0, 0.03, b.age) * (1 - smoothstep(0.25 + 0.3 * h(93), 0.6 + 0.4 * h(93), u));
const x = b.x + Math.cos(a) * run + wind[0] * 0.5 * b.age;
      const z = b.z + Math.sin(a) * run + wind[1] * 0.5 * b.age;
      const y = GROUND_Y + 0.14 + 0.22 * h(94) * u;
      const size = 0.3 + 0.35 * h(95) + 0.65 * u;
      s.smoke(x, y, z, size, [0.2 + 0.12 * sun, 0.125 + 0.1 * sun, 0.07 + 0.07 * sun], 1, 0.92 * left, h(96) * TAU, i + b.seed, 0.4);
    }
    s.from(false);
  }

  private lump(s: Strokes, l: Lump, calm: boolean, sun: number): void {
    if (l.age <= 0) return;
    const { size } = l;
    this.veils.put({ from: l.from, v: l.v, aside: l.aside, age: l.age, falls: l.falls, size: (0.7 + 0.4 * size) * (l.bulk > 1 ? 1.5 : 0.65 + 0.35 * l.bulk), seed: l.seed });
    const [x, y, z] = l.on >= 0 ? this.lies(l) : this.at(l);
    const burning = this.heat(l) * this.beat(l, calm);
    if (!l.down) {
      if (burning < 0.02) return;
      const high = y - GROUND_Y;
      // Its light on the ground under it draws together and grows as it comes down, until both meet.
      const pool = l.bulk > 1 ? 0.6 + 1.7 * (1 - smoothstep(0, 4.5, high)) : 0.6 + 0.4 * (1 - smoothstep(0, 4.5, high));
      this.shine(l, x, z, 0.3 + 0.75 * high, LIGHT.falls * size * burning * pool);
      // Hard metal, white within and orange at its jagged edge, drawn out along its way and tumbling. The higher, the nearer.
      const wide = l.bulk ** 0.7 * (0.86 + 0.42 * size) * (1 + (l.bulk > 1 ? 0.13 : 0.09) * high);
      // The small ones only fill in: dimmer, so that the great blows carry the picture.
      const shows = l.bulk > 1 ? 1 : 0.62;
      const tag = Math.floor(l.seed * 1e6);
      const h = (k: number): number => hash2(tag, k, 81);
      const spin = l.age * (0.7 + 0.8 * h(1)) + h(3);
      const [px, py, pz] = this.way([0, 0, 0], l, l.age - 0.02);
      const flat = Math.hypot(x - px, z - pz) || 1e-4;
      const [ax, az] = [(x - px) / flat, (z - pz) / flat];
      const drawn = Math.min(1, flat / 0.12);
      const long = wide * (0.13 + 0.1 * drawn * smoothstep(0.05, 0.3, l.age));
      const thick = wide * 0.2;
      s.streak(x - ax * long, y, z - az * long, x + ax * long, y, z + az * long, thick, 3.9 * burning * shows, 2.7 * burning * shows, 1.25 * burning * shows, SHAPE.molten + (spin % 1) * 0.99);
      // Shreds of flame behind it, some of them missing.
      const back = Math.min(1, (0.2 * wide) / (Math.hypot(flat, y - py) || 1));
      const flick = Math.floor(this.now * 40);
      for (let i = 1; i < (l.bulk < 0.6 ? 2 : 3); i++) {
        if (hash2(flick + i * 7, tag, 82) < 0.35) continue;
        const j = (hash2(flick >> 1, i, 83) - 0.5) * 0.12 * wide;
        const k = burning * shows * (1 - 0.25 * i);
        const on = back * (0.6 + 0.7 * i);
        s.fire(x + (px - x) * on + j, y + (py - y) * on - 0.03, z + (pz - z) * on - j, (0.19 - 0.035 * i) * wide * (0.75 + 0.5 * h(4 + i)), 1.9 * k, 0.72 * k, 0.14 * k, 0.9 - 0.12 * i, spin * 6 + i * 1.7, i + (tag % 90));
      }
      if (l.bulk > 1) {
        // The great ones burn like torches: fire and grey smoke stream off them the way they came.
        const turn = Math.atan2(-az, -ax) - WIND.angle;
        this.roots?.put({ x: x - ax * 0.1 * wide, y, z: z - az * 0.1 * wide, size: 0.2 * wide * (0.85 + 0.3 * h(9)) * (0.2 + 0.8 * smoothstep(0.12, 0.42, l.age)), t: this.now * 1.6 + l.seed * 50, mirrored: l.seed > 0.5, turn, heat: 0.75 * burning, smoke: 0.75 * smoothstep(0, 0.15, l.age) });
      }
      return;
    }
    const since = l.age - l.falls;
    const u = since / l.burns;
    const lit = burning * smoothstep(0, 0.06, since) * (1 + (l.bulk > 1 ? 1.1 : 0.55) * Math.exp(-since * 5) * (calm ? 0 : 1));
    const clings = l.on >= 0;
    const heaves = Math.exp(-l.heaved * 7) * l.force * (calm ? 0.3 : 1);
    if (clings) {
      this.shine(l, x, z, 0.75, LIGHT.clings * size * lit);
      // The heat creeps out from where it sits, plate by plate, and goes back when it is out.
      // Once it has walked out of the field it dulls, but for the spot under the lump.
      const dull = Math.max(0.85 * smoothstep(1.2, 6, l.away), 0.7 * smoothstep(3.2, 6, since));
      this.soaks.put({ x, y, z, far: 0.25 + 0.6 * smoothstep(0, 3.4, since) * (0.65 + 0.35 * Math.min(1, size)), heat: 1.1 * smoothstep(0, 0.5, since) * (1 - 0.6 * dull), cooled: smoothstep(0.85, 1.75, u), seed: l.seed, spot: this.heat(l) * smoothstep(0, 0.3, since) });
    }
    if (heaves > 0.03) this.shine(l, x, z, 0.7, LIGHT.heaves * size * heaves);
    const smoke = smoothstep(0, 0.35, since) * (1 - smoothstep(0.85, 1.25, u)) * (1 - Math.max(0.35, 0.6 * sun * (1 - smoothstep(2.2, 4, since))));
    this.roots?.put({ x, y: y + 0.04, z, size: (clings ? 0.46 : 0.5) * (0.42 + 0.6 * size) * (1 + 0.35 * heaves), t: this.now * (0.92 + 0.16 * hash2(Math.floor(l.seed * 1e5), 1)) * 1.25 + l.seed * 50, mirrored: l.seed > 0.5, heat: burning * (0.72 + 0.4 * heaves), smoke: 0.8 * smoke * l.field.ease });
  }

  private shine(l: Lump, x: number, z: number, high: number, k: number): void {
    this.melts.lamp(l.map, x, z, high, PALE.r * k, PALE.g * k, PALE.b * k);
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  /** The pressed gas blows off at the back, pale and low, to both sides; then thin grey smoke comes off the hot lip and goes with the wind. */
  private vent(calm: boolean, sun: number): boolean {
    const { vented, put } = this;
    if (!vented) return false;
    this.lamplight.grey = VENTED.lit[1] + (VENTED.lit[0] - VENTED.lit[1]) * sun;
    vented.begin();
    for (const g of this.guns) {
      const t = g.cools;
      if (t > THROW.smokes[1] + 1.5) continue;
      const [bx, by, bz] = PLAN.vent;
      if (t < THROW.vents) for (let k = 0; k < THROW.gush; k++) {
        const h = hash2(k, g.next, 41);
        const side = k % 2 ? 1 : -1;
        const [ax, az] = fan((Math.floor(k / 2) + h) / (THROW.gush / 2));
        // They start hard and stand in the air.
        const far = (0.12 + (0.3 + 0.7 * hash2(k, g.next, 43)) * THROW.far * (1 - Math.exp(-t * 8))) * (1 + 0.15 * t);
        const [x, , z] = this.on(g, [bx - ax * far, 0, side * (bz + az * far)]);
        Object.assign(put, {
          x: x + wind[0] * 0.5 * t, y: WALL_H + by - 0.1 + 0.1 * h, z: z + wind[1] * 0.5 * t,
          outside: false, scale: 0.2 + 0.1 * h + 0.2 * smoothstep(0, 0.45, t), turn: g.angle + g.aim + side * Math.atan2(az, -ax), mirrored: k % 4 > 1, t: 0.44 + 0.2 * h + t * (1 + 0.4 * h), fade: (0.4 + 0.35 * hash2(k, g.next, 42)) * smoothstep(-0.01, 0.04, t) * (1 - smoothstep(0.35, 0.88 - 0.2 * h, t)), own: -1, calm,
        });
        vented.put(put);
      }
      for (let k = 0; k < THROW.wisps; k++) {
        const h = (n: number): number => hash2(k, g.next + 5, n);
        // Thick at first, then one thread after another.
        const age = t - THROW.smokes[0] - (THROW.smokes[1] - THROW.smokes[0]) * ((k + 0.6 * h(71)) / THROW.wisps) ** 1.4;
        const u = age / (1 + 0.5 * h(72));
        if (u <= 0 || u >= 1) continue;
        const [x, y, z] = this.out(g, [PLAN.lip[0] - 0.12 * h(73), PLAN.lip[1] + 0.05, (h(74) - 0.5) * 0.34]);
        Object.assign(put, {
          x: x + wind[0] * 0.6 * age, y: y + 0.45 * age, z: z + wind[1] * 0.6 * age, outside: false, scale: 0.1 + 0.05 * h(75) + 0.2 * u, turn: WIND.angle + h(76) - 0.5, mirrored: h(77) > 0.5,
          t: 0.5 + 0.3 * h(78) + 0.9 * age, fade: (0.5 - 0.035 * k) * smoothstep(0, 0.2, u) * (1 - smoothstep(0.35, 1, u)), own: -1, calm,
        });
        vented.put(put);
      }
    }
    return vented.end();
  }
  private puffs(rig: LightRig, calm: boolean): boolean {
    if (!this.gas) return false;
    const { gas, put } = this;
    gas.begin();
    for (const [i, b] of this.bursts.entries()) {
      Object.assign(put, { x: b.x + wind[0] * 0.8 * b.age, y: b.y - 0.5, z: b.z + wind[1] * 0.8 * b.age, outside: true, scale: 0.42 + 0.2 * smoothstep(0, 0.4, b.age), turn: b.angle, mirrored: b.seed % 2 === 0, t: 0.2 + b.age * 1.3, fade: 0.7 * smoothstep(0.05, 0.12, b.age), own: rig.place(820 + i), calm });
      gas.put(put);
    }
    return gas.end();
  }

  dispose(): void {
    this.gone = true;
    this.models.removeFromParent();
    this.models.dispose();
    this.melts.dispose();
    this.crusts.dispose();
    this.deaf();
    this.soaks.dispose();
    this.embers.dispose();
    this.beads.dispose();
    this.stage.spared.clear();
    this.veils.dispose();
    this.roots?.dispose();
    this.gas?.dispose();
    this.vented?.dispose();
    this.rings.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
