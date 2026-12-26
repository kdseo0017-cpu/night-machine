/** Where the ammunition lies: during a raid nobody fetches what is outside the walls (`offLimits` in ../sim/battle/ways.ts). */
import { counted, type Board } from '../sim/battle/battle';
import { available, room } from '../sim/battle/goods';
import { readAmmo } from '../sim/battle/rounds';
import { t } from './i18n';

/** The places aboard from which an otter could fetch it. */
function sources(board: Board, item: string): number[] {
  const { b } = board;
  const tiles = Object.keys(b.stock).map(Number).filter((id) => b.stock[String(id)]?.[item] && available(board, { at: 'tile', id }, item) > 0);
  const things = b.objects.filter((o) => o.holds[item] && available(board, { at: 'object', id: o.id }, item) > 0);
  return [...tiles, ...things.map((o) => o.tile)];
}

/** Is there some of it, and all of that outside the walls? */
export function liesOutside(board: Board, item: string): boolean {
  return counted(board, `lies outside ${item}`, () => {
    const all = sources(board, item);
    return all.length > 0 && all.every((tile) => board.d.inside[tile] !== 1);
  });
}

/** What it is kept in: a tank for fuel, else the plain rack. */
function storeFor({ cfg }: Board, item: string): string {
  const fuel = (cfg.items[item]?.fuel ?? 0) > 0;
  return Object.keys(cfg.objects).find((id) => (fuel ? (cfg.objects[id]?.tankVolume ?? 0) > 0 : (cfg.objects[id]?.rackVolume ?? 0) > 0 && cfg.objects[id]?.coolDraw === 0)) ?? '';
}

/** Is there room for it inside the walls, or will there be? */
function hasRoom(board: Board, item: string): boolean {
  const { b, cfg, d } = board;
  const def = storeFor(board, item);
  return b.jobs.some((j) => j.def === def && d.inside[j.tile] === 1)
    || b.objects.some((o) => d.inside[o.tile] === 1 && ((cfg.objects[o.def]?.rackVolume ?? 0) > 0 ? room(board, { at: 'tile', id: o.tile }, item) : (cfg.objects[o.def]?.tankVolume ?? 0) > 0 ? room(board, { at: 'object', id: o.id }, item) : 0) >= 1);
}

/** For the card of a turret; '' = some of it lies inside, or there is none, or there is no inside yet. */
export function outsideText(board: Board, item: string): string {
  if (!liesOutside(board, item)) return '';
  if (board.b.raid) return t('ammo.outsideNow');
  if (board.d.rooms.length === 0) return '';
  return hasRoom(board, item) ? t('ammo.outside') : `${t('ammo.outside')} ${t('ammo.outsideHelp', { place: t(`thing.${storeFor(board, item)}`) })}`;
}

/** What standing turrets fire that lies outside with no room for it inside: that is for the player to mend. */
export function shutOut(board: Board): string[] {
  if (board.b.raid || board.d.rooms.length === 0) return [];
  const items = new Set(Object.keys(board.map.mount).map((tile) => readAmmo(board, Number(tile))?.item).filter((x) => x !== undefined));
  return [...items].filter((item) => liesOutside(board, item) && !hasRoom(board, item));
}

/** The notice about them, and where the first of them lies. */
export function outsideNote(board: Board, items: readonly string[]): { text: string; tile: number } {
  const places = [...new Set(items.map((item) => t(`thing.${storeFor(board, item)}`)))].join(', ');
  return { text: t('note.ammoOutside', { items: items.map((item) => t(`item.${item}`)).join(', '), place: places }), tile: sources(board, items[0] ?? '')[0] ?? -1 };
}
