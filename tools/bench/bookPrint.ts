/** The books of several players of one seed, side by side. */
import { GOODS, type Book, type RaidStory } from './book';
import type { Counts } from './layout';
import { table } from './stats';

export const clock = (hour: number): string => {
  const minutes = Math.floor((hour % 24) * 60 + 1e-6);
  return `d${Math.floor(hour / 24) + 1} ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
const list = (counts: Counts): string => Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(', ') || '-';
const seconds = (s: number): string => (s < 0 ? 'never' : s.toFixed(1));

/** Orders that say how a base is run; the rest of the list is told as a sum. */
const TOLD = ['build.place', 'demolish.order', 'repair.order', 'mount.move', 'dig.mark', 'otter.move', 'otter.do', 'otter.mark', 'otter.activity', 'otter.shift', 'target.set', 'research.choose'];

export function print(books: readonly Book[]): void {
  const last = Math.max(...books.flatMap((b) => b.days.map((d) => d.day)));
  const rows: string[][] = [];
  for (let day = 1; day <= last; day++) {
    for (const [i, book] of books.entries()) {
      const d = book.days.find((x) => x.day === day);
      // A day that has hardly begun when the game ends has nothing to show.
      if (!d || d.modules === 0) continue;
      const orders = Object.values(d.orders).reduce((n, k) => n + k, 0);
      rows.push([i === 0 || rows.at(-1)?.[0] === undefined ? String(day) : '', book.name, ...GOODS.map((g) => String(Math.round(d.goods[g] ?? 0))), list(d.turrets), d.walls.join('/'), `${d.modules}, ${d.tier}`, `${d.idle.toFixed(0)}/${d.shift.toFixed(0)}`, String(orders)]);
    }
  }
  console.log('\nAt the end of each day (idle = hours of otters in the shift with nothing to do, of all; walls = outer tiles of step 1/2/3/open or broken)');
  console.log(table(['day', 'player', ...GOODS, 'turrets', 'walls', 'modules, tier', 'idle', 'orders'], rows, 2));

  const raid = (r: RaidStory): string[] => [
    `${clock(r.hour)} ${r.side}`, list(r.monsters), `${list(r.turrets)} (${r.toward} that side)`, r.walls.join('/'), `${r.wrecks}/${r.dents}`, seconds(r.lever), r.lever < 0 ? '-' : `${Math.round(r.gained * 60)} min`, r.lever < 0 ? '-' : `${r.near}${r.bare > 0 ? `, ${r.bare.toFixed(1)} s in range` : ''}`, seconds(r.contact), r.seconds.toFixed(0),
    r.held ? 'held' : 'LOST', `${r.wallsLost}/${r.turretsLost}/${r.downed}`, r.wrecks + r.wallsLost === 0 ? '-' : r.mended < 0 ? 'never' : `${r.mended.toFixed(1)} h`, list(r.kills), list(r.orders),
  ];
  console.log('\nRaids (seconds from the alarm; work = of all otters together, in game time; nearest = tiles from the hull, and for how long one was in range of a turret without power)');
  console.log(table(['raid', 'player', 'alarm, side', 'monsters', 'turrets', 'walls', 'wrecks/dents before', 'lever', 'work done until then', 'nearest monster then', 'first strike', 'over', '', 'walls/turrets/otters lost', 'wrecks raised after', 'kills', 'orders'],
    Array.from({ length: Math.max(0, ...books.map((b) => b.raids.length)) }, (_, n) => books.flatMap((b) => (b.raids[n] ? [[String(n + 1), b.name, ...raid(b.raids[n])]] : []))).flat(), 15));

  const names = [...new Set(books.flatMap((b) => b.built.filter((x) => x.kind === 'build' || x.kind === 'upgrade').map((x) => x.def)))];
  const times = (b: Book, def: string): string => {
    const hours = b.built.filter((x) => x.def === def && (x.kind === 'build' || x.kind === 'upgrade')).map((x) => clock(x.hour));
    return hours.length === 0 ? '-' : hours.length <= 3 ? hours.join(', ') : `${hours[0]}, ${hours[1]} ... ${hours.at(-1)} (${hours.length})`;
  };
  console.log('\nBuilt, with the hour it was finished (first, second ... last)');
  console.log(table(['', ...books.map((b) => b.name)], names.map((def) => [def, ...books.map((b) => times(b, def))]), 1 + books.length));
  const projects = [...new Set(books.flatMap((b) => b.research.map((r) => r.project)))];
  console.log('\nResearch finished');
  console.log(table(['', ...books.map((b) => b.name)], projects.map((p) => [p, ...books.map((b) => { const r = b.research.find((x) => x.project === p); return r ? clock(r.hour) : '-'; })]), 1 + books.length));

  const spots = (b: Book): string => b.built.filter((x) => ['turret', 'mortar', 'flame', 'autocannon'].includes(x.def) && x.kind !== 'demolish' && x.kind !== 'repair').map((x) => `${x.def}${x.kind === 'move' ? ' moved to' : ''} ${x.x},${x.y} ${clock(x.hour)}`).join('; ') || '-';
  const all = (b: Book, of: (type: string) => boolean): Counts => b.days.reduce<Counts>((out, d) => { for (const [k, n] of Object.entries(d.orders)) if (of(k)) out[k] = (out[k] ?? 0) + n; return out; }, {});
  const work = (b: Book): Counts => b.built.reduce<Counts>((out, x) => { out[x.kind] = (out[x.kind] ?? 0) + 1; return out; }, {});
  console.log('\nThe whole game');
  for (const b of books) {
    console.log(`${b.name}: ${b.end === '' ? 'lives' : b.end} at ${clock(b.endHour)}`);
    console.log(`  made      ${list(b.made)}`);
    console.log(`  used      ${list(b.used)}`);
    console.log(`  jobs done ${list(work(b))}`);
    console.log(`  turrets   ${spots(b)}`);
    console.log(`  orders    ${list(all(b, (k) => TOLD.includes(k)))}; others: ${list(all(b, (k) => !TOLD.includes(k)))}`);
  }
}
