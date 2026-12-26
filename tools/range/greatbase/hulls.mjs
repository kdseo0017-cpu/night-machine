/** Puts the outlines of hulls.ts through the game's rule for modules and writes them down for sheet_hulls.py: node tools/range/greatbase/hulls.mjs <file.json> [drawn] (drawn = the ones with fewer modules, and whether the ship's guns find places on them, arm.ts) */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const contents = "export { joined } from './legal'; export { arm, LOAD } from './arm'; export { HULLS, DRAWN } from './hulls';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { joined, arm, LOAD, HULLS, DRAWN } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const armed = process.argv[3] === 'drawn';
if (armed) console.log('loadout: beam 1 with 2 prisms,', Object.entries(LOAD).map(([k, n]) => `${k} ${n}`).join(', '));
const out = (armed ? DRAWN : HULLS).map((h) => {
  const problems = joined(h.modules).problems, xs = h.modules.map(([x]) => x), ys = h.modules.map(([, y]) => y);
  const [w, d] = [Math.max(...xs) - Math.min(...xs) + 9, Math.max(...ys) - Math.min(...ys) + 9];
  console.log(`${h.id} ${h.name}: ${h.modules.length} modules, ${w} x ${d} tiles, ${(w / d).toFixed(1)} : 1, modules buildable: ${problems.length === 0 ? 'yes' : `NO ${problems.join('; ')}`}`);
  let guns, fit;
  if (armed) {
    const { base, verdict, gap, wall } = arm(h), low = Math.min(...verdict.fields.map((f) => f.sees));
    fit = { yes: verdict.yes, gap, wall, low, prisms: base.beam.prisms.length, small: verdict.plan.turrets.length };
    guns = { rails: base.rails.flatMap((r) => r.guns), rockets: base.rockets, thermite: base.thermite, autocannon: base.autocannon, pulse: base.pulse, beam: [base.beam.at, ...base.beam.prisms] };
    console.log(`    ${wall} tiles of outer wall; a great gun every ${gap} tiles; the worst field ${Math.round(low * 100)} %; prisms ${fit.prisms}; basic turrets ${fit.small}; loadout legal: ${verdict.yes ? 'yes' : `NO ${verdict.problems.join('; ')}`}`);
  }
  return { ...h, guns, fit, w, d, x: Math.min(...xs), y: Math.min(...ys), yes: problems.length === 0 };
});
writeFileSync(process.argv[2], JSON.stringify(out));
