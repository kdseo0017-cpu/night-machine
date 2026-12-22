/** The player's own settings. Kept in the browser when it allows that; never part of a record. */
import type { Lang } from './i18n';
import type { PainterKind, Quality } from './painter';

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

export function loadOptions(): Options {
  const out: Options = { lang: 'ko', calmFlash: false, noShake: false, muted: false, volume: 0.7, painter: 'look', quality: 'high', joinSteps: false };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return out;
    const s = saved as Record<string, unknown>;
    if (s.lang === 'ko' || s.lang === 'en') out.lang = s.lang;
    if (typeof s.calmFlash === 'boolean') out.calmFlash = s.calmFlash;
    if (typeof s.noShake === 'boolean') out.noShake = s.noShake;
    if (typeof s.muted === 'boolean') out.muted = s.muted;
    if (typeof s.volume === 'number' && s.volume >= 0 && s.volume <= 1) out.volume = s.volume;
    if (s.painter === 'look' || s.painter === 'plain') out.painter = s.painter;
    if (s.quality === 'high' || s.quality === 'low') out.quality = s.quality;
    if (typeof s.joinSteps === 'boolean') out.joinSteps = s.joinSteps;
  } catch {
    // No storage (some browsers refuse it for files): the defaults do.
  }
  return out;
}

export function saveOptions(o: Options): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    // As above.
  }
}
