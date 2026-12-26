/**
 * Presses every button of the game, sensibly and not. A pure function of the world, the seed and the tick, so two
 * runs, a loaded save and a replay all get the same commands. Used by tools/determinism.ts.
 */
import { bindRng, type Rng } from '../../src/core/rng';
import type { World } from '../../src/core';
import type { GameConfig } from '../../src/config';
import { COLUMNS, MARKS } from '../../src/config/day';
import { calendarTick, skyAt, type Sky } from '../../src/sim/battle/calendar';
import { drawAgain, firstDraw } from '../../src/sim/battle/crew';
import { eachStanding, tileOfGround } from '../../src/sim/battle/terrain';
import { footprint } from '../../src/sim/battle/derive';
import { total } from '../../src/sim/battle/goods';
import { mountOn, spanOf } from '../../src/sim/map/tiles';
import type { CommandType, GameCommand } from '../../src/sim/types';

/** The commands of the game: each must be accepted at least once in the runs. */
export const PRESSED = [
  'crew.choose',
  'door.lock',
  'lever.set',
  'travel.set',
  'travel.go',
  'travel.steer',
  'otter.move',
  'otter.arm',
  'crew.stance',
  'turret.aim',
  'turret.hold',
  'otter.aim',
  'build.place',
  'mount.move',
  'object.move',
  'demolish.order',
  'repair.order',
  'rebuild.set',
  'job.cancel',
  'order.undo',
  'device.make',
  'rack.accept',
  'fuel.fill',
  'fuel.choose',
  'generator.start',
  'target.set',
  'target.pause',
  'device.power',
  'research.choose',
  'research.line',
  'otter.mark',
  'otter.shift',
  'otter.diet',
  'otter.activity',
  'otter.do',
  'otter.help',
  'otter.stop',
  'crop.mark',
  'dig.mark',
  'crop.limit',
  'crop.power',
  'crop.harvest',
  'module.place',
  'generator.upgrade',
  'debug.raid',
  'debug.rescue',
  'debug.goods',
  'debug.wreck',
  'debug.build',
] as const satisfies readonly CommandType[];

export function monkey(world: World, config: GameConfig, seed: number): GameCommand[] {
  const b = world.state.battle;
  if (!b) return [];
  const { tick } = world.clock;
  const rng = bindRng({}, (seed * 100003 + tick) >>> 0, 'monkey');
  const out: GameCommand[] = [];
  const { width } = world.state.map;
  if (tick === 0) {
    // Every second pair of seeds plays with otters that were drawn, some of them twice.
    const draw = firstDraw(seed, b.otters.length);
    if (seed % 3 === 0) drawAgain(draw, [true]);
    return [...(seed % 4 < 2 ? [] : [{ type: 'crew.choose', crew: draw.crew } as const]), { type: 'debug.goods', item: config.battle.fuel.item, amount: 40 }];
  }
  // An inner door early on.
  const at = (x: number, y: number): number => (b.deck.y + y) * width + b.deck.x + x;
  if (tick === 1) {
    // What a base cannot do without, and in half of the games the cut is closed; in the others chance has it.
    const { gaps } = config.battle.start;
    return [
      { type: 'build.place', def: 'door', tile: at(3, 6), turned: false },
      ...(gaps.length > 0 ? [at(7, 2), at(6, 2)].map((tile): GameCommand => ({ type: 'build.place', def: 'bed', tile, turned: false })) : []),
      ...(gaps.length > 0 ? [{ type: 'build.place', def: 'workbench', tile: at(5, 7), turned: false } as const] : []),
      // The door between them is raised by itself; in some games a wall takes its place, and the only way to the bare deck is over the ground.
      ...(seed % 2 === 0 ? [...gaps, ...(seed % 4 === 0 ? config.battle.start.doors.filter((d) => d.x === gaps[0]?.x) : [])].map((p): GameCommand => ({ type: 'build.place', def: 'wall', tile: at(p.x, p.y), turned: false })) : []),
    ];
  }
  if (tick < 200) return [];
  if (tick === 200) return [{ type: 'debug.goods', item: 'steel', amount: 75 }, { type: 'debug.goods', item: 'stone', amount: 75 }];
  // The generator is raised early on, and what it takes falls from the sky; then as many modules as it carries, and a rig on each.
  const fitting = b.jobs.find((j) => j.kind === 'upgrade');
  if (fitting) {
    const lacks = Object.keys(fitting.cost).find((item) => total(b, item) < (fitting.cost[item] ?? 0) - (fitting.got[item] ?? 0));
    if (lacks && rng.chance(0.01)) out.push({ type: 'debug.goods', item: lacks, amount: 30 });
  } else if (b.tier < config.battle.growth.tiers.length && rng.chance(0.01)) out.push({ type: 'generator.upgrade' });
  if (rng.chance(0.004)) {
    const parts = [b.deck, ...b.joined];
    const m = rng.pick(parts);
    const [along, last] = [rng.int(0, b.deck.size - 1), b.deck.size - 1];
    const [x, y] = rng.pick([[along, 0], [along, last], [0, along], [last, along]] as const);
    out.push({ type: 'build.place', def: 'rig', tile: (m.y + y) * width + m.x + x, turned: false });
  }
  // Another module as soon as there is a place for it, and steel for it now and then.
  if (1 + b.joined.length < (config.battle.growth.tiers[b.tier - 1]?.modules ?? 1) && !b.jobs.some((j) => j.layer === 'deck') && b.travel.phase === 'anchored' && rng.chance(0.02)) {
    const [dx, dy] = rng.pick([[0, -1], [1, 0], [0, 1], [-1, 0]] as const);
    const from = rng.pick([b.deck, ...b.joined]);
    out.push({ type: 'module.place', tile: (from.y + dy * b.deck.size + rng.int(-3, 3) * dx * dx) * width + from.x + dx * b.deck.size + rng.int(-3, 3) * dy * dy });
  }
  // It comes with its walls: their stone falls from the sky, a load at a time.
  const deck = b.jobs.find((j) => j.layer === 'deck');
  if (deck) {
    // Among so much rubble it would never have its turn: somebody is sent there by hand.
    if (b.travel.phase === 'anchored' && !b.leverDown && rng.chance(0.03)) out.push({ type: 'otter.do', otter: rng.pick(b.otters).id, tile: deck.tile });
    if (b.rebuild && rng.chance(0.05)) out.push({ type: 'rebuild.set', on: false });
    const short = Object.keys(deck.cost).find((item) => total(b, item) - (deck.got[item] ?? 0) < Math.min(75, (deck.cost[item] ?? 0) - (deck.got[item] ?? 0)));
    if (short && rng.chance(0.02)) out.push({ type: 'debug.goods', item: short, amount: 75 });
  }
  // The turrets fire, are loaded by whoever is told to, and now and then the wall falls under one that is being loaded.
  const guns = Object.keys(b.magazines).map(Number);
  if (guns.length > 0) {
    const luck = bindRng({}, (seed * 100003 + tick) >>> 0, 'monkey.loading');
    if (luck.chance(0.005)) out.push({ type: 'otter.do', otter: luck.pick(b.otters).id, tile: luck.pick(guns) });
    const ammo = config.battle.weapons[world.state.map.mount[String(luck.pick(guns))]?.def ?? '']?.ammo;
    if (ammo && total(b, ammo.item) === 0 && luck.chance(0.02)) out.push({ type: 'debug.goods', item: ammo.item, amount: ammo.holds });
    // Not a wall that monsters are at: without a tick, whoever pushes there is set back by a part of its step, and that is checked for.
    const loaded = b.otters.find((o) => o.haul?.to.at === 'mount');
    if (loaded?.haul && b.places.length === 0 && luck.chance(0.004)) out.push({ type: 'debug.wreck', tile: loaded.haul.to.id });
  }
  const sky = skyAt(config, calendarTick(b, world.clock));
  // The backbone: big raids keep coming, the lever mostly follows them, and the machine mostly runs from the dark.
  if (!b.raid && b.leverDown && rng.chance(0.05)) out.push({ type: 'lever.set', down: false });
  if (!b.raid && !b.leverDown && !sky.quiet && rng.chance(b.travel.phase === 'moving' ? 0.03 : 0.0006)) out.push({ type: 'debug.raid', count: rng.pick([0, 10, 40]) });
  if (b.raid && !b.leverDown && rng.chance(0.02)) out.push({ type: 'lever.set', down: true });
  // In two of three games somebody calls for help now and then, and mostly it goes there, straight at the bunker. That is one
  // more fight: the third game is left the time to come to the dark and out of it.
  const { signal } = b.rescue;
  const calls = seed % 3 !== 1;
  if (calls && b.otters.length < config.battle.rescue.crewMost && !signal && b.rescue.comes < 0 && !b.raid && b.travel.phase === 'anchored' && !sky.quiet && rng.chance(0.002)) out.push({ type: 'debug.rescue' });
  if (signal?.phase === 'calls' && b.travel.phase === 'anchored' && !b.travel.leaving && rng.chance(0.02)) out.push({ type: 'travel.go', x: signal.x - b.deck.x, y: signal.y - b.deck.y });
  if (sky.dark && b.travel.phase !== 'moving' && rng.chance(0.03)) out.push({ type: 'travel.set', moving: true });
  if (!sky.dark && b.travel.phase === 'moving' && rng.chance(0.004)) out.push({ type: 'travel.set', moving: false });
  // A part that is open gets its walls, with a door through the old hull.
  const opens = b.joined.filter((m) => !m.closed);
  if (opens.length > 0 && rng.chance(0.05)) {
    const open = rng.pick(opens);
    const { size } = b.deck;
    const along = rng.int(0, size - 1);
    const [x, y] = rng.pick([[along, 0], [along, size - 1], [0, along], [size - 1, along]] as const);
    const inHull = open.x + x >= b.deck.x && open.y + y >= b.deck.y && open.x + x < b.deck.x + size && open.y + y < b.deck.y + size;
    if (!inHull) out.push({ type: 'build.place', def: 'wall', tile: (open.y + y) * width + open.x + x, turned: false });
    if (rng.chance(0.3)) out.push({ type: 'debug.goods', item: 'stone', amount: 60 });
    const doors = Object.keys(world.state.map.base).filter((k) => {
      const [tx, ty] = [Number(k) % width, Math.floor(Number(k) / width)];
      return [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dy]) => tx + dx! >= open.x && ty + dy! >= open.y && tx + dx! < open.x + size && ty + dy! < open.y + size);
    });
    if (doors.length > 0 && rng.chance(0.2)) out.push({ type: 'build.place', def: 'door', tile: Number(rng.pick(doors)), turned: false });
  }
  // The three that make more of what there is, and something to find out: else chance would hardly ever bring them all together.
  const { objects, research } = config.battle;
  if (!b.leverDown && rng.chance(0.02)) {
    const def = rng.pick(Object.keys(objects).filter((id) => objects[id]?.device?.researches || objects[id]?.device?.recipes));
    const spot = at(rng.int(1, b.deck.size - 2), rng.int(1, b.deck.size - 2));
    if (!b.objects.some((o) => o.def === def) && !b.jobs.some((j) => j.def === def)) out.push({ type: 'build.place', def, tile: spot, turned: rng.chance(0.5), flipped: rng.chance(0.5) });
  }
  if (b.research.line.length === 0 && rng.chance(0.03)) out.push({ type: 'research.choose', project: rng.pick(Object.keys(research)) });
  const patient = b.otters.some((o) => o.care?.ordered) ? undefined : b.otters.find((o) => o.down && o.bed < 0);
  const helpers = b.otters.filter((o) => !o.down);
  const bleeds = helpers.find((o) => o.bleeding > 0 && o.stopping === 0);
  if (bleeds && rng.chance(0.01)) out.push({ type: 'otter.stop', otter: bleeds.id });
  if (patient && helpers.length > 0 && rng.chance(0.06)) out.push({ type: 'otter.help', otter: rng.pick(helpers).id, patient: patient.id });
  if (rng.chance(0.002)) out.push({ type: 'debug.goods', item: rng.pick(Object.keys(config.battle.items)), amount: rng.int(1, 60) });
  // Something to dig outside, most of the time.
  if (b.travel.phase === 'anchored' && !sky.dark && rng.chance(Object.keys(b.land.marked).length === 0 ? 0.03 : 0.002)) {
    const tiles: number[] = [];
    eachStanding(config.battle, world.meta.seed, b, width, world.state.map.height, (tile) => {
      if (rng.chance(0.2)) tiles.push(tile);
    });
    // And here and there the bare ground, for raw fuel.
    if (rng.chance(0.4)) for (let i = 0; i < 4; i++) tiles.unshift((b.deck.y + rng.int(-12, b.deck.size + 11)) * width + b.deck.x + rng.int(-12, b.deck.size + 11));
    if (tiles.length > 0) out.push({ type: 'dig.mark', tiles: tiles.slice(0, 400), on: rng.chance(0.8) });
  }
  // A gun that takes a block of walls, at the hull: where the fewest walls are lacking those first, then the gun itself, which nobody can order yet.
  const large = Object.keys(config.buildings).filter((id) => config.buildings[id]?.layer === 'mount' && (config.buildings[id]?.w ?? 1) * (config.buildings[id]?.h ?? 1) > 1);
  const { map } = world.state;
  // Dice of their own, so that the rest of the play stays as it is.
  const dice = bindRng({}, (seed * 100003 + tick) >>> 0, 'largeGuns');
  if (large.length > 0 && Object.values(map.mount).filter((m) => large.includes(m.def)).length < 2 && dice.chance(0.02)) {
    const def = dice.pick(large);
    const { w = 1, h = 1 } = config.buildings[def] ?? {};
    const bears = (t: number): boolean => config.buildings[map.base[String(t)]?.def ?? '']?.mountable === true && map.base[String(t)]?.wrecked === false;
    const spots = Array.from({ length: b.deck.size - w + 1 }, (_, x) => [0, b.deck.size - h].map((y) => at(x, y))).flat().map((tile) => ({ tile, span: spanOf(map, config, def, tile) }));
    const things = new Set(b.objects.flatMap((o) => footprint(config.battle.objects[o.def]!, o.tile, o.turned, width)));
    const open = spots.filter((s) => s.span.every((t) => !things.has(t) && mountOn(map, config, t) < 0 && (bears(t) || !map.base[String(t)])));
    const best = open.sort((p, q) => p.span.filter((t) => !bears(t)).length - q.span.filter((t) => !bears(t)).length)[0];
    if (best?.span.every(bears)) {
      if (!b.leverDown) out.push({ type: 'debug.build', tile: best.tile, def });
    } else {
      const lacks = (best?.span ?? []).filter((t) => !bears(t));
      if (lacks.length > 0 && total(b, 'stone') < 40) out.push({ type: 'debug.goods', item: 'stone', amount: 20 });
      for (const tile of lacks) {
        if (!b.jobs.some((job) => job.tile === tile)) out.push({ type: 'build.place', def: 'wall', tile, turned: false });
        // By itself nobody would come to it before the run ends.
        else if (!b.raid) out.push({ type: 'otter.do', otter: dice.pick(b.otters).id, tile });
      }
    }
  }
  if (rng.chance(b.raid ? 0.03 : 0.1)) out.push(anything(world, config, sky, rng));
  const doors = Object.keys(world.state.map.base).filter((k) => world.state.map.base[k]?.door);
  if (doors.length > 0 && rng.chance(0.004)) out.push({ type: 'door.lock', tile: Number(rng.pick(doors)), locked: rng.chance(0.5) });
  return out;
}

function anything(world: World, config: GameConfig, sky: Sky, rng: Rng): GameCommand {
  const { map, battle: b } = world.state;
  if (!b) return { type: 'order.undo' };
  const { items, objects, day } = config.battle;
  /** The first module, or one that was joined. */
  const part = (): { x: number; y: number } => (b.joined.length > 0 && rng.chance(0.4) ? rng.pick(b.joined) : b.deck);
  const deckTile = (): number => {
    const { x, y } = part();
    return (y + rng.int(0, b.deck.size - 1)) * map.width + x + rng.int(0, b.deck.size - 1);
  };
  const someone = (): number => (rng.chance(0.1) ? -1 : rng.pick(b.otters).id);
  const tile = (): number => (rng.chance(0.95) ? deckTile() : rng.int(-5, map.width * map.height + 5));
  const innerTile = (): number => (b.deck.y + rng.int(1, b.deck.size - 2)) * map.width + b.deck.x + rng.int(1, b.deck.size - 2);
  const mounts = Object.keys(map.mount).map(Number);
  const broken = [...Object.keys(b.damage), ...Object.keys(map.base).filter((k) => map.base[k]?.wrecked)];
  const racks = b.objects.filter((o) => (objects[o.def]?.rackVolume ?? 0) > 0);
  const devices = b.objects.filter((o) => objects[o.def]?.device);
  const item = (): string => (rng.chance(0.9) ? rng.pick(Object.keys(items)) : 'nothing');
  const turned = rng.chance(0.5);
  const crops = Object.keys(day.crops);
  const flipped = rng.chance(0.5);
  const make: (() => GameCommand)[] = [
    () => (rng.chance(0.05) ? { type: 'debug.raid', count: rng.int(0, 40) } : { type: 'rebuild.set', on: rng.chance(0.8) }),
    () => ({ type: 'lever.set', down: rng.chance(0.7) }),
    () => ({ type: 'travel.set', moving: rng.chance(sky.dark ? 0.9 : 0.4) }),
    () => ({ type: 'travel.go', x: b.travel.x + rng.int(-40, 40), y: b.travel.y + rng.int(-40, 40) }),
    () => (rng.chance(sky.dark ? 1 : 0.2) ? { type: 'travel.steer', dx: rng.int(-3, 3), dy: rng.int(-3, 3) } : { type: 'travel.set', moving: false }),
    () => ({ type: 'fuel.fill', on: rng.chance(0.7) }),
    () => ({ type: 'fuel.choose', choice: rng.pick(['refinedFirst', 'rawOnly'] as const) }),
    () => ({ type: 'generator.start' }),
    () => ({ type: 'otter.move', otter: rng.chance(0.9) ? rng.pick(b.otters).id : 999, tile: tile() }),
    () => ({ type: 'otter.arm', otter: rng.pick(b.otters).id, on: rng.chance(0.3) }),
    () => ({ type: 'crew.stance', stance: rng.pick(['post', 'inside'] as const) }),
    () => ({ type: 'build.place', def: rng.pick(['wall', 'door', 'door', 'turret', 'mortar', 'firingStep', 'bed', 'hospital', 'gearRack', 'fuelTank', 'fuelTank', 'pebbleBoard', 'nothing']), tile: tile(), turned, more: rng.chance(0.3) }),
    () => ({ type: 'build.place', def: rng.pick(['door', 'wall', 'firingStep', 'materialRack', 'smelter', 'stove', 'freezerRack', 'workbench', 'refinery', 'researchBench']), tile: innerTile(), turned, flipped }),
    () => ({ type: 'build.place', def: rng.pick(['turret', 'mortar']), tile: Number(rng.pick(Object.keys(map.base))), turned }),
    () => ({ type: 'mount.move', from: rng.chance(0.9) && mounts.length > 0 ? rng.pick(mounts) : tile(), to: rng.chance(0.8) ? Number(rng.pick(Object.keys(map.base))) : tile() }),
    () => ({ type: 'object.move', object: rng.pick(b.objects).id, tile: tile(), turned, flipped }),
    () => ({ type: 'demolish.order', tile: mounts.length > 0 && rng.chance(0.3) ? rng.pick(mounts) : tile(), more: rng.chance(0.3) }),
    () => ({ type: 'repair.order', tile: broken.length > 0 && rng.chance(0.7) ? Number(rng.pick(broken)) : tile() }),
    () => {
      const job = b.jobs.length > 0 && rng.chance(0.6) ? rng.pick(b.jobs) : undefined;
      return { type: 'job.cancel', job: job && (job.layer !== 'deck' || rng.chance(0.1)) ? job.id : -1, more: rng.chance(0.3) };
    },
    () => {
      const o = rng.pick(devices.length > 0 ? devices : b.objects);
      const own = objects[o.def]?.device?.makes ?? [];
      return { type: 'device.make', object: o.id, item: own.length > 0 && rng.chance(0.7) ? rng.pick(own) : item() };
    },
    () => ({ type: 'rack.accept', tile: rng.chance(0.9) && racks.length > 0 ? rng.pick(racks).tile : tile(), item: item(), on: rng.chance(0.7), alone: rng.chance(0.3) }),
    () => ({ type: 'door.lock', tile: tile(), locked: rng.chance(0.5) }),
    () => ({ type: 'target.pause', item: rng.pick([...Object.keys(day.targets), 'shale']), on: rng.chance(0.4) }),
    () => ({ type: 'target.set', item: rng.pick([...Object.keys(day.targets), 'shale']), way: rng.pick(['count', 'stock', 'endless'] as const), amount: rng.int(0, 60) }),
    () => ({ type: 'device.power', object: rng.pick(devices.length > 0 ? devices : b.objects).id, on: rng.chance(0.7) }),
    () => ({ type: 'research.choose', project: rng.pick([...Object.keys(config.battle.research), 'nothing']) }),
    () => ({ type: 'research.line', project: rng.pick([...Object.keys(config.battle.research), 'nothing']), on: rng.chance(0.7) }),
    () => ({ type: 'otter.mark', otter: rng.pick(b.otters).id, column: rng.pick(COLUMNS), mark: rng.pick(MARKS) }),
    () => ({ type: 'otter.shift', otter: someone(), shift: rng.pick(['day', 'night'] as const) }),
    () => ({ type: 'otter.diet', otter: someone(), diet: rng.pick(['normal', 'sparing', 'luxury'] as const) }),
    () => ({ type: 'otter.activity', otter: someone(), activity: rng.pick(['normal', 'overwork', 'cure'] as const) }),
    () => {
      const work = [...b.jobs.filter((j) => j.layer !== 'deck').map((j) => j.tile), ...devices.map((o) => o.tile), ...broken.map(Number), ...Object.keys(b.land.marked).slice(0, 3).map((key) => tileOfGround(b, key, map.width, map.height))];
      return { type: 'otter.do', otter: rng.pick(b.otters).id, tile: work.length > 0 && rng.chance(0.9) ? rng.pick(work) : tile() };
    },
    () => ({ type: 'otter.help', otter: rng.pick(b.otters).id, patient: (b.otters.find((o) => o.down) ?? rng.pick(b.otters)).id }),
    () => ({ type: 'otter.stop', otter: rng.pick(b.otters).id }),
    () => ({ type: 'crop.mark', tiles: Array.from({ length: rng.int(1, 4) }, tile), def: rng.pick(crops), more: rng.chance(0.3) }),
    () => ({ type: 'order.undo' }),
    () => ({ type: 'demolish.order', tile: Number(rng.pick(Object.keys(b.crops).length > 0 ? Object.keys(b.crops) : ['0'])) }),
    () => ({ type: 'crop.limit', def: rng.pick(crops), amount: rng.int(-2, 60) }),
    () => {
      const lamps = Object.keys(b.crops).filter((key) => (day.crops[b.crops[key]?.def ?? '']?.draw ?? 0) > 0).map(Number);
      const tiles = lamps.length > 0 && rng.chance(0.9) ? (rng.chance(0.5) ? lamps : [rng.pick(lamps)]) : [tile()];
      const on = rng.chance(0.6);
      // Where there are no lamps the same draw harvests what grows there.
      const racks = Object.keys(b.crops).map(Number);
      return lamps.length === 0 && racks.length > 0 ? { type: 'crop.harvest', tiles: [racks[(tiles[0] as number) % racks.length] as number], on } : { type: 'crop.power', tiles, on };
    },
    () => ({ type: 'module.place', tile: tile() }),
    // Plans that wait for others: a turret on a planned wall, and something in the place of what is to go.
    () => {
      const walls = b.jobs.filter((j) => j.layer === 'base' && j.kind !== 'demolish');
      return { type: 'build.place', def: rng.pick(['turret', 'mortar']), tile: walls.length > 0 ? rng.pick(walls).tile : tile(), turned };
    },
    () => {
      const away = b.jobs.flatMap((j) => (j.layer === 'object' && j.kind === 'move' ? b.objects.filter((o) => o.id === j.from).map((o) => o.tile) : j.kind === 'demolish' ? [j.tile] : j.kind === 'move' ? [j.from] : []));
      const to = away.length > 0 ? rng.pick(away) : tile();
      return rng.chance(0.5) ? { type: 'object.move', object: rng.pick(b.objects).id, tile: to, turned } : { type: 'build.place', def: rng.pick(['bed', 'materialRack', 'smelter', 'wall', 'turret']), tile: to, turned };
    },
    // Something new where something stands.
    () => {
      const o = rng.pick(b.objects);
      const turret = Object.keys(map.mount);
      return turret.length > 0 && rng.chance(0.3) ? { type: 'build.place', def: rng.pick(['turret', 'mortar', 'flame']), tile: Number(rng.pick(turret)), turned } : { type: 'build.place', def: rng.pick(['bed', 'materialRack', 'freezerRack', 'stove', 'wall', o.def]), tile: o.tile, turned: rng.chance(0.8) ? o.turned : turned };
    },
    () => ({ type: 'debug.wreck', tile: tile() }),
    () => ({ type: 'debug.build', tile: tile(), def: Object.keys(config.buildings)[0] ?? '' }),
    // A better wall or door over one that stands: mostly for nothing, now and then in earnest.
    () => ({ type: 'build.place', def: rng.pick(config.battle.walls.steps.flatMap((s) => [s.wall, s.door])), tile: Number(rng.pick(Object.keys(map.base))), turned }),
    () => {
      const guns = Object.keys(map.mount).map(Number);
      if (rng.chance(0.3)) return { type: 'turret.hold', tiles: guns.length > 0 ? guns : [tile()], place: rng.int(0, map.width * map.height - 1) };
      return { type: 'turret.aim', tiles: guns.length > 0 ? guns : [tile()], monster: b.monsters.length > 0 && rng.chance(0.8) ? rng.pick(b.monsters).id : -1 };
    },
    () => ({ type: 'otter.aim', otters: rng.chance(0.5) ? b.otters.map((o) => o.id) : [someone()], monster: b.monsters.length > 0 && rng.chance(0.8) ? rng.pick(b.monsters).id : -1 }),
  ];
  return rng.pick(make)();
}
