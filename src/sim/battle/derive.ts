/**
 * Derived data of a battle: who can walk and see where, the strike places around the machine, the two flow
 * fields, and lookup tables of the monsters. Never saved or hashed; a pure function of the world.
 *
 * `refresh` brings the walls-and-furniture part up to date after any edit of the map or the deck objects;
 * `indexMonsters` rebuilds the monster tables and runs at the start of every tick. The flow fields are
 * recomputed at the start of a tick only (src/sim/battle/monsters.ts), so a loaded game walks the same way.
 */
import type { BattleConfig, DeckObjectDef, GameConfig } from '../../config';
import { blocksSight } from '../map/tiles';
import type { MapState, TileIndex } from '../map/types';
import { NO_BREAKING, computeField, createField, type FlowField } from './field';
import { seesTile, type SightBlocks } from './sight';
import { eachRock } from './terrain';
import type { BattleState, DeckObject, Monster } from './types';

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
  /** 1 = a tile of the module. */
  deck: Uint8Array;
  /** 1 = ground outside the machine that monsters walk on. */
  outWalk: Uint8Array;
  /** 1 = a monster can stand here (otters ignored): outside ground, floor, rubble, open doors. */
  ground: Uint8Array;
  /** `ground` without the tiles otters stand on; brought up to date with the inside field. */
  inWalk: Uint8Array;
  /** 1 = an intact wall or closed door. */
  breakable: Uint8Array;
  /** 1 = a rock stands here, as the ground lies now. */
  rock: Uint8Array;
  /** 1 = blocks sight. */
  sight: Uint8Array;
  /** Id of the object covering a tile, or -1. */
  objectOn: Int32Array;
  /** Deck objects by id. */
  objects: Map<number, DeckObject>;
  outerPlaces: OuterPlace[];
  placesAt: Map<TileIndex, OuterPlace[]>;
  fansAt: Map<TileIndex, OuterPlace[]>;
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
  /** Sight already worked out, by viewer tile: `viewStamp * 2 + seen` per target tile. */
  views: Map<TileIndex, Int32Array>;
  viewStamp: number;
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

/** Is the tile on the outer edge of the module, where the outer walls stand? */
export function isOuterTile(b: BattleState, width: number, tile: TileIndex): boolean {
  const x = (tile % width) - b.deck.x;
  const y = Math.floor(tile / width) - b.deck.y;
  const last = b.deck.size - 1;
  return x >= 0 && y >= 0 && x <= last && y <= last && (x === 0 || y === 0 || x === last || y === last);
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
  const deck = new Uint8Array(n);
  const outWalk = new Uint8Array(n);
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) outWalk[y * width + x] = 1;
  for (let y = 0; y < b.deck.size; y++) {
    for (let x = 0; x < b.deck.size; x++) {
      const t = (b.deck.y + y) * width + b.deck.x + x;
      deck[t] = 1;
      outWalk[t] = 0;
    }
  }
  const d: BattleDerived = {
    seed,
    width,
    height,
    mapRev: -1,
    objectsRev: -1,
    deck,
    outWalk,
    ground: new Uint8Array(n),
    inWalk: new Uint8Array(n),
    breakable: new Uint8Array(n),
    rock: new Uint8Array(n),
    sight: new Uint8Array(n),
    objectOn: new Int32Array(n).fill(-1),
    objects: new Map(),
    outerPlaces: [],
    placesAt: new Map(),
    fansAt: new Map(),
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
    views: new Map(),
    viewStamp: 0,
  };
  layGround(d, b, config);
  for (let t = 0; t < n; t++) {
    if (deck[t] !== 1 || !isOuterTile(b, width, t)) continue;
    for (const [dx, dy] of FOUR) {
      const tile = t + dy * width + dx;
      if (outWalk[tile] !== 1) continue;
      const place: OuterPlace = {
        id: placeId(tile, t),
        tile,
        wall: t,
        fan: crowdTiles(config.battle.push.rows, tile, t, width, (x) => outWalk[x] === 1),
      };
      d.outerPlaces.push(place);
      push(d.placesAt, tile, place);
      for (const f of place.fan) push(d.fansAt, f, place);
    }
  }
  refresh(d, map, b, config);
  indexMonsters(d, b);
  return d;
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

function push<K, V>(into: Map<K, V[]>, key: K, value: V): void {
  const list = into.get(key);
  if (list) list.push(value);
  else into.set(key, [value]);
}

/** Lays out the rocks around the machine as the ground lies now. Call it whenever the ground has moved on. */
export function layGround(d: BattleDerived, b: BattleState, config: GameConfig): void {
  const { width, height, outWalk, ground, sight, rock } = d;
  const def = config.battle.terrain[config.battle.rocks.def];
  for (let t = 0; t < rock.length; t++) {
    if (rock[t] !== 1) continue;
    rock[t] = 0;
    if (d.deck[t] !== 1) sight[t] = 0;
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = y * width + x;
      if (d.deck[t] === 1) continue;
      const open = x > 0 && y > 0 && x < width - 1 && y < height - 1 ? 1 : 0;
      outWalk[t] = open;
      ground[t] = open;
    }
  }
  eachRock(config.battle, d.seed, b, width, height, (x, y) => {
    const t = y * width + x;
    rock[t] = 1;
    if (def?.blocksMove) {
      outWalk[t] = 0;
      ground[t] = 0;
    }
    if (def?.blocksSight) sight[t] = 1;
  });
  d.outStale = true;
  d.inStale = true;
  d.hull = null;
  d.viewStamp++;
}

/** Brings passability, sight and object lookups up to date after an edit. */
export function refresh(d: BattleDerived, map: MapState, b: BattleState, config: GameConfig): void {
  if (d.mapRev === map.rev && d.objectsRev === b.objectsRev) return;
  d.mapRev = map.rev;
  d.objectsRev = b.objectsRev;
  d.outStale = true;
  d.inStale = true;
  d.viewStamp++;
  const { width } = d;
  for (let y = 0; y < b.deck.size; y++) {
    for (let x = 0; x < b.deck.size; x++) {
      const t = (b.deck.y + y) * width + b.deck.x + x;
      const base = map.base[String(t)];
      const record = base ? config.buildings[base.def] : undefined;
      const shut = base !== undefined && record !== undefined && !base.wrecked && (record.blocksMove || (base.door !== null && !base.door.open));
      d.ground[t] = shut ? 0 : 1;
      d.breakable[t] = shut ? 1 : 0;
      d.sight[t] = blocksSight(map, config, t) ? 1 : 0;
      d.objectOn[t] = -1;
    }
  }
  d.objects.clear();
  for (const o of b.objects) {
    d.objects.set(o.id, o);
    const def = objectDef(config.battle, o);
    for (const t of footprint(def, o.tile, o.turned, width)) {
      d.objectOn[t] = o.id;
      if (def.blocksMove) d.ground[t] = 0;
      if (def.blocksSight) d.sight[t] = 1;
    }
  }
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

/** Walking cost from any outside tile to the edge of the machine. */
export function hullField(d: BattleDerived): FlowField {
  if (!d.hull) {
    d.hull = createField(d.width, d.height);
    computeField(d.hull, { walk: d.outWalk, breakable: null, breakCost: NO_BREAKING, goals: d.outerPlaces.map((p) => p.tile), needs: null });
  }
  return d.hull;
}

/** Does someone on `viewer` see `target`? Remembers the answer until walls or furniture change. */
export function seen(d: BattleDerived, viewer: TileIndex, target: TileIndex): boolean {
  let view = d.views.get(viewer);
  if (!view) {
    view = new Int32Array(d.width * d.height).fill(-1);
    d.views.set(viewer, view);
  }
  const known = view[target] as number;
  if (known >> 1 === d.viewStamp) return (known & 1) === 1;
  const w = d.width;
  const blocks: SightBlocks = (x, y) => x >= 0 && y >= 0 && x < w && y < d.height && d.sight[y * w + x] === 1;
  const yes = seesTile(blocks, viewer % w, Math.floor(viewer / w), target % w, Math.floor(target / w));
  view[target] = d.viewStamp * 2 + (yes ? 1 : 0);
  return yes;
}

/** The tiles someone standing on `tile` looks from: a firing step adds every outer wall tile it touches. */
export function eyes(d: BattleDerived, b: BattleState, config: BattleConfig, tile: TileIndex): TileIndex[] {
  const id = d.objectOn[tile] as number;
  const o = id >= 0 ? b.objects.find((x) => x.id === id) : undefined;
  if (!o || !objectDef(config, o).firingStep) return [tile];
  return [tile, ...outerNeighbours(d, b, tile)];
}

/** Outer wall tiles that share an edge with `tile`. */
export function outerNeighbours(d: BattleDerived, b: BattleState, tile: TileIndex): TileIndex[] {
  return FOUR.map(([dx, dy]) => tile + dy * d.width + dx).filter((t) => isOuterTile(b, d.width, t));
}
