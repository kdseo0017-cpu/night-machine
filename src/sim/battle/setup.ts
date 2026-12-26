/** The base a run starts with. */
import type { GameConfig } from '../../config';
import type { Rng } from '../../core/rng';
import { emptyMap, placeBuilding, resetMap, wreckTile } from '../map/edit';
import type { MapState, TileIndex } from '../map/types';
import { hourTicks } from './calendar';
import { isInside, isOuterTile, onDeck } from './derive';
import { keepsFor, volumeOf } from './goods';
import { makeObject } from './jobs';
import { newOtter } from './crew';
import { newCrop } from './crops';
import { ammoOf } from './rounds';
import { startSkills } from './skills';
import { crush } from './terrain';
import type { BattleState, Goods, Magazine } from './types';

/** Throws on a start layout the map refuses: a mistake in the config, never a player's doing. */
function must(result: { ok: true } | { ok: false; reason: string }): void {
  if (!result.ok) throw new Error(`battle start: ${result.reason}`);
}

/** Ticks: no wait of any rule reaches this far back. */
const LONG_AGO = 1e6;

export function setUpBattle(config: GameConfig, rng: (stream: string) => Rng, seed: number): { map: MapState; battle: BattleState } {
  const cfg = config.battle;
  const { size, margin } = cfg.deck;
  const side = size + 2 * margin;
  const at = (x: number, y: number): TileIndex => (margin + y) * side + margin + x;
  const map = emptyMap();
  const deck = { x: margin, y: margin, size };
  const joined = cfg.start.modules.map((m) => ({ x: margin + m.x, y: margin + m.y, closed: m.closed }));
  const all = Array.from({ length: side * side }, (_, t) => t);
  must(resetMap(map, side, side, all.filter((t) => onDeck({ deck, joined }, side, t))));
  const listed = (list: readonly { x: number; y: number }[], t: TileIndex): boolean => list.some((p) => at(p.x, p.y) === t);
  for (const t of all) {
    if (!isInside({ deck, joined }, side, t) || !isOuterTile({ deck, joined }, side, t) || listed(cfg.start.gaps, t)) continue;
    const door = cfg.start.doors.find((d) => at(d.x, d.y) === t);
    must(placeBuilding(map, config, null, t, door?.def ?? cfg.start.outerWall));
    if (listed(cfg.start.wrecks, t)) must(wreckTile(map, config, null, t));
  }
  for (const t of cfg.start.turrets) must(placeBuilding(map, config, null, at(t.x, t.y), t.def));
  let nextId = 1;
  const { start } = cfg;
  const objects = start.objects.map((o) => makeObject(cfg, nextId++, o.def, at(o.x, o.y), o.turned, o.flipped));
  const stock: Record<string, Goods> = {};
  const made: Goods = {};
  const count = (item: string, amount: number): void => {
    if (amount > 0) made[item] = (made[item] ?? 0) + amount;
  };
  const fresh: Record<string, Record<string, number>> = {};
  // Fuel goes into the tanks.
  for (const o of objects) {
    const holds = cfg.objects[o.def]?.tankVolume ?? 0;
    for (const item of holds > 0 ? Object.keys(start.goods).filter((x) => cfg.items[x]?.fuel) : []) {
      const amount = Math.min((start.goods[item] ?? 0) - (made[item] ?? 0), Math.floor((holds - volumeOf(cfg, o.holds)) / (cfg.items[item]?.volume ?? 1)));
      if (amount > 0) o.holds[item] = amount;
      count(item, amount);
    }
  }
  let racks = objects.filter((o) => (cfg.objects[o.def]?.rackVolume ?? 0) > 0);
  const free = new Map(racks.map((o) => [o, cfg.objects[o.def]?.rackVolume ?? 0]));
  for (const item of Object.keys(start.goods)) {
    const volume = cfg.items[item]?.volume ?? 1;
    let left = (start.goods[item] ?? 0) - (made[item] ?? 0);
    count(item, left);
    for (const o of racks) {
      if (!o.accepts.includes(item)) continue;
      const amount = Math.min(left, Math.floor((free.get(o) ?? 0) / volume));
      if (amount <= 0) continue;
      (stock[String(o.tile)] ??= {})[item] = amount;
      if (keepsFor(cfg, item) !== null) (fresh[String(o.tile)] ??= {})[item] = 1;
      free.set(o, (free.get(o) ?? 0) - amount * volume);
      left -= amount;
    }
    if (left > 0) throw new Error(`battle start: no room for ${left} ${item}`);
    // The next kind starts on the next rack that is still empty, so that the racks show at a glance what they hold.
    racks = [...racks.filter((o) => !stock[String(o.tile)]), ...racks.filter((o) => stock[String(o.tile)])];
  }
  for (const { item, amount, x, y, wide } of start.piles) {
    const fits = Math.floor(cfg.goods.floorVolume / (cfg.items[item]?.volume ?? 1));
    count(item, amount);
    for (let i = 0; i * fits < amount; i++) {
      const key = String(at(x + (i % wide), y + Math.floor(i / wide)));
      if (stock[key]) throw new Error(`battle start: two piles at ${key}`);
      stock[key] = { [item]: Math.min(fits, amount - i * fits) };
      if (keepsFor(cfg, item) !== null) fresh[key] = { [item]: 1 };
    }
  }
  const heart = objects.find((o) => cfg.objects[o.def]?.fuelStore);
  if (heart && start.fuel > 0) heart.holds[cfg.fuel.item] = start.fuel;
  count(cfg.fuel.item, start.fuel);
  // The turrets of the start are full [ops 2026-12-26, for testing].
  const magazines: Record<string, Magazine> = {};
  for (const t of start.turrets) {
    const ammo = ammoOf(cfg, t.def);
    if (!ammo) continue;
    magazines[String(at(t.x, t.y))] = { holds: { [ammo.item]: ammo.holds }, begun: 0 };
    count(ammo.item, ammo.holds);
  }
  const hour = hourTicks(config);
  const battle: BattleState = {
    deck,
    joined,
    tier: 1,
    land: { left: {}, pumped: {}, marked: {}, heaps: {} },
    objects,
    objectsRev: 0,
    damage: {},
    stock,
    fresh,
    crops: Object.fromEntries(start.crops.map((c) => [String(at(c.x, c.y)), newCrop(c.def)])),
    cropLimits: {},
    rebuild: cfg.work.autoRebuild,
    spared: [],
    batch: [],
    targets: Object.fromEntries(Object.entries(cfg.day.targets).map(([item, t]) => [item, { way: start.targets[item] === undefined ? t.way : 'stock', amount: start.targets[item] ?? t.amount, count: 0, turn: 0, resting: false }])),
    shifted: { any: -LONG_AGO, items: {} },
    foodTold: { crisis: false, short: '' },
    made,
    used: {},
    dug: {},
    research: { line: [], progress: {}, done: [...start.research] },
    fuel: { fire: 0, running: start.fuel > 0, choice: 'refinedFirst', filling: false, ordered: false },
    travel: { phase: 'anchored', left: 0, x: 0, y: 0, gone: 0, step: { dx: 1, dy: 0, done: 0 }, way: null, leaving: false, course: { dx: 1, dy: 0 } },
    startTick: start.hour * hour,
    era: { grace: -1, credit: 0, dark: false, short: false, survived: 0, keeper: -1, early: -1 },
    signal: start.signal,
    signalLog: [],
    adjust: 1,
    nextRaid: Math.round(rng('raids').range(start.firstRaid.from, start.firstRaid.to) * hour),
    sides: [],
    rescue: { next: -1, signal: null, empty: [], comes: -1, joined: null },
    leverDown: false,
    raid: null,
    records: [],
    monsters: [],
    places: [],
    otters: start.otters.map((o, index) => newOtter(cfg, nextId++, o.name, { x: margin + o.x, y: margin + o.y }, startSkills(cfg, index))),
    stance: 'post',
    jobs: [],
    shells: [],
    magazines,
    aiming: {},
    doors: {},
    nextId: 0,
  };
  battle.nextId = nextId;
  crush(cfg, seed, battle, map.width);
  return { map, battle };
}
