/**
 * The first otters: how they are drawn on the screen before a new game, and how the chosen ones enter the run
 * (docs/design/power-research-craft-skills.md, 11 and 12).
 */
import { crewNumbers, FURS, JOBS, MARKINGS, OTTER_NAMES, PATCHES, SKILLS, type BattleConfig, type CrewNumbers, type FurId, type JobId, type MarkingId, type PatchId, type RescueConfig, type Skill, type SkillsConfig, type Span } from '../../config';
import { bindRng, type Rng } from '../../core/rng';
import type { Battle } from './battle';
import { marksFrom } from './skills';
import type { Otter } from './types';

/** An otter as it comes: all there is to know about it. */
export interface Newcomer {
  job: JobId;
  age: number;
  levels: Record<Skill, number>;
  /** Only skills with a talent. */
  talents: Partial<Record<Skill, string>>;
  /** String key, and what it looks like. Absent = those of the otter whose place it takes. */
  name?: string;
  coat?: Coat;
}

/** Its fur, how far the light patch reaches, and its one small mark. */
export interface Coat {
  fur: FurId;
  patch: PatchId;
  mark: MarkingId;
}

/** Drawing otters changes neither the ground nor the raids. */
const STREAM = 'crew.start';
/** Nor do their names and looks change what they can do. */
const LOOKS = 'crew.looks';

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
  dress(draw, []);
  return draw;
}

/** Name and coat for those that are not locked: no name that lies on the table already, and no shade of fur twice. */
function dress(draw: Draw, locked: readonly boolean[], shown: readonly Newcomer[] = []): void {
  const rng = bindRng(draw.states, draw.seed, LOOKS);
  const names = new Set(shown.map((o) => o.name));
  const shades = new Set<string>();
  draw.crew.forEach((o, i) => locked[i] && o.coat && shades.add(FURS[o.coat.fur]));
  draw.crew = draw.crew.map((o, i) => {
    if (locked[i]) return o;
    const worn = look(rng, names, shades);
    names.add(worn.name);
    shades.add(FURS[worn.coat.fur]);
    return { ...o, ...worn };
  });
}

/** A name and a coat, other than these names and, as long as there is one, of another shade than these. */
function look(rng: Rng, names: ReadonlySet<string | undefined>, shades: ReadonlySet<string>): { name: string; coat: Coat } {
  const furs = Object.keys(FURS) as FurId[];
  const free = furs.filter((f) => !shades.has(FURS[f]));
  const name = nameKey(rng.pick(OTTER_NAMES.filter((id) => !names.has(nameKey(id)))));
  return { name, coat: { fur: rng.pick(free.length > 0 ? free : furs), patch: rng.pick(PATCHES), mark: rng.pick(MARKINGS) } };
}

const nameKey = (id: string): string => `otter.name.${id}`;

/** Others in the place of those that are not locked. */
export function drawAgain(draw: Draw, locked: readonly boolean[], numbers: CrewNumbers = crewNumbers): void {
  const rng = bindRng(draw.states, draw.seed, STREAM);
  const shown = draw.crew;
  draw.crew = shown.map((o, i) => (locked[i] ? o : drawOtter(rng, numbers)));
  dress(draw, locked, shown);
}

/** What it can do, always in this order: job (unless it is given), age, levels, talents, further talents. Name and coat come after it (`dress`). */
export function drawOtter(rng: Rng, numbers: CrewNumbers = crewNumbers, given?: JobId): Newcomer {
  const { job: ordinary, raw, talents: rules } = numbers;
  const job = given ?? rng.pick(Object.keys(JOBS) as JobId[]);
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

const isCoat = (v: unknown): v is Coat =>
  isRecord(v) && typeof v.fur === 'string' && Object.hasOwn(FURS, v.fur) && (PATCHES as readonly unknown[]).includes(v.patch) && (MARKINGS as readonly unknown[]).includes(v.mark);

/** Can these come together? No two of them have one name. */
export function isCrew(skills: SkillsConfig, v: unknown, count: number): v is Newcomer[] {
  if (!Array.isArray(v) || v.length !== count || !v.every((o) => isNewcomer(skills, o))) return false;
  const names = (v as Newcomer[]).flatMap((o) => o.name ?? []);
  return new Set(names).size === names.length;
}

/** Can an otter be like this? Asked of commands, which may hold anything. */
export function isNewcomer({ talent, talents: known }: SkillsConfig, v: unknown): v is Newcomer {
  if (!isRecord(v) || typeof v.job !== 'string' || !Object.hasOwn(JOBS, v.job) || !isWhole(v.age) || !isRecord(v.levels) || !isRecord(v.talents)) return false;
  const { levels, talents, name, coat } = v;
  if (name !== undefined && !OTTER_NAMES.some((id) => name === nameKey(id))) return false;
  if (coat !== undefined && !isCoat(coat)) return false;
  if (!Object.keys(talents).every((s) => (SKILLS as readonly string[]).includes(s))) return false;
  return SKILLS.every((s) => {
    const has = talents[s] ?? talent;
    return typeof has === 'string' && Object.hasOwn(known, has) && isWhole(levels[s]) && levels[s] <= (known[has]?.most ?? 0);
  });
}

/** The chosen otters take the places of the fixed ones on the deck, one for one. */
export function enter(g: Battle, crew: readonly Newcomer[]): void {
  g.b.otters.forEach((o, i) => become(g.cfg, o, crew[i] as Newcomer));
}

/** The otter is from now on as this one was drawn. */
export function become(cfg: BattleConfig, o: Otter, { job, age, levels, talents, name, coat }: Newcomer, trade = tradeOf({ job, levels })): void {
  if (name) o.name = name;
  if (coat) o.coat = { fur: coat.fur, patch: coat.patch, mark: coat.mark };
  o.trade = job;
  o.age = age;
  o.talents = Object.fromEntries(SKILLS.flatMap((s) => (talents[s] === undefined ? [] : [[s, talents[s]]])));
  o.skills = Object.fromEntries(SKILLS.map((s) => [s, { level: levels[s], xp: 0 }])) as typeof o.skills;
  o.marks = marksFrom(cfg, o.skills, trade);
}

/** The otter that calls for help. */
export interface Rescued extends Newcomer {
  name: string;
  coat: Coat;
  /** What it was called for, the most important first. The last is only as good as it was drawn when the first has the better talent. */
  gifts: readonly [Skill, Skill, Skill];
  /** The two of them whose columns it starts with. */
  trade: readonly [Skill, Skill];
}

/**
 * The fourth otter fills the gaps of the crew (src/config/rescue.ts): which three skills, how good it is at them, and no
 * talent besides. The rest is drawn as at the start, for the job of its first work. No name and no shade of fur that one
 * of them has, as long as there is another. Only for this one: whoever comes after it is drawn like any otter (`drawOtter`).
 */
export function drawRescued(rng: Rng, looks: Rng, crew: readonly Pick<Otter, 'name' | 'skills' | 'talents' | 'coat'>[], cfg: RescueConfig['otter'], numbers: CrewNumbers = crewNumbers): Rescued {
  const { usual, best } = numbers.talents;
  const gifts = giftsFor(crew, cfg, numbers);
  // Shooting has no column on the work table.
  const trade = gifts.filter((s) => s !== 'shooting').slice(0, 2) as [Skill, Skill];
  const drawn = drawOtter(rng, numbers, (Object.keys(JOBS) as JobId[]).find((id) => JOBS[id]?.[0] === trade[0]));
  const genius = rng.chance(cfg.genius);
  const [first, second, third] = gifts;
  const levels = { ...drawn.levels, [first]: cfg.levels[0], [second]: cfg.levels[1], ...(genius ? {} : { [third]: cfg.levels[2] }) };
  const talents: Newcomer['talents'] = genius ? { [first]: best, [second]: usual } : { [first]: usual, [second]: usual, [third]: usual };
  const names = new Set(crew.map((o) => o.name));
  const shades = new Set(crew.flatMap((o) => (o.coat ? [FURS[o.coat.fur] as string] : [])));
  const { name, coat } = look(looks, names, shades);
  return { ...drawn, levels, talents, name, coat, gifts, trade };
}

function giftsFor(crew: readonly Pick<Otter, 'skills' | 'talents'>[], cfg: RescueConfig['otter'], { talents: { usual, best } }: CrewNumbers): [Skill, Skill, Skill] {
  const gifted = (s: Skill): boolean => crew.some(({ talents }) => talents?.[s] === usual || talents?.[s] === best);
  const levelsOf = (s: Skill): number[] => crew.map((o) => o.skills[s].level);
  // The sort keeps the order of the list between equals.
  const by = (skills: readonly Skill[], of: (s: Skill) => number): Skill[] => [...skills].sort((p, q) => of(p) - of(q));
  const missing = (skills: readonly Skill[]): Skill[] => by(skills.filter((s) => !gifted(s)), (s) => Math.max(...levelsOf(s)));
  const helps = by(cfg.helps, (s) => levelsOf(s).reduce((a, level) => a + level, 0));
  return [...new Set([...missing(cfg.gaps), ...missing(cfg.lesser), ...helps])].slice(0, 3) as [Skill, Skill, Skill];
}

/** A new otter that stands here and has done nothing yet. */
export function newOtter(cfg: BattleConfig, id: number, name: string, { x, y }: { x: number; y: number }, skills: Otter['skills']): Otter {
  return {
    id,
    name,
    hp: cfg.otter.hp,
    bleeding: 0,
    injury: '',
    stopping: 0,
    down: false,
    outfit: 'work',
    swapping: 0,
    nursed: 0,
    order: -1,
    post: -1,
    job: -1,
    device: -1,
    dig: null,
    plot: -1,
    since: -1,
    stint: 0,
    haul: null,
    carry: null,
    meal: null,
    care: null,
    idle: null,
    asleep: false,
    bed: -1,
    forced: false,
    sleepCut: false,
    lookAt: 0,
    hunger: 100,
    rest: 100,
    mood: cfg.day.mood.start,
    malnutrition: 0,
    exhaustion: 0,
    wornOut: false,
    memories: [],
    leisure: 0,
    errand: null,
    lastMeal: -1,
    shift: 'day',
    diet: 'normal',
    activity: 'normal',
    marks: marksFrom(cfg, skills),
    told: [],
    armed: false,
    reload: 0,
    charge: '',
    refill: -1,
    fires: -1,
    sentAt: -1,
    skills,
    misses: 0,
    x,
    y,
    toX: x,
    toY: y,
    cost: 0,
    progress: 0,
  };
}
