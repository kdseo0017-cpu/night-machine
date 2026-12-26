/** What the scenes of today need to be played by the rules of an older version (tools/look.mjs, tools/ticks.mjs). */
import { cpSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Lends the older version at this place these folders of tools/. */
export function lend(root, at, ...folders) {
  for (const folder of folders) cpSync(join(root, 'tools', folder), join(at, 'tools', folder), { recursive: true });
  // Before save version 46 turrets had no stores: there is nothing to fill.
  const rounds = join(at, 'src', 'sim', 'battle', 'rounds.ts');
  if (!existsSync(rounds)) writeFileSync(rounds, 'export function fillStores(..._: unknown[]): void {}\n');
}
