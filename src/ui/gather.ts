/** How long it takes to gather the fuel for the dark at the present rate, for the window about it. */
import type { Board } from '../sim/battle/battle';
import { homePower, paceHere, standingRate } from '../sim/battle/devices';
import { objectDef } from '../sim/battle/derive';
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
  return { gain, days: gain > 0 ? pieces / gain : null, elsewhere: !onField(board) };
}

/** The same in words. In the dark the rig rests. */
export function gatherText(board: Board, needFor: FuelPlan['needFor'], pieces: number, dark: boolean): string {
  if (pieces === 0) return '–';
  if (dark || pumpedADay(board) <= 0) return t('eraBox.notPumping');
  const { days, elsewhere } = gathering(board, needFor, pieces);
  return days === null ? t(elsewhere ? 'eraBox.neverHere' : 'eraBox.never') : t('eraBox.inDays', { n: Math.max(0.1, days).toFixed(1) });
}
