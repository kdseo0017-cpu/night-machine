/** How a thing on the deck is turned: a machine looks at the tile before it where its otter stands, everything else as its plan says. */
import type { DeckObjectDef } from '../../config';
import { frontOf } from '../../sim/battle/derive';

/** The angle from +x toward +z; every model has its front at +z. */
export function facing(def: DeckObjectDef, o: { tile: number; turned: boolean; flipped: boolean }, kit: { readonly wide?: boolean }, width: number): number {
  const front = frontOf(def, o, width);
  if (front) return Math.atan2(-front.dx, front.dy);
  return (o.turned ? -Math.PI / 2 : 0) + (kit.wide && def.w < def.h ? Math.PI / 2 : 0);
}
