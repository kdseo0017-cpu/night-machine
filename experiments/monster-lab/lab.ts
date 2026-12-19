/**
 * Monster behaviour lab — a small headless model of one raid against the moving machine.
 *
 * This is NOT game code and NOT a spec. It exists to give the director a feel for numbers before
 * the monster-behaviour tuning talk. Every number in `REF` is an experiment assumption: none of it
 * goes into `src/config`, and none of it is a rule.
 *
 * What the model holds (fixed facts from docs/DECISIONS.md, 2026-12-19):
 *  - monsters are faster than the machine and follow to the end;
 *  - nothing fires while the machine moves, nor while the anchor folds or deploys (5 s each);
 *  - combat = lever down (anchored, turrets on): no repair then; a chase is peacetime, so the crew repairs;
 *  - a partly damaged wall heals with work time only; a wreck costs 25% of the wall to fix;
 *  - monsters hit walls first; a falling wall drops and wrecks its turret; a wrecked wall is a passable hole;
 *  - no new raids in the dark-era warning; monsters still present at the dark era vanish (no damage meanwhile).
 *
 * Simplified world: one square deck (deck x deck tiles) ringed by one wall; four turrets on the corner walls;
 * the generator ("core") in the middle; an empty interior. Monsters live in the machine's frame of reference:
 * outside they walk on the ring of tiles just outside the wall, inside they walk straight to the core.
 *
 * Determinism: all randomness comes from the engine's named streams (src/core/rng.ts) seeded per run.
 */
import { bindRng } from '../../src/core/rng.ts';
import type { Rng } from '../../src/core/rng.ts';

export type Behavior = 'nearest' | 'weakest' | 'turretFirst' | 'surround';
/** How monsters strike a moving machine: keep pace and hit at full rate, or stop to strike and catch up. */
export type ChaseStrike = 'onTheMove' | 'stopToStrike';
/**
 * stand: anchored, lever down at the alarm (combat).
 * run: lever up; fold the anchor (unless already moving) and keep moving; the crew repairs.
 * runThenAnchor: like run, but at the first wrecked wall deploy the anchor and fight.
 * leverUp: anchored with the lever up (peacetime): no fire, the crew repairs. The "keep one alive" stall check.
 */
export type Policy = 'stand' | 'run' | 'runThenAnchor' | 'leverUp';
export type SpawnDir = 'random' | 'behind' | 'side' | 'ahead';

export interface Params {
  /** Step length in seconds. */
  dt: number;
  /** Deck side in tiles; the wall ring is the outermost ring of tiles. */
  deck: number;
  /** Monster speed, tiles per second. */
  monsterSpeed: number;
  /** Monster speed / machine speed (> 1). */
  speedRatio: number;
  /** Seconds to fold or to deploy the anchor (fact: 5). */
  anchorSeconds: number;
  wallHp: number;
  coreHp: number;
  /** Expected damage per second of one turret (shots x hit chance x damage). */
  turretDps: number;
  turretRange: number;
  turretShotInterval: number;
  turretHitChance: number;
  monsters: number;
  monsterHp: number;
  /** Expected wall damage per second of one monster at full strike rate. */
  monsterDps: number;
  monsterAttackInterval: number;
  /** Distance from the machine centre at which the raid appears (the alarm). */
  spawnDistance: number;
  /** Raid group spread, degrees. */
  spawnArcDeg: number;
  spawnDir: SpawnDir;
  behavior: Behavior;
  chaseStrike: ChaseStrike;
  /** After a wall is wrecked, do monsters go through the hole to the core? */
  breachEntry: boolean;
  otters: number;
  otterSpeed: number;
  /** Repair speed of one otter, HP per second. */
  repairPerOtter: number;
  /** How many otters may repair the same wall tile at once. */
  repairersPerWall: number;
  /** May the crew rebuild wrecked walls during a chase (costs 25% of a wall each)? Only without breach entry. */
  wreckFixInChase: boolean;
  policy: Policy;
  /** Machine already moving at the alarm (else it starts anchored and must fold first). */
  startMoving: boolean;
  /** Seconds after the alarm when the dark era begins; null = no dark era in this run. */
  darkAt: number | null;
  maxSeconds: number;
  /** End the run at the first wrecked wall (for "time to first breach" sweeps). */
  stopAtFirstWreck: boolean;
  /** "weakest" monsters look for a weaker wall this often (seconds)... */
  weakestRecheck: number;
  /** ...and switch only if it is weaker by this share of a wall's full HP. */
  weakestMargin: number;
  /** "surround" monsters avoid walls within this ring distance of another monster's target. */
  surroundRadius: number;
}

/** Reference assumptions. See README.md for where each value comes from. */
export const REF: Params = {
  dt: 0.1,
  deck: 9,
  monsterSpeed: 3,
  speedRatio: 1.5,
  anchorSeconds: 5,
  wallHp: 300,
  coreHp: 600,
  turretDps: 10,
  turretRange: 10,
  turretShotInterval: 0.5,
  turretHitChance: 0.8,
  monsters: 6,
  monsterHp: 100,
  monsterDps: 10,
  monsterAttackInterval: 1,
  spawnDistance: 90,
  spawnArcDeg: 60,
  spawnDir: 'random',
  behavior: 'nearest',
  chaseStrike: 'onTheMove',
  breachEntry: false,
  otters: 3,
  otterSpeed: 3,
  repairPerOtter: 10,
  repairersPerWall: 1,
  wreckFixInChase: false,
  policy: 'stand',
  startMoving: false,
  darkAt: null,
  maxSeconds: 600,
  stopAtFirstWreck: false,
  weakestRecheck: 1,
  weakestMargin: 0.1,
  surroundRadius: 3,
};

export type EndReason = 'allDead' | 'dark' | 'coreLost' | 'timeout' | 'wreck';

export interface RunResult {
  /** First monster reaches the wall ring (seconds after the alarm); null if none did. */
  contactAt: number | null;
  endAt: number;
  endReason: EndReason;
  firstWreckAt: number | null;
  /** Wall-wreck events (a rebuilt wall wrecked again counts again). */
  wrecks: number;
  /** Walls still wrecked when the run ends. */
  wallsDownAtEnd: number;
  wreckFixes: number;
  turretsLost: number;
  coreDamage: number;
  coreLost: boolean;
  kills: number;
  wallDamage: number;
  repaired: number;
  maxInside: number;
}

interface Wall {
  x: number;
  y: number;
  /** Ring position of the outside tile monsters strike from. */
  s: number;
  /** Inside tile the crew repairs from. */
  rx: number;
  ry: number;
  hp: number;
  turret: boolean;
  turretAlive: boolean;
  turretCooldown: number;
  /** Rebuild progress of a wreck (HP of work done); > 0 means a frame stands there. */
  fix: number;
}

type MonMode = 'approach' | 'ring' | 'inside' | 'dead';

interface Mon {
  hp: number;
  x: number;
  y: number;
  mode: MonMode;
  s: number;
  target: number;
  atTarget: boolean;
  entering: boolean;
  /** Inside: 0 = heading to the hole tile, 1 = heading to the core, 2 = at the core. */
  leg: number;
  hx: number;
  hy: number;
  atk: number;
  recheck: number;
}

interface Otter {
  x: number;
  y: number;
  target: number;
}

const SEG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];

function mod(v: number, m: number): number {
  const r = v % m;
  return r < 0 ? r + m : r;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Fastest speed toward unit direction (ux, uy) in the machine's frame when the machine moves along +x at vm
 * and the monster can run at vz in the world. The reachable relative velocities are a disc of radius vz
 * centred on (-vm, 0); only the x part of the direction matters.
 */
export function relSpeed(ux: number, vm: number, vz: number): number {
  return -vm * ux + Math.sqrt(vm * vm * ux * ux + vz * vz - vm * vm);
}

/** Ring of half-size a (the tiles just outside the wall). Position s runs counter-clockwise from (a, -a). */
function ringPoint(s: number, a: number): [number, number] {
  const L = 8 * a;
  const t = mod(s, L);
  const k = Math.min(3, Math.floor(t / (2 * a)));
  const u = t - k * 2 * a;
  if (k === 0) return [a, -a + u];
  if (k === 1) return [a - u, a];
  if (k === 2) return [-a, a - u];
  return [-a + u, -a];
}

function ringS(x: number, y: number, a: number): number {
  const eps = 1e-9;
  const L = 8 * a;
  if (Math.abs(x - a) < eps && y > -a + eps) return mod(y + a, L);
  if (Math.abs(y - a) < eps) return mod(2 * a + (a - x), L);
  if (Math.abs(x + a) < eps) return mod(4 * a + (a - y), L);
  return mod(6 * a + (x + a), L);
}

function ringDist(s1: number, s2: number, L: number): number {
  const d = mod(s2 - s1, L);
  return Math.min(d, L - d);
}

function buildWalls(p: Params): Wall[] {
  const h = (p.deck - 1) / 2;
  const a = h + 1;
  const walls: Wall[] = [];
  for (let gx = -h; gx <= h; gx++) {
    for (let gy = -h; gy <= h; gy++) {
      if (Math.max(Math.abs(gx), Math.abs(gy)) !== h) continue;
      const ox = Math.abs(gx) === h ? Math.sign(gx) : 0;
      const oy = Math.abs(gy) === h ? Math.sign(gy) : 0;
      const corner = ox !== 0 && oy !== 0;
      walls.push({
        x: gx,
        y: gy,
        s: ringS(gx + ox, gy + oy, a),
        rx: gx - ox,
        ry: gy - oy,
        hp: p.wallHp,
        turret: corner,
        turretAlive: corner,
        turretCooldown: 0,
        fix: 0,
      });
    }
  }
  walls.sort((w1, w2) => w1.s - w2.s);
  return walls;
}

export function runRaid(p: Params, seed: number): RunResult {
  const states: Record<string, number> = {};
  const spawnRng: Rng = bindRng(states, seed, 'spawn');
  const combatRng: Rng = bindRng(states, seed, 'combat');

  const h = (p.deck - 1) / 2;
  const a = h + 1;
  const L = 8 * a;
  const vz = p.monsterSpeed;
  const vmMove = vz / p.speedRatio;
  const walls = buildWalls(p);
  const wreckFixAllowed = p.wreckFixInChase && !p.breachEntry;

  const res: RunResult = {
    contactAt: null,
    endAt: 0,
    endReason: 'timeout',
    firstWreckAt: null,
    wrecks: 0,
    wallsDownAtEnd: 0,
    wreckFixes: 0,
    turretsLost: 0,
    coreDamage: 0,
    coreLost: false,
    kills: 0,
    wallDamage: 0,
    repaired: 0,
    maxInside: 0,
  };

  // --- spawn ---
  const dirAngle: Record<SpawnDir, number> = { random: 0, behind: Math.PI, side: Math.PI / 2, ahead: 0 };
  const groupAngle = p.spawnDir === 'random' ? spawnRng.range(0, 2 * Math.PI) : dirAngle[p.spawnDir];
  const arc = (p.spawnArcDeg * Math.PI) / 180;
  const mons: Mon[] = [];
  for (let i = 0; i < p.monsters; i++) {
    const ang = groupAngle + (arc > 0 ? spawnRng.range(-arc / 2, arc / 2) : 0);
    const dist = p.spawnDistance + (arc > 0 ? spawnRng.range(-5, 5) : 0);
    mons.push({
      hp: p.monsterHp,
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist,
      mode: 'approach',
      s: 0,
      target: -1,
      atTarget: false,
      entering: false,
      leg: 0,
      hx: 0,
      hy: 0,
      atk: 0,
      recheck: 0,
    });
  }

  const otters: Otter[] = [];
  for (let i = 0; i < p.otters; i++) otters.push({ x: 0, y: 0, target: -1 });

  // --- machine ---
  type Phase = 'anchored' | 'folding' | 'moving' | 'deploying';
  let phase: Phase = 'anchored';
  let phaseLeft = 0;
  let lever = false;
  if (p.policy === 'stand') lever = true;
  if (p.policy === 'run' || p.policy === 'runThenAnchor') {
    if (p.startMoving) phase = 'moving';
    else {
      phase = 'folding';
      phaseLeft = p.anchorSeconds;
    }
  }
  let coreHp = p.coreHp;

  // --- helpers ---
  const holeExists = (): boolean => walls.some((w) => w.hp <= 0);
  const nearestHole = (s: number): number => {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i] as Wall;
      if (w.hp > 0) continue;
      const d = ringDist(s, w.s, L);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const nearestIntact = (s: number, filter: (w: Wall) => boolean): number => {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i] as Wall;
      if (w.hp <= 0 || !filter(w)) continue;
      const d = ringDist(s, w.s, L);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const weakestWall = (s: number): number => {
    let best = -1;
    let bestHp = Infinity;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i] as Wall;
      if (w.hp <= 0) continue;
      const d = ringDist(s, w.s, L);
      if (w.hp < bestHp - 1e-9 || (Math.abs(w.hp - bestHp) <= 1e-9 && d < bestD)) {
        bestHp = w.hp;
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const surroundWall = (m: Mon): number => {
    let best = -1;
    let bestCrowd = Infinity;
    let bestD = Infinity;
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i] as Wall;
      if (w.hp <= 0) continue;
      let crowd = 0;
      for (const o of mons) {
        if (o === m || o.mode === 'dead' || o.entering || o.target < 0) continue;
        if (ringDist((walls[o.target] as Wall).s, w.s, L) < p.surroundRadius) crowd++;
      }
      const d = ringDist(m.s, w.s, L);
      if (crowd < bestCrowd || (crowd === bestCrowd && d < bestD)) {
        bestCrowd = crowd;
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const chooseTarget = (m: Mon): void => {
    m.atTarget = false;
    m.atk = 0;
    if (p.breachEntry && holeExists()) {
      m.entering = true;
      m.target = nearestHole(m.s);
      return;
    }
    let t = -1;
    if (p.behavior === 'nearest') t = nearestIntact(m.s, () => true);
    else if (p.behavior === 'weakest') t = weakestWall(m.s);
    else if (p.behavior === 'turretFirst') {
      t = nearestIntact(m.s, (w) => w.turretAlive);
      if (t < 0) t = nearestIntact(m.s, () => true);
    } else t = surroundWall(m);
    if (t < 0) {
      // Every wall is down: walk in.
      m.entering = true;
      t = nearestHole(m.s);
    }
    m.target = t;
  };
  const wreck = (wi: number, t: number): void => {
    const w = walls[wi] as Wall;
    w.hp = 0;
    w.fix = 0;
    res.wrecks++;
    if (res.firstWreckAt === null) res.firstWreckAt = t;
    if (w.turret && w.turretAlive) {
      w.turretAlive = false;
      res.turretsLost++;
    }
    for (const m of mons) {
      if (m.mode !== 'ring') continue;
      if (p.breachEntry) {
        if (!m.entering) {
          m.entering = true;
          m.target = nearestHole(m.s);
          m.atTarget = false;
        }
      } else if (m.target === wi) chooseTarget(m);
    }
    if (p.policy === 'runThenAnchor' && phase === 'moving') {
      phase = 'deploying';
      phaseLeft = p.anchorSeconds;
      lever = true;
    } else if (p.policy === 'runThenAnchor' && phase === 'folding') {
      // Still anchored: stop folding and fight. Re-deploying takes the remaining fold time back.
      phase = 'deploying';
      phaseLeft = p.anchorSeconds - phaseLeft;
      lever = true;
    }
  };
  const monPos = (m: Mon): [number, number] => (m.mode === 'ring' ? ringPoint(m.s, a) : [m.x, m.y]);

  const steps = Math.round(p.maxSeconds / p.dt);
  let darkReached = false;
  for (let tick = 0; tick <= steps; tick++) {
    const t = tick * p.dt;

    if (p.darkAt !== null && t >= p.darkAt) {
      darkReached = true;
      res.endAt = p.darkAt;
      res.endReason = 'dark';
      break;
    }

    const vm = phase === 'moving' ? vmMove : 0;
    const strikeRate = vm > 0 && p.chaseStrike === 'stopToStrike' ? 1 - vm / vz : 1;

    // Monsters.
    let inside = 0;
    for (const m of mons) {
      if (m.mode === 'dead') continue;
      if (m.mode === 'approach') {
        const qx = clamp(m.x, -a, a);
        const qy = clamp(m.y, -a, a);
        const dx = qx - m.x;
        const dy = qy - m.y;
        const dist = Math.hypot(dx, dy);
        const step = dist > 1e-9 ? relSpeed(dx / dist, vm, vz) * p.dt : 0;
        if (dist <= 1e-9 || step >= dist) {
          m.mode = 'ring';
          m.s = ringS(qx, qy, a);
          if (res.contactAt === null) res.contactAt = t;
          chooseTarget(m);
        } else {
          m.x += (dx / dist) * step;
          m.y += (dy / dist) * step;
        }
        continue;
      }
      if (m.mode === 'ring') {
        if (m.target < 0) chooseTarget(m);
        if (m.target < 0) continue;
        if (!m.entering && p.behavior === 'weakest') {
          m.recheck -= p.dt;
          if (m.recheck <= 0) {
            m.recheck = p.weakestRecheck;
            const best = weakestWall(m.s);
            const cur = walls[m.target] as Wall;
            if (best >= 0 && best !== m.target && (walls[best] as Wall).hp < cur.hp - p.weakestMargin * p.wallHp) {
              m.target = best;
              m.atTarget = false;
              m.atk = 0;
            }
          }
        }
        const tw = walls[m.target] as Wall;
        if (!m.atTarget) {
          const fwd = mod(tw.s - m.s, L);
          const back = L - fwd;
          const sign = fwd <= back ? 1 : -1;
          const rem = Math.min(fwd, back);
          const seg = SEG_DIRS[Math.min(3, Math.floor(mod(sign > 0 ? m.s : m.s - 1e-6, L) / (2 * a)))] as readonly [
            number,
            number,
          ];
          const step = relSpeed(seg[0] * sign, vm, vz) * p.dt;
          if (step >= rem) {
            m.s = tw.s;
            m.atTarget = true;
          } else m.s = mod(m.s + sign * step, L);
          if (!m.atTarget) continue;
        }
        if (m.entering) {
          // Through the hole.
          const [px, py] = ringPoint(m.s, a);
          m.mode = 'inside';
          m.x = px;
          m.y = py;
          m.hx = tw.x;
          m.hy = tw.y;
          m.leg = 0;
          m.atk = 0;
          continue;
        }
        if (tw.hp <= 0) {
          chooseTarget(m);
          continue;
        }
        m.atk += p.dt * strikeRate;
        while (m.atk >= p.monsterAttackInterval && tw.hp > 0) {
          m.atk -= p.monsterAttackInterval;
          const dmg = Math.min(tw.hp, p.monsterDps * p.monsterAttackInterval);
          tw.hp -= dmg;
          res.wallDamage += dmg;
          if (tw.hp <= 1e-9) wreck(m.target, t);
        }
        continue;
      }
      // Inside the machine (on the deck, so it moves with the machine).
      inside++;
      if (m.leg < 2) {
        const tx = m.leg === 0 ? m.hx : 0;
        const ty = m.leg === 0 ? m.hy : 0;
        const dx = tx - m.x;
        const dy = ty - m.y;
        const dist = Math.hypot(dx, dy);
        const reach = m.leg === 1 ? 1 : 0;
        const step = vz * p.dt;
        if (dist - reach <= step) {
          if (m.leg === 0) {
            m.x = tx;
            m.y = ty;
            m.leg = 1;
          } else {
            m.x += (dx / dist) * Math.max(0, dist - reach);
            m.y += (dy / dist) * Math.max(0, dist - reach);
            m.leg = 2;
          }
        } else {
          m.x += (dx / dist) * step;
          m.y += (dy / dist) * step;
        }
        continue;
      }
      m.atk += p.dt;
      while (m.atk >= p.monsterAttackInterval && coreHp > 0) {
        m.atk -= p.monsterAttackInterval;
        const dmg = Math.min(coreHp, p.monsterDps * p.monsterAttackInterval);
        coreHp -= dmg;
        res.coreDamage += dmg;
      }
    }
    if (inside > res.maxInside) res.maxInside = inside;

    // Turrets.
    if (phase === 'anchored' && lever) {
      const dmgPerHit = (p.turretDps * p.turretShotInterval) / p.turretHitChance;
      for (const w of walls) {
        if (!w.turretAlive) continue;
        w.turretCooldown -= p.dt;
        if (w.turretCooldown > 1e-9) continue;
        let best: Mon | null = null;
        let bestD = Infinity;
        for (const m of mons) {
          if (m.mode === 'dead') continue;
          const [mx, my] = monPos(m);
          const d = Math.hypot(mx - w.x, my - w.y);
          if (d <= p.turretRange && d < bestD) {
            bestD = d;
            best = m;
          }
        }
        if (best === null) {
          w.turretCooldown = 0;
          continue;
        }
        w.turretCooldown = p.turretShotInterval;
        if (combatRng.chance(p.turretHitChance)) {
          best.hp -= dmgPerHit;
          if (best.hp <= 1e-9) {
            best.mode = 'dead';
            best.target = -1;
            res.kills++;
          }
        }
      }
    }

    // Crew repair (peacetime only: the lever is up).
    if (!lever && p.repairPerOtter > 0) {
      for (const o of otters) {
        if (o.target >= 0) {
          const w = walls[o.target] as Wall;
          const done = w.hp > 0 ? w.hp >= p.wallHp : !wreckFixAllowed;
          if (done) o.target = -1;
        }
        if (o.target < 0) {
          let best = -1;
          let bestHp = Infinity;
          let bestD = Infinity;
          for (let i = 0; i < walls.length; i++) {
            const w = walls[i] as Wall;
            if (w.hp >= p.wallHp) continue;
            if (w.hp <= 0 && !wreckFixAllowed) continue;
            let reserved = 0;
            for (const o2 of otters) if (o2 !== o && o2.target === i) reserved++;
            if (reserved >= p.repairersPerWall) continue;
            // Damaged walls before wrecks; then the weakest; then the nearest.
            const key = w.hp > 0 ? w.hp : p.wallHp + 1;
            const d = Math.hypot(w.rx - o.x, w.ry - o.y);
            if (key < bestHp - 1e-9 || (Math.abs(key - bestHp) <= 1e-9 && d < bestD)) {
              bestHp = key;
              bestD = d;
              best = i;
            }
          }
          o.target = best;
        }
        if (o.target < 0) continue;
        const w = walls[o.target] as Wall;
        const dx = w.rx - o.x;
        const dy = w.ry - o.y;
        const dist = Math.hypot(dx, dy);
        const step = p.otterSpeed * p.dt;
        if (dist > step) {
          o.x += (dx / dist) * step;
          o.y += (dy / dist) * step;
          continue;
        }
        o.x = w.rx;
        o.y = w.ry;
        const work = p.repairPerOtter * p.dt;
        if (w.hp > 0) {
          const add = Math.min(work, p.wallHp - w.hp);
          w.hp += add;
          res.repaired += add;
        } else {
          w.fix += work;
          if (w.fix >= p.wallHp) {
            w.fix = 0;
            w.hp = p.wallHp;
            res.wreckFixes++;
          }
        }
      }
    }

    // Machine phase timers (a phase that starts this tick lasts whole ticks from the next one).
    // `wreck` may change the phase from inside the monster loop, so read it afresh (no narrowing).
    const ph = phase as Phase;
    if (ph === 'folding' || ph === 'deploying') {
      phaseLeft -= p.dt;
      if (phaseLeft <= 1e-9) phase = ph === 'folding' ? 'moving' : 'anchored';
    }

    // End checks.
    if (coreHp <= 1e-9) {
      res.coreLost = true;
      res.endAt = t;
      res.endReason = 'coreLost';
      break;
    }
    if (p.stopAtFirstWreck && res.firstWreckAt !== null) {
      res.endAt = t;
      res.endReason = 'wreck';
      break;
    }
    if (mons.every((m) => m.mode === 'dead')) {
      res.endAt = t;
      res.endReason = 'allDead';
      break;
    }
    res.endAt = t;
  }
  if (!darkReached && res.endReason === 'timeout') res.endAt = p.maxSeconds;
  res.wallsDownAtEnd = walls.filter((w) => w.hp <= 0).length;
  return res;
}
