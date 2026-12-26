/**
 * Devices and the power they share: the rig, smelters, stoves, freezer racks; and the fuel in the generator and in the tanks
 * it is kept in: how much there is, how long it lasts, and when it is brought. What burns it: ./generator.ts
 * (docs/design/power-research-craft-skills.md, 1 to 5).
 */
import type { BattleConfig, DeviceDef } from '../../config';
import type { TileIndex } from '../map/types';
import { at, changed, counted, counting, nobodyMay, type Battle, type Board } from './battle';
import { calendarTick, dayTicks, hourTicks, skyAt, takesWork } from './calendar';
import { addedModules, footprint, frontOf, objectDef, roomAt } from './derive';
import { cropPower } from './crops';
import { asksNothing, inOrder, owed, tickOff, wanted } from './food';
import { amountOf, atHand, available, change, fits, fuelWorth, hauls, inTheTray, inside, lay, objectAt, objectBusy, promised, putDown, room, rooted, total, trayRoom, volumeOf } from './goods';
import { lentAll, leastShare, shareFor, turnsOf } from './turns';
import { leaveWork } from './jobs';
import { workSpeed } from './needs';
import { otterFloor } from './placement';
import { isOpen, projectNow, study } from './research';
import { groundBefore, overField } from './rig';
import { practise } from './skills';
import { fieldKey } from './terrain';
import { outputOf, tierOf } from './tier';
import { isBound } from './travel';
import type { DeckObject, Goods, Otter } from './types';
import { FAR, canGoOut, onTheRoad, placeTiles, reachOf, seatsOf, sidesOf } from './ways';

/** Why a device works or stands still. */
export type DeviceStatus = 'working' | 'leverDown' | 'off' | 'notAnchored' | 'beingMoved' | 'noInput' | 'plansFirst' | 'noProject' | 'noKitchen' | 'noRoom' | 'enough' | 'noOtter' | 'busy' | 'nobody' | 'noWay' | 'noPower';

/**
 * Volume of a kind that a device has made and nobody has fetched. Each kind has the tray to itself.
 */
export function trayVolume(cfg: BattleConfig, device: DeviceDef, o: DeckObject, item = o.makes): number {
  return item === device.takes?.item ? 0 : amountOf(o.holds, item) * (cfg.items[item]?.volume ?? 0);
}

/** The otter that holds the place at a device, on its way there included. */
export function crewOf(g: Board, o: DeckObject): Otter | undefined {
  return g.b.otters.find((x) => x.device === o.id);
}

/** Does it stand there and work? */
function atWork(g: Board, x: Otter): boolean {
  return x.haul === null && x.cost === 0 && x.since >= 0 && at(g, x) === x.post;
}

/** What a device uses up for the piece it makes, and how much of each kind. */
export function inputsOf(device: DeviceDef, makes: string): { item: string; per: number }[] {
  const takes = device.recipes?.[makes]?.takes;
  if (takes) return Object.keys(takes).map((item) => ({ item, per: takes[item] ?? 0 }));
  return device.takes ? [device.takes] : [];
}

/** Pieces of a product that come out of a device at a time. */
export function batchOf(cfg: BattleConfig, makes: string): number {
  for (const { device } of Object.values(cfg.objects)) if (device?.recipes?.[makes]) return device.recipes[makes]?.gives ?? 1;
  return 1;
}

/** Whole batches that it takes for so many pieces. */
export function batchesFor(cfg: BattleConfig, makes: string, pieces: number): number {
  return Math.ceil(pieces / batchOf(cfg, makes));
}

/**
 * What this device uses up for its next piece. Where a recipe can be made in two ways, it is the first as long as there is
 * enough for it aboard; a piece that is begun is made of what lies in the tray for it.
 */
export function inputsNow(g: Board, o: DeckObject, makes: string): { item: string; per: number }[] {
  const { device } = objectDef(g.cfg, o);
  if (!device) return [];
  const recipe = device.recipes?.[makes];
  if (!recipe?.or) return inputsOf(device, makes);
  const { or } = recipe;
  const there = (way: Goods): boolean => Object.keys(way).every((item) => stockFor(g, o, item) >= (way[item] ?? 0));
  const second = o.progress > 0 && o.makes === makes ? inTheTray(o, recipe) === or : !there(recipe.takes) && there(or);
  const takes = second ? or : recipe.takes;
  return Object.keys(takes).map((item) => ({ item, per: takes[item] ?? 0 }));
}

/** How much of an item is a device's to use for a product, with what lies in its tray: what the line of plans leaves to it (./turns.ts). */
export function leftFor(g: Board, o: DeckObject, input: { item: string; per: number }, makes: string): number {
  return shareFor(g, o, input.item, makes, stockFor(g, o, input.item));
}

/** What lies free of an item or is handed on, and what is in the device already or on its way there. */
export function stockFor(g: Board, o: DeckObject, item: string): number {
  const place = { at: 'object', id: o.id } as const;
  return atHand(g, item) + lentAll(g, item) - Math.max(0, available(g, place, item)) + inside(g, o, item) + promised(g, place, item, 'in');
}

/** For how many pieces the other goods they take are there, besides `item`. */
export function matchedBy(g: Board, o: DeckObject, makes: string, item: string): number {
  return Math.min(...inputsNow(g, o, makes).filter((x) => x.item !== item).map((x) => Math.floor(stockFor(g, o, x.item) / x.per)), Infinity);
}

/** What one piece lacks: nothing (null) when it is in the device or lies free. For a plan even a piece that is begun is put aside; its work is kept. */
function lacks(g: Board, o: DeckObject, item: string): 'noInput' | 'plansFirst' | null {
  const inputs = inputsNow(g, o, item);
  // What is in the piece it is at is its own, whatever the plans need: no need to go through the line for that.
  if (item === o.makes && rooted(g, o) && inputs.every((input) => inside(g, o, input.item) >= input.per)) return null;
  const all = inputs.map((input) => stockFor(g, o, input.item));
  if (inputs.some((input, i) => (all[i] as number) < input.per)) return 'noInput';
  // The line is the dear question: mostly there is enough for the plans and the piece.
  return inputs.some((input, i) => leastShare(g, input.item, item, all[i] as number) < input.per && shareFor(g, o, input.item, item, all[i] as number) < input.per) ? 'plansFirst' : null;
}

/**
 * A piece that was begun, and out of which something was taken, is given up when what it lacks is not kept for it: the
 * bench has something else to do. It comes from saves of the time when plans took steel out of a piece.
 */
export function givesUp(g: Board, o: DeckObject): boolean {
  const { device } = objectDef(g.cfg, o);
  if (!device?.recipes || device.dishes || o.progress === 0 || rooted(g, o)) return false;
  const { left, parts } = turnsOf(g);
  const kept = parts[o.makes] ?? left;
  return inputsNow(g, o, o.makes).some((input) => amountOf(kept, input.item) < input.per);
}

/** The kind of goods a device has too little of for the piece it would make, or ''. */
export function lackOf(g: Board, o: DeckObject, makes: string): string {
  return (inputsNow(g, o, makes).find((input) => stockFor(g, o, input.item) < input.per)?.item) ?? '';
}

/** Does the room it stands in let it begin such a piece? */
export function roomFor(g: Board, o: DeckObject, item: string): boolean {
  const room = objectDef(g.cfg, o).device?.recipes?.[item]?.room;
  return room === undefined || roomAt(g.d, o.tile)?.use === room;
}

/**
 * What a device would make next: the piece that is begun or that somebody has set out to make, else the first of its
 * products that is wanted and for which everything is there: what plans wait for before all others, then at a bench the
 * orders in their line, at a stove the dishes as they are listed. In the line one further back takes nothing that one
 * before it lacks, unless that is made of it. '' = nothing, and why; `for` = the product that this is about.
 */
export function nextPiece(g: Board, o: DeckObject): Next {
  return counting(g, () => counted(g, `next ${o.id}`, () => pieceFor(g, o)));
}

interface Next {
  item: string;
  for: string;
  why: 'enough' | 'noInput' | 'plansFirst' | 'noProject' | 'noKitchen' | null;
}

function pieceFor(g: Board, o: DeckObject): Next {
  const device = objectDef(g.cfg, o).device as DeviceDef;
  if (device.researches) return { item: '', for: '', why: projectNow(g) === '' ? 'noProject' : null };
  if ((o.progress > 0 && !givesUp(g, o)) || (device.dishes ? crewOf(g, o) && roomFor(g, o, o.makes) : !device.picks && wanted(g, o.makes))) return { item: o.makes, for: o.makes, why: lacks(g, o, o.makes) };
  if (!device.picks) return { item: '', for: o.makes, why: 'enough' };
  const open = device.makes.filter((item) => isOpen(g, item) && wanted(g, item) && roomFor(g, o, item));
  const due = turnsOf(g).products.filter((item) => open.includes(item));
  const first = [...due, ...open.filter((item) => !due.includes(item) && owed(g, item) > 0)];
  let why: { for: string; why: 'noInput' | 'plansFirst' } | null = null;
  const orders = open.filter((x) => !first.includes(x));
  const kept = new Set<string>();
  for (const item of [...first, ...(device.dishes ? orders : inOrder(g, orders))]) {
    const inputs = inputsNow(g, o, item);
    const lack = lacks(g, o, item);
    if (!lack && (kept.has(item) || !inputs.some((input) => kept.has(input.item)))) return { item, for: item, why: null };
    if (lack) why ??= { for: item, why: lack };
    if (!device.dishes && !first.includes(item)) for (const input of inputs) if (leftFor(g, o, input, item) < input.per) kept.add(input.item);
  }
  const elsewhere = why ? undefined : device.makes.find((item) => isOpen(g, item) && wanted(g, item));
  return { item: '', ...(why ?? (elsewhere ? { for: elsewhere, why: 'noKitchen' } : { for: o.makes, why: 'enough' })) };
}

/** A device that takes what is wanted turns to it, unless a piece is begun. */
export function choose(g: Battle, o: DeckObject): void {
  const { device } = objectDef(g.cfg, o);
  if (!device?.picks) return;
  if (o.progress > 0) return;
  const { item } = nextPiece(g, o);
  if (item === '' || item === o.makes) return;
  o.makes = item;
  changed(g);
}

/**
 * The status, leaving aside whether an otter is there to work it. `noInput` comes last: everything else is fine, and
 * its tray does not hold enough for the next piece.
 */
export function readiness(g: Board, o: DeckObject): DeviceStatus {
  return counting(g, () => counted(g, `ready ${o.id}`, () => stateOf(g, o)));
}

function stateOf(g: Board, o: DeckObject): DeviceStatus {
  const { device } = objectDef(g.cfg, o);
  if (!device) return 'working';
  if (g.b.leverDown) return 'leverDown';
  if (!o.on) return 'off';
  if (device.runs === 'anchored' && g.b.travel.phase !== 'anchored') return 'notAnchored';
  if (objectBusy(g, o)) return 'beingMoved';
  const next = nextPiece(g, o);
  if (next.why === 'enough' || next.why === 'noProject' || next.why === 'noKitchen') return next.why;
  if (device.outVolume > 0 && device.outVolume - trayVolume(g.cfg, device, o, next.item || o.makes) < (g.cfg.items[next.item || o.makes]?.volume ?? 0) * batchOf(g.cfg, next.item || o.makes)) return 'noRoom';
  // A dish is laid down at once, so there has to be a place for it somewhere.
  if (device.dishes && next.item && !fits(g, next.item, 1)) return 'noRoom';
  if (next.why) return next.why;
  return inputsNow(g, o, next.item).some((input) => inside(g, o, input.item) < input.per) ? 'noInput' : 'working';
}

/** Can somebody sit down at it now? What it lacks he brings himself. */
export function placeOffered(g: Board, o: DeckObject): boolean {
  const status = readiness(g, o);
  if (status === 'noInput' ? nextPiece(g, o).why !== null : status !== 'working') return false;
  return homePower(g, o).powered.has(o.id);
}

/**
 * May this kind of what a device has made, or a tank holds, be fetched? In lots; all of it once the device stands still or
 * its otter has left. What the otter at a bench brings together for its next piece stays there, also when the bench could
 * make it itself, such as the components of a mortar.
 */
export function lotReady(g: Board, o: DeckObject, item: string): boolean {
  const { device, tankVolume } = objectDef(g.cfg, o);
  if (!device && tankVolume === 0) return true;
  if (device && item !== o.makes && inputsNow(g, o, o.makes).some((input) => input.item === item) && crewOf(g, o) && nextPiece(g, o).item === o.makes) return false;
  // What somebody is on the way for does not count: else the next one picks up what is made meanwhile, piece by piece.
  const free = available(g, { at: 'object', id: o.id }, item) * (g.cfg.items[item]?.volume ?? 0);
  return (device && item !== o.makes) || free >= g.cfg.goods.lotVolume || (device !== null && !runsOn(g, o));
}

/** Is a device at work, or its otter only away for a moment? */
function runsOn(g: Board, o: DeckObject): boolean {
  return objectDef(g.cfg, o).device?.crewed ? crewOf(g, o) !== undefined : readiness(g, o) === 'working';
}

/** The tiles that touch a device with a whole side. */
function besideOf(g: Board, o: DeckObject): TileIndex[] {
  return sidesOf(g, footprint(objectDef(g.cfg, o), o.tile, o.turned, g.d.width));
}

/** Are some of those who may do this work on duty now, and has every one of them something else to do? */
function allBusy(g: Board, column: DeviceDef['column']): boolean {
  const may = g.b.otters.filter((x) => !x.down && column !== '' && x.marks[column] !== 'never' && takesWork(g.config, g.b, g.clock, x));
  return may.length > 0 && may.every((x) => x.job >= 0 || x.device >= 0 || x.plot >= 0 || x.dig !== null || x.haul !== null || x.care !== null);
}

/** Does somebody get to the place before it, and does nobody lie there? */
function frontFree(g: Board, o: DeckObject): boolean {
  const front = frontOf(objectDef(g.cfg, o), o, g.d.width);
  if (!front) return true;
  return !g.b.otters.some((x) => x.down && at(g, x) === front.tile) && g.b.otters.some((x) => !x.down && reachOf(g, x).of(front.tile) < FAR);
}

/** What stands before everything else that could be said of a device. */
const FIRST: ReadonlySet<DeviceStatus> = new Set(['leverDown', 'off', 'notAnchored', 'beingMoved']);

/**
 * The one thing a device says about itself, the first that fits (docs/design/raids-screen.md, 1.9.7): nothing to make it
 * from, enough of it, no room, nobody at it, no power.
 */
export function deviceStatus(g: Board, o: DeckObject): DeviceStatus {
  const status = readiness(g, o);
  const { device } = objectDef(g.cfg, o);
  if (!device || FIRST.has(status)) return status;
  // Beside a stopped generator nothing else matters.
  if (!g.b.fuel.running && device.draw > 0) return 'noPower';
  if (!device.researches) {
    const lack = device.makes.filter((item) => (device.picks ? isOpen(g, item) : item === o.makes)).map((item) => lacks(g, o, item));
    // One that makes several things and is to make none of them lacks nothing: it rests.
    const none = device.picks && status === 'enough' && device.makes.every((item) => asksNothing(g, item) || g.b.targets[item]?.paused);
    if (!none && lack.every((x) => x === 'noInput')) return 'noInput';
  }
  if (status === 'enough' || status === 'noKitchen' || status === 'noRoom' || status === 'plansFirst' || status === 'noProject') return status;
  if (nextPiece(g, o).why === 'noInput') return 'noInput';
  const there = !device.crewed || g.b.otters.some((x) => x.device === o.id && atWork(g, x));
  if (!there && device.column !== '' && nobodyMay(g, device.column)) return 'nobody';
  if (!there && !frontFree(g, o)) return 'noWay';
  if (!there) return device.researches && allBusy(g, device.column) ? 'busy' : 'noOtter';
  if (device.draw > 0 && !homePower(g, o).powered.has(o.id)) return 'noPower';
  return status === 'working' ? 'working' : 'noOtter';
}

export interface HomePower {
  /** What the freezer racks take first, and which of them get it. */
  cooling: number;
  cooled: Set<number>;
  /** What the lamps over the crops take then, and which tiles are lit. */
  growing: number;
  lit: Set<TileIndex>;
  /** What the running devices would like to draw. */
  demand: number;
  /** The share of it they get, 0-1: all of them slow down alike. */
  share: number;
  /** The devices that get power; those that began last go without when the share would be too small. */
  powered: Set<number>;
}

/** The freezer racks first, then the lamps over the crops, the devices from what is left [director]. With the lever down all of it goes to the turrets. */
export function homePower(g: Board, asking?: DeckObject): HomePower {
  return counting(g, () => counted(g, `power ${asking?.id ?? -1}`, () => powerFor(g, asking)));
}

/** What comes before all else: the freezer racks that get power. */
export function coldRacks(g: Board): Pick<HomePower, 'cooling' | 'cooled'> {
  const { cfg, b } = g;
  const out = { cooling: 0, cooled: new Set<number>() };
  if (b.leverDown) return out;
  let left = outputOf(g);
  const racks = b.objects.filter((o) => objectDef(cfg, o).coolDraw > 0);
  if (racks.length > 0) {
    const far = fromHeart(g);
    for (const o of racks.sort((p, q) => far(p.tile) - far(q.tile) || p.tile - q.tile)) {
      const { coolDraw } = objectDef(cfg, o);
      if (coolDraw > left) continue;
      left -= coolDraw;
      out.cooling += coolDraw;
      out.cooled.add(o.id);
    }
  }
  return out;
}

/** Which crops have light now: what `homePower` says of them, without asking what the machines are at. */
export function litCrops(g: Board): Set<TileIndex> {
  if (g.b.leverDown) return new Set();
  return cropPower(g, Math.max(0, outputOf(g) - coldRacks(g).cooling)).lit;
}

function powerFor(g: Board, asking?: DeckObject): HomePower {
  const { cfg, b } = g;
  const out: HomePower = { cooling: 0, cooled: new Set(), growing: 0, lit: new Set(), demand: 0, share: 0, powered: new Set() };
  if (b.leverDown) return out;
  Object.assign(out, coldRacks(g));
  let left = Math.max(0, outputOf(g) - out.cooling);
  Object.assign(out, cropPower(g, left));
  left -= out.growing;
  const running: { id: number; draw: number; since: number }[] = [];
  for (const o of b.objects) {
    const { device } = objectDef(cfg, o);
    if (!device || device.draw <= 0) continue;
    if (!device.crewed) {
      // It never got up and sat down again: it is the last to go without.
      if (readiness(g, o) === 'working') running.push({ id: o.id, draw: device.draw, since: -1 });
      continue;
    }
    const worker = b.otters.find((x) => x.device === o.id && atWork(g, x));
    if (o === asking && !worker) running.push({ id: o.id, draw: device.draw, since: Number.POSITIVE_INFINITY });
    else if (worker && readiness(g, o) === 'working') running.push({ id: o.id, draw: device.draw, since: worker.since });
  }
  running.sort((p, q) => p.since - q.since || p.id - q.id);
  const demand = (): number => running.reduce((sum, x) => sum + x.draw, 0);
  while (running.length > 0 && left < cfg.day.leastShare * demand()) running.pop();
  out.demand = demand();
  out.share = out.demand === 0 ? (left > 0 ? 1 : 0) : Math.min(1, left / out.demand);
  for (const x of running) out.powered.add(x.id);
  return out;
}

/** The machines that would get no power. One that only waits for an otter counts as well: that is why nobody goes there. */
export function unpowered(g: Board): DeckObject[] {
  const { powered } = homePower(g);
  const waits = (o: DeckObject): boolean => ['noPower', 'noOtter'].includes(deviceStatus(g, o)) && !homePower(g, o).powered.has(o.id);
  return g.b.objects.filter((o) => !powered.has(o.id) && (objectDef(g.cfg, o).device?.draw ?? 0) > 0 && waits(o));
}

/**
 * The home power line (docs/design/power-research-craft-skills.md, 2.12): the share the machines get, those counted
 * that go without, and whether a freezer rack with food is off.
 */
export function homeLine(g: Board): { share: number; draw: number; warm: boolean } {
  const { cfg, b } = g;
  const { cooled, cooling, growing, demand } = homePower(g);
  const off = b.leverDown ? [] : unpowered(g);
  const draw = off.reduce((sum, o) => sum + (objectDef(cfg, o).device?.draw ?? 0), demand);
  const left = Math.max(0, outputOf(g) - cooling - growing);
  const warm = b.objects.some((o) => objectDef(cfg, o).coolDraw > 0 && !cooled.has(o.id) && Object.values(b.stock[String(o.tile)] ?? {}).some((n) => n > 0));
  return { share: draw === 0 || b.leverDown ? 1 : Math.min(1, left / draw), draw, warm };
}

/**
 * Puts what a device has made on the floor beside it: in lots while it runs, all of it once its otter has left or it
 * stands still (docs/design/power-research-craft-skills.md, 1.10). From there it is hauling. A lot goes on one tile, so
 * that nobody has to pick up crumbs; only a tray that is full fills up what little room is left, and when that is gone
 * too, the device stops. Floor that plans, doors, beds or steps need is no room (./goods.ts, `tileVolume`).
 */
function putOut(g: Battle, o: DeckObject, device: DeviceDef): void {
  // What it makes, and what a save has in its tray from when it took more kinds than now.
  const holds = [...device.makes, ...Object.keys(o.holds).filter((item) => trayRoom(device, item) === 0 && !device.makes.includes(item)).sort()].filter((item) => amountOf(o.holds, item) > 0);
  if (device.outVolume === 0 || holds.length === 0) return;
  const sides = besideOf(g, o);
  // One that has let go in the last tick may take the same place again without leaving it (docs/design/work-goods-building.md, 2.8).
  if (device.crewed && !crewOf(g, o) && g.b.otters.some((x) => x.lookAt === g.tick - 1 && x.device < 0 && !x.down && x.cost === 0 && seatsOf(g, o.id).includes(at(g, x)))) return;
  let floor: TileIndex[] | null = null;
  for (const item of holds) {
    // What somebody is on the way to fetch out of the tray stays there.
    let left = available(g, { at: 'object', id: o.id }, item);
    if (left < 1 || !lotReady(g, o, item)) continue;
    const volume = g.cfg.items[item]?.volume ?? 1;
    const lot = Math.floor(g.cfg.goods.lotVolume / volume);
    const beside = (floor ??= sides.filter((t) => otterFloor(g, t, 'auto') && !objectAt(g, t)));
    const fitsOn = (tile: TileIndex): number => room(g, { at: 'tile', id: tile }, item);
    const put = (tile: TileIndex, amount: number): void => {
      if (amount < 1) return;
      change(o.holds, item, -amount);
      lay(g, tile, item, amount, 1);
      changed(g);
      left -= amount;
    };
    for (const tile of beside) if (left >= lot && fitsOn(tile) >= lot) put(tile, lot);
    const full = device.outVolume - trayVolume(g.cfg, device, o, item) < volume * batchOf(g.cfg, item);
    if (item === o.makes && runsOn(g, o) && !full) continue;
    const whole = beside.find((t) => fitsOn(t) >= left);
    if (whole !== undefined) put(whole, left);
    else for (const tile of beside) put(tile, Math.min(left, fitsOn(tile)));
  }
}

/** What the rig holds itself goes on into the tanks, wherever they stand: without pipes, power or otters [director 2026-12-24]. */
function passOn(g: Battle, o: DeckObject, device: DeviceDef): void {
  for (const item of device.makes) {
    if (available(g, { at: 'object', id: o.id }, item) < 1) continue;
    // First into those that are within reach on the road.
    const near = (tank: DeckObject): boolean => onTheRoad(g, placeTiles(g, { at: 'object', id: tank.id }));
    const tanks = tanksOf(g).filter((tank) => room(g, { at: 'object', id: tank.id }, item) > 0);
    for (const tank of tanks.length > 1 ? [...tanks.filter(near), ...tanks.filter((x) => !near(x))] : tanks) {
      // What somebody is on the way to fetch stays there.
      const amount = Math.min(available(g, { at: 'object', id: o.id }, item), room(g, { at: 'object', id: tank.id }, item));
      if (amount < 1) continue;
      change(o.holds, item, -amount);
      change(tank.holds, item, amount);
      changed(g);
    }
  }
}

/** One tick of every device that runs. */
export function runDevices(g: Battle): void {
  counting(g, () => runEach(g));
}

/** Says so whenever something changes that the machines and the plans look at. */
function runEach(g: Battle): void {
  const { b, cfg } = g;
  let power: HomePower | null = null;
  for (const o of b.objects) {
    const { device } = objectDef(cfg, o);
    if (!device) continue;
    if (objectDef(cfg, o).onHull) passOn(g, o, device);
    else putOut(g, o, device);
    if (givesUp(g, o)) {
      o.progress = 0;
      changed(g);
    }
    const worker = device.crewed ? b.otters.find((x) => x.device === o.id && atWork(g, x)) : undefined;
    if ((device.crewed && !worker) || readiness(g, o) !== 'working') continue;
    if (device.draw > 0) {
      power ??= homePower(g);
      if (!power.powered.has(o.id)) continue;
    }
    choose(g, o);
    const skill = device.column === '' ? '' : cfg.skills.columns[device.column];
    const speed = (worker ? workSpeed(g, worker, skill) : 1) * roomFactor(g, o) * groundFactor(g, device, o) * (device.draw > 0 ? (power?.share ?? 1) : 1);
    if (worker && speed > 0) practise(g, worker, skill);
    if (device.researches) {
      const project = projectNow(g);
      study(g, Math.round(1000 * speed));
      if (projectNow(g) !== project) changed(g);
      continue;
    }
    if (o.progress === 0) changed(g);
    o.progress += Math.round(1000 * speed);
    if (o.progress < pieceTicks(g, device, o.makes) * 1000) continue;
    o.progress = 0;
    finishPiece(g, o, device, worker);
    changed(g);
  }
}

/** A field of shale under it makes a rig faster. Without one in particular the ground makes no difference. */
function groundFactor(g: Board, device: DeviceDef, o?: DeckObject): number {
  return o && device.fieldPace !== 1 && overField(g, o) ? device.fieldPace : 1;
}

/** Work in a room made for it is faster. */
export function roomFactor(g: Board, o: DeckObject): number {
  const { roomTag } = objectDef(g.cfg, o);
  const room = g.cfg.day.rooms[roomAt(g.d, o.tile)?.use ?? ''];
  return room && room.tag === roomTag ? room.workFactor : 1;
}

function finishPiece(g: Battle, o: DeckObject, device: DeviceDef, worker: Otter | undefined): void {
  const { b } = g;
  // Made of what lies in the tray for it.
  const other = device.recipes?.[o.makes]?.or;
  const second = other !== undefined && inTheTray(o, device.recipes?.[o.makes]) === other;
  const gives = batchOf(g.cfg, o.makes);
  for (const input of second ? Object.keys(other).map((item) => ({ item, per: other[item] ?? 0 })) : inputsOf(device, o.makes)) {
    change(o.holds, input.item, -input.per);
    if (!o.holds[input.item]) delete o.fresh[input.item];
    change(b.used, input.item, input.per);
  }
  tickOff(g, o.makes);
  change(b.made, o.makes, gives);
  // What the rig pumps comes out of the ground.
  if (device.runs === 'anchored') change(b.dug, o.makes, 1);
  // A field runs dry as it is pumped [director].
  if (device.fieldPace !== 1 && overField(g, o)) {
    const { x, y } = groundBefore(g, o);
    change(b.land.pumped, fieldKey(g.cfg, x, y), 1);
  }
  g.ctx.emit({ type: 'device.made', object: o.id, item: o.makes, amount: gives, ...(second ? { second } : {}) });
  if (device.dishes && worker) {
    // The dish falls at the cook's feet, and the cook chooses again.
    putDown(g, at(g, worker), { [o.makes]: 1 });
    leaveWork(g, worker);
    // One dish is all the player asked for.
    if (worker.errand?.at === 'object' && worker.errand.id === o.id) worker.errand = null;
    worker.lookAt = g.tick;
  } else change(o.holds, o.makes, gives);
}

/** Pieces a device makes in a game hour at full power where the machine stands now. `o` = the one that is meant, if there is one yet. */
export function paceHere(g: Board, device: DeviceDef, makes: string, o?: DeckObject): number {
  const recipe = device.recipes?.[makes];
  if (recipe) return ((recipe.gives ?? 1) * g.cfg.time.hourSeconds / recipe.seconds) * groundFactor(g, device, o);
  return device.perHour * (device.pace[makes] ?? 1) * groundFactor(g, device, o);
}

/** Ticks one piece takes at full power and speed 1. */
export function pieceTicks(g: Board, device: DeviceDef, makes: string): number {
  const recipe = device.recipes?.[makes];
  return Math.round(recipe ? recipe.seconds * g.config.tickRate : hourTicks(g.config) / (device.perHour * (device.pace[makes] ?? 1)));
}

// ------------------------------------------------------------------------------------------------
// Fuel
// ------------------------------------------------------------------------------------------------

/** The fuel tanks, in the order in which they fill: one after the other. */
export function tanksOf(g: Board): DeckObject[] {
  return g.b.objects.filter((o) => objectDef(g.cfg, o).tankVolume > 0);
}

/** How full a tank is, 0-1. */
export function tankLevel(g: Board, o: DeckObject): number {
  return volumeOf(g.cfg, o.holds) / objectDef(g.cfg, o).tankVolume;
}

/** How far a tile is from the middle of the generator, columns plus rows. */
export function fromHeart(g: Board): (tile: TileIndex) => number {
  const heart = heartOf(g);
  const def = heart && objectDef(g.cfg, heart);
  const mid = heart && def ? heart.tile + Math.floor(def.h / 2) * g.d.width + Math.floor(def.w / 2) : 0;
  return (tile) => Math.abs((tile % g.d.width) - (mid % g.d.width)) + Math.abs(Math.floor(tile / g.d.width) - Math.floor(mid / g.d.width));
}

export function heartOf(g: Board): DeckObject | undefined {
  return g.b.objects.find((o) => objectDef(g.cfg, o).fuelStore);
}

/** What is in the generator, in pieces of shale: what else burns counts for as many as it is worth. */
export function heldFuel(g: Board): number {
  return fuelWorth(g.cfg, heartOf(g)?.holds);
}

/** Fuel, in pieces of shale, that the engine takes in an hour: more with every module joined [director]. */
export function engineRate(g: Board): number {
  return g.cfg.fuel.perHour + g.cfg.fuel.perModule * addedModules(g.cfg, g.b);
}

/** Fuel that the generator takes in an hour while it runs: all that a machine takes that stands. */
export function standingRate(g: Board): number {
  return tierOf(g).burns;
}

/** Fuel that an hour of driving takes, the generator running as well. All hours of driving are counted by it. */
export function fuelRate(g: Board): number {
  return engineRate(g) + standingRate(g);
}

/** Hours of driving that an hour of standing burns: the generator's share. */
export function standingShare(g: Board): number {
  return standingRate(g) / fuelRate(g);
}

/** Does the engine burn fuel? The last step before a stop is driven on it too. */
export function engineRuns({ b: { travel } }: Board): boolean {
  return travel.phase === 'moving' || travel.step.done > 0;
}

/** Is there anything left to burn? */
export function hasFuel(g: Board): boolean {
  return g.b.fuel.fire > 0 || heldFuel(g) > 0;
}

/** Does this generator take both fuels, and the player want the refined one first? */
function refinedFirst(g: Board): boolean {
  return tierOf(g).fuels.length > 1 && g.b.fuel.choice === 'refinedFirst';
}

/** The fuels that otters bring to the generator now, the first one first. */
export function broughtFuels(g: Board): string[] {
  const { fuels } = tierOf(g);
  return refinedFirst(g) ? [...fuels].reverse() : fuels.slice(0, 1);
}

/** Everything that may lie in the generator, in the order in which it burns. What is not brought any more burns last [ops, for testing]. */
export function burnOrder(g: Board): string[] {
  const { fuels } = tierOf(g);
  return refinedFirst(g) ? [...fuels].reverse() : fuels;
}

/**
 * Pieces aboard that are out of reach while the machine drives: no way over the deck leads to them from the generator.
 * What lies outside is left behind.
 */
export function beyond(g: Board, item: string): { amount: number; tile: TileIndex } {
  let amount = 0;
  let tile = -1;
  let most = 0;
  const add = (n: number, tiles: readonly TileIndex[]): void => {
    if (n <= 0 || onTheRoad(g, tiles)) return;
    amount += n;
    if (n > most) [most, tile] = [n, tiles[0] ?? -1];
  };
  for (const key of Object.keys(g.b.stock)) add(amountOf(g.b.stock[key], item), [Number(key)]);
  for (const o of g.b.objects) {
    const def = objectDef(g.cfg, o);
    const n = amountOf(o.holds, item);
    // What hangs on the hull takes no tile, and is reached behind its wall.
    if (n > 0 && !def.fuelStore) add(n, def.onHull ? [o.tile] : footprint(def, o.tile, o.turned, g.d.width));
  }
  return { amount, tile };
}

/** All fuel out of reach on the road, in pieces of shale. */
function fuelBeyond(g: Board): number {
  return broughtFuels(g).reduce((sum, item) => sum + beyond(g, item).amount * (g.cfg.items[item]?.fuel ?? 0), 0);
}

export interface FuelReading {
  /** Hours the machine can drive on what is in the generator, and on everything else that is brought there on the road. */
  store: number;
  elsewhere: number;
}

/** What is in the generator and on the fire, in pieces of shale. */
function inStore(g: Board): number {
  return heldFuel(g) + g.b.fuel.fire / hourTicks(g.config);
}

export function readFuel(g: Board): FuelReading {
  const inside = heartOf(g)?.holds;
  // Tanks, what the rig and a refinery hold themselves, and stacks on the floor. Refined fuel counts only while it is brought.
  const all = broughtFuels(g).reduce((sum, item) => sum + (total(g.b, item) - amountOf(inside, item)) * (g.cfg.items[item]?.fuel ?? 0), 0);
  return { store: inStore(g) / fuelRate(g), elsewhere: (all - fuelBeyond(g)) / fuelRate(g) };
}

/** There is no room for a piece of every kind any more. The generator has always burnt a little of the next piece. */
export function full(g: Board): boolean {
  return heldFuel(g) > g.cfg.fuel.capacity - Math.max(2, ...broughtFuels(g).map((item) => g.cfg.items[item]?.fuel ?? 0));
}

/** Fuel on its way to the generator, in pieces of shale. */
function fuelComing(g: Board): number {
  const heart = heartOf(g)?.id;
  return hauls(g).reduce((sum, h) => sum + (h.to.at === 'object' && h.to.id === heart ? h.amount * (g.cfg.items[h.item]?.fuel ?? 0) : 0), 0);
}

/**
 * Keeps the two marks that send otters for fuel. While the machine stands far from the dark, filling starts below half;
 * while it runs or the dark is a day away, as soon as a whole load fits. Once begun it goes on until nothing fits.
 */
export function updateFuelMarks(g: Battle): void {
  const { b, cfg } = g;
  const held = heldFuel(g);
  const soon = b.travel.phase === 'moving' || skyAt(g.config, calendarTick(b, g.ctx.world.clock)).toDark <= dayTicks(g.config);
  const load = cfg.goods.carryVolume / (cfg.items[cfg.fuel.item]?.volume ?? 1);
  if (held < cfg.fuel.capacity * cfg.fuel.refillBelow || (soon && cfg.fuel.capacity - held - fuelComing(g) >= load)) b.fuel.filling = true;
  else if (full(g)) b.fuel.filling = false;
  if (b.fuel.ordered && (full(g) || !fuelAtHand(g))) b.fuel.ordered = false;
}

/** Is there fuel to fetch, or on its way? What is cut off counts only while otters may go round over the ground. */
export function fuelAtHand(g: Board): boolean {
  const free = broughtFuels(g).reduce((sum, item) => sum + atHand(g, item) * (g.cfg.items[item]?.fuel ?? 0), 0);
  return fuelComing(g) > 0 || free > (canGoOut(g) ? 0 : fuelBeyond(g));
}

/** Fuel is urgent while the machine drives, and everybody is called to fight (docs/design/work-goods-building.md, 3.8). */
export function fuelNobody(g: Board): boolean {
  return g.b.travel.phase === 'moving' && fuelUrgent(g) && g.b.otters.every((o) => o.down || g.b.leverDown || o.armed);
}

/**
 * Refuelling comes before everything else: the player said so, or at what burns now there would soon be nothing left. Fuel on
 * its way counts as if it were there.
 */
export function fuelUrgent(g: Board): boolean {
  const rate = isBound(g.b.travel, true) ? fuelRate(g) : standingRate(g);
  return g.b.fuel.ordered || (inStore(g) + fuelComing(g)) / rate < g.cfg.fuel.urgentHours;
}
