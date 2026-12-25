/** Rules of earlier versions (made by tools/rules.mjs), and records played by them. */
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as config from '../../src/config';
import type { GameConfig } from '../../src/config';
import * as core from '../../src/core';
import type { CommandLog, Sim, World } from '../../src/core';
import * as game from '../../src/sim';
import type { GameCommand } from '../../src/sim/types';
import * as bots from '../bots/battlebots';
import { Keeper, type Book } from './book';

export interface Rules {
  name: string;
  /** One simulation for each way to start. */
  sims: Sim[];
  save(world: World): string;
  load(text: string, version: number): World;
  hash(world: World): string;
  /** Names of the bots of that version, and one of them at work. */
  bots: readonly string[];
  bot(name: string, sim: Sim): (world: World) => GameCommand[];
}

export type RecordLog = CommandLog & { endHash?: string };

/** The rules this file was built with. */
export const HERE = 'this version';

export async function openRules(file: string): Promise<Rules> {
  const { START_CONFIGS } = config;
  const parts = file === HERE ? { START_CONFIGS, createGameSim: game.createGameSim, saveWorld: core.saveWorld, loadWorld: core.loadWorld, hashWorld: core.hashWorld, BOTS: bots.BOTS, battleBot: bots.battleBot } : ((await import(pathToFileURL(resolve(file)).href)) as { START_CONFIGS: typeof START_CONFIGS } & Pick<typeof game, 'createGameSim'> & Pick<typeof core, 'saveWorld' | 'loadWorld' | 'hashWorld'> & Pick<typeof bots, 'BOTS' | 'battleBot'>);
  return { name: file, sims: Object.values(parts.START_CONFIGS).map((c) => parts.createGameSim(c)), save: parts.saveWorld, load: parts.loadWorld, hash: parts.hashWorld, bots: parts.BOTS, bot: (name, sim) => parts.battleBot(name as bots.BotName, sim.config as GameConfig) };
}

/** The files that play a config, this version first. A start other than the ordinary one is not in the file's name, so every file is asked. */
export async function rulesFor(hash: string, dir: string): Promise<string[]> {
  const files = [HERE, ...(() => { try { return readdirSync(dir).filter((f) => /^rules-.*\.mjs$/.test(f)).sort().map((f) => join(dir, f)); } catch { return []; } })()];
  const found: string[] = [];
  for (const file of files) if ((await openRules(file)).sims.some((s) => s.configHash === hash)) found.push(file);
  return found;
}

/** One stretch of a record: the rules it is played by, and the tick at which the next ones take over. */
export interface Part {
  file: string;
  config: string;
  until: number;
  /** Instead of the file: a simulation that is at hand already (tests). */
  sim?: Sim;
}

export interface Played {
  book: Book;
  hash: string;
  /** Is this the end the record tells of? */
  same: boolean;
}

/** Steps through the orders of a record. */
class Orders {
  private next = 0;

  constructor(private readonly log: RecordLog, from = 0) {
    this.next = log.entries.findIndex((e) => e.tick >= from);
    if (this.next < 0) this.next = log.entries.length;
  }

  at(tick: number): GameCommand[] {
    const entry = this.log.entries[this.next];
    if (entry?.tick !== tick) return [];
    this.next++;
    return entry.commands;
  }

  /** Orders given while the clock stood still at the end belong to a tick that never came. */
  finish(sim: Sim, world: World): void {
    if (world.clock.tick === this.log.endTick) sim.order(world, this.at(world.clock.tick));
  }
}

async function simOf({ file, config: hash, sim: given }: Part): Promise<{ rules: Rules; sim: Sim }> {
  const rules = await openRules(file);
  const sim = given ?? rules.sims.find((s) => s.configHash === hash);
  if (!sim) throw new Error(`${file} does not play ${hash}`);
  return { rules, sim };
}

/** Opens a save of earlier rules under these, as the page does. */
function takeOver(rules: Rules, sim: Sim, text: string): World {
  const world = rules.load(text, sim.config.version);
  world.meta.configHash = sim.configHash;
  return world;
}

/** Plays a record. Where the rules change, the world is saved by the old ones and loaded by the new ones. */
export async function playRecord(log: RecordLog, parts: readonly Part[], name: string): Promise<Played> {
  const orders = new Orders(log);
  let text = '';
  let book: Book | undefined;
  let hash = '';
  for (const part of parts) {
    const { rules, sim } = await simOf(part);
    const world: World = text === '' ? sim.createWorld(log.seed) : takeOver(rules, sim, text);
    const keeper = new Keeper(name, sim, world, book);
    while (world.clock.tick < part.until && !world.over) {
      const commands = orders.at(world.clock.tick);
      keeper.before(commands);
      const { events, rejected } = sim.step(world, commands);
      keeper.after(events, rejected);
    }
    book = keeper.close();
    if (part === parts.at(-1)) {
      orders.finish(sim, world);
      hash = rules.hash(world);
    } else text = rules.save(world);
  }
  if (!book) throw new Error('nothing to play');
  return { book, hash, same: hash === log.endHash };
}

/** The saves that the game makes by itself, at dawn and at the warning before the dark, as the first rules lead to them. */
export async function savesOf(log: RecordLog, part: Part): Promise<{ tick: number; world: string }[]> {
  const { rules, sim } = await simOf(part);
  const orders = new Orders(log);
  const world = sim.createWorld(log.seed);
  const out: { tick: number; world: string }[] = [];
  while (world.clock.tick < log.endTick && !world.over) {
    const { events } = sim.step(world, orders.at(world.clock.tick));
    if (events.some((e) => e.type === 'day.dawn' || e.type === 'era.warning')) out.push({ tick: world.clock.tick, world: rules.save(world) });
  }
  return out;
}

/** Does the record come to its end when these rules take over from this save? */
export async function triesFrom(log: RecordLog, save: { tick: number; world: string }, part: Part): Promise<boolean> {
  const { rules, sim } = await simOf(part);
  const world = takeOver(rules, sim, save.world);
  const orders = new Orders(log, save.tick);
  while (world.clock.tick < log.endTick && !world.over) sim.step(world, orders.at(world.clock.tick));
  orders.finish(sim, world);
  return rules.hash(world) === log.endHash;
}
