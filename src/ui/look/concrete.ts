/**
 * Which walls and doors are of reinforced concrete. The rules do not know that step yet [comes with build 3]; when they do,
 * `isConcrete` reads it from the building and the rest of this file goes. Until then the page in developer mode may say
 * it: nightMachine.concrete([[x, y], ...]), tiles of the map, for walls and doors alike.
 */
const tiles = new Map<string, number>();

export const isConcrete = (x: number, y: number): boolean => stepAt(x, y) >= 2;
/** Draft: which step of the wall a tile has, 0 = granite; see models/kit/ladder.js. */
export const stepAt = (x: number, y: number): number => (tiles.size > 0 ? (tiles.get(`${x},${y}`) ?? 0) : 0);

export function setConcrete(list: readonly (readonly [number, number, number?])[]): void {
  tiles.clear();
  for (const [x, y, step] of list) tiles.set(`${x},${y}`, step ?? 2);
}
