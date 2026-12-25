/**
 * How well an otter does its work, without a figure: a vessel of as many rows as there are levels fills up, and the
 * bright part of the next row is the way to it. The plain version of one of four forms, until the director has chosen
 * (docs/art/skills-four-drawings.html).
 */
import { SKILLS, type Skill } from '../config';
import type { Board } from '../sim/battle/battle';
import { toNext } from '../sim/battle/skills';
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

/** The vessel of a skill; it lies behind whatever else its place shows. */
export function vesselHtml(board: Board, o: Otter, skill: Skill): string {
  const { level } = o.skills[skill];
  const way = Math.floor(100 * toNext(board, o, skill));
  const rows = Array.from({ length: board.cfg.skills.speed.length - 1 }, (_, i) => (i < level ? '<i class="is"></i>' : i === level && way > 0 ? `<i><u style="width:${way}%"></u></i>` : '<i></i>'));
  return `<span class="vessel" data-level="${level}">${rows.reverse().join('')}</span>`;
}

/** A small vessel with the sign of its skill. */
export function skillHtml(board: Board, o: Otter, skill: Skill): string {
  return `<span class="own" title="${escape(t(`skill.${skill}`))}">${vesselHtml(board, o, skill)}<svg viewBox="0 0 20 20">${SIGNS[skill]}</svg></span>`;
}

/** All of an otter's skills in a row. */
export function skillsHtml(board: Board, o: Otter): string {
  return `<div class="skills">${SKILLS.map((skill) => skillHtml(board, o, skill)).join('')}</div>`;
}
