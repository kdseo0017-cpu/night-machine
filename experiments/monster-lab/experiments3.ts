/**
 * Monster lab round 3: runs the sweeps and writes results/r3_*.json. Fixed seeds (1000, 1001, ...):
 * the output is the same on every run.
 *
 *   node experiments/monster-lab/experiments3.ts q1          # one or more groups
 *   node experiments/monster-lab/experiments3.ts check       # determinism: re-run sample points, compare with the saved JSON
 *   node experiments/monster-lab/experiments3.ts repro       # round 3 code against round 2's saved rows (r2-1s / r2-now)
 *
 * q1        first strike: r2-1s / r2-now / new-a / new-b (+ per-kind wind-ups), N x D1/D2 x wall 150/300
 * q2        breach entry: pNear x D (+ halving curve, all-in, none-in), N x D1/D2 x wall 150/300
 * q2scenes  scene snapshots a few seconds after the first hole (pNear 0.7, D 7)
 * q3coarse  mortar coarse sweep (30 seeds, D1, N = 12 / 48, both placements)
 * q3        mortar shortlist at 100 seeds against the baseline and a fifth basic turret; flight-time sensitivity; sight line
 * q4        indoor defense on the 24x20 layout (and the same hull with an empty interior)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { BASIC3, REF3, mortarKind, runRaid3, squareDeck } from './lab3.ts';
import type { EntryCurve, Layout, MortarSetting, Orders, Params3, RunResult3, StrikeRule, TurretSpec } from './lab3.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'results');

const SEEDS = 100;
const SWARM = [6, 12, 24, 48];
const TOTAL_HP = 600;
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

function swarm(N: number, damage: Damage): Partial<Params3> {
  const hp = TOTAL_HP / N;
  return { monsters: N, monsterHp: hp, wallDamagePerHit: damage === 'D1' ? 10 : (10 * hp) / 100 };
}
function runMany(p: Params3, n = SEEDS): RunResult3[] {
  return seeds(n).map((s) => runRaid3(p, s));
}

/** Round 2's summary, the same keys in the same order (so rows can be compared with round 2's JSON). */
function summarize2(rs: RunResult3[]): Record<string, number | null> {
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

/** Q1: step-up measures. Delay bins in seconds: 0 (on arrival), (0, 0.1], (0.1, 0.2], (0.2, 0.3], (0.3, 0.5], (0.5, 1]. */
function stepUpSummary(rs: RunResult3[], tps = 30): Record<string, unknown> {
  const hist = new Array<number>(32).fill(0);
  for (const r of rs) r.stepUpDelayHist.forEach((c, i) => (hist[i]! += c));
  const total = sum(hist);
  const binEdges: [string, number, number][] = [
    ['0', 0, 0],
    ['0-0.1', 1, 3],
    ['0.1-0.2', 4, 6],
    ['0.2-0.3', 7, 9],
    ['0.3-0.5', 10, 15],
    ['0.5-1', 16, 31],
  ];
  const bins: Record<string, number | null> = {};
  for (const [name, a, b] of binEdges) bins[name] = total > 0 ? round(sum(hist.slice(a, b + 1)) / total) : null;
  const pooled: number[] = [];
  hist.forEach((c, i) => {
    for (let k = 0; k < c; k++) pooled.push(i / tps);
  });
  return {
    stepUpsMean: num(mean(rs.map((r) => r.stepUps)), 2),
    stepUpArrivalsMean: num(mean(rs.map((r) => r.stepUpArrivals)), 2),
    stepUpOnArrivalShare: num(total > 0 ? sum(rs.map((r) => r.stepUpOnArrival)) / total : NaN),
    stepUpDelayMedian: num(quantile(pooled, 0.5), 3),
    stepUpDelayP10: num(quantile(pooled, 0.1), 3),
    stepUpDelayP90: num(quantile(pooled, 0.9), 3),
    stepUpDelayMean: num(mean(pooled), 3),
    stepUpDelayBins: bins,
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
        if (done === jobs.length) resolve(out);
        else feed(w);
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

// ---------------------------------------------------------------- Q1 first strike
const VARIANTS: Record<string, Partial<Params3>> = {
  'r2-1s': { strikeRule: 'r2', firstHitTicks: 30 },
  'r2-now': { strikeRule: 'r2', firstHitTicks: 1 },
  'new-a': { strikeRule: 'newA', windupTicks: 9 },
  'new-b': { strikeRule: 'newB', windupTicks: 9 },
};
function q1Params(N: number, damage: Damage, wallHp: number, variant: Partial<Params3>): Params3 {
  return { ...REF3, ...swarm(N, damage), push: 'sqrt', wallHp, entry: 'nearestPlace', ...variant };
}
function q1Point(N: number, damage: Damage, wallHp: number, vname: string, variant: Partial<Params3>): { row: Record<string, unknown>; rs: RunResult3[] } {
  const rs = runMany(q1Params(N, damage, wallHp, variant));
  return { row: { variant: vname, N, damage, push: 'P1', wallHp, ...summarize2(rs), ...stepUpSummary(rs) }, rs };
}
function wreckTimes(rs: RunResult3[]): (number | null)[] {
  return rs.map((r) => (r.firstWreckAt === null || r.contactAt === null ? null : round(r.firstWreckAt - r.contactAt, 3)));
}
function groupQ1(): Record<string, unknown> {
  const rows: Record<string, unknown>[] = [];
  const paired: Record<string, unknown>[] = [];
  for (const wallHp of [300, 150]) {
    for (const damage of DAMAGES) {
      for (const N of SWARM) {
        const byV: Record<string, RunResult3[]> = {};
        for (const [vname, v] of Object.entries(VARIANTS)) {
          const { row, rs } = q1Point(N, damage, wallHp, vname, v);
          rows.push(row);
          byV[vname] = rs;
        }
        // new-a against new-b, seed by seed (same seed = same spawn, delays and speeds).
        const a = wreckTimes(byV['new-a']!);
        const b = wreckTimes(byV['new-b']!);
        const diffs = sortNum(a.flatMap((x, i) => (x !== null && b[i] !== null ? [(b[i] as number) - x] : [])));
        const onlyA = a.filter((x, i) => x !== null && b[i] === null).length;
        const onlyB = a.filter((x, i) => x === null && b[i] !== null).length;
        paired.push({
          N,
          damage,
          wallHp,
          bothWrecked: diffs.length,
          onlyNewAWrecked: onlyA,
          onlyNewBWrecked: onlyB,
          /** new-b minus new-a, seconds to the first wreck after contact, over seeds where both wrecked. */
          diffMedian: num(quantile(diffs, 0.5), 2),
          diffP10: num(quantile(diffs, 0.1), 2),
          diffP90: num(quantile(diffs, 0.9), 2),
          diffMean: num(mean(diffs), 2),
        });
        console.log(`q1 wall ${wallHp} ${damage} N ${N}`);
      }
    }
  }
  // Optional: per-kind wind-ups (leaning: normal 0.4, elite 0.5, large 0.7 s) with new-a, N = 6 / 12.
  const kinds: Record<string, unknown>[] = [];
  for (const wallHp of [300, 150]) {
    for (const damage of DAMAGES) {
      for (const N of [6, 12]) {
        for (const w of [9, 12, 15, 21]) {
          const { row } = q1Point(N, damage, wallHp, `new-a ${w / 30}s`, { strikeRule: 'newA', windupTicks: w });
          kinds.push({ windupSeconds: round(w / 30, 2), ...row });
        }
      }
    }
  }
  return {
    question: 'first strike: r2-1s (round 2 base), r2-now (round 2 sensitivity), new-a (decided), new-b (rejected option b)',
    seeds: SEEDS,
    maxSeconds: REF3.maxSeconds,
    note: "After-breach rule = round 2's base (nearestPlace) for every variant, so r2-1s and r2-now reproduce round 2.",
    rows,
    paired,
    kinds,
  };
}

// ---------------------------------------------------------------- Q2 breach entry
interface EntrySpec {
  name: string;
  pNear: number;
  entryD: number;
  curve: EntryCurve;
}
const ENTRY_SPECS: EntrySpec[] = [
  ...[0.5, 0.7, 0.9].flatMap((pNear) => [4, 7, 10].map((D) => ({ name: `p${pNear}-D${D}`, pNear, entryD: D, curve: 'linear' as EntryCurve }))),
  { name: 'halving-p0.7-D7', pNear: 0.7, entryD: 7, curve: 'halving' },
  { name: 'all-in', pNear: 1, entryD: 7, curve: 'all' },
  { name: 'none-in', pNear: 0, entryD: 7, curve: 'none' },
];
function q2Params(N: number, damage: Damage, wallHp: number, e: EntrySpec): Params3 {
  return { ...REF3, ...swarm(N, damage), wallHp, strikeRule: 'newA', entry: 'chance', pNear: e.pNear, entryD: e.entryD, entryCurve: e.curve };
}
function entrySummary(rs: RunResult3[]): Record<string, number | null> {
  const br = rs.filter((r) => r.firstHoleAt !== null);
  const holes = br.flatMap((r) => r.holes);
  const firstHoles = br.map((r) => r.holes[0]!);
  const reachAfter = sortNum(
    br.filter((r) => r.otterReachAt !== null).map((r) => (r.otterReachAt as number) - (r.firstHoleAt as number)),
  );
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
function q2Point(N: number, damage: Damage, wallHp: number, e: EntrySpec): Record<string, unknown> {
  const rs = runMany(q2Params(N, damage, wallHp, e));
  return { entry: e.name, pNear: e.pNear, entryD: e.entryD, curve: e.curve, N, damage, wallHp, ...entrySummary(rs), ...summarize2(rs) };
}
POINTS.q2Point = q2Point;
async function groupQ2(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const wallHp of [150, 300]) {
    for (const damage of DAMAGES) {
      for (const e of ENTRY_SPECS) for (const N of SWARM) jobs.push(['q2Point', [N, damage, wallHp, e]]);
    }
  }
  const rows = await runJobs(jobs, 'q2');
  return {
    question: 'who goes in through a breach: distance-based chance (pNear x D), halving curve, all-in, none-in; decided first strike (new-a)',
    seeds: SEEDS,
    note: 'Measures named *Hole* / reach* / atWalls* are over raids with a hole (a wreck that opens a way inside). Otters cannot be hurt here.',
    rows,
  };
}
function groupQ2Scenes(): Record<string, unknown> {
  // For each setup, the seed (of 1000–1099) whose picture 5 s after the first hole shows the most mixed scene:
  // the largest min(monsters heading in, monsters at the walls); ties to the lower seed.
  const e = ENTRY_SPECS.find((x) => x.name === 'p0.7-D7')!;
  const scenes: Record<string, unknown>[] = [];
  const after = 5;
  for (const [N, wallHp] of [
    [24, 150],
    [48, 150],
    [48, 300],
  ] as const) {
    let best: { seed: number; score: number; r: RunResult3 } | null = null;
    for (const seed of seeds(100)) {
      const r = runRaid3({ ...q2Params(N, 'D1', wallHp, e), snapshotAfterHole: after }, seed);
      const sn = r.holeSnapshot;
      if (!sn) continue;
      const inside = sn.monsters.filter((m) => m.inside).length;
      const atWalls = sn.monsters.filter((m) => !m.inside && (m.role === 'strike' || m.role === 'push' || m.role === 'stepUp')).length;
      const score = Math.min(inside, atWalls);
      if (!best || score > best.score) best = { seed, score, r };
    }
    if (best) scenes.push({ N, wallHp, seed: best.seed, damage: 'D1', entry: e.name, afterHole: after, holes: best.r.holes, snapshot: best.r.holeSnapshot });
  }
  return { question: 'scene pictures 5 s after the first hole (pNear 0.7, D 7, D1, new-a); seed picked for the most mixed scene', scenes };
}

// ---------------------------------------------------------------- Q3 mortar
const PILLAR_DECK: Layout = squareDeck(9, [[4, 4]]);
type Loadout = 'base' | 'pillar' | 'face' | 'fifth';
const CORNERS: [number, number][] = [
  [0, 0],
  [8, 0],
  [0, 8],
  [8, 8],
];
function loadout(kind: Loadout, m: MortarSetting | null): { layout: Layout; turrets: TurretSpec[] } {
  const t: TurretSpec[] = CORNERS.map(([x, y]) => ({ x, y, kind: BASIC3 }));
  if (kind === 'base') return { layout: squareDeck(9), turrets: t };
  if (kind === 'pillar') return { layout: PILLAR_DECK, turrets: [...t, { x: 4, y: 4, kind: mortarKind(m!) }] };
  if (kind === 'face') return { layout: squareDeck(9), turrets: [...t, { x: 4, y: 0, kind: mortarKind(m!) }] };
  return { layout: squareDeck(9), turrets: [...t, { x: 4, y: 0, kind: BASIC3 }] };
}
function q3Params(N: number, damage: Damage, lo: Loadout, m: MortarSetting | null, wallHp = 300): Params3 {
  return { ...REF3, ...swarm(N, damage), wallHp, strikeRule: 'newA', entry: 'chance', pNear: 0.7, entryD: 7, entryCurve: 'linear', ...loadout(lo, m) };
}
function mortarSummary(rs: RunResult3[]): Record<string, number | null> {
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
    /** Share of the time after first contact (mortar standing) that it is ready to fire but has no target, by reason. */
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
function q3Point(N: number, damage: Damage, lo: Loadout, m: MortarSetting | null, n = SEEDS, extra: Partial<Params3> = {}): Record<string, unknown> {
  const rs = runMany({ ...q3Params(N, damage, lo, m), ...extra }, n);
  return { loadout: lo, mortar: m, N, damage, ...mortarSummary(rs), ...summarize2(rs) };
}
function mortarGrid(): MortarSetting[] {
  const out: MortarSetting[] = [];
  for (const range of [8, 10, 12, 14])
    for (const minRange of [2, 3, 4])
      for (const blastR of [1, 2])
        for (const damage of [15, 30, 45])
          for (const intervalS of [2, 3, 4]) out.push({ range, minRange, blastR, damage, intervalS, flightS: 1 });
  return out;
}
POINTS.q3Point = q3Point;
async function groupQ3Coarse(): Promise<Record<string, unknown>> {
  const base: Record<string, unknown>[] = [];
  for (const N of [12, 48]) {
    base.push(q3Point(N, 'D1', 'base', null, 30));
    base.push(q3Point(N, 'D1', 'fifth', null, 30));
  }
  const jobs: Job[] = [];
  for (const m of mortarGrid()) {
    for (const lo of ['pillar', 'face'] as Loadout[]) for (const N of [12, 48]) jobs.push(['q3Point', [N, 'D1', lo, m, 30]]);
  }
  const rows = await runJobs(jobs, 'q3coarse');
  return { question: 'mortar coarse sweep: range x minimum range x blast radius x damage x interval; D1; N = 12 / 48; 30 seeds', seeds: 30, base, rows };
}
/** The shortlist (picked from r3_q3coarse.json; see the README). */
export const SHORTLIST: MortarSetting[] = [
  { range: 12, minRange: 3, blastR: 1, damage: 30, intervalS: 3, flightS: 1 },
  { range: 10, minRange: 3, blastR: 1, damage: 30, intervalS: 3, flightS: 1 },
  { range: 8, minRange: 3, blastR: 1, damage: 30, intervalS: 3, flightS: 1 },
  { range: 14, minRange: 3, blastR: 1, damage: 30, intervalS: 3, flightS: 1 },
  { range: 12, minRange: 4, blastR: 1, damage: 30, intervalS: 3, flightS: 1 },
  { range: 12, minRange: 3, blastR: 2, damage: 30, intervalS: 3, flightS: 1 },
  { range: 12, minRange: 3, blastR: 1, damage: 15, intervalS: 4, flightS: 1 },
  { range: 12, minRange: 3, blastR: 1, damage: 45, intervalS: 4, flightS: 1 },
  { range: 10, minRange: 3, blastR: 1, damage: 15, intervalS: 4, flightS: 1 },
  // Weaker than anything in the coarse grid, to find where the mortar matches a fifth basic turret (lab-only).
  { range: 12, minRange: 3, blastR: 1, damage: 10, intervalS: 5, flightS: 1 },
];
async function groupQ3(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  for (const damage of DAMAGES) {
    for (const N of SWARM) {
      jobs.push(['q3Point', [N, damage, 'base', null]]);
      jobs.push(['q3Point', [N, damage, 'fifth', null]]);
      for (const m of SHORTLIST) for (const lo of ['pillar', 'face'] as Loadout[]) jobs.push(['q3Point', [N, damage, lo, m]]);
    }
  }
  const fjobs: Job[] = [];
  for (const flightS of [0, 2]) {
    for (const N of SWARM) {
      for (const lo of ['pillar', 'face'] as Loadout[]) fjobs.push(['q3Point', [N, 'D1', lo, { ...SHORTLIST[0]!, flightS }]]);
    }
  }
  const all = await runJobs([...jobs, ...fjobs], 'q3');
  const rows = all.slice(0, jobs.length);
  const flight = all.slice(jobs.length).map((r) => ({ flightS: (r.mortar as MortarSetting).flightS, ...r }));
  // The decided sight rule: a basic turret on the centre pillar sees no outside tile.
  const sight = runRaid3(
    {
      ...REF3,
      layout: PILLAR_DECK,
      turrets: [...CORNERS.map(([x, y]) => ({ x, y, kind: BASIC3 })), { x: 4, y: 4, kind: BASIC3 }],
      measureSight: true,
      maxSeconds: 0,
    },
    1000,
  ).turretOutsideSight;
  return {
    question: 'mortar shortlist at 100 seeds: 4 basic (base), + mortar on the centre pillar, + mortar on the north face wall, + a fifth basic turret on that wall',
    seeds: SEEDS,
    wallHp: 300,
    note: 'Decided first strike (new-a), breach entry pNear 0.7 / D 7 (linear). Power use is not modelled.',
    sightOutsideTilesInRange: { order: 'corner (0,0), (8,0), centre pillar (4,4), corner (0,8), (8,8)', counts: sight },
    rows,
    flight,
  };
}

// ---------------------------------------------------------------- Q4 indoor defense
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
/** Inside walls for the two extra basic turrets: the planters' east wall and the supply room's west wall, both facing the hall. */
const INSIDE_TURRETS: [number, number][] = [
  [8, 11],
  [17, 11],
];
function emptyInterior(rows: string[]): string[] {
  // Keep the hull (wall tiles next to the outside, diagonals included), the generator, the firing steps and
  // the mortar's wall tile (as a lone pillar); everything else inside becomes plain floor.
  const H = rows.length;
  const Wd = Math.max(...rows.map((r) => r.length));
  const at = (x: number, y: number): string => (y < 0 || y >= H ? ' ' : rows[y]![x] ?? ' ');
  const out: string[] = [];
  for (let y = 0; y < H; y++) {
    let s = '';
    for (let x = 0; x < Wd; x++) {
      const c = at(x, y);
      if (c === ' ') s += ' ';
      else if (c === '#' || c === 'T' || c === 'M' || c === 'D') {
        let hull = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, y + dy) === ' ') hull = true;
        s += hull ? c : c === 'M' ? 'M' : '.';
      } else if (c === 'G') s += 'G';
      else s += '.';
    }
    out.push(s);
  }
  return out;
}
export const ROOMS_LAYOUT: Layout = { name: 'rooms24x20', rows: ROOMS, steps: ROOM_STEPS, hall: HALL_TILES, hallSeed: [13, 8] };
export const EMPTY_LAYOUT: Layout = { name: 'empty24x20', rows: emptyInterior(ROOMS), steps: ROOM_STEPS, hall: HALL_TILES, hallSeed: [13, 8], hallRows: ROOMS };
type TurretSet = 'corners' | 'mortar' | 'inside';
function q4Turrets(layout: Layout, set: TurretSet, m: MortarSetting): TurretSpec[] {
  const t: TurretSpec[] = [];
  layout.rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) if (r[x] === 'T') t.push({ x, y, kind: BASIC3 });
  });
  if (set === 'mortar') t.push({ x: 11, y: 13, kind: mortarKind(m) });
  if (set === 'inside') for (const [x, y] of INSIDE_TURRETS) t.push({ x, y, kind: BASIC3 });
  return t;
}
export function q4Params(layout: Layout, N: number, wallHp: number, alarm: number | null, entry: 'mid' | 'all', orders: Orders, set: TurretSet): Params3 {
  return {
    ...REF3,
    ...swarm(N, 'D1'),
    layout,
    wallHp,
    strikeRule: 'newA',
    entry: 'chance',
    pNear: 0.7,
    entryD: 7,
    entryCurve: entry === 'mid' ? 'linear' : 'all',
    alarmAngleDeg: alarm,
    otters: 4,
    otterPick: 'facing',
    ottersHurt: true,
    otterHp: 100,
    otterDamagePerHit: 10,
    orders,
    turrets: q4Turrets(layout, set, SHORTLIST[0]!),
  };
}
function indoorSummary(rs: RunResult3[]): Record<string, unknown> {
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
POINTS.q4Point = (layoutName: string, ...a: [number, number, number | null, 'mid' | 'all', Orders, TurretSet, number]) =>
  q4Point(layoutName, layoutName === 'rooms' ? ROOMS_LAYOUT : EMPTY_LAYOUT, ...a);
function q4Point(layoutName: string, layout: Layout, N: number, wallHp: number, alarm: number | null, entry: 'mid' | 'all', orders: Orders, set: TurretSet, n = SEEDS): Record<string, unknown> {
  const rs = runMany(q4Params(layout, N, wallHp, alarm, entry, orders, set), n);
  return {
    layout: layoutName,
    N,
    wallHp,
    alarm: alarm === null ? 'random' : 'east',
    entry,
    orders,
    turrets: set,
    ...indoorSummary(rs),
    ...summarize2(rs),
  };
}
async function groupQ4(): Promise<Record<string, unknown>> {
  const jobs: Job[] = [];
  const n = Number(process.env.Q4_SEEDS ?? SEEDS);
  for (const wallHp of [150, 300]) {
    for (const alarm of [0, null] as (number | null)[]) {
      for (const entry of ['mid', 'all'] as const) {
        for (const orders of ['hold', 'retreat'] as Orders[]) {
          for (const set of ['corners', 'mortar', 'inside'] as TurretSet[]) {
            for (const N of [12, 24, 48]) jobs.push(['q4Point', ['rooms', N, wallHp, alarm, entry, orders, set, n]]);
          }
          for (const set of ['corners', 'mortar'] as TurretSet[]) {
            for (const N of [12, 24, 48]) jobs.push(['q4Point', ['empty', N, wallHp, alarm, entry, orders, set, n]]);
          }
        }
      }
    }
  }
  const rows = await runJobs(jobs, 'q4');
  const scenes: Record<string, unknown>[] = [];
  for (const orders of ['hold', 'retreat'] as Orders[]) {
    const r = runRaid3({ ...q4Params(ROOMS_LAYOUT, 24, 150, 0, 'mid', orders, 'mortar'), snapshotAfterHole: 8 }, 1000);
    scenes.push({ orders, N: 24, wallHp: 150, alarm: 'east', entry: 'mid', turrets: 'mortar', seed: 1000, afterHole: 8, snapshot: r.holeSnapshot });
  }
  return {
    question: 'indoor defense on the 24x20 layout: orders x turret set x entry x alarm x wall HP x N; the same hull with an empty interior',
    seeds: n,
    note: 'D1, new-a, otters 100 HP hit for 10 by monsters inside (0.3-s wind-up on fresh contact). Mortar = shortlist setting 1. Inside turrets at (8,11) and (17,11).',
    emptyRows: EMPTY_LAYOUT.rows,
    rows,
    scenes,
  };
}

// ---------------------------------------------------------------- checks
function repro(): void {
  // Round 3 code with round 2's rules (r2-1s, r2-now) against round 2's saved rows.
  const a = JSON.parse(readFileSync(join(OUT, 'r2_a.json'), 'utf8')) as { rows: Record<string, unknown>[] };
  const s = JSON.parse(readFileSync(join(OUT, 'r2_sens.json'), 'utf8')) as { firstHit: Record<string, unknown>[] };
  let ok = true;
  const cmp = (name: string, saved: Record<string, unknown>, fresh: Record<string, unknown>): void => {
    const diff = Object.keys(saved).filter((k) => k in fresh && JSON.stringify(saved[k]) !== JSON.stringify(fresh[k]));
    const keys = Object.keys(saved).filter((k) => k in fresh).length;
    ok &&= diff.length === 0;
    console.log(`${diff.length === 0 ? 'same' : 'DIFFERENT'}  ${name}  (${keys} fields${diff.length ? ': ' + diff.join(', ') : ''})`);
  };
  const want = process.argv.includes('all');
  for (const wallHp of want ? [150, 300] : [300]) {
    for (const damage of DAMAGES) {
      for (const N of want ? SWARM : [12, 48]) {
        const saved = a.rows.find((r) => r.N === N && r.damage === damage && r.push === 'P1' && r.wallHp === wallHp)!;
        cmp(`r2-1s N=${N} ${damage} wall ${wallHp} vs r2_a`, saved, q1Point(N, damage, wallHp, 'r2-1s', VARIANTS['r2-1s']!).row);
      }
    }
  }
  for (const damage of DAMAGES) {
    for (const N of want ? SWARM : [6, 24]) {
      const saved = s.firstHit.find((r) => r.N === N && r.damage === damage && r.firstHitSeconds !== 1)!;
      cmp(`r2-now N=${N} ${damage} wall 300 vs r2_sens`, saved, q1Point(N, damage, 300, 'r2-now', VARIANTS['r2-now']!).row);
    }
  }
  if (!ok) process.exit(1);
}

function check(): void {
  const load = (n: string): Record<string, unknown> => JSON.parse(readFileSync(join(OUT, `${n}.json`), 'utf8')) as Record<string, unknown>;
  const pairs: [string, unknown, unknown][] = [];
  const pick = (rows: Record<string, unknown>[], f: (r: Record<string, unknown>) => boolean): Record<string, unknown> => {
    const r = rows.find(f);
    if (!r) throw new Error('row not found');
    return r;
  };
  const only = process.argv.slice(3);
  const has = (g: string): boolean => only.length === 0 || only.includes(g);
  if (has('q1')) {
    const q1 = load('r3_q1') as { rows: Record<string, unknown>[] };
    for (const [v, N, d, hp] of [
      ['new-a', 12, 'D1', 300],
      ['new-b', 48, 'D1', 150],
      ['r2-now', 24, 'D2', 150],
    ] as const) {
      pairs.push([`q1 ${v} N=${N} ${d} ${hp}`, pick(q1.rows, (r) => r.variant === v && r.N === N && r.damage === d && r.wallHp === hp), q1Point(N, d, hp, v, VARIANTS[v]!).row]);
    }
  }
  if (has('q2')) {
    const q2 = load('r3_q2') as { rows: Record<string, unknown>[] };
    for (const [e, N, hp] of [
      ['p0.7-D7', 24, 150],
      ['all-in', 48, 150],
    ] as const) {
      const spec = ENTRY_SPECS.find((x) => x.name === e)!;
      pairs.push([`q2 ${e} N=${N} D1 ${hp}`, pick(q2.rows, (r) => r.entry === e && r.N === N && r.damage === 'D1' && r.wallHp === hp), q2Point(N, 'D1', hp, spec)]);
    }
  }
  if (has('q3')) {
    const q3 = load('r3_q3') as { rows: Record<string, unknown>[] };
    const m = SHORTLIST[0]!;
    for (const [lo, N] of [
      ['pillar', 24],
      ['face', 48],
    ] as const) {
      pairs.push([
        `q3 ${lo} N=${N} D1`,
        pick(q3.rows, (r) => r.loadout === lo && r.N === N && r.damage === 'D1' && JSON.stringify(r.mortar) === JSON.stringify(m)),
        q3Point(N, 'D1', lo, m),
      ]);
    }
  }
  if (has('q4')) {
    const q4 = load('r3_q4') as { rows: Record<string, unknown>[]; seeds: number };
    pairs.push([
      'q4 rooms N=24 150 east mid retreat mortar',
      pick(q4.rows, (r) => r.layout === 'rooms' && r.N === 24 && r.wallHp === 150 && r.alarm === 'east' && r.entry === 'mid' && r.orders === 'retreat' && r.turrets === 'mortar'),
      q4Point('rooms', ROOMS_LAYOUT, 24, 150, 0, 'mid', 'retreat', 'mortar', q4.seeds),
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

const GROUPS: Record<string, () => Record<string, unknown> | Promise<Record<string, unknown>>> = {
  q1: groupQ1,
  q2: groupQ2,
  q2scenes: groupQ2Scenes,
  q3coarse: groupQ3Coarse,
  q3: groupQ3,
  q4: groupQ4,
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
      save(`r3_${g}`, await fn());
      console.log(`  ${g}: ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    }
  }
}
if (isMainThread && process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) void main();
export type { StrikeRule };
