/** The part of a research bench's panel that is its own: the projects, one short row each (docs/design/power-research-craft-skills.md, 8). */
import { deviceStatus } from '../sim/battle/devices';
import type { Board } from '../sim/battle/battle';
import { total } from '../sim/battle/goods';
import { hoursDone, needOf, offered, opens, isOpen, projectProblem } from '../sim/battle/research';
import type { DeckObject } from '../sim/battle/types';
import { drawIcon } from './art';
import { escape, sender, swatch } from './bits';
import { t } from './i18n';

/** Pictures of things as addresses: those on the build buttons, as whoever draws the game draws them; until these are there, a flat one. */
const pictures = new Map<string, string>();
export const showAs = (def: string, src: string): void => void pictures.set(def, src);

function picture(board: Board, def: string): string {
  // A dish has only its sign.
  if (board.cfg.items[def] && !board.cfg.objects[def] && !board.cfg.structures[def] && !board.cfg.day.crops[def]) return `<span title="${escape(t(`item.${def}`))}">${swatch(def)}</span>`;
  let src = pictures.get(def);
  if (src === undefined && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 56;
    const object = board.cfg.objects[def];
    drawIcon(canvas, def, object?.w ?? 1, object?.h ?? 1);
    src = canvas.toDataURL();
    pictures.set(def, src);
  }
  // What a project opens may be a recipe's item, which is named as goods are.
  const name = escape(t(board.cfg.structures[def] || board.cfg.objects[def] ? `thing.${def}` : `item.${def}`));
  return `<img alt="${name}" title="${name}" src="${src ?? ''}">`;
}

/** Can the player have a kind of goods at all by now? What only a locked machine makes is not on the screen before. */
export function known(board: Board, item: string): boolean {
  const { objects, day } = board.cfg;
  const makers = [...Object.keys(objects).filter((def) => objects[def]?.device?.makes.includes(item)), ...Object.keys(day.crops).filter((def) => day.crops[def]?.item === item)];
  return (makers.length === 0 && isOpen(board, item)) || (isOpen(board, item) && makers.some((def) => isOpen(board, def))) || total(board.b, item) > 0;
}

/** Is there nothing left to find out? */
export function allFound(board: Board): boolean {
  return offered(board).every((id) => board.b.research.done.includes(id));
}

/** What a thing on the build panel still waits for, or ''. */
export function lockText(board: Board, def: string): string {
  return isOpen(board, def) ? '' : t('about.needs', { project: t(`project.${needOf(board, def)}`) });
}

/**
 * The projects: a click on a row works at it now, the small button lines it up behind the others or takes it out. The
 * number is its place in the line.
 */
export function researchHtml(board: Board): string {
  const { research } = board.b;
  const rows = offered(board).map((id) => {
    const name = escape(t(`project.${id}`));
    const pictured = opens(board, id).map((def) => picture(board, def)).join('');
    const hours = board.cfg.research[id]?.hours ?? 0;
    const done = hoursDone(board, id);
    const share = Math.floor((100 * done) / Math.max(1e-9, hours));
    const problem = projectProblem(board, id);
    const found = problem === 'researched';
    const at = research.line.indexOf(id);
    const time = found ? '✓' : t('research.hours', { n: Math.ceil(hours - done - 1e-9) });
    const text = `<span class="opens">${pictured}</span><span>${name}</span><em>${escape(time)}</em><i><u style="width:${share}%"></u></i>`;
    const first = (board.cfg.research[id]?.after ?? []).find((x) => !research.done.includes(x));
    if (problem) return `<div class="project ${found ? 'found' : 'shut'}"${first ? ` title="${escape(t('about.needs', { project: t(`project.${first}`) }))}"` : ''}><button disabled>${text}</button></div>`;
    const line = sender({ type: 'research.line', project: id, on: at < 0 }, at < 0 ? '+' : String(at + 1), at >= 0, { ask: at < 0 ? 'project.add' : 'project.out' });
    return `<div class="project">${sender({ type: 'research.choose', project: id }, text, at === 0, { off: at === 0 })}${line}</div>`;
  });
  return `<div class="projects">${rows.join('')}</div>`;
}

/** Why the bench rests: the player has to choose, or there is nothing left. */
export function restText(board: Board, o: DeckObject): string {
  return deviceStatus(board, o) === 'noProject' && allFound(board) ? t('device.allFound') : t('device.noProject');
}
