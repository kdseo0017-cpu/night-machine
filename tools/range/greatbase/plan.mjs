/**
 * Arms the battleship (design.ts) and, if asked, tries hulls a little beside it. Prints what comes out; the chosen one is written into plans.ts by hand.
 *   node tools/range/greatbase/plan.mjs [--tops=-9,-16,-17,-11,-7,-6] [--counts=2,3,3,2,1,1] [--stern=0] [--flames=10] [--turrets=16] [--pulse=6] [--bow (one thermite gun in the bow, no launcher)] [--deep=4,2 (launchers, thermite guns: tiles from open ground at least)] [--pair (great guns on the stern pair too)] [--out=file.json]
 */
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const contents = "export * from './design'; export { BASES } from './plans'; export { drawn } from './hulls'; export { legal } from './legal';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { BASES, design, judge, legal, drawn } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3), list = (name, fallback) => flag(name, fallback).split(',').map(Number);
const counts = list('counts', '2,3,3,2,1,1'), tops = list('tops', '-9,-16,-17,-11,-7,-6'), ship = BASES[0];
const rooms = new Map(ship.modules.map((m, i) => [i, m])), { modules } = drawn('x', '', [1, ...counts], [+flag('stern', 0), ...tops]);
// The rooms go along with their places: the same column, the same row in it.
const row = (all, [x, y]) => `${x} ${all.filter(([a, b]) => a === x && b < y).length}`, was = [...rooms.values()].map((m) => [row(ship.modules.map((q) => q.at), m.at), m]);
const moved = modules.map((at) => ({ ...(was.find(([k]) => k === row(modules, at))?.[1] ?? { room: 'cargo' }), at }));
const heavy = moved.find((m) => m.room === 'beam').at, bottom = (x) => { const c = moved.filter((m) => x >= m.at[0] && x < m.at[0] + 9).map((m) => m.at[1]); return Math.max(...c) + 8; };
const bare = { ...ship, modules: moved, doors: [[4, 8], [15, bottom(15)]], beam: { ...ship.beam, at: [heavy[0] + 4.5, heavy[1] + 4.5], prisms: [], spare: [] }, solid: [], rockets: [], thermite: [], autocannon: [], pulse: [], rails: [], mortars: [], flames: [], turrets: [] };
const armed = design(bare, { flames: +flag('flames', 10), turrets: +flag('turrets', 16), pulse: +flag('pulse', 6), pair: process.argv.includes('--pair'), twice: +flag('twice', 0.2), least: +flag('least', 0), wall: +flag('wall', 8), deep: list('deep', '4,2'), bow: process.argv.includes('--bow') });
const verdict = legal(armed), j = judge(armed), mean = (t, w = [3, 2, 1]) => (w[0] * t[0] + w[1] * t[1] + w[2] * t[2]) / (w[0] + w[1] + w[2]);
// One number to compare hulls by: the great guns that fire in an arc, the straight ones doubled up, the flames at the wall.
const score = (mean(j.rockets.reach) + mean(j.thermite.reach) + mean(j.straight.twice, [3, 2, 0]) + mean(j.flame.reach, [3, 1, 0]) + mean(j.pulse.reach, [1, 1, 0]) + j.rail.reach[3]) / 6;
console.log(`tops ${tops} counts ${counts}: ${score.toFixed(1)}  ${Object.entries(j).map(([k, v]) => `${k} ${v.reach.map(Math.round).join('/')} (2: ${v.twice.map(Math.round).join('/')})`).join('  ')}  flames ${armed.flames.length} turrets ${armed.turrets.length} pulse ${armed.pulse.length}  ${verdict.yes ? 'legal' : `NOT: ${verdict.problems.join('; ')}`}`);
if (flag('out', '')) writeFileSync(flag('out', ''), JSON.stringify(armed));
