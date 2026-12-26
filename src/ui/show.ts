/**
 * What there is to show at this moment, for whichever painter draws it: where every monster, otter and turret points
 * and how it moves, how far the lever scene has run, which devices work, what flies through the air. It also words the
 * messages and plays the sounds, so that both painters look and sound like the same game. It reads the world and never
 * changes it.
 */
import { gunPlace } from '../sim/battle/mounts';
import { turretHome, turretSpot, turretTiles } from './parts';
import type { Goods } from '../config';
import type { Board } from '../sim/battle/battle';
import { aimedAt, placeOf } from '../sim/battle/byHand';
import { heldAt } from '../sim/battle/guns';
import { FOUR, frontOf, modulesOf, objectDef, seen } from '../sim/battle/derive';
import { deviceStatus, homeLine, paceHere, tankLevel } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { isThere } from '../sim/battle/pastime';
import { isBound } from '../sim/battle/travel';
import { stepOf } from '../sim/battle/raise';
import { readAmmo } from '../sim/battle/rounds';
import type { BattleState, Otter, StrikePlace } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { Camera, outOfSight } from './camera';
import { ViewMotion } from './viewMotion';
import { DIMMEST, LeverScene } from './lamps';
import { lookOf } from './looks';
import type { Cues } from './painter';
import { bedUnder, faceOf } from './panels';
import { Lids } from './racks';
import type { Grid } from './rays';
import type { Driven, Session, Spot } from './session';
import { gunSound, workSound, type RunningId } from './sfx/table';
import type { SoundName } from './sound';

const TAU = 2 * Math.PI;

/**
 * How the guns move on the screen. When they fire, at whom and whether they hit is the simulation's alone; this only
 * lets the eye follow it. [Claude, for testing]
 */
export const GUN = {
  /** Tiles a second a bullet flies in the picture, and the longest it takes: what it strikes answers when it is there. */
  bullet: 75, longest: 0.12,
  /** Seconds a gun keeps looking where it fired: the kick belongs to that shot. */
  hold: 0.14,
  /** The spring a gun turns on, in 1/s, and how much of its swing is damped (1 = it never swings past). A mortar is heavier. */
  turn: 17, damp: 0.68, heavy: 0.55,
  /** Seconds between two looks for the nearest monster. */
  look: 0.12,
  /** The heat one shot leaves in the barrel (1 = as hot as it gets), and the seconds in which two thirds of it are gone. */
  heat: 0.07, cool: 7,
  /** Changes a second: the head of a gun without power drops and rises; its power line grows brighter and quieter. */
  slack: 4, busy: 5,
  /** Seconds it takes to wake, and at most this share of what a gun aims before its first shot: none fires in its sleep. */
  wake: 0.4, early: 0.8,
};
/**
 * A gun that fires a stream of rounds (`Look.stream`): tiles a second a round flies, so slow that the eye follows it, but from afar it is there after `most` seconds; how
 * quickly the gun turns, and beyond which angle it hurries, since the simulation fires at the next one at once; the heat of
 * one shot; turns of the barrels: seconds to come up to speed and to run down, and how long it holds its speed after a shot;
 * how a hit is seen in whom it strikes: flash, push in tiles, push aside; `near` = guns closer together than this could cross
 * their barrels, so that every other one stands `rise` tiles higher. Whoever is `close` (tiles from its middle: right before
 * the mouth, and where that begins to tell) is `drives` times as hard driven back, never more than `held` tiles, falls
 * `thrown` along the shot, and only the places struck light up, not the whole of it. [Claude, for testing]
 */
export const STREAM_FIRE = { speed: 23, most: 0.3, quick: 0.75, far: 0.5, hurry: 1.8, heat: 0.034, barrels: 6, up: 0.25, down: 0.5, stays: 0.4, flash: 0.42, push: 0.16, aside: 0.34, near: 3.3, rise: 0.3, close: [3.1, 7.1] as const, drives: 1.4, held: 0.42, thrown: 0.3 };
/** How a shell throws those it does not kill: how high in tiles, for how many seconds, and how far. [Claude, for testing] */
const TOSS = { up: 0.55, seconds: 0.42, far: 0.75, reach: 2.4 };
/** Seconds this gun takes to wake. */
export const wakes = (weapon: { shotSeconds: number } | undefined): number => Math.min(GUN.wake, weapon ? weapon.shotSeconds * GUN.early : GUN.wake);
/**
 * A jet of fire: seconds it burns on after the last word of it (one comes every quarter of a second), how lazily the
 * nozzle follows and how far it turns in a second at most, and how fast it gets hot. [Claude, for testing]
 */
export const FLAME = { holds: 0.75, heavy: 0.4, turns: 2.4, heats: 0.25 };
/** The heat at which a monster's stone glows its brightest, in degrees. */
const WHITE_HOT = 1000;
/** Pieces an hour from which on a device no longer tells of each one: that would be a rattle. [Claude, for testing] */
const STREAM = 12;

/** Between these two heats a shell grows soft: what glanced off it bites. */
const SOFTENS = [0.4, 0.8] as const;
const glancing = ({ def, heat }: { def: string; heat: number }): number => {
  if (!lookOf(def).shell) return 0;
  const k = Math.max(0, Math.min(1, (heat - SOFTENS[0]) / (SOFTENS[1] - SOFTENS[0])));
  return 1 - k * k * (3 - 2 * k);
};
const heatOf = (m: { heat: number }): number => Math.min(1, m.heat / WHITE_HOT);
/** Seconds a bullet is on its way in the picture. */
export const flight = (from: Spot, to: Spot): number => Math.min(GUN.longest, Math.hypot(to.x - from.x, to.y - from.y) / GUN.bullet);

export interface MonsterView {
  def: string;
  /** 0-1: how hot it is; from about 0.4 on its stone is soft. */
  heat: number;
  x: number;
  y: number;
  angle: number;
  /** Seconds until it snaps to a new angle. */
  snap: number;
  flash: number;
  /** Knock from the last hit, in tiles. */
  kx: number;
  ky: number;
  blink: number;
  /** 0-1: how far it has thrown itself into a strike; below 0 it draws back. */
  beat: number;
  /** Seconds it has been on its way: turns its steps. */
  walked: number;
  /** A wave of air throws it from here to where the world has it. */
  shove: { x: number; y: number; age: number } | null;
  /** Seconds for which it is still dazed by it. */
  stun: number;
  act: 'stand' | 'walk' | 'strike' | 'push';
  /** Where it wants to go or strike, without the tics of `angle`. */
  want: number;
  /** How far the strike has thrown it, in tiles: part of x and y. */
  thrown: readonly [number, number];
  /** Seconds until its blow lands, and between two blows; 0 between = it does not strike. */
  left: number;
  every: number;
  /** Which way the last blow drove it. */
  driven: number;
  /** Seconds since a shell threw it up, and how strongly (0-1). `up` = how high it is over its place now. */
  tossed: number;
  toss: number;
  up: number;
  /** 0-1: how much of it a stream of rounds has knocked off; `struck` = one of them has hit it. */
  worn: number;
  struck: boolean;
}

export interface MountView {
  /** Its middle. */
  at: Spot;
  angle: number;
  kick: number;
  /** Seconds since it fired. */
  fired: number;
  /** How often it has fired. */
  shots: number;
  /** Seconds for which its jet of fire goes on burning; 0 = it has none. */
  burns: number;
  /** The weapon whose jet it is. */
  burner: string;
  /** Monster it fired at last. */
  target: number;
  /** Where the target was last seen. */
  aim: Spot | null;
  held: number;
  /** How fast it turns, in radians a second, and the seconds until it looks for the nearest monster again. */
  turning: number;
  look: number;
  /** 0 = folded, 1 = awake. */
  awake: number;
  /** 0-1: how hot the barrel is. */
  heat: number;
  /** 0-1: how far it hangs its head for want of power. */
  slack: number;
  /** 0-1: whether it draws the current of a gun that fires or only that of one that waits. */
  busy: number;
  /** How much of its magazine is left, 0-1; 1 also for a turret that needs no ammunition. */
  full: number;
  /** Barrels that turn: how often they have gone round, and the share of their full speed. */
  spin: number;
  whirl: number;
  /** Tiles it stands higher than usual: every other one of guns whose long barrels could cross. */
  rise: number;
}

export interface OtterView {
  angle: number;
  kick: number;
  /** Seconds since it fired. */
  fired: number;
  hurt: number;
  aim: number | null;
  aimed: number;
  walked: number;
}

export interface FlyingShell {
  x0: number;
  y0: number;
  x: number;
  y: number;
  start: number;
  land: number;
  /** It stays with the ground, which passes while the machine drives. */
  ground: boolean;
  /** Its whistle has begun. */
  falls: boolean;
}

/** Seconds from the end of the work on a better wall to the blow with which it is done, by its step. [Claude, for testing] */
export const SETS = [0, 0.6, 1.2] as const;
/** A wall that was just raised: seconds since then, and when the blow is heard. */
export interface Raised {
  age: number;
  blow: number;
}

/**
 * A wave of air that pushes monsters back. No weapon of the game sends one since the launcher was taken out [director 2026-12-26]; its
 * picture is kept for the pulse emitter, and the firing range (tools/range) shows it.
 */
export interface ShockWave {
  from: Spot;
  angle: number;
  /** Tiles it reaches from the muzzle, and how wide it is there. */
  reach: number;
  wide: number;
  /** Seconds that those it struck stand still. */
  still: number;
  /** Who it struck, and how far that one goes. The world has them there already. */
  pushed: { id: number; dx: number; dy: number }[];
}

const STILL: Driven = { x: 0, y: 0, gone: 0 };

/** How a shockwave runs: seconds until it is over, how it slows down, and seconds that those it strikes slide. [Claude, for testing] */
const BLOW = { seconds: 0.42, slows: 2.2, slide: 0.42 };
/** Tiles the front has come after `age` seconds. */
export const waveFront = (age: number, reach: number): number => reach * (1 - (1 - Math.min(1, age / BLOW.seconds)) ** BLOW.slows);
/** Seconds until it is `far` tiles away. */
const waveArrives = (far: number, reach: number): number => BLOW.seconds * (1 - (1 - Math.min(1, far / reach)) ** (1 / BLOW.slows));

/** A monster the dark has taken: it fades within three seconds. */
export interface Ghost {
  x: number;
  y: number;
  id: number;
  angle: number;
  age: number;
}
export const GHOST_SECONDS = 3;
/** Strokes of a rig's beam in a second of slow pumping; over a field it is as many times faster as it brings up more. [Claude, for testing] */
export const STROKES = 0.12;

export type Say = (key: string, values?: Record<string, string | number>, urgent?: boolean) => void;
/** Seconds without a shot after which a gun that fires like a saw is thought to have stopped. [Claude, for testing] */
const STOPS = 0.3;

export type Play = (sound: SoundName, at?: Spot, power?: number, seconds?: number) => void;

/** Pixels that the panels take at the left and, with one open, at the right. */
const LEFT_PANELS = 220;
const RIGHT_PANELS = 328;
/** Tiles that stay free around the machine in a small window, both sides together: what hangs on the hull has room there. */
const AROUND = 2;

/** Is the machine on a way, or about to set out? Also while it lowers the anchors at its end, and while it waits for fuel. */
function underWay({ travel }: BattleState): boolean {
  return travel.phase !== 'anchored' || travel.leaving || travel.way !== null;
}

/** What the panels take at each edge of a small window, in pixels of the page. */
export interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The generator starts on a new tier: its light sinks for a second, comes up stronger than before and settles. One
 * fall and one rise, so it is a single flash however large it is on the screen. [Claude, for testing]
 */
const SURGE = { sink: 0.35, low: 0.2, wait: 1, rise: 0.6, high: 1.45, settle: 2.5 };
export function surge(t: number): number {
  const { sink, low, wait, rise, high, settle } = SURGE;
  const ease = (from: number, to: number, k: number): number => from + (to - from) * k * k * (3 - 2 * k);
  if (t < sink) return ease(1, low, t / sink);
  if (t < wait) return low;
  if (t < wait + rise) return ease(low, high, (t - wait) / rise);
  if (t < wait + rise + settle) return ease(high, 1, (t - wait - rise) / settle);
  return 1;
}

export class Show {
  readonly camera = new Camera();
  readonly motion = new ViewMotion();
  /** What the panels cover in a small window; null = a window with the usual room for them. */
  covered: Edges | null = null;
  private coverKey = '';
  /** Where the view was put when it was last centred, and the zoom before that. */
  private home: { x: number; y: number; view: number } | null = null;
  private before = 0;
  readonly scene = new LeverScene();
  /** Nobody is on the machine: the otters of a new game are still to be chosen. */
  empty = false;
  /** Seconds of the picture's own time. */
  now = 0;
  monsters = new Map<number, MonsterView>();
  mounts = new Map<number, MountView>();
  otters = new Map<number, OtterView>();
  /** Walls that were just struck, by tile. */
  wallHits = new Map<number, { age: number; dx: number; dy: number; power: number }>();
  /** Walls that were just raised, by tile. */
  readonly raisedWalls = new Map<number, Raised>();
  shells: FlyingShell[] = [];
  ghosts: Ghost[] = [];
  grid: Grid = { width: 0, height: 0, blocks: new Uint8Array() };
  /** Tiles of the turrets that have a target but no power. */
  off = new Set<number>();
  /** 0-1: how far the dark era has closed in. */
  gloom = 0;
  /** 0-1: daylight. */
  daylight = 0;
  /** Where the machine has driven to. */
  ground: Driven = STILL;
  /** What it has driven since the last frame: the ground went by the other way. */
  passed: Driven = STILL;
  /** How far the view was carried since the last frame, in tiles of the map: all that moves it but the player's hand. The picture is blended by it (look/flow.ts). */
  slid: Spot = { x: 0, y: 0 };
  /** C was pressed on the way: the view goes along with the machine until that is out of the picture or has arrived. */
  along = false;
  /** The machine is out of the picture: the view does not go along with it. */
  private lost = false;
  /** The player has moved the view since the last frame. */
  private touched = false;
  /** Does it drive up or down rather than across? */
  upright = false;
  /** Seconds of the battle that passed since the last frame: 0 while it is paused. */
  dt = 0;
  /** The share of their power the machines get; it follows slowly. */
  private homeShare = 1;
  /** How far the beam of each rig has gone, in strokes, by its id: on bare ground `STROKES` a second. */
  private readonly beams = new Map<number, number>();
  strokes(id: number): number {
    return this.beams.get(id) ?? 0;
  }
  /** Seconds since the generator was raised a tier. */
  private raised = Infinity;
  /** 0-1: does the generator run? Its fire dies down and comes up in about a second. [Claude, for testing] */
  burning = 1;
  /** How hard the generator burns: 1 while it runs, 0 once it has stopped, and up and down while it starts on a new tier. */
  get surge(): number {
    return surge(this.raised) * this.burning;
  }
  /** The generator has its new tier, but its light is still sinking: the picture changes when that is done. */
  get changing(): boolean {
    return this.raised < SURGE.sink;
  }
  /** Ids of the devices that work right now. */
  working = new Set<number>();
  /** How far the racks stand open, and which one the player has clicked. */
  readonly lids = new Lids();
  private wokenBefore = new Set<number>();
  private lampsChanged = 0;
  /** Bullets on their way to someone who will live. */
  private bullets: { left: number; id: number; angle: number; far: number; aside: number; flash: number; glances: number; wears: boolean; near: number }[] = [];

  constructor(
    private readonly play: Play,
    private readonly say: Say,
    /** The painter's, once there is one. */
    public cues: Cues | null = null,
  ) {}

  /** Starts showing another battle, or another moment of it. */
  settle(session: Session): void {
    const board = session.board();
    const { b } = board;
    this.cues?.clear();
    this.monsters.clear();
    this.mounts.clear();
    this.firing.clear();
    this.otters.clear();
    this.wallHits.clear();
    this.raisedWalls.clear();
    this.lids.settle();
    this.levels.clear();
    this.raised = Infinity;
    this.burning = this.scene.source = b.fuel.running ? 1 : 0;
    this.shells = [];
    this.bullets = [];
    this.ghosts = [];
    this.ground = session.ground;
    this.passed = STILL;
    this.slid = { x: 0, y: 0 };
    this.along = this.lost = this.touched = false;
    this.motion.stop();
    this.gloom = b.era.dark ? 1 : 0;
    this.scene.settle(b.leverDown);
    this.wokenBefore = new Set(b.leverDown ? Object.keys(board.map.mount).map(Number) : []);
    this.lampsChanged = b.leverDown ? 1000 : 0;
  }

  /** Shows the whole machine between the panels: a tall or a long one from further away. */
  centre(session: Session): void {
    const { b, d } = session.board();
    const { camera, covered } = this;
    const { width, height, dots } = camera;
    const { map } = session.world.state;
    this.before = camera.view;
    const least = 20 + d.box.h - b.deck.size;
    if (covered) {
      const { left, right, top, bottom } = covered;
      const wide = Math.max(width * 0.4, width - (left + right) * dots);
      const high = Math.max(height * 0.3, height - (top + bottom) * dots);
      camera.view = Math.max(camera.view, least, (height * (d.box.w + AROUND)) / wide, (height * (d.box.h + AROUND) * camera.flat) / high);
      camera.x = d.box.x + d.box.w / 2 + ((right - left) * dots) / 2 / camera.scale;
      camera.y = d.box.y + d.box.h / 2 + ((bottom - top) * dots) / 2 / camera.scale / camera.flat;
    } else {
      // In a very narrow window the panels lie over the machine rather than that it shrinks to a dot.
      const free = Math.max(width * 0.4, width - (LEFT_PANELS + RIGHT_PANELS) * dots);
      camera.view = Math.max(camera.view, least, (height * d.box.w) / free);
      camera.x = d.box.x + d.box.w / 2 + ((RIGHT_PANELS - LEFT_PANELS) * dots) / 2 / camera.scale;
      // A little above the middle, clear of the panel below.
      camera.y = d.box.y + d.box.h / 2 + 0.25;
    }
    camera.keepOn(map.width, map.height);
    this.home = { x: camera.x, y: camera.y, view: camera.view };
  }

  /** Back to the machine, in a short glide. On its way the view then goes along with it; in a raid it does so anyway, and only until the raid is over. */
  back(session: Session): void {
    const { camera } = this;
    const { x, y, view } = camera;
    this.centre(session);
    const { b } = session.board();
    this.along ||= underWay(b) && b.raid === null;
    this.lost = false;
    Object.assign(camera, { x, y, view });
    if (this.home) this.motion.send(camera, this.home);
  }

  /** Shows a place of the map, in a short glide. */
  goTo(x: number, y: number, session: Session): void {
    const { camera } = this;
    const { map } = session.world.state;
    const was = { x: camera.x, y: camera.y };
    Object.assign(camera, { x, y }).keepOn(map.width, map.height);
    const to = { x: camera.x, y: camera.y, view: camera.view };
    // What it is sent to counts from now on, not what it passes on the way.
    this.lost = !camera.sees(session.board().d.box);
    this.motion.send(Object.assign(camera, was), to);
  }

  /** The player drags the view, by pixels of the picture. */
  pan(dx: number, dy: number): void {
    this.motion.hold();
    this.camera.pan(dx, dy);
    this.touched = true;
  }

  /** The player zooms around a point of the picture. */
  zoom(factor: number, px: number, py: number): void {
    this.motion.hold();
    this.camera.zoom(factor, px, py);
    this.touched = true;
  }

  /**
   * In the light the view rests on the ground while the machine drives [director]: the machine keeps its tiles of the
   * map and the ground passes, so the view goes with the ground, as far as the map reaches. It goes along with the
   * machine in a raid [director], after C, and in the dark, where the way has no end.
   */
  private follow(session: Session, b: BattleState, box: Board['d']['box'], real: number): void {
    const { camera, motion } = this;
    if (!underWay(b)) this.along = false;
    // One that is out of the picture drags nothing along, until the player has it back in the picture or it has come well
    // into it by itself: whole, or with its middle if it is too large for the window.
    if (!motion.gliding) {
      const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2, w: 0, h: 0 };
      if (!camera.sees(box)) this.lost = true;
      else if (this.touched || camera.sees(box, true) || (!camera.fits(box) && camera.sees(middle, true))) this.lost = false;
    }
    if (this.lost) this.along = false;
    this.touched = false;
    const { x, y } = camera;
    motion.move(camera, session.world.state.map, this.passed, b.era.dark || (!this.lost && (this.along || b.raid !== null)), real, session.paused);
    this.slid = { x: camera.x - x, y: camera.y - y };
  }

  /**
   * The window or what the panels take of it has changed. A view that the player has not touched since it was centred is
   * centred again; any other keeps its place in the middle of the free part.
   */
  cover(edges: Edges | null, session: Session): void {
    const { camera, home } = this;
    const key = `${camera.width} ${camera.height} ${camera.flat} ${JSON.stringify(edges)}`;
    if (key === this.coverKey) return;
    const first = this.coverKey === '';
    const near = (p: number, q: number): boolean => Math.abs(p - q) < 1e-6;
    this.coverKey = key;
    const was = this.covered;
    this.covered = edges;
    if (first || (home && near(home.x, camera.x) && near(home.y, camera.y) && near(home.view, camera.view))) {
      this.motion.hold();
      camera.view = this.before;
      this.centre(session);
      return;
    }
    const aside = (e: Edges | null): number => (e ? e.right - e.left : RIGHT_PANELS - LEFT_PANELS);
    camera.x += ((aside(edges) - aside(was)) * camera.dots) / 2 / camera.scale;
    camera.y += (((edges ? edges.bottom - edges.top : 0) - (was ? was.bottom - was.top : 0)) * camera.dots) / 2 / camera.scale / camera.flat;
  }

  /** How bright the room lights are: they draw nothing, but they show how short home power is (docs/design/power-research-craft-skills.md, 2.10). */
  get roomLight(): number {
    return DIMMEST + (1 - DIMMEST) * this.homeShare;
  }

  // ---- what happened

  handle(events: readonly GameEvent[], session: Session): void {
    if (events.length === 0) return;
    if (events.some((e) => e.type === 'module.joined')) this.centre(session);
    const board = session.board();
    const { b, cfg, config, d } = board;
    const middle = (tile: number): Spot => ({ x: (tile % d.width) + 0.5, y: Math.floor(tile / d.width) + 0.5 });
    for (const e of events) {
      switch (e.type) {
        case 'raid.alarm':
          this.play('alarm');
          this.say('say.alarm', { n: e.raid + 1 }, true);
          break;
        case 'lever.changed':
          this.scene.pull(e.down);
          this.lampsChanged = 0;
          this.wokenBefore.clear();
          this.play(e.down ? 'leverDown' : 'leverUp');
          this.cues?.leverPulled(e.down, this.scene.heart);
          if (e.down) this.say('say.lever');
          break;
        case 'shot': {
          const from = { x: e.fromX + 0.5, y: e.fromY + 0.5 };
          const target = this.monsters.get(e.target);
          const to = target ? { x: target.x, y: target.y } : { x: e.x + 0.5, y: e.y + 0.5 };
          const byHand = e.weapon === cfg.otter.weapon;
          const angle = Math.atan2(to.y - from.y, to.x - from.x);
          const stream = lookOf(e.weapon).stream === true;
          if (byHand) {
            const o = this.otterView(e.shooter);
            o.kick = 1;
            o.fired = 0;
            o.aim = angle;
            o.aimed = 1.4;
          } else {
            const m = this.mountView(e.shooter);
            // One that fires all the time follows its target; a single shot has to come from where the barrel points.
            if (!stream || Number.isNaN(m.angle)) {
              m.angle = angle;
              m.turning = 0;
            }
            m.kick = 1;
            m.fired = 0;
            m.shots++;
            m.heat = Math.min(1, m.heat + (stream ? STREAM_FIRE.heat : GUN.heat));
            m.target = e.target;
            m.aim = to;
            m.held = 0.8;
          }
          const glances = target ? glancing(target) : 0;
          if (stream) {
            const speed = Math.max(1, session.speed);
            const far = Math.hypot(to.x - from.x, to.y - from.y);
            const left = Math.min(STREAM_FIRE.most, far / STREAM_FIRE.speed) / speed;
            const u = Math.max(0, Math.min(1, (far - STREAM_FIRE.close[0]) / (STREAM_FIRE.close[1] - STREAM_FIRE.close[0])));
            const near = 1 - u * u * (3 - 2 * u);
            if (this.cues?.streamed) this.cues.streamed({ gun: e.shooter, weapon: e.weapon, from, to, angle: this.mountView(e.shooter).angle, target: target ? e.target : -1, hit: e.hit, glances, flight: left, near });
            else this.cues?.shot(from, to, false, e.hit, glances);
            this.fires(e.weapon, e.shooter, from);
            if (e.hit && target) this.bullets.push({ left, id: e.target, angle, far: STREAM_FIRE.push * (1 + (STREAM_FIRE.drives - 1) * near) * (1 - 0.65 * glances), aside: STREAM_FIRE.aside * (1 - 0.8 * near) * (1 - 0.65 * glances), flash: Math.random() < near ? 0 : STREAM_FIRE.flash * (1 - 0.65 * glances), glances, wears: true, near });
            break;
          }
          this.cues?.shot(from, to, byHand, e.hit, glances);
          this.fires(e.weapon, e.shooter, from);
          this.play('caseFalls', from);
          if (e.hit && target) {
            target.driven = angle;
            const far = (byHand ? 0.1 : 0.3) * (1 - 0.75 * glances);
            this.bullets.push({ left: flight(from, to), id: e.target, angle, far, aside: far, flash: 1 - 0.7 * glances, glances, wears: false, near: 0 });
          }
          break;
        }
        case 'flame': {
          const from = { x: e.fromX + 0.5, y: e.fromY + 0.5 };
          const to = { x: e.x + 0.5, y: e.y + 0.5 };
          const m = this.mountView(e.shooter);
          // It is led smoothly from one word to the next: only a jet that begins has to point the right way at once.
          if (m.burns <= 0) {
            m.angle = Math.atan2(to.y - from.y, to.x - from.x);
            m.turning = 0;
            m.shots++;
            this.fires(e.weapon, e.shooter, from);
          }
          m.burner = e.weapon;
          // No further word comes while it rests: the jet ends with its last burst.
          const holds = e.last ? (cfg.weapons[e.weapon]?.shotSeconds ?? 0) : FLAME.holds;
          m.burns = holds;
          m.fired = 0;
          m.aim = to;
          m.held = 0.8;
          this.cues?.flamed?.(e.shooter, from, m.angle, cfg.weapons[e.weapon]?.heatRange ?? 0, holds);
          break;
        }
        case 'shell.fired': {
          const from = turretSpot(board, e.tile);
          // The ground lies in the picture where it has passed to so far, between whole tiles.
          const off = e.ground ? { x: b.travel.x - this.ground.x, y: b.travel.y - this.ground.y } : { x: 0, y: 0 };
          const to = { x: e.x + 0.5 + off.x, y: e.y + 0.5 + off.y };
          const m = this.mountView(e.tile);
          m.angle = Math.atan2(to.y - from.y, to.x - from.x);
          m.turning = 0;
          m.kick = 1;
          m.fired = 0;
          m.shots++;
          m.aim = to;
          this.shells.push({ x0: from.x, y0: from.y, x: to.x, y: to.y, start: e.tick, land: e.land, ground: e.ground, falls: false });
          this.cues?.shellFired(from, to);
          this.fires(board.map.mount[String(e.tile)]?.def ?? '', e.tile, from);
          break;
        }
        case 'shell.landed': {
          // One that belongs to the ground comes down where it was seen to fly, among the monsters there.
          const far = (s: FlyingShell): number => Math.hypot(s.x - e.x - 0.5, s.y - e.y - 0.5);
          const [own] = this.shells.filter((s) => s.ground && s.land <= e.tick && far(s) < 1.5).sort((p, q) => far(p) - far(q));
          const at = own ? { x: own.x, y: own.y } : { x: e.x + 0.5, y: e.y + 0.5 };
          this.shells = this.shells.filter((s) => s.land > e.tick);
          this.cues?.shellLanded(at);
          this.play('blast', at);
          for (const m of this.monsters.values()) {
            const dx = m.x - at.x;
            const dy = m.y - at.y;
            const far = Math.hypot(dx, dy);
            if (far > TOSS.reach) continue;
            const k = 1 - far / TOSS.reach;
            m.kx += (dx / (far + 0.2)) * k * TOSS.far;
            m.ky += (dy / (far + 0.2)) * k * TOSS.far;
            m.driven = Math.atan2(dy, dx);
            m.tossed = 0;
            m.toss = k;
            m.flash = 1;
          }
          break;
        }
        case 'monster.died': {
          const m = this.monsters.get(e.id);
          const at = m ? { x: m.x, y: m.y } : { x: e.x + 0.5, y: e.y + 0.5 };
          // It stands until the bullet is there.
          const wait = Math.max(0, ...this.bullets.filter((q) => q.id === e.id).map((q) => q.left));
          // A stream close by drives it to the ground along its way.
          const last = this.bullets.find((q) => q.id === e.id && q.near > 0);
          this.bullets = this.bullets.filter((q) => q.id !== e.id);
          this.cues?.monsterDied(e.id, m?.def || cfg.raids.monster, at, last?.angle ?? m?.driven ?? 0, { after: wait, thrown: m && m.tossed === 0 ? m.toss : STREAM_FIRE.thrown * (last?.near ?? 0), heat: m?.heat ?? 0, worn: m?.worn ?? 0 });
          this.monsters.delete(e.id);
          this.play('death', at);
          break;
        }
        case 'wall.struck': {
          const wall = middle(e.tile);
          const from = middle(e.from);
          const dx = wall.x - from.x;
          const dy = wall.y - from.y;
          const at = { x: wall.x - dx * 0.5, y: wall.y - dy * 0.5 };
          this.wallHits.set(e.tile, { age: 0, dx, dy, power: e.crowd });
          this.cues?.wallStruck(at, dx, dy, e.crowd);
          this.play('wallHit', wall, e.crowd / cfg.push.cap);
          break;
        }
        case 'structure.wrecked': {
          const at = middle(e.tile);
          this.wallHits.delete(e.tile);
          // A large gun falls with any wall of its block.
          const home = turretHome(board, e.tile);
          this.mounts.delete(home);
          this.cues?.wrecked(at, board.map.mount[String(home)]?.def ?? board.map.base[String(e.tile)]?.def ?? '');
          this.play('collapse', at);
          break;
        }
        case 'breach':
          this.say('say.breach', {}, true);
          break;
        case 'goods.moved':
          if (e.tile >= 0) this.lids.moved.add(e.tile);
          break;
        case 'otter.struck': {
          this.otterView(e.otter).hurt = 1;
          const o = session.spot('otter', e.otter);
          if (o) this.play('otterHit', { x: o.x + 0.5, y: o.y + 0.5 });
          break;
        }
        case 'otter.down': {
          const o = b.otters.find((x) => x.id === e.otter);
          if (o) {
            this.cues?.otterFell({ x: o.x + 0.5, y: o.y + 0.5 });
            this.play('otterDown', { x: o.x + 0.5, y: o.y + 0.5 });
            this.say(`say.down.${e.cause}`, { name: o.name }, true);
          }
          break;
        }
        case 'otter.geared':
          this.play('gear');
          break;
        case 'land.crushed':
          this.play('crush', middle(e.tile));
          this.cues?.crushed(middle(e.tile));
          break;
        case 'land.dug':
          this.cues?.dugOut(middle(e.tile), e.item);
          this.play('dug', middle(e.tile));
          break;
        case 'wall.raised':
          // The blow at the end of it is all that is heard and seen of the work.
          this.raisedWalls.set(e.tile, { age: 0, blow: config.buildings[e.def]?.door === true ? 0 : (SETS[stepOf(cfg, e.def)] ?? 0) });
          break;
        case 'generator.upgraded':
          this.raised = 0;
          this.play('raised', this.scene.heart);
          break;
        case 'job.done':
          // The generator has its own moment.
          if (e.kind === 'upgrade') break;
          if (events.some((x) => x.type === 'wall.raised' && x.tile === e.tile)) break;
          this.cues?.built(middle(e.tile));
          this.play('built', middle(e.tile));
          break;
        case 'raid.cleared':
          // The dark takes the monsters of a raid that is still on; its own message says so.
          if (b.era.dark) break;
          // No sound of its own: what follows is the quiet (`Sound.accompany`) [director 2026-12-26].
          this.say('say.cleared', { n: e.raid + 1 });
          break;
        case 'device.made': {
          const o = b.objects.find((x) => x.id === e.object);
          const device = o && objectDef(cfg, o).device;
          if (!o || !device?.crewed || session.speed > 3 || paceHere(board, device, o.makes, o) > STREAM) break;
          const at = middle(o.tile);
          if (lookOf(o.def).sheds) this.cues?.made(at);
          this.play(workSound(o.def), at);
          break;
        }
        case 'travel.changed':
          this.say(`say.${e.phase}`);
          if (e.phase === 'moving') this.cues?.drivesOff();
          // The arms take as long as the state says; in fast time the sound is only the end of itself.
          if (e.phase === 'folding' || e.phase === 'lowering') this.play(e.phase === 'folding' ? 'anchorUp' : 'anchorDown', undefined, 1, (e.phase === 'folding' ? cfg.travel.foldSeconds : cfg.travel.lowerSeconds) / Math.max(1, session.speed));
          else this.play(e.phase === 'moving' ? 'driveOff' : 'anchorHome');
          if (e.phase === 'anchored') this.cues?.anchored([d.box.x - 0.8, d.box.x + d.box.w + 0.8].flatMap((x) => [d.box.y - 0.8, d.box.y + d.box.h + 0.8].map((y) => ({ x, y }))));
          break;
        case 'travel.fueled':
          this.say('say.fueled');
          break;
        case 'fuel.empty':
          this.play('powerOff');
          this.say('say.fuelEmpty', {}, true);
          break;
        case 'generator.stopped':
          this.play('powerOff');
          this.say('say.generatorStopped', {}, true);
          break;
        case 'generator.started':
          this.play('powerOn');
          this.say('say.generatorStarted');
          break;
        case 'era.notice':
          this.play('notice');
          this.say('say.notice');
          break;
        case 'research.done':
          this.play('notice');
          break;
        case 'era.warning':
          this.play('warning');
          // A standing machine has the banner, which is more urgent and says what to do.
          if (isBound(b.travel, true) && fuelPlan(board, session.sky).advice === null) this.say('say.warning', { hours: cfg.era.warningHours }, true);
          break;
        case 'era.dark':
          this.ghosts = e.swallowed.map((at, i) => ({ x: at.x + 0.5, y: at.y + 0.5, id: i, angle: i * 2.4, age: 0 }));
          // In the light the machine may have driven out of the picture; in the dark nothing else is left to see [ops 2026-12-26].
          if (outOfSight(this.camera, session.board().d)) this.back(session);
          this.say(e.swallowed.length > 0 ? 'say.darkTakes' : 'say.dark', {}, true);
          this.play('darkFalls');
          break;
        case 'food.short':
          // Quiet the day before, when only the chip comes up; in the dark the game slows down for it.
          if (e.dark) this.say('say.foodShort', {}, true);
          break;
        case 'era.short':
          this.play('notice');
          this.say('say.short', {}, true);
          break;
        case 'era.lightSoon':
          this.play('notice');
          this.say('say.lightSoon', { hours: cfg.era.warningHours });
          break;
        case 'era.light':
          this.play('lightReturns');
          this.say('say.light');
          break;
        case 'rescue.called':
          this.play('notice');
          this.say('say.called');
          break;
        case 'rescue.missed':
          this.say('say.missed');
          break;
        case 'rescue.opened':
          this.play('opened');
          this.say('say.opened');
          break;
        case 'run.over':
          this.play(e.result === 'win' ? 'lightReturns' : 'lost');
          break;
        default:
          break;
      }
    }
  }

  /** A wave of air leaves `from`. */
  wave(w: ShockWave): void {
    for (const p of w.pushed) {
      const v = this.monsters.get(p.id);
      if (!v) continue;
      // Each is caught when the front is there; from then on they slide as one.
      v.shove = { x: v.x, y: v.y, age: -waveArrives(Math.hypot(v.x - w.from.x, v.y - w.from.y), w.reach) };
      v.stun = Math.max(v.stun, w.still - v.shove.age);
    }
    this.cues?.waved?.(w.from, w.angle, w.reach, w.wide);
    this.play('wave', w.from);
  }

  private monsterView(id: number, at: Spot): MonsterView {
    let v = this.monsters.get(id);
    if (!v) {
      v = { def: '', heat: 0, x: at.x + 0.5, y: at.y + 0.5, angle: Math.random() * TAU, snap: 0, flash: 0, kx: 0, ky: 0, blink: Math.random() * 6, beat: 0, walked: Math.random() * 9, act: 'stand', want: 0, thrown: [0, 0], left: 0, every: 0, driven: 0, tossed: 1000, toss: 0, up: 0, shove: null, stun: 0, worn: 0, struck: false };
      this.monsters.set(id, v);
    }
    return v;
  }

  mountView(tile: number): MountView {
    let v = this.mounts.get(tile);
    if (!v) {
      v = { at: { x: 0, y: 0 }, angle: NaN, kick: 0, fired: 1000, shots: 0, burns: 0, burner: '', target: -1, aim: null, held: 0, turning: 0, look: 0, awake: this.scene.awake(tile), heat: 0, slack: 0, busy: 0, full: 1, spin: 0, whirl: 0, rise: 0 };
      this.mounts.set(tile, v);
    }
    return v;
  }

  otterView(id: number): OtterView {
    let v = this.otters.get(id);
    if (!v) {
      v = { angle: Math.PI / 2, kick: 0, fired: 1000, hurt: 0, aim: null, aimed: 0, walked: 0 };
      this.otters.set(id, v);
    }
    return v;
  }

  // ---- time

  /** `real` = seconds since the last frame; the picture stands still while the battle is paused. */
  update(session: Session, real: number): void {
    const board = session.board();
    const { b, d, cfg, config } = board;
    const still = session.paused;
    const dt = still ? 0 : real * session.speed;
    this.now += still ? 0 : real;
    this.raised += still ? 0 : real;
    this.burning = Math.max(0, Math.min(1, this.burning + (still ? 0 : b.fuel.running ? real : -real)));
    this.grid = { width: d.width, height: d.height, blocks: d.sight };
    this.dt = dt;
    const { x, y, gone } = session.ground;
    this.passed = { x: x - this.ground.x, y: y - this.ground.y, gone: gone - this.ground.gone };
    this.ground = { x, y, gone };
    this.follow(session, b, d.box, real);
    if (b.travel.way) this.upright = Math.abs(b.travel.way.dy) > Math.abs(b.travel.way.dx);
    const near = (from: number, to: number): number => (from < to ? Math.min(to, from + real / 2) : Math.max(to, from - real / 2));
    this.gloom = near(this.gloom, b.era.dark ? 1 : 0);
    this.daylight = b.era.dark ? 0 : dayShare(session.sky.hour);
    for (const g of this.ghosts) g.age += still ? 0 : real;
    this.ghosts = this.ghosts.filter((g) => g.age < GHOST_SECONDS);
    for (const [tile, r] of this.raisedWalls) {
      r.age += still ? 0 : real;
      if (r.age < r.blow) continue;
      this.raisedWalls.delete(tile);
      this.play('built', { x: (tile % d.width) + 0.5, y: Math.floor(tile / d.width) + 0.5 });
    }
    const { aiming } = b;
    this.off = new Set(Object.keys(aiming).filter((key) => (aiming[key]?.onSince ?? 0) < 0).map(Number));
    const { tick } = session.world.clock;
    this.shells = this.shells.filter((s) => s.land > tick);
    for (const s of this.shells) {
      if (s.ground) {
        s.x -= this.passed.x;
        s.y -= this.passed.y;
      }
      if (s.falls || tick < s.start + (s.land - s.start) * 0.45) continue;
      s.falls = true;
      this.play('fall', s, 1, (s.land - tick) / config.tickRate / Math.max(1, session.speed));
    }
    this.working = new Set(b.objects.filter((o) => objectDef(cfg, o).device && deviceStatus(board, o) === 'working').map((o) => o.id));
    this.homeShare += (homeLine(board).share - this.homeShare) * Math.min(1, dt * 2);
    this.nod(board, still ? 0 : real);
    for (const o of b.objects) if (objectDef(cfg, o).tankVolume > 0) this.levels.set(o.id, follow(this.levels.get(o.id), tankLevel(board, o), dt));
    this.lids.update(board, real);
    this.scene.refresh(board, this.grid);
    this.scene.source = this.burning;
    this.scene.update(still ? 0 : real);
    this.leverSounds();
    for (const q of this.bullets) {
      q.left -= still ? 0 : real;
      const m = q.left <= 0 ? this.monsters.get(q.id) : undefined;
      if (!m) continue;
      m.flash = q.wears ? Math.max(m.flash, q.flash) : q.flash;
      // Driven back, and jerked aside.
      const jerk = (Math.random() - 0.5) * q.aside;
      m.kx += Math.cos(q.angle) * q.far - Math.sin(q.angle) * jerk;
      m.ky += Math.sin(q.angle) * q.far + Math.cos(q.angle) * jerk;
      if (q.wears) {
        m.driven = q.angle;
        m.struck = true;
        const off = Math.hypot(m.kx, m.ky);
        if (off > STREAM_FIRE.held) {
          m.kx *= STREAM_FIRE.held / off;
          m.ky *= STREAM_FIRE.held / off;
        }
      }
      this.play(q.glances > 0.5 ? 'glance' : 'hit', m);
    }
    this.bullets = this.bullets.filter((q) => q.left > 0);
    for (const [shooter, f] of this.firing) {
      f.left -= still ? 0 : real;
      if (f.left > 0) continue;
      this.firing.delete(shooter);
      this.falls(f.weapon, f.at);
    }

    const places = new Map<string, StrikePlace>(b.places.map((p) => [p.id, p]));
    const alive = new Set<number>();
    for (const m of b.monsters) {
      const at = session.spot('monster', m.id);
      if (!at) continue;
      alive.add(m.id);
      const v = this.monsterView(m.id, at);
      const def = cfg.monsters[m.def];
      v.def = m.def;
      v.heat += (heatOf(m) - v.heat) * Math.min(1, dt * 8);
      // What it has lost is what is gone of its health, seen a moment later, as the rounds arrive.
      if (v.struck && def) v.worn += (Math.max(0, 1 - m.hp / def.hp) - v.worn) * Math.min(1, dt * 6);
      let ox = 0;
      let oy = 0;
      let want = v.angle;
      const place = m.place === '' ? undefined : places.get(m.place);
      v.tossed += dt;
      const air = v.tossed / TOSS.seconds;
      v.up = air < 1 ? 4 * TOSS.up * v.toss * air * (1 - air) : 0;
      // Whoever is in the air flies on; on the ground it catches itself at once.
      const fade = Math.exp((air < 1 ? -4 : -11) * dt);
      v.kx *= fade;
      v.ky *= fade;
      v.flash = Math.max(0, v.flash - dt * 9);
      v.beat = 0;
      v.act = m.cost > 0 ? 'walk' : 'stand';
      v.every = 0;
      let throwX = 0;
      let throwY = 0;
      if (m.cost > 0) v.walked += dt;
      if (place && def && (m.role === 'strike' || m.role === 'push')) {
        const wx = (place.wall % d.width) - (place.tile % d.width);
        const wy = Math.floor(place.wall / d.width) - Math.floor(place.tile / d.width);
        const row = m.role === 'strike' ? 0 : m.slot < (cfg.push.rows[0] ?? 0) ? 1 : 2;
        const beat = heave((place.due - tick) / config.tickRate, def.strikeSeconds, row * 0.055);
        v.beat = beat;
        v.act = row === 0 ? 'strike' : 'push';
        // The pushers lean on the ones in front of them and tremble with the strain.
        const lean = row === 0 ? 0.08 : 0.12;
        const strain = row === 0 ? 0 : 0.022 * Math.sin(this.now * 31 + m.id * 2.1);
        const far = lean + beat * (row === 0 ? 0.24 : 0.15);
        v.left = (place.due - tick) / config.tickRate + row * 0.055;
        v.every = def.strikeSeconds;
        ox = wx * far + wy * strain;
        oy = wy * far + wx * strain;
        throwX = ox - wx * lean;
        throwY = oy - wy * lean;
        want = Math.atan2(wy, wx);
      } else if (m.role === 'otter' && def) {
        const o = b.otters.find((x) => x.id === m.target);
        if (o) {
          const a = Math.atan2(o.y - m.y, o.x - m.x);
          const beat = heave((m.due - tick) / config.tickRate, def.strikeSeconds, 0);
          v.beat = beat;
          v.act = 'strike';
          v.left = (m.due - tick) / config.tickRate;
          v.every = def.strikeSeconds;
          ox = Math.cos(a) * (0.1 + beat * 0.25);
          oy = Math.sin(a) * (0.1 + beat * 0.25);
          throwX = Math.cos(a) * beat * 0.25;
          throwY = Math.sin(a) * beat * 0.25;
          want = a;
        }
      } else if (m.cost > 0) {
        want = Math.atan2(m.toY - m.y, m.toX - m.x);
      }
      v.x = at.x + 0.5 + ox + v.kx;
      v.y = at.y + 0.5 + oy + v.ky;
      v.stun = Math.max(0, v.stun - dt);
      if (v.shove) {
        const { shove } = v;
        shove.age += dt;
        const k = Math.max(0, Math.min(1, shove.age / BLOW.slide));
        const e = 1 - (1 - k) ** 3;
        v.x = shove.x + (v.x - shove.x) * e;
        v.y = shove.y + (v.y - shove.y) * e;
        v.up += 0.5 * k * (1 - k) ** 2 * 2;
        if (k >= 1) v.shove = null;
      }
      v.thrown = [throwX, throwY];
      v.want = want;
      v.blink -= dt;
      if (v.blink < -0.12) v.blink = 1 + Math.random() * 5;
      // Stop-motion tics: it holds an angle, then snaps to the next.
      v.snap -= dt;
      if (v.snap <= 0) {
        v.snap = 0.07 + Math.random() * 0.24;
        v.angle = want + (Math.random() - 0.5) * (m.role === 'strike' ? 0.4 : 0.75);
      }
    }
    for (const id of this.monsters.keys()) if (!alive.has(id)) this.monsters.delete(id);

    for (const [tile, hit] of this.wallHits) {
      hit.age += dt;
      if (hit.age > 0.25) this.wallHits.delete(tile);
    }
    this.aimMounts(board, dt, still ? 0 : real);

    for (const o of b.otters) {
      const isNew = !this.otters.has(o.id);
      const v = this.otterView(o.id);
      v.fired += dt;
      v.kick = Math.max(0, v.kick - dt * 8);
      v.hurt = Math.max(0, v.hurt - dt * 4);
      v.aimed -= dt;
      let want: number | null = null;
      if (o.cost > 0) {
        want = Math.atan2(o.toY - o.y, o.toX - o.x);
        v.walked += dt;
      } else if (o.device >= 0) {
        const at = b.objects.find((x) => x.id === o.device);
        // Straight at the front of a machine that has one.
        const front = at && frontOf(objectDef(cfg, at), at, d.width);
        if (front) want = Math.atan2(-front.dy, -front.dx);
        else if (at) want = Math.atan2(Math.floor(at.tile / d.width) - o.y, (at.tile % d.width) - o.x);
      } else if (o.job >= 0) {
        const j = b.jobs.find((x) => x.id === o.job);
        if (j) want = Math.atan2(Math.floor(j.tile / d.width) - o.y, (j.tile % d.width) - o.x);
        if (j && dt > 0 && !b.leverDown && Math.random() < dt * 5) {
          const site = { x: (j.tile % d.width) + 0.5, y: Math.floor(j.tile / d.width) + 0.5 };
          this.cues?.worked(site, { x: o.x + 0.5, y: o.y + 0.5 });
          this.play(j.kind === 'repair' ? 'mend' : 'build', site);
        }
      } else if (o.dig && o.cost === 0) {
        const rock = { x: (o.dig.tile % d.width) + 0.5, y: Math.floor(o.dig.tile / d.width) + 0.5 };
        want = Math.atan2(rock.y - o.y - 0.5, rock.x - o.x - 0.5);
        if (Math.random() < dt * 5) {
          this.cues?.digs(rock, { x: o.x + 0.5, y: o.y + 0.5 });
          this.play('dig', rock);
        }
      } else if (v.aimed > 0) want = v.aim;
      else if (o.idle && o.idle.face >= 0) want = Math.atan2(Math.floor(o.idle.face / d.width) - o.y, (o.idle.face % d.width) - o.x);
      else if (b.raid && o.outfit === 'gear') want = Math.atan2(b.raid.dirY, b.raid.dirX);
      // One that is seen for the first time, in a save just opened, has long turned.
      if (want !== null && !o.down) v.angle = isNew ? want : turn(v.angle, want, dt * 12);
    }
  }

  private readonly levels = new Map<number, number>();
  /** How full a tank looks, 0-1: the level follows what is in it and does not jump. */
  level(id: number): number {
    return this.levels.get(id) ?? 0;
  }

  /** What hangs on the hull works the faster the more there is under it. */
  private nod(board: Board, real: number): void {
    for (const o of board.b.objects) {
      const { onHull, device } = objectDef(board.cfg, o);
      if (onHull && device && this.working.has(o.id)) this.beams.set(o.id, this.strokes(o.id) + (real * STROKES * paceHere(board, device, o.makes, o) * this.homeShare) / device.perHour);
    }
  }

  /** Weapons with one voice for as long as they fire: where they stand, and the seconds until they are thought to have stopped. */
  private readonly firing = new Map<number, { weapon: string; at: Spot; left: number }>();

  /** A weapon fires: a shot is heard, or the beginning of what goes on until it stops. */
  private fires(weapon: string, shooter: number, at: Spot): void {
    const sound = gunSound(weapon);
    if ('shot' in sound) return this.play(sound.shot, at);
    // The jet of a flame turret has a length of its own (`burns`), which also ends it.
    const jet = sound.runs === 'flame';
    if (jet || !this.firing.has(shooter)) this.play(sound.begins, at);
    if (!jet) this.firing.set(shooter, { weapon, at, left: STOPS });
  }
  private falls(weapon: string, at: Spot): void {
    const sound = gunSound(weapon);
    if ('runs' in sound) this.play(sound.ends, at);
  }

  /** Where the weapons fire that sound as one, for the ear. */
  get running(): Record<RunningId, readonly Spot[]> {
    return { flame: this.jets, guns: [...this.firing.values()].map((f) => f.at) };
  }

  /** Where jets of fire burn now. */
  get jets(): Spot[] {
    return [...this.mounts.values()].flatMap((v) => (v.burns > 0 ? [v.at] : []));
  }

  private aimMounts(board: Board, dt: number, real: number): void {
    const { b, d, map, cfg } = board;
    const long: { at: Spot; high: boolean }[] = [];
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount || mount.wrecked) continue;
      const tile = Number(key);
      const v = this.mountView(tile);
      const weapon = cfg.weapons[mount.def];
      const arc = weapon?.fire === 'arc';
      const { x, y } = turretSpot(board, tile);
      v.at = { x, y };
      const out = awayFrom(board, x, y);
      if (Number.isNaN(v.angle)) v.angle = out;
      v.full = readAmmo(board, tile)?.share ?? 1;
      v.fired += dt;
      v.kick = Math.max(0, v.kick - dt * (arc ? 2.5 : 9));
      v.held -= dt;
      v.look -= dt;
      v.heat *= Math.exp(-dt / GUN.cool);
      const stream = lookOf(mount.def).stream === true;
      if (stream && weapon) {
        const runs = v.fired < STREAM_FIRE.stays || (b.aiming[key]?.onSince ?? -1) >= 0;
        v.whirl = runs ? Math.min(1, v.whirl + real / STREAM_FIRE.up) : v.whirl * Math.exp(-real / STREAM_FIRE.down);
        // One barrel passes for each shot; in a fast game no faster than the eye can tell.
        const near = long.filter((o) => Math.hypot(o.at.x - x, o.at.y - y) < STREAM_FIRE.near);
        const high = near.length > 0 && 2 * near.filter((o) => !o.high).length >= near.length;
        long.push({ at: v.at, high });
        v.rise = toward(v.rise, high ? STREAM_FIRE.rise : 0, real);
        v.spin += (v.whirl * real) / weapon.shotSeconds / STREAM_FIRE.barrels;
      }
      const burnt = v.burns > 0;
      v.burns = Math.max(0, v.burns - dt);
      if (burnt && v.burns === 0) this.falls(v.burner, { x, y });
      if (v.burns > 0 && v.aim) {
        v.heat = Math.min(1, v.heat + dt * FLAME.heats);
        this.swing(v, Math.atan2(v.aim.y - y, v.aim.x - x), dt, FLAME.heavy, FLAME.turns);
        v.fired = 0;
        v.awake = Math.min(1, v.awake + real / wakes(weapon));
        v.slack = toward(v.slack, 0, dt * GUN.slack);
        v.busy = toward(v.busy, 1, dt * GUN.busy);
        continue;
      }
      // It has an entry while it has a target; no tick of power in it means that others got the power.
      const claim = b.aiming[key];
      const fed = claim !== undefined && claim.onSince >= 0;
      // The current wakes it when it arrives. With a target in sight the simulation has it aim at once, so it wakes at once.
      v.awake = b.leverDown || fed ? (fed || this.scene.awake(tile) > 0 ? Math.min(1, v.awake + real / wakes(weapon)) : v.awake) : Math.min(v.awake, this.scene.awake(tile));
      v.slack = toward(v.slack, claim !== undefined && !fed ? 1 : 0, dt * GUN.slack);
      v.busy = toward(v.busy, fed ? 1 : 0, dt * GUN.busy);
      if (claim !== undefined && !fed) {
        // Nothing turns it now.
        v.turning = 0;
        continue;
      }
      const goal = stream ? this.monsters.get(v.target) : undefined;
      if (stream && v.fired < GUN.hold) {
        if (goal) v.aim = { x: goal.x, y: goal.y };
        if (!v.aim) continue;
        const want = Math.atan2(v.aim.y - y, v.aim.x - x);
        this.swing(v, want, dt, Math.abs(wrap(want - v.angle)) > STREAM_FIRE.far ? STREAM_FIRE.hurry : STREAM_FIRE.quick);
        continue;
      }
      if (v.fired < GUN.hold) continue;
      if (fed && weapon) {
        // It looks at whom it will fire at next: while it aims before its first shot, and when the last one has fallen.
        const held = heldAt(board, weapon, tile);
        if (held) {
          v.target = -1;
          v.aim = { x: held.x + 0.5, y: held.y + 0.5 };
          v.held = 0.8;
          this.swing(v, Math.atan2(v.aim.y - y, v.aim.x - x), dt, 1);
          continue;
        }
        const sent = aimedAt(board, tile);
        if (v.look <= 0 || !this.monsters.has(v.target) || (sent && sent.id !== v.target)) {
          v.look = arc ? 4 * GUN.look : GUN.look;
          v.target = sent?.id ?? (arc ? this.thickest(board, x, y, weapon) : this.nearest(board, tile, weapon.range));
        }
        const target = this.monsters.get(v.target);
        if (target) {
          v.aim = { x: target.x, y: target.y };
          v.held = 0.8;
          this.swing(v, Math.atan2(target.y - y, target.x - x), dt, arc ? GUN.heavy : stream ? STREAM_FIRE.quick : 1);
          continue;
        }
      }
      v.target = -1;
      if (v.held < 0) v.aim = null;
      if (b.raid && v.held < 0) {
        const place = placeOf(board, tile);
        if (place) {
          v.angle = turn(v.angle, Math.atan2(place.y + 0.5 - y, place.x + 0.5 - x), dt * 2.4);
          v.turning = 0;
          continue;
        }
        // No target: it sweeps toward the raid's side, but never back over the base.
        const side = Math.atan2(b.raid.dirY, b.raid.dirX);
        // On a corner of the deck two sides are open.
        const own = turretTiles(board, tile);
        const corner = FOUR.filter(([dx, dy]) => own.some((t) => d.deck[t + dy * d.width + dx] !== 1)).length > 1;
        const reach = corner ? 1.7 : 0.9;
        const off = Math.max(-reach, Math.min(reach, wrap(side - out)));
        v.angle = turn(v.angle, out + off + 0.42 * Math.sin(this.now * 0.55 + tile), dt * 2.4);
        v.turning = 0;
      }
    }
  }

  /** Turns a gun as a heavy thing turns: it gathers speed, swings a little past and settles. */
  private swing(v: MountView, want: number, dt: number, quick: number, most = Infinity): void {
    const w = GUN.turn * quick;
    if (dt * w > 3) {
      v.angle = want;
      v.turning = 0;
      return;
    }
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      v.turning = Math.max(-most, Math.min(most, v.turning + (wrap(want - v.angle) * w * w - 2 * GUN.damp * w * v.turning) * h));
      v.angle += v.turning * h;
    }
  }

  /** The monster a turret will take next: the rule of the simulation, read only (src/sim/battle/guns.ts). */
  private nearest(g: Board, tile: number, range: number): number {
    const { b, d } = g;
    const from = gunPlace(g, tile);
    let best = -1;
    let bestD = range * range + 1e-6;
    for (const m of b.monsters) {
      const d2 = (m.x - from.x) ** 2 + (m.y - from.y) ** 2;
      if (d2 >= bestD || !seen(d, from.eye, m.y * d.width + m.x)) continue;
      best = m.id;
      bestD = d2;
    }
    return best;
  }

  /** About where a mortar will fire next: at whoever has the most others round it. */
  private thickest({ b }: Board, x: number, y: number, { range, minRange, blast }: { range: number; minRange: number; blast: number }): number {
    let best = -1;
    let most = 0;
    for (const m of b.monsters) {
      const far = Math.hypot(m.x + 0.5 - x, m.y + 0.5 - y);
      if (far > range || far < minRange) continue;
      let n = 0;
      for (const q of b.monsters) if (Math.abs(q.x - m.x) <= blast && Math.abs(q.y - m.y) <= blast) n++;
      if (n <= most) continue;
      most = n;
      best = m.id;
    }
    return best;
  }

  /** The clicks of the lamps and the turrets waking, in step with the picture. */
  private leverSounds(): void {
    const { scene } = this;
    if (scene.since > 6) return;
    const changed = scene.lamps.filter((l) => scene.since >= (scene.down ? l.down : l.up)).length;
    if (changed > this.lampsChanged) {
      const l = scene.lamps[changed - 1];
      this.play(scene.down ? 'relay' : 'lampOn', l);
    }
    this.lampsChanged = changed;
    if (!scene.down) return;
    for (const line of scene.lines) {
      if (this.wokenBefore.has(line.tile) || scene.since < line.arrive) continue;
      this.wokenBefore.add(line.tile);
      const n = line.points.length;
      const x = line.points[n - 2] as number;
      const y = line.points[n - 1] as number;
      this.play('wake', { x, y });
      this.cues?.woke({ x, y });
    }
  }
}

/** Daylight at an hour of the day: up between five and seven, down between eighteen and twenty. */
export function dayShare(hour: number): number {
  const k = Math.max(0, Math.min(1, (hour - 5) / 2, (20 - hour) / 2));
  return k * k * (3 - 2 * k);
}

/** 1 = the anchors hold, 0 = folded away. */
export function anchorShare({ b, cfg, config }: Board): number {
  const { phase, left } = b.travel;
  if (phase === 'folding') return Math.min(1, left / (cfg.travel.foldSeconds * config.tickRate));
  if (phase === 'lowering') return Math.max(0, 1 - left / (cfg.travel.lowerSeconds * config.tickRate));
  return phase === 'anchored' ? 1 : 0;
}

/** The item in each filled one of a rack's `places`: each item gets its share, and the smallest amount still shows. */
export function shelfPlaces(board: Board, goods: Goods | undefined, holds: number, places: number): string[] {
  if (!goods) return [];
  const parts = Object.keys(board.cfg.items)
    .filter((item) => (goods[item] ?? 0) > 0)
    .map((item) => ({ item, count: Math.max(1, Math.min(goods[item] ?? 0, Math.round((places * (goods[item] ?? 0) * (board.cfg.items[item]?.volume ?? 1)) / holds))) }));
  while (parts.reduce((sum, p) => sum + p.count, 0) > places) parts.reduce((most, p) => (p.count > most.count ? p : most)).count--;
  return parts.flatMap((p) => Array<string>(p.count).fill(p.item));
}

/**
 * How far a striker has thrown itself forward: it draws back before the strike and springs forward with it.
 * `left` = seconds to the next strike, `every` = seconds between strikes, `late` = seconds behind the front row.
 */
function heave(left: number, every: number, late: number): number {
  const since = every - left - late;
  if (since >= 0 && since < 0.3) return (1 - since / 0.3) ** 2;
  const until = left + late;
  if (until < 0.24) return -0.45 * (1 - until / 0.24);
  return 0;
}

/** A level on its way to where it belongs: most of it is made up in a second. The first time it is there at once. [Claude, for testing] */
export function follow(from: number | undefined, to: number, dt: number): number {
  if (from === undefined || Math.abs(to - from) < 0.001) return to;
  return to + (from - to) * Math.exp(-2.2 * dt);
}

/** One step from a value toward another, no farther. */
const toward = (from: number, to: number, step: number): number => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

/** The way out from a place on the deck, as an angle: from the middle of the module it belongs to. */
export function awayFrom({ b }: Board, x: number, y: number): number {
  const { size } = b.deck;
  const m = modulesOf(b).find((q) => x >= q.x && y >= q.y && x < q.x + size && y < q.y + size) ?? b.deck;
  return Math.atan2(y - m.y - size / 2, x - m.x - size / 2);
}

/** The nearest of the four turns: what stands still on a block of walls lies along the tiles. */
export const quarter = (angle: number): number => (Math.round(angle / (TAU / 4)) * TAU) / 4;

export function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

export function turn(from: number, to: number, step: number): number {
  const off = wrap(to - from);
  return Math.abs(off) <= step ? to : from + Math.sign(off) * step;
}

/** How an otter is to be drawn, whoever draws it. */
export interface OtterPicture {
  x: number;
  y: number;
  angle: number;
  gear: boolean;
  down: boolean;
  /** Lies in a bed. */
  lying: boolean;
  asleep: boolean;
  walking: boolean;
  working: boolean;
  swapping: boolean;
  /** Digs at a rock. */
  digs: boolean;
  /** Lies across the arms of whoever carries it. */
  held: boolean;
  face: ReturnType<typeof faceOf>;
  /** What it passes its time with, once it has come to the place for it; and whether it sits down for that. */
  idle: { act: string; sits: boolean } | null;
  load: { item: string; share: number; count: number } | null;
}

export function otterPicture(session: Session, board: Board, show: Show, o: Otter): OtterPicture | null {
  const at = session.spot('otter', o.id);
  if (!at || show.empty) return null;
  const { b, cfg, d } = board;
  const bed = bedUnder(board, o);
  const digs = o.dig !== null && o.cost === 0 && !o.down;
  return {
    x: (bed ? bed.tile % d.width : at.x) + 0.5,
    y: (bed ? Math.floor(bed.tile / d.width) : at.y) + 0.5,
    angle: bed ? (bed.turned ? Math.PI : -Math.PI / 2) : show.otterView(o.id).angle,
    gear: o.outfit === 'gear',
    down: o.down,
    lying: o.asleep || (o.down && o.bed >= 0),
    asleep: o.asleep,
    walking: o.cost > 0,
    working: (o.job >= 0 || o.plot >= 0 || (o.device >= 0 && !o.haul) || o.dig !== null) && o.cost === 0,
    swapping: o.swapping > 0,
    digs,
    held: o.down && b.otters.some((x) => x.care?.holding && x.care.patient === o.id),
    face: faceOf(board, o),
    idle: o.idle && isThere(board, o) ? { act: o.idle.act, sits: cfg.day.idle.pastimes[o.idle.act]?.sits === true } : null,
    load: o.carry ? { item: o.carry.item, share: (o.carry.amount * (cfg.items[o.carry.item]?.volume ?? 1)) / cfg.goods.carryVolume, count: o.carry.amount } : null,
  };
}
