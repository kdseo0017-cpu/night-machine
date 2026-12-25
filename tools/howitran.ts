/**
 * Why did it stutter? Reads what a record saved in the game says about the computer it was played on:
 *   npm run howitran -- <record.json> [lines=12]
 * Prints the worst stretches of the game in one table, and the likely side of each. Any version's record will do, for
 * nothing is played back.
 */
import { readFileSync } from 'node:fs';
import { report } from './ran/read';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run howitran -- <record.json> [lines]');
  process.exit(2);
}
for (const line of report((JSON.parse(readFileSync(file, 'utf8')) ?? {}) as Parameters<typeof report>[0], Number(process.argv[3] ?? 12))) console.log(line);
