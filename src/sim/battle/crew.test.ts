/** Drawing the first otters, and what a talent does to learning (docs/design/power-research-craft-skills.md, 11 and 12; DECISIONS 2026-12-22, addendum 4). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, crewNumbers, crewTables, FURS, JOBS, MARKINGS, OTTER_NAMES, PATCHES, SKILLS, type JobId, type Skill, type Span } from '../../config';
import { bindRng, configHash, hashWorld, loadWorld, Recorder, replay, saveWorld } from '../../core';
import { createGameSim } from '..';
import type { GameCommand } from '../types';
import { readBattle, type Battle } from './battle';
import { drawAgain, drawOtter, firstDraw, isNewcomer, tradeOf, type Newcomer } from './crew';
import { checkSkills } from './invariants.skills';
import { learn, marksFrom, mostLevel, startSkills, stepOf, toNext } from './skills';

const B = battleConfig.battle;
const S = B.skills;
const N = crewNumbers;
const T = N.talents;
const IDS = Object.keys(JOBS) as JobId[];
const sim = createGameSim(battleConfig);
const CREW = B.start.otters.length;

const MANY = 60_000;
const drawn = ((): Newcomer[] => {
  const rng = bindRng({}, 1, 'many');
  return Array.from({ length: MANY }, () => drawOtter(rng));
})();
/** Is the share of hits what it should be? Five standard errors: once in millions of true rules this fails, and the seed is fixed. */
function near(hits: number, of: number, share: number): void {
  expect(Math.abs(hits / of - share)).toBeLessThanOrEqual(5 * Math.sqrt((share * (1 - share)) / of));
}
const inside = (n: number, { from, to }: Span): boolean => n >= from && n <= to;
const count = (o: Newcomer, talent?: string): number => Object.values(o.talents).filter((x) => talent === undefined || x === talent).length;
const share = (odds: readonly number[], level: number): number => (odds[level] ?? 0) / odds.reduce((a, x) => a + x, 0);
/** How often a further talent comes at this level. */
const further = (level: number): number => (level < T.from ? 0 : Math.min(T.further.most, level ** 2 * T.further.perSquare));

describe('decided numbers of the draw', () => {
  it('are pinned here and nowhere else', () => {
    expect(JOBS).toEqual({
      builder: ['construction', 'crafting'],
      technician: ['crafting', 'research'],
      researcher: ['research', 'medicine'],
      doctor: ['medicine', 'shooting'],
      guard: ['shooting', 'cooking'],
      cook: ['cooking', 'farming'],
      farmer: ['farming', 'mining'],
      miner: ['mining', 'construction'],
      raw: null,
    });
    expect(N).toEqual({
      age: { from: 21, to: 48 },
      job: { main: { from: 4, to: 6 }, second: { from: 2, to: 4 }, rest: [0.45, 0.3, 0.15, 0.1] },
      raw: { one: { from: 1, to: 2 }, rest: [0.5, 0.35, 0.15] },
      talents: { usual: 'passion', best: 'genius', from: 2, genius: 0.08, further: { perSquare: 0.035, most: 0.85 }, raw: { both: 0.06, first: 0.3 } },
    });
  });

  it('each skill is the main one of one job and the second of one', () => {
    for (const at of [0, 1] as const) expect(IDS.flatMap((id) => JOBS[id]?.[at] ?? []).sort()).toEqual([...SKILLS].sort());
  });
});

describe('an otter that is drawn', () => {
  it('has a job, every one as likely as the others, and an age', () => {
    for (const id of IDS) near(drawn.filter((o) => o.job === id).length, MANY, 1 / IDS.length);
    const { from, to } = N.age;
    for (let age = from; age <= to; age++) near(drawn.filter((o) => o.age === age).length, MANY, 1 / (to - from + 1));
    expect(drawn.every((o) => inside(o.age, N.age))).toBe(true);
  });

  it('has the levels of its job', () => {
    for (const id of IDS) {
      const trade = JOBS[id];
      if (!trade) continue;
      const of = drawn.filter((o) => o.job === id);
      for (const [skill, span] of [[trade[0], N.job.main], [trade[1], N.job.second]] as const) {
        for (let level = span.from; level <= span.to; level++) near(of.filter((o) => o.levels[skill] === level).length, of.length, 1 / (span.to - span.from + 1));
        expect(of.every((o) => inside(o.levels[skill], span))).toBe(true);
      }
      const rest = of.flatMap((o) => SKILLS.filter((s) => s !== trade[0] && s !== trade[1]).map((s) => o.levels[s]));
      N.job.rest.forEach((_, level) => near(rest.filter((n) => n === level).length, rest.length, share(N.job.rest, level)));
      expect(Math.max(...rest)).toBeLessThan(N.job.rest.length);
    }
  });

  it('as a raw talent knows little: one skill a little, the others by the lot', () => {
    const raw = drawn.filter((o) => o.job === 'raw');
    const all = raw.flatMap((o) => SKILLS.map((s) => o.levels[s]));
    const width = N.raw.one.to - N.raw.one.from + 1;
    for (let level = 0; level < N.raw.rest.length; level++) {
      const one = inside(level, N.raw.one) ? 1 / width : 0;
      near(all.filter((n) => n === level).length, all.length, (one + (SKILLS.length - 1) * share(N.raw.rest, level)) / SKILLS.length);
    }
    expect(raw.every((o) => SKILLS.some((s) => inside(o.levels[s], N.raw.one)))).toBe(true);
  });

  it('has one certain talent in an ordinary job, among its best skills, now and then a genius', () => {
    const jobs = drawn.filter((o) => o.job !== 'raw');
    near(jobs.filter((o) => count(o, T.best) > 0).length, jobs.length, T.genius);
    for (const o of jobs) {
      const gifted = SKILLS.filter((s) => o.talents[s]);
      expect([gifted.length > 0, count(o, T.best) <= 1, gifted.every((s) => o.levels[s] >= T.from)]).toEqual([true, true, true]);
    }
  });

  it('may have further passions, the likelier the higher the level', () => {
    // A skill of the lowest of three or more levels never has the certain one: what it has is a further one.
    for (let level = T.from; level < N.job.rest.length; level++) {
      const tries = drawn.filter((o) => o.job !== 'raw').flatMap((o) => SKILLS.filter((s) => o.levels[s] === level && SKILLS.filter((x) => o.levels[x] > level).length >= 2).map((s) => o.talents[s] !== undefined));
      near(tries.filter(Boolean).length, tries.length, further(level));
    }
    expect(further(99)).toBe(T.further.most);
  });

  it('has two talents as a raw talent, one or both of them a genius at times', () => {
    const raw = drawn.filter((o) => o.job === 'raw');
    expect(Math.min(...raw.map((o) => count(o)))).toBe(2);
    for (const [n, odds] of [[0, 1 - T.raw.both - T.raw.first], [1, T.raw.first], [2, T.raw.both]] as const) near(raw.filter((o) => count(o, T.best) === n).length, raw.length, odds);
    // Genius lies in what it knows best of its two.
    expect(raw.some((o) => SKILLS.some((s) => o.talents[s] && o.levels[s] === 0))).toBe(true);
  });

  it('is one the game takes', () => {
    expect(drawn.every((o) => isNewcomer(S, o))).toBe(true);
  });
});

describe('the table with the otters', () => {
  it('shows the same otters for the same seed and the same presses, and others for another seed', () => {
    const play = (seed: number): Newcomer[][] => {
      const draw = firstDraw(seed, CREW);
      const seen = [draw.crew];
      for (const locked of [[], [true], [true, false, true], []]) {
        drawAgain(draw, locked);
        seen.push(draw.crew);
      }
      return seen;
    };
    expect(play(5)).toEqual(play(5));
    expect(play(5)).not.toEqual(play(6));
    expect(play(5)[0]).toHaveLength(CREW);
  });

  it('draws only those anew that are not locked, whichever and however many are', () => {
    const draw = firstDraw(9, CREW);
    for (let locks = 0; locks < 2 ** CREW; locks++) {
      const locked = Array.from({ length: CREW }, (_, i) => (locks & (1 << i)) !== 0);
      const before = draw.crew;
      drawAgain(draw, locked);
      expect(draw.crew.map((o, i) => o === before[i])).toEqual(locked);
    }
  });
});

describe('name and coat', () => {
  /** Tables as somebody leaves them who presses the button now and then, with locks. */
  const tables = ((): Newcomer[][] => {
    const seen: Newcomer[][] = [];
    for (let seed = 1; seed <= 3000; seed++) {
      const draw = firstDraw(seed, CREW);
      seen.push(draw.crew);
      for (const locked of [[], [seed % 2 === 0, seed % 3 === 0, seed % 5 === 0]]) {
        const before = draw.crew;
        drawAgain(draw, locked);
        // Whoever comes has none of the names that were just read.
        draw.crew.forEach((o, i) => locked[i] || expect(before.map((x) => x.name)).not.toContain(o.name));
        seen.push(draw.crew);
      }
    }
    return seen;
  })();

  it('are never alike on one table: three names, three shades of fur', () => {
    for (const crew of tables) {
      expect(new Set(crew.map((o) => o.name)).size).toBe(CREW);
      expect(new Set(crew.map((o) => FURS[o.coat!.fur])).size).toBe(CREW);
    }
  });

  it('are all drawn, every one as likely as the others', () => {
    const first = tables.filter((_, i) => i % 3 === 0).map((crew) => crew[0]!);
    for (const id of OTTER_NAMES) near(first.filter((o) => o.name === `otter.name.${id}`).length, first.length, 1 / OTTER_NAMES.length);
    for (const [key, all] of [['fur', Object.keys(FURS)], ['patch', PATCHES], ['mark', MARKINGS]] as const) for (const id of all) near(first.filter((o) => o.coat![key] === id).length, first.length, 1 / all.length);
  });

  it('do not change what the otters can do', () => {
    // The draw of skills by itself, press for press.
    for (let seed = 1; seed <= 200; seed++) {
      const [draw, states] = [firstDraw(seed, CREW), {}];
      const rng = bindRng(states, seed, 'crew.start');
      let bare = Array.from({ length: CREW }, () => drawOtter(rng));
      for (const locked of [[false, true, false], []]) {
        expect(draw.crew.map(({ name: _, coat: __, ...skills }) => skills)).toEqual(bare);
        drawAgain(draw, locked);
        bare = bare.map((o, i) => (locked[i] ? o : drawOtter(rng)));
      }
    }
  });
});

describe('the chosen otters', () => {
  const crew = firstDraw(11, CREW).crew;
  const choose: GameCommand = { type: 'crew.choose', crew };

  it('are in the run from the first moment, with the marks of their trades, and nothing else has changed', () => {
    const [world, plain] = [sim.createWorld(4), sim.createWorld(4)];
    expect(sim.order(world, [choose]).rejected).toEqual([]);
    const otters = world.state.battle!.otters;
    otters.forEach((o, i) => {
      const one = crew[i]!;
      expect([o.trade, o.age, o.talents, o.name, o.coat]).toEqual([one.job, one.age, one.talents, one.name, one.coat]);
      expect(SKILLS.map((s) => o.skills[s])).toEqual(SKILLS.map((s) => ({ level: one.levels[s], xp: 0 })));
      expect(o.marks).toEqual(marksFrom(B, o.skills, tradeOf(one)));
    });
    for (const o of otters) {
      delete o.trade;
      delete o.age;
      delete o.talents;
      delete o.coat;
    }
    plain.state.battle!.otters.forEach((o, i) => Object.assign(otters[i]!, { skills: o.skills, marks: o.marks, name: o.name }));
    expect(hashWorld(world)).toBe(hashWorld(plain));
  });

  it('without name and coat take those of the fixed ones', () => {
    const world = sim.createWorld(4);
    expect(sim.order(world, [{ type: 'crew.choose', crew: crew.map(({ name: _, coat: __, ...o }) => o) }]).rejected).toEqual([]);
    expect(world.state.battle!.otters.map((o) => [o.name, 'coat' in o])).toEqual(B.start.otters.map((o) => [o.name, false]));
  });

  it('start with the first mark for their main skill and the second for the other, even when a third is as high', () => {
    const levels = Object.fromEntries(SKILLS.map((s) => [s, 3])) as Record<Skill, number>;
    const skills = startSkills(B, 0);
    for (const s of SKILLS) skills[s].level = levels[s];
    for (const id of IDS) {
      const marks = marksFrom(B, skills, tradeOf({ job: id, levels }));
      const [main, second] = tradeOf({ job: id, levels });
      const column = (skill: Skill) => COLUMNS.find((c) => S.columns[c] === skill) ?? S.marks.instead.column;
      expect([id, marks[column(main)]]).toEqual([id, main === 'shooting' ? S.marks.instead.mark : S.marks.main]);
      if (second !== 'shooting' && main !== 'shooting') expect([id, marks[column(second)]]).toEqual([id, S.marks.second]);
      expect(Object.values(marks)).not.toContain('never');
    }
  });

  it('are the same in a replay and after a save', () => {
    const world = sim.createWorld(4);
    const recorder = new Recorder(sim, world);
    recorder.order([choose]);
    for (let i = 0; i < 300; i++) recorder.step([]);
    expect(hashWorld(replay(sim, recorder.log))).toBe(hashWorld(world));
    const loaded = loadWorld(saveWorld(world), battleConfig.version);
    for (let i = 0; i < 300; i++) for (const w of [world, loaded]) sim.step(w, []);
    expect(hashWorld(loaded)).toBe(hashWorld(world));
    expect(checkSkills(world, battleConfig)).toEqual([]);
  });

  it('are chosen once, before time passes', () => {
    const world = sim.createWorld(4);
    expect(sim.order(world, [choose, choose]).rejected.map((r) => r.reason)).toEqual(['begun']);
    const late = sim.createWorld(4);
    sim.step(late, []);
    expect(sim.step(late, [choose]).rejected.map((r) => r.reason)).toEqual(['begun']);
  });

  it('must be otters that can be', () => {
    const one = crew[0]!;
    const most = S.talents[S.talent]!.most;
    const broken: unknown[] = [
      crew.slice(1), [...crew, one],
      ...[{ job: 'king' }, { job: 'toString' }, { age: 1.5 }, { age: -1 }, { levels: {} }, { levels: { ...one.levels, mining: most + 1 }, talents: {} }, { levels: { ...one.levels, mining: 1.5 } }, { talents: { mining: 'none at all' } }, { talents: { mining: 3 } }, { talents: { singing: 'genius' } }, { talents: [] }, { name: 'otter.name.0' }, { name: 'otter.name.nobody' }, { name: 3 }, { name: crew[1]!.name }, { coat: { ...one.coat, fur: 'green' } }, { coat: { ...one.coat, fur: 'toString' } }, { coat: { ...one.coat, patch: 'none' } }, { coat: { ...one.coat, mark: 'hat' } }, { coat: 'sand' }].map((x) => [{ ...one, ...x }, ...crew.slice(1)]),
    ];
    for (const bad of broken) {
      const world = sim.createWorld(4);
      expect([bad, sim.order(world, [{ type: 'crew.choose', crew: bad } as GameCommand]).rejected.map((r) => r.reason)]).toEqual([bad, ['badPayload']]);
      expect(hashWorld(world)).toBe(hashWorld(sim.createWorld(4)));
    }
  });
});

/** The fourth otter is drawn in the run, so a run and its record hang on these tables. */
describe('what a draw goes by', () => {
  it('is part of the config, its order as well, and a record of another draw is refused', () => {
    expect(battleConfig.crew).toEqual({
      numbers: crewNumbers, skills: SKILLS, jobs: Object.entries(JOBS), names: OTTER_NAMES, furs: Object.entries(FURS), patches: PATCHES, markings: MARKINGS,
    });
    const recorder = new Recorder(sim, sim.createWorld(4));
    recorder.step([]);
    const { log } = recorder;
    for (const [table, value] of Object.entries(crewTables)) {
      const crew = { ...crewTables, [table]: Array.isArray(value) ? [...value].reverse() : { ...N, age: { ...N.age, to: N.age.to + 1 } } };
      const other = { ...battleConfig, crew } as typeof battleConfig;
      expect([table, configHash(other) === configHash(battleConfig)]).toEqual([table, false]);
      expect(() => replay(createGameSim(other), log)).toThrow();
    }
  });
});

describe('a talent', () => {
  it('makes an otter learn faster and come further, only in its own skill', () => {
    for (const [id, def] of Object.entries(S.talents)) {
      const world = sim.createWorld(4);
      const levels = Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>;
      const one: Newcomer = { job: 'raw', age: N.age.from, levels, talents: { mining: id } };
      expect(sim.order(world, [{ type: 'crew.choose', crew: Array.from({ length: CREW }, () => one) }]).rejected).toEqual([]);
      const g = readBattle(sim, world) as Battle;
      const o = g.b.otters[0]!;
      const [first] = S.steps as [number];
      const points = Math.floor(first / 2 / def.pace);
      learn(g, o, 'mining', points);
      learn(g, o, 'cooking', points);
      expect(o.skills.mining.xp).toBe(def.pace * points * stepOf(g, 0) / first);
      expect(o.skills.cooking.xp).toBe(S.talents[S.talent]!.pace * points * stepOf(g, 0) / first);
      expect(toNext(g, o, 'mining')).toBeCloseTo((def.pace * points) / first, 9);
      learn(g, o, 'mining', 1e6);
      learn(g, o, 'cooking', 1e6);
      expect([o.skills.mining.level, o.skills.cooking.level]).toEqual([def.most, S.talents[S.talent]!.most]);
      expect([mostLevel(g, id), toNext(g, o, 'mining')]).toEqual([def.most, 0]);
      expect(checkSkills(world, battleConfig)).toEqual([]);
    }
  });
});
