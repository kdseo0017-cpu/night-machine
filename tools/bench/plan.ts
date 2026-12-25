/** What the arena is asked: a base to begin with, what differs from it, and the axes of a sweep. */
import { readFileSync } from 'node:fs';
import { PLAIN, layoutFrom, layoutProblem, type Setup } from './layout';
import { PRESETS } from './presets';

export interface Plan {
  /** A preset, or nothing for the plain base. */
  base?: string;
  set?: Record<string, unknown>;
  /** By the path of what changes (`turrets`, `monsters.shelled`, `walls.north`), its values. */
  axes?: Record<string, unknown[]>;
  seeds?: number;
}

export interface Row {
  labels: string[];
  setup: Setup;
}

/** `turret:6,flame:2` or JSON, or a plain word. */
export function readValue(text: string): unknown {
  if (/^[a-zA-Z]+:\d+(,[a-zA-Z]+:\d+)*$/.test(text)) return Object.fromEntries(text.split(',').map((x) => [x.split(':')[0], Number(x.split(':')[1])]));
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function put(setup: Setup, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop() as string;
  let at = setup as unknown as Record<string, unknown>;
  for (const [i, key] of keys.entries()) {
    if (i === 0 && !(key in PLAIN)) throw new Error(`unknown: ${path}`);
    // One number for all walls becomes one a side when a single side is changed.
    if (typeof at[key] === 'number') at[key] = Object.fromEntries(['east', 'south', 'west', 'north'].map((s) => [s, at[key]]));
    at = at[key] as Record<string, unknown>;
  }
  if (keys.length === 0 && !(last in PLAIN)) throw new Error(`unknown: ${path} (${Object.keys(PLAIN).join(', ')})`);
  // A setting with fields of its own keeps those that are not named; turrets and monsters are lists of their own.
  const whole = ['turrets', 'monsters', 'walls'].includes(last) || typeof value !== 'object' || value === null || Array.isArray(value);
  at[last] = whole ? value : { ...(at[last] as object), ...value };
}

export const say = (value: unknown): string =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.entries(value).filter(([, n]) => n !== 0).map(([k, n]) => `${k} ${say(n)}`).join(' + ') || 'none' : typeof value === 'string' ? value : JSON.stringify(value);

const MOST_AXES = 4;

/** Every combination of the axes, the last axis changing first. */
export function rowsOf(plan: Plan): { axes: string[]; rows: Row[] } {
  const preset = plan.base === undefined ? {} : PRESETS[plan.base];
  if (!preset) throw new Error(`unknown base '${plan.base}' (${Object.keys(PRESETS).join(', ')})`);
  const start = structuredClone(PLAIN);
  for (const part of [preset, plan.set ?? {}]) for (const [path, value] of Object.entries(part)) put(start, path, structuredClone(value));
  const axes = Object.keys(plan.axes ?? {});
  if (axes.length > MOST_AXES) throw new Error(`${axes.length} axes: ${MOST_AXES} at most`);
  let rows: Row[] = [{ labels: [], setup: start }];
  for (const axis of axes) {
    rows = rows.flatMap((row) => (plan.axes?.[axis] ?? []).map((value) => {
      const setup = structuredClone(row.setup);
      put(setup, axis, structuredClone(value));
      return { labels: [...row.labels, say(value)], setup };
    }));
  }
  for (const { labels, setup } of rows) {
    const problem = layoutProblem(layoutFrom(setup));
    if (problem) throw new Error(`${labels.join(', ') || 'this base'}: ${problem}`);
  }
  return { axes, rows };
}

/** A file, or the name of a preset; `path=value` on the command line changes it, and `path=a|b|c` makes an axis. */
export function readPlan(args: readonly string[], options: readonly string[]): Plan {
  const word = args.find((a) => !a.includes('='));
  const plan: Plan = word === undefined ? {} : word.endsWith('.json') ? (JSON.parse(readFileSync(word, 'utf8')) as Plan) : { base: word };
  for (const arg of args.filter((a) => a.includes('='))) {
    const path = arg.slice(0, arg.indexOf('='));
    const text = arg.slice(arg.indexOf('=') + 1);
    if (options.includes(path)) continue;
    if (text.includes('|')) plan.axes = { ...plan.axes, [path]: text.split('|').map(readValue) };
    else plan.set = { ...plan.set, [path]: readValue(text) };
  }
  return plan;
}
