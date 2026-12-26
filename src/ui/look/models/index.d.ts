import type * as THREE from 'three';

/** The state of one copy in a model's own words: see the head of its file in kit/. */
export interface Words {
  x: number;
  y: number;
  z: number;
  [word: string]: unknown;
}
export interface RigUniforms {
  uRigTex: { value: THREE.Texture | null };
  /** Where a copy's row has its first glow level and its first colour. */
  uRigAt: { value: THREE.Vector2 };
}
/** One thing: all its copies are one instanced draw call, each with a row of part matrices, glow levels and colours. */
export class Rig extends THREE.InstancedMesh {
  /** Its parts: the point each turns about, and the part it hangs on. */
  readonly bones: readonly { name: string; x: number; y: number; z: number; parent: number }[];
  readonly uniforms: RigUniforms;
  readonly tints: number;
  /** Texels per row. */
  readonly width: number;
  /** The rows. */
  data: Float32Array;
  tex: THREE.DataTexture;
  /** The copy that was posed last, and the matrices of its parts, twelve numbers each. */
  at: number;
  readonly mat: Float32Array;
  begin(): this;
  end(): this;
  put(s: object): Rig;
  readonly index: ReadonlyMap<string, number>;
  /** Of the copy that was posed last: makes a part longer or shorter, writes the copy down, and where a point of a part is on the map. */
  size(part: string, x: number, y?: number, z?: number): this;
  turn(part: string, x: number, y?: number, z?: number): this;
  move(part: string, x: number, y?: number, z?: number): this;
  done(): this;
  spot(out: [number, number, number], part: string, x: number, y: number, z: number): [number, number, number];
}
/** Several rigs behind one object. */
export class RigSet extends THREE.Group {
  readonly rigs: Record<string, Rig>;
  begin(): this;
  end(): this;
  put(key: string | number, s: object): Rig;
  dispose(): void;
}
export interface Model {
  build(options?: { cap?: number }): Rig | RigSet;
  pose(object: Rig | RigSet, state: Words, time: number): void;
}
/** x, y, z, yaw */
type Place = readonly [number, number, number, number];

export const kitMaterial: { make(rig: RigUniforms): THREE.Material };
/** What the shape of a tile is made of: numbers per corner, and which three make a triangle. */
export interface Shape {
  p: number[];
  n: number[];
  c: number[];
  mt: number[];
  idx: number[];
}
/** `layTile` = one tile of the wall as it stands among the others; the Model is one block by itself. */
export const wall: Model & {
  layTile(x: number, y: number, look: { at(x: number, y: number): 'wall' | 'wreck' | 'door' | null; hurt(x: number, y: number): number; seat(x: number, y: number): boolean }): Shape;
  REACH: number;
  CORE: { whole: number; struck: number; inset: number };
};
/** Reinforced concrete. `pour` = the pieces of the moment in which a tile becomes it. */
interface ConcreteLook {
  at(x: number, y: number): 'wall' | 'wreck' | 'door' | null;
  hurt(x: number, y: number): number;
  seat(x: number, y: number): boolean;
  strong(x: number, y: number): boolean;
}
/** Every step of the wall, 0 = granite. `out` = the tile lies outside the base; `blocks` = one block by itself of each step after granite; `bands` = the iron of the squared stone in four pieces, on its way. */
export const ladder: { blocks: readonly Model[]; bands(x: number, y: number, look: ConcreteLook): [Shape, Shape, Shape, Shape]; layStep(x: number, y: number, look: ConcreteLook & { step(x: number, y: number): number; out(x: number, y: number): boolean }): Shape };
export const concrete: {
  layTile(x: number, y: number, look: ConcreteLook): Shape;
  pour(x: number, y: number, look: ConcreteLook): { bars: Shape; wet: Shape; late: number[]; from: number[] };
};
export const door: Model;
/** The door of each step of the wall. */
export const stepDoors: readonly Model[];
export const walkway: {
  build(options: { cells: readonly (readonly [number, number])[]; isWall(x: number, y: number): boolean }): Rig;
  pose(object: Rig, state: { x: number; z: number }): void;
};
export const step: Model;
export const goods: Model & { KINDS: readonly string[]; shown(volume: number): number; floorSpot(i: number, one?: boolean): Place };
/** A tile of floor with one kind of goods; `topOf` = how high it is piled there. */
export const stack: Model & { KINDS: readonly string[]; topOf(kind: string, amount: number): number };
/** Guns as goods. */
export const piece: Model & { KINDS: readonly string[] };
/** Smoke, as LookFx draws it. */
export interface Air {
  smoke(x: number, y: number, z: number, size: number, color: readonly [number, number, number], k: number, alpha: number, turn: number, seed: number, through: number): void;
}
/** `shelves` = where goods lie in it, the first ones are filled first. */
export const rack: Model & { shelves: readonly Place[] };
export const freezer: Model & { shelves: readonly Place[]; air(fx: Air, state: Words): void };
export const combatRack: Model;
export const rig: Model;
export const handdrill: Model & { air(fx: Air, state: Words, time: number): void };
export const vein: Model;
export const lode: Model;
export const bunker: Model;
export const smelter: Model;
export const refinery: Model;
export const lever: Model;
export const fuelTank: Model;
/** `pebble` = one stone in a paw or in the air. */
export const pebbleBoard: Model & { pebble: Model };
export const stove: Model;
export const workbench: Model;
export const research: Model;
export const bed: Model;
export const hospital: Model;
export const mushroom: Model;
export const potato: Model;
export const fiberwood: Model;
export const LIE: { x: number; y: number; z: number };
/** EYE_AT = the eye to its fire, tiles from its middle along x. */
export const heart: Model & { EYE_AT: number };
/** The same from the second tier on. `parts` = what of it lies on the first one while it is fitted, `off` = what the first one has lost by then. */
export const heart2: Model & { EYE_AT: number; parts: Model; off(fitted: number): readonly string[] };
export const turret: Model & {
  /** All that the motion and the effects know of its body: see turret.js. */
  PLAN: {
    barrel: { side: number; up: number; mouth: number };
    port: { ahead: number; side: number; up: number };
    lamp: { ahead: number; side: number; up: number };
  };
};
export const mortar: Model & {
  /** Where its mouth is, from its middle and over the wall, and how far it leans. */
  PLAN: { mouth: { ahead: number; up: number; lean: number } };
};
export const flame: Model & {
  /** Where the fire leaves it, from its middle and over the wall; and its pilot flame. */
  PLAN: { nozzle: { ahead: number; up: number }; pilot: { ahead: number; side: number; up: number } };
};
/** What the motion and the effects know of the body of a gun that fires a stream of rounds: tiles from its middle, heights over the wall. */
export interface StreamPlan {
  /** The mouth of its bundle, how high the bundle lies, from its axis to each barrel; the middle of the clamp at its mouth, and half the thickness of that. */
  mouth: number;
  up: number;
  ring: number;
  barrels: number;
  clamp: number;
  wide: number;
  lamp: { ahead: number; side: number; up: number };
  /** Where the empty cases fall out. */
  port: { ahead: number; side: number; up: number };
}
/** Empty cases on a tile: `amount` = 0-3. */
export const spent: Model;
export const autocannon: Model & { PLAN: StreamPlan };
export const otter: Model & {
  LOOKS: { scarf: readonly number[]; fur: readonly number[]; feature: string }[];
  /** Parts of the coat of a drawn otter (`Words.coat`). */
  PATCHES: readonly string[];
  MARKS: readonly string[];
  /** Where goods lie in its paws. */
  hands(state: Words, time: number, out: { x: number; y: number; z: number; yaw: number }): { x: number; y: number; z: number; yaw: number };
  /** Where one hangs that this otter carries over its shoulder. */
  burden(state: Words, who: number): Words & { face: number };
};
/** GONE = seconds until a dead one has fallen to nothing; LIGHT = how far a blast throws each kind, 0-1. */
export const monster: Model & { GONE: number; KINDS: number; LIGHT: readonly number[] };
/** The one with a shell: the same words. */
export const shelled: typeof monster;
export const modelDims: Record<'WALL_H' | 'GROUND_Y' | 'STEP_H' | 'DOOR_H' | 'RUBBLE_H', number>;
/** A wall of straight edges, as one body (kit/body.js). */
export const body: {
  around(x: number, y: number, look: ConcreteLook, same: (x: number, y: number) => boolean): object;
  lay(to: object, around: object, profile: object, options: { lost?: (x: number, z: number) => number; fine?: number; sides?: boolean; face?: object }): void;
};
