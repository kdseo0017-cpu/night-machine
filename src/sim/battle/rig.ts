/**
 * The rig that pumps shale: a derrick on the outside of the hull [director 2026-12-23]. It takes no tile and needs no
 * otter; what it brings up goes into the fuel tanks by itself. How it runs is in ./devices.ts, like every device.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { FOUR, objectDef, onDeck } from './derive';
import { richAt } from './terrain';
import type { BattleState, DeckObject } from './types';

type Side = readonly [number, number];

function outwardIn(b: Pick<BattleState, 'deck' | 'joined'>, width: number, tile: TileIndex): Side | null {
  const out = FOUR.filter(([dx, dy]) => !onDeck(b, width, tile + dy * width + dx));
  return out.length === 1 ? (out[0] as Side) : null;
}

/** The way out from a tile of the hull that is no corner, or null. */
export function outward(g: Board, tile: TileIndex): Side | null {
  return outwardIn(g.b, g.d.width, tile);
}

/** The tile of the ground before a tile of the hull; without an outer side the tile itself. */
export function beforeHull(g: Board, tile: TileIndex): TileIndex {
  const [dx, dy] = outward(g, tile) ?? [0, 0];
  return tile + dy * g.d.width + dx;
}

/** The tile outside before which something hangs on the hull: there it is seen, and clicked. */
export function hangsAt(g: Board, o: DeckObject): TileIndex {
  return beforeHull(g, o.tile);
}

/** What hangs before the hull on this tile, if anything. */
export function hungBefore(g: Board, tile: TileIndex): DeckObject | undefined {
  return g.b.objects.find((o) => objectDef(g.cfg, o).onHull && hangsAt(g, o) === tile);
}

/** Everything that hangs on the hull, and on which side of it. */
export function hungOn(g: Board): { o: DeckObject; side: Side }[] {
  return g.b.objects.filter((o) => objectDef(g.cfg, o).onHull).map((o) => ({ o, side: outward(g, o.tile) ?? [1, 0] }));
}

/** After a module was joined: what now hangs between two modules goes to the outer wall beyond, on the same side. */
export function hangAgain(g: Board, hung: readonly { o: DeckObject; side: Side }[]): void {
  const { b, d } = g;
  const { width } = d;
  const inner = (t: TileIndex): boolean => FOUR.every(([dx, dy]) => onDeck(b, width, t + dy * width + dx));
  for (const { o, side: [dx, dy] } of hung) {
    if (outward(g, o.tile)) continue;
    // Straight on to the end of the deck.
    let tile = o.tile;
    while (onDeck(b, width, tile + dy * width + dx)) tile += dy * width + dx;
    // A corner has no floor behind it: along the wall to the nearest place that has.
    const along = dx === 0 ? 1 : width;
    const fits = (t: TileIndex): boolean => {
      const side = onDeck(b, width, t) ? outward(g, t) : null;
      return side !== null && side[0] === dx && side[1] === dy && inner(t - dy * width - dx);
    };
    for (let k = 0; k < b.deck.size; k++) {
      const found = [tile + k * along, tile - k * along].find(fits);
      if (found === undefined) continue;
      o.tile = found;
      break;
    }
  }
}

/** The tile of the ground that a rig pumps from: the one before its place on the hull. */
export function groundBefore(g: Board, o: DeckObject): { x: number; y: number } {
  const tile = hangsAt(g, o);
  return { x: (tile % g.d.width) + g.b.travel.x, y: Math.floor(tile / g.d.width) + g.b.travel.y };
}

/**
 * Does this one hang over a field of shale, or would it after moving so many tiles east and south, past the edge of the
 * map too? Only the tile right before it counts [director 2026-12-25], and each rig counts by itself.
 */
export function overField(g: Board, o: DeckObject, dx = 0, dy = 0): boolean {
  const { x, y } = groundBefore(g, o);
  return richAt(g.cfg, g.d.seed, g.b, x + dx, y + dy);
}

/** Does any rig? */
export function onField(g: Board, dx = 0, dy = 0): boolean {
  return hungOn(g).some(({ o }) => overField(g, o, dx, dy));
}
