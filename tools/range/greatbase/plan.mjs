/** Works out where the guns of the battleship stand (place.ts) and prints them for plans.ts: node tools/range/greatbase/plan.mjs [bow] (bow = both railguns at the bow) */
import { build } from 'esbuild';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const contents = "export * from './cover'; export * from './place'; export { BASES } from './plans'; export { legal } from './legal';";
const { outputFiles } = await build({ stdin: { contents, resolveDir: dirname(fileURLToPath(import.meta.url)), loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
const { BASES, REACH, siteOf, slots, spread, rim, close, smallReach } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const base = { ...BASES[0], rockets: [], thermite: [], autocannon: [], pulse: [], rails: [], mortars: [], flames: [], basic: 99 };
const site = siteOf(base), bow = process.argv.includes('bow'), east = Math.max(...base.modules.map((m) => m.at[0])) + 8;
const total = (sets) => { const m = new Map(); for (const s of sets) for (const t of s.reach) m.set(t, (m.get(t) ?? 0) + 1); const ring = [...site.away.keys()]; const f = (k) => Math.round((100 * ring.filter((t) => (m.get(t) ?? 0) >= k).length) / ring.length); return `reaches ${f(1)} % of the 12 tiles round the ship, twice ${f(2)} %`; };
const say = (name, list) => console.log(`${name}: ${list.map((s) => `[${s.x}, ${s.y}, ${({ '-90': 'N', 90: 'S', 0: 'E', 180: 'W' })[Math.round((s.angle * 180) / Math.PI)]}]`).join(' ')}  ${total(list)}`);
const near = (t) => (site.away.has(t) ? 1 : 0.35);
// The generator and the stern are torn off later: `pair` = no great gun on them.
const aboard = (s) => !(s.y >= 0 && s.x <= 9) || !process.argv.includes('pair');
const stands = [];
const { away } = site, W = site.g.d.width, near6 = (t) => ((away.get(t) ?? 99) <= 6 ? 1 : away.has(t) ? 0.25 : 0);
const got = {}, num = (n, d) => +(process.argv.find((a) => a.startsWith(`${n}=`)) ?? `=${d}`).split('=')[1];
for (const [kind, n, must, weigh] of [['rail', 2, (s, i) => (bow || i === 0 ? s.angle === 0 && s.x === east : aboard(s))], ['rockets', 4, aboard], ['thermite', 6, aboard], ['pulse', 2, aboard], ['autocannon', 4, (s) => true, near6]]) {
  got[kind] = spread(slots(site, base, kind), n, stands, weigh ?? near, 0.7, must);
  stands.push(...got[kind]);
  say(kind, got[kind]);
}
const armed = { ...base, rockets: got.rockets, thermite: got.thermite, autocannon: got.autocannon, pulse: got.pulse, rails: [{ guns: got.rail }] };
const spots = rim(armed), key = ([x, y]) => `${x},${y}`;
// A notch: ground with the hull on two sides within three tiles. There, and before the doors, monsters stand thickest and the fewest guns see them.
const deck = (t) => site.g.d.deck[t] === 1, some = (t, step) => [1, 2, 3].some((k) => deck(t + step * k));
const doors = base.doors.map(([x, y]) => site.tile(x, y)), door = (t) => doors.some((q) => Math.hypot((q % W) - (t % W), Math.floor(q / W) - Math.floor(t / W)) < 3.5);
const notch = (t) => (some(t, 1) || some(t, -1)) && (some(t, W) || some(t, -W));
const line = new Map(); for (const s of got.autocannon) for (const t of s.reach) line.set(t, (line.get(t) ?? 0) + 2);
const flames = close(site, 'flame', spots, new Map(), (t) => ((away.get(t) ?? 99) <= 4 ? 1 : 0) * (notch(t) || door(t) ? 2 : 1), num('flames', 9), 12, 3);
const turrets = close(site, 'turret', spots.filter((p) => !flames.some((q) => key(q) === key(p))), line, (t) => ((away.get(t) ?? 99) <= 6 ? 2 : 0), num('turrets', 16), 8, 2.5, flames);
const share = (list, def, k, far, plus) => { const m = new Map(plus); for (const [x, y] of list) for (const t of smallReach(site, def, x, y)) m.set(t, (m.get(t) ?? 0) + 1); const ring = [...away].filter(([, a]) => a <= far).map(([t]) => t); return Math.round((100 * ring.filter((t) => (m.get(t) ?? 0) >= k).length) / ring.length); };
console.log(`flames ${flames.length}: ${JSON.stringify(flames)}  at least one within 4 tiles of the wall ${share(flames, 'flame', 1, 4)} %`);
console.log(`turrets ${turrets.length}: ${JSON.stringify(turrets)}  fire of 2 within 6 tiles ${share(turrets, 'turret', 2, 6, line)} %, of 3 ${share(turrets, 'turret', 3, 6, line)} %`);

// The prisms: from the gun straight to either of them, or over the first to the second; every wall may carry one.
const [gx, gy] = base.beam.at, walls = [];
for (const k of Object.keys(site.g.map.base)) { const d = site.g.map.base[k]; if (/door/i.test(d.def)) continue; const x = (+k % W) - site.g.b.deck.x, y = Math.floor(+k / W) - site.g.b.deck.y; if (!stands.some((s) => s.tiles.has(`${x},${y}`))) walls.push([x + 0.5, y + 0.5]); }
const ring = [...away.keys()].map((t) => [(t % W) - site.g.b.deck.x + 0.5, Math.floor(t / W) - site.g.b.deck.y + 0.5]);
let best = [], most = 0;
const sees = (p) => ring.map(([x, y]) => Math.hypot(x - p[0], y - p[1]) <= REACH.prism.far && Math.hypot(x - p[0], y - p[1]) >= REACH.prism.near), all = walls.filter((p) => Math.hypot(p[0] - gx, p[1] - gy) <= 18).map((p) => ({ p, s: sees(p) }));
for (const a of all) for (const b of all) { let n = 0; for (let i = 0; i < ring.length; i++) if (a.s[i] || b.s[i]) n++; n -= Math.abs(a.p[1] - gy) * 2 + Math.abs(b.p[1] - gy) * 2; if (n > most && a.p[0] > b.p[0]) [most, best] = [n, [a.p, b.p]]; }
const seen = best.map(sees), both = ring.filter((_, i) => seen.some((s) => s[i])).length;
console.log(`prisms: ${JSON.stringify(best)}  reach ${Math.round((100 * both) / ring.length)} % of the 12 tiles`);
