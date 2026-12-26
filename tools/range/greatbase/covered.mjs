/** Measures what the guns reach before and after (cover.ts) and writes it down for sheet_cover.py: node tools/range/greatbase/covered.mjs <file.json> [outline of hulls.ts, or a base as plan.mjs writes it: what it is compared with] */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const contents = "export * from './cover'; export { BASES } from './plans'; export { arm } from './arm'; export { DRAWN } from './hulls'; export { planOf } from './build';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { BASES, siteOf, coverOf, times, arm, DRAWN, planOf } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);

const measure = (base) => {
  const site = siteOf(base), { great, small } = coverOf(site, base), { g, away } = site, W = g.d.width;
  const at = (t) => [(t % W) - g.b.deck.x, Math.floor(t / W) - g.b.deck.y];
  const guns = times([...small.turret, ...great.autocannon, ...great.autocannon]), fire = times(small.flame);
  const strength = (t) => (guns.get(t) ?? 0) + Math.min(1, fire.get(t) ?? 0);
  const ring = (a, b, ok) => { const all = [...away].filter(([, d]) => d >= a && d <= b).map(([t]) => t); return Math.round((100 * all.filter(ok).length) / all.length); };
  const report = Object.fromEntries([[1, 2], [3, 6], [7, 12]].map(([a, b]) => [`${a}-${b}`, { guns2: ring(a, b, (t) => (guns.get(t) ?? 0) >= 2), flame: ring(a, b, (t) => fire.has(t)), none: ring(a, b, (t) => strength(t) === 0) }]));
  const kinds = Object.fromEntries(Object.entries(great).map(([k, sets]) => { const n = times(sets); return [k, { reach: ring(1, 12, (t) => n.has(t)), twice: ring(1, 12, (t) => (n.get(t) ?? 0) > 1), rings: [[1, 2], [3, 6], [7, 12]].map(([a, b]) => ring(a, b, (t) => n.has(t))), sets: sets.map((s) => [...s].map(at)) }]; }));
  const plan = planOf(base, 0, true);
  const dots = { rails: base.rails.flatMap((r) => r.guns), rockets: base.rockets, thermite: base.thermite, autocannon: base.autocannon, pulse: base.pulse, prisms: [...base.beam.prisms, ...base.beam.spare ?? []], beam: [base.beam.at], turrets: plan.turrets, flames: base.flames, mortars: base.mortars };
  return { modules: base.modules.map((m) => m.at), doors: base.doors, dots, report, kinds, weak: [...away].filter(([, d]) => d <= 6).map(([t]) => [...at(t), strength(t)]) };
};
const from = process.argv[3] ?? 'l', before = from.endsWith('.json') ? JSON.parse(readFileSync(from, 'utf8')) : { ...arm(DRAWN.find((h) => h.id === from)).base, basic: 9.5 }, out = { before: measure(before), after: measure(BASES[0]) };
for (const [k, m] of Object.entries(out)) {
  console.log(k, `turrets ${m.dots.turrets.length} flames ${m.dots.flames.length} autocannons ${m.dots.autocannon.length}`);
  for (const [r, v] of Object.entries(m.report)) console.log(`  ${r} tiles out: two guns or more ${v.guns2} %, a flame ${v.flame} %, nothing small at all ${v.none} %`);
  console.log(`  ${Object.entries(m.kinds).map(([n, v]) => `${n} ${v.reach} % (twice ${v.twice} %; ${v.rings.join('/')})`).join(', ')}`);
}
writeFileSync(process.argv[2], JSON.stringify(out));
