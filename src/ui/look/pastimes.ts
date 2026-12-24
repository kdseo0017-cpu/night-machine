/**
 * What an otter is seen doing while it passes its time or holds a post, by the id of the act (`DayConfig.idle`). In
 * working hours all that can be done on one's feet is done standing; in free time an otter sits down for it, so that one
 * sees from above which of the two it is [director 2026-12-24]. The motions are in models/kit/otter.js.
 */
import type { Motion } from './kit/types';

interface Seen {
  stands: Motion;
  /** In its free time, if that looks different. */
  sits?: Motion;
  /** On the way there, if that is no common walk. */
  walks?: Motion;
  /** It tosses pebbles by itself. Who sits at a board does so when it is its turn. */
  tosses?: boolean;
}

const SEEN: Record<string, Seen> = {
  lookOut: { stands: 'lean' },
  talk: { stands: 'talk', sits: 'talkSat' },
  drink: { stands: 'sip', sits: 'relax' },
  patGenerator: { stands: 'pat' },
  cleanGun: { stands: 'clean' },
  doze: { stands: 'doze' },
  toss: { stands: 'toss', tosses: true },
  play: { stands: 'watchSat' },
  watchGame: { stands: 'watch', sits: 'watchSat' },
  // posts on the road
  stoke: { stands: 'warm' },
  guard: { stands: 'scan' },
  round: { stands: 'idle', walks: 'patrol' },
};

/** An act this table does not know is done standing about. */
export const seenAs = (act: string): Seen => SEEN[act] ?? { stands: 'idle' };

/** One turn with a pebble, and the throw itself, in seconds. Two who talk change over at this pace. [Claude, for testing] */
const TURN = 2.6;
const THROW = 1.5;
const SPEECH = 3.4;
/** What becomes of a throw: the pebble leaves the paw after this share of it, and is caught again after that one. */
const AIR = { from: 0.28, to: 0.84 };

/** Whose throw it is among those who play, one after the other, and how far it has got: 0 = has not begun, 1 = caught. */
export function throwAt(now: number, seed: number, players: readonly number[]): { by: number; share: number } {
  const turns = now / TURN + seed * 0.37;
  const turn = Math.floor(turns);
  return { by: players[turn % players.length] ?? -1, share: Math.min(1, ((turns - turn) * TURN) / THROW) };
}

/** How high the pebble is, 0-1, at this share of a throw; 0 = in the paw. */
export function heightOf(share: number): number {
  const u = (share - AIR.from) / (AIR.to - AIR.from);
  return u > 0 && u < 1 ? 4 * u * (1 - u) : 0;
}

/** How much of the talking an otter does at this moment, 0-1, in turns with the one it talks to. */
export function speaks(now: number, me: number, mate: number): number {
  const u = (((now / SPEECH + Math.min(me, mate) * 0.53) % 2) + 2) % 2;
  // Up at the beginning of its own turn, down again at the end of it.
  const mine = me < mate ? u : (u + 1) % 2;
  return Math.max(0, Math.min(1, mine / 0.12, (1 - mine) / 0.12));
}
