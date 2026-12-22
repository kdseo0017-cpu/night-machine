/** Small pieces of HTML that all panels are put together from. */
import type { Goods } from '../config';
import type { GameCommand } from '../sim/types';
import { t } from './i18n';
import { itemLook } from './looks';

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A small square in the colour of an item. */
export function swatch(item: string): string {
  const { face, light, dark } = itemLook(item);
  return `<i class="swatch" style="background:${face};border-color:${light} ${dark} ${dark} ${light}"></i>`;
}

/** Goods as pictures and numbers, for buttons. */
export function amounts(goods: Goods): string {
  return Object.entries(goods)
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `${swatch(item)}${n}`)
    .join(' ');
}

/** Goods in words: "steel 20, stone 5". */
export function goodsText(goods: Goods | undefined): string {
  return Object.entries(goods ?? {})
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `${t(`item.${item}`)} ${n}`)
    .join(', ');
}

/** A button that sends a command. `back` = what the other mouse button sends, `ask` = the explanation under the mouse. */
export function sender(command: GameCommand, text: string, on = false, { ask = '', back, off = false }: { ask?: string; back?: GameCommand; off?: boolean } = {}): string {
  const attribute = (name: string, value: string): string => (value === '' ? '' : ` ${name}="${escape(value)}"`);
  return `<button class="${on ? 'on' : ''}"${off ? ' disabled' : ''}${attribute('data-ask', ask)}${attribute('data-back', back ? JSON.stringify(back) : '')} data-send="${escape(JSON.stringify(command))}">${text}</button>`;
}

/** A bar with its number. `unit` = the number stands alone with this sign, for a share of a whole. */
export function meter(name: string, is: number, most: number, color: string, unit = ''): string {
  return `<div class="meter"><span>${escape(name)}</span><em>${unit === '' ? `${is} / ${most}` : `${is}${unit}`}</em><div><u style="width:${Math.min(100, Math.round((100 * is) / Math.max(1, most)))}%;background:${color}"></u></div></div>`;
}
