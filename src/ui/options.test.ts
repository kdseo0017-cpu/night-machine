import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadOptions, saveOptions } from './options';

/** A browser's storage, and a page whose first tag names a quality or none. */
const page = (kept: Map<string, string>, quality?: string): void => {
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  vi.stubGlobal('document', { documentElement: { dataset: quality ? { quality } : {} } });
};

describe('the settings of two pages in one browser', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('the page for weak computers starts light, whatever another page has left, and takes the rest from it', () => {
    const kept = new Map<string, string>();
    page(kept);
    saveOptions({ ...loadOptions(), painter: 'plain', quality: 'high', calmFlash: true, lang: 'en' });
    page(kept, 'light');
    expect(loadOptions()).toMatchObject({ painter: 'look', quality: 'light', calmFlash: true, lang: 'en' });
  });

  it('each page keeps its own choice of picture', () => {
    const kept = new Map<string, string>();
    page(kept);
    saveOptions({ ...loadOptions(), quality: 'low' });
    page(kept, 'light');
    saveOptions({ ...loadOptions(), painter: 'plain', noShake: true });
    expect(loadOptions()).toMatchObject({ painter: 'plain', quality: 'light', noShake: true });
    page(kept);
    expect(loadOptions()).toMatchObject({ painter: 'look', quality: 'low', noShake: true });
  });

  it('keeps music and effects apart, and takes over what was kept before there was music', () => {
    const kept = new Map([['night-machine-options', '{"volume":0.3,"muted":true,"music":7}']]);
    page(kept);
    const { music, effects } = loadOptions();
    expect(loadOptions()).toMatchObject({ volume: 0.3, muted: true });
    for (const v of [music, effects]) expect(v > 0 && v <= 1).toBe(true);
    saveOptions({ ...loadOptions(), music: 0, effects: 0.4 });
    expect(loadOptions()).toMatchObject({ volume: 0.3, music: 0, effects: 0.4 });
  });

  it('starts without a storage and with a damaged one', () => {
    page(new Map([['night-machine-options', '{']]), 'light');
    expect(loadOptions().quality).toBe('light');
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('refused'); } });
    expect(loadOptions().quality).toBe('light');
  });
});
