/**
 * The buttons at the lower right for whatever is selected (docs/DECISIONS.md, 2026-12-25, addendum 39): a sign, a name,
 * and for a switch what it stands on. Each sends a command, or takes a tool in hand.
 */
import type { GameCommand } from '../sim/types';
import { escape } from './bits';
import { flat } from './looks';

const LIGHT = '#dfe6ec';
const STEEL = '#8b98a4';
export const SIGNS = {
  arm: flat([STEEL, 'M0 5h11l1-2h2v2h4v3h-6l-1 3H8l-1 6H3l1-6-4 1z'], [LIGHT, 'M0 5h18v1.500H0z'], ['#4b545d', 'M4 11h4l-1 6H3z']),
  shock: flat(['#7fd0ff', 'M2 6h4v6H2zM8 4c3 3 3 7 0 10l-1.500-1.500c2-2 2-5 0-7zM12 1c5 5 5 11 0 16l-1.500-1.500c4-4 4-9 0-13z']),
  activity: flat([LIGHT, 'M10 1a3 3 0 1 1-4 4zM6 8l5-1 3 4 3 1-1 2-4-1-2-3-2 3 3 3-3 3-1-2-3-3-3 1-2-2 4-1z']),
  diet: flat(['#c9a066', 'M1 9h16c0 5-3 8-8 8s-8-3-8-8z'], [LIGHT, 'M1 9h16v1.500H1z'], [STEEL, 'M5 2h1.500v5H5zM8.500 1H10v6H8.500zM12 2h1.500v5H12z']),
  day: flat(['#ffd23e', 'M9 5a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM8 0h2v3H8zM8 15h2v3H8zM0 8h3v2H0zM15 8h3v2h-3z']),
  night: flat(['#9fb8e6', 'M11 1a8 8 0 1 0 6 11A7 7 0 0 1 11 1z']),
  power: flat(['#ffd23e', 'M10 0L3 10h5l-1 8 8-11H9z']),
  move: flat([LIGHT, 'M9 0l3 4h-2v4h4V6l4 3-4 3v-2h-4v4h2l-3 4-3-4h2v-4H4v2L0 9l4-3v2h4V4H6z']),
  demolish: flat(['#ff7a6e', 'M3 1l6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6-6-6z']),
  cancel: flat([LIGHT, 'M7 2v4h4a5 5 0 0 1 0 10H5v-2.500h6a2.500 2.500 0 0 0 0-5H7v4L1 7z']),
  repair: flat(['#5dff9a', 'M7 1h4v6h6v4h-6v6H7v-6H1V7h6z']),
  another: flat([STEEL, 'M1 5h10v12H1z'], [LIGHT, 'M1 5h10v2H1z'], ['#5dff9a', 'M12.500 0h2.500v3h3v2.500h-3v3h-2.500v-3h-3V3h3z']),
  dig: flat(['#a0763c', 'M8 5h2.500v12H8z'], [STEEL, 'M0 8c3-6 15-6 18 0-3-2-6-3-9-3S3 6 0 8z']),
  fuel: flat(['#ff9a2e', 'M9 0c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 2 3 1-2 1-4 1-7z'], ['#ffe08a', 'M9 9c1 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5z']),
  lock: flat([STEEL, 'M4 8V5a5 5 0 0 1 10 0v3h-2.500V5a2.500 2.500 0 0 0-5 0v3zM2 8h14v10H2z'], ['#14181c', 'M8 11h2v4H8z']),
  first: flat(['#ffd23e', 'M3 0h2v18H3zM5 1h11l-3 4 3 4H5z']),
  research: flat([LIGHT, 'M6 1h6v2h-1v4l5 8-1 2H3l-1-2 5-8V3H6z'], ['#3f9fd0', 'M6 10h6l3 5-.500 1h-11L3 15z']),
} as const;
export type GizmoSign = keyof typeof SIGNS;

export interface Gizmo {
  sign: GizmoSign;
  name: string;
  /** What a switch stands on now. */
  is?: string;
  on?: boolean;
  off?: boolean;
  /** What it explains under the mouse. */
  ask?: string;
  send?: GameCommand | readonly GameCommand[];
  /** What the other mouse button sends. */
  back?: GameCommand;
  /** For the ones that are no command: `data-<name>`, read by the hud. */
  does?: Record<string, string | number>;
}

export function gizmoHtml({ sign, name, is, on, off, ask, send, back, does = {} }: Gizmo): string {
  const data: [string, string][] = [...(send ? [['send', JSON.stringify(send)] as [string, string]] : []), ...(back ? [['back', JSON.stringify(back)] as [string, string]] : []), ...(ask ? [['ask', ask] as [string, string]] : []), ...Object.entries(does).map(([k, v]): [string, string] => [k, String(v)])];
  return `<button class="gizmo${on ? ' on' : ''}"${off ? ' disabled' : ''}${data.map(([k, v]) => ` data-${k}="${escape(v)}"`).join('')}><svg viewBox="0 0 20 20">${SIGNS[sign]}</svg><span>${escape(name)}</span>${is === undefined ? '' : `<b>${escape(is)}</b>`}</button>`;
}
