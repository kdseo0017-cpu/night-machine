/**
 * What happens in a fight, and what the machine stirs up: muzzle flames, tracers, monsters that crumble, a shell and its
 * blast, blows on a wall, a wall that falls, dust. A happening is kept as a place, a seed and an age; everything that is
 * seen of it follows from these, so that nothing has to be moved from frame to frame.
 *
 * The blast is round 7's baked fire at a quarter of its size (gl/clouds.ts); without the bake it is painted with puffs.
 */
import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import { itemLook, lookOf } from '../looks';
import type { Cues, Quality } from '../painter';
import type { Spot } from '../session';
import { flight, type Show, waveFront } from '../show';
import { mortar, turret } from './models';
import { GROUND_Y, POD, STEP_H, WALL_H } from './dims';
import { Flames } from './flames';
import { kitOf } from './kit';
import { loadBake, type Bake } from './gl/baked';
import { Bend } from './gl/bend';
import { Cloud, fireLight } from './gl/clouds';
import { lin, type Vec3 } from './gl/geo';
import { shared } from './gl/lit';
import { Motes, SHAPE } from './gl/sprites';
import { shellAt } from './groundsigns';
import { Jolt, type Blow } from './jolt';
import type { LightRig } from './lights';
import { Scars, SPOT } from './fx/scars';
import { Soil } from './fx/soil';
import { hourOf, Soot } from './fx/soot';
import { hash2, smoothstep } from './noise';
import { Strokes, type Burst } from './strokes';
import { DAY, FLASH, HEART, type Tier } from './tiers';
import type { World } from './world';

const TAU = 2 * Math.PI;
const SMOKE: Vec3 = [0.3, 0.29, 0.28];
/** What the engines blow out: sooty, darker than the ground by day. */
const EXHAUST: Vec3 = [0.19, 0.172, 0.155];
const DUST: Vec3 = [0.37, 0.33, 0.28];
const SOOT: Vec3 = [0.13, 0.125, 0.12];
const ASH: Vec3 = [0.05, 0.048, 0.045];

/** What a shell throws up: clods of the ground it lands in, and hot pieces of its own iron. */
const CLODS: Burst = { out: [1.8, 4.6], up: [3, 7], size: [0.1, 0.34], life: 3, hot: 0, color: [0.23, 0.145, 0.085], tone: [0.5, 1.2], from: 0.6 };
const IRON: Burst = { out: [3, 7], up: [2, 5], size: [0.04, 0.11], life: 1.6, hot: 1, color: [0.12, 0.115, 0.11], tone: [0.7, 1.2], from: 0.3 };
/** What a shockwave rolls along the ground. */
const GRAVEL: Burst = { out: [3, 8], up: [0.8, 2.4], size: [0.05, 0.15], life: 2, hot: 0, color: [0.25, 0.17, 0.11], tone: [0.5, 1.2], from: 0.3 };
const SOIL: Vec3 = [0.24, 0.17, 0.11];
/** What a shockwave sweeps up: by night dark, or it would glow in the searchlights; by day a little paler than the ground. In the black of night its front has a faint grey of its own
 * (`seen`): one must see where it went. [Claude, for testing] */
const SWEPT = { night: [0.2, 0.155, 0.11] as Vec3, day: [0.36, 0.285, 0.21] as Vec3, seen: [0.075, 0.066, 0.056] as Vec3 };
const WALL_STONES: Burst = { out: [0.4, 3], up: [1.2, 4.4], size: [0.07, 0.28], life: 26, hot: 0, color: [0.26, 0.28, 0.3], tone: [0.6, 1.5], from: 0.4 };
const CHIPS: Burst = { out: [0.6, 2.2], up: [1.2, 3], size: [0.04, 0.09], life: 2.5, hot: 0, color: [0.3, 0.32, 0.34], tone: [0.6, 1.2] };
const ORE_CHIPS: Burst = { out: [0.3, 1.1], up: [0.8, 1.8], size: [0.04, 0.08], life: 2, hot: 0.3, color: [0.2, 0.2, 0.24], tone: [0.7, 1.2] };
/** A monster breaks into a few angular pieces of its own stone: no fluids, nothing glows. */
const BODY: Burst = { out: [0.4, 2.1], up: [0.8, 2.4], size: [0.14, 0.34], life: 3.2, hot: 0, color: [0.06, 0.055, 0.05], tone: [0.7, 1.5], from: 0.22 };
/** The same, thrown by a shell. */
const THROWN: Burst = { ...BODY, out: [1.6, 4.2], up: [2, 4.6] };
/** What a bullet knocks off one that lives. */
const SPLINTERS: Burst = { out: [0.8, 2.6], up: [1, 2.6], size: [0.05, 0.13], life: 0.9, hot: 0, color: [0.1, 0.094, 0.088], tone: [0.7, 1.6] };
/** What is left of a rock that was dug out falls apart in the colour of its goods. [Claude, for testing] */
const CRUMBS: Burst = { out: [0.3, 1.8], up: [0.8, 2.6], size: [0.07, 0.24], life: 2.4, hot: 0, color: DUST, tone: [0.6, 1.3], from: 0.4 };
/** A rock the machine breaks: a few large pieces and many chips that lie there until it has driven over them. [Claude, for testing] */
const BOULDERS: Burst = { out: [0.2, 1.1], up: [0.6, 1.8], size: [0.2, 0.42], life: 24, hot: 0, color: [0.27, 0.235, 0.195], tone: [0.7, 1.25], from: 0.42 };
const GRIT: Burst = { ...BOULDERS, out: [0.5, 2.4], up: [1, 3.4], size: [0.05, 0.17], from: 0.45 };
const PIECES = 7;
/** What a bullet strikes off a hard shell, and how it glances off: seconds, tiles a second, length. [Claude, for testing] */
const CHIP: Burst = { out: [0.9, 2.2], up: [1.4, 2.6], size: [0.05, 0.1], life: 0.8, hot: 0, color: [0.2, 0.2, 0.205], tone: [0.8, 1.4] };
/** Where a turret's bullet strikes: the side of the body it came from, a sharp spark, splinters and dark pieces thrown back toward the gun. [Claude, for testing] */
const STRIKE = { near: 0.26, life: 0.12, size: 0.5, sparks: 4 };
const TORN: Burst = { out: [1.1, 3], up: [1.4, 3], size: [0.06, 0.16], life: 1.2, hot: 0, color: [0.085, 0.08, 0.078], tone: [0.7, 1.5] };
/** Its misses go into the ground close by: tiles beyond the one it meant, and beside it. [Claude, for testing] */
const MISS = { far: [0, 0.8] as const, aside: [0.38, 0.65] as const };
const SPURT: Burst = { out: [0.5, 1.9], up: [1.5, 3.2], size: [0.05, 0.14], life: 1.1, hot: 0, color: [0.23, 0.15, 0.09], tone: [0.5, 1.2], from: 0.08 };
const GLANCE = { life: 0.09, speed: 7, long: 0.42 };
/** One that burns falls apart as charred pieces, some of them still aglow. From this heat on. [Claude, for testing] */
const CHARRED = { from: 0.18, hot: 0.5, glow: 0.4, color: [0.03, 0.027, 0.025] as Vec3 };
/** The splinters of heavy plates: they do not fly, they fall. */
const PLATES: Burst = { out: [0.3, 1.3], up: [0.7, 1.9], size: [0.12, 0.3], life: 3.6, hot: 0, color: [0.085, 0.085, 0.09], tone: [0.6, 1.5], from: 0.38 };

/**
 * The two guns that fire straight, as they are seen from above with many of them at work. [Claude, for testing]
 * `flame`: its length and width in tiles, seconds, and colour; `light`: how far and how strongly it lights the ground;
 * `bullet`: its length and width, and colour; `smoke`: puffs, seconds, size, thickness; `chips`: pieces it knocks off.
 */
interface Arm {
  flame: { long: number; wide: number; life: number; color: Vec3 };
  light: { reach: number; k: number };
  bullet: { long: number; wide: number; color: Vec3 };
  smoke: { n: number; life: number; size: number; alpha: number };
  chips: number;
}
const TURRET: Arm = {
  flame: { long: 0.95, wide: 0.52, life: 0.085, color: [4.6, 2.7, 0.95] },
  light: { reach: 3.6, k: 6 },
  bullet: { long: 1.5, wide: 0.24, color: [4.4, 2.7, 1] },
  smoke: { n: 2, life: 0.45, size: 0.34, alpha: 0.26 },
  chips: 3,
};
const RIFLE: Arm = {
  flame: { long: 0.5, wide: 0.28, life: 0.06, color: [3, 1.95, 0.9] },
  light: { reach: 2.4, k: 2.2 },
  bullet: { long: 0.9, wide: 0.14, color: [3, 2.2, 1.1] },
  smoke: { n: 1, life: 0.35, size: 0.22, alpha: 0.22 },
  chips: 1,
};
/** Where a turret's barrel ends and where its casings fall out: the model says it. */
const { barrel: BARREL, port: PORT } = turret.PLAN;
const { mouth: MOUTH } = mortar.PLAN;
/** A casing: its size and how many seconds it is seen. */
const CASING = { size: 0.13, life: 0.75 };

/** Flashes that light a large part of the screen: this many in any second, the rest only glow. (Limit 3, goal 2.) */
const BIG_FLASHES = 2;
/** Guns closer together than this light the same ground. [Claude, for testing] */
const NEIGHBOUR = 6;
/** Seconds between two shots there that light it fully. */
const QUIET = 0.9;
/** What is left of a gun's light when a neighbour has just lit the ground. Twelve guns fire in step: their light would add up to a blast twice a second. */
const AFTER = 0.12;
/** Seconds between two flames of one gun. At normal speed a gun is slower than this; a fast game would make a strobe of it. */
const FLAME_REST = 0.4;
/** Clouds that can stand at once, and how many of the newest take their full time. */
const CLOUDS = 6;
const KEPT = 4;
/** Shockwaves whose air can be bent at once. */
const WAVES = 3;
/** How long the flame out of a mortar's tube is. [Claude, for testing] */
const TONGUE = 1.15;
/** A mortar shell: its size in tiles, how much larger it seems at the top of its way, and the share of the way on which its tail is hot. [Claude, for testing] */
const SHELL = { size: 0.5, grow: 0.9, cold: 0.45 };
/** The red around the eyes of a monster on the hull. [Claude, for testing] */
const ABOARD_EYES = 0.18;
/** Look numbers of the blast's lamps. [Claude, for testing: fitted to a mortar shell] */
const LAMP = { burst: 44, flash: 22, reach: 8, tail: 3.2, weak: 0.2, calm: 0.25 };

type Kind = 'death' | 'strike' | 'wreck' | 'fell' | 'built' | 'settled' | 'made' | 'work' | 'woke' | 'anchor' | 'lever' | 'dig' | 'dug' | 'crushed';
/** Seconds each kind is remembered. */
const LIFE: Record<Kind, number> = { death: 4.5, strike: 2.5, wreck: 26, fell: 1.2, built: 1.2, settled: 0.9, made: 2, work: 0.5, woke: 0.8, anchor: 2, lever: 1.4, dig: 0.6, dug: 2.4, crushed: 24 };

interface Happening {
  kind: Kind;
  x: number;
  y: number;
  /** Height of the floor there. */
  h: number;
  age: number;
  seed: number;
  /** Which way, and how strong. */
  angle: number;
  power: number;
  outside: boolean;
  /** Its own colour, where the kind has none. */
  color?: Vec3;
  /** Of a monster's death: how hot it was, and whether it had a shell of heavy plates. */
  heat?: number;
  heavy?: boolean;
}
/** Which way a thrown one flies, how strongly (0-1). */
interface Throw {
  angle: number;
  k: number;
}
interface Shot {
  x0: number; y0: number; h0: number;
  x1: number; y1: number; h1: number;
  age: number;
  seed: number;
  angle: number;
  byHand: boolean;
  /** Seconds the bullet is on its way. */
  flight: number;
  hit: boolean;
  /** 0-1: how much of it a hard shell turns aside. */
  glances: number;
  /** 0-1: how much of its light falls on the ground around it. */
  light: number;
  /** The gun's last flame is not long gone: only the bullet shows. */
  echo: boolean;
}
interface Thump {
  x: number;
  y: number;
  angle: number;
  age: number;
  /** 0-1: how bright. */
  k: number;
}
interface Blast {
  x: number;
  y: number;
  age: number;
  seed: number;
  /** 1 = a full flash; less when others have just gone off. */
  k: number;
  /** Its own fire burns low: there were flashes enough, or it fell together with one that burns. */
  low: boolean;
  outside: boolean;
  /** Seconds its smoke is ahead of its age: with many shells the older clouds make room for the new ones. */
  worn: number;
  /** Its scorch mark lies under a newer one. */
  bare: boolean;
}

/** A shockwave: where its muzzle is, how far the front runs from there, half the angle of its cone. */
interface Wave {
  x: number;
  y: number;
  angle: number;
  reach: number;
  half: number;
  age: number;
  seed: number;
}

/** A monster that falls apart. */
export interface Dying {
  id: number;
  def: string;
  x: number;
  y: number;
  /** Below 0 it still stands: the bullet is on its way. */
  age: number;
  thrown: Throw;
  /** 0-1. */
  heat: number;
  /** One that broke while a field held it (`Guest.halts`): how high its pieces hang, in tiles, and how much farther apart they are, 0-1. */
  up?: number;
  loose?: number;
  /** How far the field has wrenched them, in tiles. */
  pulled?: readonly [number, number];
}
/** How far a shell throws a dead one, how high (tiles), and for how many seconds. [Claude, for testing] */
const FLING = { far: 1.5, up: 0.8, seconds: 0.45 };
/** Where a dying one is by now: along its throw, and how high. */
export function flung({ x, y, age, thrown, up = 0, pulled: [px, py] = [0, 0] }: Dying): [number, number, number] {
  const u = Math.max(0, Math.min(1, age / FLING.seconds));
  const d = thrown.k * FLING.far * (1 - (1 - u) ** 2);
  return [x + px + Math.cos(thrown.angle) * d, y + py + Math.sin(thrown.angle) * d, thrown.k * FLING.up * 4 * u * (1 - u) + up];
}

/** What the effects need to know of the machine. */
export interface Rig {
  /** `out` = the way out from the hull there. */
  exhausts: readonly { x: number; z: number; out: readonly [number, number] }[];
  pods: readonly { x: number; z: number }[];
  heart: { x: number; y: number };
  /** How far the eye of the generator is from its middle, along x. */
  eye: number;
  /** How high each monster on the hull stands, by id. */
  aboard: ReadonlyMap<number, number>;
  /** What rises from things on the deck. */
  airs: World['airs'];
}

/**
 * Somebody who is looked at before they belong to the game: a weapon on trial (tools/range) that brings its own models and
 * effects, and is lit and painted with all else. The game itself invites nobody. The two families of weapons ask for a few
 * things in words of their own; both are understood here, so that a weapon's own files come in as they are.
 */
export interface Guest {
  /** `dt` = seconds of the picture's time, 0 while paused. */
  update(dt: number, board: Board, show: Show): void;
  light(rig: LightRig, calm: boolean): void;
  /** `sun` = how much of the day's light there is, 0-1. */
  draw(s: Strokes, at: { ground: number; sun: number; calm: boolean; rig: LightRig }): void;
  /** Whether its baked pictures are there, so that all its shaders can be built. */
  readonly ready?: boolean | (() => boolean);
  /** Whether something of it is laid over the picture now (`Stage.over`). */
  over(): boolean;
  /** Changes the light of the hour: an eye that is dazzled sees the rest darker. */
  adapt?(tier: Tier): void;
  /** Where the searchlight of the gun at (x, y) looks now instead of at its target, and how strong it is. */
  sweep?(x: number, y: number): { x: number; y: number; k: number } | null;
  /** How fast the time of one that falls apart goes on: 0 = its pieces hang where they are. */
  halts?(g: Dying): number;
  /** How strongly the air over it wavers: 1 = as over burning oil. (The beam and its kin say it with a number named `heat`.) */
  hotAir?(): number;
  /** 0-1, how far the lamps of the base sink for it. */
  readonly dim?: number;
  /** The same, and the searchlights of its guns sink as well. */
  readonly sag?: number;
  dispose(): void;
}
/** Where a guest works: in the picture, over the finished picture (gl/post.ts), and at the camera. */
export interface Stage {
  scene: THREE.Scene;
  over: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  quality: Quality;
  jolt: Jolt;
  /** Whether another flash may light a large part of the screen now: all share one budget. */
  flash(): 'new' | 'same' | 'none';
  /** Those who burn in a way of the guest's own: the game's flames leave them alone. */
  spared: Set<number>;
  /** Knocks the camera. */
  shove(blow: Blow, dx: number, dy: number): void;
  /** The camera goes on trembling as hard as this until something else is said: 1 = heavy. */
  quake(k: number): void;
  /** What the ground remembers: every blow that marks it is told there (`struck`), and what lies glowing on it (`glows`). */
  soil: Soil;
  /** The marks that lie on the ground, one pool for all: put there anew for each picture, from `draw`. */
  scars: Scars;
  /** For so many seconds all great flashes are this guest's own: the others are held down meanwhile. */
  hold(seconds: number): void;
}

function heatOf(g: Guest): number {
  const { heat } = g as { heat?: unknown };
  return g.hotAir?.() ?? (typeof heat === 'number' ? heat : 0);
}

export class LookFx {
  readonly guests: Guest[] = [];
  /** Only where weapons on trial stand: the game's own marks do without. */
  private soil: Soil | null = null;
  private scars: Scars | null = null;
  private soot: Soot | null = null;
  calm = false;
  noShake = false;
  /** How strongly the air wavers over fire: 1 = over burning oil, and no more than that when flashes are reduced. */
  get hotAir(): number {
    return Math.max(this.quality === 'light' ? 0 : this.flames.heat, ...this.guests.map((g) => Math.min(heatOf(g), this.calm ? 1 : Infinity)));
  }
  get bakedMB(): number {
    return (this.bake?.bytes ?? 0) / 1048576 + this.flames.bakedMB;
  }
  readonly cues: Cues;
  private readonly s: Strokes;
  private readonly motes: Motes;
  readonly flames: Flames;
  private readonly over = new THREE.Scene();
  private clouds_: Cloud[] = [];
  private bake: Bake | null = null;
  private gone = false;
  private board: Board | null = null;

  private happenings: Happening[] = [];
  /** Whoever draws the monsters draws these, too. */
  dying: Dying[] = [];
  private shots: Shot[] = [];
  private thumps: Thump[] = [];
  private blasts: Blast[] = [];
  private waves: Wave[] = [];
  private readonly bends: Bend[] = [];
  private seeds = 1;
  private readonly jolt = new Jolt();
  private now = 0;
  /** Seconds since the last picture. */
  private passed = 0;
  private bigFlashes: number[] = [];
  /** Somebody has all great flashes to itself for a while (`Stage.hold`). */
  private held = { by: 0, from: 0, until: -1 };
  /** Tiles per second the machine drives, smoothed: across, down, and in all. The air stays behind with the ground. */
  private pace = { x: 0, y: 0, speed: 0 };
  /** How many times its normal speed the game runs at. What would flash far more often then flashes less. */
  rush = 1;
  private anySeen = false;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    private readonly quality: Quality,
    /** Height of what stands on the map there. */
    private readonly floorAt: (x: number, y: number) => number,
    /** Seconds of the picture's time. */
    private readonly time: () => number,
  ) {
    this.s = new Strokes(scene);
    this.motes = new Motes(scene, { high: 1800, low: 900, light: 300 }[quality]);
    this.flames = new Flames(scene, renderer, quality);
    this.over.matrixWorldAutoUpdate = false;
    for (let i = 0; i < WAVES; i++) this.bends.push(new Bend(this.over));
    void loadBake(renderer, 'blast', quality, () => this.gone).then((bake) => {
      if (!bake) return;
      if (this.gone) return bake.dispose();
      this.bake = bake;
      for (let i = 0; i < CLOUDS; i++) this.clouds_.push(new Cloud(this.over, i, bake, this.clouds_[0]));
    });

    this.cues = {
      clear: () => this.clear(),
      leverPulled: (down, heart) => {
        if (!down) return;
        this.jolt.hit('lever', 0, 1);
        this.add('lever', heart, 0, 1);
      },
      shot: (from, to, byHand, hit, glances) => this.shoot(from, to, byHand, hit, glances),
      flamed: (tile, from, angle, range, holds) => this.flames.burns(tile, from, angle, range, holds),
      waved: (from, angle, reach, wide) => {
        const [x, y] = [from.x + Math.cos(angle) * 0.75, from.y + Math.sin(angle) * 0.75];
        this.waves.push({ x, y, angle, reach: reach - 0.4, half: Math.atan2(wide / 2, reach - 1.5), age: 0, seed: this.seeds++ });
        this.jolt.hit('wave', -Math.cos(angle), -Math.sin(angle));
      },
      shellFired: (from, to) => {
        this.thumps.push({ x: from.x, y: from.y, angle: Math.atan2(to.y - from.y, to.x - from.x), age: 0, k: this.rush > 3 ? 0.04 : this.thumps.some((p) => p.age < QUIET && Math.hypot(p.x - from.x, p.y - from.y) < NEIGHBOUR) ? LAMP.weak : 1 });
        this.jolt.hit('mortar', from.x - to.x, from.y - to.y);
      },
      shellLanded: (at) => {
        // One black hole in the ground, however many shells fall there.
        for (const p of this.blasts) if (Math.hypot(p.x - at.x, p.y - at.y) < 1.6) p.bare = true;
        const flash = this.bigFlash();
        this.blasts.push({ x: at.x, y: at.y, age: 0, seed: this.seeds++, k: flash === 'new' ? 1 : LAMP.weak, low: flash !== 'new', outside: !this.aboard(at.x, at.y), worn: 0, bare: false });
        if (this.blasts.length > 12) this.blasts.shift();
        if (!this.aboard(at.x, at.y)) this.soil?.struck({ x: at.x, y: at.y, wide: 1.4, deep: 0.5, covers: 0.75, throws: 0.6, seed: this.seeds % 97 });
        this.knock('blast', at);
      },
      monsterDied: (id, def, at, angle, { after, thrown, heat }) => {
        this.add('death', at, angle, thrown, -after, undefined, { heat, heavy: lookOf(def).shell === true });
        this.dying.push({ id, def, x: at.x, y: at.y, age: -after, heat, thrown: { angle, k: thrown * (kitOf(def).light?.(id) ?? 1) } });
      },
      wallStruck: (at, dx, dy, crowd) => this.add('strike', at, Math.atan2(-dy, -dx), crowd),
      wrecked: (at) => {
        this.add('wreck', at, 0, 1);
        this.knock('wall', at);
      },
      otterFell: (at) => this.add('fell', at, 0, 1),
      built: (at) => this.add('built', at, 0, 1),
      worked: (at, from) => this.add('work', { x: at.x + (from.x - at.x) * 0.4, y: at.y + (from.y - at.y) * 0.4 }, Math.atan2(from.y - at.y, from.x - at.x), 1),
      digs: (at, from) => this.add('dig', { x: at.x + (from.x - at.x) * 0.45, y: at.y + (from.y - at.y) * 0.45 }, Math.atan2(from.y - at.y, from.x - at.x), 1),
      dugOut: (at, item) => this.add('dug', at, 0, 1, 0, lin(itemLook(item).face)),
      crushed: (at) => this.add('crushed', at, 0, 1),
      made: (at) => this.add('made', at, 0, 1),
      woke: (at) => this.add('woke', at, 0, 1),
      drivesOff: () => {
        const { dx, dy } = this.board?.b.travel.course ?? { dx: 1, dy: 0 };
        this.jolt.hit('start', -dx, -dy);
      },
      // These jacks stand elsewhere and touch down before the machine holds: `land`.
      anchored: () => {},
    };
  }

  /** The iron of a new piece of concrete comes down: dust, no sparks. */
  settled(at: Spot): void {
    this.add('settled', at, 0, 1);
  }

  /** The feet of the jacks touch the ground. */
  land(feet: readonly Spot[]): void {
    this.jolt.hit('anchor', 0, 1);
    for (const at of feet) this.add('anchor', at, 0, 1);
  }

  /** Hands over what is drawn after everything else, to have its shaders built. False = the baked clouds are not there yet. */
  prepare(build: (scene: THREE.Scene) => void): boolean {
    const there = this.clouds_.length > 0 && this.guests.every((g) => (typeof g.ready === 'function' ? g.ready() : g.ready !== false));
    if (there) build(this.over);
    return there;
  }

  // ---- what happens

  private aboard(x: number, y: number): boolean {
    const d = this.board?.d;
    return d !== undefined && d.deck[Math.floor(y) * d.width + Math.floor(x)] === 1;
  }

  private add(kind: Kind, at: Spot, angle: number, power: number, age = 0, color?: Vec3, more: Partial<Happening> = {}): void {
    this.happenings.push({ kind, x: at.x, y: at.y, h: this.floorAt(at.x, at.y), age, seed: this.seeds++, angle, power, outside: !this.aboard(at.x, at.y), ...(color ? { color } : {}), ...more });
    if (this.happenings.length > 240) this.happenings.shift();
  }

  private shoot(from: Spot, to: Spot, byHand: boolean, hit: boolean, glances: number): void {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const seed = this.seeds++;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    // A turret's bullet ends on the near side of the body, or in the ground close beside it. An otter's miss goes by, and into the ground behind.
    const [u, v] = [hash2(seed, 1, 3), hash2(seed, 2, 3) - 0.5];
    let far = hit ? 0 : 0.6 + u * 1.4;
    let off = hit ? 0 : v * 1.2;
    if (!byHand) {
      far = hit ? -STRIKE.near : MISS.far[0] + u * (MISS.far[1] - MISS.far[0]);
      off = hit ? v * 0.2 : Math.sign(v) * (MISS.aside[0] + 2 * Math.abs(v) * (MISS.aside[1] - MISS.aside[0]));
    }
    const reach = byHand ? 0.62 : BARREL.mouth;
    const side = byHand ? 0 : BARREL.side;
    // Guns side by side fire out of step, each twice a second. One shot lights the ground; the next ones stay small.
    const lit = this.shots.some((p) => p.light === 1 && p.age < QUIET && Math.hypot(p.x0 - from.x, p.y0 - from.y) < NEIGHBOUR);
    const echo = this.shots.some((p) => !p.echo && p.age < FLAME_REST && Math.hypot(p.x0 - from.x, p.y0 - from.y) < 0.9);
    this.shots.push({
      x0: from.x + ca * reach - sa * side, y0: from.y + sa * reach + ca * side, h0: byHand ? Math.min(STEP_H, Math.max(0, this.floorAt(from.x, from.y))) + 0.76 : WALL_H + BARREL.up,
      x1: to.x + ca * far - sa * off, y1: to.y + sa * far + ca * off, h1: GROUND_Y + (hit ? 0.36 + hash2(seed, 3, 3) * 0.2 : 0.03),
      age: 0, seed, angle, byHand, flight: flight(from, to), hit, glances: hit ? glances : 0, light: echo ? 0 : lit || this.rush > 3 ? AFTER : 1, echo,
    });
    if (this.shots.length > 90) this.shots.shift();
  }

  /** Whether another flash may light a large part of the screen now. */
  /** How full the shared pools are (strokes.ts), for the tools. */
  get full(): Strokes['full'] {
    return this.s.full;
  }

  private bigFlash(): 'new' | 'same' | 'none' {
    const now = this.time();
    if (now < this.held.until) return 'none';
    // What goes off in the same moment is one flash.
    if (this.rush <= 6 && this.bigFlashes.some((at) => now - at < 0.05)) return 'same';
    this.bigFlashes = this.bigFlashes.filter((at) => now - at < 1);
    if (this.bigFlashes.length >= (this.rush > 6 ? 0 : this.rush > 3 ? 1 : BIG_FLASHES)) return 'none';
    this.bigFlashes.push(now);
    return 'new';
  }

  /** Pushes the camera away from where it happened. */
  private knock(blow: Blow, at: Spot): void {
    const { box } = this.board?.d ?? {};
    if (box) this.jolt.hit(blow, box.x + box.w / 2 - at.x, box.y + box.h / 2 - at.y);
  }
  /** How far the camera is knocked, in tiles. */
  shakeOffset(): readonly [number, number] {
    // In a fast game one blow comes on the heels of the other: that is a rattle, not a push.
    return this.noShake || this.rush > 3 ? [0, 0] : this.jolt.offset(this.calm);
  }

  /** Whether the marks that lie on the ground for good are drawn: off only to measure what they cost. */
  printed(on: boolean): void {
    this.soil?.land.hide(!on);
  }

  clear(): void {
    this.happenings = [];
    this.dying = [];
    this.shots = [];
    this.thumps = [];
    this.waves = [];
    this.blasts = [];
    this.flames.clear();
    this.soil?.clear();
    this.soot?.clear();
    this.jolt.rest();
    this.pace = { x: 0, y: 0, speed: 0 };
  }

  /** `dt` = seconds of the picture's time, 0 while paused. */
  update(board: Board, show: Show, dt: number): void {
    this.board = board;
    this.now += dt;
    this.passed = dt;
    this.jolt.update(dt);
    this.soil?.update(dt, show.ground, show.passed, show.scene.heart, hourOf(board));
    for (const g of this.guests) g.update(dt, board, show);
    if (dt <= 0) return;
    for (const list of [this.happenings, this.shots, this.thumps, this.waves, this.blasts] as const) for (const p of list) p.age += dt;
    for (const p of this.dying) p.age += dt * this.guests.reduce((least, g) => Math.min(least, g.halts?.(p) ?? 1), 1);
    this.happenings = this.happenings.filter((p) => p.age < LIFE[p.kind]);
    this.dying = this.dying.filter((p) => p.age < (kitOf(p.def).gone ?? 1.2));
    this.shots = this.shots.filter((p) => p.age < (p.echo ? 0.07 : 1.2));
    this.thumps = this.thumps.filter((p) => p.age < 2.4);
    this.waves = this.waves.filter((p) => p.age < 2.2);
    this.blasts = this.blasts.filter((p) => p.age < 40);
    for (let i = 0; i < this.blasts.length - KEPT; i++) (this.blasts[i] as Blast).worn += dt * 1.5;
    this.flames.update(show, dt);
    // The ground takes along what lies on it.
    const { passed, pace } = { passed: show.passed, pace: this.pace };
    if (passed.gone !== 0) {
      const slide = (p: Spot): void => {
        p.x -= passed.x;
        p.y -= passed.y;
      };
      for (const p of this.happenings) if (p.outside) slide(p);
      for (const p of this.dying) if (!this.aboard(p.x, p.y)) slide(p);
      for (const p of this.blasts) if (p.outside) slide(p);
      for (const p of this.shots) {
        p.x1 -= passed.x;
        p.y1 -= passed.y;
      }
    }
    // A fast game would blow it all off the screen.
    const most = Math.min(1, (6 * dt) / Math.max(1e-6, passed.gone));
    const soon = Math.min(1, dt * 4);
    pace.x += ((passed.x / dt) * most - pace.x) * soon;
    pace.y += ((passed.y / dt) * most - pace.y) * soon;
    pace.speed = Math.hypot(pace.x, pace.y);
    if (pace.speed < 0.01) pace.x = pace.y = pace.speed = 0;
  }

  // ---- the light of it

  light(rig: LightRig, show: Show, tick: number): void {
    const { calm } = this;
    const spike = calm ? LAMP.calm : 1;
    for (const p of this.shots) {
      const { flame, light: lamp } = p.byHand ? RIFLE : TURRET;
      if (p.age < flame.life && !p.echo) rig.flash(p.x0 + Math.cos(p.angle) * 0.15, p.h0, p.y0 + Math.sin(p.angle) * 0.15, lamp.reach, FLASH.muzzle, lamp.k * p.light * (1 - smoothstep(0.35, 1, p.age / flame.life)) * (calm ? 0.5 : 1));
    }
    this.flames.light(rig, calm);
    this.guests.forEach((g, i) => {
      rig.owner = i + 1;
      g.light(rig, calm);
    });
    rig.owner = 0;
    for (const p of this.thumps) if (p.age < 0.16) rig.flash(p.x + Math.cos(p.angle) * MOUTH.ahead, WALL_H + MOUTH.up + 0.1, p.y + Math.sin(p.angle) * MOUTH.ahead, 4, FLASH.muzzle, 11 * p.k * (1 - p.age / 0.16) * spike);
    for (const p of this.blasts) {
      if (p.age > 2) continue;
      // The lamp lives as long as the baked fire burns; without a bake it follows a plain curve.
      const fire = this.bake ? fireLight(this.bake, p.age) : Math.exp(-p.age / 0.2);
      const up = calm ? smoothstep(0, 0.35, p.age) * LAMP.calm * p.k : p.k;
      const k = up * fire * Math.exp(-p.age / 0.5);
      _c.copy(FLASH.blast).lerp(FLASH.ember, smoothstep(0.35, 1, p.age));
      const floor = p.outside ? GROUND_Y : 0;
      rig.blast(p.x, floor + 1.9, p.y, 11, _c, k * LAMP.burst);
      rig.flash(p.x, floor + 1.1, p.y, LAMP.reach, _c, k * LAMP.flash + LAMP.tail * Math.max(0, 1 - p.age / 1.8) ** 2, p.seed);
    }
    for (const p of this.happenings) {
      if (p.kind === 'lever' && p.age < 0.9) rig.flash(p.x, 1.2, p.y, 5, HEART.color, 9 * spike * smoothstep(0, 0.06, p.age) * (1 - p.age / 0.9) ** 2);
      else if (p.kind === 'work' && p.age < 0.2) rig.flash(p.x, p.h + 0.4, p.y, 2, FLASH.work, 1.6 * (1 - p.age / 0.2));
      else if (p.kind === 'wreck') {
        if (p.age < 0.5) rig.flash(p.x, 0.8, p.y, 5, FLASH.muzzle, 2.2 * spike * (1 - p.age / 0.5));
        const [a, k] = burst(p);
        if (k > 0 && a < 0.3) rig.flash(p.x, WALL_H + 0.5, p.y, 3.4, FLASH.spark, 2.4 * spike * k * (1 - a / 0.3));
      }
    }
    for (const s of show.shells) {
      const u = flown(s, tick);
      const [x, y, z] = shellAt(s, u);
      // Only its hot tail shines, while it rises. A shell that is over in a blink would throw a flash along its way.
      if (u < SHELL.cold) rig.flash(x, y, z, 3, FLASH.shell, (3 * (1 - u / SHELL.cold)) / this.rush ** 2);
    }
    if (this.guests.length > 0) {
      rig.sharing.first = this.time() < this.held.until ? this.held.by : 0;
      rig.share(this.passed, () => this.bigFlash());
    }
  }

  // ---- the picture of it

  draw(show: Show, tick: number, tier: Tier, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number, machine: Rig, rig: LightRig): void {
    const { s } = this;
    const ground = GROUND_Y - sunk;
    s.begin(this.passed);
    const sun = Math.min(1, tier.sun.r / DAY.sun.r);
    this.breath = [0, 1, 2].map((i) => (SOOT[i] as number) + ((SMOKE[i] as number) - (SOOT[i] as number)) * sun) as [number, number, number];
    for (const p of this.shots) this.drawShot(p, ground);
    for (const p of this.thumps) this.drawThump(p);
    for (const shell of show.shells) {
      const u = flown(shell, tick);
      let [x, y, z] = shellAt(shell, u);
      const [a, b, c] = shellAt(shell, Math.max(0, u - 0.04));
      // It leaves the mouth of the tube, not the middle of the mount.
      const lead = MOUTH.ahead * (1 - u) ** 4;
      const way = Math.atan2(shell.y - shell.y0, shell.x - shell.x0);
      x += Math.cos(way) * lead;
      z += Math.sin(way) * lead;
      const [e, f, g] = shellAt(shell, u + 0.01);
      // Seen from above, height is size: it comes nearer, hangs, and falls away. The ground shows where it is by its shadow.
      const high = 4 * u * (1 - u);
      const size = SHELL.size * (1 + SHELL.grow * high);
      s.shell(x, y, z, e, f, g, size);
      s.mark(shell.x0 + (shell.x - shell.x0) * u, ground, shell.y0 + (shell.y - shell.y0) * u, 0.7 + 0.9 * high, 0.75 - 0.5 * high, 0.3);
      const hot = Math.max(0, 1 - u / SHELL.cold);
      s.streak(a, b, c, x, y, z, size * 0.55, 0.9 + 2.4 * hot, 0.36 + 1.1 * hot, 0.1 + 0.3 * hot);
    }
    this.scars?.begin();
    for (const p of this.blasts) this.drawBlast(p, ground);
    for (const p of this.waves) this.drawWave(p, ground, sun);
    for (const p of this.happenings) this.drawHappening(p, ground);
    this.flames.draw(show, s, ground, machine.aboard, this.dying, this.scars);
    this.pilots(show);
    this.swarmDust(show, ground);
    this.eyeGlow(show, ground, tier.eyes * tier.beam, machine.aboard);
    this.machineDust(machine, ground);
    for (const g of this.guests) g.draw(s, { ground, sun, calm: this.calm, rig });
    this.scars?.end();
    if (this.soil && this.board) this.soot?.update(this.board, this.soil.fell, hourOf(this.board));
    this.soil?.write();
    s.end();
    this.motes.update(view, show.ground, tier.beam * (shared.uConeN.value + shared.uFlashN.value > 0 ? 1 : 0));

    this.anySeen = this.guests.some((g) => g.over());
    this.clouds_.forEach((c) => c.hide());
    this.bends.forEach((c, i) => {
      const p = this.waves[this.waves.length - 1 - i];
      if (p && c.show(p.x, 0.5, p.y, p.angle, waveFront(p.age, p.reach), p.reach, p.half)) this.anySeen = true;
      else c.hide();
    });
    if (!this.bake) return;
    // The latest blasts get the clouds; an older one has thinned out by then.
    this.blasts.slice(-CLOUDS).forEach((p, i) => {
      const cloud = this.clouds_[i];
      if (cloud?.show(p.x, p.outside ? ground : 0, p.y, p.outside, p.age + p.worn, hash2(p.seed, 5, 1), rig.place(p.seed), this.calm || p.low)) this.anySeen = true;
    });
  }

  /** The small flames that stand ready at the projectors that have power. */
  private pilots(show: Show): void {
    const { board, s } = this;
    if (!board?.b.leverDown) return;
    s.from(false);
    for (const [key, mount] of Object.entries(board.map.mount)) {
      const kit = mount && !mount.wrecked ? kitOf(mount.def) : null;
      if (!kit?.pilot) continue;
      const tile = Number(key);
      const v = show.mountView(tile);
      if (Number.isNaN(v.angle)) continue;
      this.flames.pilot(s, (tile % board.d.width) + 0.5, Math.floor(tile / board.d.width) + 0.5, v.angle, kit.pilot, smoothstep(0.5, 1, v.awake) * (1 - v.slack));
    }
  }

  /** What a gun breathes out: by night dark, or a neighbour's searchlight would make a white tuft of it. */
  private breath: Vec3 = SMOKE;

  private drawShot(p: Shot, ground: number): void {
    const { s } = this;
    const a = p.age;
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);
    const { flame, bullet, smoke, chips } = p.byHand ? RIFLE : TURRET;
    const calm = this.calm ? 0.45 : 1;
    const h = (i: number, k: number): number => hash2(i, p.seed, k);
    s.from(false);
    if (a < flame.life && !p.echo) {
      // No two flames are the same, or a row of guns looks stamped.
      const long = flame.long * (0.75 + 0.35 * h(1, 11)) * (0.8 + 0.2 * p.light);
      const k = (1 - smoothstep(0.35, 1, a / flame.life)) * calm * (0.7 + 0.3 * p.light);
      s.streak(p.x0 - ca * 0.06, p.h0, p.y0 - sa * 0.06, p.x0 + ca * long, p.h0, p.y0 + sa * long, flame.wide, flame.color[0] * k, flame.color[1] * k, flame.color[2] * k, SHAPE.flame);
    }
    // A breath of smoke at the muzzle: with many guns at work more of it would hide whom they fire at.
    if (a < smoke.life && !p.echo) for (let i = 0; i < smoke.n; i++) {
      const k = a / smoke.life;
      const d = 0.16 + i * 0.2 + a * 0.6;
      s.smoke(p.x0 + ca * d + (h(i, 7) - 0.5) * 0.14, p.h0 + 0.05 + k * 0.3, p.y0 + sa * d + (h(i, 8) - 0.5) * 0.14, smoke.size * (0.8 + k * 1.3), this.breath, 1, smoke.alpha * (1 - k) ** 1.4, p.seed + i, p.seed * 3 + i, 1);
    }
    // The casing falls out beside the barrel, away from the lamp.
    if (!p.byHand) {
      const back = PORT.ahead - BARREL.mouth;
      const side = PORT.side - BARREL.side;
      s.casing(p.x0 + ca * back - sa * side, WALL_H + PORT.up, p.y0 + sa * back + ca * side, WALL_H, p.angle + Math.sign(PORT.side) * 1.9, p.seed, a - 0.02, CASING.life, CASING.size);
    }
    const dx = p.x1 - p.x0;
    const dy = p.h1 - p.h0;
    const dz = p.y1 - p.y0;
    if (a < p.flight) {
      const way = Math.hypot(dx, dy, dz) || 1;
      const head = Math.min(1, a / p.flight + 0.25);
      const tail = Math.max(0, head - bullet.long / way);
      s.streak(p.x0 + dx * tail, p.h0 + dy * tail, p.y0 + dz * tail, p.x0 + dx * head, p.h0 + dy * head, p.y0 + dz * head, bullet.wide, ...bullet.color);
      return;
    }
    const b = a - p.flight;
    s.from(true);
    if (p.glances > 0.5) return this.drawGlance(p, b, ground);
    if (!p.byHand) return this.drawStrike(p, b, ground);
    if (p.hit) {
      const k = 0.5 * (1 - b / 0.06);
      if (b < 0.06) s.disc(p.x1, p.h1 + 0.1, p.y1, 0.36, 2 * k, 1.2 * k, 0.5 * k);
      // What it knocks off flies on the way the bullet went.
      for (let i = 0; i < chips; i++) s.fragment(p.x1, p.h1 + 0.12, p.y1, ground, p.seed, i, b, SPLINTERS, { angle: p.angle, spread: 1.7 });
    }
    // Stone dust from a body, or soil where a bullet went by.
    if (b < 0.45) {
      const k = b / 0.45;
      const i = 0;
      s.smoke(p.x1 + ca * b * 0.7 + (h(i, 9) - 0.5) * 0.24, p.h1 + 0.1 + k * 0.3, p.y1 + sa * b * 0.7 + (h(i, 10) - 0.5) * 0.24, (0.2 + k * 0.4) * 0.7, p.hit ? ASH : DUST, p.hit ? 2 : 1, 0.45 * (1 - k), p.seed + i, p.seed + i, 0.6);
    }
  }

  /** A turret's bullet is there: it ends on the body, or in the ground beside it. */
  private drawStrike(p: Shot, b: number, ground: number): void {
    const { s } = this;
    const h = (i: number, k: number): number => hash2(i, p.seed, k);
    const [ca, sa] = [Math.cos(p.angle), Math.sin(p.angle)];
    const back = p.angle + Math.PI;
    if (!p.hit) {
      // A short spurt of earth, leaning on the way the bullet went.
      if (b < 0.8) for (let i = 0; i < 3; i++) {
        const k = b / 0.8;
        const up = (0.28 + 0.2 * i) * (1 - (1 - k) ** 2.4);
        s.smoke(p.x1 + ca * up * 0.5 + (h(i, 9) - 0.5) * 0.14, ground + 0.08 + up, p.y1 + sa * up * 0.5 + (h(i, 10) - 0.5) * 0.14, 0.18 + 0.07 * i + 0.34 * k, DUST, 0.75 + 0.3 * h(i, 11), 0.6 * (1 - k) ** 1.4, p.seed + i, p.seed + i, 0.4);
      }
      for (let i = 0; i < 3; i++) s.fragment(p.x1, ground + 0.05, p.y1, ground, p.seed, i, b, SPURT, { angle: p.angle, spread: 2 });
      return;
    }
    const y = p.h1 + 0.12;
    if (b < STRIKE.life) {
      const k = (1 - b / STRIKE.life) ** 1.5 * (this.calm ? 0.6 : 1);
      s.disc(p.x1, y, p.y1, STRIKE.size * (0.55 + 0.45 * k), 3.4 * k, 2.1 * k, 0.85 * k);
    }
    for (let i = 0; i < STRIKE.sparks; i++) s.spark(p.x1, y, p.y1, back + (h(i, 12) - 0.5) * 2.8, 2.2 + 3 * h(i, 13), 1.4 + 1.8 * h(i, 14), b, 0.14 + 0.16 * h(i, 15), ground, 0.05, 3.4, 1.8, 0.55);
    for (let i = 0; i < TURRET.chips; i++) s.fragment(p.x1, y, p.y1, ground, p.seed, i, b, TORN, { angle: back, spread: 3.2 });
    if (b < 0.4) {
      const k = b / 0.4;
      s.smoke(p.x1 - ca * b * 0.6, y + k * 0.25, p.y1 - sa * b * 0.6, 0.18 + k * 0.36, ASH, 2, 0.45 * (1 - k), p.seed, p.seed, 0.6);
    }
  }

  /** A bullet that a hard shell turns aside: a short pale spark that flies on past it, and one chip. */
  private drawGlance(p: Shot, b: number, ground: number): void {
    const { s } = this;
    const side = hash2(p.seed, 4, 3) > 0.5 ? 1 : -1;
    const y = p.h1 + 0.2;
    if (b < 0.05) s.disc(p.x1, y, p.y1, 0.2, 1.5 * (1 - b / 0.05), 1.5 * (1 - b / 0.05), 1.4 * (1 - b / 0.05));
    if (b < GLANCE.life) {
      const k = 1 - b / GLANCE.life;
      const a = p.angle + side * (0.5 + 0.7 * hash2(p.seed, 5, 3));
      const [from, to] = [b * GLANCE.speed, b * GLANCE.speed + GLANCE.long * k];
      s.streak(p.x1 + Math.cos(a) * from, y + from * 0.25, p.y1 + Math.sin(a) * from, p.x1 + Math.cos(a) * to, y + to * 0.25, p.y1 + Math.sin(a) * to, 0.075, 2 * k, 1.95 * k, 1.8 * k);
    }
    s.fragment(p.x1, y, p.y1, ground, p.seed, 0, b, CHIP, { angle: p.angle - side * 1.8, spread: 1 });
  }

  /** A mortar's thump: a short tongue of flame out of the tube, and dust pressed out from under the mount all round. */
  private drawThump(p: Thump): void {
    const { s } = this;
    const a = p.age;
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);
    const x = p.x + ca * MOUTH.ahead;
    const z = p.y + sa * MOUTH.ahead;
    const y = WALL_H + MOUTH.up;
    s.from(false);
    if (a < 0.12) {
      const k = (1 - smoothstep(0.25, 1, a / 0.12)) * (this.calm ? 0.45 : 1) * (0.5 + 0.5 * p.k);
      s.disc(x, y + 0.1, z, 0.7, 2.6 * k, 1.5 * k, 0.6 * k);
      s.streak(x, y, z, x + ca * Math.sin(MOUTH.lean) * TONGUE, y + Math.cos(MOUTH.lean) * TONGUE, z + sa * Math.sin(MOUTH.lean) * TONGUE, 0.62, 4 * k, 2.4 * k, 0.9 * k, SHAPE.flame);
    }
    if (a < 0.5) for (let i = 0; i < 10; i++) {
      const k = a / 0.5;
      const r = (i / 10) * TAU + hash2(i, 13, 5) * 0.4;
      const d = 0.42 + 0.42 * (1 - (1 - k) ** 2);
      s.smoke(p.x + Math.cos(r) * d, WALL_H + 0.08 + k * 0.06, p.y + Math.sin(r) * d, 0.2 + k * 0.26, DUST, 1.1, 0.5 * (1 - k) ** 1.3, r, i + 0.5, 0.3);
    }
    if (a < 0.9) for (let i = 0; i < 4; i++) {
      const k = a / 0.9;
      const d = 0.15 + a * (0.5 + 0.3 * i);
      s.smoke(x + ca * d + (hash2(i, 11, 5) - 0.5) * 0.25, y + 0.15 + k * 0.8, z + sa * d + (hash2(i, 12, 5) - 0.5) * 0.25, 0.4 + k * 0.7, SMOKE, 1, 0.42 * Math.min(1, a / 0.04) * (1 - k) ** 1.5, i + k, i + 0.5, 1);
    }
  }

  /** A shell lands: earth and iron fly, then the baked fire and its black smoke stand over the place. */
  private drawBlast(p: Blast, level: number): void {
    const { s } = this;
    const a = p.age;
    const ground = p.outside ? level : 0;
    const h = (i: number, k: number): number => hash2(i, p.seed, k);
    s.from(p.outside);
    const dark = 0.75 * Math.min(1, a / 0.4) * Math.max(0, 1 - a / 40);
    // Where weapons on trial stand, it lies among their marks and keeps to the same rules.
    if (this.scars && p.outside) this.scars.put(p, a, p.x, p.y, 1.4, 1.316, 0, p.bare ? 0 : dark, SPOT, h(3, 9));
    else if (!p.bare) s.mark(p.x, ground, p.y, 2.8, dark, h(3, 9));
    if (a > 3.2) return;
    for (let i = 0; i < 16; i++) s.fragment(p.x, ground + 0.2, p.y, ground, p.seed, i, a - 0.02, CLODS);
    for (let i = 0; i < 7; i++) s.fragment(p.x, ground + 0.3, p.y, ground, p.seed + 0.5, i, a, IRON);
    if (a < 0.7) for (let i = 0; i < 9; i++) s.spark(p.x, ground + 0.5, p.y, h(i, 31) * TAU, 4 + h(i, 32) * 7, 2 + h(i, 33) * 4, a, 0.25 + h(i, 34) * 0.4, ground, 0.07, 3.4, 1.7, 0.45);
    // The ground bursts open: jets of soil, thrown out faster than the fire grows, and gone when it has.
    if (a < 0.55) for (let i = 0; i < 12; i++) {
      const k = a / 0.55;
      const r = (Math.floor(i / 2) / 6) * TAU + h(Math.floor(i / 2), 35) * 0.9;
      const d = (0.5 + 2.1 * (1 - (1 - k) ** 3)) * (i % 2 ? 0.72 : 1) * (0.75 + 0.4 * h(i, 36));
      s.smoke(p.x + Math.cos(r) * d, ground + 0.25 + 0.7 * k * (1 - k), p.y + Math.sin(r) * d, 0.4 + k * 0.55, SOIL, 0.7 + 0.4 * h(i, 37), 0.95 * smoothstep(0, 0.12, a) * (1 - k) ** 0.9, r, i + p.seed, 0.2);
    }
    // What falls back lies round the foot of the smoke for a moment.
    if (a > 0.15 && a < 1.7) for (let i = 0; i < 7; i++) {
      const k = (a - 0.15) / 1.55;
      const r = (i / 7) * TAU + h(i, 38);
      const d = 1.35 + 0.6 * k * (0.7 + 0.5 * h(i, 39));
      s.smoke(p.x + Math.cos(r) * d, ground + 0.18 + k * 0.2, p.y + Math.sin(r) * d, 0.6 + k * 0.7, SOIL, 1, 0.34 * Math.min(1, k * 8) * (1 - k) ** 1.3, r, i + p.seed, 0.3);
    }
    if (this.bake) return;
    // The painted stand-in for the baked fire.
    const dim = this.calm ? 0.4 : 1;
    if (a < 0.7) for (let i = 0; i < 10; i++) {
      const r = hash2(i, p.seed, 21) * TAU;
      const d = (0.2 + hash2(i, p.seed, 22) * 0.8) * Math.min(1, a / 0.18) * 1.2;
      const k = (1 - a / 0.7) ** 1.5 * dim;
      s.fire(p.x + Math.cos(r) * d, ground + 0.45 + a * 1.5, p.y + Math.sin(r) * d, 0.5 + hash2(i, p.seed, 23) * 0.55 + a * 1.3, 2.8 * k, (1.4 + hash2(i, p.seed, 24) * 0.5) * k, 0.45 * k, 0.9 * k, r + a * 2, i);
    }
    if (a < 3) for (let i = 0; i < 13; i++) {
      const r = hash2(i, p.seed, 41) * TAU;
      const d = hash2(i, p.seed, 42) * 1.3;
      const k = a / 3;
      s.smoke(p.x + Math.cos(r) * d * (0.5 + k), ground + 0.6 + k * 2.2, p.y + Math.sin(r) * d * (0.5 + k), (0.9 + k * 2) * (0.6 + 0.6 * hash2(i, p.seed, 44)), SOOT, 0.25 + 1.1 * hash2(i, p.seed, 43) ** 2, 0.62 * Math.min(1, a / 0.12) * (1 - k) ** 1.3, r + k, i + p.seed, 1);
    }
  }

  /** A few puffs that spread from a place and thin out. */
  private cloud(p: Happening, n: number, life: number, spread: number, size: number, grow: number, rise: number, color: Vec3, alpha: number, tone = 1): void {
    if (p.age > life) return;
    const k = p.age / life;
    const out = Math.min(1, p.age / (life * 0.25));
    for (let i = 0; i < n; i++) {
      const h = (q: number): number => hash2(i, p.seed, q);
      const r = h(51) * TAU;
      const d = h(52) * spread * (0.4 + 0.6 * out + 0.4 * k);
      this.s.smoke(p.x + Math.cos(r) * d, p.h + 0.25 + k * rise, p.y + Math.sin(r) * d, (size + k * grow) * (0.7 + h(53) * 0.6), color, tone * (0.8 + h(54) * 0.4), alpha * (1 - k) ** 1.2 * Math.min(1, p.age / 0.06), r, i + p.seed, 1);
    }
  }

  /** A shockwave: a dull puff at the muzzle, and the dust it sweeps off the ground in a widening front. The air itself is gl/bend.ts. */
  private drawWave(p: Wave, ground: number, sun: number): void {
    const { s } = this;
    const dust = SWEPT.night.map((v, i) => v + ((SWEPT.day[i] as number) - v) * sun) as [number, number, number];
    const a = p.age;
    const h = (i: number, k: number): number => hash2(i, p.seed, k);
    const at = (i: number, n: number): number => p.angle + p.half * (((i + 0.5) / n) * 2 - 1) * 0.94;
    s.from(false);
    if (a < 0.55) for (let i = 0; i < 5; i++) {
      const k = a / 0.55;
      const d = 0.1 + (0.35 + 0.3 * i) * (1 - (1 - k) ** 3);
      const side = (h(i, 51) - 0.5) * d;
      s.smoke(p.x + Math.cos(p.angle) * d - Math.sin(p.angle) * side, STEP_H + 0.65, p.y + Math.sin(p.angle) * d + Math.cos(p.angle) * side, 0.24 + k * 0.6, SMOKE, 1.1, 0.4 * (1 - k) ** 1.4, i, i + p.seed, 0.6);
    }
    s.from(true);
    // The front rolls the dust up before it. When it has run out the dust stands a moment and thins.
    const far = waveFront(a, p.reach);
    const over = Math.max(0, a - 0.3);
    if (over < 0.6) for (let i = 0; i < 20; i++) {
      const r = at(i, 20) + (h(i, 52) - 0.5) * 0.08;
      const d = far * (0.9 + 0.1 * h(i, 53)) + over * 0.35;
      const k = over / 0.6;
      const x = p.x + Math.cos(r) * d;
      const y = p.y + Math.sin(r) * d;
      const up = ground + 0.22 + k * 0.25;
      const size = 0.3 + (0.45 * far) / p.reach + k * 0.55;
      const thick = 0.5 * smoothstep(0.7, 1.7, far) * (1 - k) ** 2;
      s.smoke(x, up, y, size, dust, 1.05 + 0.25 * h(i, 54), thick, r + a * 3, i + p.seed, 0.4);
      if (sun < 0.9) s.fire(x, up, y, size, SWEPT.seen[0] * (1 - sun), SWEPT.seen[1] * (1 - sun), SWEPT.seen[2] * (1 - sun), thick, r + a * 3, i + p.seed);
    }
    // What it leaves behind on its way: thin streaks of dust that still drift outward.
    for (let i = 0; i < 16; i++) {
      const r = at(i, 16) + (h(i, 55) - 0.5) * 0.1;
      const from = 1.1 + h(i, 56) * (p.reach - 1.6);
      const b = a - 0.42 * (1 - (1 - from / p.reach) ** (1 / 2.2));
      if (b < 0 || b > 0.7) continue;
      const k = b / 0.7;
      const d = from + 0.7 * (1 - (1 - k) ** 3);
      s.smoke(p.x + Math.cos(r) * d, ground + 0.12 + k * 0.12, p.y + Math.sin(r) * d, 0.35 + k * 0.5, dust, 1, 0.28 * (1 - k) ** 1.5, r, i + p.seed, 0.4);
    }
    for (let i = 0; i < 12; i++) s.fragment(p.x + Math.cos(at(i, 12)) * 1.4, ground + 0.05, p.y + Math.sin(at(i, 12)) * 1.4, ground, p.seed, i, a - 0.08, GRAVEL, { angle: at(i, 12), spread: 0.3 });
  }

  private drawHappening(p: Happening, ground: number): void {
    const { s } = this;
    const a = p.age;
    const floor = p.outside ? ground : p.h;
    s.from(p.outside);
    switch (p.kind) {
      case 'death':
        if (a < 0) break;
        {
          const burnt = (p.heat ?? 0) > CHARRED.from;
          const kind = p.heavy ? PLATES : p.power > 0 ? THROWN : BODY;
          const pieces: Burst = burnt ? { ...kind, hot: CHARRED.hot, glow: CHARRED.glow, color: p.heavy ? kind.color : CHARRED.color } : kind;
          for (let i = 0; i < (p.heavy ? 2 * PIECES : PIECES); i++) s.fragment(p.x, floor + 0.12 + 0.05 * (i % 5), p.y, floor, p.seed, i, a, pieces, (i % 3 && !p.heavy) || p.power > 0 ? { angle: p.angle, spread: 2 } : undefined);
          // Heavy ones press the ash out from under them as they fall.
          if (p.heavy) this.cloud(p, 9, 1.5, 0.62, 0.4, 0.95, 0.25, ASH, 0.75);
          else this.cloud(p, 5, 1, 0.4, 0.3, 0.65, 0.25, ASH, 0.7);
          if (burnt && a < 0.9) for (let i = 0; i < 6; i++) s.spark(p.x + (hash2(i, p.seed, 71) - 0.5) * 0.5, floor + 0.3, p.y + (hash2(i, p.seed, 72) - 0.5) * 0.5, hash2(i, p.seed, 73) * TAU, 0.4 + 0.9 * hash2(i, p.seed, 74), 1.4 + 1.6 * hash2(i, p.seed, 75), a, 0.45 + 0.45 * hash2(i, p.seed, 76), floor, 0.05, 2.6, 1, 0.22);
        }
        break;
      case 'strike':
        // Struck from outside: chips and dust fly back at the strikers, sparks from the plate.
        s.from(true);
        this.cloud(p, Math.min(7, 2 + Math.round(p.power)), 0.75, 0.3 + p.power * 0.04, 0.26 + p.power * 0.03, 0.55, 0.4, DUST, 0.5);
        for (let i = 0; i < Math.min(5, 1 + p.power); i++) s.fragment(p.x, 0.5, p.y, ground, p.seed, i, a, CHIPS, { angle: p.angle, spread: 1.6 });
        for (let i = 0; i < 2 + Math.min(4, p.power); i++) s.spark(p.x, 0.55, p.y, p.angle + (hash2(i, p.seed, 61) - 0.5) * 2, 2 + hash2(i, p.seed, 62) * 3.5, 1.5, a, 0.25, ground, 0.05, 2.6, 1.8, 0.9);
        break;
      case 'wreck': {
        s.from(false);
        for (let i = 0; i < 36; i++) s.fragment(p.x, 0.6, p.y, 0, p.seed, i, a, WALL_STONES);
        this.cloud(p, 18, 2.8, 1.3, 0.8, 2.1, 1.5, DUST, 0.55);
        // The hole keeps shedding dust for a while: it shows the light that leaks through.
        const haze = Math.min(1, a / 1.5) * Math.max(0, 1 - a / LIFE.wreck);
        for (let i = 0; i < 6; i++) {
          const u = this.now / 2.6 + i / 6;
          const k = u - Math.floor(u);
          const id = Math.floor(u) * 6 + i + p.seed;
          s.smoke(p.x + (hash2(id, 1, 95) - 0.5) * 1.1, 0.25 + k * 0.7, p.y + (hash2(id, 2, 95) - 0.5) * 1.1, 0.6 + k * 1.2, DUST, 1, 0.3 * haze * Math.sin(k * Math.PI), id, id, 0.5);
        }
        // A cut line spits sparks a few times.
        const [b, k] = burst(p);
        if (k > 0) for (let i = 0; i < 12; i++) s.spark(p.x, WALL_H - 0.15, p.y, hash2(i, p.seed, 99) * TAU, 1.8 + hash2(i, p.seed, 100) * 3.6, 0.8 + hash2(i, p.seed, 101) * 2.6, b, 0.25 + hash2(i, p.seed, 98) * 0.4, 0, 0.07, 4.2 * k, 5.4 * k, 7.4 * k);
        break;
      }
      case 'fell':
        this.cloud(p, 5, 1, 0.4, 0.35, 0.6, 0.2, DUST, 0.45);
        break;
      case 'built':
        this.cloud(p, 6, 1, 0.5, 0.35, 0.7, 0.4, DUST, 0.4);
        for (let i = 0; i < 6; i++) s.spark(p.x, p.h + 0.4, p.y, hash2(i, p.seed, 61) * TAU, 1.5 + hash2(i, p.seed, 62) * 2, 1.6, a, 0.4, p.h, 0.05, 2.6, 1.9, 0.9);
        break;
      case 'settled': {
        // Pressed out low on all sides, and gone soon.
        const k = Math.min(1, a / 0.9);
        s.from(false);
        for (let i = 0; i < 12; i++) {
          const r = (i + 0.6 * hash2(i, p.seed, 51)) * (TAU / 12);
          const d = 0.42 + 0.5 * (1 - (1 - k) ** 3) * (0.7 + 0.6 * hash2(i, p.seed, 52));
          s.smoke(p.x + Math.cos(r) * d, p.h + 0.12 + k * 0.15, p.y + Math.sin(r) * d, 0.2 + k * 0.42, DUST, 0.9, 0.42 * (1 - k) ** 1.4 * Math.min(1, a / 0.05), r, i + p.seed, 0.6);
        }
        break;
      }
      case 'work':
        for (let i = 0; i < 4; i++) s.spark(p.x, p.h + 0.4, p.y, p.angle + (hash2(i, p.seed, 61) - 0.5) * 3, 1 + hash2(i, p.seed, 62) * 2.2, 1.2 + hash2(i, p.seed, 63), a, 0.3 + hash2(i, p.seed, 64) * 0.2, p.h, 0.045, 3, 2, 0.8);
        break;
      case 'dig':
        this.cloud(p, 2, 0.6, 0.18, 0.18, 0.35, 0.25, DUST, 0.4);
        for (let i = 0; i < 2; i++) s.fragment(p.x, floor + 0.3, p.y, floor, p.seed, i, a, CHIPS, { angle: p.angle, spread: 1.6 });
        break;
      case 'dug': {
        const pieces: Burst = { ...CRUMBS, color: p.color ?? DUST };
        for (let i = 0; i < 14; i++) s.fragment(p.x, floor + 0.3, p.y, floor, p.seed, i, a, pieces);
        this.cloud(p, 8, 1.4, 0.5, 0.45, 1, 0.5, DUST, 0.5);
        break;
      }
      case 'crushed':
        for (let i = 0; i < 9; i++) s.fragment(p.x, floor + 0.3, p.y, floor, p.seed, i, a, BOULDERS);
        for (let i = 9; i < 28; i++) s.fragment(p.x, floor + 0.35, p.y, floor, p.seed, i, a, GRIT);
        this.cloud(p, 10, 1.7, 0.7, 0.5, 1.3, 0.6, DUST, 0.5);
        break;
      case 'made':
        this.cloud(p, 3, 0.9, 0.35, 0.3, 0.6, 0.5, DUST, 0.35);
        for (let i = 0; i < 3; i++) s.fragment(p.x, p.h + 0.5, p.y, p.h, p.seed, i, a, ORE_CHIPS);
        break;
      case 'woke':
        for (let i = 0; i < 4; i++) s.spark(p.x, WALL_H + 0.45, p.y, hash2(i, p.seed, 61) * TAU, 1.5 + hash2(i, p.seed, 62) * 2.6, 1 + hash2(i, p.seed, 63) * 1.6, a, 0.3 + hash2(i, p.seed, 64) * 0.3, WALL_H, 0.055, 3, 4, 5.6);
        break;
      case 'anchor': {
        // A foot lands: the soil is pressed dark and a ring of dust rolls out and settles.
        s.from(true);
        s.mark(p.x, ground, p.y, 1.7, 0.4 * Math.max(0, 1 - a / 2), hash2(p.seed, 4, 9));
        const k = Math.min(1, a / 1.6);
        if (k < 1) for (let i = 0; i < 12; i++) {
          const r = (i / 12) * TAU + hash2(i, p.seed, 91) * 0.5;
          const d = 0.4 + (1 - (1 - k) ** 2) * (0.9 + hash2(i, p.seed, 92) * 0.7);
          s.smoke(p.x + Math.cos(r) * d, ground + 0.15 + k * 0.35, p.y + Math.sin(r) * d, 0.5 + k * 1.1, DUST, 1, 0.5 * (1 - k) ** 1.3 * Math.min(1, k * 10), r, i + p.seed, 0.4);
        }
        break;
      }
      case 'lever':
        break;
    }
  }

  /**
   * A faint red halo around the eyes of every monster: in the dark it makes one creature of two points. On the hull it
   * is stronger, and there by day, too: they must be found among the goods and the devices.
   */
  private eyeGlow(show: Show, ground: number, eyes: number, aboard: ReadonlyMap<number, number>): void {
    const { s } = this;
    let left = 220;
    for (const [id, m] of show.monsters) {
      if (m.blink < 0 || (m.held?.eyes ?? 1) < 0.5 || left-- <= 0) continue;
      const floor = aboard.get(id);
      s.from(floor === undefined);
      if (floor !== undefined) {
        // Its own claws and the goods around it would hide the model's eyes.
        const ca = Math.cos(m.want);
        const sa = Math.sin(m.want);
        const y = floor + 0.62;
        s.disc(m.x + ca * 0.22, y, m.y + sa * 0.22, 0.5, ABOARD_EYES, ABOARD_EYES * 0.07, ABOARD_EYES * 0.03);
        for (const side of [-0.075, 0.075]) s.disc(m.x + ca * 0.25 - sa * side, y, m.y + sa * 0.25 + ca * side, 0.14, 2.6, 0.4, 0.18);
        continue;
      }
      if (eyes > 0) s.disc(m.x + (m.held?.dx ?? 0) + Math.cos(m.want) * 0.2, ground + 0.45 + (m.held?.up ?? 0), m.y + (m.held?.dy ?? 0) + Math.sin(m.want) * 0.2, 0.55, 0.036 * eyes, 0.005 * eyes, 0.0015 * eyes);
    }
  }

  /** The swarm raises dust. It has no light of its own, so at night it shows only where a beam or a blast reaches it. */
  private swarmDust(show: Show, ground: number): void {
    const { s } = this;
    s.from(true);
    let left = 160;
    for (const [id, m] of show.monsters) {
      if ((m.act !== 'walk' && m.act !== 'push') || m.held || left-- <= 0) continue;
      const n = m.act === 'walk' && show.monsters.size < 90 ? 2 : 1;
      const v = m.act === 'walk' ? 2 : 0.2;
      for (let i = 0; i < n; i++) {
        const u = this.now / 0.9 + hash2(id, i, 61);
        const k = u - Math.floor(u);
        const seed = Math.floor(u) * 7 + id + i * 3;
        const back = 0.25 + v * k * 0.9;
        s.smoke(m.x - Math.cos(m.angle) * back + (hash2(seed, 1, 62) - 0.5) * 0.5 - this.pace.x * k * 0.9, ground + 0.12 + k * 0.55, m.y - Math.sin(m.angle) * back + (hash2(seed, 2, 62) - 0.5) * 0.5 - this.pace.y * k * 0.9, 0.4 + k * 0.9, DUST, 1, 0.3 * Math.min(1, k * 9) * (1 - k), seed, seed, 0.3);
      }
    }
  }

  /** Warm air over the heart, always, and what rises from things on the deck. While the machine drives: exhaust that trails back and dust behind every pod. */
  private machineDust(machine: Rig, ground: number): void {
    const { s, now } = this;
    const { x: vx, y: vy, speed } = this.pace;
    s.from(false);
    for (let i = 0; i < 4; i++) {
      const u = now / 4.5 + i / 4;
      const k = u - Math.floor(u);
      const seed = Math.floor(u) * 4 + i;
      s.smoke(machine.heart.x + machine.eye + (hash2(seed, 1, 81) - 0.5) * 0.9, 1 + k * 1.3, machine.heart.y + (hash2(seed, 2, 81) - 0.5) * 0.9, 1 + k * 1.2, SMOKE, 1.2, 0.1 * Math.sin(k * Math.PI), seed, seed, 1);
    }
    for (const { of, words } of machine.airs) of.air?.(s, words, now);
    if (speed < 0.05) return;
    // While it brakes the plumes thin out: the dust settles.
    const thin = Math.min(1, speed / 0.6);
    // The way it drives.
    const [ux, uy] = [vx / speed, vy / speed];
    s.from(true);
    machine.exhausts.forEach((e, n) => {
      for (let i = 0; i < 20; i++) {
        const life = 3.6;
        const u = now / life + i / 20 + n * 0.37;
        const k = u - Math.floor(u);
        const seed = Math.floor(u) * 20 + i;
        const j = (hash2(seed, n, 61) - 0.5) * 1.3 * k;
        // Where the wind would blow it over the base, the pipe pushes it out past the hull first.
        const out = 3.4 * (1 - (1 - k) ** 2) * Math.max(0, ux * e.out[0] + uy * e.out[1]);
        s.smoke(e.x - vx * k * life * 0.8 - uy * j + e.out[0] * out, 1 + k * 1.9, e.z - vy * k * life * 0.8 + ux * j + e.out[1] * out, 0.45 + k * 2.3, EXHAUST, 0.75 + hash2(seed, n, 62) * 0.5, 0.75 * thin * Math.min(1, k * 30) * (1 - k) ** 1.1, seed, seed, 1);
      }
    });
    machine.pods.forEach((p, n) => {
      const life = 1.9;
      for (let i = 0; i < 12; i++) {
        const u = now / life + i / 12 + n * 0.21;
        const k = u - Math.floor(u);
        const seed = Math.floor(u) * 12 + i;
        const j = (hash2(seed, n, 71) - 0.5) * (POD.wid + 0.3);
        // Thrown up behind the pod; once in the air it stays with the world. A thinner spray where the belts bite the ground.
        const back = POD.len / 2 - 0.1 + speed * k * life * 0.9;
        const bow = POD.len / 2 - speed * k * life * 0.9;
        s.smoke(p.x - ux * back - uy * j, ground + 0.25 + k * 0.7, p.z - uy * back + ux * j, 0.55 + k * 1.9, DUST, 1, 0.52 * thin * Math.min(1, k * 19) * (1 - k), seed, seed, 0.4);
        if (i % 2 === 0) s.smoke(p.x + ux * bow - uy * j * 1.3, ground + 0.2 + k * 0.5, p.z + uy * bow + ux * j * 1.3, (0.55 + k * 1.9) * 0.7, DUST, 1, 0.3 * thin * Math.min(1, k * 19) * (1 - k), seed + 5, seed + 5, 0.4);
      }
    });
  }

  /** Seconds since somebody was given all great flashes; null = nobody has them now. */
  get reserved(): number | null {
    const now = this.time();
    return now < this.held.until ? now - this.held.from : null;
  }

  invite(make: (stage: Stage) => Guest, scene: THREE.Scene, renderer: THREE.WebGLRenderer, quality: Quality): Guest {
    this.soil ??= new Soil(scene, renderer, quality);
    this.scars ??= new Scars(scene, this.soil);
    this.soot ??= new Soot(scene, this.soil.land.uniforms);
    // Each has scenes of its own within the two: so everybody can tell whose a thing is (gl/veil.ts).
    const nest = (outer: THREE.Scene): THREE.Scene => {
      // Those of guests that have left are empty.
      for (const o of [...outer.children]) if (o.userData.owner > this.guests.length) o.removeFromParent();
      const own = new THREE.Scene();
      own.userData.owner = this.guests.length + 1;
      outer.add(own);
      return own;
    };
    const guest = make({
      soil: this.soil, scars: this.scars, scene: nest(scene), over: nest(this.over), renderer, quality, jolt: this.jolt, flash: () => this.bigFlash(), spared: this.flames.spared,
      shove: (blow, dx, dy) => this.jolt.hit(blow, dx, dy), quake: (k) => this.jolt.tremor(this.guests.indexOf(guest) + 1, k),
      hold: (seconds) => {
        const now = this.time(), by = this.guests.indexOf(guest) + 1, still = this.held.by === by && now < this.held.until;
        this.held = { by, from: still ? this.held.from : now, until: now + seconds };
      },
    });
    this.guests.push(guest);
    return guest;
  }

  /** What is laid over the finished picture, or null. */
  clouds(): THREE.Scene | null {
    return this.anySeen ? this.over : null;
  }

  dispose(): void {
    this.gone = true;
    for (const g of this.guests) g.dispose();
    this.soil?.dispose();
    this.scars?.dispose();
    this.soot?.dispose();
    this.s.dispose();
    this.motes.dispose();
    for (const c of this.clouds_) c.dispose();
    for (const c of this.bends) c.dispose();
    this.clouds_ = [];
    this.flames.dispose();
    this.bake?.dispose();
    this.bake = null;
  }
}

/** Sparks from a cut line, a few times after a wall has fallen: seconds since the last burst, and its strength. */
function burst(p: Happening): [number, number] {
  for (const [at, k] of [[5.2, 0.5], [2.4, 0.7], [0.7, 1]] as const) if (p.age >= at) return p.age < at + 0.65 ? [p.age - at, k] : [0, 0];
  return [0, 0];
}

const flown = (s: { start: number; land: number }, tick: number): number => Math.max(0, Math.min(1, (tick - s.start) / Math.max(1, s.land - s.start)));
const _c = new THREE.Color();
