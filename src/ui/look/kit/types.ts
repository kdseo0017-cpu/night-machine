/**
 * The contract of the kit: one small module per thing, found by its def id in index.ts. A module knows nothing of the
 * rules: it builds a shape and poses it from a few plain numbers, so that a better model can take its place at any time.
 */
import type * as THREE from 'three';
import type { Vec3 } from '../gl/geo';

/** What a shape is built from. One shape is built per set of options and drawn again and again. */
export interface KitOptions {
  /** Size in tiles, not turned. */
  w: number;
  h: number;
  /** 0 = whole, 1-4 = the stages of damage, 5 = a wreck. */
  stage: number;
  /** Tells copies apart: 0 to `variants` - 1. */
  variant: number;
}

/** Everything a pose may depend on. Whoever draws fills in what applies; the rest stays at rest. */
export interface KitState {
  /** Devices: 0-1, at work. Speed of moving parts follows the power they get. */
  works: number;
  /** Doors: 0 = shut, 1 = open. */
  open: number;
  locked: boolean;
  /** Guns: 0 = folded, 1 = awake. */
  awake: number;
  /** Guns and otters: 1 at the shot, then falling to 0. */
  kick: number;
  /** Seconds since the last shot. */
  fired: number;
  /** Guns: wants power and gets none. */
  off: boolean;
  /** Guns: brightness of the searchlight, 0-1. */
  lamp: number;
  /** The heart: share of its fuel store, and how hard it burns (0 = home, 1 = battle). */
  fuel: number;
  drive: number;
  /** Combat rack: sets that hang in it. */
  gear: number;
  /** Monsters and otters: what the body does. */
  act: 'stand' | 'walk' | 'strike' | 'push' | 'work' | 'swap' | 'lie' | 'down';
  /** Seconds it has walked. */
  walked: number;
  /** Monsters: how far it has thrown itself into a strike; below 0 it draws back. */
  beat: number;
  /** Monsters: how much the eyes glow. */
  eyes: number;
  /** A number of its own, for motion that must not run in step with the others. */
  seed: number;
  /** Otters. */
  geared: boolean;
  asleep: boolean;
  aiming: boolean;
  loaded: boolean;
  /** Colour of the scarf. */
  scarf: THREE.Color | null;
}

export interface KitModule {
  /** How high it stands over what it stands on: the mouse hits it up to there. */
  readonly height: number;
  /** How many shapes there are to choose from. */
  readonly variants?: number;
  /** Damaged and wrecked shapes exist. */
  readonly breaks?: boolean;
  /** Where goods stand in it, from its middle. */
  readonly shelves?: readonly Vec3[];
  /** Where the things it has made lie, from its middle. */
  readonly tray?: Vec3;
  /**
   * The shape, facing +x if it has a front, its middle at the origin, standing on y = 0. A mesh throws a shadow if its
   * `castShadow` is set; `userData.tint` (a THREE.Color) colours one mesh, and is the brightness of a glowing one.
   */
  build(options: KitOptions): THREE.Object3D;
  /** Moves the parts. It must depend on nothing but its arguments: one object is posed for every copy in turn. */
  pose(object: THREE.Object3D, state: KitState, time: number): void;
}

export function restState(): KitState {
  return {
    works: 0, open: 0, locked: false, awake: 1, kick: 0, fired: 1000, off: false, lamp: 0, fuel: 1, drive: 0, gear: 0,
    act: 'stand', walked: 0, beat: 0, eyes: 1, seed: 0, geared: false, asleep: false, aiming: false, loaded: false, scarf: null,
  };
}

/** Puts a state back to rest, so that one object can be filled for thing after thing. */
export function rest(s: KitState): KitState {
  s.works = s.open = s.kick = s.lamp = s.drive = s.gear = s.walked = s.beat = s.seed = 0;
  s.awake = s.fuel = s.eyes = 1;
  s.fired = 1000;
  s.act = 'stand';
  s.locked = s.off = s.geared = s.asleep = s.aiming = s.loaded = false;
  s.scarf = null;
  return s;
}
