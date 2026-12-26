/**
 * Skills: how much faster or slower an otter works by its level, what it learns from what it does, how well it shoots, and
 * the marks it starts with (docs/design/power-research-craft-skills.md, 10; docs/design/raids-screen.md, 3.1 to 3.3).
 */
import { COLUMNS, SKILLS, type BattleConfig, type Column, type Mark, type Skill } from '../../config';
import type { Battle, Board } from './battle';
import { hourTicks } from './calendar';
import type { Otter } from './types';

/** Skill and level of a new otter, by its place in the list. */
export function startSkills(cfg: BattleConfig, index: number): Otter['skills'] {
  const { crew, rest } = cfg.skills;
  return Object.fromEntries(SKILLS.map((s) => [s, { level: crew[index]?.[s] ?? rest, xp: 0 }])) as Otter['skills'];
}

/** The marks that go with these skills; `trade` = its main and second skill, else its two best. Only a new otter gets them: afterwards the table is the player's. */
export function marksFrom(cfg: BattleConfig, skills: Otter['skills'], trade?: readonly [Skill, Skill]): Record<Column, Mark> {
  const { columns, marks } = cfg.skills;
  const out = Object.fromEntries(COLUMNS.map((c) => [c, marks.fixed[c] ?? marks.rest])) as Record<Column, Mark>;
  // The sort keeps the order of the list between equals.
  const best = trade ?? [...SKILLS].sort((p, q) => skills[q].level - skills[p].level).slice(0, 2);
  // The best one last: its mark stands.
  for (const [skill, mark] of [[best[1], marks.second], [best[0], marks.main]] as const) {
    const column = COLUMNS.find((c) => columns[c] === skill);
    if (column) out[column] = mark;
    else if (out[marks.instead.column] === marks.rest) out[marks.instead.column] = marks.instead.mark;
  }
  return out;
}

/** The speed of an otter's level in a skill; work without a skill goes at the speed of the tables. */
export function skillSpeed(g: Board, o: Otter, skill: Skill | ''): number {
  return skill === '' ? 1 : (g.cfg.skills.speed[o.skills[skill].level] ?? 1);
}

/** Experience is counted in points times the ticks of a game hour, so that it stays a whole number. */
function unit(g: Board): number {
  return hourTicks(g.config);
}

/** How gifted an otter is for a skill. */
export function talentOf(g: Board, o: Otter, skill: Skill): string {
  return o.talents?.[skill] ?? g.cfg.skills.talent;
}

/** What the next level takes, in the same count; at the highest level of this talent what the last one took. */
export function stepOf(g: Board, level: number, talent = g.cfg.skills.talent): number {
  return (g.cfg.skills.steps[Math.min(level, mostLevel(g, talent) - 1)] ?? 0) * unit(g);
}

/** How far it is to the next level, 0-1. At the highest level there is none to come. */
export function toNext(g: Board, o: Otter, skill: Skill): number {
  const { level, xp } = o.skills[skill];
  const talent = talentOf(g, o, skill);
  return level >= mostLevel(g, talent) ? 0 : xp / stepOf(g, level, talent);
}

/** The highest level there is with this talent. */
export function mostLevel(g: Board, talent = g.cfg.skills.talent): number {
  return g.cfg.skills.talents[talent]?.most ?? 0;
}

function gain(g: Battle, o: Otter, skill: Skill, amount: number): void {
  const talent = talentOf(g, o, skill);
  const at = o.skills[skill];
  const most = mostLevel(g, talent);
  at.xp += Math.round(amount * (g.cfg.skills.talents[talent]?.pace ?? 1));
  while (at.level < most && at.xp >= stepOf(g, at.level, talent)) {
    at.xp -= stepOf(g, at.level, talent);
    at.level++;
  }
  if (at.level >= most) at.xp = Math.min(at.xp, stepOf(g, at.level, talent));
}

/** Experience in points, for something that is done at once. */
export function learn(g: Battle, o: Otter, skill: Skill | '', points: number): void {
  if (skill !== '') gain(g, o, skill, points * unit(g));
}

/** One tick in which its work moved on. */
export function practise(g: Battle, o: Otter, skill: Skill | ''): void {
  if (skill !== '') gain(g, o, skill, g.cfg.skills.perHour);
}

/** What its skill adds to the hit chance of a gun it carries. */
export function hitBonus(g: Board, o: Otter): number {
  const { zero, perLevel } = g.cfg.skills.shooting;
  return (o.skills.shooting.level - zero) * perLevel;
}

/** How much faster than its record a gun fires in the hands of this otter: 1 = just as fast. */
export function shotRate(g: Board, o: Otter): number {
  const { fastFrom, faster } = g.cfg.skills.shooting;
  return 1 + faster * Math.max(0, o.skills.shooting.level - fastFrom);
}

const HALVINGS = 64;
/** What is left of all runs when the rest of them no longer counts. */
const TRIFLE = 1e-15;

/** Shots a hit takes on average when the chance starts at `c` and grows by it with every miss. */
function shotsFor(c: number): number {
  let still = 1;
  let shots = 0;
  for (let n = 1; still > TRIFLE; n++) {
    shots += still;
    still *= 1 - Math.min(1, c * n);
  }
  return shots;
}

/**
 * Chance of the next shot after so many misses in a row. It grows with every miss, so that no long run of them happens,
 * and in the long run exactly `hit` of all shots hit (docs/design/raids-screen.md, 3.3).
 */
export function evenChance(hit: number, misses: number): number {
  if (hit <= 0 || hit >= 1) return hit <= 0 ? 0 : 1;
  let low = 0;
  let high = hit;
  for (let i = 0; i < HALVINGS; i++) {
    const mid = (low + high) / 2;
    if (mid === low || mid === high) break;
    if (shotsFor(mid) * hit > 1) low = mid;
    else high = mid;
  }
  return Math.min(1, high * (misses + 1));
}
