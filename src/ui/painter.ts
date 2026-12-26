/**
 * The one door between the game and whatever draws it. The state goes in (Session, Show, Signs), the things that
 * happen go in as cues, and out come the camera's mapping and what the mouse points at. The panels, the controls and
 * the tests never know which painter is at work. A painter reads the world and never changes it.
 */
import type { Ctx } from './art';
import type { Session, Spot } from './session';
import type { Signs } from './signs';

export type PainterKind = 'look' | 'plain';
/** 'light' is for a computer without a graphics card of its own: the same picture with far less work (look/gl/lean.ts). */
export type Quality = 'high' | 'low' | 'light';
export const QUALITIES: readonly Quality[] = ['high', 'low', 'light'];

/** What a painter makes of the things that happen. Places are in tiles. */
export interface Cues {
  /** Another battle, or another moment of it: nothing of before is left. */
  clear(): void;
  leverPulled(down: boolean, heart: Spot): void;
  /** A straight shot, by an otter or a turret. `glances` = 0-1: how much of it a hard shell turns aside. */
  shot(from: Spot, to: Spot, byHand: boolean, hit: boolean, glances: number): void;
  /**
   * One round of the stream that the gun on tile `gun` fires: it leaves the mouth now, is there after `flight` seconds, and
   * ends on the monster `target` or, a miss, in the ground beside it. `near` = 0-1: 1 = right before the mouth. A painter without it is told of a shot.
   */
  streamed?(round: { gun: number; weapon: string; from: Spot; to: Spot; angle: number; target: number; hit: boolean; glances: number; flight: number; near: number }): void;
  /** A wave of air leaves the muzzle in front of `from` as a cone: tiles it reaches from there, and how wide it is at its end. */
  waved?(from: Spot, angle: number, reach: number, wide: number): void;
  /** The projector on this tile sends its jet of fire this way, for so many seconds more; said again and again for as long as it burns. */
  flamed?(tile: number, from: Spot, angle: number, range: number, holds: number): void;
  shellFired(from: Spot, to: Spot): void;
  shellLanded(at: Spot): void;
  /**
   * `angle` = which way the last hit drove it, `after` = seconds until the bullet that kills it is there in the picture,
   * `thrown` = 0-1, how strongly a shell throws it, `heat` = 0-1, how hot it is.
   */
  monsterDied(id: number, def: string, at: Spot, angle: number, how: { after: number; thrown: number; heat: number; worn: number }): void;
  /** Struck at `at`, toward (dx, dy). `crowd` = how many strike and push. */
  wallStruck(at: Spot, dx: number, dy: number, crowd: number): void;
  wrecked(at: Spot, def: string): void;
  otterFell(at: Spot): void;
  /** A site is finished. */
  built(at: Spot): void;
  /** An otter works on the site at `at`, standing at `from`. */
  worked(at: Spot, from: Spot): void;
  /** An otter digs at the rock at `at`, standing at `from`. */
  digs(at: Spot, from: Spot): void;
  /** A rock or a vein of this item is dug out. */
  dugOut(at: Spot, item: string): void;
  /** The machine has broken a rock on its way: nothing of it is left. */
  crushed(at: Spot): void;
  /** A device that an otter serves has made a piece. */
  made(at: Spot): void;
  /** The current has reached a turret. */
  woke(at: Spot): void;
  drivesOff(): void;
  /** The anchors have struck the ground, at these places. */
  anchored(feet: readonly Spot[]): void;
}

/** What is under a pixel, as it is seen. */
export interface Seen {
  /** The place on the map, in tiles: of the thing that is seen there, not of the ground behind it. */
  x: number;
  y: number;
  /** Ids of the otters seen there, the topmost first. */
  otters: readonly number[];
  /** Id of the monster seen there or right beside it, or -1; `body` = only of one that is seen right there. */
  monster: number;
  body: number;
}

export interface PainterOptions {
  calmFlash: boolean;
  noShake: boolean;
  quality: Quality;
  joinSteps: boolean;
}

/** Counts of the last frame, for the tests and the speed measurement. */
export interface PainterCounts {
  drawCalls: number;
  triangles: number;
  lights: number;
  shadowLights: number;
  textures: number;
  geometries: number;
  programs: number;
  /** Megabytes of baked pictures on the graphics card. */
  bakedMB: number;
  /** The graphics card's own time per picture since `time(true)`, or null where the browser does not tell. */
  cardMs: number | null;
  /** The same as a sum, and the pictures it was asked about. */
  cardSum: { ms: number; pictures: number };
}

/** A thing to be drawn on a button, and its size in tiles. */
export interface Portrayed {
  def: string;
  w: number;
  h: number;
  gun: boolean;
}

export interface Painter {
  readonly kind: PainterKind;
  readonly cues: Cues;
  /** The canvas the marks over the picture are drawn on. */
  readonly marks: Ctx;
  /** Set by the tests alone: the painter works everything out, so that the mouse finds what it would, but draws no picture. */
  blind?: boolean;
  options(o: PainterOptions): void;
  /** The size of the picture in pixels of the screen. */
  resize(width: number, height: number): void;
  settle(session: Session): void;
  /** Draws one frame. `real` = seconds since the last one. */
  draw(session: Session, signs: Signs, real: number): void;
  /** After every picture: seconds since the last one, and how long the script took. A picture for a slow computer changes its size by it. */
  paced?(seconds: number, script: number): void;
  /** Makes one unit of the marks' canvas one tile, at a height over the deck. */
  tiles(up?: number): void;
  /** How high the marks of a thing on this tile have to be drawn. */
  heightAt(session: Session, tile: number): number;
  see(session: Session, px: number, py: number): Seen;
  counts(): PainterCounts;
  /** Small square pictures of things for the buttons, `size` pixels wide, of those it can draw as they look in the game. */
  portraits(things: readonly Portrayed[], size: number): Promise<Map<string, ImageData>>;
  /** Starts or ends asking the graphics card for its time, for one picture in `every`. */
  time(on: boolean, every?: number): void;
  /** Leaves the page and gives back what it took. */
  dispose(): void;
}
