/**
 * Where things may be built, moved to and stood on. Pure checks shared by the command handlers and the UI's
 * green / red preview: null = allowed, otherwise the rejection reason of the command.
 */
import type { DeckObjectDef } from '../../config';
import type { PathMode, TileIndex } from '../map/types';
import { inBounds } from '../map/tiles';
import type { Board } from './battle';
import { reachOf } from './byHand';
import { FOUR, eachDeckTile, eyes, footprint, frontOf, gunEye, isEdgeTile, isOuterTile, landAt, objectDef, outerNeighbours, seen } from './derive';
import { leftBy, middleOf, mountAt, mountTiles } from './mounts';
import { isRaise, raisedTo, raiseProblem, sameKind } from './raise';
import { isOpen } from './research';
import { beforeHull, hangProblem, hangsOn, hungBefore, isHung } from './rig';
import { allEyes } from './eyes';
import type { DeckObject, Goods, Job, Otter } from './types';
import { allAfter, allBefore, goes, mountLeaves, objectLeaves, raisedAnyway, waitsFor, waitsInVain, wallToCome } from './waiting';
import { covers, walkBox } from './ways';

function own<T>(table: Record<string, T>, id: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(table, id) ? table[id] : undefined;
}

/** Tiles a job works on. Of what hangs on the hull it is the ground before it: there it is seen, and clicked. */
export function jobTiles(g: Board, j: Job): TileIndex[] {
  if (j.layer === 'deck') return moduleTiles(g, j.tile);
  if (j.layer === 'mount') return mountTiles(g, j.def, j.tile);
  if (j.layer !== 'object') return [j.tile];
  if (isHung(g, j)) return [beforeHull(g, j.tile)];
  const def = own(g.cfg.objects, j.def);
  return def ? footprint(def, j.tile, j.turned, g.d.width) : [j.tile];
}

export function moduleTiles(g: Board, tile: TileIndex): TileIndex[] {
  const { size } = g.b.deck;
  return Array.from({ length: size * size }, (_, i) => tile + Math.floor(i / size) * g.d.width + (i % size));
}

/** Where a module at this place gets its walls: every tile of it that nothing joins. */
export function moduleWalls(g: Board, tile: TileIndex): TileIndex[] {
  const { width } = g.d;
  const then = { ...g.b, joined: [...g.b.joined, { x: tile % width, y: Math.floor(tile / width), closed: false }] };
  return moduleTiles(g, tile).filter((t) => isEdgeTile(then, width, t));
}

/** What a module costs with its walls; without a place, one that lies flush with the machine. */
export function modulePrice(g: Board, tile: TileIndex = (g.b.deck.y - g.b.deck.size) * g.d.width + g.b.deck.x): Goods {
  const { cost, wall } = g.cfg.day.module;
  const out: Goods = { ...cost };
  const walls = moduleWalls(g, tile).length;
  for (const [item, n] of Object.entries(priceOf(g, wall))) out[item] = (out[item] ?? 0) + n * walls;
  return out;
}

/** What stands where a module would be, or too near to it: a rock or an old bunker. Veins lie flush and are in nobody's way. */
export function inWay({ b, d, cfg }: Board, tile: TileIndex): 'rock' | 'bunker' | null {
  const { clearance } = cfg.land;
  const x = tile % d.width;
  const y = Math.floor(tile / d.width);
  for (let ty = Math.max(0, y - clearance); ty < Math.min(d.height, y + b.deck.size + clearance); ty++) {
    for (let tx = Math.max(0, x - clearance); tx < Math.min(d.width, x + b.deck.size + clearance); tx++) {
      if (d.bunker.has(ty * d.width + tx)) return 'bunker';
      if (landAt(d, cfg, ty * d.width + tx)?.blocksMove) return 'rock';
    }
  }
  return null;
}

/** The tiles beside which an otter stands to work on a job. A module is worked on from the deck at the joint, and what hangs on the hull from behind it. */
export function siteTiles(g: Board, j: Job): TileIndex[] {
  if (isHung(g, j)) return [j.tile];
  if (j.layer !== 'deck') return jobTiles(g, j);
  return moduleTiles(g, j.tile).flatMap((t) => FOUR.map(([dx, dy]) => t + dy * g.d.width + dx)).filter((t) => g.d.deck[t] === 1);
}

/** Will finishing this job close its tiles to walkers? */
export function jobBlocks(g: Board, j: Job): boolean {
  if (j.kind === 'demolish' || j.kind === 'upgrade') return false;
  if (j.layer === 'base') return g.config.buildings[j.def]?.blocksMove === true;
  return j.layer === 'object' && own(g.cfg.objects, j.def)?.blocksMove === true;
}

/** Must its tiles be empty when this job is finished? Doors and walls close, and so does furniture. What is raised stays as open or closed as it is. */
export function jobCloses(g: Board, j: Job): boolean {
  if (j.kind === 'demolish' || j.layer === 'deck') return false;
  const stands = isRaise(g.map, j) ? g.map.base[String(j.tile)] : undefined;
  if (stands && sameKind(g.cfg, stands.def, j.def)) return false;
  return j.layer === 'base' || jobBlocks(g, j);
}

/** May an otter walk here? Closed doors open for it; automatic walks avoid locked ones. */
export function otterFloor(g: Board, tile: TileIndex, mode: PathMode): boolean {
  if (g.d.deck[tile] !== 1) return false;
  const door = g.map.base[String(tile)]?.wrecked === false ? g.map.base[String(tile)]?.door : null;
  if (door) return mode === 'ordered' || !door.locked;
  return g.d.ground[tile] === 1;
}

/** The given tiles and every open one that hangs together with them. Diagonal steps need both sides free, so four sides will do. */
export function flood(width: number, from: Iterable<TileIndex>, open: (t: TileIndex) => boolean): Set<TileIndex> {
  const out = new Set(from);
  for (const t of out) {
    for (const [dx, dy] of FOUR) {
      const n = t + dy * width + dx;
      if (!out.has(n) && open(n)) out.add(n);
    }
  }
  return out;
}

/** Every tile from which an otter gets to a place where it can change its gear. Locked doors are shut. */
export function rackReach(g: Board): Set<TileIndex> {
  const open = (t: TileIndex): boolean => otterFloor(g, t, 'auto');
  const spots = g.b.objects.filter((o) => objectDef(g.cfg, o).gearRack).flatMap((o) => swapSpots(g, o));
  return flood(g.d.width, spots.filter(open), open);
}

/**
 * The plans that make room for something new on these tiles: whatever is planned there and does not stand yet [director
 * 2026-12-25]. What goes on a wall, what goes on the floor, modules and what is `hung` on the hull are each in the way of
 * their own kind only.
 */
export function replacedBy(g: Board, layer: Job['layer'], tiles: readonly TileIndex[], hung = false): Job[] {
  const onFloor = (x: Job['layer']): boolean => x !== 'mount' && x !== 'deck';
  return g.b.jobs.filter((j) => (j.kind === 'build' || j.kind === 'move') && isHung(g, j) === hung && (j.layer === layer || (onFloor(j.layer) && onFloor(layer))) && jobTiles(g, j).some((t) => tiles.includes(t)));
}

/** The board as it is once these plans are called off, and with them all that waited for them. */
function without(g: Board, gone: readonly Job[]): Board {
  if (gone.length === 0) return g;
  let then = withJobs(g, g.b.jobs.filter((j) => !gone.includes(j)));
  for (let more = true; more; ) {
    const left = then.b.jobs.filter((j) => !waitsInVain(then, j));
    more = left.length < then.b.jobs.length;
    then = withJobs(g, left);
  }
  return then;
}

/** What something new takes the place of: plans only [director 2026-12-26] (docs/design/work-goods-building.md, 8.1 and 8.23). */
interface Replacing {
  /** The base as the new thing finds it: the plans in its place called off. */
  then: Board;
  /** The plans it takes the place of. */
  gone: Job[];
  /** The very thing is there or planned there already. */
  same: boolean;
}

export function replacing(now: Board, layer: Job['layer'], def: string, tile: TileIndex, turns = false, flips = false): Replacing {
  const object = layer === 'object' ? own(now.cfg.objects, def) : undefined;
  const turned = object !== undefined && turns;
  const flipped = object?.front != null && flips;
  const tiles = object ? footprint(object, tile, turned, now.d.width) : layer === 'mount' && inBounds(now.map, tile) ? mountTiles(now, def, tile) : [tile];
  // A wall drawn over a door that stands raises that door.
  const base = layer === 'base' && inBounds(now.map, tile) ? now.map.base[String(tile)] : undefined;
  const as = (base?.wrecked === false && raisedTo(now.cfg, base.def, def)) || def;
  const gone = replacedBy(now, layer, tiles, object?.onHull);
  if (plannedAlready(gone, as, tile, turned, flipped)) return { then: now, gone, same: true };
  const then = without(now, gone);
  return { then, gone, same: standsAlready(then, layer, def, tile, turned, flipped) };
}

/** Does this very thing stand here, not to go? Walls and doors have rules of their own. */
function standsAlready(g: Board, layer: Job['layer'], def: string, tile: TileIndex, turned: boolean, flipped: boolean): boolean {
  if (!inBounds(g.map, tile)) return false;
  const key = String(tile);
  if (layer === 'mount') return g.map.mount[key]?.def === def && !g.map.mount[key].wrecked && !mountLeaves(g, tile);
  if (layer === 'crop') return g.b.crops[key]?.def === def && !goes(g, 'crop', tile);
  return layer === 'object' && g.b.objects.some((o) => o.def === def && o.tile === tile && o.turned === turned && o.flipped === flipped && !objectDef(g.cfg, o).onHull && !objectLeaves(g, o.id));
}

/**
 * The reason why nothing new comes to a tile: this stands there, and building takes nothing down. After the colon comes
 * what it is, for the words on the screen. `fixed` = the player cannot take it down either.
 */
function inPlace(g: Board, tile: TileIndex, def: string): string {
  const target = demolishTarget(g, tile);
  if (typeof target !== 'string') return `stands:${target.layer === 'mount' && target.wrecked ? def : target.def}`;
  return `${['notBuildable', 'lastOne', 'outerWall'].includes(target) ? 'fixed' : 'stands'}:${def}`;
}

/** Is the very thing planned at this place already? `def` = what is to stand there, for a wall that is raised what it becomes. */
function plannedAlready(gone: readonly Job[], def: string, tile: TileIndex, turned: boolean, flipped: boolean): boolean {
  return gone.some((j) => j.kind === 'build' && j.def === def && j.tile === tile && j.turned === turned && j.flipped === flipped);
}

/** Raising a wreck that nobody has begun with makes room for whatever else the player wants there. */
export function yields(j: Job): boolean {
  return j.kind === 'repair' && j.needed > 0 && j.done === 0;
}

/**
 * Is another job already at work on one of these tiles (or bringing something here)? For a turret (`mount`) the mending of the wall
 * under it is none, nor its raising, unless that becomes a door.
 */
function hasJob(g: Board, tiles: readonly TileIndex[], mount = false): boolean {
  const bears = (j: Job): boolean => mount && j.layer === 'base' && (j.kind === 'repair' || (isRaise(g.map, j) && g.config.buildings[j.def]?.mountable === true));
  return g.b.jobs.some((j) => !yields(j) && !bears(j) && [...jobTiles(g, j), ...leftBy(g, j)].some((t) => tiles.includes(t)));
}

/** Does a plan claim the floor of this tile? Taking something down claims nothing, and a turret takes no floor. */
function claimed(g: Board, tile: TileIndex): boolean {
  return g.b.jobs.some((j) => j.kind !== 'demolish' && j.layer !== 'mount' && !yields(j) && jobTiles(g, j).includes(tile));
}

/** The tiles before the machines that stand here or are planned, where nothing may be built. One that is to leave gives up its old one: whatever is planned there waits until it has (./waiting.ts). */
export function fronts(g: Board, except = -1): Set<TileIndex> {
  const { width } = g.d;
  const out = new Set<TileIndex>();
  const add = (x: { def: string; tile: TileIndex; turned: boolean; flipped: boolean }): void => {
    const def = own(g.cfg.objects, x.def);
    const front = def && frontOf(def, x, width);
    if (front) out.add(front.tile);
  };
  for (const o of g.b.objects) if (o.id !== except && !objectLeaves(g, o.id)) add(o);
  for (const j of g.b.jobs) if (j.layer === 'object' && (j.kind === 'build' || j.kind === 'move')) add(j);
  return out;
}

/** The tiles along the long sides of a gear rack, where otters change. */
export function swapSpots(g: Board, rack: Pick<DeckObject, 'def' | 'tile' | 'turned'>): TileIndex[] {
  const def = g.cfg.objects[rack.def] as DeckObjectDef;
  const { width } = g.d;
  const w = rack.turned ? def.h : def.w;
  const h = rack.turned ? def.w : def.h;
  const out: TileIndex[] = [];
  if (w >= h) {
    for (let x = 0; x < w; x++) out.push(rack.tile + x - width);
    for (let x = 0; x < w; x++) out.push(rack.tile + x + h * width);
  } else {
    for (let y = 0; y < h; y++) out.push(rack.tile + y * width - 1);
    for (let y = 0; y < h; y++) out.push(rack.tile + y * width + w);
  }
  return out;
}

/** The places that serve a thing, for the screen: the one before a machine, or the eight along the combat rack. */
export function servedFrom(g: Board, o: Pick<DeckObject, 'def' | 'tile' | 'turned' | 'flipped'>): TileIndex[] {
  const def = own(g.cfg.objects, o.def);
  if (def?.gearRack) return swapSpots(g, o);
  const front = def && frontOf(def, o, g.d.width);
  return front ? [front.tile] : [];
}

interface Layout {
  objects: DeckObject[];
  /** Tiles that will be closed on top of the walls and objects standing now. */
  closed: Set<TileIndex>;
  /** Tiles of inner walls that will be gone. */
  open: Set<TileIndex>;
}

/** Is an inner tile floor in this layout? A fallen wall counts as standing: its repair needs no further leave. */
function floorOf(g: Board, layout: Layout): (t: TileIndex) => boolean {
  const { cfg, config, d, map } = g;
  const shut = new Set(layout.closed);
  for (const o of layout.objects) {
    const def = objectDef(cfg, o);
    if (def.blocksMove) for (const t of footprint(def, o.tile, o.turned, d.width)) shut.add(t);
  }
  return (t) => {
    if (d.deck[t] !== 1 || d.outer[t] === 1 || d.edge[t] === 1 || shut.has(t)) return false;
    const base = map.base[String(t)];
    return !base || layout.open.has(t) || config.buildings[base.def]?.blocksMove !== true;
  };
}

/** The separate pieces of a layout's floor, the largest first. With `doors` those in the hull join what is on both sides. */
function pieces(g: Board, layout: Layout, doors = false): Set<TileIndex>[] {
  const floor = floorOf(g, layout);
  const door = (t: TileIndex): boolean => {
    const base = g.map.base[String(t)];
    return g.d.outer[t] === 1 && base !== undefined && g.config.buildings[base.def]?.blocksMove !== true && !layout.closed.has(t);
  };
  const open = (t: TileIndex): boolean => floor(t) || (doors && door(t));
  const seenBefore = new Set<TileIndex>();
  const out: Set<TileIndex>[] = [];
  eachDeckTile(g.d, (t) => {
    if (seenBefore.has(t) || !open(t)) return;
    const piece = flood(g.d.width, [t], open);
    for (const x of piece) seenBefore.add(x);
    out.push(piece);
  });
  return out.sort((x, y) => y.size - x.size);
}

/**
 * Would a wall here shut a part of the deck up, with no way in from anywhere? It counts what stands and what is planned:
 * a door, a gap in the hull that nobody means to close, or a side without a hull.
 */
function shutsUp(g: Board, layout: Layout, now: Layout): boolean {
  const { d, map, config } = g;
  const sealed = (l: Layout): number => pieces(g, l, true).filter((piece) => {
    const wayIn = (t: TileIndex): boolean => {
      const base = map.base[String(t)];
      if (l.closed.has(t)) return false;
      return d.deck[t] !== 1 || (base ? config.buildings[base.def]?.blocksMove !== true : d.outer[t] === 1 || d.edge[t] === 1);
    };
    return ![...piece].some((t) => FOUR.some(([dx, dy]) => wayIn(t + dy * d.width + dx) && !piece.has(t + dy * d.width + dx)));
  }).length;
  return pieces(g, layout, true).length > pieces(g, now, true).length && sealed(layout) > sealed(now);
}

/** Will an outer wall stand here once one of the open modules is closed? */
function closesModule(g: Board, tile: TileIndex): boolean {
  const { b, d } = g;
  return d.outer[tile] !== 1 && b.joined.some((m) => !m.closed && isOuterTile({ ...b, joined: b.joined.map((x) => (x === m ? { ...x, closed: true } : x)) }, d.width, tile));
}

/**
 * Would the deck fall into more pieces than in the layout `before` (`least` are allowed in any case), a bed or device be shut
 * off or the gear rack be unusable? `wall` = the tile of a wall that is planned.
 */
function layoutProblem(g: Board, layout: Layout, { before = plannedLayout(g), least = 1, wall = -1 }: { before?: Layout; least?: number; wall?: TileIndex } = {}): string | null {
  const { cfg, d } = g;
  const open = floorOf(g, layout);
  const parts = (doors: boolean): boolean => pieces(g, layout, doors).length > Math.max(least, pieces(g, before, doors).length);
  // Walls around a new module do not cut it off when a door leads in. Inside, such a door is no way: in a raid nobody goes round over the open deck.
  if (parts(false) && !(wall >= 0 && closesModule(g, wall) && !parts(true))) return 'sealsWay';
  // A door in the hull may itself give way to a wall, but not the only one of a module that is walled up.
  if (wall >= 0 && shutsUp(g, layout, before)) return 'sealsWay';
  for (const o of layout.objects) {
    const def = objectDef(cfg, o);
    if (def.gearRack && !swapSpots(g, o).some(open)) return 'noSwapSpot';
    const front = frontOf(def, o, d.width);
    if (front && !open(front.tile)) return 'front';
    if ((!def.bed && !def.device && !def.fuelStore && !def.tankVolume) || def.onHull) continue;
    const sides = footprint(def, o.tile, o.turned, d.width).flatMap((t) => FOUR.map(([dx, dy]) => t + dy * d.width + dx));
    if (!sides.some(open)) return 'sealsWay';
  }
  return null;
}

/** Stands in for an object that is not there yet. */
function planned(def: string, tile: TileIndex, turned: boolean, flipped: boolean): DeckObject {
  return { id: -1, def, tile, turned, flipped, accepts: [], makes: '', progress: 0, holds: {}, fresh: {}, on: true, cold: 0 };
}

/** The same base with other jobs: with one more to try it, or without some. */
function withJobs(g: Board, jobs: Job[]): Board {
  return { ...g, b: { ...g.b, jobs } };
}

/** What is planned, as a job to try. */
function trial(plan: Pick<Job, 'kind' | 'layer' | 'tile' | 'def' | 'turned'> & Partial<Job>): Job {
  return { id: -1, flipped: false, from: -1, cost: {}, got: {}, done: 0, needed: 0, otter: -1, ...plan };
}

/** The layout once every job on the list is done. What is to be taken down is gone only where another plan waits for that. */
function plannedLayout(g: Board): Layout {
  const closed = new Set<TileIndex>();
  const { jobs } = g.b;
  const awaited = new Set(jobs.some((j) => j.kind === 'demolish') ? jobs.flatMap((j) => waitsFor(g, j)).filter((j) => j.kind === 'demolish') : []);
  const open = new Set([...awaited].filter((j) => j.layer === 'base').map((j) => j.tile));
  const gone = new Set([...awaited].filter((j) => j.layer === 'object').map((j) => j.tile));
  const objects = g.b.objects.filter((o) => !gone.has(o.tile)).map((o) => {
    const move = jobs.find((j) => j.kind === 'move' && j.layer === 'object' && j.from === o.id);
    return move ? { ...o, tile: move.tile, turned: move.turned, flipped: move.flipped } : o;
  });
  for (const j of jobs) {
    if (j.kind !== 'build' || !jobBlocks(g, j)) continue;
    if (j.layer === 'object') objects.push(planned(j.def, j.tile, j.turned, j.flipped));
    else closed.add(j.tile);
  }
  return { objects, closed, open };
}

/** Why a plan has to stay: something else was allowed only because of it. What waits for it goes along and does not count. */
export function cancelProblem(g: Board, j: Job): string | null {
  // What is to be raised stands either way.
  if (j.layer === 'deck' || j.kind === 'repair' || j.kind === 'upgrade' || isRaise(g.map, j)) return null;
  const along = allAfter(g, j);
  if (along.length === 0 && (j.layer === 'mount' || j.layer === 'crop' || j.kind === 'demolish')) return null;
  // Whatever is called off, the base as it stands now is no worse for it.
  const least = pieces(g, plannedLayout(withJobs(g, []))).length;
  return layoutProblem(g, plannedLayout(withJobs(g, g.b.jobs.filter((x) => x !== j && !along.includes(x)))), { least });
}

/**
 * The parts into which closing a job's tiles would take what hangs together now, each with whether something would be
 * lost to whoever is in it: stores, crops, the generator, a bed, a machine or a rack. With one part nothing happens.
 * `driving` = without the way over the ground; what is on the open part may then be out of reach until the machine stands,
 * since a hole in the hull is worse on the road. A plan that waits is looked at as things will be when its turn comes.
 */
function partsAfter(g: Board, j: Job, driving: boolean): { floor: Set<TileIndex>; loses: boolean }[] {
  const { width } = g.d;
  const tiles = jobTiles(g, j);
  const box = walkBox(g, !driving);
  const walk = (t: TileIndex): boolean => otterFloor(g, t, 'ordered') || (!driving && covers(box, t, width) && g.d.deck[t] !== 1 && g.d.ground[t] === 1);
  const first = allBefore(g, j);
  const placeOf = (o: DeckObject): TileIndex[] => footprint(objectDef(g.cfg, o), o.tile, o.turned, width);
  const movedBy = (x: Job): DeckObject | undefined => (x.kind === 'move' && x.layer === 'object' ? g.b.objects.find((o) => o.id === x.from) : undefined);
  const taken = first.filter((x) => x.kind === 'demolish');
  const goesDown = (o: DeckObject): boolean => taken.some((x) => x.layer === 'object' && x.tile === o.tile);
  const cleared = [...taken.filter((x) => x.layer === 'base').map((x) => x.tile), ...g.b.objects.filter((o) => goesDown(o) || first.some((x) => movedBy(x) === o)).flatMap(placeOf)];
  if (!tiles.some((t) => walk(t) || cleared.includes(t))) return [];
  // What is moved leaves its old place free.
  const moved = movedBy(j);
  const freed = [...cleared, ...(moved ? placeOf(moved) : [])];
  const shut = [...tiles, ...first.filter((x) => jobBlocks(g, x)).flatMap((x) => jobTiles(g, x))];
  const left = (t: TileIndex): boolean => (walk(t) || freed.includes(t)) && !shut.includes(t);
  const around = (of: readonly TileIndex[]): TileIndex[] => of.flatMap((t) => FOUR.map(([dx, dy]) => t + dy * width + dx));
  const floors: Set<TileIndex>[] = [];
  for (const t of around(tiles)) if (left(t) && !floors.some((x) => x.has(t))) floors.push(flood(width, [t], left));
  if (floors.length < 2) return [];
  const { cfg, b, d } = g;
  // Each thing by the tiles from which it is within reach.
  const things = [...Object.keys(b.stock), ...Object.keys(b.crops)].map(Number).filter((t) => d.deck[t] === 1).map((t) => [t]);
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    if (goesDown(o) || def.onHull || !(def.bed || def.device || def.fuelStore || def.gearRack || def.rackVolume > 0 || def.tankVolume > 0)) continue;
    const goesTo = first.find((x) => movedBy(x) === o);
    const front = frontOf(def, goesTo ?? o, width);
    const foot = goesTo ? jobTiles(g, goesTo) : placeOf(o);
    things.push(front ? [front.tile] : [...foot, ...around(foot)]);
  }
  const near = things.filter((at) => !driving || at.some((t) => d.inside[t] === 1)).map((at) => floors.map((x) => at.some((t) => x.has(t))));
  return floors.map((floor, i) => ({ floor, loses: near.some((x) => x.some(Boolean) && !x[i]) }));
}

/**
 * Would finishing this job cut an otter off from the rest of the base, or shut it out? That holds for plans, for repairs
 * and for wrecks that are raised, and for those who are down as well.
 */
export function shutsIn(g: Board, j: Job): boolean {
  if (!jobBlocks(g, j)) return false;
  return ways(g).some((driving) => {
    const parts = partsAfter(g, j, driving);
    // Whoever stands on the tiles themselves steps off them, to where nothing is lost.
    return parts.length > 0 && (parts.every((x) => x.loses) || parts.some((x) => x.loses && g.b.otters.some((o) => x.floor.has(o.y * g.d.width + o.x))));
  });
}

/** Would furniture here part the base, such as before the only door? Then the plan is not taken in the first place. */
function partsBase(g: Board, plan: Job): boolean {
  return partsAfter(g, plan, false).some((x) => x.loses);
}

/** Both kinds of ways count on the road: those over the deck now, and those over the ground later. */
function ways(g: Board): boolean[] {
  return g.b.travel.phase === 'anchored' ? [false] : [false, true];
}

/** Floor beside a job's tiles that would be cut off once it is finished. */
export function cutOffBy(g: Board, j: Job): Set<TileIndex> {
  return new Set(ways(g).flatMap((driving) => partsAfter(g, j, driving).flatMap((x) => (x.loses ? [...x.floor] : []))));
}

/** Floor beyond a wall that is finished but for its last step: whoever has nothing to do stays out of there, or it could not be closed. */
export function behindHoles(g: Board): Set<TileIndex> {
  return new Set(g.b.jobs.flatMap((j) => (j.needed > 0 && j.done >= j.needed && jobCloses(g, j) ? [...cutOffBy(g, j)] : [])));
}

/** Why a turret of this kind cannot stand here, or null: every tile that it takes needs its wall. `from` = where the one stands that is brought here, else -1. */
function mountProblem(g: Board, def: string, tile: TileIndex, from = -1): string | null {
  const tiles = inBounds(g.map, tile) ? mountTiles(g, def, tile) : [];
  if (tiles.length === 0) return 'notDeck';
  const problems = tiles.map((t) => bearsProblem(g, t, from));
  const { w = 1, h = 1 } = g.config.buildings[def] ?? {};
  // A large one stands on a block: that it needs a wall would be the wrong reason over a wall.
  if (tiles.length > 1 && !problems.includes('notDeck') && problems.includes('noMountBase')) return `noBlock:${w}x${h}`;
  return problems.find((p) => p !== null) ?? null;
}

/** Why a turret cannot stand on this tile's wall, on the one that is to come, or once the one there has left. */
function bearsProblem(g: Board, tile: TileIndex, from: TileIndex): string | null {
  if (!inBounds(g.map, tile) || g.d.deck[tile] !== 1) return 'notDeck';
  const key = String(tile);
  const carries = (def: string): boolean => g.config.buildings[def]?.mountable === true;
  const mount = mountAt(g, tile);
  if (mount?.wrecked === false && mount.tile !== from && !mountLeaves(g, tile)) return inPlace(g, tile, mount.def);
  if (g.b.jobs.some((j) => j.layer === 'mount' && j.kind !== 'demolish' && jobTiles(g, j).includes(tile) && !yields(j)) || goes(g, 'base', tile)) return 'occupied';
  const plan = g.b.jobs.find((j) => (j.kind === 'build' || j.kind === 'move') && j.layer !== 'mount' && jobTiles(g, j).includes(tile));
  if (plan) return plan.layer !== 'base' ? 'occupied' : carries(plan.def) ? null : 'noMountBase';
  if (wallToCome(g, tile) !== undefined) return null;
  const base = g.map.base[key];
  return base && carries(base.def) ? 'baseWrecked' : 'noMountBase';
}

/** Rims are for walls and doors: nothing else stands there, or grows. */
function onEdge(g: Board, tile: TileIndex): boolean {
  return g.d.outer[tile] === 1 || g.d.edge[tile] === 1;
}

/** Why a rack for a crop cannot stand on a tile. */
export function cropProblem(g: Board, def: string, tile: TileIndex): string | null {
  const { then, gone, same } = replacing(g, 'crop', def, tile);
  // Ordered where it stands, it calls off the other rack that was to come there.
  if (same) return then === g ? 'unchanged' : null;
  // Racks for crops take the place of each other, and of nothing else.
  if (then.b.crops[String(tile)] && !goes(then, 'crop', tile)) return null;
  return floorProblem(then, tile) ?? (onEdge(g, tile) ? 'edge' : null) ?? (gone.length > 0 ? layoutProblem(then, plannedLayout(then), { before: plannedLayout(g) }) : null);
}

/**
 * Rubble of a wall or door: a plan may go on it, and clearing it is part of the work (docs/design/work-goods-building.md,
 * 8.7). In the hull only for what closes it again: a door where a wall has fallen, or a wall for a door.
 */
function isRubble(g: Board, tile: TileIndex, closes: boolean): boolean {
  return g.map.base[String(tile)]?.wrecked === true && (closes || g.d.outer[tile] !== 1);
}

/** Does a fallen door lie here that a line of walls drawn over it leaves a door? A single plan may still take its place. */
export function staysDoor(g: Board, def: string, tile: TileIndex): boolean {
  const base = g.map.base[String(tile)];
  return base?.wrecked === true && g.config.buildings[base.def]?.blocksMove === false && own(g.config.buildings, def)?.blocksMove === true;
}

/** What has to be cleared away before something new stands on these tiles: fallen turrets, walls and doors. A fallen turret stays on a wall that is raised. */
export function rubbleUnder(g: Board, layer: Job['layer'], tiles: readonly TileIndex[]): { layer: 'mount' | 'base'; tile: TileIndex; def: string }[] {
  const out: { layer: 'mount' | 'base'; tile: TileIndex; def: string }[] = [];
  for (const tile of tiles) {
    const base = g.map.base[String(tile)];
    if (layer !== 'mount' && base?.wrecked === false) continue;
    const mount = mountAt(g, tile);
    // A large one lies on several of them, and is cleared whole.
    if (mount?.wrecked && !out.some((x) => x.layer === 'mount' && x.tile === mount.tile)) out.push({ layer: 'mount', tile: mount.tile, def: mount.def });
    if (layer !== 'mount' && base?.wrecked) out.push({ layer: 'base', tile, def: base.def });
  }
  return out;
}

/**
 * A plan for the very building whose rubble lies there is an order to repair it (8.7). For a wall a plan for the turret on
 * it does not matter, for a turret the repair of its wall does not.
 */
export function raisesWreck(g: Board, def: string, tile: TileIndex): boolean {
  const layer = own(g.config.buildings, def)?.layer;
  if (!layer || !inBounds(g.map, tile) || g.d.deck[tile] !== 1) return false;
  const what = g.map[layer][String(tile)];
  if (what?.wrecked !== true || what.def !== def) return false;
  if (layer === 'base') return !hasJob(withJobs(g, g.b.jobs.filter((j) => j.layer !== 'mount')), [tile]);
  const others = withJobs(g, g.b.jobs.filter((j) => j.layer !== 'base' || j.kind !== 'repair'));
  const tiles = mountTiles(g, def, tile);
  return !hasJob(others, tiles, true) && tiles.every((t) => g.map.base[String(t)]?.wrecked === false || g.b.jobs.some((j) => j.kind === 'repair' && j.layer === 'base' && j.tile === t) || raisedAnyway(g, t));
}

/** Is there nothing on an inner deck tile that stays there, and no plan for it? */
function floorProblem(g: Board, tile: TileIndex, except = -1, rubble = false, closes = false): string | null {
  if (!inBounds(g.map, tile) || g.d.deck[tile] !== 1) return 'notDeck';
  const key = String(tile);
  const object = g.d.objectOn[tile] as number;
  if (object >= 0 && object !== except && !objectLeaves(g, object)) return inPlace(g, tile, g.d.objects.get(object)?.def ?? '');
  const crop = g.b.crops[key];
  if (crop && !goes(g, 'crop', tile)) return inPlace(g, tile, crop.def);
  const base = g.map.base[key];
  if (base && !(rubble && isRubble(g, tile, closes)) && !goes(g, 'base', tile)) return inPlace(g, tile, base.def);
  if (claimed(g, tile)) return 'occupied';
  return fronts(g, except).has(tile) ? 'front' : null;
}

/**
 * Is the place before a machine that is to stand like this free floor, and nobody else's? What is ordered away already is
 * waited for (./waiting.ts).
 */
function frontProblem(g: Board, o: { def: string; tile: TileIndex; turned: boolean; flipped: boolean }, except = -1): string | null {
  const def = own(g.cfg.objects, o.def);
  const front = def && frontOf(def, o, g.d.width);
  return front && (floorProblem(g, front.tile, except) !== null || onEdge(g, front.tile)) ? 'front' : null;
}

/** What it costs now: the first of its kind may cost less, as long as none stands or is planned. */
export function priceOf(g: Board, def: string): Goods {
  const object = own(g.cfg.objects, def);
  if (object?.firstCost && !g.b.objects.some((o) => o.def === def) && !g.b.jobs.some((j) => j.kind === 'build' && j.def === def)) return object.firstCost;
  return own(g.cfg.structures, def)?.cost ?? object?.cost ?? own(g.cfg.day.crops, def)?.cost ?? {};
}

/** Why nothing can be hung on this tile of the hull now, or null. A module planned before it is no obstacle. */
function hullProblem(g: Board, tile: TileIndex): string | null {
  const problem = hangProblem(g, tile);
  if (problem) return problem;
  // A plan to mend the wall there is in nobody's way, nor is a turret on it.
  if (g.b.jobs.some((j) => j.tile === tile && j.layer !== 'mount' && j.kind !== 'repair')) return 'occupied';
  return g.b.travel.phase === 'anchored' ? null : 'notAnchored';
}

/** `build.place`: every check. 'unchanged' = this very plan is there already. */
export function buildProblem(now: Board, def: string, tile: TileIndex, turned: boolean, flipped = false): string | null {
  const building = own(now.config.buildings, def);
  const object = own(now.cfg.objects, def);
  if (!object && !(building && own(now.cfg.structures, def))) return 'unknownDef';
  const tiles = object ? footprint(object, tile, turned, now.d.width) : [tile];
  const structure = own(now.cfg.structures, def);
  const { then: g, gone, same } = replacing(now, building?.layer ?? 'object', def, tile, turned, flipped);
  if (same) return 'unchanged';
  if (object && !object.buildable) return 'notBuildable';
  // Before its place is looked at (docs/design/work-goods-building.md, 8.3). Research is asked for only here: what stands goes on.
  if (!isOpen(g, def) && !raisesWreck(g, def, tile)) return 'needsResearch';
  if (raisesWreck(g, def, tile)) {
    if (g.b.jobs.some((j) => j.kind === 'repair' && j.tile === tile && j.layer === (building?.layer ?? 'object'))) return 'repairOrdered';
    return gone.length > 0 && layoutProblem(g, plannedLayout(g), { before: plannedLayout(now) }) !== null ? 'sealsWay' : null;
  }
  if (object?.onHull) return hullProblem(g, tile);
  // No door behind what hangs on the hull.
  if (building?.layer === 'base' && !building.blocksMove && hangsOn(g, tile)) return 'occupied';
  // What stands there already is closed as before: only the plans that give way for it can matter to the ways.
  const raise = raiseProblem(g, def, tile);
  if (raise !== undefined) return raise ?? (gone.length > 0 && layoutProblem(g, plannedLayout(g), { before: plannedLayout(now) }) !== null ? 'sealsWay' : null);
  let problem: string | null;
  if (building?.layer === 'mount') problem = mountProblem(g, def, tile);
  else {
    problem = tiles.map((t) => floorProblem(g, t, -1, true, building?.layer === 'base')).find((p) => p !== null) ?? null;
    if (!problem && object && tiles.some((t) => onEdge(g, t))) problem = 'edge';
    if (!problem && object) problem = frontProblem(g, { def, tile, turned, flipped });
    if (!problem && object?.firingStep && outerNeighbours(g.d, tile).length === 0) problem = 'noOuterWall';
    const blocks = (object ?? building)?.blocksMove === true;
    if (!problem && (blocks || gone.length > 0)) {
      const plan = trial({ kind: 'build', layer: object ? 'object' : 'base', tile, def, turned, flipped });
      problem = layoutProblem(g, plannedLayout(withJobs(g, [...g.b.jobs, plan])), { before: plannedLayout(now), wall: blocks && !object ? tile : -1 }) !== null || (blocks && object && partsBase(g, plan)) ? 'sealsWay' : null;
    }
  }
  return problem;
}

export function mountMoveProblem(now: Board, from: TileIndex, to: TileIndex): string | null {
  const mount = inBounds(now.map, from) ? mountAt(now, from) : null;
  if (!mount) return 'noMount';
  if (mount.wrecked) return 'wrecked';
  const tiles = inBounds(now.map, to) ? mountTiles(now, mount.def, to) : [];
  const g = without(now, replacedBy(now, 'mount', tiles).filter((j) => j.from !== mount.tile));
  if (hasJob(g, mountTiles(g, mount.def, mount.tile), true)) return 'jobHere';
  // A large one may be shifted by less than its own size.
  return mountProblem(g, mount.def, to, to === mount.tile ? -1 : mount.tile);
}

export function objectMoveProblem(now: Board, id: number, tile: TileIndex, turned: boolean, flipped = false): string | null {
  const o = now.b.objects.find((x) => x.id === id);
  if (!o) return 'noObject';
  const def = objectDef(now.cfg, o);
  if (!def.movable) return 'notMovable';
  const g = without(now, replacedBy(now, 'object', footprint(def, tile, turned, now.d.width), def.onHull).filter((j) => j.from !== id));
  if (g.b.jobs.some((j) => j.layer === 'object' && (j.from === id || (j.kind === 'demolish' && j.tile === o.tile)))) return 'jobHere';
  for (const t of footprint(def, tile, turned, g.d.width)) {
    const problem = floorProblem(g, t, id, true);
    if (problem) return problem;
    if (onEdge(g, t)) return 'edge';
  }
  const before = frontProblem(g, { def: o.def, tile, turned, flipped }, id);
  if (before) return before;
  if (def.firingStep && outerNeighbours(g.d, tile).length === 0) return 'noOuterWall';
  const plan = trial({ kind: 'move', layer: 'object', tile, def: o.def, turned, flipped, from: id });
  return layoutProblem(g, plannedLayout(withJobs(g, [...g.b.jobs, plan])), { before: plannedLayout(now) }) ?? (def.blocksMove && partsBase(g, plan) ? 'sealsWay' : null);
}

export interface DemolishTarget {
  layer: Job['layer'];
  def: string;
  tile: TileIndex;
  wrecked: boolean;
}

/** What demolishing this tile would take down: the turret, then furniture, then an inner wall or door; on the ground, what hangs before the hull there. */
export function demolishTarget(g: Board, tile: TileIndex): DemolishTarget | string {
  if (!inBounds(g.map, tile)) return 'empty';
  const key = String(tile);
  const mount = mountAt(g, tile);
  const base = g.map.base[key];
  const outside = g.d.deck[tile] !== 1;
  const object = outside ? hungBefore(g, tile) : g.b.objects.find((o) => o.id === g.d.objectOn[tile]);
  const crop = g.b.crops[key];
  if (!mount && !base && !object && !crop) return 'empty';
  if (g.b.jobs.some((j) => j.kind === 'demolish' && jobTiles(g, j).includes(tile))) return 'demolishOrdered';
  // A module planned over what hangs there does not keep it.
  if ((!outside && hasJob(g, mount ? mountTiles(g, mount.def, mount.tile) : [tile], mount !== null)) || (object && g.b.jobs.some((j) => j.layer === 'object' && j.from === object.id))) return 'jobHere';
  if (mount) return { layer: 'mount', def: mount.def, tile: mount.tile, wrecked: mount.wrecked };
  if (object) {
    const def = objectDef(g.cfg, object);
    if (!def.buildable) return 'notBuildable';
    const leaving = (x: DeckObject): boolean => g.b.jobs.some((j) => j.kind === 'demolish' && j.layer === 'object' && j.tile === x.tile);
    if (def.needed && !g.b.objects.some((x) => x !== object && x.def === object.def && !leaving(x))) return 'lastOne';
    return { layer: 'object', def: object.def, tile: object.tile, wrecked: false };
  }
  if (crop) return { layer: 'crop', def: crop.def, tile, wrecked: false };
  if (g.d.outer[tile] === 1) return 'outerWall';
  return base ? { layer: 'base', def: base.def, tile, wrecked: base.wrecked } : 'empty';
}

/**
 * What a turret kind on this wall, or an otter on a firing step here, could shoot at: every tile in range and in sight
 * (for arc fire: of anyone on the machine's side) where a monster can stand. For a flame all that it can heat; `within` = only
 * so many tiles away.
 */
export function coverage(g: Board, def: string, tile: TileIndex, within = Infinity): TileIndex[] {
  const step = own(g.cfg.objects, def)?.firingStep === true;
  const weapon = own(g.cfg.weapons, step ? g.cfg.otter.weapon : def);
  if (!weapon || !inBounds(g.map, tile)) return [];
  const { d } = g;
  const from = step ? [tile, ...outerNeighbours(d, tile)] : g.config.buildings[def] ? [gunEye(d, g.config, def, tile)] : eyes(d, g.b, g.cfg, tile);
  if (weapon.fire === 'arc') from.push(...allEyes(g));
  const { x, y } = middleOf(g, def, tile);
  const out: TileIndex[] = [];
  const far = Math.min(reachOf(weapon), within);
  for (let ty = Math.max(0, Math.ceil(y - far)); ty <= Math.min(d.height - 1, y + far); ty++) {
    for (let tx = Math.max(0, Math.ceil(x - far)); tx <= Math.min(d.width - 1, x + far); tx++) {
      const d2 = (tx - x) * (tx - x) + (ty - y) * (ty - y);
      const t = ty * d.width + tx;
      if (d2 > far * far || d2 < weapon.minRange * weapon.minRange || d.ground[t] !== 1) continue;
      if (from.some((v) => seen(d, v, t))) out.push(t);
    }
  }
  return out;
}
