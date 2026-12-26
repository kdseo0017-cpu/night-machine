/**
 * The call for help on the screen (docs/design/raids-screen.md, 6): the notice with the hours that are left, the window
 * about the place with what the way there takes, and the recorder that the otter brings along.
 */
import type { Board } from '../sim/battle/battle';
import { bunkerBox, bunkersOf, hullGap2, inBox } from '../sim/battle/bunker';
import { calendarTick } from '../sim/battle/calendar';
import { readFuel } from '../sim/battle/devices';
import { lastRaid } from '../sim/battle/raid';
import { goalBefore, lengthOf, nextStop } from '../sim/battle/travel';
import type { Ground } from '../sim/battle/types';
import { escape } from './bits';
import { t } from './i18n';
import type { Session } from './session';

/** The lines on the recorder, in the order in which they are heard. */
export const RECORDED = ['tape.1', 'tape.2', 'tape.3', 'tape.4', 'tape.5'];

/** A sign for it, 20 x 20: a mast that sends. */
export const CALL_SIGN = '<svg class="sign20" viewBox="0 0 20 20"><g fill="none" stroke="#ffd23e" stroke-width="1.8" stroke-linecap="round"><path d="M10 9.5V18"/><path d="M6.6 4.6a5 5 0 0 0 0 6.8M13.4 4.6a5 5 0 0 1 0 6.8M3.8 2a9 9 0 0 0 0 12M16.2 2a9 9 0 0 1 0 12"/></g><circle cx="10" cy="8" r="2.2" fill="#ffd23e"/></svg>';

/** Where somebody calls, or fights for its life; null = nowhere. */
export function callOf({ b }: Board): Ground | null {
  const { signal } = b.rescue;
  return signal && signal.phase !== 'open' ? signal : null;
}

/** The old bunker on a tile of the map: the one that calls, one whose otter waits for the machine to stand, one that is empty, or none. */
export function bunkerAt(board: Board, tile: number): 'calls' | 'open' | 'empty' | null {
  const { b, cfg, d } = board;
  if (tile < 0) return null;
  const [x, y] = [(tile % d.width) + b.travel.x, Math.floor(tile / d.width) + b.travel.y];
  const at = bunkersOf(b).find((one) => inBox(bunkerBox(cfg, one), x, y));
  return !at ? null : at === callOf(board) ? 'calls' : at === b.rescue.signal ? 'open' : 'empty';
}

/** Where on the map, in tiles, the middle of the bunker is that calls. */
export function callSpot(board: Board): { x: number; y: number } | null {
  const at = callOf(board);
  if (!at) return null;
  const { w, h } = board.cfg.rescue.bunker;
  return { x: at.x - board.b.travel.x + w / 2, y: at.y - board.b.travel.y + h / 2 };
}

export interface CallFacts {
  /** Tiles from the hull to the bunker. */
  tiles: number;
  /** Hours of driving to where the machine stops before it, pointed at the bunker itself. */
  drive: number;
  /** Hours of driving aboard. */
  fuel: number;
  /** Hours until nobody calls any more; null = the fight is on. */
  left: number | null;
  reaches: boolean;
}

export function callFacts(session: Session, board: Board): CallFacts | null {
  const { b, cfg, d } = board;
  const at = callOf(board);
  const spot = callSpot(board);
  const { signal } = b.rescue;
  if (!at || !spot || !signal) return null;
  // As a click with Drive on the middle of the bunker would send it (`Controls.course`).
  const goal = goalBefore(board, session.sky, b.travel.x + Math.floor(spot.x) - d.box.x - Math.floor(d.box.w / 2), b.travel.y + Math.floor(spot.y) - d.box.y - Math.floor(d.box.h / 2));
  const from = nextStop(b.travel);
  const drive = lengthOf(goal.x - from.x, goal.y - from.y) / 1000 / cfg.travel.speed / cfg.time.hourSeconds;
  const { store, elsewhere } = readFuel(board);
  const fuel = store + elsewhere;
  return {
    tiles: Math.round(Math.sqrt(hullGap2(b, bunkerBox(cfg, at)))),
    drive,
    fuel,
    left: signal.phase === 'calls' ? Math.max(0, (signal.until - calendarTick(b, session.world.clock)) / session.hourTicks) : null,
    reaches: drive <= fuel,
  };
}

/** The window about the place, or '' when nobody calls. */
export function callHtml(session: Session, board: Board, span: (hours: number) => string): string {
  const facts = callFacts(session, board);
  if (!facts) return '';
  const { tiles, drive, fuel, left, reaches } = facts;
  const { signal } = board.b.rescue;
  const last = lastRaid(board.b);
  // Beside the fuel, whose hours are whole ones, the way never looks longer than the fuel when it is not, and always when it is.
  const whole = Math.floor(fuel);
  const shown = drive < 1 ? drive : reaches ? Math.min(drive, whole) : Math.max(drive, whole + 1);
  const rows: [string, string, boolean][] = left === null ? [['call.monsters', String(board.b.monsters.length), false]] : [
    ['call.distance', t('call.tiles', { n: tiles }), false],
    ['call.drive', span(shown), !reaches],
    ['call.fuel', t('span.hours', { h: Math.floor(fuel) }), !reaches],
    ['call.left', span(left), left < drive],
    ['call.guards', String(signal?.guards.length ?? 0), false],
    ...(last ? [['call.lastRaid', String(last.count), false] as [string, string, boolean]] : []),
  ];
  return `<b class="title">${escape(t('call.title'))}</b><p>${escape(t(left === null ? 'call.fight' : 'call.about'))}</p><table class="call">${rows
    .map(([name, value, bad]) => `<tr><td>${escape(t(name))}</td><td${bad ? ' class="bad"' : ''}>${escape(value)}</td></tr>`)
    .join('')}</table>`;
}

/** What is on the recorder, for the log; '' before anybody has brought it. */
export function tapeHtml({ b }: Board): string {
  const { joined } = b.rescue;
  const who = joined && b.otters.find((o) => o.id === joined.otter);
  if (!who) return '';
  return `<div class="tape"><b>${escape(t('tape.title', { name: t(who.name) }))}</b>${RECORDED.map((key) => `<p>${escape(t(key))}</p>`).join('')}</div>`;
}
