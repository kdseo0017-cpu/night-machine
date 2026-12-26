/** How long it takes to gather the fuel for the dark at the present rate, for the window about it. */
import type { Board } from '../sim/battle/battle';
import { batchesFor, broughtFuels, homePower, inputsNow, paceHere, standingRate } from '../sim/battle/devices';
import { objectDef } from '../sim/battle/derive';
import { moreWanted } from '../sim/battle/food';
import { onField } from '../sim/battle/rig';
import type { FuelPlan } from '../sim/battle/era';
import { t } from './i18n';

/** Raw fuel pumped in a day where the machine stands now. What otters dig by hand is not in it: how much that is nobody can promise. */
export function pumpedADay(board: Board): number {
  const { b, cfg } = board;
  const { fuel, time } = cfg;
  const aDay = b.objects.reduce((sum, o) => {
    const { device } = objectDef(cfg, o);
    return sum + (device && o.on && o.makes === fuel.item ? paceHere(board, device, o.makes, o) * (device.crewed ? time.workTo - time.workFrom : time.hoursPerDay) : 0);
  }, 0);
  return aDay * homePower(board).share;
}

/**
 * Raw fuel that will still be made into something that is not burnt: into refined fuel, for a generator that is not given any.
 * As much as is asked for, not as fast as it goes; without an end where the order has none.
 */
export function madeInto(board: Board): number {
  const { b, cfg } = board;
  const raw = cfg.fuel.item;
  const worth = (item: string): number => (broughtFuels(board).includes(item) ? (cfg.items[item]?.fuel ?? 0) : 0);
  const per = new Map<string, number>();
  for (const o of b.objects) {
    const { device } = objectDef(cfg, o);
    if (!device || !o.on || (device.crewed && !b.otters.some((x) => x.marks[device.column as keyof typeof x.marks] !== 'never'))) continue;
    const taken = inputsNow(board, o, o.makes).find((input) => input.item === raw)?.per ?? 0;
    if (taken * worth(raw) > worth(o.makes)) per.set(o.makes, taken);
  }
  let sum = 0;
  for (const [item, taken] of per) sum += batchesFor(cfg, item, moreWanted(board, item)) * taken;
  return sum;
}

export interface Gathering {
  /** Raw fuel more in a day, less what the generator burns meanwhile. */
  gain: number;
  /** Days until so many pieces are together; null = never at this rate. */
  days: number | null;
  /** Would a fuel field help? */
  elsewhere: boolean;
}

/**
 * What a standing machine burns until the dark is part of the plan for the last day already (`fuelPlan`: `last`), and is not
 * taken off twice there.
 */
export function gathering(board: Board, needFor: FuelPlan['needFor'], pieces: number): Gathering {
  const burnt = needFor === 'goal' && board.b.fuel.running ? standingRate(board) * board.cfg.time.hoursPerDay : 0;
  const gain = pumpedADay(board) - burnt;
  const days = gain > 0 ? (pieces + madeInto(board)) / gain : Infinity;
  return { gain, days: Number.isFinite(days) ? days : null, elsewhere: !onField(board) };
}

/** The same in words. In the dark the rig rests. */
export function gatherText(board: Board, needFor: FuelPlan['needFor'], pieces: number, dark: boolean): string {
  if (pieces === 0) return '–';
  if (dark || pumpedADay(board) <= 0) return t('eraBox.notPumping');
  const { gain, days, elsewhere } = gathering(board, needFor, pieces);
  if (days === null && gain > 0) return t('eraBox.neverRefined');
  return days === null ? t(elsewhere ? 'eraBox.neverHere' : 'eraBox.never') : t('eraBox.inDays', { n: Math.max(0.1, days).toFixed(1) });
}
