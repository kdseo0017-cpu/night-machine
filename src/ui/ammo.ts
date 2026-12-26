/** What a turret has to fire: its store on the card, and which of them are silent because they have nothing. */
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { atHand } from '../sim/battle/goods';
import { ammoLies } from '../sim/battle/loading';
import { readAmmo } from '../sim/battle/rounds';
import { escape, swatch } from './bits';
import { t } from './i18n';

/** The store below this share is told in another colour, a pale green: red belongs to the monsters' eyes [Claude, for testing]. */
const FEW = 0.25;
const COLORS = { fine: '#d9a441', few: '#b9f6c5' } as const;

const nameOf = (item: string): string => t(`item.${item}`);

/** Why turrets are silent for want of rounds: none is aboard that could be brought, or nobody has brought it yet. */
export type Silent = 'none' | 'unloaded';

export interface Store {
  item: string;
  /** Pieces in it, that in use among them, and how many it holds. */
  held: number;
  most: number;
  /** `held` of `most`, 0-1, to the shot. */
  share: number;
  /** Pieces that lie aboard for it, and those that are on their way. */
  stock: number;
  coming: number;
  /** null = it can fire, as far as this goes. */
  silent: Silent | null;
}

/** The stores of turrets of one kind, taken together: they all fire the same. null = they need no ammunition, or are wrecks. */
export function storeOf(board: Board, guns: readonly number[]): Store | null {
  const all = guns.map((tile) => readAmmo(board, tile)).filter((x) => x !== null);
  const [first] = all;
  if (!first) return null;
  const sum = (of: (x: (typeof all)[number]) => number): number => all.reduce((n, x) => n + of(x), 0);
  const stock = atHand(board, first.item);
  const coming = sum((x) => x.coming);
  const pieces = (x: (typeof all)[number]): number => Math.min(x.holds, Math.ceil((x.shots * x.holds) / x.most));
  return { item: first.item, held: sum(pieces), most: sum((x) => x.holds), share: sum((x) => x.shots) / sum((x) => x.most), stock, coming, silent: all.some((x) => x.shots === 0) ? (coming > 0 || ammoLies(board, first.item) ? 'unloaded' : 'none') : null };
}

/** Why it is silent for want of rounds, in words; '' = it is not. Want of power is told in other words. */
export function silentText({ item, silent }: Store): string {
  return silent === null ? '' : t(`ammo.${silent}`, { item: nameOf(item) });
}

/** The store of these turrets on their card: the bar with its number, how much lies aboard, and what is being brought. */
export function storeHtml({ item, held, most, share, stock, coming, silent }: Store): string {
  const color = share < FEW ? COLORS.few : COLORS.fine;
  const bar = `<div class="meter"><span>${swatch(item)}${escape(nameOf(item))}</span><em>${held} / ${most}</em><div><u style="width:${(100 * share).toFixed(1)}%;background:${color}"></u></div></div>`;
  const brought = coming > 0 ? `<div class="fine">${escape(t('ammo.coming', { n: coming }))}</div>` : silent === 'unloaded' ? `<div class="dim">${escape(t('ammo.how'))}</div>` : '';
  return `<div class="ammo" data-ask="item.${item}">${bar}<div class="${stock > 0 ? 'dim' : 'warn'}">${escape(t('ammo.stock', { n: stock }))}</div></div>${brought}`;
}

export interface Empty {
  /** The tile that stands for the turret. */
  tile: number;
  item: string;
  silent: Silent;
}

/** The turrets that are silent for want of rounds. */
export function empties(board: Board): Empty[] {
  return Object.keys(board.map.mount).map(Number).flatMap((tile) => {
    const store = storeOf(board, [tile]);
    return store?.silent ? [{ tile, item: store.item, silent: store.silent }] : [];
  });
}

/**
 * The one notice about them, however many they are: turrets have nothing to fire, and none is aboard. Before a raid a click
 * on it leads to where it is made, if there is such a place; in a raid to a turret.
 */
export function emptyChip(board: Board): { text: string; tile: number } | null {
  const { b, cfg, map } = board;
  const all = empties(board).filter((x) => x.silent === 'none');
  const [first] = all;
  if (!first) return null;
  const items = [...new Set(all.map((x) => x.item))];
  const maker = b.raid ? undefined : b.objects.find((o) => objectDef(cfg, o).device?.makes.some((item) => items.includes(item)));
  const text = t(all.length > 1 ? 'chip.ammos' : 'chip.ammo', { items: items.map(nameOf).join(', '), n: all.length, name: t(`thing.${map.mount[String(first.tile)]?.def ?? ''}`) });
  return { text, tile: maker?.tile ?? first.tile };
}
