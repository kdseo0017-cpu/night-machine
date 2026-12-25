/**
 * How the windows show and change the order of a product, or the limit of a crop: the number, the steps to it, and
 * the ways side by side [director 2026-12-25: so many, until there are so many, without end, chosen in the line of the
 * order]. Every window that lists orders is put together from these.
 */
import type { MakeWay } from '../config';
import type { Board } from '../sim/battle/battle';
import { CROP_LIMIT, cropGoal } from '../sim/battle/crops';
import type { Target } from '../sim/battle/types';
import type { GameCommand } from '../sim/types';
import { escape, sender } from './bits';
import { t } from './i18n';

/** In the order in which they stand side by side. */
const WAYS: readonly MakeWay[] = ['count', 'stock', 'endless'];

/** The number of a way: pieces still to make, or the target of the stock. */
const numberOf = (target: Target, way: MakeWay): number => (way === 'count' ? target.count : way === 'stock' ? target.amount : 0);

/** The number an order shows. */
export function orderNumber(target: Target): string {
  return target.way === 'endless' ? '∞' : String(numberOf(target, target.way));
}

/** What a button for a step sends; `off` = the number stays as it is, or there is none. */
export interface Step {
  send: GameCommand;
  off: boolean;
}

/** A step of so much from the number of an order. */
export function orderBy(board: Board, item: string, target: Target, by: number): Step {
  const { way } = target;
  const amount = Math.max(0, Math.min(board.cfg.day.targets[item]?.most ?? 0, numberOf(target, way) + by));
  return { send: { type: 'target.set', item, way, amount }, off: way === 'endless' || amount === numberOf(target, way) };
}

/** The ways side by side, the one that is on lit: what the others do can be read before one is pressed. A click on that one sends nothing. */
function waysHtml(ask: string, ways: readonly { key: string; on: boolean; send: GameCommand }[]): string {
  return `<span class="ways">${ways.map(({ key, on, send }) => sender(on ? [] : send, escape(t(key)), on, { ask })).join('')}</span>`;
}

/** The ways of an order. One that has no number yet takes that of the other one, so that an order stays one. */
export function wayButtons(item: string, target: Target): string {
  return waysHtml('order', WAYS.map((way) => ({ key: `order.${way}`, on: way === target.way, send: { type: 'target.set', item, way, amount: numberOf(target, way) || target.amount || target.count } })));
}

/** The same for the harvest of a crop: by the number of otters, up to a number, without end. */
export function cropWayButtons(board: Board, def: string): string {
  const { crew, endless } = CROP_LIMIT;
  const limit = board.b.cropLimits[def] ?? crew;
  // The number that goes with the otters is the first that the player gets to change.
  const own = Math.min(board.cfg.day.cropMost, (board.cfg.day.crops[def]?.perOtter ?? 0) * board.b.otters.length);
  const to = (key: string, on: boolean, amount: number) => ({ key, on, send: { type: 'crop.limit', def, amount } as const });
  return waysHtml(`cropOwn:${def}`, [to('crop.limitOwn', limit === crew, crew), to('order.stock', limit !== crew && limit !== endless, own), to('order.endless', limit === endless, endless)]);
}

/** A step of so much from the limit of a crop. */
export function cropBy(board: Board, def: string, by: number): Step {
  const goal = cropGoal(board, def);
  const amount = Math.max(0, Math.min(board.cfg.day.cropMost, goal + by));
  return { send: { type: 'crop.limit', def, amount }, off: goal === Infinity || amount === goal };
}
