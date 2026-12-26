/**
 * What a session that puts weapons on trial hands to the firing range (forms.ts): their models, effects and sounds, some
 * forms of each to choose from. Pictures only: no rule, price or number of the game is in it, and the game never sees it.
 */
import type { Object3D } from 'three';
import type { Guest, Stage } from '../../src/ui/look/fx';

/** Where a weapon stands: its middle on the map, in tiles, and which way is outward (0 = +x, a quarter turn = +y). */
export interface Place {
  x: number;
  y: number;
  angle: number;
}
export interface Form {
  id: string;
  /** 가, 나, 다. */
  name: string;
  /** In plain words, for the note under the buttons. */
  idea: string;
  /** Tiles along the wall, and from the outer edge of the wall inward. */
  tiles: readonly [number, number];
  /** Of a weapon that holds a place: for how long and how far. The page lets one change both. */
  numbers?: { seconds: number; radius: number };
}
export interface Weapon {
  id: string;
  name: string;
  /** Every so many-th of the crowd has a heavy shell; none if it is left out. */
  shells?: number;
  forms: readonly Form[];
  /** A regular turret that stands on the wall in numbers and has a searchlight of its own; the page offers 1, 2, 4 and 8 of them, and every sixth monster has a shell. */
  row?: boolean;
}

/** One that is struck: which way it is thrown, how strongly and how hot, 0-1. */
export interface Struck {
  id: number;
  angle: number;
  thrown: number;
  heat: number;
}
/** What a weapon on trial may do to the crowd. For show: the battle has no rule for it. */
export interface Field {
  /** They die, in the way the picture knows. */
  strike(who: readonly Struck[]): void;
  /** A shockwave runs out from there: whoever it meets is pushed `far` tiles away, less the further off, and stands dazed. */
  shove(from: { x: number; y: number }, reach: number, far: number, seconds: number): void;
  /** Each of them stops where it is from `after` seconds on, for so many seconds; the others walk round it. Nobody is pushed. */
  stun(who: readonly { id: number; after: number; seconds: number }[]): void;
  /** What kind of monster that one is, as the game's config names it. */
  kind(id: number): string | undefined;
  /** So hot is this one from now on, in degrees; it cools by the rules of the game. */
  warm(id: number, degrees: number): void;
  /** One of the pack's own sounds, at a place on the map. */
  play(sound: string, at: { x: number; y: number }, power?: number): void;
}

/** Writes one sound into any audio context, live or not: it begins at `at` seconds and ends in `out`. `noise` = two seconds of white noise. */
export type Voice = (audio: BaseAudioContext, out: AudioNode, at: number, power: number, noise: AudioBuffer) => void;

export interface Trial extends Guest {
  ready(): boolean;
  /** Another weapon, form or number of them: everything of the old ones is gone at once. */
  set(weapon: string, form: string, places: readonly Place[]): void;
  /** Loaded or not, all of them fire now. */
  fire(): void;
  /** All that it brings into the picture beside the game's own brush (for cost.mjs). */
  meshes?(): Object3D[];
  /** The visitor points at one monster: a weapon that is told whom to strike strikes that one. */
  point?(id: number): void;
  /** The same with a place on the map, and where it goes when nobody points (null = it chooses). */
  place?(at: { x: number; y: number }): void;
  /** The place it would choose by itself now. */
  thick?(): { x: number; y: number } | null;
  mark?(at: { x: number; y: number } | null): void;
  numbers?(size: { seconds: number; radius: number }): void;
  /** Takes out what it has loaded, or puts it in (for the tools that film). */
  load?(on: boolean): void;
  /** The first of them fires by itself after so many seconds, the others in turn (for the tools that film), `apart` seconds one after the other. */
  wind?(seconds: number, apart?: number): void;
  /** The visitor has clicked on the ground there: the next shot is meant for that place. */
  aimFor?(x: number, y: number): void;
}
export interface Pack {
  weapons: readonly Weapon[];
  sounds: Readonly<Record<string, Voice>>;
  make(stage: Stage, field: Field): Trial;
}
