/**
 * Runs the five lab questions and writes results/<id>.json. Fixed seeds: the output is the same on every run.
 *
 *   node experiments/monster-lab/experiments.ts            # all
 *   node experiments/monster-lab/experiments.ts e2 e3      # some
 *
 * e1 contact time vs speed ratio          e2 repair vs damage: when can a chase go on forever
 * e3 the run-and-hold gamble before dark   e4 four monster behaviours in an anchored fight
 * e5 monsters entering a breach or not
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REF, runRaid } from './lab.ts';
import type { Behavior, ChaseStrike, Params, RunResult } from './lab.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'results');

const BEHAVIORS: Behavior[] = ['nearest', 'weakest', 'turretFirst', 'surround'];
const STRIKES: ChaseStrike[] = ['onTheMove', 'stopToStrike'];

function seeds(n: number): number[] {
  return Array.from({ length: n }, (_, i) => 1000 + i);
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const a = sorted[lo] as number;
  const b = sorted[hi] as number;
  return a + (b - a) * (pos - lo);
}

function round(v: number, d = 3): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function mean(xs: number[]): number {
  return xs.length === 0 ? NaN : xs.reduce((s, x) => s + x, 0) / xs.length;
}

interface Summary {
  n: number;
  [k: string]: number;
}

function runMany(p: Params, n: number): RunResult[] {
  return seeds(n).map((s) => runRaid(p, s));
}

/** Common summary of a batch. Seconds are measured from the alarm unless named otherwise. */
function summarize(rs: RunResult[], cap: number): Summary {
  const sorted = (xs: number[]): number[] => xs.slice().sort((x, y) => x - y);
  const fightAfterContact = sorted(
    rs.filter((r) => r.endReason === 'allDead' && r.contactAt !== null).map((r) => r.endAt - (r.contactAt as number)),
  );
  const firstWreck = sorted(rs.map((r) => (r.firstWreckAt === null ? cap : r.firstWreckAt)));
  const firstWreckAfterContact = sorted(
    rs.map((r) =>
      r.firstWreckAt === null || r.contactAt === null ? cap : r.firstWreckAt - (r.contactAt as number),
    ),
  );
  return {
    n: rs.length,
    contactRate: round(mean(rs.map((r) => (r.contactAt === null ? 0 : 1)))),
    contactMedian: round(quantile(sorted(rs.filter((r) => r.contactAt !== null).map((r) => r.contactAt as number)), 0.5), 1),
    fightMedian: round(quantile(fightAfterContact, 0.5), 1),
    fightP90: round(quantile(fightAfterContact, 0.9), 1),
    fightMax: round(fightAfterContact.length ? (fightAfterContact[fightAfterContact.length - 1] as number) : NaN, 1),
    unfinishedRate: round(mean(rs.map((r) => (r.endReason === 'timeout' ? 1 : 0)))),
    breachRate: round(mean(rs.map((r) => (r.firstWreckAt === null ? 0 : 1)))),
    noBreachRate: round(mean(rs.map((r) => (r.firstWreckAt === null ? 1 : 0)))),
    firstWreckMedian: round(quantile(firstWreck, 0.5), 1),
    firstWreckAfterContactMedian: round(quantile(firstWreckAfterContact, 0.5), 1),
    wrecksMean: round(mean(rs.map((r) => r.wrecks)), 2),
    wallsDownMean: round(mean(rs.map((r) => r.wallsDownAtEnd)), 2),
    turretsLostMean: round(mean(rs.map((r) => r.turretsLost)), 2),
    coreLostRate: round(mean(rs.map((r) => (r.coreLost ? 1 : 0)))),
    survivalRate: round(mean(rs.map((r) => (r.coreLost ? 0 : 1)))),
    coreDamageMean: round(mean(rs.map((r) => r.coreDamage)), 1),
    wreckFixesMean: round(mean(rs.map((r) => r.wreckFixes)), 2),
    maxInsideMean: round(mean(rs.map((r) => r.maxInside)), 2),
    breachToCoreLostMedian: round(
      quantile(
        sorted(
          rs
            .filter((r) => r.coreLost && r.firstWreckAt !== null)
            .map((r) => r.endAt - (r.firstWreckAt as number)),
        ),
        0.5,
      ),
      1,
    ),
  };
}

function save(id: string, data: unknown): void {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${id}.json`), `${JSON.stringify(data, null, 1)}\n`);
  console.log(`wrote results/${id}.json`);
}

// ---------------------------------------------------------------- e1
function e1(): void {
  const ratios = [1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.5, 3, 4];
  const distances = [45, 90, 135];
  const base: Params = {
    ...REF,
    monsters: 1,
    spawnArcDeg: 0,
    turretDps: 0,
    repairPerOtter: 0,
    stopAtFirstWreck: true,
    maxSeconds: 1200,
  };
  const rows: Record<string, unknown>[] = [];
  for (const D of distances) {
    for (const r of ratios) {
      const contact = (o: Partial<Params>): number | null =>
        runRaid({ ...base, spawnDistance: D, speedRatio: r, ...o }, 1).contactAt;
      rows.push({
        distance: D,
        ratio: r,
        stand: contact({ policy: 'leverUp', spawnDir: 'behind' }),
        runBehind: contact({ policy: 'run', spawnDir: 'behind' }),
        runSide: contact({ policy: 'run', spawnDir: 'side' }),
        runAhead: contact({ policy: 'run', spawnDir: 'ahead' }),
        movingBehind: contact({ policy: 'run', spawnDir: 'behind', startMoving: true }),
      });
    }
  }
  // Random directions: share of raids that touch the machine within the warning when it runs at once.
  const reach: Record<string, unknown>[] = [];
  for (const r of ratios) {
    for (const within of [30, 60]) {
      const rs = runMany({ ...base, policy: 'run', spawnDir: 'random', speedRatio: r, maxSeconds: within }, 400);
      reach.push({ ratio: r, within, contactRate: round(mean(rs.map((x) => (x.contactAt === null ? 0 : 1)))) });
    }
  }
  save('e1', { question: 'alarm-to-contact time vs speed ratio', base, rows, reach });
}

// ---------------------------------------------------------------- e2
function e2(): void {
  const rhos = [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40];
  const counts = [1, 2, 3, 4, 5, 6, 8, 10, 12];
  const SEEDS = 30;
  const cap = 600;
  const base: Params = {
    ...REF,
    policy: 'run',
    startMoving: true,
    stopAtFirstWreck: true,
    maxSeconds: cap,
  };
  const cells: Record<string, unknown>[] = [];
  for (const repairersPerWall of [1, 3]) {
    for (const strike of STRIKES) {
      if (repairersPerWall === 3 && strike === 'stopToStrike') continue;
      for (const behavior of BEHAVIORS) {
        for (const N of counts) {
          for (const rho of rhos) {
            const p: Params = { ...base, behavior, chaseStrike: strike, repairersPerWall, monsters: N, repairPerOtter: rho };
            const s = summarize(runMany(p, SEEDS), cap);
            cells.push({
              repairersPerWall,
              strike,
              behavior,
              monsters: N,
              repairPerOtter: rho,
              noBreachRate: s.noBreachRate,
              firstWreckMedian: s.firstWreckMedian,
              firstWreckAfterContactMedian: s.firstWreckAfterContactMedian,
            });
          }
        }
        console.log(`e2 ${repairersPerWall} ${strike} ${behavior}`);
      }
    }
  }
  // Anchored with the lever up during a raid (peacetime, no fire): can one monster be kept alive forever?
  const leverUp: Record<string, unknown>[] = [];
  for (const N of [1, 2, 3]) {
    for (const rho of rhos) {
      const s = summarize(runMany({ ...REF, policy: 'leverUp', monsters: N, repairPerOtter: rho, stopAtFirstWreck: true, maxSeconds: cap }, SEEDS), cap);
      leverUp.push({ monsters: N, repairPerOtter: rho, noBreachRate: s.noBreachRate });
    }
  }
  // With wreck rebuilding during the chase (no entry): how much material keeps the hull closed?
  const rebuild: Record<string, unknown>[] = [];
  for (const N of [2, 4, 6, 8, 12]) {
    for (const rho of [5, 10, 20, 40]) {
      const rs = runMany({ ...base, stopAtFirstWreck: false, wreckFixInChase: true, monsters: N, repairPerOtter: rho, maxSeconds: 300 }, 20);
      rebuild.push({
        monsters: N,
        repairPerOtter: rho,
        wreckFixesPerMinute: round(mean(rs.map((r) => r.wreckFixes)) / 5, 2),
        wallsDownAtEnd: round(mean(rs.map((r) => r.wallsDownAtEnd)), 2),
        wrecksPerMinute: round(mean(rs.map((r) => r.wrecks)) / 5, 2),
      });
    }
  }
  save('e2', { question: 'repair vs damage during a chase', base, seeds: SEEDS, cap, cells, leverUp, rebuild });
}

// ---------------------------------------------------------------- e3
function e3(): void {
  const SEEDS = 200;
  const counts = [2, 4, 6, 8, 10, 12];
  const base: Params = { ...REF, policy: 'run', startMoving: false, breachEntry: true };
  const main: Record<string, unknown>[] = [];
  for (const warning of [30, 60]) {
    for (const lead of [0, 15, 30, 60]) {
      for (const wallHp of [150, 300, 600]) {
        for (const N of counts) {
          const s = summarize(runMany({ ...base, darkAt: lead + warning, wallHp, monsters: N }, SEEDS), lead + warning);
          main.push({ warning, lead, wallHp, monsters: N, ...s });
        }
      }
    }
    console.log(`e3 warning ${warning}`);
  }
  const ratio: Record<string, unknown>[] = [];
  for (const r of [1.2, 1.5, 2, 3]) {
    for (const N of counts) {
      const s = summarize(runMany({ ...base, darkAt: 60, speedRatio: r, monsters: N }, SEEDS), 60);
      ratio.push({ speedRatio: r, monsters: N, ...s });
    }
  }
  const variants: Record<string, unknown>[] = [];
  const variantDefs: Array<[string, Partial<Params>]> = [
    ['reference', {}],
    ['stopToStrike', { chaseStrike: 'stopToStrike' }],
    ['noEntry', { breachEntry: false }],
    ['noRepair', { repairPerOtter: 0 }],
    ['startMoving', { startMoving: true }],
    ['standAndFight', { policy: 'stand' }],
    ['sturdyCore', { coreHp: 1500 }],
    ['standAndFightSturdyCore', { policy: 'stand', coreHp: 1500 }],
  ];
  for (const [name, o] of variantDefs) {
    for (const N of counts) {
      const p: Params = { ...base, darkAt: 60, monsters: N, ...o };
      const s = summarize(runMany(p, SEEDS), p.darkAt ?? p.maxSeconds);
      variants.push({ variant: name, monsters: N, ...s });
    }
  }
  const byDirection: Record<string, unknown>[] = [];
  for (const spawnDir of ['behind', 'side', 'ahead'] as const) {
    for (const N of counts) {
      const s = summarize(runMany({ ...base, darkAt: 60, spawnDir, monsters: N }, SEEDS), 60);
      byDirection.push({ spawnDir, monsters: N, ...s });
    }
  }
  save('e3', { question: 'run-and-hold gamble before the dark era', base, seeds: SEEDS, main, ratio, variants, byDirection });
}

// ---------------------------------------------------------------- e4
function e4(): void {
  const SEEDS = 300;
  const counts = [2, 4, 6, 8, 10, 12];
  const rows: Record<string, unknown>[] = [];
  for (const behavior of BEHAVIORS) {
    for (const N of counts) {
      const s = summarize(runMany({ ...REF, policy: 'stand', behavior, monsters: N }, SEEDS), REF.maxSeconds);
      rows.push({ behavior, monsters: N, ...s });
    }
  }
  save('e4', { question: 'four monster behaviours in an anchored fight', base: { ...REF, policy: 'stand' }, seeds: SEEDS, rows });
}

// ---------------------------------------------------------------- e5
function e5(): void {
  const SEEDS = 200;
  const counts = [2, 4, 6, 8, 10, 12];
  const rows: Record<string, unknown>[] = [];
  const defs: Array<[string, Partial<Params>, number]> = [
    ['stand · no entry', { policy: 'stand', breachEntry: false }, 600],
    ['stand · entry', { policy: 'stand', breachEntry: true }, 600],
    ['chase · no entry', { policy: 'run', startMoving: true, breachEntry: false, maxSeconds: 300 }, 300],
    ['chase · entry', { policy: 'run', startMoving: true, breachEntry: true, maxSeconds: 300 }, 300],
    ['chase · entry · anchor on breach', { policy: 'runThenAnchor', startMoving: true, breachEntry: true, maxSeconds: 300 }, 300],
    ['stand · entry · sturdy core', { policy: 'stand', breachEntry: true, coreHp: 1500 }, 600],
    ['chase · entry · anchor on breach · sturdy core', { policy: 'runThenAnchor', startMoving: true, breachEntry: true, coreHp: 1500, maxSeconds: 300 }, 300],
    ['gamble 60 s · no entry', { policy: 'run', breachEntry: false, darkAt: 60 }, 60],
    ['gamble 60 s · entry', { policy: 'run', breachEntry: true, darkAt: 60 }, 60],
  ];
  for (const [name, o, cap] of defs) {
    for (const N of counts) {
      const s = summarize(runMany({ ...REF, monsters: N, ...o }, SEEDS), cap);
      rows.push({ scenario: name, monsters: N, ...s });
    }
  }
  save('e5', { question: 'monsters entering a breach or not', base: REF, seeds: SEEDS, rows });
}

const ALL: Record<string, () => void> = { e1, e2, e3, e4, e5 };
const wanted = process.argv.slice(2);
for (const id of wanted.length ? wanted : Object.keys(ALL)) {
  const fn = ALL[id];
  if (!fn) throw new Error(`unknown experiment ${id}`);
  fn();
}
