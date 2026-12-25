/**
 * What a drawn otter looks like, for the portrait, the plain picture and the full one (src/config/crew.ts names what there
 * is). The fixed three have no coat and look as they always did. Colours [director 2026-12-25, for testing; to be replaced later].
 */
import type { FurId } from '../config';
import type { Coat } from '../sim/battle/crew';

/** The colour of each fur: natural otters, from light sand to near black, and grey. Darker parts are made from it. */
export const FUR_COLORS: Record<FurId, string> = {
  sand: '#e0b877', honey: '#c08e54',
  chestnut: '#87502f', russet: '#a0512a',
  umber: '#49301f', soot: '#2d2725',
  silver: '#9fa3a8', slate: '#666b73',
};
/** The light patch and the small mark. */
export const PALE = '#f3e2c6';

/** In dark fur an eye is seen by its light. */
const SHINE = '<circle cx="17.300" cy="18.200" r="0.900" fill="#fff"/><circle cx="32.300" cy="18.200" r="0.900" fill="#fff"/>';

/** A colour made darker, in the way of CSS colours: `share` of each part. */
export function darker(hex: string, share: number): string {
  return `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * share).toString(16).padStart(2, '0')).join('')}`;
}

/** The face from the front, in a box of 48; `under` = what lies behind the head, `over` = on it. */
export function coatFace({ fur, patch, mark }: Coat): { fur: string; ears: [string, string]; under: string; muzzle: string; over: string; eyes: string } {
  const color = FUR_COLORS[fur];
  const dark = darker(color, 0.72);
  const pale = (d: string): string => `<path d="${d}" fill="${PALE}"/>`;
  const muzzle = {
    snout: `<ellipse cx="24" cy="28.500" rx="8" ry="6.500" fill="${PALE}"/>`,
    cheeks: `<ellipse cx="24" cy="29" rx="13" ry="8" fill="${PALE}"/>`,
    throat: `<ellipse cx="24" cy="29.500" rx="9.500" ry="8" fill="${PALE}"/>`,
    mask: `<ellipse cx="24" cy="26.500" rx="14.500" ry="11" fill="${PALE}"/>`,
  }[patch];
  const under = `${mark === 'tail' ? `<path d="M37 46c7-1 8-8 6-15l-4 1c1 5 0 8-5 9z" fill="${color}"/>${pale('M43 31c1 3 1 5 .6 7l-4.200-1c.200-1.500 0-3.500-.400-5z')}` : ''}`;
  const throat = patch === 'throat' ? pale('M17 34h14c1 5-2 10-7 10s-8-5-7-10z') : '';
  const over = {
    ear: '',
    brows: `<ellipse cx="16" cy="13.500" rx="3.400" ry="1.900" fill="${PALE}"/><ellipse cx="32" cy="13.500" rx="3.400" ry="1.900" fill="${PALE}"/>`,
    stripe: pale('M22.200 7h3.600l.900 17h-5.400z'),
    crown: `<ellipse cx="24" cy="10" rx="6" ry="3" fill="${PALE}"/>`,
    tail: '',
  }[mark];
  return { fur: color, ears: [dark, mark === 'ear' ? PALE : dark], under: under + throat, muzzle, over, eyes: SHINE };
}
