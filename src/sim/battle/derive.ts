/**
 * Derived data of a battle: who can walk and see where, the strike places around the machine, the two flow
 * fields, and lookup tables of the monsters. Never saved or hashed; a pure function of the world.
 *
 * `refresh` brings the walls-and-furniture part up to date after any edit of the map or the deck objects;
 * `indexMonsters` rebuilds the monster tables and runs at the start of every tick. The flow fields are
 * recomputed at the start of a tick only (src/sim/battle/monsters.ts), so a loaded game walks the same way.
 */
import type { BattleConfig, DeckObjectDef, GameConfig, TerrainDef } from '../../config';
import { blocksSight } from '../map/tiles';
import type { MapState, TileIndex } from '../map/types';
import { STRAIGHT_STEP } from '../pathfinding/types';
import { eachBunkerTile } from './bunker';
import { NO_BREAKING, computeField, createField, type FlowField } from './field';
import { seesTile, type SightBlocks } from './sight';
import { eachFieldTile, eachLodeTile, eachStanding, nothingKnown, type Known } from './terrain';
import type { BattleState, DeckObject, Joined, Monster } from './types';

/** A tile outside from which an outer wall can be struck, with the tiles of the crowd behind the striker. */
export interface OuterPlace {
  /** `StrikePlace.id`. */
  id: string;
  tile: TileIndex;
  wall: TileIndex;
  /** Crowd tiles in filling order: the near row first, from the middle outward. */
  fan: TileIndex[];
}

export interface BattleDerived {
  /** The world's seed: the ground comes from it. */
  seed: number;
  width: number;
  height: number;
  /** The `MapState.rev` and `BattleState.objectsRev` the data below matches. */
  mapRev: number;
  objectsRev: number;
  /** The modules the data below was laid out for (`shapeOf`). */
  shape: string;
  /** The smallest rectangle of the map around all modules. */
  box: Box;
  /** 1 = a tile of a module. */
  deck: Uint8Array;
  /** 1 = a tile of the closed part: the first module, and others once walls have closed them. */
  inside: Uint8Array;
  /** 1 = a tile of the hull: on the rim of the closed part. */
  outer: Uint8Array;
  /** 1 = a tile on the rim of the whole deck. */
  edge: Uint8Array;
  /** The rooms of the closed-in part, and by tile the place of its room in that list (-1 = none). */
  rooms: Room[];
  roomOn: Int32Array;
  /** 1 = ground that the deck closes in all around (`enclosedBy`): nobody gets there. */
  enclosed: Uint8Array;
  /** 1 = where monsters walk that have not broken in: the ground, and the open part of the deck. */
  outWalk: Uint8Array;
  /** 1 = a monster can stand here (otters ignored): outside ground, floor, rubble, open doors. */
  ground: Uint8Array;
  /** `ground` without the tiles otters stand on; brought up to date with the inside field. */
  inWalk: Uint8Array;
  /** 1 = an intact wall or closed door. */
  breakable: Uint8Array;
  /** What stands on the ground outside as it lies now: 0 = nothing, else 1 + the place of its kind in `BattleConfig.terrain` (`landAt`). */
  land: Uint8Array;
  /** 1 = a field of shale, under the machine too. */
  field: Uint8Array;
  /** Tiles of the bunkers on the ground (./bunker.ts). */
  bunker: Set<TileIndex>;
  /** 1 = a great lode, also where it is dug out. Only for the picture. */
  lode: Uint8Array;
  /** 1 = blocks sight. */
  sight: Uint8Array;
  /** Id of the object covering a tile, or -1. */
  objectOn: Int32Array;
  /** Deck objects by id. */
  objects: Map<number, DeckObject>;
  /** The places before the machines that stand, in the order of the objects. */
  fronts: { id: number; tile: TileIndex }[];
  /** What has been counted already, while nobody changes anything (./battle.ts, `counted`). Null = count anew every time. */
  counts: Map<string, unknown> | null;
  /** What was worked out about the ground so far; it never changes (./terrain.ts). */
  known: Known;
  outerPlaces: OuterPlace[];
  placeBy: Map<string, OuterPlace>;
  placesAt: Map<TileIndex, OuterPlace[]>;
  fansAt: Map<TileIndex, OuterPlace[]>;
  /** Walking costs on the ground around places that monsters have drawn (gate.ts), until that ground changes. */
  around: Map<TileIndex, Near>;
  /** Id of the monster standing on (or having reserved) a tile, or -1. */
  standing: Int32Array;
  stood: TileIndex[];
  byId: Map<number, Monster>;
  /** Cost to the nearest place with room at an outer wall. */
  outField: FlowField;
  outStale: boolean;
  /** How many free places the last search for places at the walls started from. */
  outGoals: number;
  /** Cost to the nearest tile next to an otter. */
  inField: FlowField;
  inStale: boolean;
  /** The same for free tiles beside otters. */
  inGoals: number;
  /** For one-off distances (holes). */
  scratch: FlowField;
  /** Walking cost from the edge of the machine outward; made when the first raid needs it. */
  hull: FlowField | null;
  /** Up to which cost `hull` is worked out. */
  hullTo: number;
  /** Sight already worked out, by viewer tile: `viewStamp * 2 + seen` per target tile. */
  views: Map<TileIndex, Int32Array>;
  /** The same past what stands on the machine alone, as if the ground were bare: `hullStamp * 2 + seen`. It holds while the machine drives. */
  hullViews: Map<TileIndex, Int32Array>;
  /** The ways in which guns stand that see differently from somebody on their tile: how many tiles they take, and whether over the outer wall. */
  stands: { w: number; h: number; overLine: boolean }[];
  viewStamp: number;
  hullStamp: number;
  /** The last tiles of the machine that began or ceased to block sight, and the `hullStamp` from which on they did. An answer older than `hullFrom` is not worth keeping. */
  hullTurns: { tile: TileIndex; stamp: number }[];
  hullFrom: number;
  /** What `sight` was when the two stamps were made, and the shape of the deck; `sightStale` = it may have changed since. */
  sightWas: Uint8Array;
  sightShape: string;
  sightStale: boolean;
  /** How many tiles outside block sight, from the corner of the map up to each corner of a tile: so the rocks in any rectangle are counted at once. */
  rocks: Int32Array;
  /** The tiles of the outer wall that such a gun looks over, by viewer, as of the `hullStamp` they were worked out at. */
  lines: Map<TileIndex, { stamp: number; tiles: Set<TileIndex> }>;
  /** What a shell on each tile would hit, for the mortars that aim in one tick (`countHits` in ./guns.ts). */
  aim: { of: readonly Monster[] | null; blast: number; hits: Int32Array; shelled: Int32Array };
  /** The floor that hangs together with the generator (`mainDeck` in ./ways.ts); null = to be looked at anew. */
  main: { floor: ReadonlySet<TileIndex>; whole: boolean } | null;
  /** The same as far as locked doors let one go. */
  free: { floor: ReadonlySet<TileIndex>; whole: boolean } | null;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An area closed in by walls and doors. The heart counts as a wall. */
export interface Room {
  tiles: TileIndex[];
  /** Tags of what counts in it. */
  has: string[];
  /** Its use (`DayConfig.rooms`), or ''. */
  use: string;
}

/** Where the modules lie. */
export type Modules = Pick<BattleState, 'deck' | 'joined'>;

/** Every module, the first one first. */
export function modulesOf(b: Modules): Joined[] {
  return [{ x: b.deck.x, y: b.deck.y, closed: true }, ...b.joined];
}

/** Does a module lie there, or one that is closed, as the first one always is? Asked so often that no list is made of them. */
function covered({ deck, joined }: Modules, closed: boolean, x: number, y: number): boolean {
  const { size } = deck;
  if (x >= deck.x && y >= deck.y && x < deck.x + size && y < deck.y + size) return true;
  for (const m of joined) if ((m.closed || !closed) && x >= m.x && y >= m.y && x < m.x + size && y < m.y + size) return true;
  return false;
}

function onRim(b: Modules, closed: boolean, width: number, tile: TileIndex): boolean {
  const x = tile % width;
  const y = Math.floor(tile / width);
  return covered(b, closed, x, y) && !(covered(b, closed, x + 1, y) && covered(b, closed, x - 1, y) && covered(b, closed, x, y + 1) && covered(b, closed, x, y - 1));
}

export function onDeck(b: Modules, width: number, tile: TileIndex): boolean {
  return covered(b, false, tile % width, Math.floor(tile / width));
}

/** Is the tile in the part that has a hull? The first module always has one, however broken; others lie open until walls and doors have closed them. */
export function isInside(b: Modules, width: number, tile: TileIndex): boolean {
  return covered(b, true, tile % width, Math.floor(tile / width));
}

/** Is the tile on the rim of the whole deck? */
export function isEdgeTile(b: Modules, width: number, tile: TileIndex): boolean {
  return onRim(b, false, width, tile);
}

/** Modules beyond those a run starts with: only they burn more, and call more raids [director 2026-12-23]. */
export function addedModules(cfg: BattleConfig, b: Modules): number {
  return Math.max(0, b.joined.length - cfg.start.modules.length);
}

/**
 * Ground from which one cannot walk to the edge of the map because the deck is all around, in ascending order: four modules
 * can stand like a pinwheel around a hole. Diagonal steps need both sides free, so four sides will do.
 */
export function enclosedBy(b: Modules, width: number): TileIndex[] {
  const { size } = b.deck;
  const all = modulesOf(b);
  // Fewer squares of one size never close anything in (./pinwheel.test.ts).
  if (all.length < 4) return [];
  // With a rim of ground around them, where the search begins.
  const { x, y, w, h } = boxOf(b);
  const [wide, high] = [w + 2, h + 2];
  // 0 = ground nobody has got to.
  const seen = new Uint8Array(wide * high);
  for (const m of all) for (let i = 0; i < size * size; i++) seen[(m.y - y + 1 + Math.floor(i / size)) * wide + m.x - x + 1 + (i % size)] = 1;
  const queue = [0];
  seen[0] = 1;
  for (const from of queue) {
    for (const [dx, dy] of FOUR) {
      const lx = (from % wide) + dx;
      const ly = Math.floor(from / wide) + dy;
      const next = ly * wide + lx;
      if (lx < 0 || ly < 0 || lx >= wide || ly >= high || seen[next] === 1) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return [...seen.keys()].filter((i) => seen[i] === 0).map((i) => (y - 1 + Math.floor(i / wide)) * width + x - 1 + (i % wide));
}

function shapeOf(b: BattleState): string {
  return modulesOf(b).map((m) => `${m.x},${m.y},${m.closed}`).join(';');
}

export function boxOf(b: Modules): Box {
  const all = modulesOf(b);
  const x = Math.min(...all.map((m) => m.x));
  const y = Math.min(...all.map((m) => m.y));
  return { x, y, w: Math.max(...all.map((m) => m.x)) + b.deck.size - x, h: Math.max(...all.map((m) => m.y)) + b.deck.size - y };
}

export function objectDef(config: BattleConfig, o: DeckObject): DeckObjectDef {
  return config.objects[o.def] as DeckObjectDef;
}

/** Tiles covered by an object standing at `tile`. */
export function footprint(def: DeckObjectDef, tile: TileIndex, turned: boolean, width: number): TileIndex[] {
  const w = turned ? def.h : def.w;
  const h = turned ? def.w : def.h;
  const out: TileIndex[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(tile + y * width + x);
  return out;
}

/** The tile before a machine where an otter stands to work, and the way from the machine to it: that side is its front. */
export interface Front {
  tile: TileIndex;
  dx: number;
  dy: number;
}

/** Where a machine standing (or planned) like this has its front, or null when any side serves. */
export function frontOf(def: DeckObjectDef, o: { tile: TileIndex; turned: boolean; flipped: boolean }, width: number): Front | null {
  if (!def.front) return null;
  let { x, y } = def.front;
  let [w, h] = [def.w, def.h];
  // Clockwise, a quarter at a time.
  for (let quarters = (o.turned ? 1 : 0) + (o.flipped ? 2 : 0); quarters > 0; quarters--) {
    [x, y] = [h - 1 - y, x];
    [w, h] = [h, w];
  }
  return { tile: o.tile + y * width + x, dx: x < 0 ? -1 : x >= w ? 1 : 0, dy: y < 0 ? -1 : y >= h ? 1 : 0 };
}

/** Is the tile part of the hull: on the rim of the closed part, where the outer walls stand? */
export function isOuterTile(b: Modules, width: number, tile: TileIndex): boolean {
  return onRim(b, true, width, tile);
}

export const FOUR: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function buildBattleDerived(map: MapState, b: BattleState, config: GameConfig, seed: number): BattleDerived {
  const { width, height } = map;
  const n = width * height;
  const d: BattleDerived = {
    seed,
    width,
    height,
    mapRev: -1,
    objectsRev: -1,
    shape: '',
    box: boxOf(b),
    deck: new Uint8Array(n),
    inside: new Uint8Array(n),
    outer: new Uint8Array(n),
    edge: new Uint8Array(n),
    rooms: [],
    roomOn: new Int32Array(n).fill(-1),
    enclosed: new Uint8Array(n),
    outWalk: new Uint8Array(n),
    ground: new Uint8Array(n),
    inWalk: new Uint8Array(n),
    breakable: new Uint8Array(n),
    land: new Uint8Array(n),
    field: new Uint8Array(n),
    bunker: new Set(),
    lode: new Uint8Array(n),
    sight: new Uint8Array(n),
    objectOn: new Int32Array(n).fill(-1),
    objects: new Map(),
    fronts: [],
    counts: null,
    known: nothingKnown(),
    outerPlaces: [],
    placeBy: new Map(),
    placesAt: new Map(),
    fansAt: new Map(),
    around: new Map(),
    standing: new Int32Array(n).fill(-1),
    stood: [],
    byId: new Map(),
    outField: createField(width, height),
    outStale: true,
    outGoals: 0,
    inField: createField(width, height),
    inStale: true,
    inGoals: 0,
    scratch: createField(width, height),
    hull: null,
    hullTo: 0,
    views: new Map(),
    stands: [],
    lines: new Map(),
    viewStamp: 0,
    hullViews: new Map(),
    hullStamp: 0,
    hullTurns: [],
    hullFrom: 0,
    sightWas: new Uint8Array(n),
    sightShape: '',
    sightStale: true,
    rocks: new Int32Array((width + 1) * (height + 1)),
    aim: { of: null, blast: 0, hits: new Int32Array(0), shelled: new Int32Array(0) },
    main: null,
    free: null,
  };
  refresh(d, map, b, config);
  indexMonsters(d, b);
  return d;
}

/** Lays out the modules, after one was joined or closed. */
function layDeck(d: BattleDerived, b: BattleState, config: GameConfig): void {
  d.shape = shapeOf(b);
  d.box = boxOf(b);
  const all = modulesOf(b);
  const { width } = d;
  for (const m of all) {
    for (let y = m.y; y < m.y + b.deck.size; y++) {
      for (let x = m.x; x < m.x + b.deck.size; x++) {
        const t = y * width + x;
        d.deck[t] = 1;
        d.land[t] = 0;
        d.inside[t] = m.closed ? 1 : 0;
        if (m.closed) d.outWalk[t] = 0;
        d.outer[t] = onRim(b, true, width, t) ? 1 : 0;
        d.edge[t] = onRim(b, false, width, t) ? 1 : 0;
      }
    }
  }
  d.enclosed.fill(0);
  for (const t of enclosedBy(b, width)) d.enclosed[t] = 1;
  layGround(d, b, config);
}

/** Where walls can be struck from: outside the hull, and around every wall on the open part. */
function layPlaces(d: BattleDerived, map: MapState, b: BattleState, config: GameConfig): void {
  d.outerPlaces = [];
  d.placeBy.clear();
  d.placesAt.clear();
  d.fansAt.clear();
  d.around.clear();
  const { width, outWalk } = d;
  eachDeckTile(d, (t) => {
    if (d.outer[t] !== 1 && (d.inside[t] === 1 || !map.base[String(t)])) return;
    for (const [dx, dy] of FOUR) {
      const tile = t + dy * width + dx;
      if (outWalk[tile] !== 1) continue;
      const place: OuterPlace = { id: placeId(tile, t), tile, wall: t, fan: crowdTiles(config.battle.push.rows, tile, t, width, (x) => outWalk[x] === 1) };
      d.outerPlaces.push(place);
      d.placeBy.set(place.id, place);
      push(d.placesAt, tile, place);
      for (const f of place.fan) push(d.fansAt, f, place);
    }
  });
}

/** Every deck tile in ascending order. */
export function eachDeckTile(d: { deck: Uint8Array; box: Box; width: number }, visit: (t: TileIndex) => void): void {
  const { x, y, w, h } = d.box;
  for (let ty = y; ty < y + h; ty++) for (let t = ty * d.width + x; t < ty * d.width + x + w; t++) if (d.deck[t] === 1) visit(t);
}

/** Finds the rooms and what they are used for (docs/design/body-rooms-care.md, 9). */
function layRooms(d: BattleDerived, map: MapState, b: BattleState, config: GameConfig): void {
  const { width } = d;
  const wall = (t: TileIndex): boolean => {
    const base = map.base[String(t)];
    if (base && !base.wrecked && config.buildings[base.def]?.roomBoundary) return true;
    const o = d.objects.get(d.objectOn[t] as number);
    return o !== undefined && objectDef(config.battle, o).fuelStore;
  };
  d.rooms = [];
  d.roomOn.fill(-1);
  const seenBefore = new Set<TileIndex>();
  eachDeckTile(d, (start) => {
    if (seenBefore.has(start) || wall(start)) return;
    const tiles = [start];
    seenBefore.add(start);
    let open = false;
    for (const t of tiles) {
      for (const [dx, dy] of FOUR) {
        const n = t + dy * width + dx;
        if (d.deck[n] !== 1) open = true;
        else if (!seenBefore.has(n) && !wall(n)) {
          seenBefore.add(n);
          tiles.push(n);
        }
      }
    }
    if (open) return;
    const room: Room = { tiles, has: [], use: '' };
    for (const o of b.objects) if (tiles.includes(o.tile)) room.has.push(objectDef(config.battle, o).roomTag);
    for (const key of Object.keys(b.crops)) if (tiles.includes(Number(key))) room.has.push('crop');
    room.has = room.has.filter((tag) => tag !== '');
    for (const [use, r] of Object.entries(config.battle.day.rooms)) {
      if (room.has.length >= r.least && (r.most === 0 || room.has.length <= r.most) && room.has.every((tag) => tag === r.tag)) room.use = use;
    }
    for (const t of tiles) d.roomOn[t] = d.rooms.length;
    d.rooms.push(room);
  });
}

/**
 * What keeps a place from being a room of use, the one thing that comes first (docs/design/body-rooms-care.md, 9.12).
 * `from` = the tile of the place that lies against the wreck, so it says on which side of the place that is.
 */
export type RoomLack = { why: 'bare' } | { why: 'beds'; n: number } | { why: 'thing'; tag: string; use: string } | { why: 'wreck'; tile: TileIndex; from: TileIndex };

export function roomLack(d: BattleDerived, map: MapState, config: GameConfig, tile: TileIndex): RoomLack | null {
  const room = roomAt(d, tile);
  if (room) {
    if (room.use !== '') return null;
    const uses = Object.entries(config.battle.day.rooms);
    // What it comes nearest to: the use whose own things are in it.
    const near = uses.find(([, r]) => room.has.includes(r.tag));
    if (!near) return { why: 'bare' };
    const other = room.has.find((tag) => tag !== near[1].tag);
    return other ? { why: 'thing', tag: other, use: near[0] } : { why: 'beds', n: room.has.length };
  }
  if (d.deck[tile] !== 1 || map.base[String(tile)]) return null;
  // Open: would it be closed if every wreck still stood?
  const seen = new Set([tile]);
  let wreck = -1;
  let from = -1;
  for (const t of seen) {
    for (const [dx, dy] of FOUR) {
      const n = t + dy * d.width + dx;
      if (d.deck[n] !== 1) return null;
      const base = map.base[String(n)];
      const fuelStore = d.objects.get(d.objectOn[n] as number);
      if (base && config.buildings[base.def]?.roomBoundary) {
        if (base.wrecked && (wreck < 0 || n < wreck)) [wreck, from] = [n, t];
      } else if (!fuelStore || !objectDef(config.battle, fuelStore).fuelStore) seen.add(n);
    }
  }
  return wreck < 0 ? null : { why: 'wreck', tile: wreck, from };
}

/** The room of a tile, or undefined. */
export function roomAt(d: BattleDerived, tile: TileIndex): Room | undefined {
  return d.rooms[d.roomOn[tile] as number];
}

export function placeId(tile: TileIndex, wall: TileIndex): string {
  return `${tile}:${wall}`;
}

/** Crowd tiles behind a striker on `tile` facing `wall`, in filling order. `open` says which tiles count. */
export function crowdTiles(rows: readonly number[], tile: TileIndex, wall: TileIndex, width: number, open: (t: TileIndex) => boolean): TileIndex[] {
  const back = tile - wall;
  const along = back === 1 || back === -1 ? width : 1;
  const out: TileIndex[] = [];
  rows.forEach((count, r) => {
    const middle = tile + back * (r + 1);
    out.push(middle);
    for (let k = 1; k <= (count - 1) / 2; k++) out.push(middle - k * along, middle + k * along);
  });
  return out.filter(open);
}

/** Rows between a tile of a crowd and the wall it pushes at. */
export function rowOf(place: { tile: TileIndex; wall: TileIndex }, tile: TileIndex, width: number): number {
  const across = Math.abs(place.tile - place.wall) === 1;
  return across ? Math.abs((tile % width) - (place.wall % width)) : Math.abs(Math.floor(tile / width) - Math.floor(place.wall / width));
}

function push<K, V>(into: Map<K, V[]>, key: K, value: V): void {
  const list = into.get(key);
  if (list) list.push(value);
  else into.set(key, [value]);
}

/** What stands on a tile outside, or undefined. */
export function landAt(d: BattleDerived, config: BattleConfig, tile: TileIndex): TerrainDef | undefined {
  const kind = d.land[tile] ?? 0;
  return kind > 0 ? Object.values(config.terrain)[kind - 1] : undefined;
}

/** Lays out the ground around the machine as it lies now. Call it whenever it has moved on or a tile was dug out. */
export function layGround(d: BattleDerived, b: BattleState, config: GameConfig): void {
  const { width, height, outWalk, ground, sight, land } = d;
  const { terrain } = config.battle;
  const kinds = Object.keys(terrain);
  for (let t = 0; t < land.length; t++) {
    if (land[t] === 0) continue;
    land[t] = 0;
    if (d.deck[t] !== 1) sight[t] = 0;
  }
  for (const t of d.bunker) if (d.deck[t] !== 1) sight[t] = 0;
  d.bunker.clear();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = y * width + x;
      if (d.deck[t] === 1) continue;
      const open = x > 0 && y > 0 && x < width - 1 && y < height - 1 && d.enclosed[t] !== 1 ? 1 : 0;
      outWalk[t] = open;
      ground[t] = open;
    }
  }
  eachStanding(config.battle, d.seed, b, width, height, (t, id) => {
    // A vein under the machine is still there when it has moved on.
    if (d.deck[t] === 1) return;
    land[t] = 1 + kinds.indexOf(id);
    if (terrain[id]?.blocksMove) {
      outWalk[t] = 0;
      ground[t] = 0;
    }
    if (terrain[id]?.blocksSight) sight[t] = 1;
  }, d.known);
  eachBunkerTile(config.battle, b, width, height, (t) => {
    if (d.deck[t] === 1) return;
    d.bunker.add(t);
    outWalk[t] = 0;
    ground[t] = 0;
    sight[t] = 1;
  });
  d.lode.fill(0);
  eachLodeTile(config.battle, d.seed, b, width, { x0: 0, y0: 0, x1: width, y1: height }, (t) => {
    d.lode[t] = 1;
  }, d.known);
  d.field.fill(0);
  eachFieldTile(config.battle, d.seed, b, width, height, (t) => {
    d.field[t] = 1;
  }, d.known);
  d.outStale = true;
  d.inStale = true;
  d.hull = null;
  d.around.clear();
  d.sightStale = true;
}

/** Brings passability, sight and object lookups up to date after an edit. */
export function refresh(d: BattleDerived, map: MapState, b: BattleState, config: GameConfig): void {
  if (d.mapRev === map.rev && d.objectsRev === b.objectsRev) return;
  d.mapRev = map.rev;
  d.objectsRev = b.objectsRev;
  d.main = null;
  d.free = null;
  d.outStale = true;
  d.inStale = true;
  d.sightStale = true;
  const { width } = d;
  const reshaped = d.shape !== shapeOf(b);
  if (reshaped) layDeck(d, b, config);
  eachDeckTile(d, (t) => {
    const base = map.base[String(t)];
    const record = base ? config.buildings[base.def] : undefined;
    const shut = base !== undefined && record !== undefined && !base.wrecked && (record.blocksMove || (base.door !== null && !base.door.open));
    d.ground[t] = shut ? 0 : 1;
    d.breakable[t] = shut ? 1 : 0;
    d.sight[t] = blocksSight(map, config, t) ? 1 : 0;
    d.objectOn[t] = -1;
  });
  d.objects.clear();
  d.fronts.length = 0;
  for (const o of b.objects) {
    d.objects.set(o.id, o);
    const def = objectDef(config.battle, o);
    const front = frontOf(def, o, width);
    if (front) d.fronts.push({ id: o.id, tile: front.tile });
    for (const t of footprint(def, o.tile, o.turned, width)) {
      d.objectOn[t] = o.id;
      if (def.blocksMove) d.ground[t] = 0;
      if (def.blocksSight) d.sight[t] = 1;
    }
  }
  const open = b.joined.some((m) => !m.closed);
  if (open) eachDeckTile(d, (t) => (d.outWalk[t] = d.inside[t] === 1 ? 0 : (d.ground[t] as number)));
  if (open) d.hull = null;
  if (reshaped || open) layPlaces(d, map, b, config);
  layRooms(d, map, b, config);
}

/** Rebuilds the monster tables from the state. */
export function indexMonsters(d: BattleDerived, b: BattleState): void {
  for (const t of d.stood) d.standing[t] = -1;
  d.stood.length = 0;
  d.byId.clear();
  for (const m of b.monsters) {
    d.byId.set(m.id, m);
    if (m.role === 'strike' || m.role === 'push' || m.role === 'otter') occupy(d, m.y * d.width + m.x, m.id);
    else if (m.role === 'toCrowd') occupy(d, m.crowdTile, m.id);
  }
}

export function occupy(d: BattleDerived, tile: TileIndex, id: number): void {
  d.standing[tile] = id;
  d.stood.push(tile);
}

/** Walking cost from the tiles outside to the edge of the machine, for all from which it is `upTo` at most. */
export function hullField(d: BattleDerived, upTo: number): FlowField {
  if (!d.hull || d.hullTo < upTo) {
    d.hull ??= createField(d.width, d.height);
    d.hullTo = upTo;
    computeField(d.hull, { walk: d.outWalk, breakable: null, breakCost: NO_BREAKING, goals: d.outerPlaces.map((p) => p.tile), needs: null, upTo });
  }
  return d.hull;
}

/** Walking costs to one tile, in a rectangle of the map that holds all that are known. */
export interface Near {
  /** None dearer than this is known. */
  upTo: number;
  box: Box;
  /** Row by row, -1 = not known. */
  costs: Int32Array;
}

/** What it costs from a tile, or -1. */
export function nearCost({ box, costs }: Near, width: number, tile: TileIndex): number {
  const [x, y] = [(tile % width) - box.x, Math.floor(tile / width) - box.y];
  return x < 0 || y < 0 || x >= box.w || y >= box.h ? -1 : (costs[y * box.w + x] as number);
}

/**
 * Walking costs to a tile over outside ground, for whoever stands on `from`, but none above `most`: all that are lower than
 * its own are there. Worked out as far as it probably takes (`guess`), and all the way only when that was not enough.
 */
export function around(d: BattleDerived, tile: TileIndex, from: TileIndex, guess: number, most: number): Near {
  const { width, scratch: f } = d;
  let known = d.around.get(tile);
  while (!known || (known.upTo < most && nearCost(known, width, from) < 0)) {
    const upTo = known && known.upTo >= guess ? most : Math.min(guess, most);
    computeField(f, { walk: d.outWalk, breakable: null, breakCost: NO_BREAKING, goals: [tile], needs: null, upTo });
    const far = Math.floor(upTo / STRAIGHT_STEP);
    const [cx, cy] = [tile % width, Math.floor(tile / width)];
    const box = { x: cx - far, y: cy - far, w: 2 * far + 1, h: 2 * far + 1 };
    const costs = new Int32Array(box.w * box.h).fill(-1);
    for (const t of f.touched) {
      const cost = f.cost[t] as number;
      if (cost <= upTo && f.settled[t] === f.version) costs[(Math.floor(t / width) - box.y) * box.w + (t % width) - box.x] = cost;
    }
    known = { upTo, box, costs };
    d.around.set(tile, known);
  }
  return known;
}

/** Finds out what has changed of all that blocks sight: nothing, the ground only, as with every tile the machine drives, or the machine. */
function lookAround(d: BattleDerived): void {
  const { width, height, sight, sightWas, deck, rocks } = d;
  const reshaped = d.sightShape !== d.shape;
  const turned: TileIndex[] = [];
  let any = reshaped;
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const t = y * width + x;
      const is = sight[t] as number;
      if (is !== sightWas[t]) {
        any = true;
        if (deck[t] === 1) turned.push(t);
        sightWas[t] = is;
      }
      if (is === 1 && deck[t] !== 1) row++;
      rocks[(y + 1) * (width + 1) + x + 1] = (rocks[y * (width + 1) + x + 1] as number) + row;
    }
  }
  d.sightShape = d.shape;
  d.sightStale = false;
  if (any) d.viewStamp++;
  if (!reshaped && turned.length === 0) return;
  d.hullStamp++;
  for (const tile of turned) d.hullTurns.push({ tile, stamp: d.hullStamp });
  if (reshaped) d.hullTurns.length = 0;
  for (const { stamp } of d.hullTurns.splice(0, d.hullTurns.length - TURNS)) d.hullFrom = stamp;
  if (reshaped) d.hullFrom = d.hullStamp;
}

/** So many turned tiles are held against an old answer; to look anew costs about as much as a few dozen. */
const TURNS = 24;

/** So many tiles long is a piece of a line of sight for which the rocks around it are counted. */
const PIECE = 4;
/** So far beside the line between two middles `seesTile` asks for tiles, with half of the shooter's own size on top: the tile beside it, and the one across its corner. */
const BESIDE = 2;

/** Does an answer that was found at this `hullStamp` still hold? It does where nothing has turned near the way between the two since then. */
function holds({ width, hullTurns, hullFrom }: BattleDerived, stamp: number, sx: number, sy: number, tx: number, ty: number, size: number): boolean {
  if (stamp < hullFrom) return false;
  const [dx, dy] = [tx - sx, ty - sy];
  const wide = BESIDE + size / 2;
  for (let i = hullTurns.length - 1; i >= 0; i--) {
    const turn = hullTurns[i]!;
    if (turn.stamp <= stamp) return true;
    const x = (turn.tile % width) - sx;
    const y = Math.floor(turn.tile / width) - sy;
    // Does the straight way touch the square around that tile?
    if (x < Math.min(0, dx) - wide || x > Math.max(0, dx) + wide || y < Math.min(0, dy) - wide || y > Math.max(0, dy) + wide) continue;
    if (Math.abs(x * dy - y * dx) <= wide * (Math.abs(dx) + Math.abs(dy))) return false;
  }
  return true;
}

/** Is there nothing outside that could stand between the two? They may be told no though nothing does, never yes though something does. */
function bareGround({ width, height, rocks }: BattleDerived, sx: number, sy: number, tx: number, ty: number, size: number): boolean {
  const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(tx - sx), Math.abs(ty - sy)) / PIECE));
  const wide = BESIDE + size / 2;
  for (let i = 0; i < pieces; i++) {
    const [ax, ay] = [sx + ((tx - sx) * i) / pieces, sy + ((ty - sy) * i) / pieces];
    const [bx, by] = [sx + ((tx - sx) * (i + 1)) / pieces, sy + ((ty - sy) * (i + 1)) / pieces];
    const x0 = Math.min(width, Math.max(0, Math.floor(Math.min(ax, bx) - wide)));
    const y0 = Math.min(height, Math.max(0, Math.floor(Math.min(ay, by) - wide)));
    const x1 = Math.min(width, Math.max(0, Math.ceil(Math.max(ax, bx) + wide) + 1));
    const y1 = Math.min(height, Math.max(0, Math.ceil(Math.max(ay, by) + wide) + 1));
    const w = width + 1;
    if ((rocks[y1 * w + x1] as number) - (rocks[y0 * w + x1] as number) - (rocks[y1 * w + x0] as number) + (rocks[y0 * w + x0] as number) > 0) return false;
  }
  return true;
}

function viewOf(d: BattleDerived, views: Map<TileIndex, Int32Array>, viewer: TileIndex): Int32Array {
  let view = views.get(viewer);
  if (!view) {
    view = new Int32Array(d.width * d.height).fill(-1);
    views.set(viewer, view);
  }
  return view;
}

/** Does someone on `viewer` see `target`? Remembers the answer until walls, furniture or the ground around change. */
export function seen(d: BattleDerived, viewer: TileIndex, target: TileIndex): boolean {
  if (d.sightStale) lookAround(d);
  const view = viewOf(d, d.views, viewer);
  const known = view[target] as number;
  if (known >> 1 === d.viewStamp) return (known & 1) === 1;
  const yes = looks(d, viewer, target);
  view[target] = d.viewStamp * 2 + (yes ? 1 : 0);
  return yes;
}

/**
 * The machine is asked first, since that answer holds while it drives: what it hides, no rock brings back, and what it leaves
 * open is seen where no rock is near. Only the rest has to be looked at with both. An eye on the bare ground is always asked
 * with both, for whether it stands on something that blocks sight is a matter of the ground.
 */
function looks(d: BattleDerived, viewer: TileIndex, target: TileIndex): boolean {
  const { width: w, height: h } = d;
  const all = w * h;
  const tile = viewer % all;
  const stand = viewer < all ? undefined : d.stands[Math.floor(viewer / all) - 1];
  const [sx, sy, tx, ty] = [tile % w, Math.floor(tile / w), target % w, Math.floor(target / w)];
  let line = stand?.overLine ? d.lines.get(viewer) : undefined;
  if (stand?.overLine && line?.stamp !== d.hullStamp) d.lines.set(viewer, (line = { stamp: d.hullStamp, tiles: linesAt(d, tile, stand.w, stand.h) }));
  const past = (ground: boolean): boolean => {
    const blocks: SightBlocks = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d.sight[y * w + x] === 1 && (ground || d.deck[y * w + x] === 1) && !line?.tiles.has(y * w + x);
    return seesTile(blocks, sx, sy, tx, ty, stand?.w, stand?.h, stand ? true : undefined);
  };
  if (d.deck[tile] !== 1) return past(true);
  const view = viewOf(d, d.hullViews, viewer);
  const [sw, sh] = [stand?.w ?? 1, stand?.h ?? 1];
  const [mx, my, size] = [sx + (sw - 1) / 2, sy + (sh - 1) / 2, Math.max(sw, sh)];
  let known = view[target] as number;
  if (known >> 1 !== d.hullStamp) {
    const open = known >= 0 && holds(d, known >> 1, mx, my, tx, ty, size) ? (known & 1) === 1 : past(false);
    view[target] = known = d.hullStamp * 2 + (open ? 1 : 0);
  }
  return (known & 1) === 1 && (bareGround(d, mx, my, tx, ty, size) || past(true));
}

/** Whose eyes a gun of this kind has that stands, or would stand, with its top-left tile here: what `seen` takes as the viewer. */
export function gunEye(d: BattleDerived, config: GameConfig, def: string, tile: TileIndex): TileIndex {
  const { w = 1, h = 1 } = config.buildings[def] ?? {};
  const overLine = config.battle.weapons[def]?.overLine === true;
  if (w * h === 1 && !overLine) return tile;
  let way = d.stands.findIndex((x) => x.w === w && x.h === h && x.overLine === overLine);
  if (way < 0) way = d.stands.push({ w, h, overLine }) - 1;
  return (way + 1) * d.width * d.height + tile;
}

/**
 * The outer wall that a block of tiles touches, or is a part of: the whole straight line through each such tile, both ways,
 * until the wall turns [director 2026-12-26]. What stands there does not matter, a door, a wall or its rubble.
 */
function linesAt(d: BattleDerived, tile: TileIndex, w: number, h: number): Set<TileIndex> {
  const out = new Set<TileIndex>();
  const hull = (t: TileIndex): boolean => d.outer[t] === 1;
  const block = Array.from({ length: w * h }, (_, i) => tile + Math.floor(i / w) * d.width + (i % w));
  for (const t of new Set(block.flatMap((x) => [x, ...FOUR.map(([dx, dy]) => x + dy * d.width + dx)]))) {
    if (!hull(t)) continue;
    out.add(t);
    for (const [dx, dy] of FOUR) for (let at = t + dy * d.width + dx; hull(at); at += dy * d.width + dx) out.add(at);
  }
  return out;
}

/** The tiles someone standing on `tile` looks from: a firing step adds every outer wall tile it touches. */
export function eyes(d: BattleDerived, b: BattleState, config: BattleConfig, tile: TileIndex): TileIndex[] {
  const id = d.objectOn[tile] as number;
  const o = id >= 0 ? b.objects.find((x) => x.id === id) : undefined;
  if (!o || !objectDef(config, o).firingStep) return [tile];
  return [tile, ...outerNeighbours(d, tile)];
}

/** Outer wall tiles that share an edge with `tile`; on the open part, the tiles where they will stand. */
export function outerNeighbours(d: BattleDerived, tile: TileIndex): TileIndex[] {
  return FOUR.map(([dx, dy]) => tile + dy * d.width + dx).filter((t) => d.outer[t] === 1 || (d.edge[t] === 1 && d.inside[tile] !== 1));
}
