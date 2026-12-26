/**
 * The shockwave launcher (docs/design/raids-screen.md, 3.4): the player aims it from a firing step over an outer wall
 * tile, and everyone on the ground before that wall is pushed straight away from it, all at once.
 */
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { at, ticks, type Battle, type Board } from './battle';
import { crowdTiles, objectDef, outerNeighbours } from './derive';
import { addAll } from './goods';
import { hurtMonster } from './guns';
import { throwBack } from './monsters';
import type { Monster, Otter } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

/** Why this otter cannot use its launcher now, or null. */
export function shockProblem(g: Board, o: Otter | undefined): 'noOtter' | 'otterDown' | 'notGeared' | 'stopping' | 'noStep' | 'noCharge' | null {
  if (!o) return 'noOtter';
  if (o.down) return 'otterDown';
  if (o.outfit !== 'gear' || o.swapping > 0) return 'notGeared';
  // No shot of any kind while it sees to its own wound (docs/design/body-rooms-care.md, 12.4).
  if (o.stopping > 0) return 'stopping';
  if (stepWalls(g, o).length === 0) return 'noStep';
  return o.charge === '' ? 'noCharge' : null;
}

/** The outer wall tiles an otter can aim over from the firing step it stands on; none when it stands on no step, or is still walking. */
export function stepWalls(g: Board, o: Otter): TileIndex[] {
  const under = g.d.objects.get(g.d.objectOn[at(g, o)] as number);
  return under && objectDef(g.cfg, under).firingStep && o.cost === 0 ? outerNeighbours(g.d, at(g, o)) : [];
}

/** The ground a shockwave from `from` over `wall` sweeps, the nearest row first. */
export function shockTiles(g: Board, from: TileIndex, wall: TileIndex): TileIndex[] {
  const { width, height, outWalk, inside } = g.d;
  // The rows of a crowd, counted from the wall itself.
  return crowdTiles(g.cfg.shock.rows, wall, from, width, (t) => t >= 0 && t < width * height && outWalk[t] === 1 && inside[t] !== 1);
}

/** Those it would catch, the farthest from the wall first. */
export function shockCatch(g: Board, from: TileIndex, wall: TileIndex): Monster[] {
  const rank = new Map(shockTiles(g, from, wall).map((t, i) => [t, i]));
  return g.b.monsters
    .map((m) => ({ m, i: rank.get(at(g, m)) ?? -1 }))
    .filter(({ i }) => i >= 0)
    .sort((p, q) => q.i - p.i || p.m.id - q.m.id)
    .map(({ m }) => m);
}

/** Where a push takes a monster: straight on until something stops it, a rock, somebody who stands there or the edge of the map. */
function landing(g: Battle, m: Monster, dir: number): TileIndex {
  const { outWalk, inside, standing } = g.d;
  let tile = at(g, m);
  for (let i = 0; i < g.cfg.shock.push; i++) {
    const next = tile + dir;
    if (outWalk[next] !== 1 || inside[next] === 1 || (standing[next] as number) >= 0) break;
    if (g.b.monsters.some((x) => x !== m && x.stunnedUntil > g.tick && at(g, x) === next)) break;
    tile = next;
  }
  return tile;
}

/** `otter.shock`: every check. The wave itself comes with the tick, so that an order in a pause moves nobody. */
export function orderShock(g: Battle, id: number, wall: TileIndex): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  const problem = shockProblem(g, o);
  if (problem || !o) return no(problem ?? 'noOtter');
  if (!stepWalls(g, o).includes(wall)) return no('noWall');
  o.fires = wall;
  return OK;
}

/** Lets off every launcher for which there is an order. There is no waiting time: what limits it is the charges. */
export function runShocks(g: Battle): void {
  for (const o of g.b.otters) {
    if (o.fires < 0) continue;
    const wall = o.fires;
    o.fires = -1;
    if (shockProblem(g, o) === null && stepWalls(g, o).includes(wall)) fire(g, o, wall);
  }
}

function fire(g: Battle, o: Otter, wall: TileIndex): void {
  const { shock } = g.cfg;
  const from = at(g, o);
  const dir = wall - from;
  addAll(g.b.used, { [o.charge]: 1 });
  o.charge = '';
  // Its rifle has to be taken up again.
  o.reload = ticks(g.config, g.cfg.weapons[g.cfg.otter.weapon]?.shotSeconds ?? 0);
  const stand = g.tick + ticks(g.config, shock.standSeconds);
  const slow = stand + ticks(g.config, shock.slowSeconds);
  const caught = shockCatch(g, from, wall).map((m) => {
    const [fromX, fromY] = [m.x, m.y];
    const to = landing(g, m, dir);
    // One that could not move keeps its place and strikes on after the stand.
    if (to !== at(g, m)) throwBack(g, m, to);
    m.stunnedUntil = Math.max(m.stunnedUntil, stand);
    m.slowUntil = Math.max(m.slowUntil, slow);
    return { m, row: { id: m.id, fromX, fromY, x: m.x, y: m.y } };
  });
  const width = g.d.width;
  g.ctx.emit({ type: 'shock', otter: o.id, wall, dx: (wall % width) - (from % width), dy: Math.floor(wall / width) - Math.floor(from / width), caught: caught.map((x) => x.row) });
  for (const { m } of caught) hurtMonster(g, m, shock.damage, shock.weapon);
}
