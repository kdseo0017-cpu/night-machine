/**
 * What each gun of a base reaches of the ground around it, by the game's own lines of sight, and where a gun would add most.
 * Turret, flame and mortar: range and dead zone of the config. The great guns have no numbers in the game yet: REACH is a
 * thought for these maps alone, taken from how far their pictures on the range throw, and no rule.
 */
import { battleConfig } from '../../../src/config';
import type { Board } from '../../../src/sim/battle/battle';
import { coverage } from '../../../src/sim/battle/placement';
import { seesTile } from '../../../src/sim/battle/sight';
import { greatGuns, SIZE, type Great } from './build';
import type { Base } from './plans';
import { legal, overWalls } from './legal';

export const REACH = {
  rail: { near: 0, far: 24, straight: true }, rockets: { near: 5, far: 15, straight: false }, thermite: { near: 4, far: 12, straight: false },
  autocannon: { near: 0, far: 15, straight: true }, pulse: { near: 0, far: 16, straight: true }, prism: { near: 3, far: 30, straight: false },
  mortar: { near: battleConfig.battle.weapons.mortar!.minRange, far: battleConfig.battle.weapons.mortar!.range, straight: false },
} as const;
export type Kind = keyof typeof REACH;
export type Small = 'turret' | 'flame' | 'mortar';
/** Tiles of ground from the corner of the generator's module, as `x,y`. */
export type Ground = ReadonlySet<number>;

export interface Site {
  g: Board;
  tile(x: number, y: number): number;
  /** Tiles from the hull, for every tile of ground up to RING. */
  away: Map<number, number>;
}
const RING = 12;

export function siteOf(base: Base): Site {
  let g: Board | null = null;
  const verdict = legal(base, 0, true, (world) => { g = world; });
  if (!g) throw new Error(verdict.problems.join('; '));
  const world: Board = g, { d, b } = world, away = new Map<number, number>();
  for (let t = 0; t < d.ground.length; t++) if (d.ground[t] === 1) {
    const [x, y] = [(t % d.width) - b.deck.x, Math.floor(t / d.width) - b.deck.y];
    const far = Math.min(...base.modules.map(({ at: [mx, my] }) => Math.max(mx - x, x - mx - SIZE + 1, my - y, y - my - SIZE + 1)));
    if (far >= 1 && far <= RING) away.set(t, far);
  }
  return { g: world, tile: (x, y) => (b.deck.y + y) * d.width + b.deck.x + x, away };
}

export function smallReach({ g, tile, away }: Site, def: Small, x: number, y: number): Ground {
  return new Set(coverage(g, def, tile(x, y)).filter((t) => away.has(t)));
}

export function greatReach({ g, tile }: Site, gun: Pick<Great, 'x' | 'y' | 'w' | 'h' | 'cx' | 'cy'>, kind: Kind): Ground {
  const { near, far, straight } = REACH[kind], { d, b } = g, out = new Set<number>();
  const block = Array.from({ length: gun.w * gun.h }, (_, i) => tile(gun.x + (i % gun.w), gun.y + Math.floor(i / gun.w)));
  const blocks = overWalls(g, block), [mx, my] = [b.deck.x + gun.cx - 0.5, b.deck.y + gun.cy - 0.5];
  const own = [Math.floor(mx), Math.ceil(mx)].flatMap((ex) => [Math.floor(my), Math.ceil(my)].map((ey) => [ex, ey] as const));
  for (let ty = Math.floor(my - far); ty <= my + far; ty++) for (let tx = Math.floor(mx - far); tx <= mx + far; tx++) {
    const r = Math.hypot(tx - mx, ty - my), t = ty * d.width + tx;
    if (r > far || r < near || d.ground[t] !== 1) continue;
    if (!straight || own.some(([ex, ey]) => seesTile(blocks, ex, ey, tx, ty))) out.add(t);
  }
  return out;
}

export interface Cover { great: Record<Kind, Ground[]>; small: Record<Small, Ground[]> }
export function coverOf(site: Site, base: Base): Cover {
  const great = Object.fromEntries((Object.keys(REACH) as Kind[]).map((k) => [k, greatGuns(base).filter((x) => x.id === k).map((x) => greatReach(site, x, k))])) as unknown as Cover['great'];
  const { b, d } = site.g, on = (def: Small): Ground[] => Object.entries(site.g.map.mount).filter(([, m]) => m.def === def).map(([t]) => smallReach(site, def, (+t % d.width) - b.deck.x, Math.floor(+t / d.width) - b.deck.y));
  return { great, small: { turret: on('turret'), flame: on('flame'), mortar: on('mortar') } };
}
/** How often each tile is reached. */
export function times(sets: readonly Ground[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of sets) for (const t of s) out.set(t, (out.get(t) ?? 0) + 1);
  return out;
}
