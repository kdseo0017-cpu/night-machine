/**
 * Battle invariants: what must hold after every tick, whatever the player does. Written straight from the rules
 * and the state, without the derived data, so that they catch mistakes there too. One message per broken rule.
 */
import type { GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { TileIndex } from '../map/types';
import { crowdTiles, footprint, isOuterTile, objectDef } from './derive';
import { pushMultiplier } from './monsters';
import { powerRatio } from './power';
import type { BattleState, Stride } from './types';

export function checkBattle(world: World, config: GameConfig): string[] {
  const { state } = world;
  const b = state.battle;
  if (!b) return [];
  const out: string[] = [];
  const { map } = state;
  const cfg = config.battle;
  const width = map.width;
  const tileOf = (s: Stride): TileIndex => s.y * width + s.x;
  const closed = new Set<TileIndex>();
  for (const key of Object.keys(map.base)) {
    const base = map.base[key];
    if (base && !base.wrecked && (config.buildings[base.def]?.blocksMove || (base.door && !base.door.open))) closed.add(Number(key));
  }
  const furniture = new Map<TileIndex, number>();
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    for (const t of footprint(def, o.tile, o.turned, width)) {
      if (furniture.has(t)) out.push(`objects ${furniture.get(t)} and ${o.id} share tile ${t}`);
      furniture.set(t, o.id);
      if (map.base[String(t)] || isOuterTile(b, width, t)) out.push(`object ${o.id} stands on a wall tile ${t}`);
      if (def.blocksMove) closed.add(t);
    }
  }
  const rock = (t: TileIndex): boolean => cfg.terrain[b.terrain[String(t)] ?? '']?.blocksMove === true;

  // Monsters: one standing per tile, always on ground.
  const standing = new Map<TileIndex, number>();
  const byId = new Map(b.monsters.map((m) => [m.id, m]));
  if (byId.size !== b.monsters.length) out.push('two monsters share an id');
  for (const m of b.monsters) {
    const t = tileOf(m);
    if (closed.has(t) || rock(t)) out.push(`monster ${m.id} is inside a wall, rock or furniture at ${t}`);
    if (!(m.hp > 0)) out.push(`monster ${m.id} lives with ${m.hp} health`);
    const holds = m.role === 'toCrowd' ? m.crowdTile : m.role === 'strike' || m.role === 'push' || m.role === 'otter' ? t : -1;
    if (holds >= 0) {
      if (standing.has(holds)) out.push(`monsters ${standing.get(holds)} and ${m.id} stand on tile ${holds}`);
      standing.set(holds, m.id);
    }
    const inPlace = m.role === 'strike' || m.role === 'stepUp' || m.role === 'push' || m.role === 'toCrowd';
    if (inPlace !== (m.place !== '')) out.push(`monster ${m.id} is ${m.role} with place '${m.place}'`);
    if (m.role === 'otter' && b.otters.find((o) => o.id === m.target)?.down !== false) out.push(`monster ${m.id} strikes an otter that is down`);
  }

  // Strike places: one striker, facing an intact wall straight on, with a crowd that fits behind it.
  const placeIds = new Set<string>();
  const crowdMax = 1 + cfg.push.rows.reduce((sum, n) => sum + n, 0);
  for (const p of b.places) {
    if (placeIds.has(p.id)) out.push(`strike place ${p.id} is held twice`);
    placeIds.add(p.id);
    if (Math.abs(p.tile - p.wall) !== 1 && Math.abs(p.tile - p.wall) !== width) out.push(`strike place ${p.id} is not face to face`);
    if (!closed.has(p.wall) || !map.base[String(p.wall)]) out.push(`strike place ${p.id} has no wall or door to strike`);
    const striker = byId.get(p.striker);
    if (!striker || striker.place !== p.id || (striker.role !== 'strike' && striker.role !== 'stepUp')) out.push(`strike place ${p.id} has no striker`);
    if (striker?.role === 'strike' && tileOf(striker) !== p.tile) out.push(`the striker of ${p.id} stands elsewhere`);
    const fan = crowdTiles(cfg.push.rows, p.tile, p.wall, width, () => true);
    for (const id of p.pushers) {
      const m = byId.get(id);
      if (!m || m.place !== p.id || (m.role !== 'push' && m.role !== 'toCrowd')) out.push(`${p.id} counts ${id} as a pusher`);
      else if (m.role === 'push' && !fan.includes(tileOf(m))) out.push(`pusher ${id} stands outside the crowd of ${p.id}`);
    }
    const crowd = 1 + p.pushers.length;
    const push = pushMultiplier(config, crowd);
    if (crowd > crowdMax || push < 1 || push > cfg.push.cap) out.push(`a crowd of ${crowd} pushes ${push}x at ${p.id}`);
  }

  // Power, materials, lever.
  const { ratio } = powerRatio(state, config);
  if (!(ratio >= 0 && ratio <= 1000)) out.push(`power ratio ${ratio}`);
  if (!Number.isInteger(b.materials) || b.materials < 0) out.push(`materials ${b.materials}`);
  if (state.combat !== (b.leverDown && b.raid !== null)) out.push(`combat is ${state.combat} with the lever ${b.leverDown ? 'down' : 'up'}`);
  if (!b.raid && b.monsters.length > 0) out.push('monsters without a raid');

  // Work only with the lever up.
  for (const j of b.jobs) {
    const o = b.otters.find((x) => x.id === j.otter);
    if (j.otter >= 0 && o?.job !== j.id) out.push(`job ${j.id} and its otter disagree`);
    if (j.otter >= 0 && b.leverDown) out.push(`job ${j.id} is worked with the lever down`);
    if (j.paid < 0 || j.done > j.needed) out.push(`job ${j.id} is out of range`);
  }
  for (const key of Object.keys(b.damage)) {
    const base = map.base[key];
    const hp = base ? (cfg.structures[base.def]?.hp ?? 0) : 0;
    const taken = b.damage[key] as number;
    if (!base || base.wrecked || !(taken > 0) || taken >= hp) out.push(`tile ${key} carries ${taken} damage`);
  }

  // Otters stay on the deck and never lose more than their health.
  for (const o of b.otters) {
    const x = o.x - b.deck.x;
    const y = o.y - b.deck.y;
    if (x < 0 || y < 0 || x >= b.deck.size || y >= b.deck.size) out.push(`otter ${o.id} is off the machine`);
    if (!(o.hp >= 0 && o.hp <= cfg.otter.hp) || o.down !== (o.hp === 0)) out.push(`otter ${o.id} has ${o.hp} health, down ${o.down}`);
    if (o.job >= 0 && !b.jobs.some((j) => j.id === o.job && j.otter === o.id)) out.push(`otter ${o.id} works on nothing`);
    if (o.job >= 0 && o.outfit !== 'work') out.push(`otter ${o.id} works in combat gear`);
    const under = b.objects.find((x) => x.id === furniture.get(tileOf(o)));
    if (under && objectDef(cfg, under).blocksMove && !objectDef(cfg, under).bed) out.push(`otter ${o.id} is inside furniture`);
  }
  if (b.otters.every((o) => o.down) && !world.over) out.push('all otters are down and the battle goes on');
  return out;
}

export interface BattleMark {
  leverDown: boolean;
  damage: Record<string, number>;
  wrecks: string[];
  buildings: string;
}

/** What the next tick is compared with (`checkBattleStep`). */
export function markBattle(b: BattleState, world: World): BattleMark {
  const { base, mount } = world.state.map;
  const wrecks = Object.keys(base).filter((k) => base[k]?.wrecked);
  return {
    leverDown: b.leverDown,
    damage: { ...b.damage },
    wrecks,
    buildings: JSON.stringify([Object.keys(base), Object.keys(mount), b.objects.map((o) => [o.id, o.tile, o.turned])]),
  };
}

/** Nothing is repaired, built or moved in a tick that starts and ends with the lever down. */
export function checkBattleStep(before: BattleMark, world: World): string[] {
  const b = world.state.battle;
  if (!b || !before.leverDown || !b.leverDown) return [];
  const after = markBattle(b, world);
  const out: string[] = [];
  for (const key of Object.keys(before.damage)) {
    const wrecked = world.state.map.base[key]?.wrecked === true;
    if (!wrecked && (after.damage[key] ?? 0) < (before.damage[key] as number)) out.push(`tile ${key} was repaired in combat`);
  }
  for (const key of before.wrecks) if (!after.wrecks.includes(key)) out.push(`wreck ${key} was fixed in combat`);
  if (after.buildings !== before.buildings) out.push('something was built or moved in combat');
  return out;
}

