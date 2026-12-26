/**
 * How well an otter does its work, in words and numbers as the director wants it (2026-12-25, after RimWorld). In the table of work the
 * border of a cell says how good the otter is; the window of an otter lists all its skills. The list knows nothing of the
 * game's state, so that a card of an otter that is still to be chosen can show it as well.
 */
import { SKILLS, type BattleConfig, type Mark, type Skill } from '../config';
import type { Board } from '../sim/battle/battle';
import { hitBonus, shotRate, mostLevel, talentOf, toNext } from '../sim/battle/skills';
import type { Otter } from '../sim/battle/types';
import { escape } from './bits';
import { t } from './i18n';
import { flat } from './looks';

/** What people think of first for each skill: one bold thing. */
const SIGNS: Record<Skill, string> = {
  shooting: flat(['#8b98a4', 'M0 5h11l1-2h2v2h4v3h-6l-1 3H8l-1 6H3l1-6-4 1z'], ['#dfe6ec', 'M0 5h18v1.500H0z'], ['#4b545d', 'M4 11h4l-1 6H3z']),
  construction: flat(['#a0763c', 'M8 7h3v10H8z'], ['#8b98a4', 'M3 2h11l3 3-1 3-3-2H3z'], ['#dfe6ec', 'M3 2h11l1.500 1.500H3z']),
  crafting: flat(['#8b98a4', 'M12 1l-1 4 2 2 4-1c0 4-3 6-6 5l-6 6-3-3 6-6c-1-3 1-6 4-7z'], ['#dfe6ec', 'M8 8l1 0-6 6-1 0z']),
  farming: flat(['#4e8f43', 'M8 9h2v8H8z'], ['#6cc05a', 'M9 10C9 5 12 3 17 3c0 5-3 7-8 7z'], ['#94dc7d', 'M9 12C9 8 6 6 1 6c0 4 3 6 8 6z']),
  cooking: flat(['#4b545d', 'M1 7h12c0 5-2 8-6 8S1 12 1 7z'], ['#a0763c', 'M12 7h6v2.500h-6z'], ['#c9d3dc', 'M1 6h12v2H1z']),
  medicine: flat(['#e8edf0', 'M6 1h6v5h5v6h-5v5H6v-5H1V6h5z'], ['#e0574a', 'M7.500 4h3v3.500H14v3h-3.500V14h-3v-3.500H4v-3h3.500z']),
  research: flat(['#c9d3dc', 'M6 1h6v2h-1v4l5 8-1 2H3l-1-2 5-8V3H6z'], ['#3f9fd0', 'M6 10h6l3 5-.500 1h-11L3 15z']),
  mining: flat(['#a0763c', 'M8 5h2.500v12H8z'], ['#8b98a4', 'M0 8c3-6 15-6 18 0-3-2-6-3-9-3S3 6 0 8z'], ['#dfe6ec', 'M1 6.500c4-4.500 12-4.500 16 0-4-2.500-12-2.500-16 0z']),
};

/** How many flames stand for a talent; none for those that have none. */
export const FLAMES: Record<string, number> = { passion: 1, genius: 2 };
const FLAME = `<svg viewBox="0 0 20 20">${flat(['#ff8a2a', 'M9 0c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 2 4 1-2 2-5 1-8z'], ['#ffd76a', 'M9 8c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z'])}</svg>`;

/** What a talent does, in one line. */
export function talentText(cfg: BattleConfig, talent: string): string {
  const { pace, most } = cfg.skills.talents[talent] ?? { pace: 1, most: 0 };
  return t(`talent.${talent}`, { pace, most });
}

/** From these levels on the border of a cell is one step brighter. */
const BRIGHTER = [3, 6, 9];

/** The class of a cell in the table of work: how bright its border is, or `plain` for work without a skill. */
export function shade(level: number | null): string {
  return level === null ? 'plain' : `lv${BRIGHTER.filter((from) => level >= from).length}`;
}

/** What a skill's row shows. */
export interface SkillRow {
  skill: Skill;
  level: number;
  /** The way to the next level, 0-1. */
  way: number;
  /** The level this otter can come to. */
  limit: number;
  talent?: string;
  /** What the mouse over the row asks for. */
  ask?: string;
}

/** Skills one under the other: sign, name, level, a bar over all levels there are, darker beyond what this otter can reach, and the flames of its talents; `tells` = bars and flames explain themselves. */
export function skillList(rows: readonly SkillRow[], levels: number, tells = false): string {
  const gifted = rows.some((r) => FLAMES[r.talent ?? '']);
  const share = (n: number): string => `${Math.round((1000 * n) / levels) / 10}%`;
  return `<div class="skills${gifted ? ' gifted' : ''}" style="--levels:${levels}">${rows
    .map(({ skill, level, way, limit, talent = '', ask }) => {
      const flames = FLAMES[talent] ? `<span class="flames"${tells ? ` data-tell="talent.${talent}"` : ''}>${FLAME.repeat(FLAMES[talent])}</span>` : '';
      const next = way > 0 ? `<u class="way" style="left:${share(level)};width:${share(way)}"></u>` : '';
      const beyond = limit < levels ? `<s style="left:${share(limit)}"></s>` : '';
      return `<div class="skill" data-skill="${skill}"${ask ? ` data-ask="${escape(ask)}"` : ''}><svg viewBox="0 0 20 20">${SIGNS[skill]}</svg><span>${escape(t(`skill.${skill}`))}</span><b>${level}</b><div class="bar"${tells ? ` data-tell="limit.${talent}"` : ''}><u style="width:${share(level)}"></u>${next}${beyond}</div>${flames}</div>`;
    })
    .join('')}</div>`;
}

/** All skills of an otter of the crew. */
export function skillsHtml(board: Board, o: Otter): string {
  return skillList(SKILLS.map((skill) => ({ skill, level: o.skills[skill].level, way: toNext(board, o, skill), limit: mostLevel(board, talentOf(board, o, skill)), talent: talentOf(board, o, skill), ask: `skill.${o.id}.${skill}` })), board.cfg.skills.speed.length - 1);
}

/** The fourth otter has joined, and what it has a talent for, the best first: a text and its values, which are texts too. */
export function joinedText(o: Otter): { key: string; values: Record<string, string> } {
  const flames = (s: Skill): number => FLAMES[o.talents?.[s] ?? ''] ?? 0;
  const gifts = SKILLS.filter((s) => flames(s) > 0).sort((p, q) => flames(q) - flames(p) || o.skills[q].level - o.skills[p].level);
  const [first, second, third] = gifts.map((s) => `skill.${s}`);
  const both = { name: o.name, first: first ?? '', second: second ?? '' };
  return third ? { key: 'crew.talents', values: { ...both, third } } : { key: 'crew.genius', values: both };
}

/** The facts about one skill in one line, for the mouse: `mark` = the cell of the table it belongs to, else the way to the next level. */
export function skillFacts(board: Board, o: Otter, skill: Skill, mark?: Mark): string {
  const { level } = o.skills[skill];
  const { speed } = board.cfg.skills;
  const signed = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  const shoots = (): string => {
    const faster = Math.round(100 * (shotRate(board, o) - 1));
    return t('skill.hit', { n: signed(Math.round(100 * hitBonus(board, o))) }) + (faster > 0 ? ` · ${t('skill.faster', { n: faster })}` : '');
  };
  const does = skill === 'shooting' ? shoots() : t('skill.speed', { n: Math.round(100 * (speed[level] ?? 1)) });
  const talent = talentOf(board, o, skill);
  const most = mostLevel(board, talent);
  // Over a cell one line does: level, speed, and how far this otter can come.
  if (mark) return `<b class="line">${escape(`${t(`skill.${skill}`)} ${level} · ${does}`)}</b> <span class="dim">${escape(t('skill.limit', { n: most }))}</span>`;
  const more = level < most ? t('skill.next', { n: Math.floor(100 * toNext(board, o, skill)) }) : t('skill.most');
  const gift = FLAMES[talent] ? `<div>${escape(talentText(board.cfg, talent))}</div>` : '';
  return `<b>${escape(`${t(`skill.${skill}`)} ${level} · ${does}`)}</b><span class="dim">${escape(more)}</span>${gift}`;
}
