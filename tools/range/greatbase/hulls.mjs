/** Puts the outlines of hulls.ts through the game's rule for modules and writes them down for sheet_hulls.py: node tools/range/greatbase/hulls.mjs <file.json> */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const contents = "export { joined } from './legal'; export { HULLS } from './hulls';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { joined, HULLS } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const out = HULLS.map((h) => {
  const problems = joined(h.modules).problems, xs = h.modules.map(([x]) => x), ys = h.modules.map(([, y]) => y);
  const [w, d] = [Math.max(...xs) - Math.min(...xs) + 9, Math.max(...ys) - Math.min(...ys) + 9];
  console.log(`${h.id} ${h.name}: ${h.modules.length} modules, ${w} x ${d} tiles, ${(w / d).toFixed(1)} : 1, modules buildable: ${problems.length === 0 ? 'yes' : `NO ${problems.join('; ')}`}`);
  return { ...h, w, d, x: Math.min(...xs), y: Math.min(...ys), yes: problems.length === 0 };
});
writeFileSync(process.argv[2], JSON.stringify(out));
