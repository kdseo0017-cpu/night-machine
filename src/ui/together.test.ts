/** How many turrets can fire together, against all the sets that there are. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { standing } from '../sim/battle/outlook';
import { turretDraw } from '../sim/battle/power';
import { setLang } from './i18n';
import { examples, spanWords, together } from './together';

const KINDS = ['mortar', 'turret', 'flame'];
const row = (...counts: number[]) => Object.fromEntries(counts.flatMap((n, i) => Array.from({ length: n }, () => KINDS[i] as string)).map((def, i) => [String(i), standing(def)]));
const uses = (of: readonly { def: string; count: number }[]): number => of.reduce((sum, x) => sum + x.count * turretDraw(battleConfig, x.def).firing, 0);
const size = (of: readonly { count: number }[]): number => of.reduce((sum, x) => sum + x.count, 0);

describe('how many turrets can fire together', () => {
  // The director's base of 2026-12-26, with the numbers that ops gave for it.
  const [output, base] = [500, row(2, 4, 2)];

  it("the director's base: 3 to 5 of 8, and the three examples", () => {
    setLang('en');
    const all = together(battleConfig, output, base);
    expect(all).toEqual({ least: 3, most: 5, all: 8, standby: 90, spare: 410 });
    expect(spanWords(all)).toBe('3–5');
    expect(examples(battleConfig, output, base).map((of) => of.map((x) => `${x.def} ${x.count}`).join(' + '))).toEqual(['mortar 2 + flame 1', 'mortar 1 + turret 2 + flame 1', 'turret 4 + flame 1']);
  });

  it('its two ends are those of all sets to which none could be added, and so are the examples', () => {
    for (const power of [300, 500, 900]) for (const m of [0, 1, 2, 5]) for (const b of [0, 1, 4, 9]) for (const f of [0, 1, 2, 4]) {
      const mounts = row(m, b, f);
      const { least, most, all, spare } = together(battleConfig, power, mounts);
      const counts = [m, b, f];
      const sizes: number[] = [];
      const full = (of: number[]): boolean => {
        const used = uses(of.map((count, i) => ({ def: KINDS[i] as string, count })));
        return used <= spare && KINDS.every((def, i) => of[i] === counts[i] || used + turretDraw(battleConfig, def).firing > spare);
      };
      for (let i = 0; i <= m; i++) for (let j = 0; j <= b; j++) for (let k = 0; k <= f; k++) if (full([i, j, k])) sizes.push(i + j + k);
      expect([power, m, b, f, least, most, all]).toEqual([power, m, b, f, Math.min(...sizes), Math.max(...sizes), m + b + f]);
      const shown = examples(battleConfig, power, mounts);
      expect(shown.length).toBeLessThanOrEqual(3);
      for (const of of shown) expect(full(KINDS.map((def) => of.find((x) => x.def === def)?.count ?? 0))).toBe(true);
      if (shown.length > 1) expect([size(shown[0]!), size(shown.at(-1)!)]).toEqual([least, most]);
      if (least === all) expect(shown).toEqual([]);
    }
  });

  it('one kind alone needs no example, and a wreck counts for nothing', () => {
    expect(examples(battleConfig, output, row(0, 8, 0))).toEqual([]);
    expect(together(battleConfig, output, { ...base, 99: { ...standing('mortar'), wrecked: true } })).toEqual(together(battleConfig, output, base));
  });
});
