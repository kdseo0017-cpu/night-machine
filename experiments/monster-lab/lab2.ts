/**
 * Monster lab, round 2 — a grid model of one raid: one-tile monsters, crowd push, 8-direction crowds that
 * follow one shared flow field, turrets and otters shooting with line of sight, and a chase mode.
 *
 * This is NOT game code and NOT a spec. It is decision material for the director. Every number in `REF2`
 * is a lab assumption (see the README's round-2 table); none of it goes into `src/config`.
 *
 * Decided rules the model holds (docs/DECISIONS.md up to 2026-12-20):
 *  - grid world; one monster stands in a tile (striking or waiting); walkers pass through each other but
 *    not through a tile an otter stands in;
 *  - monsters strike only from the four tiles facing the target (straight wall tile: one outside spot,
 *    corner wall tile: two); a monster hits only when next to its target;
 *  - crowd push: monsters standing in the two rows behind a striker (3 tiles, then 5) push it;
 *    multiplier = min(3, sqrt(crowd)); the 3x cap is fixed and applies per striker;
 *  - monsters go to the nearest place with room (a free strike spot or a free place in a crowd's fan);
 *    nobody stands in line; when a striker dies a pusher steps up;
 *  - 8-direction movement, no corner cutting, step costs 10 / 14, 3 tiles/s at 30 ticks/s;
 *  - one shared flow field to the nearest place with room, recomputed when places change or walls fall;
 *    per-monster seeded differences: slower speed only, start delay, choice between equal steps;
 *  - monsters start on the line exactly 30 s of walking away (walking cost), spread around the alarm;
 *  - machine 1.5 tiles/s; anchoring / departing 5 s; combat = lever down: turrets on, no repair;
 *    a chase is peacetime: repair works, turrets cannot fire; clinging monsters strike at full rate;
 *  - repair: one otter per wall tile at 0.75x one (base) monster's wall damage; repairing otters wear work
 *    clothes and cannot shoot; otters in combat gear shoot and cannot repair;
 *  - otters shoot from firing steps over the outer wall(s) the step touches; farther walls block sight;
 *    no ammo; moving shots at monsters that do not move with the machine use one accuracy multiplier;
 *  - turrets on walls, power only, sight from anywhere in their own tile; walls block sight, wrecks do not;
 *    a falling wall wrecks its turret; a wrecked wall is passable; monsters inside go for the nearest otter.
 *
 * Determinism: all randomness comes from the engine's named streams (src/core/rng.ts), one set per seed:
 * 'spawn' (alarm direction, start tiles, delays, speeds), 'crowd' (choice between equal steps),
 * 'combat' (hit rolls). Integer step progress; no Math.random, no clocks.
 */
import { bindRng } from '../../src/core/rng.ts';
import type { Rng } from '../../src/core/rng.ts';

export type PushCurve = 'none' | 'sqrt' | 'linear';
export type Mode = 'anchored' | 'chase';
export type Crew = 'shoot' | 'repair';
export type AlarmDir = 'random' | 'behind' | 'side' | 'ahead';
/**
 * After the first wrecked wall: 'nearestPlace' = every monster still goes to the nearest place with room,
 * and a tile next to an otter (reached through the hole) is one more kind of place; 'goInside' = every
 * monster leaves the walls and heads for the otters (round 1's "breach entry").
 */
export type AfterBreach = 'nearestPlace' | 'goInside';

/**
 * A turret kind as data. Round 2 has only the basic turret ('line' fire: needs line of sight).
 * Round 3 can add a mortar kind (arc fire over walls, a minimum range, a blast radius).
 */
export interface TurretKind {
  name: string;
  fire: 'line';
  /** Ticks between shots. */
  shotTicks: number;
  hitChance: number;
  damagePerHit: number;
  /** Tiles, centre to centre. */
  range: number;
}

export interface GunKind {
  shotTicks: number;
  hitChance: number;
  damagePerHit: number;
  range: number;
}

/** 10 damage/s expected: a shot every 0.5 s (15 ticks), hit chance 0.8, 6.25 per hit. */
export const BASIC_TURRET: TurretKind = {
  name: 'basic',
  fire: 'line',
  shotTicks: 15,
  hitChance: 0.8,
  damagePerHit: 6.25,
  range: 10,
};

/** 5 damage/s expected: a shot every 1 s (30 ticks), hit chance 0.8, 6.25 per hit. */
export const OTTER_GUN: GunKind = { shotTicks: 30, hitChance: 0.8, damagePerHit: 6.25, range: 8 };

export interface Params2 {
  /** Ticks per second (decided: 30). */
  tps: number;
  /** Deck side in tiles; the outer ring is the wall. */
  deck: number;
  wallHp: number;
  turretKind: TurretKind;
  monsters: number;
  monsterHp: number;
  /** Wall damage of one hit; one hit every `strikeTicks`. */
  wallDamagePerHit: number;
  strikeTicks: number;
  /** Ticks from taking a strike spot to the first hit (base: a full strike interval). */
  firstHitTicks: number;
  afterBreach: AfterBreach;
  /** Walking cost units per tick at full speed (3 tiles/s = 30 cost/s = 1 per tick). */
  monsterCostPerTick: number;
  /** Per-monster speed is (1 - u) of full speed, u uniform in [0, slowMax). */
  slowMax: number;
  /** Per-monster start delay, uniform whole ticks in [0, startDelayMaxTicks]. */
  startDelayMaxTicks: number;
  /** Walking cost from the start line to the nearest strike spot, in seconds at full speed. */
  alarmToContactSeconds: number;
  /** Start tiles lie within this many degrees either side of the alarm direction. */
  spawnHalfArcDeg: number;
  alarmDir: AlarmDir;
  push: PushCurve;
  /** Widths of the rows behind a striker (decided start: 3, then 5). */
  fanRows: number[];
  /** Fixed by the director: 3. */
  pushCap: number;
  /** Linear curve: multiplier = 1 + pushLinearStep * pushers (capped). */
  pushLinearStep: number;
  otters: number;
  otterGun: GunKind;
  crew: Crew;
  /** HP per second of one repairing otter (decided: 0.75x one base monster's wall damage). */
  repairPerSecond: number;
  repairRecheckTicks: number;
  /** A repairing otter switches walls only if another is weaker by this share of a wall. */
  repairSwitchMargin: number;
  otterCostPerTick: number;
  mode: Mode;
  /** Ticks to fold the anchor before moving (decided: 5 s). */
  foldTicks: number;
  /** Ticks per tile of machine travel (1.5 tiles/s = 20 ticks). */
  machineTicksPerTile: number;
  /** Hit chance multiplier for otters' shots at monsters that do not move with the machine. */
  movingShotMult: number;
  /** Do crowds push clinging strikers while the machine moves? */
  pushWhileMoving: boolean;
  maxSeconds: number;
  stopAtFirstWreck: boolean;
  /** Take a snapshot this many seconds after first contact (null = none). */
  snapshotAfterContact: number | null;
}

export const REF2: Params2 = {
  tps: 30,
  deck: 9,
  wallHp: 300,
  turretKind: BASIC_TURRET,
  monsters: 6,
  monsterHp: 100,
  wallDamagePerHit: 10,
  strikeTicks: 30,
  firstHitTicks: 30,
  afterBreach: 'nearestPlace',
  monsterCostPerTick: 1,
  slowMax: 0.15,
  startDelayMaxTicks: 60,
  alarmToContactSeconds: 30,
  spawnHalfArcDeg: 30,
  alarmDir: 'random',
  push: 'sqrt',
  fanRows: [3, 5],
  pushCap: 3,
  pushLinearStep: 0.25,
  otters: 3,
  otterGun: OTTER_GUN,
  crew: 'shoot',
  repairPerSecond: 7.5,
  repairRecheckTicks: 30,
  repairSwitchMargin: 0.1,
  otterCostPerTick: 1,
  mode: 'anchored',
  foldTicks: 150,
  machineTicksPerTile: 20,
  movingShotMult: 0.25,
  pushWhileMoving: true,
  maxSeconds: 600,
  stopAtFirstWreck: false,
  snapshotAfterContact: null,
};

export type EndReason2 = 'allDead' | 'timeout' | 'wreck';

export interface Snapshot {
  t: number;
  deck: number;
  walls: { x: number; y: number; hp: number; intact: boolean; turret: boolean }[];
  otters: { x: number; y: number }[];
  /** role: strike | push | walk | wait | stepUp | otter */
  monsters: { x: number; y: number; role: string; spot: number }[];
  spots: { x: number; y: number; wx: number; wy: number; crowd: number }[];
  alarmAngleDeg: number;
}

export interface RunResult2 {
  alarmAngleDeg: number;
  /** First monster takes a strike spot (seconds after the alarm). */
  contactAt: number | null;
  firstHitAt: number | null;
  firstWreckAt: number | null;
  /** Was the first wrecked wall a corner tile? */
  firstWreckCorner: boolean | null;
  endAt: number;
  endReason: EndReason2;
  wrecks: number;
  turretsLost: number;
  killsTurret: number;
  killsOtter: number;
  alive: number;
  wallDamage: number;
  repaired: number;
  hits: number;
  /** Mean push multiplier over all wall hits. */
  meanMult: number;
  maxCrowd: number;
  /** Largest number of monsters standing outside any place at one time, after contact. */
  waitMax: number;
  /** Mean number of such monsters per tick, from contact to the end. */
  waitMean: number;
  /** Mean number of monsters walking per tick, from contact to the end. */
  walkMean: number;
  /** First monster stands next to an otter. */
  otterReachAt: number | null;
  /** Monster-seconds spent striking otters (otters are not hurt in this lab). */
  otterContactSeconds: number;
  snapshot: Snapshot | null;
}

// ------------------------------------------------------------------ grid helpers
const MARGIN = 140;
const INF = 0x3fffffff;
const OUTSIDE = 0;
const INTERIOR = 1;
const WALL = 2;
const WRECK = 3;
const BORDER = 4;
/** The first field (every strike spot free, all walls intact) depends only on the deck size; cached across runs. */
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

type Role = 'walk' | 'stepUp' | 'strike' | 'push' | 'otter' | 'dead';

interface Mon {
  id: number;
  hp: number;
  x: number;
  y: number;
  role: Role;
  delay: number;
  /** Progress per tick, thousandths of a cost unit. */
  speed: number;
  stepping: boolean;
  tx: number;
  ty: number;
  stepCost: number;
  prog: number;
  /** Walker with no reachable place: waits, keeping its spot relative to the machine. */
  waiting: boolean;
  spot: number;
  fanSlot: number;
  timer: number;
}

interface Spot {
  tile: number;
  x: number;
  y: number;
  wall: number;
  /** Fan tiles in step-up order: row 1 centre, left, right; row 2 centre, inner left, inner right, ... */
  fan: number[];
  occupant: number;
  pushers: number[];
}

interface Wall {
  x: number;
  y: number;
  hp: number;
  intact: boolean;
  turret: number;
  spots: number[];
  /** Interior tile a repairing otter works from. */
  rx: number;
  ry: number;
}

interface Turret {
  wall: number;
  alive: boolean;
  cooldown: number;
  vis: Int8Array;
}

interface Otter {
  x: number;
  y: number;
  /** Outer walls this otter sees over (the walls its firing step touches). */
  clear: number[];
  cooldown: number;
  vis: Int8Array;
  stepping: boolean;
  tx: number;
  ty: number;
  stepCost: number;
  prog: number;
  target: number;
}

function segHitsBox(x0: number, y0: number, x1: number, y1: number, bx: number, by: number, h: number): boolean {
  // Slab test against the square [bx-h, bx+h] x [by-h, by+h].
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

export function pushMultiplier(curve: PushCurve, crowd: number, cap: number, step: number): number {
  if (curve === 'none') return 1;
  const raw = curve === 'sqrt' ? Math.sqrt(crowd) : 1 + step * (crowd - 1);
  return Math.min(cap, raw);
}

// ------------------------------------------------------------------ the raid
export function runRaid2(p: Params2, seed: number): RunResult2 {
  const states: Record<string, number> = {};
  const spawnRng: Rng = bindRng(states, seed, 'spawn');
  const crowdRng: Rng = bindRng(states, seed, 'crowd');
  const combatRng: Rng = bindRng(states, seed, 'combat');

  const D = p.deck;
  const W = D + 2 * MARGIN;
  const N2 = W * W;
  const lo = MARGIN;
  const hi = MARGIN + D - 1;
  const idx = (x: number, y: number): number => y * W + x;
  const kind = new Uint8Array(N2);
  const otterAt = new Uint8Array(N2);
  const standing = new Int32Array(N2).fill(-1);
  const spotOf = new Int32Array(N2).fill(-1);
  const fanOf = new Map<number, number[]>();

  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const t = idx(x, y);
      if (x === 0 || y === 0 || x === W - 1 || y === W - 1) kind[t] = BORDER;
      else if (x >= lo && x <= hi && y >= lo && y <= hi) {
        kind[t] = x === lo || x === hi || y === lo || y === hi ? WALL : INTERIOR;
      } else kind[t] = OUTSIDE;
    }
  }
  const isDeck = (x: number, y: number): boolean => x >= lo && x <= hi && y >= lo && y <= hi;
  const passable = (t: number): boolean => {
    const k = kind[t]!;
    return k !== WALL && k !== BORDER && otterAt[t] === 0;
  };

  // Walls, spots, fans.
  const walls: Wall[] = [];
  const wallAt = new Int32Array(N2).fill(-1);
  for (let y = lo; y <= hi; y++) {
    for (let x = lo; x <= hi; x++) {
      if (kind[idx(x, y)] !== WALL) continue;
      const rx = Math.min(hi - 1, Math.max(lo + 1, x));
      const ry = Math.min(hi - 1, Math.max(lo + 1, y));
      wallAt[idx(x, y)] = walls.length;
      walls.push({ x, y, hp: p.wallHp, intact: true, turret: -1, spots: [], rx, ry });
    }
  }
  const spots: Spot[] = [];
  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const sx = w.x + dx;
      const sy = w.y + dy;
      if (isDeck(sx, sy)) continue;
      // The striker faces the wall: direction (-dx, -dy). Rows go away from the wall: (dx, dy).
      const px = -dy;
      const py = dx;
      const fan: number[] = [];
      p.fanRows.forEach((width, r) => {
        const half = (width - 1) / 2;
        const order: number[] = [0];
        for (let k = 1; k <= half; k++) order.push(-k, k);
        for (const o of order) fan.push(idx(sx + dx * (r + 1) + px * o, sy + dy * (r + 1) + py * o));
      });
      const si = spots.length;
      spots.push({ tile: idx(sx, sy), x: sx, y: sy, wall: wi, fan, occupant: -1, pushers: [] });
      spotOf[idx(sx, sy)] = si;
      w.spots.push(si);
      for (const ft of fan) {
        const l = fanOf.get(ft);
        if (l) l.push(si);
        else fanOf.set(ft, [si]);
      }
    }
  }

  // Turrets on the four corner walls.
  const turrets: Turret[] = [];
  for (let wi = 0; wi < walls.length; wi++) {
    const w = walls[wi]!;
    const corner = (w.x === lo || w.x === hi) && (w.y === lo || w.y === hi);
    if (!corner) continue;
    w.turret = turrets.length;
    turrets.push({ wall: wi, alive: true, cooldown: 0, vis: new Int8Array(N2) });
  }

  // ---- alarm direction, otters on firing steps
  const dirAngle: Record<AlarmDir, number> = { random: 0, behind: Math.PI, side: Math.PI / 2, ahead: 0 };
  const theta = p.alarmDir === 'random' ? spawnRng.range(0, 2 * Math.PI) : dirAngle[p.alarmDir];
  const mid = (lo + hi) / 2;
  const steps = [
    { x: mid, y: lo + 1, wall: idx(mid, lo), nx: 0, ny: -1 },
    { x: hi - 1, y: mid, wall: idx(hi, mid), nx: 1, ny: 0 },
    { x: mid, y: hi - 1, wall: idx(mid, hi), nx: 0, ny: 1 },
    { x: lo + 1, y: mid, wall: idx(lo, mid), nx: -1, ny: 0 },
  ];
  const ax = Math.cos(theta);
  const ay = Math.sin(theta);
  let first = 0;
  for (let i = 1; i < steps.length; i++) {
    const s = steps[i]!;
    const f = steps[first]!;
    if (s.nx * ax + s.ny * ay > f.nx * ax + f.ny * ay + 1e-12) first = i;
  }
  const f0 = steps[first]!;
  const order = steps
    .map((s, i) => ({ i, d: Math.hypot(s.x - f0.x, s.y - f0.y) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((o) => o.i);
  const otters: Otter[] = [];
  for (let k = 0; k < Math.min(p.otters, steps.length); k++) {
    const s = steps[order[k]!]!;
    otters.push({
      x: s.x,
      y: s.y,
      clear: [wallAt[s.wall]!],
      cooldown: 0,
      vis: new Int8Array(N2),
      stepping: false,
      tx: 0,
      ty: 0,
      stepCost: 0,
      prog: 0,
      target: -1,
    });
    otterAt[idx(s.x, s.y)] = 1;
  }

  // ---- monsters (positions filled after the first field)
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
      timer: 0,
    });
  }

  // ---- machine state
  type Phase = 'anchored' | 'folding' | 'moving';
  let phase: Phase = p.mode === 'anchored' ? 'anchored' : 'folding';
  let wreckExists = false;
  /** A straight (non-corner) wall is wrecked, so outside and inside connect. A wrecked corner alone does not
   * (no corner cutting: its two inside neighbours are walls). */
  let interiorOpen = false;
  const pushActive = (): boolean => p.push !== 'none' && (phase !== 'moving' || p.pushWhileMoving);
  /** In the 'goInside' variant, walls stop being targets once any wall is wrecked. */
  const wallsTargeted = (): boolean => !(interiorOpen && p.afterBreach === 'goInside');

  // ---- flow field (Dial's buckets, early stop once every walker's tile is settled)
  const dist = new Int32Array(N2).fill(INF);
  const settled = new Uint32Array(N2);
  const needMark = new Uint32Array(N2);
  const touched: number[] = [];
  const buckets: number[][] = [];
  let version = 0;
  let complete = false;
  let dirty = true;
  let resetAll = false;

  const isFreeSpot = (t: number): boolean => {
    const si = spotOf[t]!;
    if (si < 0 || !wallsTargeted()) return false;
    const s = spots[si]!;
    return walls[s.wall]!.intact && s.occupant < 0;
  };
  const activeFanSpots = (t: number): number[] => {
    if (!pushActive() || !wallsTargeted() || standing[t]! >= 0) return [];
    const l = fanOf.get(t);
    if (!l) return [];
    return l.filter((si) => {
      const s = spots[si]!;
      return s.occupant >= 0 && walls[s.wall]!.intact;
    });
  };
  const facesOtter = (t: number): boolean => {
    if (!wreckExists || standing[t]! >= 0 || !passable(t)) return false;
    return otterAt[t + 1] === 1 || otterAt[t - 1] === 1 || otterAt[t + W] === 1 || otterAt[t - W] === 1;
  };

  const recompute = (full = false): void => {
    version++;
    dirty = false;
    if (resetAll) {
      dist.fill(INF);
      resetAll = false;
    } else for (const t of touched) dist[t] = INF;
    touched.length = 0;
    const addGoal = (t: number): void => {
      if (dist[t] === 0 || !passable(t)) return;
      dist[t] = 0;
      touched.push(t);
      (buckets[0] ??= []).push(t);
    };
    if (wallsTargeted()) for (const s of spots) if (walls[s.wall]!.intact && s.occupant < 0) addGoal(s.tile);
    if (pushActive() && wallsTargeted()) {
      for (const s of spots) {
        if (s.occupant < 0 || !walls[s.wall]!.intact) continue;
        for (const ft of s.fan) if (standing[ft]! < 0) addGoal(ft);
      }
    }
    if (wreckExists) {
      for (const o of otters) {
        const t = idx(o.x, o.y);
        for (const n of [t + 1, t - 1, t + W, t - W]) if (standing[n]! < 0) addGoal(n);
      }
    }
    let needLeft = 0;
    for (const m of mons) {
      if (m.role !== 'walk') continue;
      const t = idx(m.x, m.y);
      if (needMark[t] !== version) {
        needMark[t] = version;
        needLeft++;
      }
    }
    let stopAt = full ? INF : needLeft === 0 ? -1 : INF;
    complete = true;
    for (let c = 0; c < buckets.length; c++) {
      const b = buckets[c];
      if (!b || b.length === 0) continue;
      if (c > stopAt) {
        complete = false;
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
        for (const [dx, dy, cost] of DIRS) {
          const n = idx(ux + dx, uy + dy);
          if (!passable(n)) continue;
          if (dx !== 0 && dy !== 0 && (!passable(idx(ux + dx, uy)) || !passable(idx(ux, uy + dy)))) continue;
          const nd = c + cost;
          if (nd < dist[n]!) {
            if (dist[n] === INF) touched.push(n);
            dist[n] = nd;
            (buckets[nd] ??= []).push(n);
          }
        }
      }
      b.length = 0;
    }
  };
  /** Field value, INF if unreachable, -1 if not computed that far. */
  const fieldAt = (t: number): number => {
    if (settled[t] === version) return dist[t]!;
    return complete ? INF : -1;
  };

  // ---- spawn: the line exactly `alarmToContactSeconds` of walking away, within the arc
  const cacheKey = `${D}`;
  const cached = firstFieldCache.get(cacheKey);
  if (cached) {
    version++;
    dist.set(cached.dist);
    for (let i = 0; i < cached.reached.length; i++) settled[cached.reached[i]!] = version;
    complete = true;
    resetAll = true;
    dirty = false;
  } else {
    recompute(true);
    const reached: number[] = [];
    for (let t = 0; t < N2; t++) if (settled[t] === version) reached.push(t);
    firstFieldCache.set(cacheKey, { dist: dist.slice(), reached: Int32Array.from(reached) });
  }
  const lineCost = Math.round(p.alarmToContactSeconds * p.tps * p.monsterCostPerTick);
  const halfArc = (p.spawnHalfArcDeg * Math.PI) / 180;
  const cands: number[] = [];
  for (let t = 0; t < N2; t++) {
    const d = fieldAt(t);
    if (d < lineCost || d >= lineCost + 14 || d === INF) continue;
    const x = t % W;
    const y = (t - x) / W;
    let da = Math.atan2(y - mid, x - mid) - theta;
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
  // The first field stays valid until the first place changes.
  dirty = false;

  // ---- result bookkeeping
  const res: RunResult2 = {
    alarmAngleDeg: Math.round(((theta * 180) / Math.PI) * 10) / 10,
    contactAt: null,
    firstHitAt: null,
    firstWreckAt: null,
    firstWreckCorner: null,
    endAt: 0,
    endReason: 'timeout',
    wrecks: 0,
    turretsLost: 0,
    killsTurret: 0,
    killsOtter: 0,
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
    snapshot: null,
  };
  let multSum = 0;
  let waitSum = 0;
  let walkSum = 0;
  let ticksAfterContact = 0;
  let otterContactTicks = 0;
  let contactTick = -1;
  let tick = 0;
  let stopNow = false;

  const sec = (t: number): number => Math.round((t / p.tps) * 1000) / 1000;

  // ---- role changes
  const becomeWalker = (m: Mon): void => {
    if (m.role === 'push' || m.role === 'otter' || m.role === 'strike') standing[idx(m.x, m.y)] = -1;
    m.role = 'walk';
    m.spot = -1;
    m.fanSlot = -1;
    m.stepping = false;
    m.prog = 0;
    m.waiting = false;
    m.timer = 0;
    dirty = true;
  };
  /** Pick which striker a monster in a shared fan tile pushes: smallest crowd, then more central slot, then index. */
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
  const stepUp = (si: number): void => {
    const s = spots[si]!;
    s.occupant = -1;
    if (!walls[s.wall]!.intact || s.pushers.length === 0) {
      dirty = true;
      return;
    }
    let bi = 0;
    for (let k = 1; k < s.pushers.length; k++) {
      if (mons[s.pushers[k]!]!.fanSlot < mons[s.pushers[bi]!]!.fanSlot) bi = k;
    }
    const m = mons[s.pushers[bi]!]!;
    s.pushers.splice(bi, 1);
    standing[idx(m.x, m.y)] = -1;
    m.role = 'stepUp';
    m.fanSlot = -1;
    m.stepping = false;
    m.prog = 0;
    s.occupant = m.id;
    dirty = true;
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
      const t = idx(m.x, m.y);
      standing[t] = -1;
      const alt = activeFanSpots(t);
      if (alt.length > 0) joinFan(m, pickFanSpot(t, alt), t);
      else becomeWalker(m);
    }
    dirty = true;
  };
  const die = (m: Mon): void => {
    const t = idx(m.x, m.y);
    if (m.role === 'strike' || m.role === 'stepUp') {
      if (m.role === 'strike') standing[t] = -1;
      const si = m.spot;
      m.role = 'dead';
      stepUp(si);
    } else if (m.role === 'push') {
      const s = spots[m.spot]!;
      s.pushers.splice(s.pushers.indexOf(m.id), 1);
      standing[t] = -1;
      m.role = 'dead';
    } else if (m.role === 'otter') {
      standing[t] = -1;
      m.role = 'dead';
    } else m.role = 'dead';
    dirty = true;
  };
  const resetVis = (): void => {
    for (const tu of turrets) tu.vis.fill(0);
    for (const o of otters) o.vis.fill(0);
  };
  const wreck = (wi: number): void => {
    const w = walls[wi]!;
    w.intact = false;
    w.hp = 0;
    kind[idx(w.x, w.y)] = WRECK;
    res.wrecks++;
    if (res.firstWreckAt === null) res.firstWreckAt = sec(tick);
    const targetedBefore = wallsTargeted();
    wreckExists = true;
    const corner = (w.x === lo || w.x === hi) && (w.y === lo || w.y === hi);
    if (!corner) interiorOpen = true;
    if (res.firstWreckCorner === null) res.firstWreckCorner = corner;
    if (w.turret >= 0 && turrets[w.turret]!.alive) {
      turrets[w.turret]!.alive = false;
      res.turretsLost++;
    }
    if (targetedBefore && !wallsTargeted()) for (let si = 0; si < spots.length; si++) releaseSpotCrowd(si);
    else for (const si of w.spots) releaseSpotCrowd(si);
    resetVis();
    dirty = true;
    if (p.stopAtFirstWreck) stopNow = true;
  };

  /** Try to take the place under a monster. */
  const claim = (m: Mon): boolean => {
    const t = idx(m.x, m.y);
    if (isFreeSpot(t)) {
      const si = spotOf[t]!;
      const s = spots[si]!;
      s.occupant = m.id;
      m.role = 'strike';
      m.spot = si;
      m.timer = p.strikeTicks - p.firstHitTicks;
      m.waiting = false;
      standing[t] = m.id;
      if (contactTick < 0) {
        contactTick = tick;
        res.contactAt = sec(tick);
      }
      dirty = true;
      return true;
    }
    const fs = activeFanSpots(t);
    if (fs.length > 0) {
      joinFan(m, pickFanSpot(t, fs), t);
      dirty = true;
      return true;
    }
    if (facesOtter(t)) {
      m.role = 'otter';
      m.waiting = false;
      standing[t] = m.id;
      if (res.otterReachAt === null) res.otterReachAt = sec(tick);
      dirty = true;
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
  /** Greedy step on open ground toward (gx, gy); used for stepping up and by otters. */
  const greedyStep = (m: Mon | Otter, gx: number, gy: number): boolean => {
    const dx = Math.sign(gx - m.x);
    const dy = Math.sign(gy - m.y);
    if (dx === 0 && dy === 0) return false;
    const ok = (x: number, y: number): boolean => {
      const k = kind[idx(x, y)]!;
      return k !== WALL && k !== BORDER;
    };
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

  /** A walker between steps: take a place, or step downhill on the field, or wait. */
  const decide = (m: Mon): void => {
    if (claim(m)) {
      m.prog = 0;
      return;
    }
    const t = idx(m.x, m.y);
    let v = fieldAt(t);
    if (v < 0) {
      recompute();
      v = fieldAt(t);
    }
    if (v === INF || v < 0) {
      m.waiting = true;
      m.prog = 0;
      return;
    }
    m.waiting = false;
    if (v === 0) {
      // The place was just taken; the field is refreshed next tick.
      dirty = true;
      m.prog = 0;
      return;
    }
    const opts: [number, number, number][] = [];
    for (const [dx, dy, cost] of DIRS) {
      const nx = m.x + dx;
      const ny = m.y + dy;
      const n = idx(nx, ny);
      if (!passable(n)) continue;
      if (dx !== 0 && dy !== 0 && (!passable(idx(nx, m.y)) || !passable(idx(m.x, ny)))) continue;
      const fv = fieldAt(n);
      if (fv >= 0 && fv !== INF && fv + cost === v) opts.push([nx, ny, cost]);
    }
    if (opts.length === 0) {
      dirty = true;
      m.prog = 0;
      return;
    }
    const pick = opts.length === 1 ? opts[0]! : opts[crowdRng.int(0, opts.length - 1)]!;
    startStep(m, pick[0], pick[1], pick[2]);
  };

  // ---- sight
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
      for (let wi = 0; wi < walls.length && !blocked; wi++) {
        const w = walls[wi]!;
        if (!w.intact || wi === ownWall || clear.includes(wi)) continue;
        if (segHitsBox(px, py, tx, ty, w.x, w.y, 0.5 - 1e-6)) blocked = true;
      }
      if (!blocked) {
        seen = true;
        break;
      }
    }
    vis[t] = seen ? 1 : 2;
    return seen;
  };
  const shootAt = (by: 'turret' | 'otter', m: Mon, chance: number, dmg: number): void => {
    if (!combatRng.chance(chance)) return;
    m.hp -= dmg;
    if (m.hp <= 1e-9) {
      if (by === 'turret') res.killsTurret++;
      else res.killsOtter++;
      die(m);
    }
  };
  const nearestTarget = (
    sx: number,
    sy: number,
    range: number,
    vis: Int8Array,
    clear: number[],
    ownWall: number,
  ): Mon | null => {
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
  /** Does this monster move with the machine (inside, clinging, pushing, or keeping pace while waiting)? */
  const movesWithMachine = (m: Mon): boolean => m.role !== 'walk' || m.waiting || isDeck(m.x, m.y);

  const snapshot = (): Snapshot => ({
    t: sec(tick),
    deck: D,
    walls: walls.map((w) => ({ x: w.x - lo, y: w.y - lo, hp: w.hp, intact: w.intact, turret: w.turret >= 0 && turrets[w.turret]!.alive })),
    otters: otters.map((o) => ({ x: o.x - lo, y: o.y - lo })),
    monsters: mons
      .filter((m) => m.role !== 'dead')
      .map((m) => ({ x: m.x - lo, y: m.y - lo, role: m.role === 'walk' ? (m.waiting ? 'wait' : 'walk') : m.role, spot: m.spot })),
    spots: spots.map((s) => ({
      x: s.x - lo,
      y: s.y - lo,
      wx: walls[s.wall]!.x - lo,
      wy: walls[s.wall]!.y - lo,
      crowd: s.occupant >= 0 ? 1 + (pushActive() ? s.pushers.length : 0) : 0,
    })),
    alarmAngleDeg: res.alarmAngleDeg,
  });

  // ------------------------------------------------------------------ main loop
  const maxTicks = Math.round(p.maxSeconds * p.tps);
  const snapTicks = p.snapshotAfterContact === null ? -1 : Math.round(p.snapshotAfterContact * p.tps);
  for (tick = 0; tick <= maxTicks; tick++) {
    // Machine.
    if (p.mode === 'chase') {
      const was = phase;
      phase = tick < p.foldTicks ? 'folding' : 'moving';
      if (was !== 'moving' && phase === 'moving' && !pushActive()) {
        // Crowds stop pushing once the machine moves (push-off variant): pushers look for other places.
        for (const s of spots) {
          const ps = s.pushers.slice();
          s.pushers.length = 0;
          for (const pid of ps) becomeWalker(mons[pid]!);
        }
      }
      if (phase === 'moving' && tick > p.foldTicks && (tick - p.foldTicks) % p.machineTicksPerTile === 0) {
        // The machine moves one tile along +x: everything that does not move with it slides back one tile.
        for (const m of mons) {
          if (m.role === 'dead') continue;
          const started = tick >= m.delay;
          if (started && (m.role !== 'walk' || m.waiting)) continue;
          if (isDeck(m.x, m.y)) continue;
          if (m.x - 1 <= 0 || isDeck(m.x - 1, m.y)) continue; // bumped by the hull (or the lab edge)
          m.x -= 1;
          if (m.stepping) {
            m.tx -= 1;
            if (isDeck(m.tx, m.ty) || kind[idx(m.tx, m.ty)] === BORDER) {
              m.stepping = false;
              m.prog = 0;
            }
          }
        }
      }
    }
    if (dirty) recompute();

    // Monsters.
    for (const m of mons) {
      if (m.role === 'dead' || tick < m.delay) continue;
      if (m.role === 'walk' || m.role === 'stepUp') {
        if (m.stepping) {
          m.prog += m.speed;
          if (m.prog < m.stepCost * 1000) continue;
          m.prog -= m.stepCost * 1000;
          m.x = m.tx;
          m.y = m.ty;
          m.stepping = false;
        }
        if (m.role === 'walk') decide(m);
        else {
          const s = spots[m.spot]!;
          if (m.x === s.x && m.y === s.y) {
            m.role = 'strike';
            m.timer = p.strikeTicks - p.firstHitTicks;
            m.prog = 0;
            standing[s.tile] = m.id;
          } else if (!greedyStep(m, s.x, s.y)) {
            m.prog = 0;
          }
        }
        continue;
      }
      if (m.role === 'strike') {
        m.timer++;
        if (m.timer < p.strikeTicks) continue;
        m.timer = 0;
        const s = spots[m.spot]!;
        const w = walls[s.wall]!;
        const crowd = 1 + (pushActive() ? s.pushers.length : 0);
        const mult = pushMultiplier(p.push, crowd, p.pushCap, p.pushLinearStep);
        const dmg = Math.min(w.hp, p.wallDamagePerHit * mult);
        w.hp -= dmg;
        res.wallDamage += dmg;
        res.hits++;
        multSum += mult;
        if (crowd > res.maxCrowd) res.maxCrowd = crowd;
        if (res.firstHitAt === null) res.firstHitAt = sec(tick);
        if (w.hp <= 1e-9) wreck(s.wall);
        continue;
      }
      if (m.role === 'otter') otterContactTicks++;
    }

    // Turrets: lever down and anchored.
    if (phase === 'anchored') {
      const k = p.turretKind;
      for (const tu of turrets) {
        if (!tu.alive) continue;
        if (tu.cooldown > 0) tu.cooldown--;
        if (tu.cooldown > 0) continue;
        const w = walls[tu.wall]!;
        const target = nearestTarget(w.x, w.y, k.range, tu.vis, [], tu.wall);
        if (!target) continue;
        tu.cooldown = k.shotTicks;
        shootAt('turret', target, k.hitChance, k.damagePerHit);
      }
    }

    // Otters.
    if (p.crew === 'shoot') {
      const g = p.otterGun;
      for (const o of otters) {
        if (o.cooldown > 0) o.cooldown--;
        if (o.cooldown > 0) continue;
        const target = nearestTarget(o.x, o.y, g.range, o.vis, o.clear, -1);
        if (!target) continue;
        o.cooldown = g.shotTicks;
        const chance = phase === 'moving' && !movesWithMachine(target) ? g.hitChance * p.movingShotMult : g.hitChance;
        shootAt('otter', target, chance, g.damagePerHit);
      }
    } else if (phase !== 'anchored') {
      // Repair (peacetime only: the lever is up). One otter per wall tile.
      const perTick = p.repairPerSecond / p.tps;
      for (const o of otters) {
        const cur = o.target >= 0 ? walls[o.target]! : null;
        const curDone = !cur || !cur.intact || cur.hp >= p.wallHp;
        if (curDone || tick % p.repairRecheckTicks === 0) {
          let best = curDone ? -1 : o.target;
          let bestHp = curDone ? INF : cur!.hp - p.repairSwitchMargin * p.wallHp;
          for (let wi = 0; wi < walls.length; wi++) {
            const w = walls[wi]!;
            if (!w.intact || w.hp >= p.wallHp) continue;
            if (otters.some((o2) => o2 !== o && o2.target === wi)) continue;
            if (w.hp < bestHp - 1e-9) {
              best = wi;
              bestHp = w.hp;
            }
          }
          o.target = best;
        }
        if (o.stepping) {
          o.prog += 1000 * p.otterCostPerTick;
          if (o.prog < o.stepCost * 1000) continue;
          o.prog -= o.stepCost * 1000;
          otterAt[idx(o.x, o.y)] = 0;
          o.x = o.tx;
          o.y = o.ty;
          otterAt[idx(o.x, o.y)] = 1;
          o.stepping = false;
          if (wreckExists) dirty = true;
        }
        if (o.target < 0) {
          o.prog = 0;
          continue;
        }
        const w = walls[o.target]!;
        if (o.x === w.rx && o.y === w.ry) {
          o.prog = 0;
          const add = Math.min(perTick, p.wallHp - w.hp);
          w.hp += add;
          res.repaired += add;
        } else if (!greedyStep(o, w.rx, w.ry)) o.prog = 0;
      }
    }

    // Measures after contact.
    if (contactTick >= 0) {
      ticksAfterContact++;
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
    }

    // End checks.
    res.endAt = sec(tick);
    if (stopNow) {
      res.endReason = 'wreck';
      break;
    }
    if (mons.every((m) => m.role === 'dead')) {
      res.endReason = 'allDead';
      break;
    }
  }
  res.alive = mons.filter((m) => m.role !== 'dead').length;
  res.meanMult = res.hits > 0 ? Math.round((multSum / res.hits) * 1000) / 1000 : 0;
  res.waitMean = ticksAfterContact > 0 ? Math.round((waitSum / ticksAfterContact) * 1000) / 1000 : 0;
  res.walkMean = ticksAfterContact > 0 ? Math.round((walkSum / ticksAfterContact) * 1000) / 1000 : 0;
  res.otterContactSeconds = sec(otterContactTicks);
  res.wallDamage = Math.round(res.wallDamage * 1000) / 1000;
  res.repaired = Math.round(res.repaired * 1000) / 1000;
  return res;
}
