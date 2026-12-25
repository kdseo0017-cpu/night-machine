/**
 * Which quality suits this computer? NOT SWITCHED ON: nothing in the game asks yet; the director decides whether it is.
 *
 * The thought: at the very first start, before the player has chosen anything, the picture behind the title is drawn on
 * high and timed for a moment. If it leaves too little room for a raid, the next lower quality is tried in the same way.
 * So the best picture is the rule, a lower one is only ever given for a reason that was measured, and a choice of the
 * player's is never touched. All numbers here: [Claude, for testing], to be set by measurements on real computers.
 */
import type { Quality } from '../../painter';

/** From the best to the lightest. */
export const LADDER: readonly Quality[] = ['high', 'low', 'light'];
/** Seconds that do not count, while shaders are built and the card wakes up, and seconds measured after them. */
export const FIRST = 1.5;
export const TIMED = 2;
/** Milliseconds the card has for a picture at 60 in a second, and what a raid takes compared with the calm base behind the title. */
const ROOM = 1000 / 60;
export const RAID = 1.5;
/** Where the browser does not tell the card's time, only the pace is known: this many milliseconds from picture to picture are still a smooth 60. */
export const PACE = 18.5;

export class Suit {
  private gone = 0;
  private readonly between: number[] = [];

  constructor(readonly quality: Quality) {}

  /**
   * After every picture: the seconds since the last one, and the card's own milliseconds per picture so far (null = the
   * browser does not tell). Answers null while it measures, then the quality to go on with: this one, or the next lower
   * one, which has to be measured in its turn.
   */
  frame(seconds: number, card: number | null): Quality | null {
    this.gone += seconds;
    if (this.gone <= FIRST) return null;
    this.between.push(seconds * 1000);
    if (this.gone < FIRST + TIMED) return null;
    // The middle one: a single long picture says nothing about the card.
    const middle = this.between.sort((a, b) => a - b)[this.between.length >> 1] as number;
    const fits = card === null ? middle <= PACE : card * RAID <= ROOM;
    return fits ? this.quality : (LADDER[LADDER.indexOf(this.quality) + 1] ?? this.quality);
  }
}
