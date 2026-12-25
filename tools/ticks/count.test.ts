import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTS, withCounters } from './count.mjs';

const root = join(import.meta.dirname, '..', '..');

describe('the counters of npm run ticks', () => {
  it('have their places in the sources as they are now: a place that was rewritten needs a new line in count.mjs', () => {
    for (const [name, files] of Object.entries(COUNTS)) {
      for (const file of Object.keys(files)) {
        const path = `${root}/src/sim/${file}`;
        const text = readFileSync(path, 'utf8');
        const missed: string[] = [];
        const out = withCounters(text, path, (n: string) => missed.push(n));
        expect(missed).toEqual([]);
        expect(out.split(`globalThis.counts["${name}"]++;`)).toHaveLength(2);
        expect(out.split('\n')).toHaveLength(text.split('\n').length);
      }
    }
  });
});
