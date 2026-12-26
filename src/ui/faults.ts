/**
 * Faults of our own code, caught so that the game goes on: each is kept once, with how often it came, and goes into the
 * record file. Nothing is sent anywhere, and nothing in it tells who plays: where a browser names the page's own file,
 * the way to it is left out.
 */

/** What was being done: the rules, the picture, the panels, the sound, saving, opening a game, or anything else on the page. */
export type FaultPlace = 'rules' | 'picture' | 'panels' | 'sound' | 'saving' | 'opening' | 'page';

export interface Fault {
  place: FaultPlace;
  /** The error in one line, and then where in the code. */
  text: string;
  /** The run it came in, and its tick when it came first. */
  seed: number;
  tick: number;
  count: number;
}

/** So many different ones are kept. [Claude, for testing] */
export const MOST = 20;
/** Lines of the way through the code that are kept, and letters of the error's own words. */
const WAY = 6;
const WORDS = 300;

/**
 * Without the way to a file on the player's disk, which may hold their name. Line and column stay; where there are none,
 * the rest of the line goes, for a name may hold any sign.
 */
const nameless = (text: string): string => text.replace(/\b(?:[a-z][a-z-]*:\/\/|[a-z]:\\).*?(?=:\d+:\d+|$)/gim, 'page');

/** What was thrown, in our words: its name and message, and the way through the code where it has one. */
function wordsOf(thrown: unknown): { line: string; way: string } {
  const e = (typeof thrown === 'object' && thrown !== null ? thrown : { message: String(thrown) }) as { name?: unknown; message?: unknown; stack?: unknown };
  const line = nameless(`${typeof e.name === 'string' ? e.name : 'Error'}: ${String(e.message ?? '')}`).replace(/\s+/g, ' ').slice(0, WORDS);
  const steps = typeof e.stack === 'string' ? e.stack.split('\n').filter((s) => /:\d+:\d+\)?\s*$/.test(s)) : [];
  return { line, way: steps.slice(0, WAY).map((s) => nameless(s.trim())).join('\n') };
}

export class Faults {
  readonly list: Fault[] = [];
  private readonly known = new Map<string, Fault>();
  /** The run under way, for whoever notes a fault without knowing of it. */
  now: () => { seed: number; tick: number } = () => ({ seed: 0, tick: 0 });

  /** `quiet` = the browser itself has already said it in its console. */
  note(place: FaultPlace, thrown: unknown, when = this.now(), quiet = false): Fault {
    const { line, way } = wordsOf(thrown);
    // The same place in the code is the same fault, whatever numbers its words hold.
    const key = `${place}\n${way || line}`;
    const known = this.known.get(key);
    if (known) {
      known.count++;
      return known;
    }
    const fault: Fault = { place, text: way ? `${line}\n${way}` : line, ...when, count: 1 };
    if (this.list.length >= MOST) return fault;
    this.known.set(key, fault);
    this.list.push(fault);
    // Once, for whoever has the console open, and for the checks in the browser.
    if (!quiet) console.error(`fault in the ${place} at tick ${fault.tick}: ${fault.text}`);
    return fault;
  }

  /** Does it, and goes on when it fails; then there is no result. */
  during<T>(place: FaultPlace, act: () => T): T | undefined {
    try {
      return act();
    } catch (e) {
      this.note(place, e);
      return undefined;
    }
  }

  /** From now on also what nobody catches. */
  listen(page: Pick<Window, 'addEventListener'>): void {
    page.addEventListener('error', (e) => void this.note('page', e.error ?? e.message, undefined, true));
    page.addEventListener('unhandledrejection', (e) => void this.note('page', e.reason, undefined, true));
  }
}

/** The faults since the page was opened, whichever game they came in. */
export const faults = new Faults();
