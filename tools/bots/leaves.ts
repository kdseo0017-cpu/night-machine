/** What a bot means to do without, so that the watchman (../bench/watchman.ts) does not take it for asleep. */
import type { BotName } from './battlebots';

export const LEAVES = (_bot: BotName): readonly string[] => [];
