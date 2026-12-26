/** All alarms: chips for what is true now, and a few for what has happened (docs/design/raids-screen.md, 1.8 and 2.5). */
import type { Column } from '../config';
import type { Board } from '../sim/battle/battle';
import { FOUR, footprint, objectDef } from '../sim/battle/derive';
import { beyond, crewOf, deviceStatus, engineRuns, heartOf, homeLine, homePower, lackOf, tanksOf, type DeviceStatus } from '../sim/battle/devices';
import { fuelFallsShort } from '../sim/battle/era';
import { fuelLow, readGenerator } from '../sim/battle/generator';
import { asksNothing, foodDays, foodGap, stockOf } from '../sim/battle/food';
import { volumeOf } from '../sim/battle/goods';
import { flood, jobTiles, otterFloor, rackReach } from '../sim/battle/placement';
import { digStop, homeSpot, inDigReach, isOutside, markedTiles, wayBack } from '../sim/battle/outside';
import { projectNow } from '../sim/battle/research';
import { hangsAt } from '../sim/battle/rig';
import { turnsOf } from '../sim/battle/turns';
import { canGoOut, isProvision, offDeck } from '../sim/battle/ways';
import type { DeckObject, Otter } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { killsOf } from './diary';
import { t } from './i18n';
import { allFound } from './research';
import { callFacts, callSpot } from './rescueCall';
import type { Session } from './session';
import { joinedText } from './skills';
import { spanText } from './timeWords';
import { turretHome } from './parts';
import { emptyChips } from './ammo';
import { outsideNote, shutOut } from './ammoPlace';
import { countWaits, Waits } from './waits';
import { firstChip } from './bench';

type Colour = 'red' | 'yellow' | 'green';

export interface Chip {
  id: string;
  colour: Colour;
  text: string;
  /** What a click selects: an otter, or a tile. */
  otter?: number;
  tile?: number;
  product?: string;
  /** The product that a machine's card is opened at. */
  item?: string;
  /** The window that a click opens. */
  window?: 'table';
  /** What it explains under the mouse. */
  ask?: string;
  /** A place that is no tile of the base, in tiles. */
  spot?: { x: number; y: number };
  /** It opens the window about the call for help. */
  call?: boolean;
  /** It asks to be acted on at once. */
  urgent?: boolean;
  /** Something that happened: a letter, closed by hand. */
  closable: boolean;
}

const RANK: Record<Colour, number> = { red: 0, yellow: 1, green: 2 };
/** Hours of fuel in the generator below which it is nearly empty, and from which it no longer is [for testing]. */
const NEARLY_EMPTY = { on: 5, off: 6 };
/** Working hours a machine for heavy work stands without room before a word about it. */
const STUCK_HOURS = 1;
/** Working hours for which nobody has been at a bench that empty turrets wait for, before a word about it [ops 2026-12-26, for testing]. */
const UNMADE_HOURS = 6;
/** Working hours for which ammunition lies outside the walls, with no room inside, before a word about it [Claude, for testing]. */
const OUTSIDE_HOURS = 6;
/** What a bench says of itself when nothing but an otter is lacking. */
const UNMANNED: ReadonlySet<DeviceStatus> = new Set(['noOtter', 'nobody', 'busy']);
/** While the lever is down in a raid only these stand (docs/design/raids-screen.md, 1.8.7). */
const IN_BATTLE = /^(light|raid|stopped|ammo|down\..*|bleeds\..*|rack\..*|wall|turret)$/;
const ARROWS = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];

interface Note extends Chip {
  count: number;
  amount: number;
  /** Growing with every event. */
  at: number;
  /** Does what it tells of still hold? Null for what has happened: that stays until it is closed. */
  holds: ((board: Board) => boolean) | null;
}

/** Digging in `stuck`, beside the ids of machines. */
const DIGS = -1;

export class Notes {
  /** All that stand, the most urgent first; the screen shows the first few. */
  private events: Note[] = [];
  private stamp = 0;
  /** What fell since the last word about it was closed. */
  private fallen: Record<'wall' | 'turret', number[]> = { wall: [], turret: [] };
  /** The generator was nearly empty when last looked at. */
  private low = false;
  /** The fuel would not last until the light when last looked at. */
  private lacking = false;
  /** Since when, on the colony clock, a machine has had no room for what it makes. */
  private stuck = new Map<number, number>();
  /** Why nothing marked was dug when last looked at, and when that was. */
  private digs: 'noRoom' | 'noWay' | null = null;
  private looked = -1e9;
  private unsaved = false;
  /** The raid whose result lies among the letters, or -1; `open` = its list is unfolded. */
  result = -1;
  open = false;

  clear(): void {
    this.events = [];
    this.fallen = { wall: [], turret: [] };
    this.low = false;
    this.few = false;
    this.fewToDrive = false;
    this.lacking = false;
    this.stuck.clear();
    this.unmade.clear();
    this.shut.clear();
    this.shutTold = -1;
    this.digs = null;
    this.looked = -1e9;
    this.unsaved = false;
    this.result = -1;
    this.open = false;
  }

  /** A save has worked, or not. */
  saved(ok: boolean): void {
    this.unsaved = !ok;
    if (!ok) this.add({ id: 'unsaved', colour: 'yellow', text: t('say.notSaved') }, () => this.unsaved);
  }

  close(id: string): void {
    if (id === 'all') {
      for (const one of ['result', ...this.events.map((n) => n.id)]) this.close(one);
      return;
    }
    if (id === 'result') {
      this.result = -1;
      this.open = false;
    }
    if (id === 'wall' || id === 'turret') this.fallen[id] = [];
    this.events = this.events.filter((n) => n.id !== id);
  }

  /** Takes in what happened. */
  hear(e: GameEvent, board: Board): void {
    const otter = 'otter' in e ? board.b.otters.find((o) => o.id === e.otter) : undefined;
    const name = otter ? t(otter.name) : '';
    if (e.type === 'raid.alarm') this.result = -1;
    else if (e.type === 'raid.cleared') {
      this.result = e.raid;
      this.open = false;
    }
    else if (e.type === 'structure.wrecked') {
      this.fell('wall', e.tile, board);
      if (e.mount !== '') this.fell('turret', turretHome(board, e.tile), board);
    } else if (e.type === 'fuel.empty') this.add({ id: 'dry', colour: 'red', text: t('note.dry'), tile: heartTile(board) });
    else if (e.type === 'otter.notice' && otter) this.add({ id: `${e.about}.${otter.id}`, colour: 'yellow', text: t(`note.${e.about}`, { name }), otter: otter.id });
    else if (e.type === 'food.spoiled') {
      const amount = (this.events.find((n) => n.id === 'spoiled')?.amount ?? 0) + e.amount;
      this.add({ id: 'spoiled', colour: 'green', text: t('note.spoiled', { n: amount }), product: board.cfg.day.food.plain }, null, e.amount);
    } else if (e.type === 'research.done' && !nextProject(board)) {
      const bench = board.b.objects.find((o) => objectDef(board.cfg, o).device?.researches);
      this.add({ id: `found.${e.project}`, colour: 'green', text: t('note.found', { project: t(`project.${e.project}`) }), tile: bench?.tile });
    } else if (e.type === 'rescue.joined' && otter) {
      const { key, values } = joinedText(otter);
      const said = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, t(v)]));
      this.add({ id: 'crew', colour: 'green', text: `${t(key, said)}\n${t('note.tape')}`, otter: otter.id });
    } else if (e.type === 'module.joined') this.add({ id: 'module', colour: 'green', text: t('note.joined', { before: Math.floor(e.before), after: Math.floor(e.after) }), tile: middle(board) });
    else if (e.type === 'module.closed') this.add({ id: 'module', colour: 'green', text: t('note.closed'), tile: middle(board) });
  }

  /** One word for all that fell, until each of them stands again. */
  private fell(id: 'wall' | 'turret', tile: number, board: Board): void {
    const wrecked = (is: Board, at: number): boolean => (id === 'wall' ? is.map.base : is.map.mount)[String(at)]?.wrecked === true;
    this.fallen[id] = [...this.fallen[id].filter((at) => at !== tile && wrecked(board, at)), tile];
    const n = this.fallen[id].length;
    this.add({ id, colour: 'red', text: n > 1 ? t(`note.${id}s`, { n }) : t(`note.${id}`), tile });
  }

  private add(note: Omit<Chip, 'closable'>, holds: Note['holds'] = null, amount = 0): void {
    const old = this.events.find((n) => n.id === note.id);
    const next: Note = { ...note, closable: true, count: (old?.count ?? 0) + 1, amount: (old?.amount ?? 0) + amount, at: ++this.stamp, holds };
    this.events = [next, ...this.events.filter((n) => n !== old)].sort((p, q) => RANK[p.colour] - RANK[q.colour] || q.at - p.at);
  }

  /** Every chip that stands now, in the fixed order. */
  chips(session: Session, board: Board): Chip[] {
    // What has happened stays until it is closed by hand (docs/DECISIONS.md, 2026-12-25, addendum 39).
    this.events = this.events.filter((n) => n.holds === null || n.holds(board));
    const fight = board.b.raid !== null && board.b.leverDown;
    const shown = <T extends Chip>(all: T[]): T[] => (fight ? all.filter((c) => IN_BATTLE.test(c.id)) : all);
    const r = board.b.records[this.result];
    const result: Chip[] = r ? [{ id: 'result', colour: r.wallsWrecked + r.turretsWrecked + r.downed.length > 0 ? 'yellow' : 'green', text: t('note.result', { n: killsOf(r) }), closable: true }] : [];
    return [...shown(this.states(session, board)), ...shown(result), ...shown(this.events)];
  }

  /** Hours in the generator are few, and it runs or soon has to. */
  private nearlyEmpty({ b, cfg }: Board, store: number, toDark: number, hour: number): boolean {
    const matters = b.travel.phase === 'moving' || toDark < cfg.era.noticeHours * hour;
    this.low = matters && store < (this.low ? NEARLY_EMPTY.off : NEARLY_EMPTY.on);
    return this.low;
  }

  /** Is there fuel for less than a day of running, as of the last look? */
  private few = false;
  /** And does it drive on fuel for less than a day of driving, as of the last look? */
  private fewToDrive = false;

  /** Will the fuel not last until the light? The line at the top of the screen asks here too. */
  fuelShort(session: Session, board: Board): boolean {
    this.lacking = fuelFallsShort(board, session.sky, this.lacking);
    return this.lacking;
  }

  /** Machines for heavy work, and the rig, that have had no room for an hour of the working day. */
  private noRoom(session: Session, board: Board): DeckObject[] {
    const { b, cfg } = board;
    const now = session.world.clock.tick;
    const { hour } = session.sky;
    const heavy = b.objects.filter((o) => objectDef(cfg, o).device?.heavy || objectDef(cfg, o).onHull);
    for (const o of heavy) {
      if (hour < cfg.time.workFrom || hour >= cfg.time.workTo || deviceStatus(board, o) !== 'noRoom') this.stuck.delete(o.id);
      else if (!this.stuck.has(o.id)) this.stuck.set(o.id, now);
    }
    return heavy.filter((o) => now - (this.stuck.get(o.id) ?? now) >= STUCK_HOURS * session.hourTicks);
  }

  /** What empty turrets wait for while nobody is at a bench for it. */
  private unmade = new Waits<string>();

  /** The ammunition that empty turrets have been waiting for in vain, for want of an otter at the bench and of nothing else. */
  private nobodyMakes(session: Session, board: Board): string[] {
    const { b, cfg } = board;
    const { urgent } = turnsOf(board);
    const idle = (item: string): boolean => {
      const benches = b.objects.filter((o) => objectDef(cfg, o).device?.makes.includes(item));
      return !benches.some((o) => crewOf(board, o)) && benches.some((o) => UNMANNED.has(deviceStatus(board, o)));
    };
    const waits = Object.keys(urgent).filter((item) => (urgent[item] ?? 0) > 0 && idle(item));
    this.unmade.look(session, waits);
    return waits.filter((item) => this.unmade.long(session, item, UNMADE_HOURS));
  }

  /** Ammunition that lies outside the walls with no room for it inside, and the number of raids there had been when that was told last. */
  private shut = new Waits<string>();
  private shutTold = -1;

  /** Tells of it once between two raids at most, and not beside another word about ammunition [ops 2026-12-26, for testing]. */
  private lookOutside(session: Session, board: Board, alone: boolean): void {
    const items = shutOut(board);
    this.shut.look(session, items);
    const raids = board.b.records.length;
    if (!alone || raids === this.shutTold || !items.some((item) => this.shut.long(session, item, OUTSIDE_HOURS))) return;
    this.shutTold = raids;
    this.add({ id: 'outside', colour: 'yellow', ...outsideNote(board, items) }, (now) => shutOut(now).length > 0);
  }

  /**
   * Why what is marked outside has not been dug for an hour of the working day although otters may go out: no room on the
   * deck for one more load, or no way there (docs/design/work-goods-building.md, 5.13).
   */
  private digStuck(session: Session, board: Board): 'noRoom' | 'noWay' | null {
    const { cfg } = board;
    const now = session.world.clock.tick;
    const { hour } = session.sky;
    // It is a way over the whole ground for each otter: a look every now and then will do.
    if (now >= this.looked && now - this.looked < session.hourTicks / 10) return now - (this.stuck.get(DIGS) ?? now) >= STUCK_HOURS * session.hourTicks ? this.digs : null;
    this.looked = now;
    this.digs = hour < cfg.time.workFrom || hour >= cfg.time.workTo ? null : digStop(board);
    if (!this.digs) this.stuck.delete(DIGS);
    else if (!this.stuck.has(DIGS)) this.stuck.set(DIGS, now);
    return now - (this.stuck.get(DIGS) ?? now) >= STUCK_HOURS * session.hourTicks ? this.digs : null;
  }

  /**
   * What is true now, in the fixed order of docs/design/raids-screen.md, 1.8.1: the dark era, the raid, otters down, the
   * lever, fuel, food, cold racks and power, the otters, the rest. What to do about the dark itself stands in the line at
   * the top of the screen.
   */
  private states(session: Session, board: Board): Chip[] {
    const { b, cfg, config } = board;
    const { sky, hourTicks: hour } = session;
    countWaits(session, board);
    const heart = heartTile(board);
    const out: Chip[] = [];
    const add = (id: string, colour: Colour, text: string, where: Omit<Chip, 'id' | 'colour' | 'text' | 'closable'> = {}): void => void out.push({ id, colour, text, closable: false, ...where });
    if (sky.dark && sky.toLight <= cfg.era.warningHours * hour) add('light', 'green', t('chip.light', { n: Math.ceil(sky.toLight / config.tickRate) }), { tile: heart });
    if (b.raid) {
      const { dirX, dirY, index } = b.raid;
      const arrow = ARROWS[(Math.round((4 * Math.atan2(dirY, dirX)) / Math.PI) + 8) % 8] as string;
      const record = b.records[index];
      const text = record && record.contactTick >= 0 ? t('chip.raidLeft', { arrow, left: b.monsters.length, count: record.count }) : t('chip.raid', { arrow });
      // The lever is at the generator. One that has stopped leaves nothing over; its own line tells that.
      add('raid', 'red', b.leverDown || !b.fuel.running ? text : `${text}\n${t('chip.unarmed')}`, { tile: heart, urgent: !b.leverDown, ...(b.leverDown ? { ask: 'raid' } : {}) });
    }
    for (const { id, text, ...at } of emptyChips(board, this.nobodyMakes(session, board))) add(id, b.raid ? 'red' : 'yellow', text, at);
    this.lookOutside(session, board, out.every((x) => !x.id.startsWith('ammo')));
    const first = firstChip(board, session.world.clock);
    // Where the ammunition waits for the same machine, its own notice says so already.
    if (first && !out.some((x) => x.id === `ammo.${first.def}`)) add('first', 'yellow', first.text, { tile: first.tile });
    for (const o of b.otters) if (o.down) add(`down.${o.id}`, 'red', t(o.bleeding > 0 ? 'chip.downBleeds' : 'chip.down', { name: t(o.name) }), { otter: o.id });
    for (const o of b.otters) if (!o.down && o.bleeding > 0) add(`bleeds.${o.id}`, 'red', t('chip.bleeds', { name: t(o.name) }), { otter: o.id });

    const racks = b.objects.filter((o) => objectDef(cfg, o).coolDraw > 0 && volumeOf(cfg, b.stock[String(o.tile)]) > 0);
    const { cooled } = homePower(board);
    const warm = racks.filter((o) => !cooled.has(o.id));
    if (!b.raid && b.leverDown) {
      const worn = b.otters.filter((o) => !o.down && (o.hunger < cfg.day.hunger.low || o.rest === 0)).map((o) => t(o.name));
      add('lever', warm.length > 0 ? 'red' : 'yellow', worn.length > 0 ? t('chip.leverWorn', { names: worn.join(', ') }) : t('chip.lever'), { tile: heart });
    }
    // A stopped generator says all there is to say about its fuel.
    this.few = fuelLow(board, this.few);
    // On the road the engine burns as well; at a stop that word goes, for a base that stands and pumps lacks nothing [ops
    // 2026-12-26]. In the dark the count of the hours to the light speaks instead.
    this.fewToDrive = !sky.dark && engineRuns(board) && fuelLow(board, this.fewToDrive, true);
    // The hours that the card tells too.
    const left = readGenerator(board).hours.store;
    if (!b.fuel.running) add('stopped', 'red', stoppedText(board), { tile: heart, urgent: true });
    else if (this.nearlyEmpty(board, left, sky.dark ? 0 : sky.toDark, hour)) add('low', 'yellow', t('chip.low', { n: Math.floor(left) }), { tile: heart });
    else if (this.few || this.fewToDrive) add('fuelLow', 'yellow', t(this.few ? 'chip.fuelLow' : 'chip.fuelLowDriving'), { tile: heart });
    if (b.foodTold.crisis) add('crisis', 'red', t('chip.crisis', { n: Math.floor(10 * foodDays(board)) / 10 }), { product: cfg.day.food.plain });
    if (b.foodTold.short) {
      const { missing } = foodGap(board, sky);
      // It stands until there are some hours of food more than needed, so it does not come and go at the limit.
      add('short', 'red', missing > 0 ? t('chip.short', { n: Math.ceil(10 * missing) / 10 }) : t('chip.shortNearly'), { product: cfg.day.food.plain });
    }
    const idle = idleStove(board);
    if (idle >= 0) add('cook', 'yellow', t('chip.cook'), { tile: idle });
    if (warm.length > 0) {
      const rack = warm.reduce((p, q) => (q.cold < p.cold ? q : p));
      add('warm', 'red', rack.cold > 0 ? t('chip.warm', { n: (rack.cold * cfg.day.freezer.warmHours).toFixed(1) }) : t('chip.warmNow'), { tile: rack.tile });
    }
    if (b.travel.phase === 'moving' || (cfg.era.on && (sky.dark || sky.toDark <= cfg.era.noticeHours * hour))) {
      // A few pieces are not worth a word.
      const cut = Object.keys(cfg.items).filter((item) => isProvision(board, item)).map((item) => ({ item, ...beyond(board, item) })).filter(({ item, amount }) => amount * (cfg.items[item]?.volume ?? 1) >= cfg.day.racks.least);
      if (cut.length > 0) add('beyond', 'yellow', t('chip.beyond', { goods: cut.map(({ item, amount }) => `${t(`item.${item}`)} ${amount}`).join(', ') }), { tile: cut[0]?.tile });
    }
    const line = homeLine(board);
    if (line.share < 1 && b.fuel.running) add('power', line.warm ? 'red' : 'yellow', t('chip.power', { n: Math.floor(100 * line.share) }), { ask: 'power', tile: heart });
    for (const o of b.otters) if (!o.down && o.hunger === 0) add(`starving.${o.id}`, 'red', t('chip.starving', { name: t(o.name) }), { otter: o.id });
    // Without any rack there is nothing to have no way to: the first steps ask for one.
    const gear = b.objects.some((o) => objectDef(cfg, o).gearRack);
    const reach = rackReach(board);
    for (const o of b.otters) {
      if (lockedIn(board, o)) add(`locked.${o.id}`, 'yellow', t('chip.locked', { name: t(o.name) }), { otter: o.id });
      else if (gear && !o.down && (isOutside(board, o) ? homeSpot(board, o) < 0 : !reach.has(o.y * board.d.width + o.x) && wayBack(board, o) < 0)) add(`rack.${o.id}`, b.raid ? 'red' : 'yellow', t('chip.rack', { name: t(o.name) }), { otter: o.id });
    }
    if (!b.raid) {
      const holes = Object.keys(board.map.base).map(Number).filter((tile) => board.d.outer[tile] === 1 && board.map.base[String(tile)]?.wrecked);
      if (holes.length > 0) add('holes', 'yellow', t('chip.holes', { n: holes.length }), { tile: holes[0] });
    }
    // What hangs on the hull is clicked where it hangs.
    const placeOf = (o: DeckObject): number => (objectDef(cfg, o).onHull ? hangsAt(board, o) : o.tile);
    for (const o of this.noRoom(session, board)) add(`stuck.${o.id}`, 'yellow', t(!objectDef(cfg, o).onHull ? 'chip.stuck' : tanksOf(board).length > 0 ? 'chip.tanksFull' : 'chip.noTank', { name: t(`thing.${o.def}`) }), { tile: placeOf(o) });
    const digs = this.digStuck(session, board);
    if (digs) add('stuck.dig', 'yellow', t(digs === 'noRoom' ? 'chip.stuck' : 'chip.noWay', { name: t('column.mining') }), { tile: markedTiles(board)[0] });
    const call = callFacts(session, board);
    if (call?.left != null) add('call', 'yellow', t('chip.call', { drive: spanText(call.drive), left: spanText(call.left) }), { spot: callSpot(board) ?? undefined, call: true });
    if (b.rescue.signal?.phase === 'open') add('freed', 'yellow', t('chip.freed'));
    const next = nextProject(board);
    if (next) add('next', 'yellow', t('chip.next', { project: t(`project.${next.last}`) }), { tile: next.tile });
    return out;
  }
}

/** The bench at which the player has to choose again after a project is done, and that project; null while one is chosen or none is left. */
function nextProject(board: Board): { tile: number; last: string } | null {
  const bench = board.b.objects.find((o) => objectDef(board.cfg, o).device?.researches);
  const last = board.b.research.done.at(-1);
  return bench && last !== undefined && projectNow(board) === '' && !allFound(board) ? { tile: bench.tile, last } : null;
}

/**
 * The stove when nobody has told it to cook although there is something to cook (director, 2026-12-26), or -1. A dish that
 * is laid aside and a stove that is switched off are the player's own choice; preserved meals are not cooked and do not count.
 */
function idleStove(board: Board): number {
  const { b, cfg } = board;
  if (b.raid || b.leverDown) return -1;
  for (const o of b.objects) {
    const { device } = objectDef(cfg, o);
    if (!device?.dishes || !o.on) continue;
    if (device.makes.some((dish) => !asksNothing(board, dish) || b.targets[dish]?.paused || stockOf(board, dish) > 0)) return -1;
    if (lackOf(board, o, cfg.day.food.plain) === '') return o.tile;
  }
  return -1;
}

/** Why the generator stands still. When it waits for raw fuel by the player's choice while refined fuel lies in the base, that is told [ops, 2026-12-26]. */
function stoppedText(board: Board): string {
  const { choice, fuels, startable } = readGenerator(board);
  const left = fuels.filter((x) => !x.brought).reduce((sum, x) => sum + x.elsewhere, 0);
  const waits = choice === 'rawOnly' && !startable && left > 0 && !fuels.some((x) => x.brought && x.elsewhere > 0);
  return waits ? t('chip.stoppedRaw', { n: left }) : t('chip.stopped');
}

/** The generator, where the lever and all power come from. */
export function heartTile(board: Board): number | undefined {
  return heartOf(board)?.tile;
}

/** The middle of the newest module. */
function middle(board: Board): number {
  const { joined, deck } = board.b;
  const at = joined[joined.length - 1] ?? deck;
  const half = Math.floor(deck.size / 2);
  return (at.y + half) * board.d.width + at.x + half;
}

/**
 * Do locked doors alone keep it from every bed, or from all food, or from all the work it may do
 * (docs/design/work-goods-building.md, 12.7)? What is nowhere aboard is not behind a door.
 */
function lockedIn(board: Board, o: Otter): boolean {
  const { b, cfg, d, map } = board;
  const here = o.y * d.width + o.x;
  // Whoever is outside always gets in (src/sim/battle/ways.ts).
  if (o.down || isOutside(board, o) || (o.order >= 0 && o.order !== here) || b.raid || !Object.values(map.base).some((x) => x.door?.locked && !x.wrecked)) return false;
  const does = (column: Column): boolean => o.marks[column] !== 'never';
  const out = canGoOut(board);
  const dug = does('mining') && out ? markedTiles(board) : [];
  const reach = (mode: 'auto' | 'ordered') => {
    const ground = (tile: number): boolean => out && offDeck(board, tile) && d.outWalk[tile] === 1 && inDigReach(board, tile);
    const tiles = flood(d.width, [here], (tile) => otterFloor(board, tile, mode) || ground(tile));
    return (tile: number): boolean => tiles.has(tile) || FOUR.some(([dx, dy]) => tiles.has(tile + dy * d.width + dx));
  };
  const [shut, open] = [reach('auto'), reach('ordered')];
  const cut = (places: number[]): boolean => places.some(open) && !places.some(shut);
  const things = (is: (x: DeckObject) => boolean): number[] => b.objects.filter(is).flatMap((x) => footprint(objectDef(cfg, x), x.tile, x.turned, d.width));
  const food = Object.keys(b.stock).filter((key) => Object.keys(cfg.day.items).some((item) => (b.stock[key]?.[item] ?? 0) > 0));
  const work = [
    ...dug,
    ...things((x) => {
      const def = objectDef(cfg, x);
      return (def.device !== null && def.device.column !== '' && does(def.device.column)) || (def.rackVolume + def.tankVolume > 0 && does('hauling'));
    }),
    ...(does('construction') ? b.jobs.flatMap((j) => jobTiles(board, j)) : []),
    ...(does('growing') ? Object.keys(b.crops).map(Number) : []),
  ];
  return cut(things((x) => objectDef(cfg, x).bed)) || cut(food.map(Number)) || cut(work);
}
