/** Shares with their ranges, and plain tables. */

/** 90% of all cases lie within this many standard errors. */
export const Z90 = 1.645;

export const mean = (xs: readonly number[]): number => (xs.length === 0 ? 0 : xs.reduce((a, x) => a + x, 0) / xs.length);

/** Where the true share lies with 90% certainty when `hits` of `n` came out (Wilson). */
export function range90(hits: number, n: number): [number, number] {
  if (n === 0) return [0, 1];
  const p = hits / n;
  const middle = p + (Z90 * Z90) / (2 * n);
  const wide = Z90 * Math.sqrt((p * (1 - p)) / n + (Z90 * Z90) / (4 * n * n));
  const all = 1 + (Z90 * Z90) / n;
  return [Math.max(0, (middle - wide) / all), Math.min(1, (middle + wide) / all)];
}

/** Can two shares be told apart with 90% certainty? */
export function apart(a: number, n: number, b: number, m: number): boolean {
  const all = (a + b) / (n + m);
  const error = Math.sqrt(all * (1 - all) * (1 / n + 1 / m));
  return error > 0 && Math.abs(a / n - b / m) > Z90 * error;
}

/** Points of 100 by which two shares in the middle have to differ to be told apart with `n` seeds each. */
export const leastStep = (n: number): number => 100 * Z90 * Math.sqrt(0.5 / n);

/** Columns as wide as their widest cell; the first ones to the left, numbers to the right. */
export function table(head: readonly string[], rows: readonly (readonly string[])[], left = 1): string {
  const wide = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  const line = (cells: readonly string[]): string => cells.map((c, i) => (i < left ? c.padEnd(wide[i] ?? 0) : c.padStart(wide[i] ?? 0))).join('  ').trimEnd();
  return [line(head), wide.map((w) => '-'.repeat(w)).join('  '), ...rows.map(line)].join('\n');
}
