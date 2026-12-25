/** The part of a research bench's panel that is its own: the projects as a tree (docs/design/power-research-craft-skills.md, 8). */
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

/** The picture of a thing, or '' while none has been drawn. */
export const pictureOf = (def: string): string => pictures.get(def) ?? '';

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

/** Size of a project in the tree and of the gaps between them, in pixels of the panels. */
const CELL = { w: 232, h: 46, across: 30, down: 6 };

/**
 * Where every project stands in the tree: as many columns to the right as projects have to come before it; the first
 * that follows one stands beside it, the next ones below.
 */
export function treeOf(board: Board): Map<string, { column: number; row: number }> {
  const all = offered(board);
  const needs = (id: string): string[] => (board.cfg.research[id]?.after ?? []).filter((x) => all.includes(x));
  const depth = (id: string): number => Math.max(0, ...needs(id).map((x) => depth(x) + 1));
  const out = new Map<string, { column: number; row: number }>();
  let rows = 0;
  const put = (id: string, row: number): void => {
    out.set(id, { column: depth(id), row });
    rows = Math.max(rows, row + 1);
    // It hangs on the one that comes latest.
    all.filter((x) => !out.has(x) && needs(x).length > 0 && needs(x).reduce((p, q) => (depth(q) > depth(p) ? q : p)) === id).forEach((x, i) => put(x, i === 0 ? row : rows));
  };
  for (const id of all) if (needs(id).length === 0) put(id, rows);
  return out;
}

/**
 * All projects as one tree: a click on one works at it now, the small button lines it up behind the others or takes it
 * out. The number is its place in the line.
 */
export function researchHtml(board: Board): string {
  const { research } = board.b;
  const tree = treeOf(board);
  const left = (column: number): number => column * (CELL.w + CELL.across);
  const top = (row: number): number => row * (CELL.h + CELL.down);
  const lines: string[] = [];
  const cards = [...tree].map(([id, { column, row }]) => {
    const name = escape(t(`project.${id}`));
    const pictured = opens(board, id).map((def) => picture(board, def)).join('');
    const hours = board.cfg.research[id]?.hours ?? 0;
    const done = hoursDone(board, id);
    const share = Math.floor((100 * done) / Math.max(1e-9, hours));
    const problem = projectProblem(board, id);
    const found = problem === 'researched';
    const at = research.line.indexOf(id);
    const time = found ? '✓' : t('research.hours', { n: Math.ceil(hours - done - 1e-9) });
    const after = board.cfg.research[id]?.after ?? [];
    for (const x of after) {
      const from = tree.get(x);
      if (!from) continue;
      const [x1, y1, x2, y2] = [left(from.column) + CELL.w, top(from.row) + CELL.h / 2, left(column), top(row) + CELL.h / 2];
      lines.push(`<path class="${research.done.includes(x) ? 'open' : ''}" d="M${x1} ${y1}H${x2 - CELL.across / 2}V${y2}H${x2}"/>`);
    }
    const text = `<span>${name}</span><em>${escape(time)}</em><span class="opens">${pictured}</span><i><u style="width:${share}%"></u></i>`;
    const place = ` style="left:${left(column)}px;top:${top(row)}px;width:${CELL.w}px;height:${CELL.h}px"`;
    const first = after.find((x) => !research.done.includes(x));
    if (problem) return `<div class="project ${found ? 'found' : 'shut'}"${place}${first ? ` title="${escape(t('about.needs', { project: t(`project.${first}`) }))}"` : ''}><button disabled>${text}</button></div>`;
    const line = sender({ type: 'research.line', project: id, on: at < 0 }, at < 0 ? '+' : String(at + 1), at >= 0, { ask: at < 0 ? 'project.add' : 'project.out' });
    return `<div class="project"${place}>${sender({ type: 'research.choose', project: id }, text, at === 0, { off: at === 0 })}${line}</div>`;
  });
  const width = left(Math.max(0, ...[...tree.values()].map((x) => x.column))) + CELL.w;
  const height = top(Math.max(0, ...[...tree.values()].map((x) => x.row))) + CELL.h;
  return `<div class="projects" style="width:${width}px;height:${height}px"><svg width="${width}" height="${height}">${lines.join('')}</svg>${cards.join('')}</div>`;
}

/** Why the bench rests: the player has to choose, or there is nothing left. */
export function restText(board: Board, o: DeckObject): string {
  return deviceStatus(board, o) === 'noProject' && allFound(board) ? t('device.allFound') : t('device.noProject');
}
