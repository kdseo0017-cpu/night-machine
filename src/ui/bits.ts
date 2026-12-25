/** Small pieces of HTML that all panels are put together from. */
import type { Goods } from '../config';
import type { PowerGauge } from '../sim/battle/power';
import type { GameCommand } from '../sim/types';
import { t } from './i18n';
import { itemLook, itemSign, MOOD_COLORS, MOOD_MOUTHS } from './looks';
import { blocksOf, type Shares } from './shares';

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** The sign of an item: its small drawing, or a plain square for one that has none yet. */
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

/** An otter's face from the front, in its scarf, with the mouth of its mood (0 = the lowest step). */
export function otterFace(scarf: string, step: number): string {
  const mouth = MOOD_MOUTHS[Math.max(0, Math.min(MOOD_MOUTHS.length - 1, step))];
  return `<svg class="otterFace" viewBox="0 0 48 48"><path d="M8 38c4-7 28-7 32 0v6H8z" fill="${scarf}"/><circle cx="10" cy="14" r="5" fill="#7b5233"/><circle cx="38" cy="14" r="5" fill="#7b5233"/><ellipse cx="24" cy="22" rx="17" ry="15.5" fill="#9a6a43"/><ellipse cx="24" cy="28" rx="11" ry="8.5" fill="#ecd3b0"/><circle cx="16.5" cy="19" r="2.3" fill="#201510"/><circle cx="31.5" cy="19" r="2.3" fill="#201510"/><ellipse cx="24" cy="24" rx="3.4" ry="2.4" fill="#201510"/><path d="M14 27l-8-1.5M14 30l-7 2M34 27l8-1.5M34 30l7 2" stroke="#d9c3a2" stroke-width="0.9" stroke-linecap="round"/><path transform="translate(14 17.5)" d="${mouth}" stroke="#201510" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg>`;
}

/** Goods as pictures and numbers, for the build cards: red what is missing, yellow what is claimed. A click on a picture tells about the item. */
export function amounts(goods: Goods, short: { missing: readonly string[]; claimed: readonly string[] } = { missing: [], claimed: [] }): string {
  const colour = (item: string): string => (short.missing.includes(item) ? 'short' : short.claimed.includes(item) ? 'claimed' : '');
  return Object.entries(goods)
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `<span class="of" data-product="${item}">${swatch(item)}</span>${colour(item) ? `<span class="${colour(item)}">${n}</span>` : n}`)
    .join(' ');
}

/** Goods in words: "steel 20, stone 5". */
export function goodsText(goods: Goods | undefined): string {
  return Object.entries(goods ?? {})
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `${t(`item.${item}`)} ${n}`)
    .join(', ');
}

/** A button that sends a command. `back` = what the other mouse button sends, `large` = what a click with Shift sends, `ask` = the explanation under the mouse. */
export function sender(command: GameCommand | readonly GameCommand[], text: string, on = false, { ask = '', back, off = false, large }: { ask?: string; back?: GameCommand; off?: boolean; large?: GameCommand } = {}): string {
  const attribute = (name: string, value: string): string => (value === '' ? '' : ` ${name}="${escape(value)}"`);
  return `<button class="${on ? 'on' : ''}"${off ? ' disabled' : ''}${attribute('data-ask', ask)}${attribute('data-back', back ? JSON.stringify(back) : '')}${attribute('data-large', large ? JSON.stringify(large) : '')} data-send="${escape(JSON.stringify(command))}">${text}</button>`;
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

/** A piece of the bar narrower than this many pixels joins the others of its kind. */
const LEAST = 3;

/**
 * The bar of the power, the same wherever it is shown and for home and fight alike; `side` gives the colour alone. Its
 * frame is as long as what the generator gives, each thing that draws is a block as wide as what it draws, and what
 * lies in the red goes beyond the output or gets nothing. `scale` = the power that `width` pixels stand for.
 */
export function powerBar(side: 'home' | 'fight', shares: Shares, scale: number, width: number): string {
  const part = (n: number, of: number): string => `${((100 * n) / Math.max(1, of)).toFixed(2)}%`;
  const blocks = blocksOf(shares, (LEAST * scale) / width).map(({ kind, draw, past, first, ones }) => `<i class="${[first ? 'first' : '', past > 0 ? 'past' : ''].join(' ').trim()}" style="width:${part(draw, scale)}${past > 0 ? `;--past:${part(past, draw)}` : ''}" data-ask="share.${side}.${kind}.${ones.map((x) => x.tiles[0] ?? '').join('-')}"></i>`);
  return `<div class="bar ${side}"><u style="width:${part(shares.output, scale)}"></u>${blocks.join('')}</div>`;
}

/** A bar with its number. `unit` = the number stands alone with this sign, for a share of a whole. */
export function meter(name: string, is: number, most: number, color: string, unit = ''): string {
  return `<div class="meter"><span>${escape(name)}</span><em>${unit === '' ? `${is} / ${most}` : `${is}${unit}`}</em><div><u style="width:${Math.min(100, Math.round((100 * is) / Math.max(1, most)))}%;background:${color}"></u></div></div>`;
}
