/** What a turret has to fire: its store on the card, and which of them are silent because they have nothing. */
import { counted, type Board } from '../sim/battle/battle';
import { asksNothing } from '../sim/battle/food';
import { atHand } from '../sim/battle/goods';
import { ammoLies, comesSoon, heldBack } from '../sim/battle/loading';
import { ammoOf, readAmmo } from '../sim/battle/rounds';
import type { DeckObject } from '../sim/battle/types';
import { approach, mayLoad, placeTiles, reachOf } from '../sim/battle/ways';
import { outsideText } from './ammoPlace';
import { escape, swatch } from './bits';
import { t } from './i18n';

/** The store below this share is told in another colour, a pale green: red belongs to the monsters' eyes [Claude, for testing]. */
const FEW = 0.25;
/** In peace a store below this share is told of already when there is nothing to fill it up with and nobody has ordered any [ops 2026-12-26, for testing]. */
const RUNS_OUT = 2 / 3;
const COLORS = { fine: '#d9a441', few: '#b9f6c5' } as const;

const nameOf = (item: string): string => t(`item.${item}`);

/** Why turrets are silent for want of rounds: nobody can get to them, none is aboard that could be brought, or nobody has brought it yet. */
export type Silent = 'cutOff' | 'none' | 'unloaded';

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
  /** One of them is not full, and no otter can get to it now. */
  cutOff: boolean;
  /** One of them is not full, and what lies aboard is kept for a turret that is still to be built. */
  kept: boolean;
  /** What to say when all that lies aboard for it is outside the walls; '' = nothing. */
  outside: string;
  /** null = it can fire, as far as this goes. */
  silent: Silent | null;
}

/** Is there no way for any otter to where this turret is loaded from? It may be so for good, or as long as a door is locked. */
function isCutOff(board: Board, tile: number): boolean {
  return counted(board, `cut off ${tile}`, () => {
    const up = board.b.otters.filter((o) => !o.down);
    const tiles = placeTiles(board, { at: 'mount', id: tile });
    return up.length > 0 && up.every((o) => !approach(board, counted(board, `loads from ${o.id}`, () => reachOf(board, o)), tiles, (t) => mayLoad(board, t)));
  });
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
  const cut = all.filter((x) => x.shots < x.most && x.coming === 0 && isCutOff(board, x.tile));
  // As `sharedTrip` in ../sim/battle/loading.ts has it: an otter brings it no more than its part, and that it has.
  const awaited = stock > 0 && !board.b.raid && board.b.jobs.some((j) => comesSoon(board, j) && ammoOf(board.cfg, j.def)?.item === first.item);
  const kept = awaited && all.some((x) => x.shots < x.most && x.coming === 0 && x.pieces >= Math.ceil(x.holds * board.cfg.ammo.scarceShare) && heldBack(board, x) >= stock);
  const why = (): Silent => (cut.some((x) => x.shots === 0) ? 'cutOff' : coming > 0 || ammoLies(board, first.item) ? 'unloaded' : 'none');
  return {
    item: first.item,
    held: sum(pieces),
    most: sum((x) => x.holds),
    share: sum((x) => x.shots) / sum((x) => x.most),
    stock,
    coming,
    cutOff: cut.length > 0,
    kept,
    outside: outsideText(board, first.item),
    silent: all.some((x) => x.shots === 0) ? why() : null,
  };
}

/** Why it is silent for want of rounds, as a line; '' = it is not. Want of power is told in other words. */
export function silentHtml({ item, coming, silent }: Store): string {
  if (silent === null) return '';
  const soon = silent === 'unloaded' && coming > 0;
  return `<div class="${soon ? 'dim' : 'bad'}">${escape(t(soon ? 'ammo.loading' : `ammo.${silent}`, { item: nameOf(item) }))}</div>`;
}

/** The store of these turrets on their card: the bar with its number, how much lies aboard, and what is being brought. */
export function storeHtml({ item, held, most, share, stock, coming, cutOff, kept, outside, silent }: Store): string {
  const color = share < FEW ? COLORS.few : COLORS.fine;
  const bar = `<div class="meter"><span>${swatch(item)}${escape(nameOf(item))}</span><em>${held} / ${most}</em><div><u style="width:${(100 * share).toFixed(1)}%;background:${color}"></u></div></div>`;
  const brought = coming > 0 ? `<div class="fine">${escape(t('ammo.coming', { n: coming }))}</div>` : silent === 'unloaded' ? `<div class="dim">${escape(t('ammo.how'))}</div>` : cutOff && silent === null ? `<div class="warn">${escape(t('ammo.noWay'))}</div>` : kept ? `<div class="dim">${escape(t('ammo.kept'))}</div>` : '';
  return `<div class="ammo" data-ask="item.${item}">${bar}<div class="${stock > 0 ? 'dim' : 'warn'}">${escape(t('ammo.stock', { n: stock }))}</div>${outside && `<div class="warn">${escape(outside)}</div>`}</div>${brought}`;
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
 * One turret for each kind of ammunition that runs out: its store is no longer near full, and less lies aboard than the
 * turrets lack [ops 2026-12-26, for testing]. What is kept for one that is planned would else hide it.
 */
function runningOut(board: Board): Map<string, number> {
  const low = new Map<string, number>();
  const lacking = new Map<string, number>();
  for (const tile of Object.keys(board.map.mount).map(Number)) {
    const x = readAmmo(board, tile);
    if (!x || x.shots >= x.most || isCutOff(board, tile)) continue;
    lacking.set(x.item, (lacking.get(x.item) ?? 0) + Math.max(0, x.holds - x.pieces - x.coming));
    if (x.share < RUNS_OUT && !low.has(x.item)) low.set(x.item, tile);
  }
  return new Map([...low].filter(([item]) => !ammoLies(board, item) || atHand(board, item) < (lacking.get(item) ?? 0)));
}

/** Where an item is made: the kind of machine, and one of them that stands. */
export function makerOf({ b, cfg }: Board, item: string): { def: string; stands: DeckObject | undefined } {
  const def = Object.keys(cfg.objects).find((id) => cfg.objects[id]?.device?.makes.includes(item)) ?? '';
  return { def, stands: b.objects.find((o) => o.def === def) };
}

/** Will more of it be made without another word: is it on order, not laid aside, and does the machine for it stand? */
function isComing(board: Board, item: string): boolean {
  return !asksNothing(board, item) && board.b.targets[item]?.paused !== true && makerOf(board, item).stands !== undefined;
}

/** For the card of a turret in the build drawer: what it fires has yet to be made, and where. '' = there is some, or it comes. */
export function needsText(board: Board, def: string): string {
  const item = ammoOf(board.cfg, def)?.item;
  if (item === undefined || ammoLies(board, item) || isComing(board, item)) return '';
  return t('ammo.needs', { item: nameOf(item), place: t(`thing.${makerOf(board, item).def}`) });
}

export interface EmptyChip {
  id: string;
  text: string;
  tile: number;
  /** The product its machine is opened at, or the window that a click opens instead. */
  item?: string;
  window?: 'table';
}

/**
 * The notices about them: turrets have nothing to fire, and none is aboard. What nobody has ordered has one of its own that
 * says so, for each kind of ammunition, as soon as it runs out and not only once a turret is empty; a click on it leads to
 * where that is made, once there is such a place. All the rest is one notice, and so is everything when it is too late for
 * an order: in a raid, once the lever is down or they are here. `unmade` = what is on order while nobody goes to make it:
 * a click on that notice leads to the table of who does what. An empty turret that no otter can get to has one as well.
 */
export function emptyChips(board: Board, unmade: readonly string[] = []): EmptyChip[] {
  const { b, map } = board;
  const late = b.raid !== null && (b.leverDown || (b.records[b.raid.index]?.contactTick ?? -1) >= 0);
  const silent = empties(board);
  // In a fight that nobody can get there is no news: what counts is that it has nothing.
  const all = silent.filter((x) => x.silent === 'none' || (late && x.silent === 'cutOff' && !ammoLies(board, x.item)));
  const said = (list: readonly Empty[], key: string, values: Record<string, string> = {}): string => {
    const defs = new Set(list.map((x) => map.mount[String(x.tile)]?.def ?? ''));
    const [def = ''] = defs;
    const name = defs.size === 1 ? t(`thing.${def}`) : t('ammo.turrets');
    return t(key, { ...values, who: list.length > 1 ? t('ammo.several', { name, n: list.length }) : name, items: [...new Set(list.map((x) => x.item))].map(nameOf).join(', ') });
  };
  const low = late ? new Map<string, number>() : runningOut(board);
  const forgotten = [...low.keys()].filter((item) => !isComing(board, item));
  // Where the machine itself is lacking, all that it would make is one matter.
  const matters = new Map<string, string[]>();
  for (const item of forgotten) {
    const { def, stands } = makerOf(board, item);
    const key = stands ? item : def;
    matters.set(key, [...(matters.get(key) ?? []), item]);
  }
  const own: EmptyChip[] = [...matters].map(([key, items]) => {
    const list = all.filter((x) => items.includes(x.item));
    const { def, stands } = makerOf(board, items[0] as string);
    const place = t(`thing.${def}`);
    // As long as the turrets still have some of it, it is the goods that are told of and not the turrets.
    const none = items.every((item) => list.some((x) => x.item === item));
    const some = items.some((item) => ammoLies(board, item));
    const words = some ? (stands ? 'chip.ammoFew' : 'chip.ammoFewBuild') : stands ? 'chip.ammoLow' : 'chip.ammoLowBuild';
    const text = none ? said(list, stands ? 'chip.ammoOrder' : 'chip.ammoBuild', { place }) : t(words, { items: items.map(nameOf).join(', '), place });
    return { id: `ammo.${key}`, text, tile: stands?.tile ?? (low.get(items[0] as string) as number), ...(stands ? { item: key } : {}) };
  });
  const cut = late ? [] : silent.filter((x) => x.silent === 'cutOff');
  if (cut[0]) own.push({ id: 'ammo.cutOff', text: said(cut, 'chip.ammoCutOff'), tile: cut[0].tile });
  const idle = late ? [] : unmade.filter((item) => !forgotten.includes(item));
  if (idle[0] !== undefined) own.push({ id: 'ammo.unmade', text: t('chip.ammoUnmade', { items: idle.map(nameOf).join(', ') }), tile: makerOf(board, idle[0]).stands?.tile ?? -1, window: 'table' });
  const rest = all.filter((x) => !forgotten.includes(x.item) && !idle.includes(x.item));
  const [first] = rest;
  if (!first) return own;
  const maker = late ? undefined : makerOf(board, first.item).stands;
  return [...own, { id: 'ammo', text: said(rest, 'chip.ammo'), tile: maker?.tile ?? first.tile, ...(maker ? { item: first.item } : {}) }];
}
