/**
 * The log: what has happened in the last day, one line each (docs/design/raids-screen.md, 1.8.8). It is written from the
 * events and kept beside the world, never in it, so it has no say in how the game goes. A raid is a single line whose
 * numbers are read from its record. What happens every day (plans, hauls, shots, refused orders) is left out.
 */
import type { Board } from '../sim/battle/battle';
import { hourTicks, type Sky } from '../sim/battle/calendar';
import type { RaidRecord } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { escape } from './bits';
import { t, TEXTS } from './i18n';
import { tapeHtml } from './rescueCall';
import { joinedText } from './skills';

/** [raids-screen 1.8.8] */
const KEPT_HOURS = 24;
const MOST = 200;

export interface Entry {
  /** On the colony clock, and as the player reads it. */
  at: number;
  day: number;
  hour: number;
  /** The text; its string values are texts too. */
  key: string;
  values: Record<string, string | number>;
  /** Place in the records, for a raid. */
  raid: number;
}

const COLOURS: Record<string, string> = { 'log.raid': 'bad', 'say.down.hurt': 'bad', 'say.down.starved': 'bad', 'say.down.collapsed': 'bad', 'say.fuelEmpty': 'bad', 'say.generatorStopped': 'bad', 'say.dark': 'bad', 'say.short': 'bad', 'say.foodShort': 'bad', 'say.light': 'fine', 'log.up': 'fine', 'say.warning': 'warn', 'say.notice': 'warn', 'note.mood': 'warn', 'note.overwork': 'warn', 'note.hungry': 'warn', 'note.tired': 'warn' };

/** Takes in what happened at this tick of the colony clock. */
export function write(diary: Entry[], e: GameEvent, board: Board, now: number, sky: Sky): void {
  const add = (key: string, values: Entry['values'] = {}, raid = -1): void => void diary.push({ at: now, day: sky.day, hour: sky.hour, key, values, raid });
  const name = 'otter' in e ? (board.b.otters.find((o) => o.id === e.otter)?.name ?? '') : '';
  switch (e.type) {
    case 'raid.alarm':
      add('log.raid', {}, e.raid);
      break;
    case 'otter.down':
      add(`say.down.${e.cause}`, { name });
      break;
    case 'otter.up':
      add('log.up', { name });
      break;
    case 'otter.notice':
      add(`note.${e.about}`, { name });
      break;
    case 'food.spoiled': {
      // Piece by piece it would fill the page.
      const old = diary.filter((x) => x.key === 'note.spoiled').pop();
      if (old && now - old.at < hourTicks(board.config)) old.values.n = Number(old.values.n) + e.amount;
      else add('note.spoiled', { n: e.amount });
      break;
    }
    case 'food.short':
      add('say.foodShort');
      break;
    case 'module.joined':
      add('note.joined', { before: Math.floor(e.before), after: Math.floor(e.after) });
      break;
    case 'module.closed':
      add('note.closed');
      break;
    case 'travel.changed':
      if (e.phase === 'moving' || e.phase === 'anchored') add(`say.${e.phase}`);
      break;
    case 'travel.fueled':
      add('say.fueled');
      break;
    case 'fuel.empty':
      add('say.fuelEmpty');
      break;
    case 'generator.stopped':
    case 'generator.started':
      add(e.type === 'generator.stopped' ? 'say.generatorStopped' : 'say.generatorStarted');
      break;
    case 'era.notice':
      add('say.notice');
      break;
    case 'era.warning':
      add('say.warning', { hours: board.cfg.era.warningHours });
      break;
    case 'era.dark':
      add('say.dark');
      break;
    case 'era.short':
      add('say.short');
      break;
    case 'era.light':
      add('say.light');
      break;
    case 'rescue.called':
    case 'rescue.missed':
    case 'rescue.opened':
      add(`say.${e.type.slice(7)}`);
      break;
    case 'rescue.joined': {
      const otter = board.b.otters.find((o) => o.id === e.otter);
      if (!otter) break;
      const { key, values } = joinedText(otter);
      add(key, values);
      break;
    }
    default:
      return;
  }
  const kept = diary.filter((x) => now - x.at < KEPT_HOURS * hourTicks(board.config)).slice(-MOST);
  diary.splice(0, diary.length, ...kept);
}

/** Reads the log of a save; whatever is not a line of this version is left out. */
export function readDiary(input: unknown): Entry[] {
  if (!Array.isArray(input)) return [];
  return (input as Partial<Entry>[]).filter((e): e is Entry => {
    if (typeof e !== 'object' || e === null || typeof e.key !== 'string' || !(e.key in TEXTS.en)) return false;
    return [e.at, e.day, e.hour, e.raid].every(Number.isFinite) && typeof e.values === 'object' && e.values !== null && Object.values(e.values).every((v) => typeof v === 'string' || Number.isFinite(v));
  });
}

export function killsOf(r: RaidRecord): number {
  return Object.values(r.kills).reduce((x, y) => x + y, 0);
}

/** What a raid has cost so far. Before the first strike nobody can say how many they are (1.10.1). */
function raidText(board: Board, raid: number): string {
  const r = board.b.records[raid];
  if (!r || (r.contactTick < 0 && r.clearTick < 0)) return t('log.raidComing');
  return t('log.raid', { count: r.count, killed: killsOf(r), walls: r.wallsWrecked, turrets: r.turretsWrecked, down: r.downed.length });
}

/** The window with all of it, the newest first; over it what stays readable for good: the recorder. */
export function diaryHtml(board: Board, diary: readonly Entry[], now: number, clock: (hour: number) => string): string {
  const rows = diary
    .filter((e) => now - e.at < KEPT_HOURS * hourTicks(board.config))
    .reverse()
    .map((e) => {
      const values = Object.fromEntries(Object.entries(e.values).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
      return `<tr><td class="dim">${escape(`${t('bar.day', { n: e.day })} ${clock(e.hour)}`)}</td><td class="${COLOURS[e.key] ?? ''}">${escape(e.raid >= 0 ? raidText(board, e.raid) : t(e.key, values))}</td></tr>`;
    });
  return `${tapeHtml(board)}<b class="title">${escape(t('log.title'))}</b><div class="log">${rows.length > 0 ? `<table>${rows.join('')}</table>` : `<p>${escape(t('log.empty'))}</p>`}</div>`;
}
