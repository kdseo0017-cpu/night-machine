/** Walks and cover of the battleship beside the plan before it: node tools/range/greatbase/measure.mjs [file.json] */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const contents = "export * from './measure'; export { BASES } from './plans'; export { legal } from './legal'; export { greatGuns, planOf } from './build'; export { coverOf, siteOf } from './cover'; export { battleConfig } from '../../../src/config';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { BASES, walks, hold, legal, greatGuns, coverOf, siteOf, battleConfig } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const [now, was] = ['battleship', 'battleship-2'].map((id) => BASES.find((b) => b.id === id)), out = {};
for (const [k, base] of [['before', was], ['after', now]]) {
  const { yes, problems, plan, left } = legal(base), { chains, stuck, ways } = walks(base), site = siteOf(base), { great, small } = coverOf(site, base), W = site.g.d.width;
  const rings = (sets, a, b) => { const all = [...site.away].filter(([, d]) => d >= a && d <= b); return Math.round((100 * all.filter(([t]) => sets.some((s) => s.has(t))).length) / all.length); };
  const cover = Object.fromEntries(Object.entries({ ...great, ...small }).filter(([, s]) => s.length > 0).map(([n, s]) => [n, [[1, 2], [3, 6], [7, 12]].map(([a, b]) => rings(s, a, b))]));
  const at = (t) => [(t % W) - site.g.b.deck.x, Math.floor(t / W) - site.g.b.deck.y];
  out[k] = { yes, problems, left, chains, stuck, ways, hold: hold(base), cover, modules: base.modules, guns: greatGuns(base), draft: base.draft ?? null, plan: { ...plan, stock: [...plan.stock] }, doors: base.doors, sizes: Object.fromEntries(Object.entries(battleConfig.battle.objects).map(([n, o]) => [n, [o.w, o.h]])), reach: Object.fromEntries(Object.entries({ ...great, ...small }).map(([n, s]) => [n, s.map((q) => [...q].map(at))])) };
}
const { before, after } = out; console.log(`doors without a clear way between them: before ${out.before.stuck.length}, after ${out.after.stuck.length} ${out.after.stuck.map((s) => s.replace(/(-?\\d+),(-?\\d+)/g, (_, x, y) => `${+x + 18},${+y - 8}`)).join('; ')}`);
const n = (v) => v.toFixed(1).padStart(6);
console.log(`buildable: before ${before.yes}, after ${after.yes} ${after.problems.join('; ')} ${after.left.length ? `no place for ${after.left.join(', ')}` : ''}`);
for (const [i, c] of after.chains.entries()) console.log(`${c.id.padEnd(12)} ${n(before.chains[i].sum)} -> ${n(c.sum)}   ${c.parts.map((p, j) => `${p.what} ${before.chains[i].parts[j].tiles.toFixed(1)} -> ${p.tiles.toFixed(1)}`).join('; ')}`);
for (const k of Object.keys(after.cover)) console.log(`${k.padEnd(12)} ${(before.cover[k] ?? []).join('/')} -> ${after.cover[k].join('/')}`);
for (const [i, q] of after.hold.entries()) { const p = before.hold[i], f = (x) => `two ${Math.round(x.two * 100)} area ${Math.round(x.area * 100)} kinds ${x.kinds.toFixed(1)} one lost ${Math.round(x.without * 100)}`; console.log(`${q.quarter.padEnd(3)} ${f(p)}  ->  ${f(q)}`); }
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out));
