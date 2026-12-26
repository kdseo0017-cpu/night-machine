/**
 * Which situation the game shows, for the music. It follows what happens and never the hour of the day: at the fastest
 * speed a quiet day lasts a minute. All times are real seconds. Nothing here knows of sound.
 */
export type Situation = 'title' | 'quiet' | 'before' | 'raid' | 'after' | 'dark' | 'chase' | 'light';
export const SITUATIONS: readonly Situation[] = ['title', 'quiet', 'before', 'raid', 'after', 'dark', 'chase', 'light'];

/** What the page knows at this moment. */
export interface Facts {
  /** Another number = another run is shown: nothing that seems to have happened between the two did happen. */
  run: number;
  /** A game is shown, not the title or the screen before a new game. */
  started: boolean;
  /** The run is over. */
  ended: boolean;
  dark: boolean;
  /** The alarm before the dark has sounded. */
  warned: boolean;
  /** Monsters are on their way or here. */
  raid: boolean;
  /** Somebody has fired in this raid, or the monsters are at the walls. */
  fought: boolean;
}

/** Real seconds [the hold and the 20 s: director 2026-12-26; the others Claude, for testing]. */
export const TIMES = {
  /** The music holds its breath after the last monster has fallen. */
  hold: 2,
  /** No change comes sooner after the one before, but for what cannot wait. */
  least: 20,
  /** How long the time after a battle and the return of the light are felt. */
  after: 50,
  light: 60,
};

/** What cannot wait: an alarm, for a raid or for the dark, the fight, the dark, and a run that ends. */
const URGENT: ReadonlySet<Situation> = new Set(['before', 'raid', 'chase', 'dark', 'after', 'title']);

/** What the facts alone ask for. */
export function asked({ started, ended, dark, warned, raid, fought }: Facts): Situation {
  if (!started) return 'title';
  if (ended) return 'after';
  if (dark) return raid ? 'chase' : 'dark';
  if (raid) return fought ? 'raid' : 'before';
  return warned ? 'before' : 'quiet';
}

/** Follows the facts from picture to picture. */
export class Follower {
  situation: Situation = 'title';
  /** Seconds for which the music still holds back. */
  hold = 0;
  private before: Facts | null = null;
  /** Seconds since the last change, and those a moment (`after`, `light`) still lasts. */
  private since = Number.POSITIVE_INFINITY;
  private moment = 0;

  /** `real` seconds have passed. */
  follow(now: Facts, real: number): void {
    const was = this.before?.run === now.run && this.before.started === now.started ? this.before : null;
    this.before = { ...now };
    this.since += real;
    this.hold = Math.max(0, this.hold - real);
    this.moment = Math.max(0, this.moment - real);
    const next = asked(now);

    if (!was) {
      // Another run, or the title: there is nothing to wait out.
      this.hold = this.moment = 0;
      return this.turn(next);
    }
    if (was.raid && !now.raid && !now.dark && !now.ended) {
      this.hold = TIMES.hold;
      this.moment = TIMES.after;
      return this.turn('after');
    }
    if (was.dark && !now.dark && !now.raid && !now.ended) {
      this.moment = TIMES.light;
      return this.turn('light');
    }
    // The next thing already happens: no more holding back.
    if (now.raid || now.dark) this.hold = this.moment = 0;
    if (next === this.situation || (next === 'quiet' && this.moment > 0)) return;
    if (URGENT.has(next) || this.since >= TIMES.least) this.turn(next);
  }

  private turn(to: Situation): void {
    if (to === this.situation) return;
    this.situation = to;
    this.since = 0;
  }
}
