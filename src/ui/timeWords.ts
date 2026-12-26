/** The time, and what the coming dark asks for. */
import type { Board } from '../sim/battle/battle';
import { hasFuel } from '../sim/battle/devices';
import { departLeft, standLeft, type FuelPlan } from '../sim/battle/era';
import { t } from './i18n';

export function clockText(hour: number): string {
  // In steps of ten minutes, so that it does not flicker at high speed.
  const minutes = Math.floor((hour % 1) * 6) * 10;
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** A stretch of game time: days and hours, or minutes at the end. */
export function spanText(hours: number): string {
  if (!Number.isFinite(hours)) return '–';
  const whole = hours >= 1 ? Math.round(hours) : 0;
  if (whole >= 24) return t('span.days', { d: Math.floor(whole / 24), h: whole % 24 });
  if (whole >= 1) return t('span.hours', { h: whole });
  return t('span.minutes', { m: Math.max(0, Math.ceil(hours * 60)) });
}

/** The machine stands in the dark: the last moment to press Depart, not the end (docs/design/raids-screen.md, 1.6.6). */
export function graceText(board: Board, paused: boolean): string {
  const { travel } = board.b;
  const end = standLeft(board);
  if (travel.leaving) return t('drive.leaving');
  const seconds = (left: number): { n: number } => ({ n: Math.ceil(left / board.config.tickRate) });
  if ((travel.phase === 'folding' && travel.left < end) || travel.phase === 'moving') return t('banner.leaving', seconds(travel.left));
  if (travel.phase === 'folding') return t('banner.tooLate', seconds(end));
  if (!hasFuel(board)) return t('banner.noFuel', seconds(end));
  const left = departLeft(board);
  if (left <= 0) return t('banner.tooLate', seconds(end));
  return t(paused ? 'banner.paused' : 'banner.grace', seconds(left));
}

/** What to do about the coming dark, in one line; '' = nothing. `toDark` in seconds. */
export function adviceText(board: Board, plan: FuelPlan, toDark: number): string {
  const n = Math.ceil(plan.ticks / board.config.tickRate);
  const { raid, leverDown } = board.b;
  // With the lever down the clock stands still, so there is no hurry.
  if (raid && leverDown) return '';
  switch (plan.advice) {
    case 'leave':
      if (raid) return t('banner.warningRaid', { n: Math.ceil(toDark) });
      return n > 0 ? t('banner.warning', { n }) : t('banner.warningLast');
    case 'wait':
      return t('banner.wait', { n });
    case 'short':
      return t('banner.digOn', { h: Math.max(1, Math.ceil(plan.need - plan.have)), n });
    case 'anchor':
      return t('banner.anchor');
    case 'anchorDig':
      return t('banner.anchorDig');
    default:
      return '';
  }
}
