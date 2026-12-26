/**
 * Counts what the rules do, beside the milliseconds: the same on every computer, for the same version and scene. The
 * counters are put into the sources while they are bundled, so nothing of them stands in src/.
 */
import { readFile } from 'node:fs/promises';

/** What is counted: the places where it happens, the first that a version has in each file. */
export const COUNTS = {
  'line of plans made up': { 'battle/turns.ts': [/^function lineUp\(.*\{$/m, /^export function turnsOf\(.*\{$/m] },
  'tiles opened for monsters': { 'battle/field.ts': [/^ *settled\[u\] = version;$/m] },
  'tiles opened for otters': { 'battle/ways.ts': [/^ *for \(const from of queue\) \{$/m], 'pathfinding/pathfinding.ts': [/^ *const node = heapPop\(heap\);$/m] },
  'sight lines tried': { 'battle/sight.ts': [/^function lineClear\(.*\{$/m] },
};

/** The source of a file with its counters in it. `missed` hears of a counter that has no place in this version. */
export function withCounters(text, path, missed = () => {}) {
  let out = text;
  for (const [name, files] of Object.entries(COUNTS)) {
    const places = Object.entries(files).find(([file]) => path.endsWith(`/src/sim/${file}`))?.[1];
    if (!places) continue;
    const place = places.find((p) => p.test(out));
    if (place) out = out.replace(place, (line) => `${line} globalThis.counts[${JSON.stringify(name)}]++;`);
    else missed(name);
  }
  return out;
}

/** For esbuild. */
export const counting = (missed) => ({
  name: 'counting',
  setup: (b) =>
    b.onLoad({ filter: /[\\/]src[\\/]sim[\\/].*\.ts$/ }, async ({ path }) => ({ contents: withCounters(await readFile(path, 'utf8'), path.replaceAll('\\', '/'), missed), loader: 'ts' })),
});
