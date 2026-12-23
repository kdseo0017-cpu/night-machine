/** Small pieces of HTML that all panels are put together from. */
import type { Goods } from '../config';
import type { PowerGauge } from '../sim/battle/power';
import type { GameCommand } from '../sim/types';
import { t } from './i18n';
import { itemLook, itemSign, MOOD_COLORS, MOOD_MOUTHS } from './looks';

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** The sign of an item: a small drawing for food, a square in its colour for everything else. */
export function swatch(item: string): string {
  const sign = itemSign(item);
  if (sign) return `<svg class="sign20" viewBox="0 0 20 20">${sign}</svg>`;
  const { face, light, dark } = itemLook(item);
  return `<i class="swatch" style="background:${face};border-color:${light} ${dark} ${dark} ${light}"></i>`;
}

/** A face that shows a step of the mood, 0 = the lowest. */
export function face(step: number): string {
  const at = Math.max(0, Math.min(MOOD_COLORS.length - 1, step));
  const color = MOOD_COLORS[at];
  return `<svg class="sign20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="${color}"/><circle cx="7" cy="8" r="1.3" fill="#14181c"/><circle cx="13" cy="8" r="1.3" fill="#14181c"/><path d="${MOOD_MOUTHS[at]}" stroke="#14181c" stroke-width="1.7" stroke-linecap="round" fill="none"/></svg>`;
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

/** A button to the table of work, for whatever waits because nobody may do it. */
export const toTable = (): string => `<button class="toTable" data-table="1">${escape(t('table.show'))}</button>`;

/**
 * The power bar beside a turret in hand: hatched what standing by takes, one block for each basic turret that could fire
 * at once, and the block that this turret costs, broken in two. Shapes only, no words (docs/DECISIONS.md, 2026-12-23, addendum 12).
 */
export function gaugeHtml({ output, standby, block, blocks, breaks }: PowerGauge): string {
  const share = (n: number): string => `${((100 * Math.max(0, n)) / output).toFixed(2)}%`;
  const taken = Math.min(output, standby);
  const rest = output - taken - blocks * block;
  return `<div class="gauge"><i class="taken" style="width:${share(taken)}"></i>${`<i class="block" style="width:${share(block)}"></i>`.repeat(blocks)}${breaks ? `<i class="broken" style="width:${share(Math.min(block, rest))}"></i>` : ''}</div>`;
}

/** A bar with its number. `unit` = the number stands alone with this sign, for a share of a whole. */
export function meter(name: string, is: number, most: number, color: string, unit = ''): string {
  return `<div class="meter"><span>${escape(name)}</span><em>${unit === '' ? `${is} / ${most}` : `${is}${unit}`}</em><div><u style="width:${Math.min(100, Math.round((100 * is) / Math.max(1, most)))}%;background:${color}"></u></div></div>`;
}
