/**
 * The rescue of the fourth otter (docs/design/raids-screen.md, 6): when it calls and from where, the fight at its bunker,
 * and how it comes aboard. Where things are on the ground: ./bunker.ts.
 */
import type { CommandResult } from '../../core/types';
import type { Battle } from './battle';

/** On the colony clock: the machine that stands near enough wakes the monsters, a call goes out, the next one comes. */
export function runRescue(_g: Battle): void {}

/** On the real clock, at the end of every tick: the monsters wake, the door opens, and the otter comes aboard. */
export function runBunker(_g: Battle): void {}

/** Debug: a call now. */
export function callRescue(_g: Battle): CommandResult {
  return { ok: false, reason: 'unchanged' };
}
