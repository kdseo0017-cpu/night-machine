/**
 * Which walls and doors are of reinforced concrete. The rules do not know that step yet [comes with build 3]; when they do,
 * `isConcrete` reads it from the building and the rest of this file goes. Until then the page in developer mode may say
 * it: nightMachine.concrete([[x, y], ...]), tiles of the map, for walls and doors alike.
 */
const tiles = new Set<string>();

export const isConcrete = (x: number, y: number): boolean => tiles.size > 0 && tiles.has(`${x},${y}`);

export function setConcrete(list: readonly (readonly [number, number])[]): void {
  tiles.clear();
  for (const [x, y] of list) tiles.add(`${x},${y}`);
}
