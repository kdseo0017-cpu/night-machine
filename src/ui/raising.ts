/** The part of the window of a wall or door that is its own: the way to the next step (docs/DECISIONS.md, 2026-12-25). */
import type { Board } from '../sim/battle/battle';
import { buildProblem } from '../sim/battle/placement';
import { isRaise, raisePrice, stepOf } from '../sim/battle/raise';
import type { Job } from '../sim/battle/types';
import { escape, sender } from './bits';
import { t } from './i18n';
import { cardOf } from './panels';
import { lockText } from './research';

/** The plan to raise what stands on a tile. */
export function raisePlan(board: Board, tile: number): Job | undefined {
  return board.b.jobs.find((j) => j.tile === tile && isRaise(board.map, j));
}

/**
 * One button that orders what drawing the next step over it does, and beside it the goods, as in the window of the
 * generator. While the project is not found out the button is grey and the project is named below. Nothing is here when
 * there is no next step, when something is in its way, and in the window of a turret, which hides its wall.
 */
export function raiseHtml(board: Board, tile: number): string {
  const { cfg, map } = board;
  const stands = map.base[String(tile)];
  if (!stands || stands.wrecked || map.mount[String(tile)] || stepOf(cfg, stands.def) < 0) return '';
  const next = cfg.walls.steps[stepOf(cfg, stands.def) + 1];
  if (!next) return '';
  const def = stands.door ? next.door : next.wall;
  const problem = buildProblem(board, def, tile, false);
  if (problem && problem !== 'needsResearch') return '';
  const { price, shut } = cardOf(board, def, raisePrice(cfg, stands.def, def));
  const button = sender({ type: 'build.place', def, tile, turned: false }, escape(t('wall.raise')), false, { ask: `about.${def}`, off: shut });
  return `<div class="row do">${button}<span class="price">${price}</span></div>${shut ? `<div class="dim">${escape(lockText(board, def))}</div>` : ''}`;
}
