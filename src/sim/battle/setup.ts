/** The finished base a battle starts with, and the rocks around it. */
import type { GameConfig } from '../../config';
import type { Rng } from '../../core/rng';
import { emptyMap, placeBuilding, resetMap } from '../map/edit';
import type { MapState, TileIndex } from '../map/types';
import { FOUR } from './derive';
import type { BattleState } from './types';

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
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) must(placeBuilding(map, config, null, at(x, y), cfg.start.outerWall));
    }
  }
  for (const t of cfg.start.turrets) must(placeBuilding(map, config, null, at(t.x, t.y), t.def));
  let nextId = 1;
  const battle: BattleState = {
    deck: { x: margin, y: margin, size },
    terrain: scatterRocks(config, rng('terrain'), side),
    objects: cfg.start.objects.map((o) => ({ id: nextId++, def: o.def, tile: at(o.x, o.y), turned: o.turned })),
    objectsRev: 0,
    damage: {},
    materials: cfg.start.materials,
    powerLevel: 0,
    leverDown: false,
    raid: null,
    records: [],
    monsters: [],
    places: [],
    otters: cfg.start.otters.map((o) => ({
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

/** Small groups of rock tiles in rings around the machine, none within the clearance. */
function scatterRocks(config: GameConfig, rng: Rng, side: number): Record<string, string> {
  const { rocks, deck } = config.battle;
  const last = deck.margin + deck.size - 1;
  /** Tiles between a tile and the machine, counted along the longer axis. */
  const away = (x: number, y: number): number => Math.max(deck.margin - x, x - last, deck.margin - y, y - last);
  const out: Record<string, string> = {};
  for (const ring of rocks.rings) {
    for (let k = 0; k < ring.groups; k++) {
      // A random tile of the ring: draw from the square around it until one fits.
      let x: number;
      let y: number;
      do {
        x = rng.int(deck.margin - ring.to, last + ring.to);
        y = rng.int(deck.margin - ring.to, last + ring.to);
      } while (away(x, y) < ring.from);
      const want = rng.int(rocks.minTiles, rocks.maxTiles);
      for (let n = 0; n < want; n++) {
        if (away(x, y) > rocks.clearance && x > 0 && y > 0 && x < side - 1 && y < side - 1) out[String(y * side + x)] = rocks.def;
        const [dx, dy] = rng.pick(FOUR);
        x += dx;
        y += dy;
      }
    }
  }
  return out;
}
