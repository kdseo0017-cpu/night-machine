import type { Spot } from '../session';
import type { Show } from '../show';

/**
 * A fast game would blink: at twelve times its speed a dark crowd crosses a stretch of pale sand many times a second.
 * Above normal speed the picture flows like a long exposure instead: seconds of it for every step of speed above
 * normal, and how many times that with "reduce flashing". [Claude, for testing: measured with tools/flash-check.mjs]
 */
export const FLOW = { each: 0.01, calm: 2.5 };

/**
 * A machine that crosses a view at rest is sharp up to so many tiles a second over the screen; beyond, it is blurred along
 * its way, by so many tiles for every tile a second more: sharp, its bright and dark parts would flash there. The ground
 * stays sharp. [the rule: ops; the numbers: Claude, for testing, measured with tools/flash-check.mjs]
 */
export const BLUR = { from: 2.5, each: 0.3 };

/** How much of each picture is new. */
export class Flow {
  /** Seconds the picture takes to flow into the next. */
  private takes = 0;

  /**
   * The share of this picture in what is shown, `real` seconds after the last one: all of it at normal speed, and from
   * the first picture of a pause on, or a preview would trail behind the mouse.
   */
  share(speed: number, paused: boolean, real: number, calm: boolean): number {
    // Back at normal speed it clears up within a moment, not at once.
    this.takes = paused ? 0 : Math.max((speed - 1) * FLOW.each * (calm ? FLOW.calm : 1), this.takes - real);
    return this.takes > 0 ? 1 - Math.exp(-real / this.takes) : 1;
  }

  /** Over how many tiles of the map the machine is blurred, along the way the view has `slid` from it in `real` seconds. */
  blur(slid: Spot, real: number, calm: boolean): Spot {
    const speed = real > 0 ? Math.hypot(slid.x, slid.y) / real : 0;
    const much = speed > BLUR.from ? ((speed - BLUR.from) * BLUR.each * (calm ? FLOW.calm : 1)) / speed / real : 0;
    return { x: slid.x * much, y: slid.y * much };
  }

  /** Where the machine had driven to in the picture before. */
  private was: Spot | null = null;

  /**
   * How far the ground has gone since the last picture, in tiles of the map: the last picture is laid under the new one so
   * that the ground fits, and the machine, which keeps its tiles, by its own (gl/post.ts). Nothing while a raid runs along
   * with the machine and the view with both: then all is laid by the machine, so that the crowd is sharp and only the
   * ground that races by under it flows.
   */
  readonly went = { x: 0, y: 0 };

  /**
   * How far what rests on the screen has gone: the edges of the shadows are counted from there (lights.ts). By day the
   * view is carried by the ground, in the dark by the machine, and it may be on its way from one to the other: the one
   * that moves less in the view counts. What the player drags and what shakes moves both and says nothing here. Asked
   * once for every picture.
   */
  rests({ ground, passed, slid }: Pick<Show, 'ground' | 'passed' | 'slid'>, raid = false): Spot {
    const was = this.was ?? ground;
    this.was = { x: ground.x, y: ground.y };
    const gone = { x: was.x - ground.x, y: was.y - ground.y };
    const onGround = Math.hypot(slid.x + passed.x, slid.y + passed.y) < Math.hypot(slid.x, slid.y);
    Object.assign(this.went, raid && !onGround ? { x: 0, y: 0 } : gone);
    return onGround ? gone : { x: 0, y: 0 };
  }

  /** Another game is shown, or another moment of it. */
  forget(): void {
    this.was = null;
  }
}
