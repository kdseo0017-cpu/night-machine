/** Walls and doors falling, and doors opening and closing. */
import { setDoorOpen, wreckTile } from '../map/edit';
import type { EditResult, TileIndex } from '../map/types';
import { edited, record, ticks, touches, type Battle } from './battle';
import { forgetTurret } from './byHand';
import { opensWayIn, rollForHole } from './breach';
import { dropJobsAt, recheckHauls } from './jobs';
import { mountAt } from './mounts';
import { releasePlaces } from './monsters';
import { loseMagazine } from './rounds';

/** Wrecks the wall or door on a tile; the turret on it falls with it, a large one with any tile of its block. */
export function wreck(g: Battle, tile: TileIndex): EditResult {
  const { b, map } = g;
  const key = String(tile);
  const mount = mountAt(g, tile);
  const lostTurret = mount !== null && !mount.wrecked;
  const result = wreckTile(map, g.config, g.ctx.derived.map, tile);
  if (!result.ok) return result;
  delete b.damage[key];
  if (mount) {
    delete b.aiming[String(mount.tile)];
    if (b.fires) delete b.fires[String(mount.tile)];
    forgetTurret(g, mount.tile);
    loseMagazine(g, mount.tile);
  }
  delete b.doors[key];
  dropJobsAt(g, tile);
  if (lostTurret) recheckHauls(g);
  edited(g);
  const r = record(g);
  if (r) {
    r.wallsWrecked++;
    if (lostTurret) r.turretsWrecked++;
  }
  g.ctx.emit({ type: 'structure.wrecked', tile, mount: lostTurret ? mount.def : '' });
  releasePlaces(g, tile);
  if (b.raid && g.d.outer[tile] === 1 && opensWayIn(g, tile)) g.ctx.emit({ type: 'breach', tile, ...rollForHole(g, tile) });
  return result;
}

/** Opens a closed door for an otter; monsters striking it lose their target. An outer one is a way in while it stands open. */
export function openDoor(g: Battle, tile: TileIndex): void {
  const door = g.map.base[String(tile)]?.door;
  if (!door || door.open || !setDoorOpen(g.map, g.ctx.derived.map, tile, true).ok) return;
  g.b.doors[String(tile)] = ticks(g.config, g.cfg.door.closeSeconds);
  edited(g);
  releasePlaces(g, tile);
  if (g.b.raid && g.d.outer[tile] === 1 && opensWayIn(g, tile)) rollForHole(g, tile);
}

/** Open doors close a moment after the doorway is clear. */
export function runDoors(g: Battle): void {
  const { b } = g;
  for (const key of Object.keys(b.doors)) {
    const tile = Number(key);
    // One that lies in the doorway does not keep it open (docs/design/body-rooms-care.md, 1.7).
    if ([...b.otters.filter((o) => !o.down), ...b.monsters].some((who) => touches(g, who, tile))) {
      b.doors[key] = ticks(g.config, g.cfg.door.closeSeconds);
      continue;
    }
    const left = (b.doors[key] as number) - 1;
    if (left > 0) {
      b.doors[key] = left;
      continue;
    }
    delete b.doors[key];
    setDoorOpen(g.map, g.ctx.derived.map, tile, false);
    edited(g);
  }
}
