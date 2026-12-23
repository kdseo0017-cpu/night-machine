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
}
