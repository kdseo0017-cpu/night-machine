/**
 * Searches the places of the guns on the plan of the battleship (search.ts), all kinds together: node tools/range/greatbase/guns.mjs [--seed=1] [--steps=60000] [--fix=rail,autocannon (kinds that stay as plans.ts has them)] [--counts=turret:14,flame:9,...]
 * Arc guns stand on an inner wall of the plan, and nothing is put where furniture, doors or fields are. Prints the places, in the tiles of plans.ts.
 */
import { build } from 'esbuild';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const contents = "export { search } from './search'; export { BASES } from './plans'; export { greatGuns, planOf } from './build'; export { battleConfig } from '../../../src/config';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { BASES, search, greatGuns, planOf, battleConfig } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const flag = (name, fallback) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? `--${name}=${fallback}`).slice(name.length + 3);
const base = BASES[0], none = { rockets: [], thermite: [], autocannon: [], pulse: [], rails: [], mortars: [], flames: [], turrets: [] };
const hull = { ...base, ...none, draft: { heavy: [], walls: [], doors: [], things: [], crops: [], rigs: base.draft.rigs, stock: [], names: [] } };
const OX = 18, OY = -8, fix = flag('fix', 'rail,autocannon').split(',');
const counts = { rail: 3, autocannon: 5, rockets: 4, thermite: 6, turret: 14, flame: 9, mortar: 4, pulse: 6 };
for (const part of flag('counts', '').split(',').filter(Boolean)) { const [k, n] = part.split(':'); counts[k] = +n; }
const NAME = { rail: 'rail', autocannon: 'autocannon', rockets: 'rockets', thermite: 'thermite' };
const fixed = Object.fromEntries(Object.entries(NAME).filter(([k]) => fix.includes(k)).map(([k, id]) => [k, greatGuns(base).filter((g) => g.id === id).map((g) => [g.x, g.y, g.w, g.h])]));
// The plan without its guns: which tiles are walls inside, and what must stay free.
const bare = planOf({ ...base, ...none }, 0, true), key = (x, y) => `${x},${y}`, walls = new Set(bare.built.filter((b) => !/door/i.test(b.def)).map((b) => key(b.x, b.y)));
const busy = [...base.doors, ...base.beam.prisms, ...base.beam.spare, ...base.draft.rigs].map(([x, y]) => [Math.floor(x), Math.floor(y)]);
for (const b of bare.built) if (/door/i.test(b.def)) { busy.push([b.x, b.y]); for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (!walls.has(key(b.x + dx, b.y + dy))) busy.push([b.x + dx, b.y + dy]); }
for (const o of bare.room) { const { w, h } = battleConfig.battle.objects[o.def]; for (let i = 0; i < w * h; i++) busy.push([o.x + (o.turned ? Math.floor(i / w) : i % w), o.y + (o.turned ? i % w : Math.floor(i / w))]); }
for (const c of bare.crops) busy.push([c.x, c.y]);
const onWall = (x, y, w, h) => Array.from({ length: w * h }, (_, i) => key(x + (i % w), y + Math.floor(i / w))).filter((k) => walls.has(k)).length >= Math.min(2, w * h);
const r = search(hull, counts, { steps: +flag('steps', 60000), seed: +flag('seed', 1), fixed, busy, only: { rockets: onWall, thermite: onWall, mortar: onWall } });
const by = {};
for (const g of r.guns) (by[g.name] ??= []).push([g.x + OX, g.y + OY, ...(g.w * g.h === 6 ? [g.w, g.h] : []), g.sees]);
console.log(`score ${r.score.toFixed(0)}`);
const worth = {};
for (const g of r.guns) (worth[g.name] ??= []).push(Math.round(g.worth));
for (const [k, v] of Object.entries(by)) console.log(`  ${k.padEnd(10)} ${v.map((g) => `[${g.slice(0, -1).join(', ')}]`).join(', ')}`);
console.log(`what is lost without this one: ${Object.entries(worth).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ')}`);
