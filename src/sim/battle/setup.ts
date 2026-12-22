/** The base a run starts with. */
import type { GameConfig } from '../../config';
import type { Rng } from '../../core/rng';
import { emptyMap, placeBuilding, resetMap } from '../map/edit';
import type { MapState, TileIndex } from '../map/types';
import { hourTicks } from './calendar';
import { makeObject } from './jobs';
import type { BattleState, Goods } from './types';

/** Throws on a start layout the map refuses: a mistake in the config, never a player's doing. */
function must(result: { ok: true } | { ok: false; reason: string }): void {
  if (!result.ok) throw new Error(`battle start: ${result.reason}`);
}

export function setUpBattle(config: GameConfig, rng: (stream: string) => Rng): { map: MapState; battle: BattleState } {
  const cfg = config.battle;
  const { size, margin } = cfg.deck;
  const side = size + 2 * margin;
  const at = (x: number, y: number): TileIndex => (margin + y) * side + margin + x;
  const map = emptyMap();
  const tiles: TileIndex[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) tiles.push(at(x, y));
  must(resetMap(map, side, side, tiles));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x !== 0 && y !== 0 && x !== size - 1 && y !== size - 1) continue;
      const door = cfg.start.doors.find((d) => d.x === x && d.y === y);
      must(placeBuilding(map, config, null, at(x, y), door?.def ?? cfg.start.outerWall));
    }
  }
  for (const t of cfg.start.turrets) must(placeBuilding(map, config, null, at(t.x, t.y), t.def));
  let nextId = 1;
  const { start } = cfg;
  const objects = start.objects.map((o) => makeObject(cfg, nextId++, o.def, at(o.x, o.y), o.turned));
  const stock: Record<string, Goods> = {};
  const made: Goods = {};
  const count = (item: string, amount: number): void => {
    if (amount > 0) made[item] = (made[item] ?? 0) + amount;
  };
  let racks = objects.filter((o) => (cfg.objects[o.def]?.rackVolume ?? 0) > 0);
  const free = new Map(racks.map((o) => [o, cfg.objects[o.def]?.rackVolume ?? 0]));
  for (const item of Object.keys(start.goods)) {
    const volume = cfg.items[item]?.volume ?? 1;
    let left = start.goods[item] ?? 0;
    count(item, left);
    for (const o of racks) {
      const amount = Math.min(left, Math.floor((free.get(o) ?? 0) / volume));
      if (amount <= 0) continue;
      (stock[String(o.tile)] ??= {})[item] = amount;
      free.set(o, (free.get(o) ?? 0) - amount * volume);
      left -= amount;
    }
    if (left > 0) throw new Error(`battle start: no room for ${left} ${item}`);
    // The next kind starts on the next rack that is still empty, so that the racks show at a glance what they hold.
    racks = [...racks.filter((o) => !stock[String(o.tile)]), ...racks.filter((o) => stock[String(o.tile)])];
  }
  const heart = objects.find((o) => cfg.objects[o.def]?.fuelStore);
  if (heart && start.fuel > 0) heart.holds[cfg.fuel.item] = start.fuel;
  count(cfg.fuel.item, start.fuel);
  const hour = hourTicks(config);
  const battle: BattleState = {
    deck: { x: margin, y: margin, size },
    objects,
    objectsRev: 0,
    damage: {},
    stock,
    made,
    used: {},
    dug: {},
    fuel: { burnt: 0, filling: false, ordered: false },
    travel: { phase: 'anchored', left: 0, gone: 0 },
    startTick: start.hour * hour,
    era: { grace: -1, credit: 0, dark: false, short: false, survived: 0 },
    signal: start.signal,
    signalLog: [],
    adjust: 1,
    nextRaid: Math.round(rng('raids').range(start.firstRaid.from, start.firstRaid.to) * hour),
    leverDown: false,
    raid: null,
    records: [],
    monsters: [],
    places: [],
    otters: start.otters.map((o) => ({
      id: nextId++,
      name: o.name,
      hp: cfg.otter.hp,
      down: false,
      outfit: 'work',
      swapping: 0,
      resting: 0,
      order: -1,
      post: -1,
      job: -1,
      device: -1,
      stint: 0,
      haul: null,
      carry: null,
      asleep: false,
      armed: false,
      reload: 0,
      x: margin + o.x,
      y: margin + o.y,
      toX: margin + o.x,
      toY: margin + o.y,
      cost: 0,
      progress: 0,
    })),
    stance: 'post',
    jobs: [],
    shells: [],
    aiming: {},
    doors: {},
    nextId: 0,
  };
  battle.nextId = nextId;
  return { map, battle };
}
