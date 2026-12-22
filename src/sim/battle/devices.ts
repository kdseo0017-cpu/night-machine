/**
 * Devices and the power they share: drills, smelters, the collector and the engine; and the fuel the engine burns.
 * They run on the colony clock, so nothing is made or burnt while a fight has it stopped.
 */
import type { BattleConfig, DeviceDef, GameConfig } from '../../config';
import { at, type Battle, type Board } from './battle';
import { hourTicks } from './calendar';
import { objectDef } from './derive';
import { amountOf, atHand, change, hauls, objectBusy, total } from './goods';
import type { BattleState, DeckObject } from './types';

/** Why a device works or stands still. */
export type DeviceStatus = 'working' | 'leverDown' | 'notAnchored' | 'notMoving' | 'beingMoved' | 'noInput' | 'noRoom' | 'enough' | 'noOtter' | 'noPower';

/** Volume of what a device has made and nobody has fetched. */
export function trayVolume(cfg: BattleConfig, device: DeviceDef, o: DeckObject): number {
  let sum = 0;
  for (const item of Object.keys(o.holds)) if (item !== device.takes?.item) sum += amountOf(o.holds, item) * (cfg.items[item]?.volume ?? 0);
  return sum;
}

/** The status, leaving aside whether an otter is there to work it. */
export function readiness(g: Board, o: DeckObject): DeviceStatus {
  const { device } = objectDef(g.cfg, o);
  if (!device) return 'working';
  if (g.b.leverDown) return 'leverDown';
  if (device.runs === 'anchored' && g.b.travel.phase !== 'anchored') return 'notAnchored';
  if (device.runs === 'moving' && g.b.travel.phase !== 'moving') return 'notMoving';
  if (objectBusy(g, o)) return 'beingMoved';
  if (device.takes && amountOf(o.holds, device.takes.item) < device.takes.per) return 'noInput';
  if (o.limit >= 0 && total(g.b, o.makes) >= o.limit) return 'enough';
  if (device.outVolume - trayVolume(g.cfg, device, o) < (g.cfg.items[o.makes]?.volume ?? 0)) return 'noRoom';
  return 'working';
}

/** May what a device has made be fetched? In lots while it runs, all of it once it stands still or its otter has left. */
export function lotReady(g: Board, o: DeckObject): boolean {
  const { device } = objectDef(g.cfg, o);
  if (!device) return true;
  if (trayVolume(g.cfg, device, o) >= g.cfg.goods.lotVolume || readiness(g, o) !== 'working') return true;
  return device.crewed && !g.b.otters.some((x) => x.device === o.id);
}

export function deviceStatus(g: Board, o: DeckObject): DeviceStatus {
  const status = readiness(g, o);
  const { device } = objectDef(g.cfg, o);
  if (status !== 'working' || !device) return status;
  if (device.crewed && !g.b.otters.some((x) => x.device === o.id && x.cost === 0 && at(g, x) === x.post)) return 'noOtter';
  return device.draw > 0 && homePower(g, o).share <= 0 ? 'noPower' : 'working';
}

export interface HomePower {
  /** What the engine takes first. */
  engine: number;
  /** What the running devices would like to draw. */
  demand: number;
  /** The share of it they get, 0-1: all of them slow down alike. */
  share: number;
}

/** The engine first, the devices from what is left [director]. With the lever down all of it goes to the turrets. */
export function homePower(g: Board, asking?: DeckObject): HomePower {
  const { cfg, b } = g;
  if (b.leverDown) return { engine: 0, demand: 0, share: 0 };
  const engine = b.travel.phase === 'moving' ? cfg.travel.engineDraw : 0;
  let demand = 0;
  for (const o of b.objects) {
    const { device } = objectDef(cfg, o);
    if (device && device.draw > 0 && (o === asking || deviceRuns(g, o))) demand += device.draw;
  }
  const left = Math.max(0, cfg.power.output - engine);
  return { engine, demand, share: demand === 0 ? 1 : Math.min(1, left / demand) };
}

function deviceRuns(g: Board, o: DeckObject): boolean {
  const { device } = objectDef(g.cfg, o);
  if (!device || readiness(g, o) !== 'working') return false;
  return !device.crewed || g.b.otters.some((x) => x.device === o.id && x.cost === 0 && at(g, x) === x.post);
}

/** One tick of every device that runs. */
export function runDevices(g: Battle): void {
  const { b, cfg } = g;
  const running = b.objects.filter((o) => objectDef(cfg, o).device && deviceRuns(g, o));
  if (running.length === 0) return;
  const { share } = homePower(g);
  const step = Math.round(1000 * share);
  for (const o of running) {
    const device = objectDef(cfg, o).device as DeviceDef;
    o.progress += device.draw > 0 ? step : 1000;
    if (o.progress < pieceTicks(g.config, device) * 1000) continue;
    o.progress = 0;
    if (device.takes) {
      change(o.holds, device.takes.item, -device.takes.per);
      change(b.used, device.takes.item, device.takes.per);
    }
    change(o.holds, o.makes, 1);
    change(b.made, o.makes, 1);
    if (device.runs === 'anchored') change(b.dug, o.makes, 1);
    g.ctx.emit({ type: 'device.made', object: o.id, item: o.makes });
  }
}

/** Ticks one piece takes at full power. */
export function pieceTicks(config: GameConfig, device: DeviceDef): number {
  return Math.round(hourTicks(config) / device.perHour);
}

// ------------------------------------------------------------------------------------------------
// Fuel
// ------------------------------------------------------------------------------------------------

export function heartOf(g: Board): DeckObject | undefined {
  return g.b.objects.find((o) => objectDef(g.cfg, o).fuelStore);
}

function fuelTicks(config: GameConfig): number {
  return Math.round(hourTicks(config) / config.battle.fuel.perHour);
}

/** Is there anything left to burn? */
export function hasFuel(g: Board): boolean {
  return g.b.fuel.burnt > 0 || amountOf(heartOf(g)?.holds, g.cfg.fuel.item) > 0;
}

export interface FuelReading {
  /** Hours the machine can run on what is in the generator, and on everything else aboard. */
  store: number;
  elsewhere: number;
}

export function readFuel(g: Board): FuelReading {
  const { fuel } = g.cfg;
  const held = amountOf(heartOf(g)?.holds, fuel.item);
  const burning = g.b.fuel.burnt > 0 ? 1 - g.b.fuel.burnt / fuelTicks(g.config) : 0;
  return { store: (held + burning) / fuel.perHour, elsewhere: (total(g.b, fuel.item) - held) / fuel.perHour };
}

/** The running machine burns one piece after the other. False = there is nothing left. */
export function burnFuel(g: Battle): boolean {
  const { b, cfg } = g;
  if (b.fuel.burnt === 0) {
    const heart = heartOf(g);
    if (!heart || amountOf(heart.holds, cfg.fuel.item) < 1) return false;
    change(heart.holds, cfg.fuel.item, -1);
    change(b.used, cfg.fuel.item, 1);
  }
  b.fuel.burnt = (b.fuel.burnt + 1) % fuelTicks(g.config);
  return true;
}

/** Nothing more goes in. The running machine has always burnt a little of the next piece. */
export function full(g: Board): boolean {
  return amountOf(heartOf(g)?.holds, g.cfg.fuel.item) >= g.cfg.fuel.capacity - 1;
}

/** Keeps the two marks that send otters for fuel: from below half until the store is full. */
export function updateFuelMarks(g: Battle): void {
  const { b, cfg } = g;
  const held = amountOf(heartOf(g)?.holds, cfg.fuel.item);
  if (held < cfg.fuel.capacity * cfg.fuel.refillBelow) b.fuel.filling = true;
  else if (full(g)) b.fuel.filling = false;
  if (b.fuel.ordered && (full(g) || !fuelAtHand(g))) b.fuel.ordered = false;
}

/** Is there fuel to fetch, or on its way? */
export function fuelAtHand(g: Board): boolean {
  const { item } = g.cfg.fuel;
  if (hauls(g).some((h) => h.item === item)) return true;
  return atHand(g, item) > 0;
}

/** Refuelling comes before everything else: the player said so, or the machine would soon stand still. */
export function fuelUrgent(g: Board, b: BattleState = g.b): boolean {
  return b.fuel.ordered || readFuel(g).store < g.cfg.fuel.urgentHours;
}
