/** What is made at a machine that does not stand yet: a turret is planned, or about to be, and there is no workbench. */
import type { Goods } from '../config';
import type { Board } from '../sim/battle/battle';
import type { Clock } from '../core/types';
import { atHand } from '../sim/battle/goods';
import { jobWaits } from '../sim/battle/jobs';
import { makerOf } from './ammo';
import { t } from './i18n';

/** The machine that has to be built first for what this costs; '' = it stands or is planned, or the piece lies ready. */
function firstBuild(board: Board, cost: Goods): string {
  for (const item of Object.keys(cost)) {
    if (!board.cfg.items[item]?.piece || atHand(board, item) > 0) continue;
    const { def, stands } = makerOf(board, item);
    if (def !== '' && !stands && !board.b.jobs.some((j) => j.def === def)) return def;
  }
  return '';
}

/** For the card in the build drawer; '' = nothing has to be built first. */
export function firstText(board: Board, cost: Goods): string {
  const def = firstBuild(board, cost);
  return def === '' ? '' : t('about.first', { place: t(`thing.${def}`) });
}

/** The notice that plans wait for such a machine, one for all of them [ops 2026-12-26, for testing]. */
export function firstChip(board: Board, clock: Clock): { text: string; tile: number; def: string } | null {
  const waits = board.b.jobs.filter((j) => firstBuild(board, j.cost) !== '' && jobWaits(board, j, clock) === 'noBench');
  const [first] = waits;
  if (!first) return null;
  const def = firstBuild(board, first.cost);
  return { text: t('chip.first', { items: [...new Set(waits.map((j) => t(`thing.${j.def}`)))].join(', '), place: t(`thing.${def}`) }), tile: first.tile, def };
}
