/** The start of the game as `beginning` in src/config/battle.ts has it, for the last picture of the trailer: the wrecks of what it broke from lie round it. */
import { battleConfig } from '../../../src/config';
import { placeBuilding, removeBuilding, setBuildable, wreckTile } from '../../../src/sim/map/edit';
import type { Board } from '../../../src/sim/battle/battle';
import type { Fitted } from './legal';

const start = battleConfig.battle.start;

export function startPlan(): Fitted {
  const stock = new Map<string, Record<string, number>>();
  for (const { item, amount, x, y, wide } of start.piles) {
    const most = item === 'preservedMeal' ? 10 : 50;
    for (let i = 0; i * most < amount; i++) stock.set(`${x + (i % wide)},${y + Math.floor(i / wide)}`, { [item]: Math.min(most, amount - i * most) });
  }
  return {
    turrets: start.turrets.map(({ x, y }) => [x, y] as const), mortars: [], flames: [], lamps: [], shells: 0, steps: [], waves: 0, crowd: 0, peace: true, from: ['n'],
    modules: start.modules, doors: start.doors.filter(({ x }) => x > 0), outer: start.outerWall, otters: start.otters.map(({ x, y }) => [x, y] as const),
    room: start.objects.map((o) => ({ ...o })), crops: [], stock, crowdAt: () => [0, 0],
  };
}

/** Tears its side open, and lays wreckage of concrete on the ground round it. */
export function tear({ map, d, b, config }: Board): void {
  const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
  for (const { x, y } of start.gaps) removeBuilding(map, null, at(x, y), 'base');
  for (const { x, y } of start.wrecks) wreckTile(map, null, at(x, y));
  const lines = [[-3, -3, 5, 0], [-12, -5, 0, 4], [3, -5, 3, 0], [12, -4, 0, 5], [14, 3, 4, 0], [11, 11, 5, 0], [-5, 12, 6, 0], [-15, 9, 0, 4], [-17, 2, 3, 0], [4, 13, 0, 3], [-20, -3, 4, 0], [18, 9, 0, 3], [-10, 14, 3, 0], [7, -8, 4, 0]] as const;
  for (const [n, [x, y, w, h]] of lines.entries()) for (let i = 0; i < Math.max(w, h); i++) {
    if ((i * 7 + n * 5) % 6 === 0) continue;
    const t = at(x + (w ? i : (i * 3 + n) % 2), y + (h ? i : (i * 3 + n) % 2));
    setBuildable(map, null, [t], true);
    if (placeBuilding(map, config, null, t, (i + n) % 3 ? 'concreteWall' : 'wall').ok) wreckTile(map, null, t);
  }
}

/** Where the ground is burnt round it: x, y, tiles along and across, turn, how dark, and how deep (below 0). */
export const BURNT: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [-13, -4, 4, 2.6, 0.4, 0.8, -0.5], [5, -5, 5, 3, 0.1, 0.85, -0.3], [13, 1, 3.2, 4.4, 0.2, 0.85, -0.5], [12, 12, 5, 3, -0.3, 0.8, -0.4], [-3, 13, 6, 2.8, 0.1, 0.9, -0.3], [-14, 11, 3.4, 3, 0.8, 0.8, -0.6],
  [-18, 3, 3, 4, 0.2, 0.7, -0.3], [19, -6, 3, 2, 0.5, 0.7, -0.5], [20, 8, 3, 2.4, 0.9, 0.7, -0.4], [-6, -6, 3, 2, -0.4, 0.7, -9], [2, 15, 3, 2, 0.6, 0.7, -9],
];
