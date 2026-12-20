/**
 * Monster lab round 2: runs the sweeps and writes results/r2_*.json. Fixed seeds (1000, 1001, ...):
 * the output is the same on every run.
 *
 *   node experiments/monster-lab/experiments2.ts            # everything
 *   node experiments/monster-lab/experiments2.ts a b        # some groups
 *   node experiments/monster-lab/experiments2.ts check      # determinism: re-run a subset, compare with the saved JSON
 *
 * a      anchored fight: swarm split x damage variant x push variant x wall HP
 * b      chase: crew (repair / shoot) x moving-shot multiplier x clinging push on/off x swarm split x damage variant
 * dir    chase by alarm direction (behind / side / ahead), one swarm size
 * scenes snapshots for the scene pictures (P1, N = 12 / 24 / 48, a few seconds after contact)
 * sens   sensitivity of two lab-only choices: the first hit's wind-up, and what monsters do after a breach
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REF2, runRaid2 } from './lab2.ts';
import type { AfterBreach, AlarmDir, Crew, Params2, PushCurve, RunResult2 } from './lab2.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'results');

const SEEDS = 100;
const SWARM = [6, 12, 24, 48];
const TOTAL_HP = 600;
const PUSHES: PushCurve[] = ['none', 'sqrt', 'linear'];
const PUSH_NAME: Record<PushCurve, string> = { none: 'P0', sqrt: 'P1', linear: 'P2' };
const DAMAGES = ['D1', 'D2'] as const;
type Damage = (typeof DAMAGES)[number];

function seeds(n: number): number[] {
  return Array.from({ length: n }, (_, i) => 1000 + i);
}
function round(v: number, d = 3): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}
function mean(xs: number[]): number {
  return xs.length === 0 ? NaN : xs.reduce((s, x) => s + x, 0) / xs.length;
}
function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] as number;
  const b = sorted[hi] as number;
  if (a === Infinity || b === Infinity) return pos === lo || b === a ? a : Infinity;
  return a + (b - a) * (pos - lo);
}
/** JSON-safe number: NaN and Infinity become null. */
function num(v: number, d = 3): number | null {
  return Number.isFinite(v) ? round(v, d) : null;
}
const sortNum = (xs: number[]): number[] => xs.slice().sort((x, y) => x - y);

function swarm(N: number, damage: Damage): Partial<Params2> {
  const hp = TOTAL_HP / N;
  return { monsters: N, monsterHp: hp, wallDamagePerHit: damage === 'D1' ? 10 : (10 * hp) / 100 };
}

function runMany(p: Params2, n = SEEDS): RunResult2[] {
  return seeds(n).map((s) => runRaid2(p, s));
}

/** Common summary of a batch. Seconds count from the alarm unless named "AfterContact". */
function summarize(rs: RunResult2[]): Record<string, number | null> {
  const contact = sortNum(rs.filter((r) => r.contactAt !== null).map((r) => r.contactAt as number));
  const wreckAfter = sortNum(
    rs.map((r) => (r.firstWreckAt === null || r.contactAt === null ? Infinity : r.firstWreckAt - r.contactAt)),
  );
  const wreckIfAny = sortNum(
    rs.filter((r) => r.firstWreckAt !== null && r.contactAt !== null).map((r) => (r.firstWreckAt as number) - (r.contactAt as number)),
  );
  const raid = sortNum(
    rs.filter((r) => r.endReason === 'allDead' && r.contactAt !== null).map((r) => r.endAt - (r.contactAt as number)),
  );
  const withHits = rs.filter((r) => r.hits > 0);
  const crowd = sortNum(rs.map((r) => r.maxCrowd));
  const reach = sortNum(
    rs.filter((r) => r.otterReachAt !== null && r.firstWreckAt !== null).map((r) => (r.otterReachAt as number) - (r.firstWreckAt as number)),
  );
  return {
    n: rs.length,
    contactMedian: num(quantile(contact, 0.5), 2),
    contactP10: num(quantile(contact, 0.1), 2),
    contactP90: num(quantile(contact, 0.9), 2),
    breachShare: num(mean(rs.map((r) => (r.firstWreckAt === null ? 0 : 1)))),
    /** Among runs with a wreck: share whose first wrecked wall was a corner tile (4 of the 32 walls). */
    firstWreckCornerShare: num(mean(rs.filter((r) => r.firstWreckCorner !== null).map((r) => (r.firstWreckCorner ? 1 : 0)))),
    /** Seconds from first contact to the first wrecked wall; null = no wreck at that quantile (in the cap). */
    wreckAfterContactP10: num(quantile(wreckAfter, 0.1), 1),
    wreckAfterContactMedian: num(quantile(wreckAfter, 0.5), 1),
    wreckAfterContactP90: num(quantile(wreckAfter, 0.9), 1),
    /** The same, only over runs that did wreck a wall. */
    wreckIfAnyP10: num(quantile(wreckIfAny, 0.1), 1),
    wreckIfAnyMedian: num(quantile(wreckIfAny, 0.5), 1),
    wreckIfAnyP90: num(quantile(wreckIfAny, 0.9), 1),
    raidAfterContactMedian: num(quantile(raid, 0.5), 1),
    raidAfterContactP90: num(quantile(raid, 0.9), 1),
    allDeadShare: num(mean(rs.map((r) => (r.endReason === 'allDead' ? 1 : 0)))),
    wreckStopShare: num(mean(rs.map((r) => (r.endReason === 'wreck' ? 1 : 0)))),
    /** Ran to the cap with no wreck and monsters still alive. */
    stallShare: num(mean(rs.map((r) => (r.endReason === 'timeout' && r.firstWreckAt === null && r.alive > 0 ? 1 : 0)))),
    timeoutShare: num(mean(rs.map((r) => (r.endReason === 'timeout' ? 1 : 0)))),
    wallsLostMean: num(mean(rs.map((r) => r.wrecks)), 2),
    turretsLostMean: num(mean(rs.map((r) => r.turretsLost)), 2),
    killsTurretMean: num(mean(rs.map((r) => r.killsTurret)), 2),
    killsOtterMean: num(mean(rs.map((r) => r.killsOtter)), 2),
    aliveAtEndMean: num(mean(rs.map((r) => r.alive)), 2),
    meanMult: num(mean(withHits.map((r) => r.meanMult))),
    maxCrowdMedian: num(quantile(crowd, 0.5), 1),
    maxCrowdMax: num(crowd.length ? (crowd[crowd.length - 1] as number) : NaN, 0),
    waitMaxMean: num(mean(rs.map((r) => r.waitMax)), 2),
    waitMaxMax: num(Math.max(...rs.map((r) => r.waitMax)), 0),
    waitMeanMean: num(mean(rs.map((r) => r.waitMean))),
    walkMeanMean: num(mean(rs.map((r) => r.walkMean)), 2),
    wallDamageMean: num(mean(rs.map((r) => r.wallDamage)), 1),
    repairedMean: num(mean(rs.map((r) => r.repaired)), 1),
    otterReachShare: num(mean(rs.map((r) => (r.otterReachAt === null ? 0 : 1)))),
    otterReachAfterWreckMedian: num(quantile(reach, 0.5), 1),
    otterContactSecondsMean: num(mean(rs.map((r) => r.otterContactSeconds)), 2),
  };
}

function save(name: string, data: unknown): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify(data, null, 1)}\n`);
  console.log(`wrote results/${name}.json`);
}

// ---------------------------------------------------------------- groups
function aPoint(N: number, damage: Damage, push: PushCurve, wallHp: number): Record<string, unknown> {
  const p: Params2 = { ...REF2, ...swarm(N, damage), push, wallHp, mode: 'anchored', crew: 'shoot' };
  return { N, damage, push: PUSH_NAME[push], wallHp, monsterHp: p.monsterHp, wallDamagePerHit: p.wallDamagePerHit, ...summarize(runMany(p)) };
}
function groupA(): Record<string, unknown> {
  const rows: Record<string, unknown>[] = [];
  for (const wallHp of [150, 300, 600]) {
    for (const damage of DAMAGES) {
      for (const push of PUSHES) {
        for (const N of SWARM) rows.push(aPoint(N, damage, push, wallHp));
        console.log(`a wall ${wallHp} ${damage} ${PUSH_NAME[push]}`);
      }
    }
  }
  return { question: 'anchored fight: swarm split, damage variant, push variant, wall HP', seeds: SEEDS, maxSeconds: REF2.maxSeconds, rows };
}

function bPoint(N: number, damage: Damage, crew: Crew, mult: number | null, pushOn: boolean, dir: AlarmDir = 'random'): Record<string, unknown> {
  const p: Params2 = {
    ...REF2,
    ...swarm(N, damage),
    push: 'sqrt',
    mode: 'chase',
    crew,
    movingShotMult: mult ?? 1,
    pushWhileMoving: pushOn,
    alarmDir: dir,
    stopAtFirstWreck: true,
  };
  return { N, damage, crew, movingShotMult: mult, pushWhileMoving: pushOn, alarmDir: dir, ...summarize(runMany(p)) };
}
function groupB(): Record<string, unknown> {
  const rows: Record<string, unknown>[] = [];
  for (const damage of DAMAGES) {
    for (const pushOn of [true, false]) {
      for (const N of SWARM) rows.push(bPoint(N, damage, 'repair', null, pushOn));
      for (const mult of [0.5, 0.25, 0.1]) for (const N of SWARM) rows.push(bPoint(N, damage, 'shoot', mult, pushOn));
      console.log(`b ${damage} push ${pushOn ? 'on' : 'off'}`);
    }
  }
  return {
    question: 'chase from an anchored start (5-s fold): repair vs shoot, moving-shot multiplier, clinging push, swarm split',
    seeds: SEEDS,
    maxSeconds: REF2.maxSeconds,
    note: 'Runs stop at the first wrecked wall. stallShare = no wreck and monsters alive at the cap.',
    rows,
  };
}
function groupDir(): Record<string, unknown> {
  const rows: Record<string, unknown>[] = [];
  for (const dir of ['behind', 'side', 'ahead'] as AlarmDir[]) {
    for (const N of [6, 24]) {
      rows.push(bPoint(N, 'D1', 'repair', null, true, dir));
      rows.push(bPoint(N, 'D1', 'shoot', 0.25, true, dir));
    }
    console.log(`dir ${dir}`);
  }
  // The anchored contact time for the same directions (should be about 30 s whatever the direction).
  const anchored: Record<string, unknown>[] = [];
  for (const dir of ['behind', 'side', 'ahead'] as AlarmDir[]) {
    const p: Params2 = { ...REF2, ...swarm(24, 'D1'), alarmDir: dir, mode: 'anchored' };
    const s = summarize(runMany(p));
    anchored.push({ alarmDir: dir, contactMedian: s.contactMedian, contactP10: s.contactP10, contactP90: s.contactP90 });
  }
  return { question: 'chase by alarm direction (machine runs along +x; behind = alarm from -x)', seeds: SEEDS, rows, anchored };
}
function groupScenes(): Record<string, unknown> {
  const scenes: Record<string, unknown>[] = [];
  for (const N of [12, 24, 48]) {
    const r = runRaid2({ ...REF2, ...swarm(N, 'D1'), push: 'sqrt', snapshotAfterContact: 5 }, 1000);
    scenes.push({ N, seed: 1000, push: 'P1', damage: 'D1', afterContact: 5, snapshot: r.snapshot });
  }
  return { question: 'scene pictures: P1, D1, wall 300, seed 1000, 5 s after first contact', scenes };
}

function groupSens(): Record<string, unknown> {
  const firstHit: Record<string, unknown>[] = [];
  for (const damage of DAMAGES) {
    for (const firstHitTicks of [30, 1]) {
      for (const N of SWARM) {
        const p: Params2 = { ...REF2, ...swarm(N, damage), push: 'sqrt', wallHp: 300, firstHitTicks };
        firstHit.push({ N, damage, push: 'P1', wallHp: 300, firstHitSeconds: firstHitTicks / REF2.tps, ...summarize(runMany(p)) });
      }
    }
    console.log(`sens firstHit ${damage}`);
  }
  const breach: Record<string, unknown>[] = [];
  for (const wallHp of [150, 300]) {
    for (const afterBreach of ['nearestPlace', 'goInside'] as AfterBreach[]) {
      for (const N of SWARM) {
        const p: Params2 = { ...REF2, ...swarm(N, 'D1'), push: 'sqrt', wallHp, afterBreach };
        breach.push({ N, damage: 'D1', push: 'P1', wallHp, afterBreach, ...summarize(runMany(p)) });
      }
    }
    console.log(`sens breach ${wallHp}`);
  }
  return {
    question: 'sensitivity: (1) first hit 1 s after taking a spot (base) or at once; (2) after a breach, nearest place (base) or everyone goes inside',
    seeds: SEEDS,
    note: 'Otters cannot be hurt in this lab; otterReach* measure how soon a monster stands next to an otter.',
    firstHit,
    breach,
  };
}

const GROUPS: Record<string, () => Record<string, unknown>> = { a: groupA, b: groupB, dir: groupDir, scenes: groupScenes, sens: groupSens };

function check(): void {
  // Re-run a subset in this fresh process and compare with the saved rows byte for byte.
  const a = JSON.parse(readFileSync(join(OUT, 'r2_a.json'), 'utf8')) as { rows: Record<string, unknown>[] };
  const b = JSON.parse(readFileSync(join(OUT, 'r2_b.json'), 'utf8')) as { rows: Record<string, unknown>[] };
  const pick = <T extends Record<string, unknown>>(rows: T[], f: (r: T) => boolean): T => {
    const r = rows.find(f);
    if (!r) throw new Error('row not found');
    return r;
  };
  const pairs: [string, unknown, unknown][] = [];
  for (const N of [12, 48]) {
    pairs.push([`a N=${N} D1 P1 300`, pick(a.rows, (r) => r.N === N && r.damage === 'D1' && r.push === 'P1' && r.wallHp === 300), aPoint(N, 'D1', 'sqrt', 300)]);
  }
  pairs.push([`a N=24 D2 P0 150`, pick(a.rows, (r) => r.N === 24 && r.damage === 'D2' && r.push === 'P0' && r.wallHp === 150), aPoint(24, 'D2', 'none', 150)]);
  pairs.push([
    'b N=24 D1 shoot 0.25 push on',
    pick(b.rows, (r) => r.N === 24 && r.damage === 'D1' && r.crew === 'shoot' && r.movingShotMult === 0.25 && r.pushWhileMoving === true),
    bPoint(24, 'D1', 'shoot', 0.25, true),
  ]);
  pairs.push([
    'b N=48 D1 repair push off',
    pick(b.rows, (r) => r.N === 48 && r.damage === 'D1' && r.crew === 'repair' && r.pushWhileMoving === false),
    bPoint(48, 'D1', 'repair', null, false),
  ]);
  let ok = true;
  for (const [name, saved, fresh] of pairs) {
    const same = JSON.stringify(saved) === JSON.stringify(fresh);
    ok &&= same;
    console.log(`${same ? 'same' : 'DIFFERENT'}  ${name}`);
  }
  if (!ok) process.exit(1);
}

const args = process.argv.slice(2);
if (args[0] === 'check') check();
else {
  const want = args.length ? args : Object.keys(GROUPS);
  for (const g of want) {
    const fn = GROUPS[g];
    if (!fn) throw new Error(`unknown group ${g}`);
    const t0 = performance.now();
    save(`r2_${g}`, fn());
    console.log(`  ${g}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
}
