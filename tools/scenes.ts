/**
 * Makes the saves that the checks of the screen begin with, by playing the game itself without a picture: no save is
 * kept in the repository, so none can grow old. Everything is made in a few seconds.
 *   npm run build && node dist/tools/scenes.mjs [out=dist/scenes] [names=all]
 * Writes one file a save, in the format of the browser's save slot. tools/look.mjs builds this same file with the rules of
 * an older commit too, so it uses only what has been there for long: Session, commands and the plain state.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { battleConfig } from '../src/config';
import type { GameCommand } from '../src/sim/types';
import { Session } from '../src/ui/session';

const SEED = 8;
type Start = ConstructorParameters<typeof Session>[0] extends infer F ? (F extends { start: infer S } ? S : never) : never;

/** A run without a screen: gives orders, answers raids and plays on. */
class Run {
  readonly s: Session;
  constructor(start: Start) {
    this.s = new Session({ seed: SEED, start });
  }
  get b() {
    return this.s.board().b;
  }
  /** The tile at a place counted from the corner of the core. */
  tile(x: number, y: number): number {
    return (this.b.deck.y + y) * this.s.world.state.map.width + this.b.deck.x + x;
  }
  /** Orders, carried out at once. One that the rules refuse ends it: a scene without the thing would go unnoticed. */
  send(...commands: GameCommand[]): void {
    for (const c of commands) this.s.send(c);
    this.s.paused = true;
    for (const e of this.s.frame(0)) if (e.type === 'command.rejected') throw new Error(`refused: ${e.reason}, one of ${JSON.stringify(commands)}`);
  }
  goods(...goods: [item: string, amount: number][]): void {
    // One order puts down as much as a hand carries at most.
    for (const [item, amount] of goods) for (let left = amount; left > 0; left -= 75) this.send({ type: 'debug.goods', item, amount: Math.min(75, left) });
  }
  build(...things: [def: string, x: number, y: number, turned?: boolean, flipped?: boolean][]): void {
    for (const [def, x, y, turned = false, flipped = false] of things) this.send({ type: 'build.place', def, tile: this.tile(x, y), turned, flipped });
  }
  /** Plays until something is so, a tenth of a second at a time. `answer` = the lever follows the raids. */
  until(what: string, test: () => boolean, { hours = 72, answer = true, slowly = false } = {}): void {
    const end = this.s.world.clock.tick + hours * this.s.hourTicks;
    while (!test()) {
      if (this.s.world.clock.tick > end || this.s.world.over) throw new Error(`${what}: ${this.s.world.over ? `the run is lost (${this.s.world.over.reason})` : `not within ${hours} hours`}`);
      if (answer && (this.b.raid !== null) !== this.b.leverDown) this.s.send({ type: 'lever.set', down: this.b.raid !== null });
      this.s.paused = false;
      this.s.speed = slowly ? 1 : 12;
      this.s.frame(slowly ? 1 / 30 : 0.1);
    }
  }
  /** Until it is this hour of a day, and no raid is on. */
  untilHour(hour: number): void {
    this.until(`${hour} o'clock`, () => this.s.sky.hour >= hour && this.s.sky.hour < hour + 1 && this.b.raid === null && !this.b.leverDown);
  }
  /** Research takes days: it is written into the state as done. */
  knows(...projects: string[]): void {
    for (const p of projects) if (!this.b.research.done.includes(p)) this.b.research.done.push(p);
  }
  idle(): boolean {
    return this.b.jobs.length === 0;
  }
}

/** The small base of the first day: the cut closed, and in the core what one closed module has room for. */
function settled(): Run {
  const r = new Run('beginning');
  r.goods(['component', 1], ['turret', 1]);
  r.build(
    ...[1, 2, 3, 5, 6, 7].map((y): [string, number, number] => ['wall', 0, y]),
    ['bed', 1, 2], ['bed', 2, 2], ['bed', 3, 2, true],
    ['materialRack', 7, 2], ['materialRack', 7, 3], ['materialRack', 2, 6], // the place before the stove stays free
    ['fuelTank', 6, 4, true], ['stove', 5, 2, true], ['freezerRack', 6, 1], ['turret', 8, 8],
  );
  r.send({ type: 'crop.mark', tiles: ([[1, 4], [2, 4], [1, 5], [2, 5], [1, 6], [2, 7]] as const).map(([x, y]) => r.tile(x, y)), def: 'mushroom', more: false });
  r.until('the base stands', () => r.idle());
  return r;
}

/** A base with every kind of bench, for the panels. */
function benches(): Run {
  const r = settled();
  r.knows('refinery');
  // On a floor that is full to the last tile nobody could clear their places: first what they cost, the rest when they stand.
  r.goods(['component', 5], ['steel', 60], ['stone', 60], ['ore', battleConfig.battle.objects.smelter?.cost.ore ?? 0]);
  r.build(['workbench', 5, 7, false, true], ['researchBench', 3, 7, false, true], ['smelter', 7, 4]);
  r.until('the benches stand', () => r.b.objects.filter((o) => ['workbench', 'researchBench', 'smelter'].includes(o.def)).length === 3);
  // Ore enough for all that is said of it.
  r.goods(['component', 25], ['steel', 240], ['stone', 90], ['ore', 120], ['turret', 2], ['chemfuel', 30], ['preservedMeal', 20]);
  return r;
}

/** The generator of the second tier, a third module and walls of every step. */
function tier2(): Run {
  const r = settled();
  r.knows('generator2', 'concrete', 'refinery', 'mortar');
  r.goods(['component', 60], ['steel', 900], ['stone', 900], ['turret', 4]);
  r.send({ type: 'generator.upgrade' });
  r.until('the generator is upgraded', () => r.b.tier === 2);
  r.goods(['component', 30], ['steel', 600], ['stone', 600]);
  r.send({ type: 'module.place', tile: r.tile(9, 0) });
  r.until('the module is joined', () => r.b.joined.length === 2);
  r.until('and has its walls', () => r.idle() || r.b.joined.every((m, i) => i === 0 || m.closed));
  r.goods(['steel', 900], ['stone', 600]);
  r.build(...[1, 2, 3, 5, 6].map((x): [string, number, number] => ['concreteWall', x, 0]), ...[1, 2, 3, 5, 6].map((x): [string, number, number] => ['boundWall', x, 8]), ...[11, 12, 13, 14].map((x): [string, number, number] => ['concreteWall', x, 0]));
  r.build(['turret', 17, 0], ['turret', 17, 8]);
  r.until('the walls are raised', () => r.idle(), { hours: 120 });
  return r;
}

/** The last day, driving. */
function driving(): Run {
  const r = new Run('lastDay');
  r.goods(['shale', 150]);
  r.untilHour(11);
  r.send({ type: 'travel.steer', dx: 1, dy: 0 });
  r.until('the machine moves', () => r.b.travel.phase === 'moving');
  return r;
}

/** Driving with a third module below the core: a base like an L, with a corner that lies outside. */
function corner(): Run {
  const r = settled();
  r.knows('generator2');
  r.goods(['component', 60], ['steel', 900], ['stone', 900], ['shale', 150]);
  r.send({ type: 'generator.upgrade' });
  r.until('the generator is upgraded', () => r.b.tier === 2);
  r.send({ type: 'module.place', tile: r.tile(0, 9) });
  r.until('the module is joined', () => r.b.joined.length === 2);
  r.untilHour(11);
  r.send({ type: 'travel.steer', dx: 1, dy: 0 });
  r.until('the machine moves', () => r.b.travel.phase === 'moving');
  return r;
}

/** Two hours before the dark, with fuel enough: the moment that says to leave. */
function dusk(): Run {
  const r = new Run('lastDay');
  r.goods(['shale', 150]);
  r.until('time to leave', () => r.s.sky.toDark <= r.s.hourTicks * 1.9 && r.b.raid === null && !r.b.leverDown);
  return r;
}

/** Through the dusk into the dark era, under way. */
function dark(): Run {
  const r = new Run('lastDay');
  r.goods(['shale', 300]);
  r.until('time to leave', () => r.s.sky.toDark <= r.s.hourTicks * 1.5 && r.b.raid === null && !r.b.leverDown);
  r.send({ type: 'travel.steer', dx: 1, dy: 0 });
  r.until('the dark', () => r.b.era.dark && r.b.travel.phase === 'moving');
  const from = r.s.world.clock.tick;
  r.until('a while in it', () => r.s.world.clock.tick > from + 2 * r.s.hourTicks);
  return r;
}

/** Out of the dark: the end of the first dark era. */
function light(): Run {
  const r = dark();
  r.goods(['shale', 600]);
  r.until('the light', () => {
    // A raid on the way anchors the machine; it goes on as soon as it can.
    if (!r.b.raid && !r.b.leverDown && r.b.travel.phase === 'anchored') r.s.send({ type: 'travel.steer', dx: 1, dy: 0 });
    return r.b.era.survived > 0;
  }, { hours: (battleConfig.battle.era.darkDays + 1) * battleConfig.battle.time.hoursPerDay });
  return r;
}

/** A raid in the middle of the night, some seconds after its first blow: shelled monsters, fire, searchlights. */
function raid(): Run {
  const r = new Run('bigRaid');
  // It would come in the morning.
  r.b.nextRaid += 14 * r.s.hourTicks;
  r.until('the alarm', () => r.b.raid !== null);
  r.until('contact', () => (r.b.records.at(-1)?.contactTick ?? -1) >= 0, { slowly: true });
  const from = r.s.world.clock.tick;
  r.until('the fight', () => r.s.world.clock.tick > from + 6 * 30, { slowly: true });
  if (!r.b.monsters.some((m) => m.def === 'shelled')) throw new Error('raid: nobody with a shell');
  return r;
}

/** The same crowd in the morning, when it comes by itself, a moment before its first blow: the monsters by the light of day. */
function morning(): Run {
  const r = new Run('bigRaid');
  r.until('the alarm', () => r.b.raid !== null);
  r.until('contact', () => (r.b.records.at(-1)?.contactTick ?? -1) >= 0, { slowly: true });
  if (r.s.sky.hour < 6 || r.s.sky.hour > 18) throw new Error(`morning: it is ${r.s.sky.hour.toFixed(1)} h`);
  if (!r.b.monsters.some((m) => m.def === 'shelled')) throw new Error('morning: nobody with a shell');
  return r;
}

/** Somebody calls from an old bunker, and the machine stands near enough to see it, but not to wake what is around it. */
function calls(): Run {
  const r = settled();
  r.goods(['shale', 150]);
  r.untilHour(9);
  // A raid behind it, so that the window of the call has all its lines.
  r.send({ type: 'debug.raid', count: 28 });
  r.until('the raid is over', () => {
    r.b.monsters.length = 0;
    return r.b.raid === null;
  });
  r.send({ type: 'debug.rescue' });
  const { signal } = r.b.rescue;
  if (!signal) throw new Error('nobody calls');
  const [dx, dy] = [signal.x - r.b.travel.x - r.b.deck.x, signal.y - r.b.travel.y - r.b.deck.y];
  const far = Math.hypot(dx, dy);
  // The bunker with its monsters begins four tiles before it, and they wake at fifteen.
  const share = (far - 40) / far;
  r.send({ type: 'travel.go', x: r.b.travel.x + Math.round(dx * share), y: r.b.travel.y + Math.round(dy * share) });
  r.until('the machine is under way', () => r.b.travel.phase === 'moving');
  r.until('it stands', () => r.b.travel.phase === 'anchored');
  return r;
}

/** The otter from the bunker is aboard: a crew of four. The monsters are gone as soon as they stir. */
function four(): Run {
  const r = calls();
  const { signal } = r.b.rescue;
  if (!signal) throw new Error('nobody calls');
  r.send({ type: 'travel.go', x: signal.x - r.b.deck.x, y: signal.y - r.b.deck.y });
  r.until('the monsters come', () => r.b.monsters.length > 0);
  r.until('the fourth otter is aboard', () => {
    r.b.monsters.length = 0;
    return r.b.rescue.joined !== null;
  });
  return r;
}

/** Every save by name. */
const SCENES: Record<string, () => Run> = { calls, four, settled, benches, tier2, driving, corner, dusk, dark, light, raid, morning };

const out = process.argv[2] ?? 'dist/scenes';
const names = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : Object.keys(SCENES);
mkdirSync(out, { recursive: true });
for (const name of names) {
  const make = SCENES[name];
  if (!make) throw new Error(`no scene ${name}: ${Object.keys(SCENES).join(', ')}`);
  const began = performance.now();
  const r = make();
  writeFileSync(join(out, `${name}.json`), JSON.stringify(r.s.slot(1)));
  const { day, hour } = r.s.sky;
  console.log(`scene ${name}: day ${day}, ${hour.toFixed(1)} h, ${r.b.monsters.length} monsters, ${((performance.now() - began) / 1000).toFixed(1)} s`);
}
