/**
 * The fixed scenes of tools/look-bench.mjs, written as saves of the game:
 *   node dist/tools/look-scenes.mjs <folder> [scene ...]
 *
 *   day      the base of the last day at noon, nothing happens
 *   night    the same at ten in the evening
 *   raid40   by night: 40 monsters have reached the walls, the lever is down
 *   raid200  the same with 200, and with flame turrets on two corners beside the mortar
 *   coming   the raid of 200 at the moment the first monster is on the map (for the stutter measurement)
 *   four     four modules full of things, with walls of all three steps, at noon
 *   drive    the base of the last day under way, in the afternoon
 *   great-four-500-driving    the great battle at full number (tools/big/scene.ts): four or nine modules, 100 to 500 monsters, standing or driving
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { START_CONFIGS } from '../src/config';
import { saveWorld } from '../src/core';
import { createGameSim } from '../src/sim';
import { fillStores } from '../src/sim/battle/rounds';
import { Session, SIMS, type SlotFile } from '../src/ui/session';
import { BASES, great, type Great } from './big/scene';

const at = (s: Session, hour: number): boolean => s.sky.hour >= hour && s.sky.hour < hour + 1 && s.board().b.raid === null;

function run(s: Session, seconds: number, until: () => boolean = () => false): void {
  for (let i = 0; i < seconds * 10 && !until(); i++) {
    s.paused = false;
    s.speed = 1;
    const { b } = s.board();
    if ((b.raid !== null) !== b.leverDown) s.send({ type: 'lever.set', down: b.raid !== null });
    s.frame(0.1);
  }
}

const modulesOf = (s: Session): number => 1 + s.board().b.joined.length;

/** `before` = a day earlier: in the last hours before the dark no raid comes. */
const lastDay = (hour: number, before = false): Session => {
  const s = new Session({ seed: 8, start: before ? 'dayBefore' : 'lastDay' });
  run(s, 30 * 24, () => at(s, hour));
  return s;
};

function raid(monsters: number, flames = false, coming = false): Session {
  const s = lastDay(21, true);
  if (flames) {
    const { map, b } = s.board();
    const tiles = Object.keys(map.mount).filter((key) => map.mount[key]?.def === 'turret');
    // Only for the picture: no rule leads from one kind of turret to another.
    for (const key of [tiles[0], tiles[3]]) if (key && map.mount[key]) map.mount[key].def = 'flame';
    fillStores(s.board().cfg, map.mount, b);
    for (const o of b.otters) o.down = false;
  }
  s.send({ type: 'debug.raid', count: monsters });
  run(s, 1);
  s.send({ type: 'crew.stance', stance: 'post' });
  run(s, 90, () => s.board().b.monsters.some((m) => coming || m.role === 'strike'));
  if (!coming) run(s, 3);
  return s;
}

/**
 * A start of its own: the base of the last day with two more modules south of it, a wall of every step, and one of
 * everything on a loose grid. Nobody could load a save of such a start, so it says that it is one of the last day.
 */
function four(): Session {
  const { lastDay: base } = START_CONFIGS;
  const { start } = base.battle;
  const low = 17;
  const down = <T extends { y: number }>(o: T): T => (o.y === 8 ? { ...o, y: low } : o);
  const objects = start.objects.map((o) => (o.y === 7 && o.def === 'firingStep' ? { ...o, y: 16 } : o));
  const size = (def: string, turned: boolean): [number, number] => {
    const d = base.battle.objects[def];
    if (!d) throw new Error(def);
    return turned ? [d.h, d.w] : [d.w, d.h];
  };
  const taken = new Set<string>(start.crops.map((c) => `${c.x},${c.y}`));
  const cells = (def: string, x: number, y: number, turned: boolean): string[] => {
    const [w, h] = size(def, turned);
    return Array.from({ length: w * h }, (_, i) => `${x + (i % w)},${y + Math.floor(i / w)}`);
  };
  for (const o of objects) for (const c of cells(o.def, o.x, o.y, o.turned)) taken.add(c);
  const more = Object.entries(base.battle.objects).filter(([, d]) => d.movable && !d.onHull && !d.firingStep && !d.gearRack).map(([def]) => def);
  for (const def of [...more, 'materialRack', 'materialRack', 'materialRack', 'freezerRack', 'bed', 'workbench', 'fuelTank']) {
    const [w, h] = size(def, false);
    search: for (let y = 9; y + h <= low - 1; y++) for (let x = -8; x + w <= 8; x++) {
      const around = Array.from({ length: (w + 2) * (h + 2) }, (_, i) => `${x - 1 + (i % (w + 2))},${y - 1 + Math.floor(i / (w + 2))}`);
      if (around.some((c) => taken.has(c))) continue;
      objects.push({ def, x, y, turned: false });
      for (const c of cells(def, x, y, false)) taken.add(c);
      break search;
    }
  }
  const more2 = [{ x: -9, y: 0, closed: true }, { x: 0, y: 9, closed: true }, { x: -9, y: 9, closed: true }];
  const own = { ...base, battle: { ...base.battle, start: { ...start, modules: more2, doors: start.doors.map(down), turrets: start.turrets.map(down), objects, goods: { shale: 300, ore: 60, stone: 200, steel: 120, component: 20, mushroom: 25, fineMeal: 5, simpleMeal: 5 } } } };
  const was = SIMS.lastDay;
  SIMS.lastDay = createGameSim(own);
  try {
    const s = new Session({ seed: 8, start: 'lastDay' });
    const { map, d } = s.board();
    const { box } = d;
    const column = (key: string): number => Number(key) % d.width;
    for (const [key, w] of Object.entries(map.base)) {
      // A third of each: granite in the west, then stone bound with iron, then concrete in the east.
      const step = Math.min(2, Math.floor((3 * (column(key) - box.x)) / box.w));
      if (step > 0) w.def = `${step === 1 ? 'bound' : 'concrete'}${w.def === 'door' ? 'Door' : 'Wall'}`;
    }
    run(s, 30 * 24, () => at(s, 12));
    const text = JSON.stringify(s.slot()).replaceAll(SIMS.lastDay.configHash, was.configHash);
    SIMS.lastDay = was;
    return new Session(JSON.parse(text) as SlotFile);
  } finally {
    SIMS.lastDay = was;
  }
}

function drive(): Session {
  const s = lastDay(15);
  s.send({ type: 'travel.steer', dx: 1, dy: 0 });
  run(s, 40, () => s.board().b.travel.phase === 'moving');
  run(s, 3);
  return s;
}

/** Ticks after the lever: the crowd is at the walls and hardly any of it has fallen. */
const THICK = 1350;

/** The great battle opens as a save of the last day, for no menu has its start. */
function greatBattle(what: Great): Session {
  const { sim, world, orders } = great(what);
  for (let i = 0; i < THICK; i++) sim.step(world, i === 0 ? orders : []);
  const was = SIMS.lastDay;
  const { log, diary, ...slot } = new Session({ seed: 8, start: 'lastDay' }).slot();
  const text = saveWorld(world).replaceAll(sim.configHash, was.configHash);
  return new Session({ ...slot, world: text, log: { ...log, endTick: world.clock.tick }, diary });
}
const GREAT = Object.fromEntries((Object.keys(BASES) as Great['base'][]).flatMap((base) => [100, 200, 500].flatMap((monsters) => [false, true].map((drives) => [`great-${base}-${monsters}-${drives ? 'driving' : 'standing'}`, () => greatBattle({ base, monsters, drives })] as const))));

const SCENES: Record<string, () => Session> = { ...GREAT, day: () => lastDay(12), night: () => lastDay(22), raid40: () => raid(40), raid200: () => raid(200, true), coming: () => raid(200, true, true), four, drive };

const [folder = 'dist/bench', ...names] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
for (const name of names.length > 0 ? names : Object.keys(SCENES)) {
  const began = Date.now();
  const s = (SCENES[name] as () => Session)();
  s.paused = false;
  const slot: SlotFile = s.slot();
  writeFileSync(join(folder, `${name}.json`), JSON.stringify(slot));
  const { b } = s.board();
  console.log(`${name}: ${modulesOf(s)} modules, ${b.objects.length} things, ${b.monsters.length} monsters, hour ${s.sky.hour.toFixed(1)}, ${((Date.now() - began) / 1000).toFixed(1)} s`);
}
