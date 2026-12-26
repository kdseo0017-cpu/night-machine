/** What to say when the ammunition lies outside the walls, where nobody fetches it during a raid. */
import type { Board } from '../sim/battle/battle';
import { ammoLiesWhere, available, room } from '../sim/battle/goods';
import { readAmmo } from '../sim/battle/rounds';
import { t } from './i18n';

const isOutside = (board: Board, item: string): boolean => ['outside', 'noRack'].includes(ammoLiesWhere(board, item));

/** What it is kept in: a tank for fuel, else the plain rack. */
function storeFor({ cfg }: Board, item: string): string {
  const fuel = (cfg.items[item]?.fuel ?? 0) > 0;
  return Object.keys(cfg.objects).find((id) => (fuel ? (cfg.objects[id]?.tankVolume ?? 0) > 0 : (cfg.objects[id]?.rackVolume ?? 0) > 0 && cfg.objects[id]?.coolDraw === 0)) ?? '';
}

/** What the player can do so that it comes inside; '' = there is room, or there will be: otters see to it. */
function helpText(board: Board, item: string): string {
  const { b, cfg, d } = board;
  const def = storeFor(board, item);
  const place = t(`thing.${def}`);
  if (b.jobs.some((j) => j.def === def && d.inside[j.tile] === 1)) return '';
  const inside = b.objects.filter((o) => d.inside[o.tile] === 1);
  if (inside.some((o) => ((cfg.objects[o.def]?.rackVolume ?? 0) > 0 ? room(board, { at: 'tile', id: o.tile }, item) : (cfg.objects[o.def]?.tankVolume ?? 0) > 0 ? room(board, { at: 'object', id: o.id }, item) : 0) >= 1)) return '';
  // One stands there and only has to be told to take it.
  if (ammoLiesWhere(board, item) === 'noRack' && inside.some((o) => o.def === def)) return t('ammo.outsideTake', { place, item: t(`item.${item}`) });
  return t('ammo.outsideHelp', { place });
}

/** For the card of a turret; '' = some of it lies inside, or there is none, or there is no inside yet. */
export function outsideText(board: Board, item: string): string {
  if (!isOutside(board, item)) return '';
  if (board.b.raid) return t('ammo.outsideNow');
  if (board.d.rooms.length === 0) return '';
  return `${t('ammo.outside')} ${helpText(board, item)}`.trim();
}

/** What standing turrets fire that stays outside unless the player does something. */
export function shutOut(board: Board): string[] {
  if (board.b.raid || board.d.rooms.length === 0) return [];
  const items = new Set(Object.keys(board.map.mount).map((tile) => readAmmo(board, Number(tile))?.item).filter((x) => x !== undefined));
  return [...items].filter((item) => isOutside(board, item) && helpText(board, item) !== '');
}

/** The notice about the first of them and all that the same helps, and where that first one lies. */
export function outsideNote(board: Board, items: readonly string[]): { text: string; tile: number } {
  const [first = ''] = items;
  const help = helpText(board, first);
  const { b } = board;
  const tile = Object.keys(b.stock).map(Number).find((id) => b.stock[String(id)]?.[first] && available(board, { at: 'tile', id }, first) > 0);
  return {
    text: t('note.ammoOutside', { items: items.filter((item) => helpText(board, item) === help).map((item) => t(`item.${item}`)).join(', '), help }),
    tile: tile ?? b.objects.find((o) => o.holds[first])?.tile ?? -1,
  };
}
