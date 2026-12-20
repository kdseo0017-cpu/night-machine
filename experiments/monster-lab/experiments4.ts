/**
 * Monster lab round 4: runs the sweeps and writes results/r4_*.json. Fixed seeds (1000, 1001, ...):
 * the output is the same on every run.
 *
 *   node experiments/monster-lab/experiments4.ts repro       # round 4 code with round 3's settings against round 3's saved rows
 *   node experiments/monster-lab/experiments4.ts q1a q1b     # one or more groups
 *   node experiments/monster-lab/experiments4.ts check       # determinism: re-run sample points, compare with the saved JSON
 *
 * q1a       breach entry shapes on the 9x9 deck (p0.9-D10, core R x X, p0.7-D7, all-in, none-in), N x wall 150/300
 * q1b       the same entry shapes on the 24x20 rooms map with the decided mortar: orders x turrets x alarm x N
 * q1scenes  scene pictures (9x9 deck N = 24 / 48 at 5 s after the first hole; rooms map N = 24 at 8 s)
 * q2a       the mortar's fair power draw: loadouts A / B / C on the 9x9 deck, supply 5
 * q2b       power shortage: supply 100 / 80 / 60 / 40% of the full draw
 * q2c       mortar range and minimum range on the 24x20 rooms map (+ static coverage numbers)
 * q3        retreat orders on the rooms map and the rooms+exit variant
 *
 * Groups spread their points over worker threads (LAB_THREADS, default 4); every point is seeded on its own,
 * so the thread count does not change any number.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { BAND_NAMES, BASIC3, REF4, mortarKind, runRaid4, squareDeck } from './lab4.ts';
import type { EntryCurve, Layout, MortarSetting, Orders, Params4, RunResult4, TurretSpec } from './lab4.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'results');

const SEEDS = 100;
const SWARM = [6, 12, 24, 48];
const ROOM_SWARM = [12, 24, 48];
const TOTAL_HP = 600;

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
function sum(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0);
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
function num(v: number, d = 3): number | null {
  return Number.isFinite(v) ? round(v, d) : null;
}
const sortNum = (xs: number[]): number[] => xs.slice().sort((x, y) => x - y);

/** D1 only this round: every monster hits for 10, the same total HP (600) split over N monsters. */
function swarm(N: number): Partial<Params4> {
  return { monsters: N, monsterHp: TOTAL_HP / N, wallDamagePerHit: 10 };
}
function runMany(p: Params4, n = SEEDS): RunResult4[] {
  return seeds(n).map((s) => runRaid4(p, s));
}

// ---------------------------------------------------------------- summaries (round 3's, field for field, plus round 4's)
function summarize2(rs: RunResult4[]): Record<string, number | null> {
  const contact = sortNum(rs.filter((r) => r.contactAt !== null).map((r) => r.contactAt as number));
  const wreckAfter = sortNum(rs.map((r) => (r.firstWreckAt === null || r.contactAt === null ? Infinity : r.firstWreckAt - r.contactAt)));
  const wreckIfAny = sortNum(
    rs.filter((r) => r.firstWreckAt !== null && r.contactAt !== null).map((r) => (r.firstWreckAt as number) - (r.contactAt as number)),
  );
  const raid = sortNum(rs.filter((r) => r.endReason === 'allDead' && r.contactAt !== null).map((r) => r.endAt - (r.contactAt as number)));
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
    firstWreckCornerShare: num(mean(rs.filter((r) => r.firstWreckCorner !== null).map((r) => (r.firstWreckCorner ? 1 : 0)))),
    wreckAfterContactP10: num(quantile(wreckAfter, 0.1), 1),
    wreckAfterContactMedian: num(quantile(wreckAfter, 0.5), 1),
    wreckAfterContactP90: num(quantile(wreckAfter, 0.9), 1),
    wreckIfAnyP10: num(quantile(wreckIfAny, 0.1), 1),
    wreckIfAnyMedian: num(quantile(wreckIfAny, 0.5), 1),
    wreckIfAnyP90: num(quantile(wreckIfAny, 0.9), 1),
    raidAfterContactMedian: num(quantile(raid, 0.5), 1),
    raidAfterContactP90: num(quantile(raid, 0.9), 1),
    allDeadShare: num(mean(rs.map((r) => (r.endReason === 'allDead' ? 1 : 0)))),
    wreckStopShare: num(mean(rs.map(() => 0))),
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
function entrySummary(rs: RunResult4[]): Record<string, number | null> {
  const br = rs.filter((r) => r.firstHoleAt !== null);
  const holes = br.flatMap((r) => r.holes);
  const firstHoles = br.map((r) => r.holes[0]!);
  const reachAfter = sortNum(br.filter((r) => r.otterReachAt !== null).map((r) => (r.otterReachAt as number) - (r.firstHoleAt as number)));
  const at10 = br.filter((r) => r.atWalls10 !== null);
  const at5 = br.filter((r) => r.atWalls5 !== null);
  return {
    holeShare: num(mean(rs.map((r) => (r.firstHoleAt === null ? 0 : 1)))),
    breachedRuns: br.length,
    holesPerBreachedRun: num(mean(br.map((r) => r.holes.length)), 2),
    wentInPerHole: num(mean(holes.map((h) => h.wentIn)), 2),
    wentInShareOfOutside: num(mean(holes.filter((h) => h.outsideLive > 0).map((h) => h.wentIn / h.outsideLive))),
    wentInFirstHole: num(mean(firstHoles.map((h) => h.wentIn)), 2),
    wentInFirstHoleShare: num(mean(firstHoles.filter((h) => h.outsideLive > 0).map((h) => h.wentIn / h.outsideLive))),
    outsideLiveFirstHole: num(mean(firstHoles.map((h) => h.outsideLive)), 2),
    reachShareOfBreached: num(mean(br.map((r) => (r.otterReachAt === null ? 0 : 1)))),
    reachAfterHoleMedian: num(quantile(reachAfter, 0.5), 1),
    reachAfterHoleP10: num(quantile(reachAfter, 0.1), 1),
    reachAfterHoleP90: num(quantile(reachAfter, 0.9), 1),
    wrecksAfterFirstHoleMean: num(mean(br.map((r) => r.wrecksAfterFirstHole)), 2),
    runsAlive10s: at10.length,
    atWallsShareOfOutside10s: num(mean(at10.filter((r) => (r.outside10 as number) > 0).map((r) => (r.atWalls10 as number) / (r.outside10 as number)))),
    atWallsShareOfLive10s: num(mean(at10.filter((r) => (r.live10 as number) > 0).map((r) => (r.atWalls10 as number) / (r.live10 as number)))),
    outsideShareOfLive10s: num(mean(at10.filter((r) => (r.live10 as number) > 0).map((r) => (r.outside10 as number) / (r.live10 as number)))),
    runsAlive5s: at5.length,
    atWallsShareOfOutside5s: num(mean(at5.filter((r) => (r.outside5 as number) > 0).map((r) => (r.atWalls5 as number) / (r.outside5 as number)))),
    atWallsShareOfLive5s: num(mean(at5.filter((r) => (r.live5 as number) > 0).map((r) => (r.atWalls5 as number) / (r.live5 as number)))),
  };
}
/** Round 4: went-in counts by distance band, over all holes and over first holes (sums, so rows can be pooled). */
function bandSummary(rs: RunResult4[]): Record<string, unknown> {
  const add = (key: 'bandRolled' | 'bandWentIn' | 'bandRolledFirst' | 'bandWentInFirst'): number[] =>
    BAND_NAMES.map((_, b) => sum(rs.map((r) => r[key][b]!)));
  const rolled = add('bandRolled');
  const wentIn = add('bandWentIn');
  const rolledF = add('bandRolledFirst');
  const wentInF = add('bandWentInFirst');
  return {
    bands: BAND_NAMES,
    bandRolled: rolled,
    bandWentIn: wentIn,
    bandRolledFirst: rolledF,
    bandWentInFirst: wentInF,
    /** Share of the monsters within 2 tiles of a hole (walking distance) that went in, over all holes / first holes. */
    near2WentInShare: num(rolled[0]! > 0 ? wentIn[0]! / rolled[0]! : NaN),
    near2WentInShareFirst: num(rolledF[0]! > 0 ? wentInF[0]! / rolledF[0]! : NaN),
  };
}
function mortarSummary(rs: RunResult4[]): Record<string, number | null> {
  const dmgAll = rs.map((r) => r.dmgTurret + r.dmgMortar + r.dmgOtter);
  const killsAll = rs.map((r) => r.killsTurret + r.killsMortar + r.killsOtter);
  const ready = sum(rs.map((r) => r.mortarAliveTicks));
  return {
    killsMortarMean: num(mean(rs.map((r) => r.killsMortar)), 2),
    mortarKillShare: num(sum(rs.map((r) => r.killsMortar)) / Math.max(1, sum(killsAll))),
    mortarDamageShare: num(sum(rs.map((r) => r.dmgMortar)) / Math.max(1e-9, sum(dmgAll))),
    turretDamageShare: num(sum(rs.map((r) => r.dmgTurret)) / Math.max(1e-9, sum(dmgAll))),
    otterDamageShare: num(sum(rs.map((r) => r.dmgOtter)) / Math.max(1e-9, sum(dmgAll))),
    shellsMean: num(mean(rs.map((r) => r.shells)), 2),
    hitsPerShell: num(sum(rs.map((r) => r.shellHits)) / Math.max(1, sum(rs.map((r) => r.shells))), 2),
    idleShare: num(ready > 0 ? sum(rs.map((r) => r.mortarIdleUnseen + r.mortarIdleTooClose + r.mortarIdleOutOfRange)) / ready : NaN),
    idleUnseenShare: num(ready > 0 ? sum(rs.map((r) => r.mortarIdleUnseen)) / ready : NaN),
    idleTooCloseShare: num(ready > 0 ? sum(rs.map((r) => r.mortarIdleTooClose)) / ready : NaN),
    idleOutOfRangeShare: num(ready > 0 ? sum(rs.map((r) => r.mortarIdleOutOfRange)) / ready : NaN),
    ownWallAllInsideMinShare: num(sum(rs.map((r) => r.ownWallAllInsideMin)) / Math.max(1, sum(rs.map((r) => r.ownWallTicks)))),
    ownWallMonsterInsideMinShare: num(sum(rs.map((r) => r.ownWallMonsterInsideMin)) / Math.max(1, sum(rs.map((r) => r.ownWallMonsterTicks)))),
    ownWallTicksMean: num(mean(rs.map((r) => r.ownWallTicks)), 1),
    mortarLostShare: num(mean(rs.map((r) => (r.mortarLost ? 1 : 0)))),
  };
}
/** Round 4: power and kill shares. */
function powerSummary(rs: RunResult4[]): Record<string, number | null> {
  const killsAll = sum(rs.map((r) => r.killsTurret + r.killsMortar + r.killsOtter));
  return {
    meanRatio: num(mean(rs.map((r) => r.meanRatio))),
    basicKillShare: num(sum(rs.map((r) => r.killsTurret)) / Math.max(1, killsAll)),
    otterKillShare: num(sum(rs.map((r) => r.killsOtter)) / Math.max(1, killsAll)),
  };
}
function indoorSummary(rs: RunResult4[]): Record<string, unknown> {
  const br = rs.filter((r) => r.firstHoleAt !== null);
  const hitAfter = sortNum(br.filter((r) => r.firstOtterHitAt !== null).map((r) => (r.firstOtterHitAt as number) - (r.firstHoleAt as number)));
  const downAfter = sortNum(br.filter((r) => r.firstOtterDownAt !== null).map((r) => (r.firstOtterDownAt as number) - (r.firstHoleAt as number)));
  const doorsHit = rs.flatMap((r) => r.doors.filter((d) => d.firstHitAt !== null));
  const doorsBroken = doorsHit.filter((d) => d.brokenAt !== null);
  const held = sortNum(doorsBroken.map((d) => (d.brokenAt as number) - (d.firstHitAt as number)));
  const perDoor: Record<string, unknown> = {};
  if (rs[0]) {
    rs[0].doors.forEach((d0, i) => {
      const hit = rs.filter((r) => r.doors[i]!.firstHitAt !== null);
      const brk = hit.filter((r) => r.doors[i]!.brokenAt !== null);
      perDoor[`${d0.x},${d0.y}`] = {
        hitShare: num(hit.length / rs.length),
        brokenShare: num(brk.length / rs.length),
        heldMedian: num(quantile(sortNum(brk.map((r) => (r.doors[i]!.brokenAt as number) - (r.doors[i]!.firstHitAt as number))), 0.5), 1),
      };
    });
  }
  return {
    holeShare: num(mean(rs.map((r) => (r.firstHoleAt === null ? 0 : 1)))),
    breachedRuns: br.length,
    otterHitShareOfBreached: num(mean(br.map((r) => (r.firstOtterHitAt === null ? 0 : 1)))),
    otterHitAfterHoleMedian: num(quantile(hitAfter, 0.5), 1),
    otterHitAfterHoleP10: num(quantile(hitAfter, 0.1), 1),
    otterHitAfterHoleP90: num(quantile(hitAfter, 0.9), 1),
    otterDownShareOfBreached: num(mean(br.map((r) => (r.firstOtterDownAt === null ? 0 : 1)))),
    otterDownAfterHoleMedian: num(quantile(downAfter, 0.5), 1),
    ottersDownMean: num(mean(rs.map((r) => r.ottersDown)), 2),
    ottersDownMeanBreached: num(mean(br.map((r) => r.ottersDown)), 2),
    allOttersDownShare: num(mean(rs.map((r) => (r.endReason === 'ottersDown' ? 1 : 0)))),
    otterDamageMean: num(mean(rs.map((r) => r.otterDamage)), 1),
    doorsBrokenMean: num(mean(rs.map((r) => r.doors.filter((d) => d.brokenAt !== null).length)), 2),
    doorsHitMean: num(mean(rs.map((r) => r.doors.filter((d) => d.firstHitAt !== null).length)), 2),
    doorHeldMedian: num(quantile(held, 0.5), 1),
    doorHeldP10: num(quantile(held, 0.1), 1),
    doorHeldP90: num(quantile(held, 0.9), 1),
    doorSurvivedShareOfHit: num(doorsHit.length ? 1 - doorsBroken.length / doorsHit.length : NaN),
    innerWrecksMean: num(mean(rs.map((r) => r.innerWrecks)), 2),
    outerWrecksMean: num(mean(rs.map((r) => r.outerWrecks)), 2),
    hallReachedMean: num(mean(rs.map((r) => r.hallReached)), 2),
    hallReachedShare: num(mean(rs.map((r) => (r.hallReached > 0 ? 1 : 0)))),
    killsInsideTurretMean: num(mean(rs.map((r) => r.killsInsideTurret)), 2),
    killsInsideMortarMean: num(mean(rs.map((r) => r.killsInsideMortar)), 2),
    killsInsideOtterMean: num(mean(rs.map((r) => r.killsInsideOtter)), 2),
    killsMortarMean: num(mean(rs.map((r) => r.killsMortar)), 2),
    wentInPerHole: num(mean(br.flatMap((r) => r.holes).map((h) => h.wentIn)), 2),
    perDoor,
  };
}
/** Round 4: retreat bookkeeping. */
function retreatSummary(rs: RunResult4[]): Record<string, number | null> {
  const given = rs.filter((r) => r.retreatAt !== null);
  const afterHole = sortNum(given.filter((r) => r.firstHoleAt !== null).map((r) => (r.retreatAt as number) - (r.firstHoleAt as number)));
  return {
    retreatShare: num(given.length / rs.length),
    retreatAfterHoleMedian: num(quantile(afterHole, 0.5), 1),
    retreatedMean: num(mean(given.map((r) => r.retreated)), 2),
  };
}

function save(name: string, data: unknown): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.json`), `${JSON.stringify(data, null, 1)}\n`);
  console.log(`wrote results/${name}.json`);
}

// ---------------------------------------------------------------- parallel points (worker threads; every point is seeded on its own)
type Job = [string, unknown[]];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const POINTS: Record<string, (...a: any[]) => Record<string, unknown>> = {};
const THREADS = Number(process.env.LAB_THREADS ?? 4);
function runJobs(jobs: Job[], label: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const out: Record<string, unknown>[] = new Array(jobs.length);
    let next = 0;
    let done = 0;
    const workers: Worker[] = [];
    const feed = (w: Worker): void => {
      if (next >= jobs.length) {
        void w.terminate();
        return;
      }
      const i = next++;
      w.postMessage({ i, job: jobs[i] });
    };
    for (let k = 0; k < Math.min(THREADS, jobs.length); k++) {
      const w = new Worker(new URL(import.meta.url));
      workers.push(w);
      w.on('message', (msg: { i: number; row: Record<string, unknown> }) => {
        out[msg.i] = msg.row;
        done++;
        if (done % 25 === 0 || done === jobs.length) console.log(`${label} ${done}/${jobs.length}`);
        if (done === jobs.length) {
          // Every worker is idle now; stop them all so the process can exit.
          for (const wk of workers) void wk.terminate();
          resolve(out);
        } else feed(w);
      });
      w.on('error', reject);
      feed(w);
    }
  });
}
if (!isMainThread) {
  parentPort!.on('message', (msg: { i: number; job: Job }) => {
    const [fn, a] = msg.job;
    parentPort!.postMessage({ i: msg.i, row: POINTS[fn]!(...a) });
  });
}

// ---------------------------------------------------------------- settings shared by the questions
/** Breach entry shapes. */
interface EntrySpec {
  name: string;
  curve: EntryCurve;
  pNear: number;
  entryD: number;
  entryR: number;
}
const ENTRY: Record<string, EntrySpec> = {
  'p0.9-D10': { name: 'p0.9-D10', curve: 'linear', pNear: 0.9, entryD: 10, entryR: 0 },
  'core1-D8': { name: 'core1-D8', curve: 'core', pNear: 1, entryD: 8, entryR: 1 },
  'core1-D10': { name: 'core1-D10', curve: 'core', pNear: 1, entryD: 10, entryR: 1 },
  'core2-D8': { name: 'core2-D8', curve: 'core', pNear: 1, entryD: 8, entryR: 2 },
  'core2-D10': { name: 'core2-D10', curve: 'core', pNear: 1, entryD: 10, entryR: 2 },
  'p0.7-D7': { name: 'p0.7-D7', curve: 'linear', pNear: 0.7, entryD: 7, entryR: 0 },
  // Round 3's all-in / none-in rows were run with pNear 1 / 0 and D 7.
  'all-in': { name: 'all-in', curve: 'all', pNear: 1, entryD: 7, entryR: 0 },
  'none-in': { name: 'none-in', curve: 'none', pNear: 0, entryD: 7, entryR: 0 },
};
const REF_ENTRY = ENTRY['core2-D10']!;
function entryParams(e: EntrySpec): Partial<Params4> {
  return { entry: 'chance', entryCurve: e.curve, pNear: e.pNear, entryD: e.entryD, entryR: e.entryR };
}
/** Decided 2026-12-20: 15 per shell every 4 s, range 12, minimum range 3, 3x3 blast, flight 1 s. */
const DECIDED_MORTAR: MortarSetting = { range: 12, minRange: 3, blastR: 1, damage: 15, intervalS: 4, flightS: 1 };
/** Round 3's reference mortar (used only by `repro`). */
const R3_MORTAR: MortarSetting = { range: 12, minRange: 3, blastR: 1, damage: 30, intervalS: 3, flightS: 1 };

const DECK = squareDeck(9);
const PILLAR_DECK: Layout = squareDeck(9, [[4, 4]]);
const CORNERS: [number, number][] = [
  [0, 0],
  [8, 0],
  [0, 8],
  [8, 8],
];

// ---- the 24x20 rooms map (round 3 Q4, unchanged)
const ROOMS: string[] = [
  '          #####         ',
  'T##########x..#########T',
  '#.b.b.b.b.#...#m.srr.#.#',
  '#.b.b.b.b.#.L.#m.....#s#',
  '#.........#...#......#.#',
  '#...tt....#..x#.....x#.#',
  '#.........#...#......#.#',
  '#########D##D##......#s#',
  '#.......#.....##D#####.#',
  '#.fffff.#...GGG......D.#',
  '#s......D...GGG..##D##.#',
  '#.fffff.#...GGG..#x.x#s#',
  '#.......#........#x..#.#',
  '###########M....########',
  '#xxx..k.ww.#....#......#',
  '#..........#....#.RRRR.#',
  '#..tt......D....D.....s#',
  '#.......xx.#....#x.....#',
  '#.......xx.#.s..#x...xx#',
  'T######################T',
];
const ROOM_STEPS: [number, number][] = [
  [17, 2],
  [22, 3],
  [22, 7],
  [22, 11],
  [22, 16],
  [1, 10],
  [13, 18],
];
const HALL_TILES: [number, number][] = [
  [11, 10],
  [15, 10],
  [13, 8],
  [13, 12],
];
/** Q3 variant: a second exit from the one-tile east corridor (x = 22): a door at (21,4) into the research room
 * (which has its own door (16,8) to the hall). (21,4) is an inside wall (it touches no outside tile), so the hull
 * is unchanged. */
export const EXIT_DOOR: [number, number] = [21, 4];
function withDoor(rows: string[], [x, y]: [number, number]): string[] {
  return rows.map((r, ry) => (ry === y ? r.slice(0, x) + 'D' + r.slice(x + 1) : r));
}
export const ROOMS_LAYOUT: Layout = { name: 'rooms24x20', rows: ROOMS, steps: ROOM_STEPS, hall: HALL_TILES, hallSeed: [13, 8] };
export const EXIT_LAYOUT: Layout = { name: 'rooms24x20+exit', rows: withDoor(ROOMS, EXIT_DOOR), steps: ROOM_STEPS, hall: HALL_TILES, hallSeed: [13, 8] };
const LAYOUTS: Record<string, Layout> = { rooms: ROOMS_LAYOUT, 'rooms+exit': EXIT_LAYOUT };
type TurretSet = 'corners' | 'mortar';
function roomTurrets(layout: Layout, set: TurretSet, m: MortarSetting): TurretSpec[] {
  const t: TurretSpec[] = [];
  layout.rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) if (r[x] === 'T') t.push({ x, y, kind: BASIC3 });
  });
  if (set === 'mortar') t.push({ x: 11, y: 13, kind: mortarKind(m) });
  return t;
}
/** Round 4 orders, by name. */
const ORDERS: Record<string, Partial<Params4>> = {
  hold: { orders: 'hold' },
  'retreat-2s': { orders: 'retreat', retreatDelayTicks: 60 },
  'retreat-0s': { orders: 'retreat', retreatDelayTicks: 0 },
  'retreat-hit': { orders: 'retreatHit' },
  'retreat-part': { orders: 'retreatPart', retreatDelayTicks: 60, retreatCount: 2 },
};
function roomParams(
  layoutName: string,
  N: number,
  alarm: number | null,
  e: EntrySpec,
  order: string,
  set: TurretSet,
  extra: Partial<Params4> = {},
  m: MortarSetting = DECIDED_MORTAR,
): Params4 {
  const layout = LAYOUTS[layoutName]!;
  return {
    ...REF4,
    ...swarm(N),
    layout,
    wallHp: 150,
    strikeRule: 'newA',
    ...entryParams(e),
    alarmAngleDeg: alarm,
    otters: 4,
    otterPick: 'facing',
    ottersHurt: true,
    otterHp: 100,
    otterDamagePerHit: 10,
    ...ORDERS[order]!,
    turrets: roomTurrets(layout, set, m),
    powerSupply: null,
    ...extra,
  };
}

// ---------------------------------------------------------------- Q1 breach entry shape
const Q1_ENTRIES = ['p0.9-D10', 'core1-D8', 'core1-D10', 'core2-D8', 'core2-D10', 'p0.7-D7', 'all-in', 'none-in'];
function deckParams(N: number, wallHp: number, e: EntrySpec): Params4 {
  return { ...REF4, ...swarm(N), wallHp, strikeRule: 'newA', ...entryParams(e) };
}
function q1aPoint(N: number, wallHp: number, en: string): Record<string, unknown> {
  const e = ENTRY[en]!;
  const rs = runMany(deckParams(N, wallHp, e));
  return { entry: en, curve: e.curve, pNear: e.pNear, entryD: e.entryD, entryR: e.entryR, N, damage: 'D1', wallHp, ...entrySummary(rs), ...bandSummary(rs), ...summarize2(rs) };
}
POINTS.q1aPoint = q1aPoint;
async function groupQ1a(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const wallHp of [150, 300]) for (const en of Q1_ENTRIES) for (const N of SWARM) jobs.push(['q1aPoint', [N, wallHp, en]]);
  const rows = await runJobs(jobs, 'q1a');
  // Went-in share by distance band, pooled over N (all holes and first holes).
  const pooled: Record<string, unknown>[] = [];
  for (const wallHp of [150, 300]) {
    for (const en of Q1_ENTRIES) {
      const rr = rows.filter((r) => r.entry === en && r.wallHp === wallHp);
      const tot = (k: string): number[] => BAND_NAMES.map((_, b) => sum(rr.map((r) => (r[k] as number[])[b]!)));
      const rolled = tot('bandRolled');
      const wentIn = tot('bandWentIn');
      const rolledF = tot('bandRolledFirst');
      const wentInF = tot('bandWentInFirst');
      pooled.push({
        entry: en,
        wallHp,
        bands: BAND_NAMES,
        rolled,
        wentIn,
        share: rolled.map((n, b) => num(n > 0 ? wentIn[b]! / n : NaN)),
        rolledFirst: rolledF,
        wentInFirst: wentInF,
        shareFirst: rolledF.map((n, b) => num(n > 0 ? wentInF[b]! / n : NaN)),
      });
    }
  }
  // Round 3's entry shapes, re-run here, against round 3's saved rows (every field the saved row has).
  const r3 = load('r3_q2') as { rows: Row[] };
  const round3Match: Row[] = [];
  for (const r of rows) {
    if (!['p0.9-D10', 'p0.7-D7', 'all-in', 'none-in'].includes(r.entry as string)) continue;
    const saved = pick(r3.rows, (x) => x.entry === r.entry && x.N === r.N && x.damage === 'D1' && x.wallHp === r.wallHp);
    const diff = Object.keys(saved).filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(r[k]));
    round3Match.push({ entry: r.entry, N: r.N, wallHp: r.wallHp, fields: Object.keys(saved).length, different: diff });
  }
  console.log(`q1a: ${round3Match.filter((x) => (x.different as string[]).length === 0).length}/${round3Match.length} reference rows equal round 3's`);
  return {
    question: 'breach entry shapes on the 9x9 deck: p0.9-D10, core R x X (certain within R tiles, straight fall to 0 at X), p0.7-D7, all-in, none-in; D1, anchored, otters unhurt, 4 corner basic turrets',
    seeds: SEEDS,
    note: 'Measures named *Hole* / reach* / atWalls* / band* are over raids with a hole. Distance = walking distance to the hole over outside ground, tiles, when the wall falls.',
    round3Match,
    rows,
    pooled,
  };
}
function q1bPoint(N: number, alarm: number | null, en: string, order: string, set: TurretSet): Record<string, unknown> {
  const rs = runMany(roomParams('rooms', N, alarm, ENTRY[en]!, order, set));
  return {
    layout: 'rooms',
    N,
    wallHp: 150,
    alarm: alarm === null ? 'random' : 'east',
    entry: en,
    orders: order,
    turrets: set,
    ...indoorSummary(rs),
    ...retreatSummary(rs),
    ...mortarSummary(rs),
    ...summarize2(rs),
  };
}
POINTS.q1bPoint = q1bPoint;
async function groupQ1b(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const en of ['p0.7-D7', 'p0.9-D10', 'core2-D10'])
    for (const order of ['hold', 'retreat-2s'])
      for (const set of ['corners', 'mortar'] as TurretSet[])
        for (const alarm of [0, null] as (number | null)[]) for (const N of ROOM_SWARM) jobs.push(['q1bPoint', [N, alarm, en, order, set]]);
  const rows = await runJobs(jobs, 'q1b');
  return {
    question: 'breach entry shapes on the 24x20 rooms map: entry x orders (hold, retreat 2 s after the first hole) x turrets (corners, corners + decided mortar at (11,13)) x alarm x N; wall 150, D1',
    seeds: SEEDS,
    mortar: DECIDED_MORTAR,
    note: 'Power not capped (the supply is always enough). Otters 100 HP hit for 10 by monsters inside.',
    rows,
  };
}
function groupQ1Scenes(): Record<string, unknown> {
  const scenes: Record<string, unknown>[] = [];
  // 9x9 deck, core2-D10, wall 150: the seed whose went-in share at the first hole is closest to the median of the
  // 100 seeds (ties to the lower seed), pictured 5 s after the first hole.
  for (const N of [24, 48]) {
    const runs = seeds(SEEDS).map((seed) => ({ seed, r: runRaid4({ ...deckParams(N, 150, REF_ENTRY), snapshotAfterHole: 5 }, seed) }));
    const withHole = runs.filter((x) => x.r.holes.length > 0 && x.r.holes[0]!.outsideLive > 0 && x.r.holeSnapshot);
    const share = (x: { r: RunResult4 }): number => x.r.holes[0]!.wentIn / x.r.holes[0]!.outsideLive;
    const med = quantile(sortNum(withHole.map(share)), 0.5);
    let best = withHole[0]!;
    for (const x of withHole) if (Math.abs(share(x) - med) < Math.abs(share(best) - med) - 1e-12) best = x;
    scenes.push({
      map: 'deck9',
      N,
      wallHp: 150,
      entry: REF_ENTRY.name,
      afterHole: 5,
      seed: best.seed,
      medianFirstHoleShare: num(med),
      firstHoleShare: num(share(best)),
      holes: best.r.holes,
      snapshot: best.r.holeSnapshot,
    });
  }
  // Rooms map, N = 24, alarm random, hold, corners + mortar, 8 s after the first hole: the first seed with a hole
  // that is still running 8 s later.
  for (const seed of seeds(SEEDS)) {
    const r = runRaid4({ ...roomParams('rooms', 24, null, REF_ENTRY, 'hold', 'mortar'), snapshotAfterHole: 8 }, seed);
    if (!r.holeSnapshot) continue;
    scenes.push({ map: 'rooms', N: 24, wallHp: 150, alarm: 'random', orders: 'hold', turrets: 'mortar', entry: REF_ENTRY.name, afterHole: 8, seed, holes: r.holes, ottersDown: r.ottersDown, snapshot: r.holeSnapshot });
    break;
  }
  return { question: 'scene pictures with core2-D10 (9x9 deck: median seed, 5 s after the first hole; rooms map: first seed with a hole, 8 s after it)', scenes };
}

// ---------------------------------------------------------------- Q2 mortar power and the power cap
type Loadout = 'A' | 'B' | 'C';
/** C leaves the south-east corner (8,8) empty. */
const C_EMPTY: [number, number] = [8, 8];
function q2Loadout(lo: Loadout): { layout: Layout; turrets: TurretSpec[] } {
  const t: TurretSpec[] = CORNERS.map(([x, y]) => ({ x, y, kind: BASIC3 }));
  const mortar: TurretSpec = { x: 4, y: 4, kind: mortarKind(DECIDED_MORTAR) };
  if (lo === 'A') return { layout: DECK, turrets: [...t, { x: 4, y: 0, kind: BASIC3 }] };
  if (lo === 'B') return { layout: PILLAR_DECK, turrets: [...t, mortar] };
  return { layout: PILLAR_DECK, turrets: [...t.filter(({ x, y }) => !(x === C_EMPTY[0] && y === C_EMPTY[1])), mortar] };
}
function q2Params(N: number, wallHp: number, lo: Loadout, m: number, supply: number): Params4 {
  return { ...REF4, ...swarm(N), wallHp, strikeRule: 'newA', ...entryParams(REF_ENTRY), ...q2Loadout(lo), powerSupply: supply, drawBasic: 1, drawMortar: m };
}
function q2Point(N: number, wallHp: number, lo: Loadout, m: number, supply: number, n = SEEDS): Record<string, unknown> {
  const rs = runMany(q2Params(N, wallHp, lo, m, supply), n);
  const draw = (lo === 'A' ? 5 : lo === 'B' ? 4 : 3) + (lo === 'A' ? 0 : m);
  return {
    loadout: lo,
    mortarDraw: lo === 'A' ? null : m,
    supply: round(supply, 3),
    fullDraw: draw,
    startRatio: round(Math.min(1, supply / draw), 3),
    N,
    damage: 'D1',
    wallHp,
    ...powerSummary(rs),
    ...mortarSummary(rs),
    ...summarize2(rs),
  };
}
POINTS.q2Point = q2Point;
const MORTAR_DRAWS = [1, 1.5, 2, 3, 4];
async function groupQ2a(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const N of SWARM) {
    jobs.push(['q2Point', [N, 300, 'A', 0, 5]]);
    for (const lo of ['B', 'C'] as Loadout[]) for (const m of MORTAR_DRAWS) jobs.push(['q2Point', [N, 300, lo, m, 5]]);
  }
  const rows = await runJobs(jobs, 'q2a');
  // Per N: the draw m at which B's breach share equals A's (linear interpolation between the swept m; null when
  // A's share is outside B's range).
  const fair: Record<string, unknown>[] = [];
  for (const N of SWARM) {
    const a = rows.find((r) => r.N === N && r.loadout === 'A')!.breachShare as number;
    const b = MORTAR_DRAWS.map((m) => ({ m, s: rows.find((r) => r.N === N && r.loadout === 'B' && r.mortarDraw === m)!.breachShare as number }));
    let at: number | null = null;
    for (let i = 0; i + 1 < b.length && at === null; i++) {
      const lo = b[i]!;
      const hi = b[i + 1]!;
      if ((a - lo.s) * (a - hi.s) <= 0 && hi.s !== lo.s) at = round(lo.m + ((a - lo.s) / (hi.s - lo.s)) * (hi.m - lo.m), 2);
    }
    fair.push({ N, breachA: a, breachB: b.map((x) => x.s), fairDraw: at, note: at === null ? (a < b[0]!.s ? 'A below B at every m' : 'A above B at every m') : 'interpolated' });
  }
  return {
    question: "the mortar's fair power draw on the 9x9 deck, supply 5 basic-turret units: A = 5 basic turrets; B = 4 corner basic + mortar on the pillar drawing m; C = 3 corner basic (south-east corner empty) + the same mortar",
    seeds: SEEDS,
    wallHp: 300,
    entry: REF_ENTRY.name,
    mortar: DECIDED_MORTAR,
    note: 'ratio = min(1, supply / draw of the live turrets), every tick; every turret reloads at that ratio. Otters draw nothing.',
    rows,
    fair,
  };
}
async function groupQ2b(m: number): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  const full = 4 + m;
  for (const wallHp of [300, 150]) for (const frac of [1, 0.8, 0.6, 0.4]) for (const N of SWARM) jobs.push(['q2Point', [N, wallHp, 'B', m, full * frac]]);
  const rows = (await runJobs(jobs, 'q2b')).map((r) => ({ supplyShare: round((r.supply as number) / full, 2), ...r }));
  return {
    question: 'power shortage: 4 corner basic turrets + the decided mortar on the pillar, supply 100 / 80 / 60 / 40% of the full draw',
    seeds: SEEDS,
    mortarDraw: m,
    entry: REF_ENTRY.name,
    mortar: DECIDED_MORTAR,
    rows,
  };
}
/** Static coverage numbers for Q2(c). */
function q2cStatic(): Record<string, unknown> {
  const rows = ROOMS;
  const H = rows.length;
  const Wd = Math.max(...rows.map((r) => r.length));
  const at = (x: number, y: number): string => (y < 0 || y >= H || x < 0 || x >= Wd ? ' ' : rows[y]![x] ?? ' ');
  const isWall = (c: string): boolean => c === '#' || c === 'T' || c === 'M' || c === 'D';
  const [mx, my] = [11, 13];
  const corners: Record<string, number> = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) if (at(x, y) === 'T') corners[`${x},${y}`] = round(Math.hypot(x - mx, y - my), 2);
  // Outside tiles that touch an outer wall (4-neighbour; diagonal-only contact listed apart).
  const touch4: [number, number][] = [];
  const touch8: [number, number][] = [];
  for (let y = -2; y < H + 2; y++) {
    for (let x = -2; x < Wd + 2; x++) {
      if (at(x, y) !== ' ') continue;
      const four = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => isWall(at(x + dx!, y + dy!)));
      let eight = four;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isWall(at(x + dx, y + dy))) eight = true;
      if (four) touch4.push([x, y]);
      if (eight) touch8.push([x, y]);
    }
  }
  const share = (tiles: [number, number][], range: number, minRange: number): number =>
    round(tiles.filter(([x, y]) => {
      const d = Math.hypot(x - mx, y - my);
      return d >= minRange && d <= range;
    }).length / tiles.length, 3);
  const coverage = [12, 14, 16, 18].map((range) => ({
    range,
    minRange: 3,
    shareTouch4: share(touch4, range, 3),
    shareTouch8: share(touch8, range, 3),
  }));
  const farthest = round(Math.max(...touch4.map(([x, y]) => Math.hypot(x - mx, y - my))), 2);
  return { mortarAt: [mx, my], cornerTurretDistance: corners, outsideTilesTouching4: touch4.length, outsideTilesTouching8: touch8.length, farthestTouching4: farthest, coverage };
}
function q2cPoint(N: number, range: number, minRange: number): Record<string, unknown> {
  const m: MortarSetting = { ...DECIDED_MORTAR, range, minRange };
  const rs = runMany(roomParams('rooms', N, null, REF_ENTRY, 'hold', 'mortar', {}, m));
  return { range, minRange, N, wallHp: 150, alarm: 'random', orders: 'hold', ...mortarSummary(rs), ...indoorSummary(rs), ...summarize2(rs) };
}
POINTS.q2cPoint = q2cPoint;
async function groupQ2c(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const range of [12, 14, 16, 18]) for (const minRange of [2, 3, 4]) jobs.push(['q2cPoint', [24, range, minRange]]);
  const rows = await runJobs(jobs, 'q2c');
  // Best setting at N = 24: fewest otters down, then most mortar kills, then the shorter range.
  const best = rows
    .slice()
    .sort(
      (a, b) =>
        (a.ottersDownMean as number) - (b.ottersDownMean as number) ||
        (b.killsMortarMean as number) - (a.killsMortarMean as number) ||
        (a.range as number) - (b.range as number) ||
        (a.minRange as number) - (b.minRange as number),
    )[0]!;
  const more: Job[] = [];
  const settings: [number, number][] = [[12, 3]];
  if (!(best.range === 12 && best.minRange === 3)) settings.push([best.range as number, best.minRange as number]);
  for (const [range, minRange] of settings) for (const N of [12, 48]) more.push(['q2cPoint', [N, range, minRange]]);
  const extra = await runJobs(more, 'q2c more');
  return {
    question: 'mortar range x minimum range on the 24x20 rooms map, mortar at (11,13), decided damage / interval / blast; hold, corners + mortar, alarm random, wall 150, D1, core2-D10, power not capped',
    seeds: SEEDS,
    static: q2cStatic(),
    best: { range: best.range, minRange: best.minRange, rule: 'fewest otters down at N = 24, then most mortar kills, then the shorter range' },
    rows: [...rows, ...extra],
  };
}

// ---------------------------------------------------------------- Q3 retreat orders
const Q3_ORDERS = ['hold', 'retreat-2s', 'retreat-0s', 'retreat-hit', 'retreat-part'];
function q3Point(layoutName: string, N: number, alarm: number | null, order: string, set: TurretSet): Record<string, unknown> {
  const rs = runMany(roomParams(layoutName, N, alarm, REF_ENTRY, order, set));
  return {
    layout: layoutName,
    N,
    wallHp: 150,
    alarm: alarm === null ? 'random' : 'east',
    entry: REF_ENTRY.name,
    orders: order,
    turrets: set,
    ...indoorSummary(rs),
    ...retreatSummary(rs),
    ...mortarSummary(rs),
    ...summarize2(rs),
  };
}
POINTS.q3Point = q3Point;
async function groupQ3(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const layoutName of ['rooms', 'rooms+exit'])
    for (const order of Q3_ORDERS)
      for (const set of ['corners', 'mortar'] as TurretSet[])
        for (const alarm of [0, null] as (number | null)[]) for (const N of ROOM_SWARM) jobs.push(['q3Point', [layoutName, N, alarm, order, set]]);
  const rows = await runJobs(jobs, 'q3');
  return {
    question: 'retreat orders on the 24x20 rooms map: hold, retreat-2s, retreat-0s, retreat-hit, retreat-part x layout (rooms, rooms+exit) x turrets x alarm x N; wall 150, D1, core2-D10, decided mortar, power not capped',
    seeds: SEEDS,
    exitDoor: EXIT_DOOR,
    exitRows: EXIT_LAYOUT.rows,
    mortar: DECIDED_MORTAR,
    rows,
  };
}

// ---------------------------------------------------------------- checks
type Row = Record<string, unknown>;
function load(n: string): Row {
  return JSON.parse(readFileSync(join(OUT, `${n}.json`), 'utf8')) as Row;
}
function pick(rows: Row[], f: (r: Row) => boolean): Row {
  const r = rows.find(f);
  if (!r) throw new Error('row not found');
  return r;
}
function repro(): void {
  // Round 4 code with round 3's settings against round 3's saved rows (every field the saved row has).
  let ok = true;
  const cmp = (name: string, saved: Row, fresh: Row): void => {
    const keys = Object.keys(saved);
    const diff = keys.filter((k) => JSON.stringify(saved[k]) !== JSON.stringify(fresh[k]));
    ok &&= diff.length === 0;
    console.log(`${diff.length === 0 ? 'same' : 'DIFFERENT'}  ${name}  (${keys.length} fields${diff.length ? ': ' + diff.join(', ') : ''})`);
  };
  const q2 = load('r3_q2') as { rows: Row[] };
  for (const en of ['p0.9-D10', 'p0.7-D7']) {
    const e = ENTRY[en]!;
    for (const N of [12, 48]) {
      const rs = runMany({ ...REF4, ...swarm(N), wallHp: 150, strikeRule: 'newA', entry: 'chance', pNear: e.pNear, entryD: e.entryD, entryCurve: e.curve });
      const fresh = { entry: en, pNear: e.pNear, entryD: e.entryD, curve: e.curve, N, damage: 'D1', wallHp: 150, ...entrySummary(rs), ...summarize2(rs) };
      cmp(`r3 Q2 ${en} N=${N} D1 wall 150`, pick(q2.rows, (r) => r.entry === en && r.N === N && r.damage === 'D1' && r.wallHp === 150), fresh);
    }
  }
  const q3 = load('r3_q3') as { rows: Row[] };
  {
    const N = 24;
    const turrets: TurretSpec[] = [...CORNERS.map(([x, y]) => ({ x, y, kind: BASIC3 })), { x: 4, y: 4, kind: mortarKind(R3_MORTAR) }];
    const rs = runMany({ ...REF4, ...swarm(N), wallHp: 300, strikeRule: 'newA', entry: 'chance', pNear: 0.7, entryD: 7, entryCurve: 'linear', layout: PILLAR_DECK, turrets });
    const fresh = { loadout: 'pillar', mortar: R3_MORTAR, N, damage: 'D1', ...mortarSummary(rs), ...summarize2(rs) };
    cmp(`r3 Q3 shortlist 12/3/r1/30/3s pillar N=${N} D1`, pick(q3.rows, (r) => r.loadout === 'pillar' && r.N === N && r.damage === 'D1' && JSON.stringify(r.mortar) === JSON.stringify(R3_MORTAR)), fresh);
  }
  const q4 = load('r3_q4') as { rows: Row[] };
  for (const [order, alarm] of [
    ['retreat', 0],
    ['hold', null],
  ] as const) {
    const N = 24;
    const layout = ROOMS_LAYOUT;
    const p: Params4 = {
      ...REF4,
      ...swarm(N),
      layout,
      wallHp: 150,
      strikeRule: 'newA',
      entry: 'chance',
      pNear: 0.7,
      entryD: 7,
      entryCurve: 'linear',
      alarmAngleDeg: alarm,
      otters: 4,
      otterPick: 'facing',
      ottersHurt: true,
      otterHp: 100,
      otterDamagePerHit: 10,
      orders: order,
      turrets: roomTurrets(layout, 'mortar', R3_MORTAR),
    };
    const rs = runMany(p);
    const fresh = { layout: 'rooms', N, wallHp: 150, alarm: alarm === null ? 'random' : 'east', entry: 'mid', orders: order, turrets: 'mortar', ...indoorSummary(rs), ...summarize2(rs) };
    cmp(
      `r3 Q4 rooms N=${N} wall 150 ${alarm === null ? 'random' : 'east'} mid ${order} mortar`,
      pick(q4.rows, (r) => r.layout === 'rooms' && r.N === N && r.wallHp === 150 && r.alarm === fresh.alarm && r.entry === 'mid' && r.orders === order && r.turrets === 'mortar'),
      fresh,
    );
  }
  if (!ok) process.exit(1);
}

function check(): void {
  const pairs: [string, unknown, unknown][] = [];
  const only = process.argv.slice(3);
  const has = (g: string): boolean => only.length === 0 || only.includes(g);
  if (has('q1a')) {
    const d = load('r4_q1a') as { rows: Row[] };
    for (const [en, N, hp] of [
      ['core2-D10', 24, 150],
      ['core1-D8', 48, 300],
    ] as const)
      pairs.push([`q1a ${en} N=${N} wall ${hp}`, pick(d.rows, (r) => r.entry === en && r.N === N && r.wallHp === hp), q1aPoint(N, hp, en)]);
  }
  if (has('q1b')) {
    const d = load('r4_q1b') as { rows: Row[] };
    pairs.push(['q1b core2-D10 N=24 random hold mortar', pick(d.rows, (r) => r.entry === 'core2-D10' && r.N === 24 && r.alarm === 'random' && r.orders === 'hold' && r.turrets === 'mortar'), q1bPoint(24, null, 'core2-D10', 'hold', 'mortar')]);
  }
  if (has('q2a')) {
    const d = load('r4_q2a') as { rows: Row[] };
    pairs.push(['q2a B m=3 N=12', pick(d.rows, (r) => r.loadout === 'B' && r.mortarDraw === 3 && r.N === 12), q2Point(12, 300, 'B', 3, 5)]);
  }
  if (has('q2b')) {
    const d = load('r4_q2b') as { rows: Row[]; mortarDraw: number };
    const r0 = pick(d.rows, (r) => r.supplyShare === 0.6 && r.N === 24 && r.wallHp === 150);
    const { supplyShare, ...saved } = r0;
    pairs.push([`q2b supply ${String(supplyShare)} N=24 wall 150`, saved, q2Point(24, 150, 'B', d.mortarDraw, r0.supply as number)]);
  }
  if (has('q2c')) {
    const d = load('r4_q2c') as { rows: Row[] };
    pairs.push(['q2c range 16 min 2 N=24', pick(d.rows, (r) => r.range === 16 && r.minRange === 2 && r.N === 24), q2cPoint(24, 16, 2)]);
  }
  if (has('q3')) {
    const d = load('r4_q3') as { rows: Row[] };
    for (const [lay, order, alarm] of [
      ['rooms+exit', 'retreat-part', null],
      ['rooms', 'retreat-hit', 0],
    ] as const)
      pairs.push([
        `q3 ${lay} ${order} N=24 ${alarm === null ? 'random' : 'east'} corners`,
        pick(d.rows, (r) => r.layout === lay && r.orders === order && r.N === 24 && r.alarm === (alarm === null ? 'random' : 'east') && r.turrets === 'corners'),
        q3Point(lay, 24, alarm, order, 'corners'),
      ]);
  }
  let ok = true;
  for (const [name, saved, fresh] of pairs) {
    const same = JSON.stringify(saved) === JSON.stringify(fresh);
    ok &&= same;
    console.log(`${same ? 'same' : 'DIFFERENT'}  ${name}`);
  }
  if (!ok) process.exit(1);
}

/** Q2(b)'s mortar draw: Q2(a)'s fair value (mean over N of the interpolated draws, rounded to 0.5) when every N
 * gives one and they lie within 1 unit of each other ("a clear fair value", lab-only), else 2 (provisional). */
function q2bDraw(): { m: number; why: string } {
  try {
    const d = load('r4_q2a') as { fair: { fairDraw: number | null }[] };
    const f = d.fair.map((x) => x.fairDraw);
    if (f.every((x) => x !== null)) {
      const ff = f as number[];
      const mm = Math.round(mean(ff) * 2) / 2;
      if (Math.max(...ff) - Math.min(...ff) <= 1) return { m: mm, why: `Q2(a) fair draws ${f.join(' / ')} (N = 6 / 12 / 24 / 48), mean rounded to 0.5` };
      return { m: 2, why: `Q2(a) fair draws ${f.join(' / ')} (N = 6 / 12 / 24 / 48) spread over more than 1 unit, so no clear fair value; provisional 2` };
    }
    return { m: 2, why: `Q2(a) gave no fair draw at every N (${f.join(' / ')}); provisional 2` };
  } catch {
    return { m: 2, why: 'no Q2(a) result; provisional 2' };
  }
}

const GROUPS: Record<string, () => Row | Promise<Row>> = {
  q1a: groupQ1a,
  q1b: groupQ1b,
  q1scenes: groupQ1Scenes,
  q2a: groupQ2a,
  q2b: async () => {
    const { m, why } = q2bDraw();
    console.log(`q2b mortar draw ${m}: ${why}`);
    return { ...(await groupQ2b(m)), mortarDrawWhy: why };
  },
  q2c: groupQ2c,
  q3: groupQ3,
};

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === 'check') check();
  else if (args[0] === 'repro') repro();
  else {
    for (const g of args) {
      const fn = GROUPS[g];
      if (!fn) throw new Error(`unknown group ${g}`);
      const t0 = performance.now();
      save(`r4_${g}`, await fn());
      console.log(`  ${g}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    }
  }
}
if (isMainThread && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) void main();
