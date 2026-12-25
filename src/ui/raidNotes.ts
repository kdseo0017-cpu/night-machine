/** What is said about a raid while it is on, and after it. */
import type { Board } from '../sim/battle/battle';
import { killsOf } from './diary';
import { t } from './i18n';
import { escape } from './bits';
import type { Session } from './session';

/** The panel of the raid that is on: where it comes from, and from the first strike how many are left and how long it lasts. */
export function raidHtml(session: Session, board: Board): string {
  const { raid, records, monsters } = board.b;
  const r = records[raid?.index ?? -1];
  if (!r) return '';
  const since = Math.floor((session.world.clock.tick - r.contactTick) / board.config.tickRate);
  const body =
    r.contactTick < 0
      ? `<p>${escape(t('raid.coming'))}</p>`
      : `<div>${escape(t('raid.left', { left: monsters.length, count: r.count }))}</div><div>${escape(t('raid.since', { m: Math.floor(since / 60), s: String(since % 60).padStart(2, '0') }))}</div>`;
  return `<b class="title">${escape(t('result.raid'))}</b>${body}`;
}

/** The note after a raid: what it cost (docs/design/raids-screen.md, 1.10.5). */
export function raidResultHtml(board: Board, raid: number): string {
  const r = board.b.records[raid];
  if (!r) return '';
  const rows: [string, number][] = [['result.killed', killsOf(r)], ['result.walls', r.wallsWrecked], ['result.turrets', r.turretsWrecked], ['result.downed', r.downed.length]];
  return `<button class="close" data-close="raidResult">✕</button><b>${escape(t('raid.result'))}</b><table>${rows.map(([key, n], i) => `<tr><td>${escape(t(key))}</td><td class="${i > 0 && n > 0 ? 'bad' : ''}">${n}</td></tr>`).join('')}</table>`;
}
