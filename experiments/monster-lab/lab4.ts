/**
 * Monster lab, round 4 — a copy of round 3's model (lab3.ts, unchanged) extended with:
 *  - a "core" breach-entry curve: certain entry within R tiles of walking distance, then a straight fall to
 *    zero at X tiles (Q1), and the went-in counts by distance band;
 *  - a power cap on turret fire: every tick, ratio = min(1, supply / draw of the live turrets), and every
 *    turret's reload advances by that ratio (in integer thousandths, so ratio 1 is round 3's timing) (Q2);
 *  - more scripted retreat orders: at the first hole (0 s), when the first otter is hit, and a partial one
 *    that sends only the otters nearest the first hole (Q3).
 *
 * This is NOT game code and NOT a spec. It is decision material for the director. Every number in `REF4`
 * is a lab assumption (see the README's round-4 table); none of it goes into `src/config`.
 *
 * With round 3's settings (power not capped, entry curves of round 3, orders hold / retreat) the model gives
 * exactly round 3's numbers (checked by `experiments4.ts repro`).
 *
 * Determinism: all randomness comes from the engine's named streams (src/core/rng.ts), one set per seed:
 * 'spawn', 'crowd', 'combat', 'breach' (as in round 3). Round 4 adds no new randomness. Integer step
 * progress and integer reload progress; no Math.random, no clocks.
 */
import { bindRng } from '../../src/core/rng.ts';
import type { Rng } from '../../src/core/rng.ts';
import { OTTER_GUN, pushMultiplier } from './lab2.ts';
import type { GunKind, PushCurve } from './lab2.ts';

/** 'r2' = round 2 (first hit `firstHitTicks` after taking a spot, also after stepping up);
 * 'newA' = decided (wind-up on a fresh spot; a stepping-up pusher takes over the spot's clock and hits on
 * arrival if it has run out); 'newB' = rejected option (b): never sooner than the wind-up after arriving. */
export type StrikeRule = 'r2' | 'newA' | 'newB';
/** 'nearestPlace' = round 2's base after-breach rule; 'chance' = decided distance-based entry. */
export type Entry = 'nearestPlace' | 'chance';
/** p(d): 'linear' = pNear * max(0, 1 - d/D); 'halving' = pNear * 0.5^(d / (D/2)); 'all' = 1; 'none' = 0;
 * 'core' (round 4) = 1 when d <= R, (X - d) / (X - R) when R < d < X, 0 when d >= X (R = entryR, X = entryD). */
export type EntryCurve = 'linear' | 'halving' | 'all' | 'none' | 'core';
/** 'retreat' = every standing otter to the hall `retreatDelayTicks` after the first hole (round 3; 0 = at the hole);
 * 'retreatHit' = every standing otter to the hall when the first otter is hit; 'retreatPart' = `retreatDelayTicks`
 * after the first hole, only the `retreatCount` standing otters nearest the first hole by walking distance. */
export type Orders = 'hold' | 'retreat' | 'retreatHit' | 'retreatPart';

export interface TurretKind3 {
  name: string;
  /** 'line' needs its own line of sight; 'arc' fires over walls at anything any turret or otter sees. */
  fire: 'line' | 'arc';
  shotTicks: number;
  /** Line fire only (the mortar has no hit roll: the shell lands on the aimed tile). */
  hitChance: number;
  damagePerHit: number;
  range: number;
  minRange: number;
  /** Square blast: every monster within this many tiles in x and in y of the landing tile. */
  blastR: number;
  flightTicks: number;
}

/** Round 2's basic turret: 10 damage/s expected. */
export const BASIC3: TurretKind3 = {
  name: 'basic',
  fire: 'line',
  shotTicks: 15,
  hitChance: 0.8,
  damagePerHit: 6.25,
  range: 10,
  minRange: 0,
  blastR: 0,
  flightTicks: 0,
};

export interface MortarSetting {
  range: number;
  minRange: number;
  blastR: number;
  damage: number;
  intervalS: number;
  flightS: number;
}
export function mortarKind(s: MortarSetting, tps = 30): TurretKind3 {
  return {
    name: 'mortar',
    fire: 'arc',
    shotTicks: Math.round(s.intervalS * tps),
    hitChance: 1,
    damagePerHit: s.damage,
    range: s.range,
    minRange: s.minRange,
    blastR: s.blastR,
    flightTicks: Math.round(s.flightS * tps),
  };
}

export interface Layout {
  name: string;
  /** ' ' outside, '#' wall, 'T' basic turret on a wall, 'M' mortar on a wall, 'D' door, 'G'/'R' blocking
   * furniture (generator, rack), anything else floor (passable furniture, firing steps). */
  rows: string[];
  /** Firing steps in layout coordinates, in the order used to break ties. */
  steps: [number, number][];
  /** Tiles the otters walk to on a retreat order. */
  hall: [number, number][];
  /** Any tile of the room that counts as "the central hall" (for the hall-reached measure). */
  hallSeed: [number, number] | null;
  /** Rows the hall room is found in (default: `rows`), so an empty-interior variant can measure the same hall. */
  hallRows?: string[];
}

/** Round 2's deck: a D×D ring of walls, turrets on the corners, steps in the middle of each face. */
export function squareDeck(D = 9, pillars: [number, number][] = [], name = `square${D}`): Layout {
  const rows: string[] = [];
  for (let y = 0; y < D; y++) {
    let r = '';
    for (let x = 0; x < D; x++) {
      const edge = x === 0 || y === 0 || x === D - 1 || y === D - 1;
      const corner = (x === 0 || x === D - 1) && (y === 0 || y === D - 1);
      r += corner ? 'T' : edge ? '#' : pillars.some(([px, py]) => px === x && py === y) ? '#' : '.';
    }
    rows.push(r);
  }
  const mid = (D - 1) / 2;
  return {
    name: pillars.length ? `${name}+p${pillars.map((q) => q.join('_')).join('.')}` : name,
    rows,
    // Round 2's order: north, east, south, west.
    steps: [
      [mid, 1],
      [D - 2, mid],
      [mid, D - 2],
      [1, mid],
    ],
    hall: [],
    hallSeed: null,
  };
}

export interface TurretSpec {
  x: number;
  y: number;
  kind: TurretKind3;
}

export interface Params4 {
  tps: number;
  layout: Layout;
  wallHp: number;
  monsters: number;
  monsterHp: number;
  wallDamagePerHit: number;
  strikeTicks: number;
  strikeRule: StrikeRule;
  /** 'r2' rule: ticks from taking a spot (or arriving after a step-up) to the first hit. */
  firstHitTicks: number;
  /** 'newA' / 'newB': wind-up on a fresh spot (decided 0.3 s = 9 ticks). Also used on fresh otter contact. */
  windupTicks: number;
  entry: Entry;
  pNear: number;
  /** Tiles. */
  entryD: number;
  entryCurve: EntryCurve;
  /** 'core' curve only: certain entry up to this many tiles. */
  entryR: number;
  monsterCostPerTick: number;
  slowMax: number;
  startDelayMaxTicks: number;
  alarmToContactSeconds: number;
  spawnHalfArcDeg: number;
  /** null = uniform at random from the 'spawn' stream (as round 2); 0 = from +x (east). */
  alarmAngleDeg: number | null;
  push: PushCurve;
  fanRows: number[];
  pushCap: number;
  pushLinearStep: number;
  otters: number;
  otterGun: GunKind;
  /** 'r2' = round 2 (facing step, then nearest by distance); 'facing' = by facing the alarm, then nearest. */
  otterPick: 'r2' | 'facing';
  otterCostPerTick: number;
  ottersHurt: boolean;
  otterHp: number;
  otterDamagePerHit: number;
  orders: Orders;
  retreatDelayTicks: number;
  /** 'retreatPart': how many otters go. */
  retreatCount: number;
  doorCloseTicks: number;
  /** null = from the layout ('T' basic, 'M' `mortarDefault`). */
  turrets: TurretSpec[] | null;
  mortarDefault: TurretKind3 | null;
  /** Power reaching the defense, in basic-turret units; null = not capped (always enough). */
  powerSupply: number | null;
  /** Draw of a live basic turret / mortar, in basic-turret units. */
  drawBasic: number;
  drawMortar: number;
  maxSeconds: number;
  snapshotAfterContact: number | null;
  snapshotAfterHole: number | null;
  /** Count, per turret, the outside tiles within its range that it can see at the start. */
  measureSight: boolean;
}

export const REF4: Params4 = {
  tps: 30,
  layout: squareDeck(9),
  wallHp: 300,
  monsters: 6,
  monsterHp: 100,
  wallDamagePerHit: 10,
  strikeTicks: 30,
  strikeRule: 'newA',
  firstHitTicks: 30,
  windupTicks: 9,
  entry: 'chance',
  pNear: 0.7,
  entryD: 7,
  entryCurve: 'linear',
  entryR: 2,
  monsterCostPerTick: 1,
  slowMax: 0.15,
  startDelayMaxTicks: 60,
  alarmToContactSeconds: 30,
  spawnHalfArcDeg: 30,
  alarmAngleDeg: null,
  push: 'sqrt',
  fanRows: [3, 5],
  pushCap: 3,
  pushLinearStep: 0.25,
  otters: 3,
  otterGun: OTTER_GUN,
  otterPick: 'r2',
  otterCostPerTick: 1,
  ottersHurt: false,
  otterHp: 100,
  otterDamagePerHit: 10,
  orders: 'hold',
  retreatDelayTicks: 60,
  retreatCount: 2,
  doorCloseTicks: 18,
  turrets: null,
  mortarDefault: null,
  powerSupply: null,
  drawBasic: 1,
  drawMortar: 1,
  maxSeconds: 600,
  snapshotAfterContact: null,
  snapshotAfterHole: null,
  measureSight: false,
};

export type EndReason4 = 'allDead' | 'timeout' | 'ottersDown';

export interface Snapshot4 {
  t: number;
  w: number;
  h: number;
  rows: string[];
  walls: { x: number; y: number; hp: number; intact: boolean; door: boolean; open: boolean; turret: string | null }[];
  otters: { x: number; y: number; hp: number; down: boolean }[];
  /** role: strike | push | walk | wait | stepUp | toFan | otter; inside = heading for the otters */
  monsters: { x: number; y: number; role: string; inside: boolean; spot: number }[];
  spots: { x: number; y: number; wx: number; wy: number; crowd: number; outer: boolean }[];
  alarmAngleDeg: number;
}

export interface HoleStat {
  t: number;
  wentIn: number;
  outsideLive: number;
}
export interface DoorStat {
  x: number;
  y: number;
  firstHitAt: number | null;
  brokenAt: number | null;
}

export interface RunResult4 {
  alarmAngleDeg: number;
  contactAt: number | null;
  firstHitAt: number | null;
  firstWreckAt: number | null;
  firstWreckCorner: boolean | null;
  endAt: number;
  endReason: EndReason4;
  /** Every wall tile wrecked (outer, inner, pillars, doors). */
  wrecks: number;
  outerWrecks: number;
  turretsLost: number;
  /** Kills by basic turrets (round 2's field). */
  killsTurret: number;
  killsOtter: number;
  killsMortar: number;
  alive: number;
  wallDamage: number;
  repaired: number;
  hits: number;
  meanMult: number;
  maxCrowd: number;
  waitMax: number;
  waitMean: number;
  walkMean: number;
  otterReachAt: number | null;
  otterContactSeconds: number;
  // ---- Q1: step-ups
  stepUps: number;
  stepUpArrivals: number;
  stepUpOnArrival: number;
  /** Delay from a step-up's arrival to its first hit, in ticks (index 31 = 31 or more). */
  stepUpDelayHist: number[];
  // ---- Q2: holes
  firstHoleAt: number | null;
  holes: HoleStat[];
  wrecksAfterFirstHole: number;
  /** 10 s after the first hole: live monsters outside the hull that are striking, pushing or stepping up. */
  atWalls10: number | null;
  outside10: number | null;
  live10: number | null;
  /** The same, 5 s after the first hole. */
  atWalls5: number | null;
  outside5: number | null;
  live5: number | null;
  // ---- Q3: damage and the mortar
  dmgTurret: number;
  dmgMortar: number;
  dmgOtter: number;
  shells: number;
  shellHits: number;
  mortarReadyTicks: number;
  /** Ticks after first contact while the mortar stands (the base for its idle shares). */
  mortarAliveTicks: number;
  mortarIdleUnseen: number;
  mortarIdleTooClose: number;
  mortarIdleOutOfRange: number;
  /** Ticks (after contact, mortar alive) with monsters at the mortar's own wall; those with all of them inside its minimum range. */
  ownWallTicks: number;
  ownWallAllInsideMin: number;
  ownWallMonsterTicks: number;
  ownWallMonsterInsideMin: number;
  mortarLost: boolean;
  turretOutsideSight: number[] | null;
  // ---- Q4: indoors
  firstOtterHitAt: number | null;
  firstOtterDownAt: number | null;
  ottersDown: number;
  otterDamage: number;
  doors: DoorStat[];
  innerWrecks: number;
  hallReached: number;
  killsInsideTurret: number;
  killsInsideMortar: number;
  killsInsideOtter: number;
  snapshot: Snapshot4 | null;
  holeSnapshot: Snapshot4 | null;
  // ---- round 4
  /** Over every hole: monsters outside that rolled / went in, by walking distance band to the hole
   * (0-2, 2-4, 4-6, 6-8, 8-10, 10+ tiles; a band holds its upper edge, unreachable monsters count as 10+). */
  bandRolled: number[];
  bandWentIn: number[];
  /** The same for the first hole only. */
  bandRolledFirst: number[];
  bandWentInFirst: number[];
  /** Mean power ratio over the ticks after first contact (1 = full speed). */
  meanRatio: number;
  /** Seconds when the retreat order was given (null = never). */
  retreatAt: number | null;
  /** Otters sent to the hall. */
  retreated: number;
}

/** Distance band of a walking distance d (tiles): 0 = d <= 2, 1 = (2, 4], ..., 4 = (8, 10], 5 = more than 10. */
export const BAND_NAMES = ['0-2', '2-4', '4-6', '6-8', '8-10', '10+'];
export function bandOf(d: number): number {
  if (!Number.isFinite(d) || d > 10) return 5;
  return d <= 2 ? 0 : Math.min(4, Math.ceil(d / 2) - 1);
}

// ------------------------------------------------------------------ grid helpers
const MARGIN = 140;
const INF = 0x3fffffff;
const OUTSIDE = 0;
const INTERIOR = 1;
const WALL = 2;
const WRECK = 3;
const BORDER = 4;
const DOOR = 5;
const BLOCK = 6;
const firstFieldCache = new Map<string, { dist: Int32Array; reached: Int32Array }>();
const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 10],
  [-1, 0, 10],
  [0, 1, 10],
  [0, -1, 10],
  [1, 1, 14],
  [1, -1, 14],
  [-1, 1, 14],
  [-1, -1, 14],
];

type Role = 'walk' | 'stepUp' | 'strike' | 'push' | 'toFan' | 'otter' | 'dead';

interface Mon {
  id: number;
  hp: number;
  x: number;
  y: number;
  role: Role;
  delay: number;
  speed: number;
  stepping: boolean;
  tx: number;
  ty: number;
  stepCost: number;
  prog: number;
  waiting: boolean;
  spot: number;
  fanSlot: number;
  fanTile: number;
  timer: number;
  due: number;
  /** Heading for the otters (went in through a hole). */
  inside: boolean;
  otterIdx: number;
  reachedHall: boolean;
  /** Step-up bookkeeping (Q1). */
  stepArrive: number;
}

interface Spot {
  tile: number;
  x: number;
  y: number;
  wall: number;
  fan: number[];
  occupant: number;
  pushers: number[];
  outer: boolean;
  /** Tick when the spot's next hit is due ('newA' / 'newB'). */
  due: number;
}

interface Wall {
  x: number;
  y: number;
  hp: number;
  intact: boolean;
  turret: number;
  spots: number[];
  outer: boolean;
  outerSpots: number;
  door: boolean;
  open: boolean;
  closeTimer: number;
  firstHitTick: number;
  brokenTick: number;
}

interface Turret {
  wall: number;
  kind: TurretKind3;
  alive: boolean;
  cooldown: number;
  vis: Int8Array;
}

interface Otter {
  x: number;
  y: number;
  hp: number;
  down: boolean;
  clear: number[];
  cooldown: number;
  vis: Int8Array;
  stepping: boolean;
  tx: number;
  ty: number;
  stepCost: number;
  prog: number;
  /** Tile it is walking to (-1 = standing and shooting). */
  goal: number;
}

interface Shell {
  land: number;
  x: number;
  y: number;
  r: number;
  dmg: number;
}

function segHitsBox(x0: number, y0: number, x1: number, y1: number, bx: number, by: number, h: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const axes: [number, number, number, number][] = [
    [dx, x0, bx - h, bx + h],
    [dy, y0, by - h, by + h],
  ];
  for (const [d, o, lo, hi] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (o <= lo || o >= hi) return false;
    } else {
      let ta = (lo - o) / d;
      let tb = (hi - o) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      if (ta > t0) t0 = ta;
      if (tb < t1) t1 = tb;
      if (t0 >= t1) return false;
    }
  }
  return true;
}

export function entryChance(curve: EntryCurve, pNear: number, D: number, d: number, R = 0): number {
  if (curve === 'all') return 1;
  if (curve === 'none' || !Number.isFinite(d)) return 0;
  if (curve === 'linear') return pNear * Math.max(0, 1 - d / D);
  if (curve === 'core') return d <= R ? 1 : d >= D ? 0 : (D - d) / (D - R);
  return pNear * Math.pow(0.5, d / (D / 2));
}

interface FieldOpts {
  walk: (t: number) => boolean;
  /** Cost to break into tile t (a closed door or an intact wall), or 0 when it cannot be broken. */
  brk: ((t: number) => number) | null;
  goals: (add: (t: number) => void) => void;
  needs: (m: Mon) => boolean;
}

// ------------------------------------------------------------------ the raid
export function runRaid4(p: Params4, seed: number): RunResult4 {
  const states: Record<string, number> = {};
  const spawnRng: Rng = bindRng(states, seed, 'spawn');
  const crowdRng: Rng = bindRng(states, seed, 'crowd');
  const combatRng: Rng = bindRng(states, seed, 'combat');
  const breachRng: Rng = bindRng(states, seed, 'breach');

  const L = p.layout;
  const LH = L.rows.length;
  const LW = Math.max(...L.rows.map((r) => r.length));
  const W = LW + 2 * MARGIN;
  const H = LH + 2 * MARGIN;
  const N2 = W * H;
  const ox = MARGIN;
  const oy = MARGIN;
  const idx = (x: number, y: number): number => y * W + x;
  const charAt = (lx: number, ly: number): string => L.rows[ly]![lx] ?? ' ';
  const kind = new Uint8Array(N2);
  const otterAt = new Uint8Array(N2);
  const standing = new Int32Array(N2).fill(-1);
  const spotsAt = new Map<number, number[]>();
  const fanOf = new Map<number, number[]>();
  const wallAt = new Int32Array(N2).fill(-1);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = idx(x, y);
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
        kind[t] = BORDER;
        continue;
      }
      const lx = x - ox;
      const ly = y - oy;
      if (lx < 0 || ly < 0 || lx >= LW || ly >= LH) {
        kind[t] = OUTSIDE;
        continue;
      }
      const c = charAt(lx, ly);
      kind[t] =
        c === ' ' ? OUTSIDE : c === '#' || c === 'T' || c === 'M' ? WALL : c === 'D' ? DOOR : c === 'G' || c === 'R' ? BLOCK : INTERIOR;
    }
  }
  const isMachine = (t: number): boolean => {
    const k = kind[t]!;
    return k !== OUTSIDE && k !== BORDER;
  };
  const doorOpenAt = (t: number): boolean => {
    const wi = wallAt[t]!;
    return wi >= 0 && walls[wi]!.door && walls[wi]!.intact && walls[wi]!.open;
  };
  /** Ground a monster can stand on or walk through (ignoring otters). */
  const ground = (t: number): boolean => {
    const k = kind[t]!;
    return k === OUTSIDE || k === INTERIOR || k === WRECK || (k === DOOR && doorOpenAt(t));
  };

  // Walls (doors included), in layout order (y, then x) — the same order as round 2.
  const walls: Wall[] = [];
  for (let ly = 0; ly < LH; ly++) {
    for (let lx = 0; lx < LW; lx++) {
      const c = charAt(lx, ly);
      if (!(c === '#' || c === 'T' || c === 'M' || c === 'D')) continue;
      const x = ox + lx;
      const y = oy + ly;
      wallAt[idx(x, y)] = walls.length;
      walls.push({
        x,
        y,
        hp: p.wallHp,
        intact: true,
        turret: -1,
        spots: [],
        outer: false,
        outerSpots: 0,
        door: c === 'D',
        open: false,
        closeTimer: 0,
        firstHitTick: -1,
        brokenTick: -1,
      });
    }
  }
  const spots: Spot[] = [];
  const makeSpot = (wi: number, dx: number, dy: number, outer: boolean): number => {
    const w = walls[wi]!;
    const sx = w.x + dx;
    const sy = w.y + dy;
    const px = -dy;
    const py = dx;
    const fan: number[] = [];
    p.fanRows.forEach((width, r) => {
      const half = (width - 1) / 2;
      const order: number[] = [0];
      for (let k = 1; k <= half; k++) order.push(-k, k);
      for (const o of order) {
        const ft = idx(sx + dx * (r + 1) + px * o, sy + dy * (r + 1) + py * o);
        const k = kind[ft]!;
        if (outer ? k === OUTSIDE : k !== OUTSIDE && k !== BORDER && k !== BLOCK) fan.push(ft);
      }
    });
    const si = spots.length;
    const tile = idx(sx, sy);
    spots.push({ tile, x: sx, y: sy, wall: wi, fan, occupant: -1, pushers: [], outer, due: 0 });
    const l = spotsAt.get(tile);
    if (l) l.push(si);
    else spotsAt.set(tile, [si]);
    w.spots.push(si);
    if (outer) {
      w.outer = true;
      w.outerSpots++;
      for (const ft of fan) {
        const fl = fanOf.get(ft);
        if (fl) fl.push(si);
        else fanOf.set(ft, [si]);
      }
    }
    return si;
  };
  const FOUR: ReadonlyArray<readonly [number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi]!;
    for (const [dx, dy] of FOUR) if (kind[idx(w.x + dx, w.y + dy)] === OUTSIDE) makeSpot(wi, dx, dy, true);
  }
  /** The spot from which a monster at tile t strikes wall wi (made on first use for inside spots). */
  const spotFor = (t: number, wi: number): number => {
    const l = spotsAt.get(t);
    if (l) for (const si of l) if (spots[si]!.wall === wi) return si;
    const w = walls[wi]!;
    const tx = t % W;
    const ty = (t - tx) / W;
    return makeSpot(wi, tx - w.x, ty - w.y, false);
  };

  // Turrets, in wall order.
  const specs = new Map<number, TurretKind3>();
  if (p.turrets) for (const s of p.turrets) specs.set(idx(ox + s.x, oy + s.y), s.kind);
  else {
    for (let ly = 0; ly < LH; ly++) {
      for (let lx = 0; lx < LW; lx++) {
        const c = charAt(lx, ly);
        if (c === 'T') specs.set(idx(ox + lx, oy + ly), BASIC3);
        if (c === 'M' && p.mortarDefault) specs.set(idx(ox + lx, oy + ly), p.mortarDefault);
      }
    }
  }
  const turrets: Turret[] = [];
  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi]!;
    const k = specs.get(idx(w.x, w.y));
    if (!k) continue;
    w.turret = turrets.length;
    turrets.push({ wall: wi, kind: k, alive: true, cooldown: 0, vis: new Int8Array(N2) });
  }
  const mortarIdx = turrets.findIndex((tu) => tu.kind.fire === 'arc');

  // Rooms: the hall mask (floor tiles 4-connected to the hall seed, doors and walls separate rooms).
  const hallMask = new Uint8Array(N2);
  if (L.hallSeed) {
    const hr = L.hallRows ?? L.rows;
    const roomFloor = (t: number): boolean => {
      const lx = (t % W) - ox;
      const ly = (t - (t % W)) / W - oy;
      const c = hr[ly]?.[lx] ?? ' ';
      return !(c === ' ' || c === '#' || c === 'T' || c === 'M' || c === 'D');
    };
    const st = [idx(ox + L.hallSeed[0], oy + L.hallSeed[1])];
    hallMask[st[0]!] = 1;
    while (st.length) {
      const u = st.pop()!;
      for (const [dx, dy] of FOUR) {
        const n = u + dx + dy * W;
        if (hallMask[n] || !roomFloor(n)) continue;
        hallMask[n] = 1;
        st.push(n);
      }
    }
  }

  // ---- alarm direction, otters on firing steps
  const theta = p.alarmAngleDeg === null ? spawnRng.range(0, 2 * Math.PI) : (p.alarmAngleDeg * Math.PI) / 180;
  const midX = ox + (LW - 1) / 2;
  const midY = oy + (LH - 1) / 2;
  const steps = L.steps.map(([lx, ly]) => {
    const x = ox + lx;
    const y = oy + ly;
    const clear: number[] = [];
    let nx = 0;
    let ny = 0;
    for (const [dx, dy] of FOUR) {
      const wi = wallAt[idx(x + dx, y + dy)]!;
      if (wi >= 0 && walls[wi]!.outer) {
        clear.push(wi);
        nx += dx;
        ny += dy;
      }
    }
    return { x, y, clear, nx, ny };
  });
  const ax = Math.cos(theta);
  const ay = Math.sin(theta);
  let first = 0;
  for (let i = 1; i < steps.length; i++) {
    const s = steps[i]!;
    const f = steps[first]!;
    if (s.nx * ax + s.ny * ay > f.nx * ax + f.ny * ay + 1e-12) first = i;
  }
  const f0 = steps[first]!;
  const order =
    p.otterPick === 'r2'
      ? steps
          .map((s, i) => ({ i, d: Math.hypot(s.x - f0.x, s.y - f0.y) }))
          .sort((a, b) => a.d - b.d || a.i - b.i)
          .map((o) => o.i)
      : steps
          .map((s, i) => ({ i, dot: Math.round((s.nx * ax + s.ny * ay) * 1e9), d: Math.hypot(s.x - f0.x, s.y - f0.y) }))
          .sort((a, b) => b.dot - a.dot || a.d - b.d || a.i - b.i)
          .map((o) => o.i);
  const otters: Otter[] = [];
  for (let k = 0; k < Math.min(p.otters, steps.length); k++) {
    const s = steps[order[k]!]!;
    otters.push({
      x: s.x,
      y: s.y,
      hp: p.otterHp,
      down: false,
      clear: s.clear.slice(),
      cooldown: 0,
      vis: new Int8Array(N2),
      stepping: false,
      tx: 0,
      ty: 0,
      stepCost: 0,
      prog: 0,
      goal: -1,
    });
    otterAt[idx(s.x, s.y)] = 1;
  }

  // ---- monsters
  const mons: Mon[] = [];
  for (let i = 0; i < p.monsters; i++) {
    mons.push({
      id: i,
      hp: p.monsterHp,
      x: 0,
      y: 0,
      role: 'walk',
      delay: 0,
      speed: 1000,
      stepping: false,
      tx: 0,
      ty: 0,
      stepCost: 0,
      prog: 0,
      waiting: false,
      spot: -1,
      fanSlot: -1,
      fanTile: -1,
      timer: 0,
      due: 0,
      inside: false,
      otterIdx: -1,
      reachedHall: false,
      stepArrive: -1,
    });
  }

  let wreckExists = false;
  let anyIn = false;
  const pushActive = (): boolean => p.push !== 'none';

  // ---- flow fields (Dial's buckets with an early stop once every walker's tile is settled; round 2's code)
  const makeField = (o: FieldOpts) => {
    const f = {
      dist: new Int32Array(N2).fill(INF),
      settled: new Uint32Array(N2),
      needMark: new Uint32Array(N2),
      touched: [] as number[],
      buckets: [] as number[][],
      version: 0,
      complete: false,
      dirty: true,
      resetAll: false,
      recompute(full = false): void {
        f.version++;
        f.dirty = false;
        const dist = f.dist;
        const settled = f.settled;
        const needMark = f.needMark;
        const buckets = f.buckets;
        const version = f.version;
        if (f.resetAll) {
          dist.fill(INF);
          f.resetAll = false;
        } else for (const t of f.touched) dist[t] = INF;
        f.touched.length = 0;
        const touched = f.touched;
        o.goals((t: number): void => {
          if (dist[t] === 0 || !o.walk(t)) return;
          dist[t] = 0;
          touched.push(t);
          (buckets[0] ??= []).push(t);
        });
        let needLeft = 0;
        for (const m of mons) {
          if (!o.needs(m)) continue;
          const t = idx(m.x, m.y);
          if (needMark[t] !== version) {
            needMark[t] = version;
            needLeft++;
          }
        }
        let stopAt = full ? INF : needLeft === 0 ? -1 : INF;
        f.complete = true;
        const brk = o.brk;
        for (let c = 0; c < buckets.length; c++) {
          const b = buckets[c];
          if (!b || b.length === 0) continue;
          if (c > stopAt) {
            f.complete = false;
            for (let k = c; k < buckets.length; k++) {
              const bk = buckets[k];
              if (bk) bk.length = 0;
            }
            break;
          }
          for (let i = 0; i < b.length; i++) {
            const u = b[i]!;
            if (dist[u] !== c || settled[u] === version) continue;
            settled[u] = version;
            if (!full && needMark[u] === version) {
              needLeft--;
              if (needLeft === 0) stopAt = c + 14;
            }
            const ux = u % W;
            const uy = (u - ux) / W;
            const uBrk = brk !== null && !o.walk(u) ? brk(u) : 0;
            for (const [dx, dy, cost] of DIRS) {
              const n = idx(ux + dx, uy + dy);
              let ec: number;
              if (o.walk(n)) {
                if (dx !== 0 && dy !== 0) {
                  if (uBrk > 0) continue;
                  if (!o.walk(idx(ux + dx, uy)) || !o.walk(idx(ux, uy + dy))) continue;
                  ec = cost;
                } else ec = uBrk > 0 ? uBrk : cost;
              } else if (brk !== null && dx * dy === 0 && brk(n) > 0) {
                ec = uBrk > 0 ? uBrk : cost;
              } else continue;
              const nd = c + ec;
              if (nd < dist[n]!) {
                if (dist[n] === INF) touched.push(n);
                dist[n] = nd;
                (buckets[nd] ??= []).push(n);
              }
            }
          }
          b.length = 0;
        }
      },
      at(t: number): number {
        if (f.settled[t] === f.version) return f.dist[t]!;
        return f.complete ? INF : -1;
      },
    };
    return f;
  };

  /** Round 2's passability (base after-breach rule): anything but walls, blocks and closed doors, no otters. */
  const passR2 = (t: number): boolean => ground(t) && otterAt[t] === 0;
  const outWalk = p.entry === 'chance' ? (t: number): boolean => kind[t] === OUTSIDE : passR2;
  const isFreeOuterSpot = (t: number): number => {
    const l = spotsAt.get(t);
    if (!l || standing[t]! >= 0) return -1;
    for (const si of l) {
      const s = spots[si]!;
      if (s.outer && walls[s.wall]!.intact && s.occupant < 0) return si;
    }
    return -1;
  };
  const activeFanSpots = (t: number): number[] => {
    if (!pushActive() || standing[t]! >= 0) return [];
    const l = fanOf.get(t);
    if (!l) return [];
    return l.filter((si) => {
      const s = spots[si]!;
      return s.occupant >= 0 && walls[s.wall]!.intact;
    });
  };
  const facesOtter = (t: number): boolean => {
    if (!wreckExists || standing[t]! >= 0 || !passR2(t)) return false;
    return otterAt[t + 1] === 1 || otterAt[t - 1] === 1 || otterAt[t + W] === 1 || otterAt[t - W] === 1;
  };
  const outF = makeField({
    walk: outWalk,
    brk: null,
    goals: (add) => {
      for (const s of spots) if (s.outer && walls[s.wall]!.intact && s.occupant < 0 && standing[s.tile]! < 0) add(s.tile);
      if (pushActive()) {
        for (const s of spots) {
          if (!s.outer || s.occupant < 0 || !walls[s.wall]!.intact) continue;
          for (const ft of s.fan) if (standing[ft]! < 0) add(ft);
        }
      }
      if (wreckExists && p.entry === 'nearestPlace') {
        for (const o of otters) {
          const t = idx(o.x, o.y);
          for (const n of [t + 1, t - 1, t + W, t - W]) if (standing[n]! < 0) add(n);
        }
      }
    },
    needs: (m) => m.role === 'walk' && !m.inside,
  });
  // Monsters heading for the otters: route cost of a closed door or an intact wall = one monster's time to
  // break it from full health (lab-only), so they walk through open ways and break what is in the way.
  const breakCost = 10 + Math.ceil(p.wallHp / p.wallDamagePerHit) * p.strikeTicks + p.windupTicks;
  const inWalk = (t: number): boolean => ground(t) && otterAt[t] === 0;
  const inBrk = (t: number): number => {
    const k = kind[t]!;
    if (k === WALL || (k === DOOR && !doorOpenAt(t))) return breakCost;
    return 0;
  };
  const inF = makeField({
    walk: inWalk,
    brk: inBrk,
    goals: (add) => {
      for (const o of otters) {
        if (o.down) continue;
        const t = idx(o.x, o.y);
        for (const n of [t + 1, t - 1, t + W, t - W]) if (standing[n]! < 0) add(n);
      }
    },
    needs: (m) => m.role === 'walk' && m.inside,
  });
  const markDirty = (): void => {
    outF.dirty = true;
    inF.dirty = true;
  };

  // ---- spawn: the line exactly `alarmToContactSeconds` of walking away, within the arc
  const cacheKey = `${L.name}|${L.rows.join('/')}`;
  const cached = firstFieldCache.get(cacheKey);
  if (cached) {
    outF.version++;
    outF.dist.set(cached.dist);
    for (let i = 0; i < cached.reached.length; i++) outF.settled[cached.reached[i]!] = outF.version;
    outF.complete = true;
    outF.resetAll = true;
    outF.dirty = false;
  } else {
    outF.recompute(true);
    const reached: number[] = [];
    for (let t = 0; t < N2; t++) if (outF.settled[t] === outF.version) reached.push(t);
    firstFieldCache.set(cacheKey, { dist: outF.dist.slice(), reached: Int32Array.from(reached) });
  }
  const lineCost = Math.round(p.alarmToContactSeconds * p.tps * p.monsterCostPerTick);
  const halfArc = (p.spawnHalfArcDeg * Math.PI) / 180;
  const cands: number[] = [];
  for (let t = 0; t < N2; t++) {
    const d = outF.at(t);
    if (d < lineCost || d >= lineCost + 14 || d === INF) continue;
    const x = t % W;
    const y = (t - x) / W;
    let da = Math.atan2(y - midY, x - midX) - theta;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) <= halfArc) cands.push(t);
  }
  const picks = spawnRng.shuffled(cands);
  for (let i = 0; i < mons.length; i++) {
    const m = mons[i]!;
    const t = picks[i % picks.length]!;
    m.x = t % W;
    m.y = (t - m.x) / W;
    m.delay = spawnRng.int(0, p.startDelayMaxTicks);
    m.speed = Math.round(1000 * p.monsterCostPerTick * (1 - spawnRng.range(0, p.slowMax)));
  }
  outF.dirty = false;

  // ---- result bookkeeping
  const res: RunResult4 = {
    alarmAngleDeg: Math.round(((theta * 180) / Math.PI) * 10) / 10,
    contactAt: null,
    firstHitAt: null,
    firstWreckAt: null,
    firstWreckCorner: null,
    endAt: 0,
    endReason: 'timeout',
    wrecks: 0,
    outerWrecks: 0,
    turretsLost: 0,
    killsTurret: 0,
    killsOtter: 0,
    killsMortar: 0,
    alive: 0,
    wallDamage: 0,
    repaired: 0,
    hits: 0,
    meanMult: 0,
    maxCrowd: 0,
    waitMax: 0,
    waitMean: 0,
    walkMean: 0,
    otterReachAt: null,
    otterContactSeconds: 0,
    stepUps: 0,
    stepUpArrivals: 0,
    stepUpOnArrival: 0,
    stepUpDelayHist: new Array<number>(32).fill(0),
    firstHoleAt: null,
    holes: [],
    wrecksAfterFirstHole: 0,
    atWalls10: null,
    outside10: null,
    live10: null,
    atWalls5: null,
    outside5: null,
    live5: null,
    dmgTurret: 0,
    dmgMortar: 0,
    dmgOtter: 0,
    shells: 0,
    shellHits: 0,
    mortarReadyTicks: 0,
    mortarAliveTicks: 0,
    mortarIdleUnseen: 0,
    mortarIdleTooClose: 0,
    mortarIdleOutOfRange: 0,
    ownWallTicks: 0,
    ownWallAllInsideMin: 0,
    ownWallMonsterTicks: 0,
    ownWallMonsterInsideMin: 0,
    mortarLost: false,
    turretOutsideSight: null,
    firstOtterHitAt: null,
    firstOtterDownAt: null,
    ottersDown: 0,
    otterDamage: 0,
    doors: [],
    innerWrecks: 0,
    hallReached: 0,
    killsInsideTurret: 0,
    killsInsideMortar: 0,
    killsInsideOtter: 0,
    snapshot: null,
    holeSnapshot: null,
    bandRolled: new Array<number>(6).fill(0),
    bandWentIn: new Array<number>(6).fill(0),
    bandRolledFirst: new Array<number>(6).fill(0),
    bandWentInFirst: new Array<number>(6).fill(0),
    meanRatio: 1,
    retreatAt: null,
    retreated: 0,
  };
  let multSum = 0;
  let waitSum = 0;
  let walkSum = 0;
  let ticksAfterContact = 0;
  let otterContactTicks = 0;
  let contactTick = -1;
  let firstHoleTick = -1;
  let firstHoleTile = -1;
  let retreatGiven = false;
  let ratioMilli = 1000;
  let ratioSum = 0;
  let tick = 0;
  const shellsInAir: Shell[] = [];

  const sec = (t: number): number => Math.round((t / p.tps) * 1000) / 1000;

  // ---- role changes
  const becomeWalker = (m: Mon): void => {
    if (m.role === 'push' || m.role === 'otter' || m.role === 'strike') standing[idx(m.x, m.y)] = -1;
    if (m.role === 'toFan') standing[m.fanTile] = -1;
    m.role = 'walk';
    m.spot = -1;
    m.fanSlot = -1;
    m.fanTile = -1;
    m.stepping = false;
    m.prog = 0;
    m.waiting = false;
    m.timer = 0;
    m.otterIdx = -1;
    markDirty();
  };
  const pickFanSpot = (t: number, cands2: number[]): number => {
    let best = -1;
    let bestKey: [number, number, number] = [INF, INF, INF];
    for (const si of cands2) {
      const s = spots[si]!;
      const key: [number, number, number] = [s.pushers.length, s.fan.indexOf(t), si];
      if (
        key[0] < bestKey[0] ||
        (key[0] === bestKey[0] && (key[1] < bestKey[1] || (key[1] === bestKey[1] && key[2] < bestKey[2])))
      ) {
        best = si;
        bestKey = key;
      }
    }
    return best;
  };
  const joinFan = (m: Mon, si: number, t: number): void => {
    const s = spots[si]!;
    m.role = 'push';
    m.spot = si;
    m.fanSlot = s.fan.indexOf(t);
    m.stepping = false;
    m.waiting = false;
    s.pushers.push(m.id);
    standing[t] = m.id;
  };
  const crowdOf = (s: Spot): number => {
    let n = 1;
    if (!pushActive()) return n;
    for (const pid of s.pushers) if (mons[pid]!.role === 'push') n++;
    return n;
  };
  const stepUp = (si: number): void => {
    const s = spots[si]!;
    s.occupant = -1;
    let bi = -1;
    if (walls[s.wall]!.intact) {
      for (let k = 0; k < s.pushers.length; k++) {
        const mk = mons[s.pushers[k]!]!;
        if (mk.role !== 'push') continue;
        if (bi < 0 || mk.fanSlot < mons[s.pushers[bi]!]!.fanSlot) bi = k;
      }
    }
    if (bi < 0) {
      markDirty();
      return;
    }
    const m = mons[s.pushers[bi]!]!;
    s.pushers.splice(bi, 1);
    standing[idx(m.x, m.y)] = -1;
    m.role = 'stepUp';
    m.fanSlot = -1;
    m.stepping = false;
    m.prog = 0;
    s.occupant = m.id;
    res.stepUps++;
    markDirty();
  };
  const releaseSpotCrowd = (si: number): void => {
    const s = spots[si]!;
    if (s.occupant >= 0) {
      const occ = mons[s.occupant]!;
      s.occupant = -1;
      becomeWalker(occ);
    }
    const ps = s.pushers.slice();
    s.pushers.length = 0;
    for (const pid of ps) {
      const m = mons[pid]!;
      if (m.role === 'toFan') {
        becomeWalker(m);
        continue;
      }
      const t = idx(m.x, m.y);
      standing[t] = -1;
      const alt = m.inside ? [] : activeFanSpots(t);
      if (alt.length > 0) joinFan(m, pickFanSpot(t, alt), t);
      else becomeWalker(m);
    }
    markDirty();
  };
  const otterDown = (o: Otter): void => {
    o.down = true;
    otterAt[idx(o.x, o.y)] = 0;
    o.stepping = false;
    o.goal = -1;
    res.ottersDown++;
    if (res.firstOtterDownAt === null) res.firstOtterDownAt = sec(tick);
    const oi = otters.indexOf(o);
    for (const m of mons) if (m.role === 'otter' && m.inside && m.otterIdx === oi) becomeWalker(m);
    markDirty();
  };
  const die = (m: Mon): void => {
    const t = idx(m.x, m.y);
    if (m.role === 'strike' || m.role === 'stepUp') {
      if (m.role === 'strike') standing[t] = -1;
      const si = m.spot;
      m.role = 'dead';
      stepUp(si);
    } else if (m.role === 'push' || m.role === 'toFan') {
      const s = spots[m.spot]!;
      s.pushers.splice(s.pushers.indexOf(m.id), 1);
      if (m.role === 'push') standing[t] = -1;
      else standing[m.fanTile] = -1;
      m.role = 'dead';
    } else if (m.role === 'otter') {
      standing[t] = -1;
      m.role = 'dead';
    } else m.role = 'dead';
    markDirty();
  };
  const resetVis = (): void => {
    for (const tu of turrets) tu.vis.fill(0);
    for (const o of otters) o.vis.fill(0);
  };

  /** A legal step between two ground tiles (diagonals need both side tiles to be ground). */
  const legalStep = (a: number, b: number, isGround: (t: number) => boolean): boolean => {
    const axx = a % W;
    const ayy = (a - axx) / W;
    const bx = b % W;
    const by = (b - bx) / W;
    if (Math.abs(axx - bx) > 1 || Math.abs(ayy - by) > 1) return false;
    if (axx !== bx && ayy !== by) return isGround(idx(bx, ayy)) && isGround(idx(axx, by));
    return true;
  };
  const opensWayIn = (t: number): boolean => {
    const x = t % W;
    const y = (t - x) / W;
    let out = false;
    let inn = false;
    for (const [dx, dy] of DIRS) {
      const n = idx(x + dx, y + dy);
      const k = kind[n]!;
      if (k === OUTSIDE && legalStep(n, t, ground)) out = true;
      if ((k === INTERIOR || (k === WRECK && !walls[wallAt[n]!]!.outer) || (k === DOOR && doorOpenAt(n))) && legalStep(t, n, ground)) inn = true;
    }
    return out && inn;
  };

  // ---- Q2: who goes in through a hole
  const holeDist = new Int32Array(N2);
  const goIn = (m: Mon): void => {
    const t = idx(m.x, m.y);
    if (m.role === 'strike') {
      standing[t] = -1;
      const si = m.spot;
      m.role = 'walk';
      stepUp(si);
    } else if (m.role === 'stepUp') {
      const si = m.spot;
      m.role = 'walk';
      stepUp(si);
    } else if (m.role === 'push') {
      const s = spots[m.spot]!;
      s.pushers.splice(s.pushers.indexOf(m.id), 1);
      standing[t] = -1;
    }
    m.role = 'walk';
    m.inside = true;
    m.spot = -1;
    m.fanSlot = -1;
    m.fanTile = -1;
    m.stepping = false;
    m.prog = 0;
    m.waiting = false;
    anyIn = true;
    markDirty();
  };
  const holeEvent = (ht: number): void => {
    if (firstHoleTick < 0) {
      firstHoleTick = tick;
      res.firstHoleAt = sec(tick);
    }
    const elig = mons.filter((m) => m.role !== 'dead' && !m.inside);
    // Walking distance to the hole over outside ground (Dijkstra, early stop once every eligible monster is settled).
    holeDist.fill(INF);
    const need = new Set(elig.map((m) => idx(m.x, m.y)));
    let left = need.size;
    const bk: number[][] = [[ht]];
    holeDist[ht] = 0;
    const done = new Uint8Array(N2);
    for (let c = 0; c < bk.length && left > 0; c++) {
      const b = bk[c];
      if (!b) continue;
      for (let i = 0; i < b.length; i++) {
        const u = b[i]!;
        if (holeDist[u] !== c || done[u]) continue;
        done[u] = 1;
        if (need.has(u)) left--;
        const ux = u % W;
        const uy = (u - ux) / W;
        for (const [dx, dy, cost] of DIRS) {
          const n = idx(ux + dx, uy + dy);
          if (kind[n] !== OUTSIDE) continue;
          if (dx !== 0 && dy !== 0) {
            const s1 = idx(ux + dx, uy);
            const s2 = idx(ux, uy + dy);
            const g = (q: number): boolean => kind[q] === OUTSIDE || q === ht;
            if (!g(s1) || !g(s2)) continue;
          }
          const nd = c + cost;
          if (nd < holeDist[n]!) {
            holeDist[n] = nd;
            (bk[nd] ??= []).push(n);
          }
        }
      }
    }
    let wentIn = 0;
    const isFirst = res.holes.length === 0;
    for (const m of elig) {
      const dd = holeDist[idx(m.x, m.y)]!;
      const d = dd >= INF ? Infinity : dd / 10;
      const pr = entryChance(p.entryCurve, p.pNear, p.entryD, d, p.entryR);
      const roll = breachRng.next();
      const b = bandOf(d);
      res.bandRolled[b]!++;
      if (isFirst) res.bandRolledFirst[b]!++;
      if (roll < pr) {
        goIn(m);
        wentIn++;
        res.bandWentIn[b]!++;
        if (isFirst) res.bandWentInFirst[b]!++;
      }
    }
    if (isFirst) firstHoleTile = ht;
    res.holes.push({ t: sec(tick), wentIn, outsideLive: elig.length });
  };

  const wreck = (wi: number): void => {
    const w = walls[wi]!;
    w.intact = false;
    w.hp = 0;
    w.brokenTick = tick;
    const t = idx(w.x, w.y);
    kind[t] = WRECK;
    res.wrecks++;
    if (w.outer) res.outerWrecks++;
    else res.innerWrecks++;
    if (firstHoleTick >= 0) res.wrecksAfterFirstHole++;
    if (res.firstWreckAt === null) res.firstWreckAt = sec(tick);
    wreckExists = true;
    const corner = w.outerSpots >= 2;
    if (res.firstWreckCorner === null) res.firstWreckCorner = corner;
    if (w.turret >= 0 && turrets[w.turret]!.alive) {
      turrets[w.turret]!.alive = false;
      res.turretsLost++;
      if (w.turret === mortarIdx) res.mortarLost = true;
    }
    for (const si of w.spots.slice()) releaseSpotCrowd(si);
    resetVis();
    markDirty();
    if (p.entry === 'chance' && w.outer && opensWayIn(t)) holeEvent(t);
  };

  const setDoor = (wi: number, open: boolean): void => {
    const w = walls[wi]!;
    if (w.open === open) return;
    w.open = open;
    if (open) for (const si of w.spots.slice()) releaseSpotCrowd(si);
    resetVis();
    markDirty();
  };

  /** Hit wall `s.wall` from spot s (crowd push applies). */
  const hitWall = (s: Spot): void => {
    const w = walls[s.wall]!;
    const crowd = crowdOf(s);
    const mult = pushMultiplier(p.push, crowd, p.pushCap, p.pushLinearStep);
    const dmg = Math.min(w.hp, p.wallDamagePerHit * mult);
    w.hp -= dmg;
    if (w.firstHitTick < 0) w.firstHitTick = tick;
    res.wallDamage += dmg;
    res.hits++;
    multSum += mult;
    if (crowd > res.maxCrowd) res.maxCrowd = crowd;
    if (res.firstHitAt === null) res.firstHitAt = sec(tick);
    if (w.hp <= 1e-9) wreck(s.wall);
  };
  const takeSpotFresh = (m: Mon, si: number, t: number): void => {
    const s = spots[si]!;
    s.occupant = m.id;
    m.role = 'strike';
    m.spot = si;
    m.timer = p.strikeTicks - p.firstHitTicks;
    s.due = tick + p.windupTicks;
    m.waiting = false;
    standing[t] = m.id;
    if (contactTick < 0 && s.outer) {
      contactTick = tick;
      res.contactAt = sec(tick);
    }
    markDirty();
  };

  /** Try to take the place under an outside monster. */
  const claim = (m: Mon): boolean => {
    const t = idx(m.x, m.y);
    const si = isFreeOuterSpot(t);
    if (si >= 0) {
      takeSpotFresh(m, si, t);
      return true;
    }
    const fs = activeFanSpots(t);
    if (fs.length > 0) {
      joinFan(m, pickFanSpot(t, fs), t);
      markDirty();
      return true;
    }
    if (p.entry === 'nearestPlace' && facesOtter(t)) {
      m.role = 'otter';
      m.waiting = false;
      standing[t] = m.id;
      if (res.otterReachAt === null) res.otterReachAt = sec(tick);
      markDirty();
      return true;
    }
    return false;
  };

  const startStep = (m: Mon | Otter, nx: number, ny: number, cost: number): void => {
    m.stepping = true;
    m.tx = nx;
    m.ty = ny;
    m.stepCost = cost;
  };
  const greedyStep = (m: Mon, gx: number, gy: number): boolean => {
    const dx = Math.sign(gx - m.x);
    const dy = Math.sign(gy - m.y);
    if (dx === 0 && dy === 0) return false;
    const ok = (x: number, y: number): boolean => ground(idx(x, y));
    if (dx !== 0 && dy !== 0 && ok(m.x + dx, m.y + dy) && ok(m.x + dx, m.y) && ok(m.x, m.y + dy)) {
      startStep(m, m.x + dx, m.y + dy, 14);
      return true;
    }
    if (dx !== 0 && ok(m.x + dx, m.y)) {
      startStep(m, m.x + dx, m.y, 10);
      return true;
    }
    if (dy !== 0 && ok(m.x, m.y + dy)) {
      startStep(m, m.x, m.y + dy, 10);
      return true;
    }
    return false;
  };

  /** An outside walker between steps (round 2's rule). */
  const decide = (m: Mon): void => {
    if (claim(m)) {
      m.prog = 0;
      return;
    }
    const t = idx(m.x, m.y);
    let v = outF.at(t);
    if (v < 0) {
      outF.recompute();
      v = outF.at(t);
    }
    if (v === INF || v < 0) {
      m.waiting = true;
      m.prog = 0;
      return;
    }
    m.waiting = false;
    if (v === 0) {
      markDirty();
      m.prog = 0;
      return;
    }
    const opts: [number, number, number][] = [];
    for (const [dx, dy, cost] of DIRS) {
      const nx = m.x + dx;
      const ny = m.y + dy;
      const n = idx(nx, ny);
      if (!outWalk(n)) continue;
      if (dx !== 0 && dy !== 0 && (!outWalk(idx(nx, m.y)) || !outWalk(idx(m.x, ny)))) continue;
      const fv = outF.at(n);
      if (fv >= 0 && fv !== INF && fv + cost === v) opts.push([nx, ny, cost]);
    }
    if (opts.length === 0) {
      markDirty();
      m.prog = 0;
      return;
    }
    const pick = opts.length === 1 ? opts[0]! : opts[crowdRng.int(0, opts.length - 1)]!;
    startStep(m, pick[0], pick[1], pick[2]);
  };

  const adjacentOtter = (t: number): number => {
    const x = t % W;
    const y = (t - x) / W;
    for (let oi = 0; oi < otters.length; oi++) {
      const o = otters[oi]!;
      if (o.down) continue;
      if (Math.abs(o.x - x) + Math.abs(o.y - y) === 1) return oi;
    }
    return -1;
  };
  const windup = (): number => (p.strikeRule === 'r2' ? p.firstHitTicks : p.windupTicks);

  /** A monster heading for the otters, between steps. */
  const decideIn = (m: Mon): void => {
    const t = idx(m.x, m.y);
    if (standing[t]! < 0 && ground(t)) {
      const oi = adjacentOtter(t);
      if (oi >= 0) {
        m.role = 'otter';
        m.otterIdx = oi;
        m.waiting = false;
        m.due = tick + windup();
        m.prog = 0;
        standing[t] = m.id;
        if (res.otterReachAt === null) res.otterReachAt = sec(tick);
        markDirty();
        return;
      }
    }
    let v = inF.at(t);
    if (v < 0) {
      inF.recompute();
      v = inF.at(t);
    }
    if (v === INF || v < 0) {
      m.waiting = true;
      m.prog = 0;
      return;
    }
    m.waiting = false;
    if (v === 0) {
      markDirty();
      m.prog = 0;
      return;
    }
    const opts: [number, number, number, boolean][] = [];
    for (const [dx, dy, cost] of DIRS) {
      const nx = m.x + dx;
      const ny = m.y + dy;
      const n = idx(nx, ny);
      let c: number;
      let brk = false;
      if (inWalk(n)) {
        if (dx !== 0 && dy !== 0 && (!inWalk(idx(nx, m.y)) || !inWalk(idx(m.x, ny)))) continue;
        c = cost;
      } else if (dx * dy === 0 && inBrk(n) > 0) {
        c = inBrk(n);
        brk = true;
      } else continue;
      const fv = inF.at(n);
      if (fv >= 0 && fv !== INF && fv + c === v) opts.push([nx, ny, cost, brk]);
    }
    if (opts.length === 0) {
      markDirty();
      m.prog = 0;
      return;
    }
    const pick = opts.length === 1 ? opts[0]! : opts[crowdRng.int(0, opts.length - 1)]!;
    if (!pick[3]) {
      startStep(m, pick[0], pick[1], pick[2]);
      return;
    }
    // Break the closed door or wall in the way: strike from this tile, or join the crowd behind its striker.
    m.prog = 0;
    const wi = wallAt[idx(pick[0], pick[1])]!;
    const si = spotFor(t, wi);
    const s = spots[si]!;
    if (s.occupant < 0 && standing[t]! < 0) {
      takeSpotFresh(m, si, t);
      return;
    }
    if (!pushActive()) {
      m.waiting = true;
      return;
    }
    for (let k = 0; k < s.fan.length; k++) {
      const ft = s.fan[k]!;
      if (standing[ft]! >= 0 || !inWalk(ft)) continue;
      m.spot = si;
      m.fanSlot = k;
      m.waiting = false;
      s.pushers.push(m.id);
      if (ft === t) {
        m.role = 'push';
        standing[t] = m.id;
      } else {
        m.role = 'toFan';
        m.fanTile = ft;
        standing[ft] = m.id;
      }
      markDirty();
      return;
    }
    m.waiting = true;
  };

  // ---- sight
  const blocksSight = (t: number): boolean => {
    const k = kind[t]!;
    if (k === WALL || k === BLOCK) return true;
    return k === DOOR && !doorOpenAt(t);
  };
  const visible = (vis: Int8Array, sx: number, sy: number, clear: number[], ownWall: number, t: number): boolean => {
    const c = vis[t]!;
    if (c !== 0) return c === 1;
    const tx = t % W;
    const ty = (t - tx) / W;
    const pts: [number, number][] = [
      [sx, sy],
      [sx - 0.5, sy - 0.5],
      [sx + 0.5, sy - 0.5],
      [sx - 0.5, sy + 0.5],
      [sx + 0.5, sy + 0.5],
    ];
    let seen = false;
    for (const [px, py] of pts) {
      let blocked = false;
      const x0 = Math.floor(Math.min(px, tx) - 0.5);
      const x1 = Math.ceil(Math.max(px, tx) + 0.5);
      const y0 = Math.floor(Math.min(py, ty) - 0.5);
      const y1 = Math.ceil(Math.max(py, ty) + 0.5);
      for (let yy = y0; yy <= y1 && !blocked; yy++) {
        for (let xx = x0; xx <= x1 && !blocked; xx++) {
          const q = idx(xx, yy);
          if (!blocksSight(q)) continue;
          const wi = wallAt[q]!;
          if (wi >= 0 && (wi === ownWall || clear.includes(wi))) continue;
          if (segHitsBox(px, py, tx, ty, xx, yy, 0.5 - 1e-6)) blocked = true;
        }
      }
      if (!blocked) {
        seen = true;
        break;
      }
    }
    vis[t] = seen ? 1 : 2;
    return seen;
  };
  const applyDamage = (by: 'turret' | 'mortar' | 'otter', m: Mon, dmg: number): void => {
    const dealt = Math.min(m.hp, dmg);
    if (by === 'turret') res.dmgTurret += dealt;
    else if (by === 'mortar') res.dmgMortar += dealt;
    else res.dmgOtter += dealt;
    m.hp -= dmg;
    if (m.hp <= 1e-9) {
      const inside = isMachine(idx(m.x, m.y));
      if (by === 'turret') {
        res.killsTurret++;
        if (inside) res.killsInsideTurret++;
      } else if (by === 'mortar') {
        res.killsMortar++;
        if (inside) res.killsInsideMortar++;
      } else {
        res.killsOtter++;
        if (inside) res.killsInsideOtter++;
      }
      die(m);
    }
  };
  const shootAt = (by: 'turret' | 'otter', m: Mon, chance: number, dmg: number): void => {
    if (!combatRng.chance(chance)) return;
    applyDamage(by, m, dmg);
  };
  const nearestTarget = (sx: number, sy: number, range: number, vis: Int8Array, clear: number[], ownWall: number): Mon | null => {
    let best: Mon | null = null;
    let bestD = INF;
    const r2 = range * range;
    for (const m of mons) {
      if (m.role === 'dead' || tick < m.delay) continue;
      const d2 = (m.x - sx) * (m.x - sx) + (m.y - sy) * (m.y - sy);
      if (d2 > r2 || d2 >= bestD) continue;
      if (!visible(vis, sx, sy, clear, ownWall, idx(m.x, m.y))) continue;
      best = m;
      bestD = d2;
    }
    return best;
  };
  /** Shared sight for the mortar: any live turret (own line of sight) or standing otter sees the tile. */
  const seenByAny = (t: number): boolean => {
    for (const tu of turrets) {
      if (!tu.alive) continue;
      const w = walls[tu.wall]!;
      if (visible(tu.vis, w.x, w.y, [], tu.wall, t)) return true;
    }
    for (const o of otters) {
      if (o.down || o.goal >= 0) continue;
      if (visible(o.vis, o.x, o.y, o.clear, -1, t)) return true;
    }
    return false;
  };
  const landShell = (sh: Shell): void => {
    let hit = 0;
    for (const m of mons) {
      if (m.role === 'dead' || tick < m.delay) continue;
      if (Math.abs(m.x - sh.x) > sh.r || Math.abs(m.y - sh.y) > sh.r) continue;
      hit++;
      applyDamage('mortar', m, sh.dmg);
    }
    res.shellHits += hit;
  };
  const mortarTurn = (tu: Turret): void => {
    const k = tu.kind;
    if (tu.cooldown > 0) tu.cooldown -= ratioMilli;
    if (tu.cooldown > 0) return;
    const w = walls[tu.wall]!;
    const afterContact = contactTick >= 0;
    if (afterContact) res.mortarReadyTicks++;
    // Only monsters within range (plus the blast radius, for the blast count) need a sight check.
    const dOf = (x: number, y: number): number => Math.hypot(x - w.x, y - w.y);
    const seen: Mon[] = [];
    let inRing = 0;
    let tooClose = 0;
    for (const m of mons) {
      if (m.role === 'dead' || tick < m.delay) continue;
      const d = dOf(m.x, m.y);
      if (d > k.range + 1.5 * k.blastR) continue;
      const ring = d >= k.minRange && d <= k.range;
      if (ring) inRing++;
      if (!seenByAny(idx(m.x, m.y))) continue;
      seen.push(m);
      if (d < k.minRange) tooClose++;
    }
    const valid = seen.filter((m) => {
      const d = dOf(m.x, m.y);
      return d >= k.minRange && d <= k.range;
    });
    if (valid.length === 0) {
      tu.cooldown = 0;
      // Idle reasons: monsters in the ring but none seen; else seen monsters only inside the minimum range;
      // else nothing within range.
      if (afterContact) {
        if (inRing > 0) res.mortarIdleUnseen++;
        else if (tooClose > 0) res.mortarIdleTooClose++;
        else res.mortarIdleOutOfRange++;
      }
      return;
    }
    const count = new Map<number, number>();
    for (const m of seen) {
      const t = idx(m.x, m.y);
      count.set(t, (count.get(t) ?? 0) + 1);
    }
    const r = k.blastR;
    const tried = new Set<number>();
    let best = -1;
    let bestScore = -1;
    let bestCentre = INF;
    for (const m of valid) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const cx = m.x + dx;
          const cy = m.y + dy;
          const c = idx(cx, cy);
          if (tried.has(c)) continue;
          tried.add(c);
          const dc = dOf(cx, cy);
          if (dc < k.minRange || dc > k.range) continue;
          let score = 0;
          for (let by = -r; by <= r; by++) for (let bx = -r; bx <= r; bx++) score += count.get(idx(cx + bx, cy + by)) ?? 0;
          const centre = Math.round(Math.hypot(cx - midX, cy - midY) * 1e6);
          if (score > bestScore || (score === bestScore && (centre < bestCentre || (centre === bestCentre && c < best)))) {
            best = c;
            bestScore = score;
            bestCentre = centre;
          }
        }
      }
    }
    if (best < 0) {
      tu.cooldown = 0;
      return;
    }
    // Reload in thousandths of a tick; the overshoot of the last tick carries over (always 0 at ratio 1).
    tu.cooldown = k.shotTicks * 1000 + tu.cooldown;
    res.shells++;
    const bx = best % W;
    const sh: Shell = { land: tick + k.flightTicks, x: bx, y: (best - bx) / W, r, dmg: k.damagePerHit };
    if (k.flightTicks === 0) landShell(sh);
    else shellsInAir.push(sh);
  };

  // ---- otters walking (retreat order)
  const otterGround = (t: number): boolean => {
    const k = kind[t]!;
    return (k === INTERIOR || k === WRECK || k === DOOR) && isMachine(t);
  };
  // An otter that is itself walking somewhere does not block another otter's route (the follower queues
  // behind it); one that stands still does. The step actually taken must be into a tile no otter holds.
  const otterTileTaken = (o: Otter, t: number): boolean =>
    otters.some((o2) => o2 !== o && !o2.down && (idx(o2.x, o2.y) === t || (o2.stepping && idx(o2.tx, o2.ty) === t)));
  const otterBlocks = (o: Otter, t: number, all: boolean): boolean =>
    otters.some(
      (o2) => o2 !== o && !o2.down && (all || o2.goal < 0) && (idx(o2.x, o2.y) === t || (o2.stepping && idx(o2.tx, o2.ty) === t)),
    );
  const otterNext = (o: Otter): [number, number, number] | null => {
    const r = otterRoute(o, false);
    if (r && !otterTileTaken(o, idx(r[0], r[1]))) return r;
    // The next tile is held by a walking otter: take another free route if there is one, else wait.
    const r2 = otterRoute(o, true);
    return r2 && !otterTileTaken(o, idx(r2[0], r2[1])) ? r2 : null;
  };
  const otterRoute = (o: Otter, allOtters: boolean): [number, number, number] | null => {
    // Dijkstra from the goal over the machine's ground, avoiding standing monsters and (see above) other otters.
    const free = (t: number): boolean =>
      otterGround(t) && (t === idx(o.x, o.y) || (!otterBlocks(o, t, allOtters) && standing[t]! < 0));
    const d = new Map<number, number>();
    const bk: number[][] = [[o.goal]];
    d.set(o.goal, 0);
    const me = idx(o.x, o.y);
    for (let c = 0; c < bk.length; c++) {
      const b = bk[c];
      if (!b) continue;
      let found = false;
      for (const u of b) {
        if (d.get(u) !== c) continue;
        if (u === me) {
          found = true;
          break;
        }
        const ux = u % W;
        const uy = (u - ux) / W;
        for (const [dx, dy, cost] of DIRS) {
          const n = idx(ux + dx, uy + dy);
          if (!free(n)) continue;
          if (dx !== 0 && dy !== 0 && (!otterGround(idx(ux + dx, uy)) || !otterGround(idx(ux, uy + dy)))) continue;
          const nd = c + cost;
          if (nd < (d.get(n) ?? INF)) {
            d.set(n, nd);
            (bk[nd] ??= []).push(n);
          }
        }
      }
      if (found) break;
    }
    const v = d.get(me);
    if (v === undefined) return null;
    for (const [dx, dy, cost] of DIRS) {
      const n = idx(o.x + dx, o.y + dy);
      const dn = d.get(n);
      if (dn === undefined || dn + cost !== v) continue;
      if (dx !== 0 && dy !== 0 && (!otterGround(idx(o.x + dx, o.y)) || !otterGround(idx(o.x, o.y + dy)))) continue;
      return [o.x + dx, o.y + dy, cost];
    }
    return null;
  };

  /** Round 4: walking cost (8 directions, no corner cutting) from tile `from` to every machine tile otters can walk. */
  const otterHoleDist = (from: number): Map<number, number> => {
    const d = new Map<number, number>();
    if (from < 0) return d;
    const bk: number[][] = [[from]];
    d.set(from, 0);
    for (let c = 0; c < bk.length; c++) {
      const b = bk[c];
      if (!b) continue;
      for (const u of b) {
        if (d.get(u) !== c) continue;
        const ux = u % W;
        const uy = (u - ux) / W;
        for (const [dx, dy, cost] of DIRS) {
          const n = idx(ux + dx, uy + dy);
          if (!otterGround(n)) continue;
          if (dx !== 0 && dy !== 0 && (!otterGround(idx(ux + dx, uy)) || !otterGround(idx(ux, uy + dy)))) continue;
          const nd = c + cost;
          if (nd < (d.get(n) ?? INF)) {
            d.set(n, nd);
            (bk[nd] ??= []).push(n);
          }
        }
      }
    }
    return d;
  };

  const snapshot = (): Snapshot4 => {
    const tn = (k: TurretKind3 | undefined): string | null => (k ? k.name : null);
    return {
      t: sec(tick),
      w: LW,
      h: LH,
      rows: L.rows,
      walls: walls.map((w) => ({
        x: w.x - ox,
        y: w.y - oy,
        hp: w.hp,
        intact: w.intact,
        door: w.door,
        open: w.open,
        turret: w.turret >= 0 && turrets[w.turret]!.alive ? tn(turrets[w.turret]!.kind) : null,
      })),
      otters: otters.map((o) => ({ x: o.x - ox, y: o.y - oy, hp: o.hp, down: o.down })),
      monsters: mons
        .filter((m) => m.role !== 'dead')
        .map((m) => ({
          x: m.x - ox,
          y: m.y - oy,
          role: m.role === 'walk' ? (m.waiting ? 'wait' : 'walk') : m.role,
          inside: m.inside,
          spot: m.spot,
        })),
      spots: spots
        .filter((s) => s.occupant >= 0)
        .map((s) => ({
          x: s.x - ox,
          y: s.y - oy,
          wx: walls[s.wall]!.x - ox,
          wy: walls[s.wall]!.y - oy,
          crowd: crowdOf(s),
          outer: s.outer,
        })),
      alarmAngleDeg: res.alarmAngleDeg,
    };
  };

  if (p.measureSight) {
    res.turretOutsideSight = turrets.map((tu) => {
      const w = walls[tu.wall]!;
      const vis = new Int8Array(N2);
      let n = 0;
      const R = Math.ceil(tu.kind.range);
      for (let y = w.y - R; y <= w.y + R; y++) {
        for (let x = w.x - R; x <= w.x + R; x++) {
          if (Math.hypot(x - w.x, y - w.y) > tu.kind.range) continue;
          const t = idx(x, y);
          if (kind[t] !== OUTSIDE) continue;
          if (visible(vis, w.x, w.y, [], tu.wall, t)) n++;
        }
      }
      return n;
    });
  }

  // ------------------------------------------------------------------ main loop
  const maxTicks = Math.round(p.maxSeconds * p.tps);
  const supplyMilli = p.powerSupply === null ? 0 : Math.round(p.powerSupply * 1000);
  const drawBasicMilli = Math.round(p.drawBasic * 1000);
  const drawMortarMilli = Math.round(p.drawMortar * 1000);
  const snapTicks = p.snapshotAfterContact === null ? -1 : Math.round(p.snapshotAfterContact * p.tps);
  const holeSnapTicks = p.snapshotAfterHole === null ? -1 : Math.round(p.snapshotAfterHole * p.tps);
  const doorWalls = walls.map((w, i) => (w.door ? i : -1)).filter((i) => i >= 0);
  const mortarWall = mortarIdx >= 0 ? turrets[mortarIdx]!.wall : -1;
  const strikeHit = (m: Mon, s: Spot): void => {
    s.due = tick + p.strikeTicks;
    m.timer = 0;
    hitWall(s);
  };
  for (tick = 0; tick <= maxTicks; tick++) {
    // Doors: open while an otter or a monster is in the doorway; close `doorCloseTicks` after it is clear.
    for (const wi of doorWalls) {
      const w = walls[wi]!;
      if (!w.intact) continue;
      const t = idx(w.x, w.y);
      let busy = false;
      for (const o of otters) {
        if (o.down) continue;
        if (idx(o.x, o.y) === t || (o.stepping && idx(o.tx, o.ty) === t)) busy = true;
      }
      if (w.open && !busy) {
        for (const m of mons) {
          if (m.role === 'dead') continue;
          if (idx(m.x, m.y) === t || (m.stepping && idx(m.tx, m.ty) === t)) busy = true;
        }
      }
      if (busy) {
        if (!w.open) setDoor(wi, true);
        w.closeTimer = p.doorCloseTicks;
      } else if (w.open) {
        w.closeTimer--;
        if (w.closeTimer <= 0) setDoor(wi, false);
      }
    }
    // Retreat order (round 3's 'retreat' at the same tick; round 4's variants).
    let retreatNow = false;
    if (!retreatGiven) {
      if ((p.orders === 'retreat' || p.orders === 'retreatPart') && firstHoleTick >= 0 && tick >= firstHoleTick + p.retreatDelayTicks) retreatNow = true;
      if (p.orders === 'retreatHit' && res.firstOtterHitAt !== null) retreatNow = true;
    }
    if (retreatNow) {
      retreatGiven = true;
      res.retreatAt = sec(tick);
      let chosen: Set<Otter> | null = null;
      if (p.orders === 'retreatPart') {
        // Walking distance from each otter to the first hole over the machine's ground (doors count as open,
        // monsters and otters ignored); the `retreatCount` nearest go, ties by otter order.
        const dh = otterHoleDist(firstHoleTile);
        chosen = new Set(
          otters
            .map((o, i) => ({ o, i, d: dh.get(idx(o.x, o.y)) ?? INF }))
            .filter((e) => !e.o.down)
            .sort((a, b) => a.d - b.d || a.i - b.i)
            .slice(0, p.retreatCount)
            .map((e) => e.o),
        );
      }
      const taken = new Set<number>();
      for (const o of otters) {
        if (o.down) continue;
        if (chosen && !chosen.has(o)) continue;
        let best = -1;
        let bd = INF;
        for (let k = 0; k < L.hall.length; k++) {
          if (taken.has(k)) continue;
          const [hx, hy] = L.hall[k]!;
          const d = Math.hypot(ox + hx - o.x, oy + hy - o.y);
          if (d < bd - 1e-9) {
            bd = d;
            best = k;
          }
        }
        if (best < 0) continue;
        taken.add(best);
        o.goal = idx(ox + L.hall[best]![0], oy + L.hall[best]![1]);
        if (o.goal === idx(o.x, o.y)) o.goal = -1;
        else {
          o.clear = [];
          o.vis.fill(0);
          res.retreated++;
        }
      }
      markDirty();
    }
    if (outF.dirty) outF.recompute();
    if (anyIn && inF.dirty) inF.recompute();

    // Monsters.
    for (const m of mons) {
      if (m.role === 'dead' || tick < m.delay) continue;
      if (m.role === 'walk' || m.role === 'stepUp' || m.role === 'toFan') {
        if (m.stepping) {
          m.prog += m.speed;
          if (m.prog < m.stepCost * 1000) continue;
          m.prog -= m.stepCost * 1000;
          m.x = m.tx;
          m.y = m.ty;
          m.stepping = false;
        }
        if (m.role === 'walk') {
          if (m.inside) decideIn(m);
          else decide(m);
        } else if (m.role === 'toFan') {
          if (idx(m.x, m.y) === m.fanTile) {
            m.role = 'push';
            m.fanTile = -1;
            m.prog = 0;
          } else {
            const fx = m.fanTile % W;
            if (!greedyStep(m, fx, (m.fanTile - fx) / W)) m.prog = 0;
          }
        } else {
          const s = spots[m.spot]!;
          if (m.x === s.x && m.y === s.y) {
            m.role = 'strike';
            m.prog = 0;
            standing[s.tile] = m.id;
            res.stepUpArrivals++;
            let delay: number;
            if (p.strikeRule === 'r2') {
              m.timer = p.strikeTicks - p.firstHitTicks;
              delay = p.firstHitTicks;
            } else {
              if (p.strikeRule === 'newB') s.due = Math.max(s.due, tick + p.windupTicks);
              delay = Math.max(0, s.due - tick);
            }
            res.stepUpDelayHist[Math.min(31, delay)]!++;
            if (delay === 0) {
              res.stepUpOnArrival++;
              strikeHit(m, s);
            }
          } else if (!greedyStep(m, s.x, s.y)) {
            m.prog = 0;
          }
        }
        continue;
      }
      if (m.role === 'strike') {
        const s = spots[m.spot]!;
        if (p.strikeRule === 'r2') {
          m.timer++;
          if (m.timer < p.strikeTicks) continue;
        } else if (tick < s.due) continue;
        strikeHit(m, s);
        continue;
      }
      if (m.role === 'otter') {
        otterContactTicks++;
        if (!m.inside) continue;
        const o = otters[m.otterIdx]!;
        if (o.down || Math.abs(o.x - m.x) + Math.abs(o.y - m.y) !== 1) {
          becomeWalker(m);
          continue;
        }
        if (p.ottersHurt && tick >= m.due) {
          m.due = tick + p.strikeTicks;
          const dmg = Math.min(o.hp, p.otterDamagePerHit);
          o.hp -= dmg;
          res.otterDamage += dmg;
          if (res.firstOtterHitAt === null) res.firstOtterHitAt = sec(tick);
          if (o.hp <= 1e-9) otterDown(o);
        }
      }
    }

    // Power cap (round 4): ratio = min(1, supply / draw of the live turrets), in integer thousandths.
    if (p.powerSupply === null) ratioMilli = 1000;
    else {
      let draw = 0;
      for (const tu of turrets) if (tu.alive) draw += tu.kind.fire === 'arc' ? drawMortarMilli : drawBasicMilli;
      ratioMilli = draw <= 0 ? 1000 : Math.min(1000, Math.floor((supplyMilli * 1000) / draw));
    }
    // Turrets (always anchored, lever down). Shells in the air land first.
    for (let i = shellsInAir.length - 1; i >= 0; i--) {
      if (shellsInAir[i]!.land <= tick) {
        const sh = shellsInAir[i]!;
        shellsInAir.splice(i, 1);
        landShell(sh);
      }
    }
    for (const tu of turrets) {
      if (!tu.alive) continue;
      if (tu.kind.fire === 'arc') {
        mortarTurn(tu);
        continue;
      }
      const k = tu.kind;
      if (tu.cooldown > 0) tu.cooldown -= ratioMilli;
      if (tu.cooldown > 0) continue;
      const w = walls[tu.wall]!;
      const target = nearestTarget(w.x, w.y, k.range, tu.vis, [], tu.wall);
      if (!target) {
        tu.cooldown = 0;
        continue;
      }
      tu.cooldown = k.shotTicks * 1000 + tu.cooldown;
      shootAt('turret', target, k.hitChance, k.damagePerHit);
    }

    // Otters: walk (retreat order) or shoot.
    const g = p.otterGun;
    for (const o of otters) {
      if (o.down) continue;
      if (o.goal >= 0) {
        if (o.stepping) {
          o.prog += 1000 * p.otterCostPerTick;
          if (o.prog < o.stepCost * 1000) continue;
          o.prog -= o.stepCost * 1000;
          otterAt[idx(o.x, o.y)] = 0;
          o.x = o.tx;
          o.y = o.ty;
          otterAt[idx(o.x, o.y)] = 1;
          o.stepping = false;
          o.vis.fill(0);
          markDirty();
          if (idx(o.x, o.y) === o.goal) {
            o.goal = -1;
            o.prog = 0;
            continue;
          }
        }
        const nx = otterNext(o);
        if (!nx) {
          o.prog = 0;
          continue;
        }
        const nt = idx(nx[0], nx[1]);
        const wi = wallAt[nt]!;
        if (wi >= 0 && walls[wi]!.door && walls[wi]!.intact && !walls[wi]!.open) {
          setDoor(wi, true);
          walls[wi]!.closeTimer = p.doorCloseTicks;
        }
        startStep(o, nx[0], nx[1], nx[2]);
        continue;
      }
      if (o.cooldown > 0) o.cooldown--;
      if (o.cooldown > 0) continue;
      const target = nearestTarget(o.x, o.y, g.range, o.vis, o.clear, -1);
      if (!target) continue;
      o.cooldown = g.shotTicks;
      shootAt('otter', target, g.hitChance, g.damagePerHit);
    }

    // Measures after contact.
    if (contactTick >= 0) {
      ticksAfterContact++;
      ratioSum += ratioMilli;
      let waiting = 0;
      let walking = 0;
      for (const m of mons) {
        if (m.role !== 'walk' || tick < m.delay) continue;
        if (m.waiting) waiting++;
        else walking++;
      }
      waitSum += waiting;
      walkSum += walking;
      if (waiting > res.waitMax) res.waitMax = waiting;
      if (snapTicks >= 0 && tick === contactTick + snapTicks) res.snapshot = snapshot();
      if (mortarIdx >= 0 && turrets[mortarIdx]!.alive) res.mortarAliveTicks++;
      if (mortarIdx >= 0 && turrets[mortarIdx]!.alive && walls[mortarWall]!.outer) {
        const w = walls[mortarWall]!;
        const minR = turrets[mortarIdx]!.kind.minRange;
        let own = 0;
        let inMin = 0;
        for (const m of mons) {
          if (!(m.role === 'strike' || m.role === 'push' || m.role === 'stepUp') || m.spot < 0) continue;
          if (spots[m.spot]!.wall !== mortarWall) continue;
          own++;
          if (Math.hypot(m.x - w.x, m.y - w.y) < minR) inMin++;
        }
        if (own > 0) {
          res.ownWallTicks++;
          if (inMin === own) res.ownWallAllInsideMin++;
          res.ownWallMonsterTicks += own;
          res.ownWallMonsterInsideMin += inMin;
        }
      }
    }
    for (const m of mons) {
      if (m.role === 'dead' || m.reachedHall || !hallMask[idx(m.x, m.y)]) continue;
      m.reachedHall = true;
      res.hallReached++;
    }
    if (firstHoleTick >= 0) {
      if (holeSnapTicks >= 0 && tick === firstHoleTick + holeSnapTicks) res.holeSnapshot = snapshot();
      if (tick === firstHoleTick + 10 * p.tps || tick === firstHoleTick + 5 * p.tps) {
        let atW = 0;
        let outN = 0;
        let live = 0;
        for (const m of mons) {
          if (m.role === 'dead') continue;
          live++;
          if (m.inside) continue;
          outN++;
          if (m.role === 'strike' || m.role === 'push' || m.role === 'stepUp') atW++;
        }
        if (tick === firstHoleTick + 5 * p.tps) {
          res.atWalls5 = atW;
          res.outside5 = outN;
          res.live5 = live;
        } else {
          res.atWalls10 = atW;
          res.outside10 = outN;
          res.live10 = live;
        }
      }
    }

    // End checks.
    res.endAt = sec(tick);
    if (mons.every((m) => m.role === 'dead')) {
      res.endReason = 'allDead';
      break;
    }
    if (p.ottersHurt && otters.length > 0 && otters.every((o) => o.down)) {
      res.endReason = 'ottersDown';
      break;
    }
  }
  res.alive = mons.filter((m) => m.role !== 'dead').length;
  res.meanMult = res.hits > 0 ? Math.round((multSum / res.hits) * 1000) / 1000 : 0;
  res.waitMean = ticksAfterContact > 0 ? Math.round((waitSum / ticksAfterContact) * 1000) / 1000 : 0;
  res.walkMean = ticksAfterContact > 0 ? Math.round((walkSum / ticksAfterContact) * 1000) / 1000 : 0;
  res.otterContactSeconds = sec(otterContactTicks);
  res.meanRatio = ticksAfterContact > 0 ? Math.round(ratioSum / ticksAfterContact) / 1000 : 1;
  res.wallDamage = Math.round(res.wallDamage * 1000) / 1000;
  res.dmgTurret = Math.round(res.dmgTurret * 1000) / 1000;
  res.dmgMortar = Math.round(res.dmgMortar * 1000) / 1000;
  res.dmgOtter = Math.round(res.dmgOtter * 1000) / 1000;
  res.doors = doorWalls.map((wi) => {
    const w = walls[wi]!;
    return {
      x: w.x - ox,
      y: w.y - oy,
      firstHitAt: w.firstHitTick >= 0 ? sec(w.firstHitTick) : null,
      brokenAt: w.brokenTick >= 0 ? sec(w.brokenTick) : null,
    };
  });
  return res;
}
