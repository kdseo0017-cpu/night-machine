/** The part of the generator's panel that is its own: the way to the next tier (docs/DECISIONS.md, 2026-12-22; docs/design/power-research-craft-skills.md, 9). */
import type { Board } from '../sim/battle/battle';
import { materials, shortFor } from '../sim/battle/goods';
import { nextTier, upgradeProblem } from '../sim/battle/tier';
import { amounts, escape, sender } from './bits';
import { t } from './i18n';

/**
 * One button with the goods it takes, as on the build buttons. While the project is not found out it names it instead;
 * at the highest tier, and while the work is ordered, nothing is here (the plan stands in the panel by itself).
 */
export function upgradeHtml(board: Board): string {
  const next = nextTier(board);
  const problem = upgradeProblem(board);
  if (!next || (problem && problem !== 'needsResearch')) return '';
  const cost = materials(board.cfg, next.cost);
  const button = sender({ type: 'generator.upgrade' }, `${escape(t('generator.upgrade'))} <span class="price">${amounts(cost, problem ? [] : shortFor(board, next.cost))}</span>`, false, { off: problem !== null });
  return `<div class="row do">${button}</div>${problem ? `<div class="dim">${escape(t('about.needs', { project: t(`project.${next.needs}`) }))}</div>` : ''}`;
}
