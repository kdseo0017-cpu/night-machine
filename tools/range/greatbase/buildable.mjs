/** Asks the rules of the game whether a player could build the shapes of plans.ts, and draws their plans: node tools/range/greatbase/buildable.mjs [id ...] [--plan] [--order = the modules in an order in which they can be joined] */
import { build } from 'esbuild';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const contents = "export { joined, legal } from './legal'; export { BASES } from './plans'; export { greatGuns } from './build'; export { battleConfig } from '../../../src/config';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: here, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { joined, legal, BASES, greatGuns, battleConfig } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const GUNS = { rockets: 'R', thermite: 'E', autocannon: 'A', rail: 'L', pulse: 'P', prism: '*', light: 'B' };

/** # concrete, % a lower step, + door, T M F turrets, " crops, small letters furniture. */
function drawn(base, plan) {
  const at = new Map(), put = (x, y, c) => at.set(`${x},${y}`, c);
  for (const { at: [x, y] } of base.modules) for (let i = 0; i < 81; i++) put(x + (i % 9), y + Math.floor(i / 9), '.');
  for (const { x, y, def } of plan.built) put(x, y, /door/i.test(def) ? '+' : def === 'concreteWall' ? '#' : '%');
  for (const { def, x, y, turned } of plan.room) {
    const { w, h } = battleConfig.battle.objects[def];
    for (let i = 0; i < w * h; i++) put(x + (turned ? Math.floor(i / w) : i % w), y + (turned ? i % w : Math.floor(i / w)), def === 'heart' ? 'H' : def[0]);
  }
  for (const [x, y] of plan.steps) put(x, y, '_');
  for (const { x, y } of plan.crops) put(x, y, '"');
  for (const kind of ['turrets', 'mortars', 'flames']) for (const [x, y] of plan[kind]) put(x, y, kind[0].toUpperCase());
  for (const g of greatGuns(base)) for (let i = 0; i < g.w * g.h; i++) put(g.x + (i % g.w), g.y + Math.floor(i / g.w), GUNS[g.id]);
  const all = [...at.keys()].map((k) => k.split(',').map(Number)), xs = all.map(([x]) => x), ys = all.map(([, y]) => y), x0 = Math.min(...xs);
  const rows = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) rows.push(`${String(y).padStart(5)} ${Array.from({ length: Math.max(...xs) - x0 + 1 }, (_, i) => at.get(`${x0 + i},${y}`) ?? ' ').join('')}`);
  return `      from x = ${x0}\n${rows.join('\n')}`;
}

for (const base of BASES) if (ids.length === 0 || ids.includes(base.id)) {
  const { yes, problems, fields, left, plan } = legal(base);
  console.log(`${base.id} ${base.name}: buildable: ${yes ? 'yes' : 'NO'}`);
  for (const p of problems) console.log(`    ${p}`);
  console.log(`    sees of the ground before it: ${fields.map((f) => `${f.id} ${f.x},${f.y} ${Math.round(f.sees * 100)} %`).join(', ')}`);
  if (left.length > 0) console.log(`    no place for: ${left.join(', ')}`);
  if (process.argv.includes('--plan')) console.log(drawn(base, plan));
  if (process.argv.includes('--order')) {
    const { order } = joined(base.modules.map((m) => m.at)), named = (x, y) => base.draft?.names.filter(([, nx, ny]) => nx + 0.5 >= x && nx + 0.5 < x + 9 && ny + 0.5 >= y && ny + 0.5 < y + 9).map(([n]) => n).join(', ');
    order.forEach(([x, y], i) => console.log(`    ${i + 1}. module at ${x},${y}  ${named(x, y) || base.modules.find((m) => m.at[0] === x && m.at[1] === y)?.room}`));
  }
  if (!yes) process.exitCode = 1;
}
