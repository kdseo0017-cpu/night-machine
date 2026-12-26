/**
 * The contract of the kit: one entry per thing, found by its def id in index.ts. An entry knows nothing of the rules: it
 * takes a few plain numbers and says how the thing looks with them, so that a better model can take its place at any time.
 *
 * There are two sorts. A KitShape is built here, once per set of options, and posed copy by copy. A KitThing stands for a
 * model from ../models, which draws all its copies at once and has words of its own for its state.
 */
import type * as THREE from 'three';
import type { Vec3 } from '../gl/geo';
import type { Air, Model, Rig, StreamPlan, Words } from '../models';

/** What a body does. Otters and monsters share the list; each knows the part that is its own. */
export type Motion =
  | 'idle' | 'walk'
  // otters
  | 'carry' | 'build' | 'dig' | 'reach' | 'craft' | 'study' | 'cook' | 'plant' | 'harvest' | 'eat' | 'relax' | 'ready' | 'fire' | 'hit' | 'gear' | 'sleep' | 'down'
  // passing the time and holding a post (../pastimes.ts); `Sat` = the same, sitting on the floor
  | 'lean' | 'scan' | 'patrol' | 'warm' | 'pat' | 'talk' | 'talkSat' | 'sip' | 'clean' | 'doze' | 'toss' | 'watch' | 'watchSat'
  // with a hurt one over the shoulder; hanging there
  | 'haul' | 'carried'
  // monsters; `cling` = pressed against a hull that drives
  | 'strike' | 'push' | 'cling' | 'stun' | 'die';

/** What a shape is built from. */
export interface KitOptions {
  /** Size in tiles, not turned. */
  w: number;
  h: number;
  /** 0 = whole, 1-4 = the stages of damage, 5 = a wreck. */
  stage: number;
  /** Tells copies apart: 0 to `variants` - 1. */
  variant: number;
}

/** On which sides of a thing another one of its kind stands; on the ground across the corners, too. */
export interface Joins {
  left: boolean;
  right: boolean;
  front: boolean;
  back: boolean;
  leftBack?: boolean;
  rightBack?: boolean;
  leftFront?: boolean;
  rightFront?: boolean;
}

/** Everything a look may depend on. Whoever draws fills in what applies; the rest stays at rest. */
export interface KitState {
  /** A number of its own, for motion that must not run in step with the others. */
  seed: number;
  /** Devices: at work; or without the power it wants (guns, too). */
  works: boolean;
  off: boolean;
  /** Devices: how full the tray is, 0-1, and of what. */
  tray: number;
  makes: string;
  /** Doors: 0 = shut, 1 = open; 0 = unlocked, 1 = locked. Racks have a lid that opens, too. */
  open: number;
  locked: number;
  /** Racks: seconds since the lid began to lift, -1 = it is long shut; and on which sides, seen from the rack, another one stands. */
  opened: number;
  joins: Joins | null;
  /** Freezers: how far they have thawed, 0-1. */
  warm: number;
  /** Crops: how far they have grown, below 0 = not sown yet, and how far they have died, 0-1. */
  grow: number;
  wither: number;
  /** The rig: how far it is let down, 0-1, and how far its beam has gone, in strokes: that grows by its pace each second and never jumps. */
  lowered: number;
  pumped: number;
  /** Rocks, veins, shale: how much is left, 0-1. */
  amount: number;
  /** The hand drill: it hangs on the back, not in the paws; it bites. */
  slung: boolean;
  digs: boolean;
  /** Which way a gun's searchlight looks; NaN = where the gun does. */
  lamp: number;
  /** Guns: 0 = folded, 1 = awake. Seconds since the last shot (otters, too), and how many there were. */
  awake: number;
  fired: number;
  shots: number;
  /** Guns: how hot the barrel is; monsters: how hot their stone is, 0-1. Guns: how far it hangs its head for want of power, 0-1. */
  heat: number;
  slack: number;
  /** Guns: do they fire, or only wait for a target? 0-1. */
  busy: number;
  /** Guns with a magazine: how much of it is left, 0-1. */
  full: number;
  /** Guns on a base that stands still: which way is out, as an angle, and how often the barrels have gone round. */
  out: number;
  spin: number;
  /** Tiles they stand higher than usual, clear of a neighbour whose barrels would cross theirs. */
  rise: number;
  /** Their wrecks: which way the walls under them have fallen; NaN = they all stand, or none does. */
  fallen: number;
  /** 0 by day, 1 by night. */
  dark: number;
  /** The heart and the tanks: how full, 0-1. The heart: how hard it burns (0 = home, 1 = battle). */
  fuel: number;
  drive: number;
  /** The heart: share of its light that it gives on a base of this size. */
  share: number;
  /** The heart: how much of the work on its next tier is done, 0-1; below 0 = nobody works on it. */
  fitted: number;
  /** Combat rack: how far each of its boxes stands open, 0-1; null = all are shut. */
  boxes: readonly number[] | null;
  /** The combat lever: 0 = home, 1 = battle. */
  pulled: number;
  /** Beds: somebody lies in it. */
  used: boolean;
  /** The pebble board: how many of its pebbles are in play. */
  taken: number;
  /** What the body does, what it did before, and how far it has gone over from the one to the other, 0-1. */
  motion: Motion;
  before: Motion;
  mix: number;
  /** Seconds since a blow or a bullet struck it. */
  struck: number;
  /** Monsters: 0-1, how much of it a stream of rounds has knocked off. */
  worn: number;
  /** Tiles it has walked; tiles a second. */
  walked: number;
  speed: number;
  /** Seconds since the motion began (dying), and how far it has got, 0-1 (changing clothes, a throw with a pebble; of a talk its own share). */
  since: number;
  done: number;
  /** Strikers: seconds until the blow lands, and between two blows. */
  left: number;
  every: number;
  /** Monsters: how much the eyes glow. */
  eyes: number;
  /** Otters: how it bears itself for want of sleep or food, or ''. */
  mood: '' | 'tired' | 'hungry';
  /** Otters: in combat gear; the colour of the scarf. */
  geared: boolean;
  /** Wounded, and seen to: it wears a bandage. */
  bandaged: boolean;
  scarf: readonly number[] | null;
  /** How a drawn otter looks; null = as the fixed three. */
  coat: { fur: readonly number[]; patch: string; mark: string } | null;
}

/** Tiles from the middle of a gun that aims, over the wall. */
export interface Lamp {
  readonly ahead: number;
  readonly left: number;
  readonly up: number;
}

interface Kit {
  /** How high it stands over what it stands on: the mouse hits it up to there. */
  readonly height: number;
  /** Where goods lie in it, from its middle: x, y, z, yaw. */
  readonly shelves?: readonly (readonly [number, number, number, number])[];
  /** Where a large piece lies on it while it is made, from its middle: x, y, z, yaw. */
  readonly plate?: readonly [number, number, number, number];
  /** Goods: too large for what makes it to show it by itself. */
  readonly large?: boolean;
  /** What an otter does that works at it. */
  readonly serve?: Motion;
  /** A closed body: whoever walks over it walks on its top. */
  readonly top?: number;
  /** It has a lid (`KitState.open`): shut, what lies in it is not seen; open, one walks among the goods. */
  readonly lidded?: boolean;
  /** Its shape is 2 wide and 1 deep. Where the rules have it 1 wide and 2 deep, it stands a quarter turned. */
  readonly wide?: boolean;
  /** Crops: it stands there from the moment the tile is marked, and shows by itself that nothing is sown (`grow` below 0). */
  readonly bare?: boolean;
  /** Monsters: seconds from their death until nothing of them is left; and how easily each is thrown, by its number (1 = as usual). */
  readonly gone?: number;
  readonly light?: (id: number) => number;
  /** Guns: where the small flame stands that waits to light their fuel, from the middle of the mount: ahead, to the side, above the wall. */
  readonly pilot?: { readonly ahead: number; readonly side: number; readonly up: number };
  /** Guns: where the searchlight sits, if not where the basic turret has it. */
  readonly lamp?: Lamp;
  /** Guns that fire a stream of rounds: what the fire knows of the body (../fx/stream.ts). */
  readonly stream?: StreamPlan;
  /** What rises from it: from a freezer whose lid has begun to lift, from a drill that bites. */
  readonly air?: (fx: Air, words: Words, time: number) => void;
}

export interface KitShape extends Kit {
  /** How many shapes there are to choose from. */
  readonly variants?: number;
  /**
   * The shape, facing +x if it has a front, its middle at the origin, standing on y = 0. A mesh throws a shadow if its
   * `castShadow` is set; `userData.tint` (a THREE.Color) colours one mesh, and is the brightness of a glowing one.
   */
  build(options: KitOptions): THREE.Object3D;
  /** Moves the parts. It must depend on nothing but its arguments: one object is posed for every copy in turn. */
  pose?(object: THREE.Object3D, state: KitState, time: number): void;
}

export interface KitThing extends Kit {
  readonly model: Model;
  /** Its paints come from the scheme already (models/kit/kit.js): it is not dyed a second time. */
  readonly painted?: boolean;
  /** Of the hostile world's broken stone: it takes light in its own way (gl/lit.ts). */
  readonly shard?: boolean;
  /** Its stone glows with its heat, which is channel 2 of its model (gl/lit.ts). */
  readonly hot?: boolean;
  /** Dark paint is lost on emergency light: how many times the usual share of the hull's cold light it takes. */
  readonly keep?: number;
  /** The same for its ruins: broken stone and iron lie low and dark, and a hole in the wall must be seen. */
  readonly ruins?: number;
  /** Its edges catch a faint light by night: a dark gun must stand out on the wall. */
  readonly edge?: boolean;
  /** What its paints of roughness 1 are (gl/rock.ts). */
  readonly rock?: 'rock' | 'soil';
  /** It hangs on the hull and looks out from its origin: how far it reaches, in tiles. */
  readonly reaches?: number;
  /** Puts the state into the model's words. Where it stands and which way it faces is already in them. */
  say(state: KitState, words: Words, options: KitOptions): void;
  /** Once, when the model has been built. */
  made?(rig: Rig): void;
  /** After every pose, for what the model has no word for. */
  posed?(rig: Rig, state: KitState): void;
}

export type KitModule = KitShape | KitThing;

/** Puts a state back to rest, so that one object can be filled for thing after thing. */
export function rest(s: KitState): KitState {
  s.seed = s.tray = s.open = s.locked = s.shots = s.drive = s.pulled = s.pumped = s.walked = s.speed = s.since = s.done = s.taken = 0;
  s.heat = s.slack = s.busy = s.warm = s.wither = s.worn = s.out = s.spin = s.rise = s.dark = 0;
  s.opened = s.fitted = -1;
  s.awake = s.full = s.fuel = s.share = s.mix = s.every = s.eyes = s.grow = s.lowered = s.amount = 1;
  s.works = s.off = s.used = s.geared = s.bandaged = s.slung = s.digs = false;
  s.fired = s.struck = s.left = 1000;
  s.motion = s.before = 'idle';
  s.lamp = s.fallen = NaN;
  s.makes = s.mood = '';
  s.scarf = s.coat = s.boxes = s.joins = null;
  return s;
}
export const restState = (): KitState => rest({} as KitState);
