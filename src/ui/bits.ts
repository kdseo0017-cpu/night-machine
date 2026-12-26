/** Small pieces of HTML that all panels are put together from. */
import type { Goods } from '../config';
import type { Coat } from '../sim/battle/crew';
import type { GameCommand } from '../sim/types';
import { coatFace } from './coats';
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

/** A mouse with its right button filled: what is said beside it is done with that button. */
export const RIGHT_BUTTON = '<svg class="mouse" viewBox="0 0 14 20"><path d="M7 1h0a6 6 0 0 1 6 6v1.5H7z" fill="currentColor"/><rect x="1" y="1" width="12" height="18" rx="6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1 8.5h12M7 1v7.5" stroke="currentColor" stroke-width="1.3"/></svg>';
/** The same with its left button filled. */
export const LEFT_BUTTON = '<svg class="mouse" viewBox="0 0 14 20"><path d="M7 1h0a6 6 0 0 0-6 6v1.5H7z" fill="currentColor"/><rect x="1" y="1" width="12" height="18" rx="6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1 8.5h12M7 1v7.5" stroke="currentColor" stroke-width="1.3"/></svg>';

/** A face that shows a step of the mood, 0 = the lowest. */
export function face(step: number): string {
  const at = Math.max(0, Math.min(MOOD_COLORS.length - 1, step));
  const color = MOOD_COLORS[at];
  return `<svg class="sign20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5" fill="${color}"/><circle cx="7" cy="8" r="1.3" fill="#14181c"/><circle cx="13" cy="8" r="1.3" fill="#14181c"/><path d="${MOOD_MOUTHS[at]}" stroke="#14181c" stroke-width="1.7" stroke-linecap="round" fill="none"/></svg>`;
}

/** The fixed three. */
const PLAIN_FACE: ReturnType<typeof coatFace> = { fur: '#9a6a43', ears: ['#7b5233', '#7b5233'], under: '', muzzle: '<ellipse cx="24" cy="28" rx="11" ry="8.5" fill="#ecd3b0"/>', over: '', eyes: '' };

/** An otter's face from the front, in its scarf, with the mouth of its mood (0 = the lowest step); `coat` = how a drawn one looks. */
export function otterFace(scarf: string, step: number, coat?: Coat): string {
  const mouth = MOOD_MOUTHS[Math.max(0, Math.min(MOOD_MOUTHS.length - 1, step))];
  const { fur, ears, under, muzzle, over, eyes } = coat ? coatFace(coat) : PLAIN_FACE;
  return `<svg class="otterFace" viewBox="0 0 48 48"><path d="M8 38c4-7 28-7 32 0v6H8z" fill="${scarf}"/>${under}<circle cx="10" cy="14" r="5" fill="${ears[0]}"/><circle cx="38" cy="14" r="5" fill="${ears[1]}"/><ellipse cx="24" cy="22" rx="17" ry="15.5" fill="${fur}"/>${muzzle}${over}<circle cx="16.5" cy="19" r="2.3" fill="#201510"/><circle cx="31.5" cy="19" r="2.3" fill="#201510"/>${eyes}<ellipse cx="24" cy="24" rx="3.4" ry="2.4" fill="#201510"/><path d="M14 27l-8-1.5M14 30l-7 2M34 27l8-1.5M34 30l7 2" stroke="#d9c3a2" stroke-width="0.9" stroke-linecap="round"/><path transform="translate(14 17.5)" d="${mouth}" stroke="#201510" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg>`;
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

/** So many times its own length the bar leaves room for what does not fit into it, where it stands alone; beyond that the whole of it shrinks. */
const ROOM = 1.6;

/** The bar of the turrets where it stands alone: beside a turret in hand, and by the clock in a raid. */
export const loneBar = (fight: Shares, width: number): string => powerBar('fight', fight, Math.max(ROOM * fight.output, fight.asked), width);

/** A number of power, the same wherever one stands. */
export const kw = (n: number): string => t('power.kw', { n });

/** A bar with its number. `unit` = the number stands alone with this sign, for a share of a whole. */
export function meter(name: string, is: number, most: number, color: string, unit = ''): string {
  return `<div class="meter"><span>${escape(name)}</span><em>${unit === '' ? `${is} / ${most}` : `${is}${unit}`}</em><div><u style="width:${Math.min(100, Math.round((100 * is) / Math.max(1, most)))}%;background:${color}"></u></div></div>`;
}
