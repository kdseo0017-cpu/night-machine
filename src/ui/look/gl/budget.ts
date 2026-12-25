/**
 * How large the 3D picture is drawn on a slow computer. When pictures stay slow for a moment, the next ones get fewer
 * pixels; more again only after a long good time, and longer each time that did not hold. The panels, the marks and the
 * text keep the full size. Times in seconds.
 */

/** Shares of the largest picture; the last is the floor. [Claude, for testing] */
const SHARES = [1, 0.8, 0.64, 0.5] as const;
/** A picture that takes longer than this is slow: fewer than 45 in a second. */
const SLOW = 1 / 45;
/** So long the time is measured before a decision, and so long after a change nothing counts. */
const LOOK = 1.5;
const SETTLE = 0.5;
/** If the script alone needs this share of the time, fewer pixels do not help. */
const SCRIPT = 0.7;
/** Good time before the picture grows, and the longest it is made to wait. */
const PATIENCE = 20;
const LONGEST = 320;
/** A page that was hidden has made one very long picture: it counts as this much. */
const GAP = 0.25;

export class PixelBudget {
  private step = 0;
  private rest = SETTLE;
  private time = 0;
  private script = 0;
  private pictures = 0;
  private good = 0;
  private wait = PATIENCE;
  /** Good time since the picture grew last, or none if it has not. */
  private grown = Infinity;

  /** The share of the largest picture now. */
  get share(): number {
    return SHARES[this.step] as number;
  }

  /** After every picture: the time since the last one, and how long the script took. Says whether the size has changed. */
  frame(seconds: number, script: number): boolean {
    const took = Math.min(GAP, seconds);
    if (this.rest > 0) {
      this.rest -= took;
      return false;
    }
    this.time += took;
    this.script += Math.min(took, script);
    this.pictures++;
    if (this.time < LOOK) return false;
    const slow = this.time / this.pictures > SLOW;
    const busy = this.script > SCRIPT * this.time;
    const time = this.time;
    this.time = this.script = this.pictures = 0;
    if (!slow) return this.rested(time);
    this.good = 0;
    if (busy || this.step === SHARES.length - 1) return false;
    // It had just grown, and that was too much.
    if (this.grown < this.wait) this.wait = Math.min(LONGEST, this.wait * 2);
    this.grown = Infinity;
    return this.go(1);
  }

  private rested(time: number): boolean {
    this.good += time;
    this.grown += time;
    if (this.step === 0 || this.good < this.wait) return false;
    this.good = this.grown = 0;
    return this.go(-1);
  }

  private go(by: number): boolean {
    this.step += by;
    this.rest = SETTLE;
    return true;
  }
}
