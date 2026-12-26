/**
 * Who goes first when a pool of a fixed size gets tight (sprites.ts). All that is drawn there is put in anew for every
 * picture, so nobody knows its age, but what is old is faint and what does not matter is small: the least of size times
 * strength goes, and it goes softly, over a band. A pool that has room is not touched at all.
 */

/** [Claude, for testing] From this part of the pool on it is tight; the band in which things fade, in limits; seconds in which the limit moves. */
export const CROWDING = { from: 0.85, band: [1, 2.2] as const, settles: 0.15 };

/** Weights are counted in steps of a quarter of a doubling, from 2^-12 to 2^12. */
const STEPS = 96;
const stepOf = (weight: number): number => Math.min(STEPS - 1, Math.max(0, Math.floor((Math.log2(weight) + 12) * 4)));
const weightAt = (step: number): number => 2 ** (step / 4 - 12);

export class Crowding {
  private readonly tally = new Uint32Array(STEPS);
  private asked = 0;
  private limit = 0;

  constructor(private readonly room: number) {}

  /** How many wanted a place in the picture before. */
  wanted = 0;

  /** Before a new picture: what the last one asked for tells where the limit lies in this one. */
  begin(dt: number): void {
    const { tally, room } = this;
    this.wanted = this.asked;
    let goal = 0;
    const most = room * CROWDING.from;
    if (this.asked > most) {
      let over = this.asked - most, step = 0;
      while (step < STEPS - 1 && over > (tally[step] as number)) over -= tally[step++] as number;
      goal = weightAt(step + 1);
    }
    // It rises at once when there is no room left at all, else slowly, and always sinks slowly.
    this.limit = goal > this.limit && this.asked > room ? goal : this.limit + (goal - this.limit) * (1 - Math.exp(-dt / CROWDING.settles));
    if (goal === 0 && this.limit < 1e-4) this.limit = 0;
    tally.fill(0);
    this.asked = 0;
  }

  /** What is left of something of this weight (size times strength): 1 where there is room. */
  share(weight: number): number {
    this.asked++;
    const step = stepOf(weight);
    this.tally[step] = (this.tally[step] as number) + 1;
    if (this.limit === 0) return 1;
    const k = (weight / this.limit - CROWDING.band[0]) / (CROWDING.band[1] - CROWDING.band[0]);
    return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);
  }
}
