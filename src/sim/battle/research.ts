/**
 * Research (docs/DECISIONS.md, 2026-12-22, addendum 3; docs/design/power-research-craft-skills.md, 8): one project at a time
 * for the whole base, to which every bench adds. A thing names the project it needs; what is not found out yet cannot be
 * planned.
 */
import type { ProjectDef } from '../../config';
import type { CommandResult } from '../../core/types';
import type { Battle, Board } from './battle';
import { hourTicks } from './calendar';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

function own<T>(table: Record<string, T>, id: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(table, id) ? table[id] : undefined;
}

/** All that these readings need of a board: which projects there are does not change in a game. */
type Known = Pick<Board, 'cfg'>;

/** The recipes that name a project themselves, by what they make. */
function gatedRecipes(g: Known): [string, string][] {
  return Object.values(g.cfg.objects).flatMap((o) => Object.entries(o.device?.recipes ?? {}).flatMap(([item, r]): [string, string][] => (r.needs ? [[item, r.needs]] : [])));
}

/** The project a building, a piece of furniture, a crop or a product needs before it can be planned or made; '' = none. */
export function needOf(g: Known, def: string): string {
  return own(g.cfg.structures, def)?.needs ?? own(g.cfg.objects, def)?.needs ?? own(g.cfg.day.crops, def)?.needs ?? own(g.cfg.day.items, def)?.needs ?? gatedRecipes(g).find(([item]) => item === def)?.[1] ?? '';
}

/** Is everything found out that this thing needs? */
export function isOpen(g: Board, def: string): boolean {
  const need = needOf(g, def);
  return need === '' || g.b.research.done.includes(need);
}

/** What a project opens, in the order of the config. The generator stands for a tier of its own. */
export function opens(g: Known, project: string): string[] {
  const { structures, objects, growth, day } = g.cfg;
  const tier = growth.tiers.some((x) => x.needs === project);
  const all = [...[structures, objects, day.crops, day.items].flatMap((table) => Object.keys(table)), ...gatedRecipes(g).map(([item]) => item)];
  return [...new Set(all)].filter((def) => needOf(g, def) === project || (tier && own(objects, def)?.fuelStore));
}

/** The projects there are to choose from, in the order of the config: those that open something. */
export function offered(g: Known): string[] {
  return Object.keys(g.cfg.research).filter((id) => opens(g, id).length > 0);
}

/** The project that is worked at, '' = none. */
export function projectNow(g: Board): string {
  return g.b.research.line[0] ?? '';
}

/** Hours of work a project has had, all of them once it is done. */
export function hoursDone(g: Board, id: string): number {
  if (g.b.research.done.includes(id)) return own(g.cfg.research, id)?.hours ?? 0;
  return (g.b.research.progress[id] ?? 0) / 1000 / hourTicks(g.config);
}

/** Why nobody can look into a project, or null. */
export function projectProblem(g: Board, id: string): string | null {
  const def: ProjectDef | undefined = own(g.cfg.research, id);
  if (!def || opens(g, id).length === 0) return 'unknownProject';
  if (g.b.research.done.includes(id)) return 'researched';
  return def.after.every((x) => g.b.research.done.includes(x)) ? null : 'needsProject';
}

/** This one now; what was worked at before comes right after it. */
export function chooseProject(g: Battle, id: string): CommandResult {
  const { research } = g.b;
  const problem = projectProblem(g, id);
  if (problem) return no(problem);
  if (projectNow(g) === id) return no('unchanged');
  research.line = [id, ...research.line.filter((x) => x !== id)];
  return OK;
}

/** Puts a project at the end of the line, or takes it out. */
export function lineUp(g: Battle, id: string, on: boolean): CommandResult {
  const { research } = g.b;
  const problem = projectProblem(g, id);
  if (problem) return no(problem);
  if (research.line.includes(id) === on) return no('unchanged');
  research.line = on ? [...research.line, id] : research.line.filter((x) => x !== id);
  return OK;
}

/** Work at a bench, in thousandths of a tick. What is too much for a project is lost, and the next in line has its turn. */
export function study(g: Battle, work: number): void {
  const { research } = g.b;
  const id = projectNow(g);
  if (id === '' || work <= 0) return;
  const done = (research.progress[id] ?? 0) + work;
  if (done < Math.round((g.cfg.research[id]?.hours ?? 0) * hourTicks(g.config) * 1000)) {
    research.progress[id] = done;
    return;
  }
  delete research.progress[id];
  research.done.push(id);
  research.line.shift();
  g.ctx.emit({ type: 'research.done', project: id, next: projectNow(g) });
}
