/**
 * The rig that pumps shale: a derrick on the outside of the hull [director 2026-12-23]. It takes no tile and needs no
 * otter; what it brings up comes out inside, on the floor at its foot. How it runs is in ./devices.ts, like every device.
 */
import type { TileIndex } from '../map/types';
import type { Board } from './battle';
import { FOUR, eachDeckTile, objectDef, onDeck } from './derive';
import { objectAt, spread, tileVolume } from './goods';
import type { DeckObject } from './types';

type Side = readonly [number, number];

/** The way out from a tile of the hull that is no corner, or null. */
export function outward(g: Board, tile: TileIndex): Side | null {
  const { width } = g.d;
  const out = FOUR.filter(([dx, dy]) => !onDeck(g.b, width, tile + dy * width + dx));
  return out.length === 1 ? (out[0] as Side) : null;
}

/** The tile outside before which something hangs on the hull: there it is seen, and clicked. */
export function hangsAt(g: Board, o: DeckObject): TileIndex {
  const [dx, dy] = outward(g, o.tile) ?? [0, 0];
  return o.tile + dy * g.d.width + dx;
}

/** What hangs before the hull on this tile, if anything. */
export function hungBefore(g: Board, tile: TileIndex): DeckObject | undefined {
  return g.b.objects.find((o) => objectDef(g.cfg, o).hullFoot > 0 && hangsAt(g, o) === tile);
}

/** Everything that hangs on the hull, and on which side of it. */
export function hungOn(g: Board): { o: DeckObject; side: Side }[] {
  return g.b.objects.filter((o) => objectDef(g.cfg, o).hullFoot > 0).map((o) => ({ o, side: outward(g, o.tile) ?? [1, 0] }));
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

/**
 * Where what it brings up comes out: floor behind its wall with nothing else on it, the nearest first, as many tiles as
 * its goods need. Between other goods there would be room for crumbs only, and somebody would run for each of them.
 */
export function footOf(g: Board, o: DeckObject): TileIndex[] {
  const side = outward(g, o.tile);
  if (!side) return [];
  const most = Math.ceil(objectDef(g.cfg, o).hullFoot / g.cfg.goods.floorVolume);
  return spread(g, o.tile - side[1] * g.d.width - side[0], [], most, (t) => tileVolume(g, t) > 0 && !objectAt(g, t) && Object.keys(g.b.stock[String(t)] ?? {}).every((item) => item === o.makes));
}

/** Does any part of the machine stand over a field of shale? */
export function onField(g: Board): boolean {
  let found = false;
  eachDeckTile(g.d, (t) => {
    if (g.d.field[t] === 1) found = true;
  });
  return found;
}
