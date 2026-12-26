/**
 * How the view moves by itself: with the ground or with the machine, and to a place it is sent to. Everything eases in
 * real seconds and comes out the same however long the pictures take. It knows nothing of the rules and changes nothing in them.
 */
import type { Camera } from './camera';

/** How fast the view takes up another speed, per second: nine tenths of it within a third of a second, all but a hundredth within 0.55. [ops: about half a second] */
const EASE = 12;
/** Seconds of the glide to a place. [ops: short; Claude, for testing] */
const GLIDE = 0.5;
/** A way longer than so many screens is a cut. [ops] */
const FAR = 2;
/** The longest picture, in seconds (main.ts): so much earlier it brakes before the edge. */
const LONGEST = 0.1;
/** Below this many tiles a second it stands. */
const REST = 1e-4;

/** Over the ground, along one side of the map: tiles a second, and how fast that changes. */
interface Pace {
  speed: number;
  gain: number;
}
interface Glide {
  x: number;
  y: number;
  /** By what the zoom is multiplied in all. */
  zoom: number;
  age: number;
}
export interface Place {
  x: number;
  y: number;
  view: number;
}

const SIDES = ['x', 'y'] as const;
const eased = (age: number): number => {
  const t = Math.min(1, age / GLIDE);
  return t * t * (3 - 2 * t);
};

/** How far a pace still carries beyond one that goes at `speed` all the time, until both are alike. */
function carries(p: Pace, speed: number): number {
  return (2 * (p.speed - speed)) / EASE + p.gain / EASE ** 2;
}

/** Brings a pace nearer to `speed`, for this long, without a jump and without swinging past. Returns the tiles gone. */
function ease(p: Pace, speed: number, seconds: number): number {
  const off = p.speed - speed;
  const c = p.gain + EASE * off;
  const left = Math.exp(-EASE * seconds);
  const gone = speed * seconds + (off * (1 - left)) / EASE + (c * (1 - left * (1 + EASE * seconds))) / EASE ** 2;
  p.speed = speed + (off + c * seconds) * left;
  p.gain = (c - EASE * (off + c * seconds)) * left;
  if (Math.abs(p.speed - speed) < REST && Math.abs(p.gain) < REST) Object.assign(p, { speed, gain: 0 });
  return gone;
}

export class ViewMotion {
  private pace = { x: { speed: 0, gain: 0 }, y: { speed: 0, gain: 0 } };
  /** Those under way add up: a new one begins while an older one still ends. */
  private glides: Glide[] = [];

  /** Is it still on its way to a place? */
  get gliding(): boolean {
    return this.glides.length > 0;
  }

  /** Stands on the ground at once. */
  stop(): void {
    this.pace = { x: { speed: 0, gain: 0 }, y: { speed: 0, gain: 0 } };
    this.glides = [];
  }

  /** The player takes the view into the hand: it glides nowhere any more. */
  hold(): void {
    this.glides = [];
  }

  /** Sends the view there: a glide, or a cut when it is far. */
  send(camera: Camera, to: Place): void {
    // Where it would come to rest if nothing more happened. From there the rest of the way is counted, so that the place
    // is met when the machine stops too, and what is under way ends as it would.
    const rest = { x: camera.x + carries(this.pace.x, 0), y: camera.y + carries(this.pace.y, 0), view: camera.view };
    for (const g of this.glides) {
      const left = 1 - eased(g.age);
      rest.x += g.x * left;
      rest.y += g.y * left;
      rest.view *= g.zoom ** left;
    }
    const way = { x: to.x - rest.x, y: to.y - rest.y, zoom: to.view / rest.view };
    if (Math.hypot((way.x * camera.scale) / camera.width, (way.y * camera.flat) / camera.view) > FAR) {
      this.glides = [];
      camera.view = to.view;
      camera.x = to.x - carries(this.pace.x, 0);
      camera.y = to.y - carries(this.pace.y, 0);
    } else if (Math.abs(way.x) > 1e-6 || Math.abs(way.y) > 1e-6 || Math.abs(way.zoom - 1) > 1e-6) this.glides.push({ ...way, age: 0 });
  }

  /**
   * Moves the view on by `real` seconds, in which the machine has driven `passed` over the ground. `along` = it goes with
   * the machine; else it rests on the ground, as far as the map reaches. While the game is paused only a glide goes on.
   */
  move(camera: Camera, map: { width: number; height: number }, passed: { x: number; y: number }, along: boolean, real: number, paused: boolean): void {
    if (real <= 0) return;
    if (!paused) {
      const room = camera.room(map.width, map.height);
      for (const side of SIDES) {
        const pace = this.pace[side];
        const machine = passed[side] / real;
        // The map keeps the machine on its tiles, so a view that rests on the ground nears the edge. It brakes in time.
        const edge = machine !== 0 && (machine > 0 ? room[side].before : room[side].behind) <= Math.abs(machine) * (2 / EASE + LONGEST);
        camera[side] += ease(pace, along || edge ? machine : 0, real) - passed[side];
      }
    }
    for (const g of this.glides) {
      const was = eased(g.age);
      g.age += real;
      const by = eased(g.age) - was;
      camera.x += g.x * by;
      camera.y += g.y * by;
      camera.view *= g.zoom ** by;
    }
    this.glides = this.glides.filter((g) => g.age < GLIDE);
    const { x, y } = camera;
    camera.keepOn(map.width, map.height);
    if (paused) return;
    // Held at the edge it has the machine's speed.
    if (camera.x !== x) this.pace.x = { speed: passed.x / real, gain: 0 };
    if (camera.y !== y) this.pace.y = { speed: passed.y / real, gain: 0 };
  }
}
