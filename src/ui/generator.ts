/** The part of the generator's panel that is its own: the way to the next tier (docs/DECISIONS.md, 2026-12-22; docs/design/power-research-craft-skills.md, 9). */
import type { Board } from '../sim/battle/battle';
import { materials } from '../sim/battle/goods';
import { nextTier, upgradeProblem } from '../sim/battle/tier';
import { amounts, escape, sender } from './bits';
import { t } from './i18n';
import { lacks } from './panels';

/**
 * One button and the goods it takes, beside it: a click on their signs tells about them (addendum 34), and a click on the
 * button must not. While the project is not found out it is named beside them; at the highest tier, and while the work is
 * ordered, nothing is here (the plan stands in the panel by itself).
 */
export function upgradeHtml(board: Board): string {
  const next = nextTier(board);
  const problem = upgradeProblem(board);
  if (!next || (problem && problem !== 'needsResearch')) return '';
  const cost = materials(board.cfg, next.cost);
  const button = sender({ type: 'generator.upgrade' }, escape(t('generator.upgrade')), false, { off: problem !== null });
  const price = `<span class="price">${amounts(cost, problem ? { missing: [], claimed: [] } : lacks(board, next.cost))}</span>`;
  return `<div class="raise">${button}${price}${problem ? `<span class="dim">${escape(t('about.needs', { project: t(`project.${next.needs}`) }))}</span>` : ''}</div>`;
}
