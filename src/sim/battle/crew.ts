/**
 * The first otters: how they are drawn on the screen before a new game, and how the chosen ones enter the run
 * (docs/design/power-research-craft-skills.md, 11 and 12).
 */
import { crewNumbers, JOBS, SKILLS, type CrewNumbers, type JobId, type Skill, type SkillsConfig, type Span } from '../../config';
import { bindRng, type Rng } from '../../core/rng';
import type { Battle } from './battle';
import { marksFrom } from './skills';

/** An otter as it comes: all there is to know about it. */
export interface Newcomer {
  job: JobId;
  age: number;
  levels: Record<Skill, number>;
  /** Only skills with a talent. */
  talents: Partial<Record<Skill, string>>;
}

/** Drawing otters changes neither the ground nor the raids. */
const STREAM = 'crew.start';

/** The table: `states` = where the stream stands, `crew` = the otters shown now. */
export interface Draw {
  seed: number;
  states: Record<string, number>;
  crew: Newcomer[];
}

export function firstDraw(seed: number, count: number, numbers: CrewNumbers = crewNumbers): Draw {
  const draw: Draw = { seed, states: {}, crew: [] };
  const rng = bindRng(draw.states, seed, STREAM);
  for (let i = 0; i < count; i++) draw.crew.push(drawOtter(rng, numbers));
  return draw;
}

/** Others in the place of those that are not locked. */
export function drawAgain(draw: Draw, locked: readonly boolean[], numbers: CrewNumbers = crewNumbers): void {
  const rng = bindRng(draw.states, draw.seed, STREAM);
  draw.crew = draw.crew.map((o, i) => (locked[i] ? o : drawOtter(rng, numbers)));
}

/** Always in this order: job, age, levels, talents, further talents. */
export function drawOtter(rng: Rng, numbers: CrewNumbers = crewNumbers): Newcomer {
  const { job: ordinary, raw, talents: rules } = numbers;
  const job = rng.pick(Object.keys(JOBS) as JobId[]);
  const span = ({ from, to }: Span): number => rng.int(from, to);
  const age = span(numbers.age);
  const levelOf = (odds: readonly number[]): number => rng.weighted<number>(odds.map((_, level) => level), (level) => odds[level] ?? 0);
  const trade = JOBS[job];
  const main = trade?.[0] ?? rng.pick(SKILLS);
  const levels = Object.fromEntries(
    SKILLS.map((s) => [s, trade ? (s === main ? span(ordinary.main) : s === trade[1] ? span(ordinary.second) : levelOf(ordinary.rest)) : s === main ? span(raw.one) : levelOf(raw.rest)]),
  ) as Record<Skill, number>;

  /** From the highest level down; lots decide between equals. */
  const ranked = (skills: readonly Skill[]): Skill[] => rng.shuffled(skills).sort((p, q) => levels[q] - levels[p]);
  const talents: Newcomer['talents'] = {};
  if (trade) {
    const gifted = rng.weighted(ranked(SKILLS.filter((s) => levels[s] >= rules.from)).slice(0, 2), (s) => levels[s] ** 2);
    talents[gifted] = rng.chance(rules.genius) ? rules.best : rules.usual;
  } else {
    const [other] = ranked(SKILLS.filter((s) => s !== main)) as [Skill];
    const lot = rng.next();
    talents[main] = lot < rules.raw.both + rules.raw.first ? rules.best : rules.usual;
    talents[other] = lot < rules.raw.both ? rules.best : rules.usual;
  }
  for (const s of SKILLS) {
    if (talents[s] === undefined && levels[s] >= rules.from && rng.chance(Math.min(rules.further.most, levels[s] ** 2 * rules.further.perSquare))) talents[s] = rules.usual;
  }
  return { job, age, levels, talents };
}

/** The two skills whose columns an otter starts with. A raw talent has no trade: its two highest count. */
export function tradeOf({ job, levels }: Pick<Newcomer, 'job' | 'levels'>): readonly [Skill, Skill] {
  // The sort keeps the order of the list between equals.
  return JOBS[job] ?? ([...SKILLS].sort((p, q) => levels[q] - levels[p]).slice(0, 2) as [Skill, Skill]);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Can an otter be like this? Asked of commands, which may hold anything. */
export function isNewcomer({ talent, talents: known }: SkillsConfig, v: unknown): v is Newcomer {
  if (!isRecord(v) || typeof v.job !== 'string' || !Object.hasOwn(JOBS, v.job) || !isWhole(v.age) || !isRecord(v.levels) || !isRecord(v.talents)) return false;
  const { levels, talents } = v;
  if (!Object.keys(talents).every((s) => (SKILLS as readonly string[]).includes(s))) return false;
  return SKILLS.every((s) => {
    const has = talents[s] ?? talent;
    return typeof has === 'string' && Object.hasOwn(known, has) && isWhole(levels[s]) && levels[s] <= (known[has]?.most ?? 0);
  });
}

/** The chosen otters take the places of the fixed ones, one for one; name and place on the deck stay. */
export function enter(g: Battle, crew: readonly Newcomer[]): void {
  g.b.otters.forEach((o, i) => {
    const { job, age, levels, talents } = crew[i] as Newcomer;
    o.trade = job;
    o.age = age;
    o.talents = Object.fromEntries(SKILLS.flatMap((s) => (talents[s] === undefined ? [] : [[s, talents[s]]])));
    o.skills = Object.fromEntries(SKILLS.map((s) => [s, { level: levels[s], xp: 0 }])) as typeof o.skills;
    o.marks = marksFrom(g.cfg, o.skills, tradeOf({ job, levels }));
  });
}
