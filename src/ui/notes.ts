/** Alarms of the otters' day: chips for what is true now, and a few for what has happened (docs/design/raids-screen.md, 1.8 and 2.5). */
import type { Board } from '../sim/battle/battle';
import { hourTicks } from '../sim/battle/calendar';
import { FOUR, objectDef } from '../sim/battle/derive';
import { homeLine, homePower } from '../sim/battle/devices';
import { foodDays, foodGap } from '../sim/battle/food';
import { rackAt, volumeOf } from '../sim/battle/goods';
import { flood, otterFloor } from '../sim/battle/placement';
import type { Otter } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { t } from './i18n';
import type { Session } from './session';

type Colour = 'red' | 'yellow' | 'green';

export interface Chip {
  id: string;
  colour: Colour;
  text: string;
  /** What a click selects: an otter, or a tile. */
  otter?: number;
  tile?: number;
  product?: string;
  /** What it explains under the mouse. */
  ask?: string;
  /** Something that happened: it can be closed. */
  closable: boolean;
}

const RANK: Record<Colour, number> = { red: 0, yellow: 1, green: 2 };
const MOST_EVENTS = 3;
/** Hours of the colony clock after which a word about something that happened goes by itself. */
const NOTE_HOURS = 24;

interface Note extends Chip {
  count: number;
  amount: number;
  /** Growing with every event. */
  at: number;
  /** The last tick on the colony clock it stands. */
  until: number;
  /** Does what it tells of still hold? */
  holds(board: Board): boolean;
}

export class Notes {
  /** All that stand, the most urgent first; the screen shows the first few. */
  private events: Note[] = [];
  private stamp = 0;

  clear(): void {
    this.events = [];
  }

  close(id: string): void {
    this.events = this.events.filter((n) => n.id !== id);
  }

  /** Takes in what happened at this tick of the colony clock. */
  hear(e: GameEvent, board: Board, now: number): void {
    const otter = 'otter' in e ? board.b.otters.find((o) => o.id === e.otter) : undefined;
    const name = otter ? t(otter.name) : '';
    if (e.type === 'otter.notice' && otter) this.add({ id: `${e.about}.${otter.id}`, colour: 'yellow', text: t(`note.${e.about}`, { name }), otter: otter.id }, now, board, (is) => is.b.otters.some((o) => o.id === otter.id && !o.down && o.told.includes(e.about)));
    else if (e.type === 'food.spoiled') {
      const amount = (this.events.find((n) => n.id === 'spoiled')?.amount ?? 0) + e.amount;
      this.add({ id: 'spoiled', colour: 'green', text: t('note.spoiled', { n: amount }), product: board.cfg.day.food.plain }, now, board, () => true, e.amount);
    } else if (e.type === 'module.joined') this.add({ id: 'module', colour: 'green', text: t('note.joined', { before: Math.floor(e.before), after: Math.floor(e.after) }), tile: middle(board) }, now, board, (is) => is.b.joined.some((m) => !m.closed));
    else if (e.type === 'module.closed') this.add({ id: 'module', colour: 'green', text: t('note.closed'), tile: middle(board) }, now, board, () => true);
  }

  private add(note: Omit<Chip, 'closable'>, now: number, board: Board, holds: (board: Board) => boolean, amount = 0): void {
    const old = this.events.find((n) => n.id === note.id);
    const next: Note = { ...note, closable: true, count: (old?.count ?? 0) + 1, amount: (old?.amount ?? 0) + amount, at: ++this.stamp, holds, until: now + NOTE_HOURS * hourTicks(board.config) };
    this.events = [next, ...this.events.filter((n) => n !== old)].sort((p, q) => RANK[p.colour] - RANK[q.colour] || q.at - p.at);
  }

  /** Every chip that stands now, in the fixed order. */
  chips(session: Session, board: Board): Chip[] {
    // Gone with their cause, and after a day in any case (docs/design/raids-screen.md, 1.8.6).
    const now = session.world.clock.colonyTick;
    this.events = this.events.filter((n) => now <= n.until && n.holds(board));
    return [...states(session, board), ...this.events.slice(0, MOST_EVENTS)];
  }
}

/** The middle of the newest module. */
function middle(board: Board): number {
  const { joined, deck } = board.b;
  const at = joined[joined.length - 1] ?? deck;
  const half = Math.floor(deck.size / 2);
  return (at.y + half) * board.d.width + at.x + half;
}

function states(session: Session, board: Board): Chip[] {
  const { b, cfg } = board;
  const out: Chip[] = [];
  const add = (id: string, colour: Colour, text: string, where: Pick<Chip, 'otter' | 'tile' | 'product' | 'ask'> = {}): void => void out.push({ id, colour, text, closable: false, ...where });
  for (const o of b.otters) if (o.down) add(`down.${o.id}`, 'red', t('chip.down', { name: t(o.name) }), { otter: o.id });

  const racks = b.objects.filter((o) => objectDef(cfg, o).coolDraw > 0 && volumeOf(cfg, b.stock[String(o.tile)]) > 0);
  const { cooled } = homePower(board);
  const warm = racks.filter((o) => !cooled.has(o.id));
  if (!b.raid && b.leverDown) {
    const worn = b.otters.filter((o) => !o.down && (o.hunger < cfg.day.hunger.low || o.rest === 0)).map((o) => t(o.name));
    add('lever', warm.length > 0 ? 'red' : 'yellow', worn.length > 0 ? t('chip.leverWorn', { names: worn.join(', ') }) : t('chip.lever'));
  }
  if (b.foodTold.crisis) add('crisis', 'red', t('chip.crisis', { n: Math.floor(10 * foodDays(board)) / 10 }), { product: cfg.day.food.plain });
  if (b.foodTold.short) {
    const { missing } = foodGap(board, session.sky);
    // It stands until there are some hours of food more than needed, so it does not come and go at the limit.
    add('short', 'red', missing > 0 ? t('chip.short', { n: (Math.ceil(10 * missing) / 10).toFixed(1) }) : t('chip.shortNearly'), { product: cfg.day.food.plain });
  }
  if (warm.length > 0 && !(b.raid && b.leverDown)) {
    const rack = warm.reduce((p, q) => (q.cold < p.cold ? q : p));
    add('warm', 'red', rack.cold > 0 ? t('chip.warm', { n: (rack.cold * cfg.day.freezer.warmHours).toFixed(1) }) : t('chip.warmNow'), { tile: rack.tile });
  }
  const line = homeLine(board);
  if (line.share < 1) add('power', line.warm ? 'red' : 'yellow', t('chip.power', { n: Math.floor(100 * line.share) }), { ask: 'power' });
  for (const o of b.otters) if (!o.down && o.hunger === 0) add(`starving.${o.id}`, 'red', t('chip.starving', { name: t(o.name) }), { otter: o.id });
  for (const o of b.otters) if (lockedIn(board, o)) add(`locked.${o.id}`, 'yellow', t('chip.locked', { name: t(o.name) }), { otter: o.id });
  return out;
}

/** Does it stand behind locked doors, with no way to a bed, to a rack or to food? */
function lockedIn(board: Board, o: Otter): boolean {
  const { b, cfg, d, map } = board;
  if (o.down || o.order >= 0 || b.raid || !Object.values(map.base).some((x) => x.door?.locked && !x.wrecked)) return false;
  const reach = flood(d.width, [o.y * d.width + o.x], (tile) => otterFloor(board, tile, 'auto'));
  const near = (tile: number): boolean => reach.has(tile) || FOUR.some(([dx, dy]) => reach.has(tile + dy * d.width + dx));
  return !b.objects.some((x) => (objectDef(cfg, x).bed && near(x.tile)) || (rackAt(board, x.tile) && near(x.tile)));
}
