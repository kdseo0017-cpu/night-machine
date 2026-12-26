import type { Spot } from '../session';
import type { Show } from '../show';

/**
 * A fast game would blink: at twelve times its speed a dark crowd crosses a stretch of pale sand many times a second.
 * Above normal speed the picture flows like a long exposure instead: seconds of it for every step of speed above
 * normal, and how many times that with "reduce flashing". [Claude, for testing: measured with tools/flash-check.mjs]
 */
export const FLOW = { each: 0.01, calm: 2.5 };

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

  /** Where the machine had driven to in the picture before. */
  private was: Spot | null = null;

  /**
   * The last picture is laid under the new one so that it fits what rests on the screen; this is how far that has gone
   * since then, in tiles of the map. The machine keeps its tiles, the ground goes by the other way when it drives. By day
   * the view is carried by the ground, in the dark by the machine, and it may be on its way from one to the other: the one
   * that moves less in the view counts, and the other flows. What the player drags and what shakes moves both and says
   * nothing here. Asked once for every picture.
   */
  rests({ ground, passed, slid }: Pick<Show, 'ground' | 'passed' | 'slid'>): Spot {
    const was = this.was ?? ground;
    this.was = { x: ground.x, y: ground.y };
    const onGround = Math.hypot(slid.x + passed.x, slid.y + passed.y) < Math.hypot(slid.x, slid.y);
    return onGround ? { x: was.x - ground.x, y: was.y - ground.y } : { x: 0, y: 0 };
  }

  /** Another game is shown, or another moment of it. */
  forget(): void {
    this.was = null;
  }
}
