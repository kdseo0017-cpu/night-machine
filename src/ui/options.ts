/** The player's own settings. Kept in the browser when it allows that; never part of a record. */
import type { Lang } from './i18n';
import { QUALITIES, type PainterKind, type Quality } from './painter';

export interface Options {
  lang: Lang;
  calmFlash: boolean;
  noShake: boolean;
  muted: boolean;
  /** 0-1 */
  volume: number;
  painter: PainterKind;
  quality: Quality;
  /** Firing steps side by side are drawn as one layer. Changes the picture only. */
  joinSteps: boolean;
}

const KEY = 'night-machine-options';
/**
 * A page that is made for one kind of computer says so in its first tag (tools/build.mjs) and starts with that quality,
 * whatever another page has left in the browser. What the player chooses in it is kept apart, so that neither page
 * changes the picture of the other.
 */
const PICTURE_KEY = 'night-machine-picture';
const made = (): Quality | null => {
  const q = typeof document === 'undefined' ? undefined : document.documentElement?.dataset?.quality;
  return QUALITIES.includes(q as Quality) ? (q as Quality) : null;
};
const read = (key: string): Record<string, unknown> => {
  const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}');
  return typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
};

export function loadOptions(): Options {
  const out: Options = { lang: 'ko', calmFlash: false, noShake: false, muted: false, volume: 0.7, painter: 'look', quality: 'high', joinSteps: false };
  const own = made();
  if (own) out.quality = own;
  try {
    const s = read(KEY);
    if (s.lang === 'ko' || s.lang === 'en') out.lang = s.lang;
    if (typeof s.calmFlash === 'boolean') out.calmFlash = s.calmFlash;
    if (typeof s.noShake === 'boolean') out.noShake = s.noShake;
    if (typeof s.muted === 'boolean') out.muted = s.muted;
    if (typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1) out.volume = s.volume;
    const picture = own ? read(PICTURE_KEY) : s;
    if (picture.painter === 'look' || picture.painter === 'plain') out.painter = picture.painter;
    if (QUALITIES.includes(picture.quality as Quality)) out.quality = picture.quality as Quality;
    if (typeof s.joinSteps === 'boolean') out.joinSteps = s.joinSteps;
  } catch {
    // No storage (some browsers refuse it for files): the defaults do.
  }
  return out;
}

export function saveOptions(o: Options): void {
  try {
    if (!made()) return localStorage.setItem(KEY, JSON.stringify(o));
    const { painter, quality } = o;
    localStorage.setItem(PICTURE_KEY, JSON.stringify({ painter, quality }));
    const there = read(KEY);
    localStorage.setItem(KEY, JSON.stringify({ ...o, painter: there.painter, quality: there.quality }));
  } catch {
    // As above.
  }
}
