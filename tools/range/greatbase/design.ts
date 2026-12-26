/** Arms a hull as a player would who knows the guns (place.ts), and says how well it is defended. The numbers of guns are a thought for the picture, no balance. */
import { coverOf, siteOf, times, type Ground, type Site } from './cover';
import { atWall, close, depth, facing, inside, rim, spread, turned, type Slot } from './place';
import type { Base } from './plans';

export interface Wish { flames: number; turrets: number; pulse: number; pair: boolean; twice?: number; least?: number; wall?: number; /** One thermite gun stands in the bow module, and no launcher. */ bow?: boolean; /** Tiles from open ground at least, launchers and thermite guns. */ deep?: readonly [number, number] }
/** Rings of ground, in tiles from the wall. */
export const RINGS = [[1, 2], [3, 6], [7, 12]] as const;
const S = (s: Slot): { x: number; y: number; angle: number } => ({ x: s.x, y: s.y, angle: s.angle });

export function design(bare: Base, wish: Wish): Base {
  const site = siteOf(bare), { away, g } = site, W = g.d.width, far = (t: number): number => away.get(t) ?? 99;
  const east = Math.max(...bare.modules.map((m) => m.at[0])), bow = bare.modules.find((m) => m.at[0] === east)!.at, aboard = (s: Slot): boolean => wish.pair || s.y < 0 || s.x > 9;
  const stands: Slot[] = [], add = (list: Slot[]): Slot[] => { stands.push(...list); return list; };
  // Two railguns side by side at the bow, the third aft on the upper side.
  const rail = atWall(site, bare, 'rail'), twins = add(rail.filter((s) => s.angle === 0 && s.x === east + 8 && (s.y === bow[1] + 3 || s.y === bow[1] + 6)));
  const aft = add(spread(rail.filter((s) => s.x < 18 && s.y < 0 && Math.abs(s.angle) > 1 && s.angle !== Math.PI / 2), 1, stands, (t) => (away.has(t) ? 1 : 0.35)));
  // What fires in an arc: most of all the ground right at the wall.
  const arc = (t: number): number => (far(t) <= 2 ? wish.wall ?? 3 : far(t) <= 6 ? 2 : far(t) <= 12 ? 1 : 0);
  const { twice = 0.5, least = 2, deep = [0, 0] } = wish, pods = inside(site, bare, 'rockets', least).filter((s) => aboard(s) && depth(site, s) >= deep[0]! && !(wish.bow && s.x > east));
  const rockets = add(turned(site, pods, spread(pods, 4, stands, arc, twice), stands, () => 1));
  const pots = inside(site, bare, 'thermite', least).filter((s) => aboard(s) && depth(site, s) >= deep[1]!), first = wish.bow ? add(spread(pots.filter((s) => s.x > east), 1, stands, arc)) : [];
  // The others share what the one at the bow leaves.
  const left = (t: number): number => (first.some((s) => s.reach.has(t)) ? 0 : arc(t));
  const thermite = [...first, ...add(spread(pots, 6 - first.length, stands, left, twice))];
  const mortars = add(spread(inside(site, bare, 'mortar'), 4, stands, arc));
  const line = (t: number): number => (far(t) <= 6 ? 1 : away.has(t) ? 0.25 : 0);
  const autocannon = add(spread(atWall(site, bare, 'autocannon'), 4, stands, line));
  // A notch: ground with the hull on two sides within three tiles. There, and before the doors, monsters stand thickest and the fewest guns see them.
  const deck = (t: number): boolean => g.d.deck[t] === 1, some = (t: number, step: number): boolean => [1, 2, 3].some((k) => deck(t + step * k));
  const notch = (t: number): boolean => (some(t, 1) || some(t, -1)) && (some(t, W) || some(t, -W));
  const doors = bare.doors.map(([x, y]) => site.tile(x, y)), door = (t: number): boolean => doors.some((q) => Math.hypot((q % W) - (t % W), Math.floor(q / W) - Math.floor(t / W)) < 3.5);
  const armed: Base = { ...bare, rails: [{ of: bow, guns: twins.map(S) }, { of: bare.modules.find((m) => aft[0]!.x > m.at[0] && aft[0]!.x < m.at[0] + 9 && aft[0]!.y > m.at[1] && aft[0]!.y < m.at[1] + 9)!.at, guns: aft.map(S) }], rockets: rockets.map((s) => ({ ...S(s), angle: s.angle })), thermite: thermite.map((s) => ({ ...S(s), angle: facing(site, s, () => 1) })), autocannon: autocannon.map(S) };
  const pulse = add(spread(atWall(site, armed, 'pulse'), wish.pulse, stands, (t) => (far(t) <= 8 ? (notch(t) ? 2 : 1) : 0), 0.5, 0.035));
  const spots = rim({ ...armed, pulse }), have = new Map<number, number>();
  for (const s of autocannon) for (const t of s.reach) have.set(t, (have.get(t) ?? 0) + 2);
  const flames = close(site, 'flame', spots, new Map(), (t) => (far(t) <= 4 ? 1 : 0) * (notch(t) || door(t) ? 2 : 1), wish.flames, 12, 3);
  const turrets = close(site, 'turret', spots, have, (t) => (far(t) <= 6 ? 2 : 0), wish.turrets, 5, 2.5, flames);
  return { ...armed, pulse: pulse.map(S), flames, turrets, mortars: mortars.map((m): [number, number] => [Math.floor(m.x), Math.floor(m.y)]) };
}
export interface Told { reach: number[]; twice: number[] }
/** Share of each ring that a kind reaches, and that two of it reach. */
export function told(site: Site, sets: readonly Ground[]): Told {
  const n = times(sets), share = (a: number, b: number, k: number): number => { let [all, hit] = [0, 0]; for (const [t, r] of site.away) if (r >= a && r <= b) { all++; if ((n.get(t) ?? 0) >= k) hit++; } return Math.round((1000 * hit) / all) / 10; };
  const rings = [...RINGS, [1, 12] as const];
  return { reach: rings.map(([a, b]) => share(a, b, 1)), twice: rings.map(([a, b]) => share(a, b, 2)) };
}
export function judge(base: Base): Record<string, Told> {
  const site = siteOf(base), { great, small } = coverOf(site, base);
  return { ...Object.fromEntries(Object.entries(great).map(([k, sets]) => [k, told(site, sets)])), straight: told(site, [...small.turret, ...great.autocannon, ...great.autocannon]), flame: told(site, small.flame), mortar: told(site, small.mortar) };
}
