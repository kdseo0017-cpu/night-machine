/**
 * The multiple rocket launcher, on trial: its loading, its salvo, the fire that a steel plate throws up behind it,
 * what each shot drives out of its tube, the rockets on their way and where they strike. For looking only (tools/range/packs/fire.ts):
 * every number here is about the picture. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import type { Show } from '../../show';
import { GROUND_Y, WALL_H } from '../dims';
import type { Guest, Stage } from '../fx';
import { loadBake } from '../gl/baked';
import { Haze } from './haze';
import type { LightRig } from '../lights';
import type { RigSet } from '../models';
import { build, HATCH, LONG, pose, poseRim, poseRocket, SEATS, TUBES } from '../models/kit/rockets.js';
import { hash2, smoothstep } from '../noise';
import { buildModel, litRig } from '../stamp';
import type { Burst, Strokes } from '../strokes';
import { FLASH, type Tier } from '../tiers';
import { Plumes, type Plume, type PlumeLook } from './plumes';
import { PUSHES, setPushes, type Push } from './push';
import { wind } from '../gl/wind';
import { SmokeShade } from './shade';
import { Spikes } from './spikes';
import { along, Trails, type P3, type Way } from './trails';

const TAU = Math.PI * 2;
const ROCKETS = 12;
const EACH = 1;
/** Seconds until all are in their tubes and the pods lie drawn in again. */
const LOADED = ROCKETS * EACH + 0.55;
const APART = 0.15;
const SALVO = ROCKETS * APART;

/** What a weapon on trial does to those around it. */
export interface Harm {
  strike(who: readonly { id: number; angle: number; thrown: number; heat: number }[]): void;
  shove(from: { x: number; y: number }, reach: number, far: number, seconds: number): void;
  play(sound: string, at: { x: number; y: number }, power?: number): void;
}
export interface Post {
  x: number;
  y: number;
  angle: number;
  /** Whether a steel plate behind it throws its fire back and up; without one nothing comes out behind. */
  plate?: boolean;
}

/** Which tube fires when: the pods take turns, left and right, each to and fro across its own six. */
const ORDER = [9, 6, 4, 11, 1, 7, 8, 2, 5, 10, 0, 3] as const;
/** The last so many come down almost together, deepest in the crowd: the peak of the salvo. */
const PEAK = 3;
/** The three that are computed in one gas (GROUP) and strike the thick mass: every fourth, the last one the peak. */
const TOGETHER = [3, 7, 11] as const;
const COURSE = {
  /** Seconds from the alarm to the first shot, in which the pods are lifted, from the last shot until they lie down again and until they are loaded, in which they lie down, and in which they slide out or in. */
  before: 1.3, rises: 1.15, stands: 0.9, after: 3.2, sinks: 1.4, draws: 0.8,
  /** Under 1 = a rocket is fast at once; the share of its way on which its motor burns. */
  ease: 0.7, burns: 0.98,
  /** Its way is nearly straight: where its two holds lie on the line (the nearer the last to the middle, the faster the blow), how far the first one still follows the tube, and how much higher they are (tiles). */
  holds: [0.3, 0.56], tube: 0.35, high: [0.5, 0.35], trail: { wide: 0.46, life: 1.1, thick: 1, flame: 2.6, hold: 0.12, pale: 1.7, wild: 1 },
  /** Seconds on the way: the last ones, and the others from, to. */
  late: [0.56, 0.46, 0.36], flight: [0.38, 0.52],
} as const;
/** Where they may strike: tiles ahead of the launcher, half the angle of the fan before it; the thick mass is what lies within so many tiles of its middle. [Angle: ops, for testing] */
const FAN = { near: 5, far: 15.5, half: Math.PI / 3, mass: 4.2 } as const;
/** The steel plate behind the tubes throws their fire back and steeply up: it stands over the launcher, and nowhere further in over the wall than `over` tiles. It burns as one body and swells a little with each shot. One lamp for the whole salvo, over the plate or, without it, before the tubes. */
const JETS = { bake: 'plate', over: -3.6, gone: 2.4, swell: 0.15, scale: 0.68, askew: 0.08, bright: 0.85, lamp: { back: -0.5, front: 1.5, up: 2.7, reach: 9.5, k: 20 } };
/** What each shot drives out of its tube: a short white-yellow jet, then smoke. Tiles that it may lie in over the wall, how much each differs in size and way, seconds; by day it is so much thinner after half a second, or it would hide who comes at the wall. */
const MOUTH = { bakes: ['mouth', 'mouthb'], over: -1.2, scale: [0.85, 1.35], askew: 0.4, lasts: 1.1, clears: [0.3, 1.1], thick: 0.8, byDay: 0.33 } as const;
/** Seconds a rim glows after its shot. */
const RIM = 0.45;
/**
 * The air over the field (haze.ts). Every blow pushes it; only some waves are strong enough to be seen: every third one, and most of all the last three.
 * Tiles that its maps cover for one launcher and for more, how much of the dust is seen by night and by day.
 */
const FIELD_AIR = { one: 36, all: 46, ahead: 8, weak: 0.5, seen: 0.95, late: 1.5, thick: [1, 0.8], atNight: 1.2 } as const;

const EXHAUST: PlumeLook = { carried: 0.6, ignite: 0, burn: [1.75, 2.15], thin: [1.75, 2.35], fire: 0.09, toe: [30, 30], inner: 0.4, calm: { fire: 0.4, shift: 0.1 }, soot: [0.085, 0.079, 0.071], pale: [0.2, 0.16, 0.12], shift: -0.1 };
const PUFF: PlumeLook = { carried: 0.6, ignite: 0, burn: [0.12, 0.4], thin: [50, 60], fire: 0.2, toe: [3, 3], inner: 0.3, calm: { fire: 0.4, shift: 0.1 }, soot: [0.1, 0.092, 0.08], pale: [0.4, 0.34, 0.27] };
/**
 * Each strikes like the great fire of the thermobaric gun, less than half as wide, but at a slant: `slant` and
 * `slantb` are two computations of it, in which the fire goes ahead and aside in uneven tongues. Seconds here are those of the bake; its smoke thins in real seconds (`STRIKES.clears`), so `thin` never comes.
 */
const STRIKE: PlumeLook = { ignite: 0.9, burn: [1.1, 3], thin: [50, 60], fire: 0.36, toe: [15, 46], even: [0.8, 2.2], inner: 0.13, calm: { fire: 0.17, shift: 0.14 }, soot: [0.05, 0.045, 0.041], pale: [0.17, 0.125, 0.085], shift: -0.1, late: { from: 1.9, to: 3.4, ember: 0.12, grey: 1.3 }, leaves: { over: [[0, 0]], wide: 8, lean: [0.24, -0.11] }, ragged: 3 };
const STRIKES = { bakes: ['slant', 'slantb'], scale: [0.2, 0.27], peak: 1.2, first: 5, sooner: 0.27, pace: 1.3, rush: 0.4, clears: [0.9, 5.1], stands: [3, 7.5], kill: 2.3, shove: 4.6, atNight: 3.6, askew: 0.45 } as const;
/** Three blows, 0.6 s apart, computed in ONE gas: the fires of the later ones grow into the smoke of the earlier ones and shove it. Where they fall (tiles of the bake, along the flight and across it), seconds of the bake between them. */
const TRIO: PlumeLook = { ...STRIKE, soot: [0.032, 0.028, 0.025], burn: [4.2, 6], toe: [15, 34], even: [1, 4], late: { from: 3.6, to: 5.4, ember: 0.12, grey: 1.3 }, several: true, ragged: 5, leaves: { over: [[-3.4, -6.5], [2, 6]], wide: 5.6, lean: [0.24, -0.11] }, box: [21.5, 17, 7] };
const GROUP = { bake: 'trio', at: [[-3, -5.5], [1.5, 5], [0.5, -0.5]], apart: 0.6, scale: 0.34, clears: [3.6, 7.6] } as const;
/** Two blows beside each other, one right after the other, are two flashes on one spot: within so many shots and tiles they count against each other. */
const BESIDE = { shots: 5, tiles: 7 } as const;
/**
 * The places stay, only who goes first changes: blows that follow each other closely shall lie far apart, those of the three that are computed
 * together among them. The first `early` of the others change places among themselves, and so do the rest, which belong to the peak.
 */
function apartInTime(places: { x: number; y: number }[], early: number): void {
  const free = places.map((_, i) => i).filter((i) => !group(i));
  const near = (i: number, k: number): number => {
    const [a, b] = [places[i], places[k]] as [{ x: number; y: number }, { x: number; y: number }];
    return i === k ? 0 : Math.max(0, 1 - Math.abs(i - k) / BESIDE.shots) * Math.max(0, 1 - Math.hypot(a.x - b.x, a.y - b.y) / BESIDE.tiles) ** 2;
  };
  const crowded = (i: number, k: number): number => places.reduce((n, _, o) => n + near(i, o) + (o === i ? 0 : near(k, o)), 0);
  const swap = (i: number, k: number): void => {
    [places[i], places[k]] = [places[k], places[i]] as [{ x: number; y: number }, { x: number; y: number }];
  };
  for (let round = 0, better = true; better && round < 6; round++) {
    better = false;
    for (const set of [free.slice(0, early), free.slice(early)]) for (const i of set) for (const k of set) {
      if (k <= i) continue;
      const was = crowded(i, k);
      swap(i, k);
      if (crowded(i, k) < was - 1e-3) better = true;
      else swap(i, k);
    }
  }
}
/** Every other salvo the three lie the other way round, so that no two great clouds after each other have one outline. */
const flipped = (salvo: number): 1 | -1 => (salvo % 2 === 0 ? -1 : 1);
/** The smoke runs fast after each blow and calms down again. */
const together = (age: number): number => { let t = age; for (let i = 0; i < 3; i++) t += STRIKES.rush * (1 - Math.exp(-Math.max(0, age - i * GROUP.apart) / STRIKES.rush)); return STRIKES.pace * t; };
/**
 * Each blow shoves aside what hangs around it (push.ts), and what shoves is its fire: which part of the fire's half width the hole is, always less than the fire
 * itself, so that both touch and no bare ground shows between them; how far ahead of the strike its middle lies (tiles of the bake); the seconds in which it opens; from when to when the rising heat draws the smoke in again, and by how much; and after which nothing is left that it moved. The smoke of other weapons (gl/wind.ts) gives way to the whole fire: so many times as far.
 */
const AIR = { part: 0.5, ahead: 0.6, opens: 0.09, back: [0.6, 2.8, 0.5], over: 7, shoves: 3 } as const;
/** Of a rocket that flies through smoke: half the width of what it tears open, the seconds between the spots that push, and after which second of its flight; fires younger than so many seconds stay whole. */
const TEAR = { wide: 0.45, apart: 0.05, from: 0.12, fire: 1 } as const;
/**
 * How the smoke goes once the last rocket of its salvo has struck: whoever stands at the wall must be seen again soon. Seconds after that blow in which the low smoke thins, and by how much;
 * a few blows that lie far apart stand on as columns until later, the others go at once. How much what is left rises (tiles) and widens.
 */
const LEAVE = { group: [0.5, 1.7], low: [0.3, 1.7], much: 0.5, last: 5, others: [0.1, 1.7], young: [0.8, 2.3], columns: 2, rises: 1.4, widens: 0.14 } as const;
/** Tiles a second: what the smoke drifts with once it hangs, and the second from which it does. */
const WIND = { x: 0.5, y: -0.22, from: 0.7 } as const;
const drift = (age: number): number => { const t = Math.max(0, age - WIND.from); return (t * t) / (t + 0.8); };
/** How far the bake has come `age` seconds after the blow; no two run alike, and the first ones turn to dark smoke a little sooner, so that light and black alternate. */
const elapsed = ({ age, seed, shot }: Strike): number => STRIKES.pace * (0.88 + 0.28 * hash2(seed, 4, 21)) * (age + STRIKES.rush * (1 - Math.exp(-age / STRIKES.rush)) + (shot < STRIKES.first ? STRIKES.sooner * smoothstep(0.35, 0.9, age) : 0));
/** Torn ground that joins two craters: up to so many tiles apart; how far it reaches past them, its half width, how dark, how deep (1 = as a crater). */
const SCORCH = { near: 3.7, over: 0.7, wide: 1.5, dark: 0.7, dug: 0.6 } as const;
/** Tiles of the ground to one of the bake. */
const scaleOf = ({ great, seed }: Strike): number => great * (STRIKES.scale[0] + (STRIKES.scale[1] - STRIKES.scale[0]) * hash2(seed, 2, 21));
/** Seconds after the last blow in which the eye is dazzled. */
const FRONT = { after: 0.05 };
/** The light of the whole field: so many full fires make all of it; seconds in which it grows and sinks. It never follows a single blow. */
const FIELD = { fires: 3, grows: 0.5, sinks: 0.6, k: 190, reach: 23, dazzle: 0.13 };
/** The soft light of one blow: low, so that the smoke beside it is lit from the side and from below. */
const OWN = { up: 1.3, reach: 10, k: 38, seconds: 1.5, group: 0.6 };
/** The searchlights of the base go over the field when the last one has struck: seconds after the first shot, how long, how far they swing (tiles) and how strong they are. */
const SWEEP = { from: 3, lasts: 6.5, wide: 6.5, k: 1.75 } as const;
/** What stays: embers in the craters and scraps that burn on, going out one by one; thin smoke that drifts away from the base. */
const LEFT = { embers: 6, scraps: 2, from: 1.2, ember: [2.5, 9], scrap: [2, 6.5], puffs: 3, puff: [1.8, 9], light: { up: 0.7, reach: 5.5, k: 5 } } as const;
/** The earth that each blow throws out along the ground. */
const EARTH = { jets: 9, spikes: [7, 10] as const, stand: 0.46, seconds: 1.1, far: 3.4, color: [0.2, 0.148, 0.1] as [number, number, number] };
/** A low front of dust runs out from each blow ahead of its smoke: tongues of it, with gaps between them, so that no ring is closed. Of how many tongues, the share that is missing, tiles, seconds. */
const RUNS = { tongues: 12, gaps: 0.42, far: [3.2, 6.8], seconds: 0.95, color: [0.3, 0.222, 0.148] as [number, number, number] } as const;
/** The fire is held small for so long: first the ground leaps up. */
const LEAPS = { seconds: 0.15, small: 0.42 } as const;
/** Smoke of single rockets: more than so many hang there only until they have burnt out (seconds), and then thin out in so many seconds. A second launcher so adds less than twice as many. */
const CROWDED = { most: 9, burnt: 1.1, thins: 0.7 } as const;
/** More strikes than this are not kept; long before that their marks lie on the land (scars.ts). */
const MANY = 120;
/** Tiles from the middle to the edge, the smallest and the greatest; how much narrower across the flight; seconds. */
const CRATER = { size: [1.15, 2.9], slim: 0.55, from: 24, gone: 32 } as const;

const CLODS: Burst = { out: [2, 7.5], up: [3, 8.5], size: [0.06, 0.26], life: 2.4, hot: 0, glow: 0, color: [0.075, 0.06, 0.047], tone: [0.6, 1.5], from: 0.4 };
/** A few great lumps that leap up first and are seen over the fire. */
const LUMPS: Burst = { out: [0.6, 4.2], up: [6.5, 11.5], size: [0.16, 0.44], life: 2.2, hot: 0, glow: 0, color: [0.085, 0.066, 0.05], tone: [0.7, 1.4], from: 0.3 };
const HOT = new THREE.Color('#ffc98a');
const SMOKE: [number, number, number] = [0.24, 0.225, 0.2];

interface Flight {
  /** Its place in the salvo. */
  shot: number;
  gun: number;
  age: number;
  seed: number;
  way: Way;
  size: number;
  long: number;
  struck: boolean;
}
interface Strike {
  shot: number;
  /** Which way the rocket flew. */
  turn: number;
  /** How great, 1 = as most of them. */
  great: number;
  gun: number;
  x: number;
  y: number;
  age: number;
  seed: number;
  /** 0-1: how far its smoke has thinned out because too much of it hangs there. */
  thinned: number;
  /** Which salvo it belongs to, and which way the three of it that are computed together lie. */
  salvo: number;
  turned: number;
  /** Whether it stands on as a column when the others go. */
  stays: boolean;
}
interface Launcher extends Post {
  /** Seconds since the loading began, or, while it fires, since the first shot. */
  clock: number;
  state: 'load' | 'ready' | 'fire';
  shot: number;
  target: { x: number; y: number };
  /** Where each rocket of this salvo strikes, and which way the group of three is turned. */
  places: { x: number; y: number }[];
  turned: number;
  salvo: number;
  up: number;
  /** 1 = slid out over the wall to be loaded, 0 = drawn in. */
  out: number;
  aim: number;
  /** Where the player wants the thick of it. */
  wish?: { x: number; y: number };
  /** Seconds since the first shot of the last salvo; its fire and smoke go on while the next rockets come in. */
  blown: number;
  seed: number;
  /** How brightly the ground burns where they strike: one slow glow instead of twelve flashes. */
  glow: number;
  struck: { x: number; y: number; n: number };
  /** Its front of dust: where it began, seconds since then, and how many tiles away the wall is. */
  front: { x: number; y: number; age: number; away: number };
}

const group = (shot: number): boolean => (TOGETHER as readonly number[]).includes(shot);

/** The middle of the thickest crowd in front of a gun, between `near` and `far` tiles ahead of it. */
export function thickest(show: Show, from: Post, near: number, far: number, reach: number): { x: number; y: number } {
  const fx = Math.cos(from.angle);
  const fy = Math.sin(from.angle);
  let best = { x: from.x + fx * (near + 1), y: from.y + fy * (near + 1) };
  let most = 0;
  for (let ahead = near; ahead <= far; ahead += 0.75) {
    for (let side = -3; side <= 3; side += 1.5) {
      const x = from.x + fx * ahead - fy * side;
      const y = from.y + fy * ahead + fx * side;
      let n = 0;
      for (const m of show.monsters.values()) if ((m.x - x) ** 2 + (m.y - y) ** 2 < reach * reach) n++;
      const worth = n - Math.abs(side) * 0.4;
      if (worth > most) {
        most = worth;
        best = { x, y };
      }
    }
  }
  return best;
}

/** A heavy lift, 0..1 both ways: it hardly starts, comes, and gives a little under its weight once it stands. */
function heave(t: number): number {
  const p = Math.min(1, t / 0.78) ** 1.3;
  const give = Math.sin(Math.PI * Math.max(0, (t - 0.78) / 0.22));
  return p ** 3 * (p * (6 * p - 15) + 10) - 0.06 * give * give;
}

export class Rockets implements Guest {
  private readonly models: RigSet;
  private readonly trails: Trails;
  private readonly strikes: (Plumes | null)[] = STRIKES.bakes.map(() => null);
  private trio: Plumes | null = null;
  private readonly haze: Haze;
  /** By day its smoke throws a shadow. */
  private readonly shade: SmokeShade;
  private readonly spikes: Spikes;
  private exhaust: Plumes | null = null;
  private readonly puffs: (Plumes | null)[] = MOUTH.bakes.map(() => null);
  private guns: Launcher[] = [];
  private flights: Flight[] = [];
  private fallen: Strike[] = [];
  private seeds = 1;
  private salvos = 0;
  private now = 0;
  private gone = false;
  private loading = 0;
  private wide = false;
  private readonly most: number;
  private readonly spot: [number, number, number] = [0, 0, 0];
  private readonly tip: [number, number, number] = [0, 0, 0];

  constructor(private readonly stage: Stage, posts: readonly Post[], private readonly harm: Harm) {
    this.models = buildModel(() => build({ cap: 4 }), (rig) => litRig(rig, { edge: true }));
    this.models.begin();
    this.models.end();
    stage.scene.add(this.models);
    this.trails = new Trails(stage.scene, 64, 5);
    this.spikes = new Spikes(stage.over, 2.5);
    this.most = stage.quality === 'light' ? 18 : 48;
    // They do not all fire at the same moment: one salvo follows the other.
    this.guns = posts.map((p, i) => ({ ...p, clock: LOADED - 2 - i * 3.1, state: 'load', shot: 0, target: { x: p.x, y: p.y }, places: [], turned: p.angle, salvo: 0, up: 0, out: 1, aim: 0, blown: 1000, seed: i * 7 + 1, glow: 0, struck: { x: 0, y: 0, n: 0 }, front: { x: 0, y: 0, age: 1000, away: 1 } }));
    for (const [i, name] of STRIKES.bakes.entries()) void this.unpack(name, STRIKE, this.most, 2).then((p) => { this.strikes[i] = p; if (p) this.shade.takes(p.casts()); });
    void this.unpack(GROUP.bake, TRIO, 8, 2).then((p) => { this.trio = p; if (p) this.shade.takes(p.casts()); });
    this.haze = new Haze(stage.over, stage.renderer, stage.quality, 1, [WIND.x, WIND.y]);
    this.shade = new SmokeShade(stage.over, stage.renderer, stage.quality, 1.2); // over the haze, whose bent air shows the ground without it
    const mid = (k: 'x' | 'y'): number => posts.reduce((n, p) => n + p[k], 0) / Math.max(1, posts.length);
    const [first] = posts;
    if (first && posts.length === 1) this.haze.lay(first.x + Math.cos(first.angle) * FIELD_AIR.ahead, first.y + Math.sin(first.angle) * FIELD_AIR.ahead, FIELD_AIR.one);
    else this.haze.lay(mid('x'), mid('y'), FIELD_AIR.all);
    this.shade.lay(first && posts.length === 1 ? first.x + Math.cos(first.angle) * FIELD_AIR.ahead : mid('x'), first && posts.length === 1 ? first.y + Math.sin(first.angle) * FIELD_AIR.ahead : mid('y'), posts.length === 1 ? FIELD_AIR.one : FIELD_AIR.all);
    if (posts.some((p) => p.plate)) void this.unpack(JETS.bake, EXHAUST, 4, 3).then((p) => (this.exhaust = p));
    for (const [i, name] of MOUTH.bakes.entries()) void this.unpack(name, PUFF, 48, 1.5).then((p) => (this.puffs[i] = p));
  }

  private async unpack(name: string, look: PlumeLook, room: number, order: number): Promise<Plumes | null> {
    this.loading++;
    const { stage } = this;
    const bake = await loadBake(stage.renderer, name, stage.quality, () => this.gone);
    this.loading--;
    if (!bake) return null;
    if (this.gone) {
      bake.dispose();
      return null;
    }
    this.bakes.push(bake);
    return new Plumes(stage.over, bake, look, room, order);
  }
  private readonly bakes: { dispose(): void }[] = [];

  ready(): boolean {
    return this.loading === 0;
  }
  over(): boolean {
    return this.wide;
  }

  fire(): void {
    for (const [i, g] of this.guns.entries()) if (g.state !== 'fire') Object.assign(g, { state: 'ready', clock: -0.55 * i });
  }

  /** The first one is loaded in so many seconds, the others one after the other. */
  wind(seconds: number): void {
    for (const [i, g] of this.guns.entries()) Object.assign(g, { state: 'load', up: 0, clock: LOADED - seconds - i * 0.55 });
  }

  // ---- what happens

  update(dt: number, _board: unknown, show: Show): void {
    if (dt <= 0) return;
    this.now += dt;
    for (const [i, g] of this.guns.entries()) {
      this.turn(g, i, dt, show);
      // How much burns now, followed slowly: the field swells and sinks, and no single blow shows in it.
      let burning = 0;
      for (const b of this.fallen) if (b.gun === i && b.age < 3) burning += this.strikes[0]?.light(STRIKE.ignite + elapsed(b)) ?? 0;
      const to = Math.min(1, burning / FIELD.fires);
      g.glow += (to - g.glow) * (1 - Math.exp(-dt / (to > g.glow ? FIELD.grows : FIELD.sinks)));
      const { front } = g;
      front.age += dt;
    }
    for (const f of this.flights) {
      f.age += dt;
      if (!f.struck && f.age >= f.way.seconds) this.land(f, show);
    }
    this.flights = this.flights.filter((f) => f.age < f.way.seconds + COURSE.trail.life * 3.2);
    let hang = 0;
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const s = this.fallen[i] as Strike;
      s.age += dt;
      s.x -= show.passed.x;
      s.y -= show.passed.y;
      if (this.trio && group(s.shot)) continue;
      if (s.thinned < 1 && ++hang > CROWDED.most && s.age > CROWDED.burnt) s.thinned += dt / CROWDED.thins;
    }
    this.fallen = this.fallen.filter((s) => s.age < CRATER.gone);
    if (this.fallen.length > MANY) this.fallen.splice(0, this.fallen.length - MANY);
    this.haze.update(dt, this.fallen.map((b) => ({ x: b.x, y: b.y, age: b.age, power: b.shot >= ROCKETS - PEAK ? FIELD_AIR.late : b.shot % 3 === 2 ? FIELD_AIR.seen : FIELD_AIR.weak })));
  }

  private turn(g: Launcher, i: number, dt: number, show: Show): void {
    const was = g.clock;
    g.clock += dt;
    g.blown += dt;
    g.out = Math.max(0, Math.min(1, g.out + (g.state === 'load' && g.clock < ROCKETS * EACH - 0.28 ? dt : -dt) / COURSE.draws));
    if (g.state === 'load') {
      g.up = Math.max(0, g.up - dt / COURSE.sinks);
      g.aim *= Math.exp(-2.5 * dt);
      if (g.clock > 0 && g.clock < LOADED && Math.floor(g.clock / EACH) > Math.floor(Math.max(0, was) / EACH)) this.harm.play('seat', g);
      if (g.clock >= LOADED) Object.assign(g, { state: 'ready', clock: 0 });
      return;
    }
    if (g.state === 'ready') {
      if (g.clock <= 0) return;
      if (was <= 0) this.harm.play('hoist', g);
      g.up = Math.min(1, g.up + dt / COURSE.rises);
      g.target = { x: g.x + Math.cos(g.angle) * 9, y: g.y + Math.sin(g.angle) * 9 };
      g.aim = this.aimAt(g, dt);
      if (g.clock < COURSE.before) return;
      Object.assign(g, { state: 'fire', clock: 0, shot: 0, blown: 0, struck: { x: g.target.x, y: g.target.y, n: 0 }, ...this.choose(g, show) });
      this.stage.jolt.hit(0.1, -Math.cos(g.angle), -Math.sin(g.angle));
      this.harm.play('salvo', g);
    }
    if (g.state === 'fire') {
      g.aim = this.aimAt(g, dt);
      if (g.clock > SALVO + COURSE.stands) g.up = Math.max(0, g.up - dt / COURSE.sinks);
      while (g.shot < ROCKETS && g.clock >= g.shot * APART) this.launch(g, i, g.shot, g.clock - g.shot++ * APART - dt);
      if (g.clock > SALVO + COURSE.after) Object.assign(g, { state: 'load', clock: 0 });
    }
  }

  /** Each rocket seeks its own place: the one where its blast catches most of those whom the rockets before it have left. The thick mass comes out of that; what falls there falls last. */
  private choose(g: Launcher, show: Show): Pick<Launcher, 'places' | 'turned' | 'salvo'> {
    const here = [...show.monsters.values()].filter((m) => {
      const away = Math.hypot(m.x - g.x, m.y - g.y);
      const to = Math.atan2(m.y - g.y, m.x - g.x) - g.angle;
      return away < FAN.far && away * Math.cos(to) > FAN.near && Math.cos(to) > Math.cos(FAN.half);
    }).map((m) => ({ x: m.x, y: m.y }));
    const near = (a: { x: number; y: number }, b: { x: number; y: number }, r: number): boolean => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
    // How many stand round each; it is counted once, and those who are taken are struck off.
    const round = here.map((m) => here.flatMap((o, k) => (near(m, o, STRIKES.kill) ? [k] : [])));
    const count = round.map((r) => r.length);
    const free = here.map(() => true);
    const picked: { x: number; y: number; n: number }[] = [];
    while (picked.length < ROCKETS) {
      let best = { x: 0, y: 0, n: 0 };
      let who = -1;
      for (const [k, m] of here.entries()) if (free[k] && (count[k] as number) > best.n) [best, who] = [{ x: m.x, y: m.y, n: count[k] as number }, k];
      if (best.n === 0) {
        // Nobody is left for it: somewhere in the field.
        const i = picked.length;
        const a = g.angle + (hash2(i, g.salvo, 51) - 0.5) * 1.6 * FAN.half;
        const far = 7.5 + 5 * hash2(i, g.salvo, 52);
        best = { x: g.x + Math.cos(a) * far, y: g.y + Math.sin(a) * far, n: 0 };
      }
      for (const k of round[who] ?? []) if (free[k]) {
        free[k] = false;
        for (const o of round[k] as number[]) count[o] = (count[o] as number) - 1;
      }
      picked.push(best);
    }
    // The thick mass: where most of them have chosen to go.
    let mid: { x: number; y: number } = picked[0] as { x: number; y: number };
    if (g.wish) mid = g.wish;
    else {
      let most = 0;
      for (const p of picked) {
        const n = here.reduce((k, m) => k + Number(near(p, m, FAN.mass)), 0);
        if (n > most) {
          most = n;
          mid = p;
        }
      }
    }
    const mass = picked.filter((p) => near(p, mid, FAN.mass)).slice(0, 7);
    const others = picked.filter((p) => !mass.includes(p));
    while (mass.length < TOGETHER.length) mass.push(others.pop() as (typeof picked)[number]);
    if (!g.wish) mid = { x: mass.reduce((n, p) => n + p.x, 0) / mass.length, y: mass.reduce((n, p) => n + p.y, 0) / mass.length };
    const turned = Math.atan2(mid.y - g.y, mid.x - g.x);
    const at = GROUP.at.map(([u, w]) => [u, w * flipped(this.salvos + 1)] as const).map(([u, v]) => ({ x: mid.x + (Math.cos(turned) * u - Math.sin(turned) * v) * GROUP.scale, y: mid.y + (Math.sin(turned) * u + Math.cos(turned) * v) * GROUP.scale }));
    // The rest of those for the mass: the ones furthest from the three.
    const apart = (p: { x: number; y: number }): number => Math.min(...at.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
    const more = mass.sort((a, b) => apart(b) - apart(a)).slice(0, mass.length - TOGETHER.length);
    // The outlying ones crackle over the whole field: each far from the one before it.
    const row: { x: number; y: number }[] = [];
    let from: { x: number; y: number } = mid;
    while (others.length > 0) {
      others.sort((a, b) => Math.hypot(b.x - from.x, b.y - from.y) - Math.hypot(a.x - from.x, a.y - from.y));
      from = others.shift() as (typeof picked)[number];
      row.push(from);
    }
    const early = row.length;
    row.push(...more);
    const places = Array.from({ length: ROCKETS }, (_, i) => (group(i) ? at[TOGETHER.indexOf(i as 3)] : row.shift()) as { x: number; y: number });
    apartInTime(places, early);
    delete g.wish;
    return { places, turned, salvo: ++this.salvos };
  }

  /** The next salvo of all of them goes there with as many rockets as the crowd there is worth. */
  aimFor(x: number, y: number): void {
    for (const g of this.guns) g.wish = { x, y };
  }

  /** Which way the launcher is turned against its place on the wall. */
  private aimAt(g: Launcher, dt: number): number {
    const to = Math.atan2(g.target.y - g.y, g.target.x - g.x) - g.angle;
    const want = Math.max(-0.3, Math.min(0.3, Math.atan2(Math.sin(to), Math.cos(to))));
    return g.aim + (want - g.aim) * Math.min(1, dt * 6);
  }

  private launch(g: Launcher, gun: number, i: number, age: number): void {
    const seed = this.seeds++;
    const seat = ORDER[i] as number;
    const { way, from } = this.seat(g, seat);
    const aim = g.angle + g.aim;
    const c = Math.cos(aim);
    const s = Math.sin(aim);
    const { x, y } = g.places[i] as { x: number; y: number };
    const land: P3 = [x, GROUND_Y + 0.1, y];
    const line = [x - from[0], land[1] - from[1], y - from[2]] as const;
    const long1 = Math.hypot(...line);
    const at = (n: 0 | 1 | 2, dir: number): number => from[n] + COURSE.holds[0] * (line[n] * (1 - COURSE.tube) + dir * long1 * COURSE.tube);
    const curve: Way = {
      a: from, b: [at(0, way.x), at(1, way.y) + COURSE.high[0], at(2, way.z)],
      c: [from[0] + line[0] * COURSE.holds[1], from[1] + line[1] * COURSE.holds[1] + COURSE.high[1], from[2] + line[2] * COURSE.holds[1]], d: land,
      seconds: (TOGETHER as readonly number[]).includes(i) ? 0.45 : i >= ROCKETS - PEAK ? (COURSE.late[(i - ROCKETS + PEAK) as 0 | 1 | 2]) : COURSE.flight[0] + (COURSE.flight[1] - COURSE.flight[0]) * hash2(i, seed, 5), ease: COURSE.ease,
    };
    const { size, long } = SEATS[seat] as (typeof SEATS)[number];
    this.flights.push({ shot: i, gun, age, seed: seed % 97, way: curve, size, long, struck: false });
    if (i > 0) this.stage.jolt.hit(0.03, -c, -s);
    this.harm.play('launch', g, 0.8 + 0.4 * hash2(i, seed, 6));
  }

  /** Where a rocket lies now and which way it points. */
  private seat(g: Launcher, i: number): { from: P3; way: { x: number; y: number; z: number } } {
    const s = SEATS[i] as (typeof SEATS)[number];
    this.models.begin();
    const rig = pose(this.models, this.stand(g));
    rig.spot(this.spot, s.part, ...s.at);
    rig.spot(this.tip, s.part, s.at[0] + s.way[0], s.at[1] + s.way[1], s.at[2] + s.way[2]);
    const [x, y, z] = this.spot;
    return { from: [x, y, z], way: { x: this.tip[0] - x, y: this.tip[1] - y, z: this.tip[2] - z } };
  }
  private stand(g: Launcher): Parameters<typeof pose>[1] {
    // Each shot throws it back before it has settled from the last one.
    const pods: [number, number] = [0, 0];
    if (g.state === 'fire') for (let i = 0; i < g.shot; i++) {
      const t = g.clock - i * APART;
      pods[i % 2 as 0] += (1 - Math.exp(-t / 0.012)) * Math.exp(-t / 0.13) * (0.85 + 0.3 * hash2(i, g.seed, 12));
    }
    const kick = pods[0] + pods[1];
    const back = 0.03 * kick;
    const shake = kick * 0.014 * Math.sin(this.now * 90);
    return { x: g.x - Math.cos(g.angle + g.aim) * back + shake, y: WALL_H, z: g.y - Math.sin(g.angle + g.aim) * back - shake, yaw: -g.angle, aim: -g.aim, up: g.state === 'ready' ? heave(g.up) : smoothstep(0, 1, g.up), out: g.out, ready: g.state === 'load' ? 0 : 1, dark: this.black, kick: pods, plate: g.plate === true };
  }

  private course(f: Flight, x: number, y: number): number {
    const g = this.guns[f.gun];
    return g ? Math.atan2(y - g.y, x - g.x) : 0;
  }

  private land(f: Flight, show: Show): void {
    f.struck = true;
    const [x, , y] = f.way.d;
    const late = f.shot >= ROCKETS - PEAK;
    const g = this.guns[f.gun];
    this.stage.soil.struck({ x, y, wide: CRATER.size[0] + (CRATER.size[1] - CRATER.size[0]) * hash2(3, f.seed, 1), deep: 1, throws: 1, seed: f.seed });
    this.fallen.push({ stays: false, thinned: 0, salvo: g ? g.salvo : 0, turned: g ? g.turned : 0, shot: f.shot, x, y, age: 0, seed: f.seed, gun: f.gun, great: late ? STRIKES.peak : 1, turn: this.course(f, x, y) + (hash2(f.seed, 2, 17) - 0.5) * 2 * STRIKES.askew });
    if (f.shot === ROCKETS - 1 && g) this.columns(f.gun, g.salvo, x, y);
    if (g) {
      const { struck } = g;
      if (f.shot === ROCKETS - 1) g.front = { x, y, age: -FRONT.after, away: (x - g.x) * Math.cos(g.angle) + (y - g.y) * Math.sin(g.angle) - 1 };
      struck.n++;
      struck.x += (x - struck.x) / (struck.n + 1);
      struck.y += (y - struck.y) / (struck.n + 1);
    }
    const hit: Parameters<Harm['strike']>[0][number][] = [];
    for (const [id, m] of show.monsters) {
      const far = Math.hypot(m.x - x, m.y - y);
      if (far < STRIKES.kill) hit.push({ id, angle: Math.atan2(m.y - y, m.x - x), thrown: 1 - 0.5 * (far / STRIKES.kill), heat: 0 });
    }
    this.harm.strike(hit);
    this.harm.shove({ x, y }, STRIKES.shove * (late ? 1.7 : 1), late ? 2.2 : 1.6, late ? 1.2 : 0.6);
    this.harm.play('crump', { x, y }, 0.8 + 0.3 * hash2(f.seed, 1, 8));
    // The camera is pushed once, by the last one: away from the blow.
    this.stage.jolt.hit(f.shot === ROCKETS - 1 ? 0.24 : 0.035, (g?.x ?? x) - x, (g?.y ?? y + 1) - y);
  }

  /** Which of a salvo stand on: those furthest from the group (x, y) and from each other, rather not near the launcher. */
  private columns(gun: number, salvo: number, x: number, y: number): void {
    const g = this.guns[gun] as Launcher;
    const rest = this.fallen.filter((b) => b.gun === gun && b.salvo === salvo && !group(b.shot));
    const stand: { x: number; y: number }[] = [{ x, y }];
    for (let n = 0; n < LEAVE.columns && rest.length > 0; n++) {
      const worth = (b: Strike): number => Math.min(...stand.map((s) => Math.hypot(b.x - s.x, b.y - s.y))) + 0.35 * Math.hypot(b.x - g.x, b.y - g.y);
      rest.sort((a, b) => worth(b) - worth(a));
      const next = rest.shift() as Strike;
      next.stays = true;
      stand.push(next);
    }
  }
  /** 0-1: how far the smoke of a blow has gone. */
  private leaves(b: Strike): number {
    const last = this.fallen.find((o) => o.shot === ROCKETS - 1 && o.salvo === b.salvo && o.gun === b.gun);
    if (!last) return 0;
    const together = this.trio !== null && group(b.shot);
    if (!together && !b.stays) return Math.min(smoothstep(LEAVE.others[0], LEAVE.others[1], last.age), smoothstep(LEAVE.young[0], LEAVE.young[1], b.age));
    const [from, to] = together ? LEAVE.group : LEAVE.low;
    return LEAVE.much * smoothstep(from, to, last.age) + (1 - LEAVE.much) * smoothstep(to, LEAVE.last, last.age);
  }

  // ---- the picture

  /** 0-1: how strongly the fire behind a launcher shines. One glow that swells, holds and dies; it never flickers. */
  private static blaze(t: number): number {
    if (t > SALVO + 1) return 0;
    return smoothstep(0, 0.28, t) * (1 - smoothstep(SALVO - 0.05, SALVO + 0.75, t)) * (0.95 + 0.05 * Math.sin(t * 5));
  }

  adapt(tier: Tier): void {
    // By night the smoke must be read by far less light than by day or in the grey of the dark era.
    this.black = 1 - Math.min(1, tier.hemiSky.b / 0.35);
    // The eye is dazzled for a moment, only by the last ones.
    for (const { front } of this.guns) if (front.age > 0 && front.age < 0.5) tier.exposure *= 1 - (FIELD.dazzle * smoothstep(0, 0.08, front.age) * (1 - smoothstep(0.12, 0.45, front.age))) / this.guns.length;
  }

  sweep(x: number, y: number): { x: number; y: number; k: number } | null {
    for (const g of this.guns) {
      const t = g.blown - SWEEP.from;
      if (t <= 0 || t >= SWEEP.lasts) continue;
      const c = Math.cos(g.angle);
      const n = Math.sin(g.angle);
      // Each swings over its own half and beyond the middle.
      const side = (y - g.y) * c - (x - g.x) * n < 0 ? -1 : 1;
      const u = side * SWEEP.wide * Math.cos((t / SWEEP.lasts) * Math.PI * 1.1 + 0.2);
      return { x: g.struck.x - n * u, y: g.struck.y + c * u, k: 1 + (SWEEP.k - 1) * smoothstep(0, 0.8, t) * (1 - smoothstep(SWEEP.lasts - 1, SWEEP.lasts, t)) };
    }
    return null;
  }

  /** What its strikes do to the smoke that hangs there: to its own (push.ts), and to that of others (gl/wind.ts). */
  private pushes(): Push[] {
    return this.fallen.filter((b) => b.age < AIR.over).sort((a, b) => a.age - b.age).map((b) => ({ x: b.x + Math.cos(b.turn) * AIR.ahead * scaleOf(b), y: b.y + Math.sin(b.turn) * AIR.ahead * scaleOf(b), wide: (1 - AIR.back[2] * smoothstep(AIR.back[0], AIR.back[1], b.age)) * AIR.part * (this.strikes[b.seed % this.strikes.length]?.half(STRIKE.ignite + elapsed(b)) ?? 0) * scaleOf(b) * (1 - Math.exp(-b.age / AIR.opens)), age: b.age, of: group(b.shot) ? b.salvo : -1 }));
  }

  light(rig: LightRig, calm: boolean): void {
    for (const p of this.pushes()) wind.burst(rig.owner, p.x, p.y, AIR.shoves * p.wide, p.age);
    const { lamp } = JETS;
    const dim = calm ? 0.35 : 1;
    for (const [i, g] of this.guns.entries()) {
      const k = Rockets.blaze(g.blown) * dim * (this.guns.length > 1 ? 0.6 : 1);
      if (k > 0.002) {
        const ahead = g.plate ? lamp.back : lamp.front;
        const x = g.x + Math.cos(g.angle) * ahead;
        const y = g.y + Math.sin(g.angle) * ahead;
        rig.blast(x, lamp.up, y, lamp.reach, FLASH.blast, lamp.k * k);
        rig.flash(x, lamp.up, y, lamp.reach * 0.8, FLASH.blast, lamp.k * 0.3 * k, 700 + i);
      }
      // Where they strike: one light for all of them.
      if (g.glow > 0.01) {
        const all = g.glow * dim;
        // High over the smoke: a lamp inside it would show as a white spot.
        rig.flash(g.struck.x, 14, g.struck.y, FIELD.reach, FLASH.blast, FIELD.k * 0.6 * all, 720 + i);
        // The one lamp that throws shadows goes over from the launcher to them as its own fire dies.
        rig.blast(g.struck.x, 13, g.struck.y, FIELD.reach, FLASH.blast, FIELD.k * all * (1 - 0.7 * Rockets.blaze(g.blown)));
      }
    }
    // Each has a soft light of its own, that reaches the smoke of its neighbours.
    for (const b of this.fallen) {
      // In the smoke of the group it dies with its fire, or it would show as a lamp in a dark cloud.
      const lasts = this.trio && group(b.shot) ? OWN.group : OWN.seconds;
      if (b.age < lasts) rig.flash(b.x, OWN.up, b.y, OWN.reach, FLASH.blast, OWN.k * b.great * smoothstep(0, 0.12, b.age) * (1 - b.age / lasts) ** 1.3 * dim);
    }
    // What still burns there lights the craters from the side and the thin smoke from below.
    for (const [i, b] of this.fallen.entries()) {
      const { light, from, scrap } = LEFT;
      const lasts = scrap[1] * (0.8 + 0.4 * hash2(i, b.seed, 91));
      if (b.age < from || b.age > lasts) continue;
      const a = hash2(0, b.seed, 72) * TAU;
      rig.flash(b.x + Math.cos(a) * 1.5, light.up, b.y + Math.sin(a) * 1.5, light.reach, FLASH.blast, light.k * smoothstep(from, from + 1.2, b.age) * (1 - smoothstep(lasts * 0.55, lasts, b.age)) * (0.92 + 0.08 * Math.sin(b.age * 5 + i * 2)) * dim, 740 + i);
    }
    for (const f of this.flights) {
      const u = f.age / f.way.seconds;
      if (u > COURSE.burns || f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      // Its light sits in the flame, a little behind it: else the fins shine more than the fire does.
      const [bx, by, bz] = along(f.way, Math.max(0, f.age - 0.05), this.tip);
      const back = 0.7 / (Math.hypot(x - bx, y - by, z - bz) || 1);
      rig.flash(x + (bx - x) * back, y + (by - y) * back, z + (bz - z) * back, 5, HOT, 6 * dim);
    }
  }

  draw(s: Strokes, { sun, calm, rig }: { ground: number; sun: number; calm: boolean; rig: LightRig }): void {
    const { models } = this;
    models.begin();
    for (const g of this.guns) {
      const body = pose(models, this.stand(g));
      for (const [i, seat] of SEATS.entries()) {
        const share = this.filled(g, i);
        const fired = g.blown - ORDER.indexOf(i as 0) * APART;
        const hot = fired > 0 && fired < RIM ? (1 - fired / RIM) ** 1.6 : 0;
        if (share <= 0 && hot <= 0) continue;
        body.spot(this.spot, seat.part, ...seat.at);
        body.spot(this.tip, seat.part, seat.at[0] + seat.way[0], seat.at[1] + seat.way[1], seat.at[2] + seat.way[2]);
        const [x, y, z] = this.spot;
        const dx = this.tip[0] - x;
        const dy = this.tip[1] - y;
        const dz = this.tip[2] - z;
        // It comes up through the hatch behind the bundle, nose first, and lies down as it slides into its tube.
        if (share >= 1) this.rocket(x, y, z, dx, dy, dz, seat.size, seat.long);
        else if (share > 0) {
          // Shorter while it is still half in the hatch: there is less room there than a rocket is long.
          const long = seat.long * (0.62 + 0.38 * share);
          const out = (LONG * long * seat.size + seat.deep) * (1 - share);
          const rise = HATCH * Math.max(0, 1 - 2.6 * share);
          const c = Math.cos(rise);
          const n = Math.sin(rise);
          // The pods lie high: from the floor under the hatch it is lifted first.
          const under = WALL_H + 0.4 - LONG * long * seat.size * Math.sin(HATCH);
          const low = Math.min(0, under - (y - out * n)) * (1 - smoothstep(0, 0.34, share));
          this.rocket(x - dx * out * c, y - out * n + low, z - dz * out * c, dx * c, n, dz * c, seat.size, long);
        }
        if (hot <= 0) continue;
        const far = seat.mouth[0] - seat.at[0];
        poseRim(models, { x: x + dx * far, y: y + dy * far, z: z + dz * far, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale: 1, heat: hot * (calm ? 0.5 : 1) });
      }
    }
    this.trails.begin();
    for (const f of this.flights) {
      const h = (n: number): number => hash2(f.seed, n, 51);
      const { trail } = COURSE;
      // By day its smoke is grey-brown, not white: a white one looks like a painted bar.
      this.trails.put({ way: f.way, age: f.age, seed: f.seed / 97, burns: COURSE.burns, ...trail, wide: trail.wide * (0.6 + 0.8 * h(1)), life: trail.life * (0.55 + 0.9 * h(2)), thick: trail.thick * (0.7 + 0.3 * h(3)), pale: trail.pale * (0.7 + 0.35 * h(4)) * (0.62 + 0.38 * this.black), wind: [WIND.x * 1.6, WIND.y * 1.6], bright: calm ? 0.45 : 1 });
      if (f.struck) continue;
      const [x, y, z] = along(f.way, f.age, this.spot);
      const [bx, by, bz] = along(f.way, f.age + 0.02, this.tip);
      const long = Math.hypot(bx - x, by - y, bz - z) || 1;
      const [dx, dy, dz] = f.age < 0.02 ? [f.way.b[0] - f.way.a[0], f.way.b[1] - f.way.a[1], f.way.b[2] - f.way.a[2]].map((v, _, all) => v / (Math.hypot(...all) || 1)) as [number, number, number] : [(bx - x) / long, (by - y) / long, (bz - z) / long];
      // The higher, the nearer to the eye.
      const near = (f.size + (TUBES.flown - f.size) * smoothstep(0, 0.2, f.age)) * (1 + 0.06 * Math.max(0, y - 1.5));
      this.rocket(x, y, z, dx, dy, dz, near, f.long, smoothstep(0, 0.12, f.age));
    }
    this.trails.end();
    models.end();
    this.ground(s);
    for (const p of [...this.strikes, this.trio]) p?.brighten(1 + STRIKES.atNight * this.black);
    this.clouds(calm, rig);
  }

  /** 0-1: how far rocket i is in its place. */
  private filled(g: Launcher, i: number): number {
    if (g.state === 'ready') return 1;
    if (g.state === 'fire') {
      return ORDER.indexOf(i as 0) >= g.shot ? 1 : 0;
    }
    const t = g.clock / EACH - i;
    if (t <= 0) return 0;
    const k = Math.min(1, t / 0.72);
    return k * k * (3 - 2 * k);
  }

  private rocket(x: number, y: number, z: number, dx: number, dy: number, dz: number, scale: number, long: number, fins = 0): void {
    poseRocket(this.models, { x, y, z, yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale, long, fins });
  }

  private ground(s: Strokes): void {
    s.from(true);
    // One ragged scorched ground joins the craters that lie near each other; the craters lie on it, black.
    for (const [i, b] of this.fallen.entries()) {
      let joined = 0;
      for (let k = i - 1; k >= 0 && joined < 2; k--) {
        const o = this.fallen[k] as Strike;
        const away = Math.hypot(o.x - b.x, o.y - b.y);
        if (o.gun !== b.gun || o.salvo !== b.salvo || away > SCORCH.near) continue;
        joined++;
        // It lies under all craters of its salvo.
        this.stage.scars.put(b, b.age + 2 * SALVO, (b.x + o.x) / 2, (b.y + o.y) / 2, away / 2 + SCORCH.over, SCORCH.wide * (0.55 + 0.9 * hash2(k, b.seed, 95)), Math.atan2(o.y - b.y, o.x - b.x), SCORCH.dark * smoothstep(0.05, 0.6, b.age), -SCORCH.dug, hash2(k, b.seed, 96));
      }
    }
    for (const b of this.fallen) {
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const size = b.great * (CRATER.size[0] + (CRATER.size[1] - CRATER.size[0]) * h(3, 1) ** 1.5);
      this.stage.scars.put(b, b.age, b.x, b.y, size, size * (CRATER.slim + (1 - CRATER.slim) * h(4, 1)), b.turn + (h(5, 1) - 0.5) * 1.2, 0.94 * smoothstep(0.03, 0.2, b.age), -1, h(6, 1));
      for (let i = 0; i < 20; i++) s.fragment(b.x, GROUND_Y, b.y, GROUND_Y, b.seed, i, b.age, CLODS);
      for (let i = 0; i < 6; i++) s.fragment(b.x, GROUND_Y, b.y, GROUND_Y, b.seed + 31, i, b.age, LUMPS);
      if (b.age < 0.7) for (let i = 0; i < 5; i++) s.spark(b.x, 0, b.y, h(i, 11) * TAU, 4 + 5 * h(i, 12), 3 + 4 * h(i, 13), b.age, 0.35 + 0.35 * h(i, 14), GROUND_Y, 0.05, 3, 1.5, 0.4);
      const run = b.age / RUNS.seconds;
      if (run < 1) for (let i = 0; i < RUNS.tongues; i++) {
        if (h(i, 51) < RUNS.gaps) continue;
        const a = ((i + 0.9 * h(i, 52)) / RUNS.tongues) * TAU;
        const far = 0.6 + (RUNS.far[0] + (RUNS.far[1] - RUNS.far[0]) * h(i, 53) ** 2) * (1 - Math.exp(-4.2 * run)) * b.great;
        s.smoke(b.x + Math.cos(a) * far, GROUND_Y + 0.16 + 0.25 * run, b.y + Math.sin(a) * far, 0.45 + 1.3 * Math.sqrt(run) * (0.6 + 0.7 * h(i, 54)), RUNS.color, 0.9 + 0.3 * h(i, 55), 0.62 * smoothstep(0, 0.05, run) * (1 - run) ** 1.2, a + run, i + b.seed, 0.35);
      }
      const u = b.age / EARTH.seconds;
      if (u < 1) for (let i = 0; i < EARTH.jets; i++) {
        // Low jets of earth, unevenly long: fast at first, then they stand and sink.
        const a = ((i + 0.8 * h(i, 31)) / EARTH.jets) * TAU;
        const far = 0.5 + EARTH.far * (0.55 + 0.45 * h(i, 32)) * (1 - Math.exp(-3.4 * u));
        for (let n = 0; n < 2; n++) s.smoke(b.x + Math.cos(a) * far * (1 - 0.33 * n), GROUND_Y + 0.3 + (0.5 + 0.7 * h(i, 33)) * Math.sin(Math.PI * Math.min(1, u * 1.2)) * 0.7, b.y + Math.sin(a) * far * (1 - 0.33 * n), 0.5 + 1.1 * Math.sqrt(u) + 0.3 * h(i, 34), EARTH.color, 0.8 + 0.5 * h(i, 35), 0.72 * smoothstep(0, 0.06, u) * (1 - u) ** 1.4, a + n + u, i * 5 + n + b.seed, 0.4);
      }
    }
    this.left(s);
  }

  /** Jets of dark earth through the fire: most of them ahead and aside, as the rocket came; they stand for a moment and fall apart. */
  private thrown(): boolean {
    const { spikes } = this;
    spikes.begin();
    for (const b of this.fallen) {
      if (b.age > EARTH.stand) continue;
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const many = EARTH.spikes[0] + Math.floor((EARTH.spikes[1] - EARTH.spikes[0] + 1) * h(0, 40));
      for (let i = 0; i < many; i++) {
        // Most to where the rocket flew, none like the other, and not all from one point.
        const aside = (h(i, 41) + h(i, 42) - 1) * 1.9;
        const a = b.turn + aside;
        const far = b.great * (1.1 + 3.1 * h(i, 43)) * (0.55 + 0.45 * Math.cos(aside));
        const tip = far * (1 - Math.exp(-19 * b.age));
        const foot = tip * (0.12 + 0.5 * smoothstep(0.06, EARTH.stand, b.age));
        const beside = (h(i, 44) - 0.5) * 1.1;
        const x = b.x - Math.sin(a) * beside;
        const y = b.y + Math.cos(a) * beside;
        // It rises steeply and its tip already falls: a bow.
        const fall = 7 * b.age * b.age;
        spikes.put(
          x + Math.cos(a) * foot, GROUND_Y + 0.15, y + Math.sin(a) * foot, x + Math.cos(a) * tip, GROUND_Y + Math.max(0.1, tip * (0.15 + 0.5 * h(i, 45)) - fall), y + Math.sin(a) * tip,
          b.great * (0.24 + 0.34 * h(i, 46)) * (1 + 1.4 * b.age), smoothstep(0.1, EARTH.stand * (0.7 + 0.3 * h(i, 47)), b.age), 1 - smoothstep(0.04, 0.3, b.age), h(i, 48), tip * (0.12 + 0.22 * h(i, 49)),
        );
      }
    }
    return spikes.end();
  }

  private black = 1;

  private left(s: Strokes): void {
    for (const b of this.fallen) {
      if (b.age < LEFT.from) continue;
      const h = (i: number, k: number): number => hash2(i, b.seed, k);
      const lives = (i: number, k: number, of: readonly [number, number]): number => {
        const lasts = of[0] + (of[1] - of[0]) * h(i, k);
        return smoothstep(LEFT.from, LEFT.from + 0.5, b.age) * (1 - smoothstep(lasts * 0.75, lasts, b.age));
      };
      for (let i = 0; i < LEFT.embers; i++) {
        const k = lives(i, 61, LEFT.ember) * (0.75 + 0.25 * Math.sin(b.age * (3 + 3 * h(i, 62)) + i));
        const a = h(i, 63) * TAU;
        const r = 0.25 + 1.5 * h(i, 64);
        if (k > 0.02) s.disc(b.x + Math.cos(a) * r, GROUND_Y + 0.06, b.y + Math.sin(a) * r, 0.1 + 0.1 * h(i, 65), 2.2 * k, 0.75 * k, 0.12 * k);
      }
      for (let i = 0; i < LEFT.scraps; i++) {
        const k = lives(i, 71, LEFT.scrap);
        if (k < 0.02) continue;
        const a = h(i, 72) * TAU;
        const r = 0.8 + 1.4 * h(i, 73);
        for (let n = 0; n < 4; n++) {
          const u = (b.age * 1.1 + n / 4 + h(i, 74)) % 1;
          const f = 1.4 * k * (1 - u) * smoothstep(0, 0.2, u);
          s.fire(b.x + Math.cos(a) * r + 0.1 * Math.sin(n * 3 + b.age * 2), GROUND_Y + 0.12 + 0.6 * u, b.y + Math.sin(a) * r - 0.12 * u, 0.36 - 0.2 * u, 1.9 * f, 0.72 * f, 0.12 * f, 0.4 * f, h(n, 75) * TAU + u, n + i * 4);
        }
      }
      for (let i = 0; i < LEFT.puffs; i++) {
        const [from, to] = LEFT.puff;
        const u = (b.age - from - 0.8 * h(i, 81)) / ((to - from) * (0.6 + 0.4 * h(i, 82)));
        if (u <= 0 || u >= 1) continue;
        const far = drift(b.age) * (0.6 + 0.5 * h(i, 83));
        s.smoke(b.x + (h(i, 84) - 0.5) * 2.4 + WIND.x * far, GROUND_Y + 0.5 + 0.8 * u, b.y + (h(i, 85) - 0.5) * 2.4 + WIND.y * far, 1.5 + 2.2 * u, SMOKE, 0.8, 0.34 * smoothstep(0, 0.18, u) * (1 - u), h(i, 86) * TAU + 0.15 * b.age, i + b.seed, 0.7);
      }
    }
  }

  private readonly put: Plume = { x: 0, y: 0, z: 0, outside: false, scale: 1, turn: 0, mirrored: false, t: 0, fade: 1, bright: 1, own: -1, calm: false };
  private clouds(calm: boolean, rig: LightRig): void {
    const { put } = this;
    let any = false;
    const blows = this.pushes();
    // A rocket that flies through older smoke tears it open; it closes again behind.
    for (const f of this.flights) {
      for (let k = 0; k < 3; k++) {
        const t = f.age - k * TEAR.apart;
        const age = k * TEAR.apart + (f.struck ? 0.02 : 0);
        if (blows.length >= PUSHES || t < TEAR.from || t > f.way.seconds) continue;
        const [x, , y] = along(f.way, t, this.spot);
        // Only smoke tears: a fire that has just burst is brighter than the rocket and closes at once.
        if (this.fallen.some((b) => b.age < TEAR.fire && Math.hypot(b.x - x, b.y - y) < 3)) continue;
        blows.unshift({ x, y, wide: TEAR.wide * (1 - 0.25 * k), age, of: -1 });
      }
    }
    setPushes(blows);
    any = this.haze.show(FIELD_AIR.thick[1] + (FIELD_AIR.thick[0] - FIELD_AIR.thick[1]) * this.black, 1 + FIELD_AIR.atNight * this.black, !calm, 1 - this.black) || any;
    for (const [k, strikes] of this.strikes.entries()) {
      if (!strikes) continue;
      strikes.begin();
      // The newest ones, the oldest of them first: later smoke lies over earlier.
      const from = Math.max(0, this.fallen.length - this.most);
      for (let i = from; i < this.fallen.length; i++) {
        const b = this.fallen[i] as Strike;
        const h = (n: number): number => hash2(b.seed, n, 21);
        const leave = this.leaves(b);
        const fade = smoothstep(0, 0.07, b.age) * (1 - (b.stays ? smoothstep(STRIKES.stands[0], STRIKES.stands[1], b.age) : smoothstep(STRIKES.clears[0], STRIKES.clears[1] * (0.7 + 0.6 * h(6)), b.age))) * (1 - smoothstep(0, 1, b.thinned));
        if (b.seed % this.strikes.length !== k || fade < 0.01 || leave > 0.99 || (this.trio && group(b.shot))) continue;
        Object.assign(put, { x: b.x + WIND.x * drift(b.age), y: GROUND_Y + LEAVE.rises * leave, z: b.y + WIND.y * drift(b.age), outside: 2, leave, scale: scaleOf(b) * (1 + LEAVE.widens * leave) * (LEAPS.small + (1 - LEAPS.small) * smoothstep(0, LEAPS.seconds, b.age)), turn: b.turn, mirrored: h(3) > 0.5, t: STRIKE.ignite + elapsed(b), fade, bright: (0.85 + 0.3 * h(5)) * smoothstep(0, 0.14, b.age), own: -1, calm, age: b.age, of: undefined });
        strikes.put(put);
      }
      any = strikes.end() || any;
    }
    if (this.trio) {
      this.trio.begin();
      for (const b of this.fallen) {
        if (b.shot !== TOGETHER[0]) continue;
        const a = b.turned;
        const side = flipped(b.salvo);
        const [u, w] = GROUP.at[0];
        const v = w * side;
        const x = b.x - (Math.cos(a) * u - Math.sin(a) * v) * GROUP.scale;
        const y = b.y - (Math.sin(a) * u + Math.cos(a) * v) * GROUP.scale;
        const leave = this.leaves(b);
        Object.assign(put, { x: x + WIND.x * drift(b.age), y: GROUND_Y + LEAVE.rises * leave, z: y + WIND.y * drift(b.age), outside: 2, leave, scale: GROUP.scale * (1 + LEAVE.widens * leave), turn: a, mirrored: side < 0, t: TRIO.ignite + together(b.age), fade: smoothstep(0, 0.07, b.age) * (1 - smoothstep(GROUP.clears[0], GROUP.clears[1], b.age)), bright: smoothstep(0, 0.14, b.age), own: -1, calm, age: b.age, of: b.salvo });
        this.trio.put(put);
      }
      any = this.trio.end() || any;
    }
    this.shade.show();
    any = this.thrown() || any;
    if (this.exhaust) {
      this.exhaust.begin();
      for (const [i, g] of this.guns.entries()) {
        if (!g.plate) continue;
        // One behind each pod, the second as much later as its first rocket; they burn on between the shots, so it is one glow and no beat.
        for (const [k, side] of [-1, 1].entries()) {
          const t = g.blown - k * APART;
          if (t < 0 || t > JETS.gone) continue;
          const a = g.angle + g.aim;
          Object.assign(put, { x: g.x - Math.sin(a) * TUBES.aside * side, y: WALL_H + 0.2, z: g.y + Math.cos(a) * TUBES.aside * side, outside: JETS.over, scale: JETS.scale, turn: a + side * JETS.askew, mirrored: k === 1, t, bright: JETS.bright * (0.5 + 0.5 * smoothstep(0.2, 0.8, t)) * (1 + JETS.swell * Math.exp(-(t % (2 * APART)) / 0.1) * (t < SALVO ? 1 : 0)), own: rig.place(700 + i), calm, age: undefined, leave: 0, fade: 0.95 });
          this.exhaust.put(put);
        }
      }
      any = this.exhaust.end() || any;
    }
    for (const [k, puffs] of this.puffs.entries()) {
      if (!puffs) continue;
      puffs.begin();
      for (const f of this.flights) {
        const g = this.guns[f.gun];
        if (!g || f.age > MOUTH.lasts || f.seed % MOUTH.bakes.length !== k) continue;
        const h = (n: number): number => hash2(f.seed, n, 33);
        const [, my, mz] = (SEATS[ORDER[f.shot] as number] as (typeof SEATS)[number]).mouth;
        const a = g.angle + g.aim;
        const ahead = 1.0;
        Object.assign(put, {
          x: g.x + Math.cos(a) * ahead - Math.sin(a) * mz, y: WALL_H + my + 0.75, z: g.y + Math.sin(a) * ahead + Math.cos(a) * mz, outside: MOUTH.over,
          scale: MOUTH.scale[0] + (MOUTH.scale[1] - MOUTH.scale[0]) * h(1), turn: a + (h(2) - 0.5) * 2 * MOUTH.askew + mz * 0.25, mirrored: h(3) > 0.5, age: undefined, leave: 0, t: f.age, bright: 1, own: -1, calm, fade: MOUTH.thick * (1 - MOUTH.byDay * (1 - this.black) * smoothstep(0.35, 0.5, f.age)) * (1 - smoothstep(MOUTH.clears[0], MOUTH.clears[1], f.age)),
        });
        puffs.put(put);
      }
      any = puffs.end() || any;
    }
    this.wide = any;
  }

  dispose(): void {
    this.gone = true;
    setPushes([]);
    this.models.removeFromParent();
    this.models.dispose();
    this.trails.dispose();
    for (const p of this.strikes) p?.dispose();
    this.trio?.dispose();
    this.haze.dispose();
    this.shade.dispose();
    this.spikes.dispose();
    this.exhaust?.dispose();
    for (const p of this.puffs) p?.dispose();
    for (const b of this.bakes) b.dispose();
  }
}
