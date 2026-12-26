/**
 * The generator [director 2026-12-26]: it always runs at full output and burns a fixed amount of fuel for it, and the engine
 * burns its own from the same store while the machine drives. When the store is empty the generator stops, and nobody has
 * power until the player starts it again. What it gives and takes at each tier: ./tier.ts; how much fuel there is: ./devices.ts.
 */
import type { CommandResult } from '../../core/types';
import type { Battle, Board } from './battle';
import { hourTicks } from './calendar';
import { broughtFuels, burnOrder, engineRate, engineRuns, fuelRate, hasFuel, heartOf, readFuel, standingRate } from './devices';
import { amountOf, change, total } from './goods';
import { powerUse } from './power';
import { tierOf } from './tier';
import { runDry } from './travel';
import type { FuelChoice } from './types';

/** One tick of burning, for the generator if it runs and for the engine if the machine drives. */
export function runGenerator(g: Battle): void {
  const { fuel, travel } = g.b;
  const drives = engineRuns(g);
  const burns = (fuel.running ? tierOf(g).burns : 0) + (drives ? engineRate(g) : 0);
  if (burns === 0) return;
  while (fuel.fire < burns && kindle(g));
  fuel.fire = Math.max(0, fuel.fire - burns);
  if (hasFuel(g)) return;
  if (fuel.running) {
    fuel.running = false;
    g.ctx.emit({ type: 'generator.stopped' });
  }
  if (travel.phase === 'moving') {
    g.ctx.emit({ type: 'fuel.empty' });
    runDry(g);
  }
}

/** Puts the next piece on the fire. False = there is none. */
function kindle(g: Battle): boolean {
  const { b, cfg, config } = g;
  const heart = heartOf(g);
  const item = heart && burnOrder(g).find((x) => amountOf(heart.holds, x) > 0);
  if (!heart || !item) return false;
  change(heart.holds, item, -1);
  change(b.used, item, 1);
  b.fuel.fire += (cfg.items[item]?.fuel ?? 0) * hourTicks(config);
  return true;
}

/** The player starts it again. */
export function startGenerator(g: Battle): CommandResult {
  const { fuel } = g.b;
  if (fuel.running) return { ok: false, reason: 'unchanged' };
  if (!hasFuel(g)) return { ok: false, reason: 'noFuel' };
  fuel.running = true;
  g.ctx.emit({ type: 'generator.started' });
  return { ok: true };
}

export function chooseFuel(g: Battle, choice: FuelChoice): CommandResult {
  if (tierOf(g).fuels.length < 2) return { ok: false, reason: 'oneFuel' };
  if (g.b.fuel.choice === choice) return { ok: false, reason: 'unchanged' };
  g.b.fuel.choice = choice;
  return { ok: true };
}

/**
 * Is there less fuel than the notice wants, in the generator and wherever it can be brought from? `told` = there was when
 * last looked at: then it takes some hours more. `driving` = at what an hour on the road burns, engine and generator
 * together [director 2026-12-26]; else at what the generator burns alone.
 */
export function fuelLow(g: Board, told: boolean, driving = false): boolean {
  return hoursOf(g, driving ? fuelRate(g) : standingRate(g)).aboard < g.cfg.fuel.noticeHours + (told ? g.cfg.era.shortAgainHours : 0);
}

/** Hours that the fuel lasts when so much burns in an hour. */
function hoursOf(g: Board, rate: number): { store: number; aboard: number } {
  const { store, elsewhere } = readFuel(g);
  const driving = fuelRate(g);
  return { store: (store * driving) / rate, aboard: ((store + elsewhere) * driving) / rate };
}

/** One of the fuels that a generator of this tier takes. */
export interface FuelHeld {
  item: string;
  /** Pieces in the generator, and wherever else aboard. */
  inside: number;
  elsewhere: number;
  /** Raw pieces that one of them is worth. */
  worth: number;
  /** Do the otters bring it now? */
  brought: boolean;
}

/** What the generator's card tells. Power in kW. */
export interface GeneratorReading {
  running: boolean;
  /** What it gives now, 0 while it is stopped, and what it gives at its tier while it runs. */
  output: number;
  full: number;
  /** Who uses it now, and what is lost. The three together are `output`. */
  home: number;
  turrets: number;
  wasted: number;
  /** Raw pieces an hour that burn now: the generator's own, 0 while it is stopped, and the engine's, 0 while the machine stands. */
  burns: number;
  engine: number;
  /** Hours the fuel lasts at that, on what is in the generator and on all that can be brought to it as well. The generator counts as running. */
  hours: { store: number; aboard: number };
  /** Raw fuel first. */
  fuels: FuelHeld[];
  /** null = at this tier there is nothing to choose. */
  choice: FuelChoice | null;
  /** Can the player start it now? */
  startable: boolean;
}

export function readGenerator(g: Board): GeneratorReading {
  const { fuel } = g.b;
  const { output, home, spare, on, left } = powerUse(g);
  const { output: full, burns, fuels } = tierOf(g);
  const drives = engineRuns(g);
  const heart = heartOf(g);
  const brought = broughtFuels(g);
  return {
    running: fuel.running,
    output,
    full,
    home,
    // What the home has just begun to use the turrets lose in the next tick.
    turrets: Math.min(spare, on.reduce((sum, x) => sum + x.draw, 0)),
    wasted: left,
    burns: fuel.running ? burns : 0,
    engine: drives ? engineRate(g) : 0,
    hours: hoursOf(g, drives ? fuelRate(g) : standingRate(g)),
    fuels: fuels.map((item) => {
      const inside = amountOf(heart?.holds, item);
      return { item, inside, elsewhere: total(g.b, item) - inside, worth: g.cfg.items[item]?.fuel ?? 0, brought: brought.includes(item) };
    }),
    choice: fuels.length > 1 ? fuel.choice : null,
    startable: !fuel.running && hasFuel(g),
  };
}
